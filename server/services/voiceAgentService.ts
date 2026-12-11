import type {
  VoiceAgentSessionContext,
  VoiceAgentSessionResponse,
  VoiceAgentStatus,
} from '../../src/types/index.ts';
import { dbRepo } from '../db/repository.ts';
import { getFirestoreDocRest } from './firestoreRestService.ts';

function readCleanEnv(name: string): string {
  return String(process.env[name] || '')
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
}

export function getVoiceAgentStatus(): VoiceAgentStatus {
  const apiKey = readCleanEnv('ELEVENLABS_API_KEY');
  const agentId = readCleanEnv('ELEVENLABS_AGENT_ID');
  const apiKeyConfigured = apiKey.length > 8;
  const agentIdConfigured = agentId.length > 4;
  const configured = apiKeyConfigured && agentIdConfigured;

  let message: string;
  if (configured) {
    message =
      'ElevenLabs Conversational AI voice agent credentials are connected on the server.';
  } else if (apiKeyConfigured && !agentIdConfigured) {
    message =
      'ELEVENLABS_API_KEY is connected on the server, but ELEVENLABS_AGENT_ID is missing or empty in Settings → Secrets. Grounded Text Q&A fallback remains active.';
  } else if (!apiKeyConfigured && agentIdConfigured) {
    message =
      'ELEVENLABS_AGENT_ID is connected on the server, but ELEVENLABS_API_KEY is missing or empty in Settings → Secrets. Grounded Text Q&A fallback remains active.';
  } else {
    message =
      'ElevenLabs Conversational AI requires ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID in server secrets. Grounded Text Q&A fallback remains active.';
  }

  return {
    provider: 'elevenlabs',
    configured,
    agentIdConfigured,
    apiKeyConfigured,
    supportedLanguages: [
      { code: 'en', label: 'English' },
      { code: 'hi', label: 'Hindi (हिन्दी)' },
    ],
    message,
  };
}

export interface SanitizedVoiceKnowledge {
  slug: string;
  portfolioTitle: string;
  targetRole: string;
  candidate: {
    fullName: string;
    professionalTitle: string;
    location: string;
    email?: string;
    languages: string[];
  };
  summary: string;
  recruiterSummary: string;
  skills: {
    technical: string[];
    soft: string[];
  };
  experience: Array<{
    position: string;
    company: string;
    period: string;
    highlights: string[];
  }>;
  projects: Array<{
    name: string;
    role: string;
    description: string;
    technologies: string[];
    liveUrl?: string;
    githubUrl?: string;
  }>;
  education: Array<{
    degree: string;
    fieldOfStudy: string;
    institution: string;
    period: string;
  }>;
  certifications: string[];
  achievements: string[];
  customSections: Array<{
    title: string;
    content: string;
    items: string[];
  }>;
  supportedLanguages: string[];
  generatedAt: string;
}

type KnowledgeLookupResult =
  | { state: 'ok'; knowledge: SanitizedVoiceKnowledge }
  | { state: 'disabled' }
  | { state: 'not_found' };

function sanitizePortfolioRecordToKnowledge(
  cleanSlug: string,
  docData: Record<string, unknown>
): KnowledgeLookupResult {
  if (docData.publicationStatus !== 'published') {
    return { state: 'not_found' };
  }

  const visibility = (docData.visibility as Record<string, unknown>) || {};
  if (visibility.allowRecruiterAssistant === false) {
    return { state: 'disabled' };
  }

  const profileData = (docData.profileData as Record<string, unknown>) || {};
  const content = (docData.content as Record<string, unknown>) || {};

  const workExp = Array.isArray(profileData.workExperience)
    ? (profileData.workExperience as Array<Record<string, unknown>>)
    : [];
  const expHighlights =
    (content.experienceHighlights as Record<string, string[]>) || {};

  const projects = Array.isArray(profileData.projects)
    ? (profileData.projects as Array<Record<string, unknown>>)
    : [];
  const projHighlights =
    (content.projectHighlights as Record<string, string>) || {};

  const education = Array.isArray(profileData.education)
    ? (profileData.education as Array<Record<string, unknown>>)
    : [];

  const customSections = Array.isArray(content.customSections)
    ? (content.customSections as Array<Record<string, unknown>>).filter(
        (s) => s.visible !== false
      )
    : [];

  const knowledge: SanitizedVoiceKnowledge = {
    slug: cleanSlug,
    portfolioTitle: String(docData.title || ''),
    targetRole: String(docData.targetRole || ''),
    candidate: {
      fullName: String(profileData.fullName || ''),
      professionalTitle: String(profileData.professionalTitle || ''),
      location: String(profileData.location || ''),
      ...(visibility.showEmail === true && profileData.email
        ? { email: String(profileData.email) }
        : {}),
      languages: Array.isArray(profileData.languages)
        ? profileData.languages.map(String)
        : [],
    },
    summary: String(content.aboutBio || profileData.summary || ''),
    recruiterSummary: String(content.recruiterSummary || ''),
    skills: {
      technical: Array.isArray(profileData.technicalSkills)
        ? profileData.technicalSkills.map(String)
        : Array.isArray(profileData.skills)
        ? profileData.skills.map(String)
        : [],
      soft: Array.isArray(profileData.softSkills)
        ? profileData.softSkills.map(String)
        : [],
    },
    experience: workExp.map((e) => {
      const id = String(e.id || '');
      const bullets =
        expHighlights[id]?.length > 0
          ? expHighlights[id]
          : Array.isArray(e.description)
          ? e.description.map(String)
          : [];
      return {
        position: String(e.position || ''),
        company: String(e.company || ''),
        period: `${String(e.startDate || '')} – ${String(e.endDate || 'Present')}`,
        highlights: bullets,
      };
    }),
    projects: projects.map((p) => {
      const id = String(p.id || '');
      return {
        name: String(p.name || ''),
        role: String(p.role || ''),
        description: String(projHighlights[id] || p.description || ''),
        technologies: Array.isArray(p.technologies)
          ? p.technologies.map(String)
          : [],
        liveUrl: p.liveUrl ? String(p.liveUrl) : undefined,
        githubUrl: p.githubUrl ? String(p.githubUrl) : undefined,
      };
    }),
    education: education.map((edu) => ({
      degree: String(edu.degree || ''),
      fieldOfStudy: String(edu.fieldOfStudy || ''),
      institution: String(edu.institution || ''),
      period: `${String(edu.startDate || '')} – ${String(edu.endDate || '')}`,
    })),
    certifications: Array.isArray(profileData.certifications)
      ? profileData.certifications.map(String)
      : [],
    achievements: Array.isArray(profileData.achievements)
      ? profileData.achievements.map(String)
      : [],
    customSections: customSections.map((cs) => ({
      title: String(cs.title || ''),
      content: String(cs.content || ''),
      items: Array.isArray(cs.items) ? cs.items.map(String) : [],
    })),
    supportedLanguages: ['en', 'hi'],
    generatedAt: new Date().toISOString(),
  };

  return { state: 'ok', knowledge };
}

async function lookupPublishedKnowledge(
  slug: string
): Promise<KnowledgeLookupResult> {
  const cleanSlug = slug
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 80);
  if (cleanSlug.length < 3) return { state: 'not_found' };

  const docData = await getFirestoreDocRest('publicPortfolios', cleanSlug);
  if (docData) {
    return sanitizePortfolioRecordToKnowledge(cleanSlug, docData);
  }

  // Only allow the built-in public sample demo slug fallback when not yet migrated to Firestore
  if (cleanSlug === 'alex-rivera-demo') {
    const demoPortfolio = dbRepo
      .read()
      .portfolios.find(
        (p) => p.slug === 'alex-rivera-demo' && p.publicationStatus === 'published'
      );
    if (demoPortfolio) {
      return sanitizePortfolioRecordToKnowledge(
        cleanSlug,
        demoPortfolio as unknown as Record<string, unknown>
      );
    }
  }

  return { state: 'not_found' };
}

export async function getPublicPortfolioKnowledge(
  slug: string
): Promise<SanitizedVoiceKnowledge | null> {
  const result = await lookupPublishedKnowledge(slug);
  return result.state === 'ok' ? result.knowledge : null;
}

function formatKnowledgeForVoicePrompt(k: SanitizedVoiceKnowledge): string {
  const parts: string[] = [];
  parts.push(
    `Candidate: ${k.candidate.fullName} | Role: ${k.candidate.professionalTitle || k.targetRole} | Target Role: ${k.targetRole || k.candidate.professionalTitle}${k.candidate.location ? ` | Location: ${k.candidate.location}` : ''}`
  );
  if (k.summary) parts.push(`Bio Summary: ${k.summary}`);
  if (k.recruiterSummary) parts.push(`Recruiter Overview: ${k.recruiterSummary}`);
  if (k.skills.technical.length > 0) {
    parts.push(`Technical Skills: ${k.skills.technical.slice(0, 35).join(', ')}`);
  }
  if (k.skills.soft.length > 0) {
    parts.push(`Soft Skills: ${k.skills.soft.slice(0, 15).join(', ')}`);
  }
  if (k.experience.length > 0) {
    parts.push(
      `Work Experience:\n${k.experience
        .slice(0, 8)
        .map(
          (e) =>
            `- ${e.position} at ${e.company} (${e.period}): ${e.highlights.slice(0, 3).join('; ')}`
        )
        .join('\n')}`
    );
  }
  if (k.projects.length > 0) {
    parts.push(
      `Projects:\n${k.projects
        .slice(0, 8)
        .map(
          (p) =>
            `- ${p.name}${p.role ? ` (${p.role})` : ''}: ${p.description}${p.technologies.length ? ` [Tech: ${p.technologies.join(', ')}]` : ''}`
        )
        .join('\n')}`
    );
  }
  if (k.education.length > 0) {
    parts.push(
      `Education: ${k.education
        .slice(0, 5)
        .map((ed) => `${ed.degree} in ${ed.fieldOfStudy} at ${ed.institution} (${ed.period})`)
        .join('; ')}`
    );
  }
  if (k.certifications.length > 0) {
    parts.push(`Certifications: ${k.certifications.slice(0, 12).join(', ')}`);
  }
  if (k.achievements.length > 0) {
    parts.push(`Achievements: ${k.achievements.slice(0, 12).join('; ')}`);
  }
  if (k.customSections.length > 0) {
    parts.push(
      `Additional Highlights:\n${k.customSections
        .slice(0, 4)
        .map((cs) => `- ${cs.title}: ${cs.content || cs.items.join(', ')}`)
        .join('\n')}`
    );
  }
  if (k.candidate.email) {
    parts.push(`Public Contact Email: ${k.candidate.email}`);
  }
  return parts.join('\n\n').slice(0, 5500);
}

export function buildVoiceSessionContext(
  knowledge: SanitizedVoiceKnowledge,
  language: 'en' | 'hi'
): VoiceAgentSessionContext {
  const candidateName = knowledge.candidate.fullName || 'this candidate';
  const roleLabel =
    knowledge.targetRole || knowledge.candidate.professionalTitle || 'candidate';
  const knowledgeText = formatKnowledgeForVoicePrompt(knowledge);

  const firstMessage =
    language === 'hi'
      ? `नमस्ते! मैं ${candidateName} (${roleLabel}) का AI पोर्टफोलियो असिस्टेंट हूँ। आप मुझसे उनके अनुभव, प्रोजेक्ट्स, स्किल्स, शिक्षा या उपलब्धियों के बारे में कोई भी सवाल पूछ सकते हैं।`
      : `Hello! I'm the AI portfolio assistant for ${candidateName}, ${roleLabel}. Ask me anything about their experience, projects, skills, education, or achievements.`;

  const languageRule =
    language === 'hi'
      ? 'LANGUAGE RULE: Speak ONLY in natural, clear conversational Hindi (Devanagari/Hindi phrasing), keeping technical terms such as React, TypeScript, Python, Firebase, or AWS clear and accurate.'
      : 'LANGUAGE RULE: Speak ONLY in clear, natural, professional English.';

  const systemPrompt = `You are the official published portfolio voice assistant representing ${candidateName} (${roleLabel}) to recruiters and visitors.
${languageRule}
STRICT GROUNDING RULES:
1. Answer ONLY using verified facts inside the PUBLISHED PORTFOLIO DATA below.
2. NEVER invent employers, dates, metrics, certifications, salary expectations, notice periods, or skills that are not explicitly listed below.
3. Keep spoken replies concise (2-4 natural sentences), clear for voice playback, with no markdown symbols, bullet characters, or raw URLs read aloud.
4. If a visitor asks about information not present in the published portfolio data, clearly say that detail is not listed on the published portfolio and invite them to leave a message via the Contact form on the page.

PUBLISHED PORTFOLIO DATA:
${knowledgeText}`;

  return {
    language,
    firstMessage,
    systemPrompt,
    dynamicVariables: {
      candidate_name: candidateName,
      target_role: roleLabel,
      preferred_language: language === 'hi' ? 'Hindi' : 'English',
      portfolio_knowledge: knowledgeText,
    },
  };
}

export async function createVoiceAgentSignedSession(params: {
  slug: string;
  language: 'en' | 'hi';
}): Promise<VoiceAgentSessionResponse> {
  const status = getVoiceAgentStatus();
  const lookup = await lookupPublishedKnowledge(params.slug);

  if (lookup.state === 'not_found') {
    return {
      configured: status.configured,
      status: 'not_found',
      fallbackMode: 'text_qa',
      message: 'Published portfolio not found. Only explicitly published portfolios can start voice sessions.',
    };
  }

  if (lookup.state === 'disabled') {
    return {
      configured: status.configured,
      status: 'disabled',
      fallbackMode: 'text_qa',
      message: 'The portfolio owner has disabled the recruiter assistant for this portfolio.',
    };
  }

  const sessionContext = buildVoiceSessionContext(lookup.knowledge, params.language);

  if (!status.configured) {
    return {
      configured: false,
      status: 'awaiting_credentials',
      fallbackMode: 'text_qa',
      sessionContext,
      message:
        'Live voice Q&A is not activated on the server yet. You can still use grounded Text Q&A or send a message below.',
    };
  }

  const apiKey = readCleanEnv('ELEVENLABS_API_KEY');
  const agentId = readCleanEnv('ELEVENLABS_AGENT_ID');

  try {
    const resp = await fetch(
      `https://api.elevenlabs.io/v1/convai/conversation/get_signed_url?agent_id=${encodeURIComponent(agentId)}`,
      {
        method: 'GET',
        headers: {
          'xi-api-key': apiKey,
        },
        signal: AbortSignal.timeout(12000),
      }
    );

    if (!resp.ok) {
      let detailText = '';
      try {
        const errBody = (await resp.json()) as {
          detail?: { status?: string; message?: string } | string;
          message?: string;
          error?: string;
        };
        if (typeof errBody.detail === 'object' && errBody.detail) {
          detailText = `${errBody.detail.status || ''} ${errBody.detail.message || ''}`.trim();
        } else if (typeof errBody.detail === 'string') {
          detailText = errBody.detail;
        } else {
          detailText = String(errBody.message || errBody.error || '');
        }
      } catch {
        detailText = '';
      }

      const lower = detailText.toLowerCase();
      const isQuotaOrRate =
        resp.status === 402 ||
        resp.status === 429 ||
        lower.includes('quota') ||
        lower.includes('credit') ||
        lower.includes('limit') ||
        lower.includes('exhausted');

      if (isQuotaOrRate) {
        return {
          configured: true,
          status: 'quota_exceeded',
          fallbackMode: 'text_qa',
          sessionContext,
          message:
            'ElevenLabs free tier credits or rate limit reached. Use grounded Text Q&A or the contact form below.',
        };
      }

      if (lower.includes('api_key_id_used_as_api_key')) {
        return {
          configured: true,
          status: 'upstream_error',
          fallbackMode: 'text_qa',
          sessionContext,
          message:
            'ELEVENLABS_API_KEY in server secrets appears to be a Key ID instead of an sk_... secret API key. Grounded Text Q&A remains active.',
        };
      }

      const cleanDetail = detailText.slice(0, 140);
      return {
        configured: true,
        status: 'upstream_error',
        fallbackMode: 'text_qa',
        sessionContext,
        message: cleanDetail
          ? `ElevenLabs voice service returned status ${resp.status} (${cleanDetail}). Switched to Text Q&A fallback.`
          : `ElevenLabs voice service returned status ${resp.status}. Switched to Text Q&A fallback.`,
      };
    }

    const payload = (await resp.json()) as { signed_url?: string };
    if (!payload.signed_url) {
      return {
        configured: true,
        status: 'upstream_error',
        fallbackMode: 'text_qa',
        sessionContext,
        message: 'Voice session URL was not returned by ElevenLabs. Please try Text Q&A instead.',
      };
    }

    return {
      configured: true,
      status: 'ready',
      signedUrl: payload.signed_url,
      sessionContext,
      message: 'Live ElevenLabs voice session ready.',
    };
  } catch {
    return {
      configured: true,
      status: 'upstream_error',
      fallbackMode: 'text_qa',
      sessionContext,
      message: 'Unable to reach ElevenLabs voice service right now. Text Q&A fallback is ready.',
    };
  }
}
