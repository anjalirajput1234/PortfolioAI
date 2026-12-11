import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'node:crypto';
import type {
  ExtractedProfile,
  JobMatchAnalysis,
  PortfolioContent,
  PortfolioRecord,
  WritingTone,
} from '../../src/types/index.ts';

const MODEL_NAME = 'gemini-4-hydrogen';
const FALLBACK_MODEL_NAME = 'gemini-3.1-flash-lite';
const GEMINI_TIMEOUT_MS = 35000;

// Prevent accidental duplicate charges / concurrent identical AI requests
const inFlightRequests = new Map<string, Promise<unknown>>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hashPayload(prefix: string, input: unknown): string {
  const digest = crypto
    .createHash('sha256')
    .update(JSON.stringify(input))
    .digest('hex')
    .slice(0, 24);
  return `${prefix}:${digest}`;
}

async function deduplicateInFlight<T>(
  key: string,
  factory: () => Promise<T>
): Promise<T> {
  const existing = inFlightRequests.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const promise = factory().finally(() => {
    inFlightRequests.delete(key);
  });
  inFlightRequests.set(key, promise);
  return promise;
}

async function withTimeout<T>(promise: Promise<T>, ms = GEMINI_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('AI request timed out. Please retry in a moment.'));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function formatGeminiError(err: unknown): Error {
  const raw = err instanceof Error ? err.message : String(err || 'Gemini request failed.');
  if (raw.includes('"code":503') || raw.includes('high demand') || raw.includes('UNAVAILABLE')) {
    return new Error(
      'Gemini AI is temporarily experiencing high demand. Please retry in a few seconds.'
    );
  }
  if (raw.includes('"code":429') || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('quota')) {
    return new Error(
      'Gemini AI rate limit reached temporarily. Please wait a moment and try again.'
    );
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('API key not valid') || raw.includes('PERMISSION_DENIED')) {
    return new Error('Gemini API key is invalid or unauthorized. Check Settings > Secrets.');
  }
  return err instanceof Error ? err : new Error(raw);
}

function isTransientError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('429') ||
    msg.includes('unavailable') ||
    msg.includes('internal') ||
    msg.includes('high demand') ||
    msg.includes('resource_exhausted') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('fetch failed') ||
    msg.includes('socket hang up') ||
    msg.includes('timed out')
  );
}

export interface GeminiRetryStatus {
  stage: 'analyzing' | 'retrying' | 'fallback';
  attempt: number;
  model: string;
  message: string;
}

async function withRetry<T>(
  fn: (modelName: string) => Promise<T>,
  maxRetries = 2,
  onStatus?: (status: GeminiRetryStatus) => void
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      if (attempt === 0) {
        onStatus?.({
          stage: 'analyzing',
          attempt: 1,
          model: MODEL_NAME,
          message: 'Analyzing resume content with Gemini AI...',
        });
      }
      return await withTimeout(fn(MODEL_NAME));
    } catch (err) {
      lastError = err;
      if (!isTransientError(err)) {
        throw formatGeminiError(err);
      }
      if (attempt < maxRetries) {
        const delayMs = 800 * Math.pow(2, attempt);
        onStatus?.({
          stage: 'retrying',
          attempt: attempt + 2,
          model: MODEL_NAME,
          message: `Gemini AI busy — retrying automatically (attempt ${attempt + 2} of ${maxRetries + 1})...`,
        });
        await sleep(delayMs);
      }
    }
  }

  try {
    onStatus?.({
      stage: 'fallback',
      attempt: maxRetries + 2,
      model: FALLBACK_MODEL_NAME,
      message: 'Switching to secondary Gemini model for faster completion...',
    });
    return await withTimeout(fn(FALLBACK_MODEL_NAME));
  } catch (fallbackErr) {
    throw formatGeminiError(fallbackErr || lastError);
  }
}

function parseGeminiJson<T>(rawText: string | undefined, fallback: T): T {
  const raw = (rawText ?? '').trim();
  if (!raw) return fallback;
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function cleanStringArray(val: unknown, maxLen = 40): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    const s = String(item || '').trim();
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s.slice(0, 300));
    if (out.length >= maxLen) break;
  }
  return out;
}

function emptyProfile(): ExtractedProfile {
  return {
    fullName: '',
    professionalTitle: '',
    email: '',
    phone: '',
    location: '',
    summary: '',
    skills: [],
    technicalSkills: [],
    softSkills: [],
    workExperience: [],
    education: [],
    projects: [],
    certifications: [],
    achievements: [],
    languages: [],
    socialLinks: {
      linkedin: '',
      github: '',
      portfolio: '',
    },
  };
}

export async function extractResumeProfileWithGemini(
  rawText: string,
  onStatus?: (status: GeminiRetryStatus) => void
): Promise<ExtractedProfile> {
  const clipped = rawText.replace(/\0/g, '').trim().slice(0, 32000);
  const key = hashPayload('resume', clipped);

  return deduplicateInFlight(key, async () => {
    const ai = getClient();
    const response = await withRetry(
      (model) =>
        ai.models.generateContent({
          model,
          contents: `Extract structured factual resume data from the following multi-page or single-page resume text. Preserve unusual date formats verbatim if needed (e.g., "Winter 2022", "03/2021 - Current", "2020-23") and separate multiple roles/projects cleanly:\n\n---\n${clipped}\n---`,
          config: {
            systemInstruction:
              'You are a strict factual resume parser handling multi-page, multi-column, or unusually formatted resumes. Extract ONLY facts explicitly stated in the resume text. NEVER invent a degree, company, job title, skill, certification, achievement, project, date, or metric. If a section is missing from the resume, return an empty string "" or empty array []. Keep original factual meaning.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                fullName: { type: Type.STRING },
                professionalTitle: { type: Type.STRING },
                email: { type: Type.STRING },
                phone: { type: Type.STRING },
                location: { type: Type.STRING },
                summary: { type: Type.STRING },
                skills: { type: Type.ARRAY, items: { type: Type.STRING } },
                technicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                softSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                workExperience: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      company: { type: Type.STRING },
                      position: { type: Type.STRING },
                      startDate: { type: Type.STRING },
                      endDate: { type: Type.STRING },
                      description: { type: Type.ARRAY, items: { type: Type.STRING } },
                      achievements: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                  },
                },
                education: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      institution: { type: Type.STRING },
                      degree: { type: Type.STRING },
                      fieldOfStudy: { type: Type.STRING },
                      startDate: { type: Type.STRING },
                      endDate: { type: Type.STRING },
                      grade: { type: Type.STRING },
                    },
                  },
                },
                projects: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      description: { type: Type.STRING },
                      technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
                      role: { type: Type.STRING },
                      liveUrl: { type: Type.STRING },
                      githubUrl: { type: Type.STRING },
                    },
                  },
                },
                certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
                achievements: { type: Type.ARRAY, items: { type: Type.STRING } },
                languages: { type: Type.ARRAY, items: { type: Type.STRING } },
                socialLinks: {
                  type: Type.OBJECT,
                  properties: {
                    linkedin: { type: Type.STRING },
                    github: { type: Type.STRING },
                    portfolio: { type: Type.STRING },
                  },
                },
              },
            },
          },
        }),
      2,
      onStatus
    );

    const parsed = parseGeminiJson<Partial<ExtractedProfile>>(response.text, {});
    const base = emptyProfile();

    return {
      fullName: String(parsed.fullName || '').trim().slice(0, 120),
      professionalTitle: String(parsed.professionalTitle || '').trim().slice(0, 140),
      email: String(parsed.email || '').trim().slice(0, 200),
      phone: String(parsed.phone || '').trim().slice(0, 60),
      location: String(parsed.location || '').trim().slice(0, 120),
      summary: String(parsed.summary || '').trim().slice(0, 2500),
      skills: cleanStringArray(parsed.skills, 50),
      technicalSkills: cleanStringArray(parsed.technicalSkills, 50),
      softSkills: cleanStringArray(parsed.softSkills, 30),
      workExperience: Array.isArray(parsed.workExperience)
        ? parsed.workExperience.map((item) => ({
            id: `exp-${crypto.randomBytes(4).toString('hex')}`,
            company: String(item.company || '').trim().slice(0, 160),
            position: String(item.position || '').trim().slice(0, 160),
            startDate: String(item.startDate || '').trim().slice(0, 60),
            endDate: String(item.endDate || '').trim().slice(0, 60),
            description: cleanStringArray(item.description, 15),
            achievements: cleanStringArray(item.achievements, 15),
          }))
        : [],
      education: Array.isArray(parsed.education)
        ? parsed.education.map((item) => ({
            id: `edu-${crypto.randomBytes(4).toString('hex')}`,
            institution: String(item.institution || '').trim().slice(0, 160),
            degree: String(item.degree || '').trim().slice(0, 120),
            fieldOfStudy: String(item.fieldOfStudy || '').trim().slice(0, 120),
            startDate: String(item.startDate || '').trim().slice(0, 60),
            endDate: String(item.endDate || '').trim().slice(0, 60),
            grade: String(item.grade || '').trim().slice(0, 60),
          }))
        : [],
      projects: Array.isArray(parsed.projects)
        ? parsed.projects.map((item) => ({
            id: `proj-${crypto.randomBytes(4).toString('hex')}`,
            name: String(item.name || '').trim().slice(0, 160),
            description: String(item.description || '').trim().slice(0, 1500),
            technologies: cleanStringArray(item.technologies, 20),
            role: String(item.role || '').trim().slice(0, 120),
            liveUrl: String(item.liveUrl || '').trim().slice(0, 400),
            githubUrl: String(item.githubUrl || '').trim().slice(0, 400),
          }))
        : [],
      certifications: cleanStringArray(parsed.certifications, 25),
      achievements: cleanStringArray(parsed.achievements, 25),
      languages: cleanStringArray(parsed.languages, 20),
      socialLinks: {
        linkedin: String(parsed.socialLinks?.linkedin || base.socialLinks.linkedin).trim().slice(0, 400),
        github: String(parsed.socialLinks?.github || base.socialLinks.github).trim().slice(0, 400),
        portfolio: String(parsed.socialLinks?.portfolio || base.socialLinks.portfolio).trim().slice(0, 400),
      },
    };
  });
}

export async function generatePortfolioContentWithGemini(
  profile: ExtractedProfile,
  targetRole: string,
  tone: WritingTone
): Promise<{
  content: PortfolioContent;
  seo: { title: string; description: string };
}> {
  const key = hashPayload('gen-portfolio', { fullName: profile.fullName, targetRole, tone, projects: profile.projects.length });

  return deduplicateInFlight(key, async () => {
    const ai = getClient();
    const response = await withRetry((model) =>
      ai.models.generateContent({
        model,
        contents: JSON.stringify({
          targetRole,
          writingTone: tone,
          approvedProfile: profile,
        }),
        config: {
          systemInstruction: `You are PortfolioAI's portfolio copywriter. Write portfolio copy in a "${tone}" writing style tailored for the target role "${targetRole}".
STRICT ACCURACY RULES:
- Base EVERY sentence strictly on facts inside approvedProfile.
- NEVER invent metrics, percentages, employers, skills, projects, or degrees not present in approvedProfile.
- Keep heroHeadline crisp (8-14 words).
- Keep heroSubheadline clear (18-30 words).
- Keep aboutBio grounded and engaging (2-3 short paragraphs max).
- Provide a concise recruiterSummary (2-3 sentences).
- Provide a compelling seoTitle (<= 70 chars) and seoDescription (<= 160 chars).
- Provide projectRewrites mapped by project id and experienceRewrites mapped by experience id, improving clarity without fabricating facts.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              heroHeadline: { type: Type.STRING },
              heroSubheadline: { type: Type.STRING },
              aboutBio: { type: Type.STRING },
              recruiterSummary: { type: Type.STRING },
              skillsOverview: { type: Type.STRING },
              seoTitle: { type: Type.STRING },
              seoDescription: { type: Type.STRING },
              projectRewrites: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    improvedDescription: { type: Type.STRING },
                  },
                },
              },
              experienceRewrites: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    improvedBullets: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      heroHeadline?: string;
      heroSubheadline?: string;
      aboutBio?: string;
      recruiterSummary?: string;
      skillsOverview?: string;
      seoTitle?: string;
      seoDescription?: string;
      projectRewrites?: Array<{ id: string; improvedDescription: string }>;
      experienceRewrites?: Array<{ id: string; improvedBullets: string[] }>;
    };

    const projectHighlights: Record<string, string> = {};
    for (const p of profile.projects) {
      const match = parsed.projectRewrites?.find((r) => r.id === p.id);
      projectHighlights[p.id] = (match?.improvedDescription || p.description || '').slice(0, 1500);
    }

    const experienceHighlights: Record<string, string[]> = {};
    for (const exp of profile.workExperience) {
      const match = parsed.experienceRewrites?.find((r) => r.id === exp.id);
      experienceHighlights[exp.id] =
        match?.improvedBullets?.length ? match.improvedBullets.map(String) : exp.description;
    }

    return {
      content: {
        heroHeadline:
          parsed.heroHeadline?.trim() ||
          `${profile.professionalTitle || targetRole} building reliable, high-impact work.`,
        heroSubheadline:
          parsed.heroSubheadline?.trim() ||
          profile.summary ||
          `${profile.fullName}'s portfolio focused on ${targetRole}.`,
        aboutBio: parsed.aboutBio?.trim() || profile.summary || '',
        recruiterSummary: parsed.recruiterSummary?.trim() || profile.summary || '',
        skillsOverview:
          parsed.skillsOverview?.trim() ||
          'Core technical and interpersonal capabilities verified from approved profile.',
        projectHighlights,
        experienceHighlights,
        contentSources: {
          heroHeadline: 'ai-generated',
          aboutBio: 'ai-generated',
          recruiterSummary: 'ai-generated',
        },
      },
      seo: {
        title: (
          parsed.seoTitle?.trim() ||
          `${profile.fullName || 'Candidate'} — ${targetRole || profile.professionalTitle}`
        ).slice(0, 120),
        description: (
          parsed.seoDescription?.trim() ||
          parsed.recruiterSummary?.trim() ||
          profile.summary ||
          'Professional portfolio generated with PortfolioAI.'
        ).slice(0, 300),
      },
    };
  });
}

export async function improveSectionWithGemini(
  sectionName: string,
  currentText: string,
  instruction: string,
  tone: WritingTone,
  approvedProfile: ExtractedProfile,
  mode: 'rewrite' | 'grammar' = 'rewrite'
): Promise<{ suggestedText: string; rationale: string }> {
  const key = hashPayload('improve-section', {
    sectionName,
    currentText,
    instruction,
    tone,
    mode,
  });

  return deduplicateInFlight(key, async () => {
    const ai = getClient();
    const sysInstruction =
      mode === 'grammar'
        ? 'Fix grammar, spelling, punctuation, and sentence clarity ONLY on currentText while preserving the exact meaning, voice, and factual statements. Do NOT add new facts, skills, or numbers. Return a concise rationale summarizing corrections.'
        : 'Rewrite ONLY the provided section text according to the user instruction and tone. Do NOT add any facts, numbers, tools, or achievements not supported by approvedFacts or currentText. Return a concise rationale explaining what changed.';

    const response = await withRetry((model) =>
      ai.models.generateContent({
        model,
        contents: JSON.stringify({
          sectionName,
          currentText,
          instruction,
          tone,
          mode,
          approvedFacts: approvedProfile,
        }),
        config: {
          systemInstruction: sysInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedText: { type: Type.STRING },
              rationale: { type: Type.STRING },
            },
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      suggestedText?: string;
      rationale?: string;
    };
    return {
      suggestedText: parsed.suggestedText?.trim() || currentText,
      rationale:
        parsed.rationale?.trim() ||
        (mode === 'grammar'
          ? 'Corrected grammar and phrasing while preserving original meaning.'
          : 'Refined phrasing while preserving verified facts.'),
    };
  });
}

export async function analyzeResumeImprovementWithGemini(
  profile: ExtractedProfile,
  rawText: string,
  targetRole: string
): Promise<{
  overallScore: number;
  atsScore: number;
  scoreDisclaimer: string;
  formattingAnalysis: {
    score: number;
    strengths: string[];
    issues: string[];
  };
  missingSections: string[];
  missingSkills: string[];
  weakBullets: Array<{
    id: string;
    section: 'experience' | 'project' | 'summary';
    itemId?: string;
    itemLabel: string;
    originalText: string;
    improvedText: string;
    reason: string;
    status: 'pending';
  }>;
  grammarIssues: Array<{
    location: string;
    original: string;
    suggestion: string;
    explanation: string;
  }>;
  sectionFeedback: Array<{
    section: string;
    status: 'strong' | 'needs_work' | 'missing';
    summary: string;
    recommendation: string;
  }>;
  actionableRecommendations: string[];
}> {
  const clippedRaw = rawText.replace(/\0/g, '').trim().slice(0, 14000);
  const roleLabel = (targetRole || profile.professionalTitle || 'Software / General Professional').trim();
  const key = hashPayload('resume-improve', {
    fullName: profile.fullName,
    roleLabel,
    expCount: profile.workExperience.length,
    projCount: profile.projects.length,
    rawLen: clippedRaw.length,
    summary: profile.summary.slice(0, 200),
  });

  return deduplicateInFlight(key, async () => {
    const ai = getClient();
    const response = await withRetry((model) =>
      ai.models.generateContent({
        model,
        contents: JSON.stringify({
          targetRole: roleLabel,
          extractedProfile: profile,
          rawResumeExcerpt: clippedRaw,
        }),
        config: {
          systemInstruction: `You are PortfolioAI's senior career coach and resume auditor evaluating a candidate's resume for the target role "${roleLabel}".
STRICT ACCURACY & ETHICS RULES:
- Base EVERY score, critique, grammar issue, and rewrite strictly on facts present in extractedProfile or rawResumeExcerpt.
- NEVER invent numbers, percentages, employers, certifications, technologies, or metrics in improvedText. If impact would benefit from a metric not yet provided, strengthen the action verb and clarity WITHOUT fabricating a number (or leave a bracketed prompt in reason, never in improvedText as fake data).
- overallScore (0-100) and atsScore (0-100) are structured heuristic AI estimates (not official ATS vendor guarantees).
- weakBullets: inspect summary, workExperience bullets, and project descriptions. Provide 3 to 8 concrete rewrites referencing the exact originalText and matching itemId when applicable.
- grammarIssues: identify genuine spelling, tense inconsistency, punctuation, or passive-voice phrasing issues found in the resume.
- missingSections / missingSkills: note standard sections or role-relevant skills absent from extractedProfile.
- sectionFeedback: evaluate Summary, Skills, Work Experience, Projects, Education, and Contact/Links.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallScore: { type: Type.INTEGER },
              atsScore: { type: Type.INTEGER },
              formattingAnalysis: {
                type: Type.OBJECT,
                properties: {
                  score: { type: Type.INTEGER },
                  strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                  issues: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
              },
              missingSections: { type: Type.ARRAY, items: { type: Type.STRING } },
              missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              weakBullets: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    section: { type: Type.STRING },
                    itemId: { type: Type.STRING },
                    itemLabel: { type: Type.STRING },
                    originalText: { type: Type.STRING },
                    improvedText: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
              grammarIssues: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    location: { type: Type.STRING },
                    original: { type: Type.STRING },
                    suggestion: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                },
              },
              sectionFeedback: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    section: { type: Type.STRING },
                    status: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    recommendation: { type: Type.STRING },
                  },
                },
              },
              actionableRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      })
    );

    const parsed = parseGeminiJson<{
      overallScore?: number;
      atsScore?: number;
      formattingAnalysis?: {
        score?: number;
        strengths?: string[];
        issues?: string[];
      };
      missingSections?: string[];
      missingSkills?: string[];
      weakBullets?: Array<{
        section?: string;
        itemId?: string;
        itemLabel?: string;
        originalText?: string;
        improvedText?: string;
        reason?: string;
      }>;
      grammarIssues?: Array<{
        location?: string;
        original?: string;
        suggestion?: string;
        explanation?: string;
      }>;
      sectionFeedback?: Array<{
        section?: string;
        status?: string;
        summary?: string;
        recommendation?: string;
      }>;
      actionableRecommendations?: string[];
    }>(response.text, {});

    const clampScore = (v: unknown, fallback = 65) => {
      const n = Math.round(Number(v));
      if (!Number.isFinite(n)) return fallback;
      return Math.max(0, Math.min(100, n));
    };

    return {
      overallScore: clampScore(parsed.overallScore, 68),
      atsScore: clampScore(parsed.atsScore, 65),
      scoreDisclaimer:
        'AI-generated estimates for guidance only — ATS and overall scores evaluate structure, clarity, and keyword readiness and do not guarantee recruiter or ATS screening outcomes.',
      formattingAnalysis: {
        score: clampScore(parsed.formattingAnalysis?.score, 70),
        strengths: cleanStringArray(parsed.formattingAnalysis?.strengths, 10),
        issues: cleanStringArray(parsed.formattingAnalysis?.issues, 10),
      },
      missingSections: cleanStringArray(parsed.missingSections, 12),
      missingSkills: cleanStringArray(parsed.missingSkills, 20),
      weakBullets: Array.isArray(parsed.weakBullets)
        ? parsed.weakBullets
            .filter((b) => b && b.originalText && b.improvedText)
            .slice(0, 12)
            .map((b, idx) => {
              const sec =
                b.section === 'project' || b.section === 'summary'
                  ? b.section
                  : 'experience';
              return {
                id: `wb-${idx + 1}-${crypto.randomBytes(3).toString('hex')}`,
                section: sec,
                itemId: b.itemId ? String(b.itemId).trim().slice(0, 80) : undefined,
                itemLabel: String(b.itemLabel || sec).trim().slice(0, 140),
                originalText: String(b.originalText || '').trim().slice(0, 1200),
                improvedText: String(b.improvedText || '').trim().slice(0, 1200),
                reason: String(b.reason || 'Strengthens action verb and clarity.').trim().slice(0, 400),
                status: 'pending' as const,
              };
            })
        : [],
      grammarIssues: Array.isArray(parsed.grammarIssues)
        ? parsed.grammarIssues
            .filter((g) => g && g.original && g.suggestion)
            .slice(0, 15)
            .map((g) => ({
              location: String(g.location || 'Resume').trim().slice(0, 100),
              original: String(g.original || '').trim().slice(0, 500),
              suggestion: String(g.suggestion || '').trim().slice(0, 500),
              explanation: String(g.explanation || '').trim().slice(0, 300),
            }))
        : [],
      sectionFeedback: Array.isArray(parsed.sectionFeedback)
        ? parsed.sectionFeedback.slice(0, 10).map((s) => ({
            section: String(s.section || 'Section').trim().slice(0, 80),
            status:
              s.status === 'strong' || s.status === 'missing'
                ? s.status
                : ('needs_work' as const),
            summary: String(s.summary || '').trim().slice(0, 400),
            recommendation: String(s.recommendation || '').trim().slice(0, 400),
          }))
        : [],
      actionableRecommendations: cleanStringArray(parsed.actionableRecommendations, 12),
    };
  });
}

export async function improveResumeBulletWithGemini(
  section: 'experience' | 'project' | 'summary',
  itemLabel: string,
  originalText: string,
  instruction: string,
  profile: ExtractedProfile
): Promise<{ improvedText: string; rationale: string }> {
  const key = hashPayload('improve-bullet', {
    section,
    itemLabel,
    originalText,
    instruction,
  });

  return deduplicateInFlight(key, async () => {
    const ai = getClient();
    const response = await withRetry((model) =>
      ai.models.generateContent({
        model,
        contents: JSON.stringify({
          section,
          itemLabel,
          originalText,
          instruction: instruction || 'Make stronger, concise, and recruiter-ready using active voice.',
          verifiedProfile: {
            skills: profile.skills,
            technicalSkills: profile.technicalSkills,
            workExperience: profile.workExperience,
            projects: profile.projects,
          },
        }),
        config: {
          systemInstruction:
            'Rewrite ONLY the provided resume bullet or summary text following the user instruction. STRICTLY factual: never invent metrics, percentages, employers, or technologies not supported by originalText or verifiedProfile.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              improvedText: { type: Type.STRING },
              rationale: { type: Type.STRING },
            },
          },
        },
      })
    );

    const parsed = parseGeminiJson<{ improvedText?: string; rationale?: string }>(
      response.text,
      {}
    );
    return {
      improvedText: parsed.improvedText?.trim().slice(0, 1200) || originalText,
      rationale:
        parsed.rationale?.trim().slice(0, 400) ||
        'Refined action verb and phrasing while preserving verified facts.',
    };
  });
}

export async function analyzeJobMatchWithGemini(
  jobDescription: string,
  portfolio: Pick<PortfolioRecord, 'title' | 'profileData'>
): Promise<{
  jobTitle: string;
  analysis: JobMatchAnalysis['analysis'];
}> {
  const clippedJd = jobDescription.slice(0, 16000);
  const key = hashPayload('job-match-v2', {
    clippedJd,
    fullName: portfolio.profileData.fullName,
    title: portfolio.title,
  });

  return deduplicateInFlight(key, async () => {
    const ai = getClient();
    const response = await withRetry((model) =>
      ai.models.generateContent({
        model,
        contents: JSON.stringify({
          jobDescription: clippedJd,
          candidateProfile: portfolio.profileData,
          currentPortfolioTitle: portfolio.title,
        }),
        config: {
          systemInstruction: `Analyze how the candidate's verified profile aligns with the job description.
CRITICAL ACCURACY RULES:
- matchScore: honest 0-100 overall fit estimate based on skill, experience, and qualification alignment.
- matchedSkills: skills explicitly present in BOTH the job description and candidateProfile.
- missingSkills: all skills requested in the job description NOT present in candidateProfile. Never pretend the candidate has them.
- missingTechnicalSkills / missingSoftSkills: split missing requirements clearly into technical/domain tools vs interpersonal/leadership soft skills.
- experienceGaps / qualificationGaps: years of experience, domain exposure, or degree/certification gaps requested by the JD that are missing or partial in candidateProfile.
- missingKeywords: exact terminology/ATS keywords from the JD missing from candidateProfile.
- relevantProjects / relevantExperience: only projects and roles actually inside candidateProfile.
- suggestedImprovements / suggestedProjectImprovements: actionable ways to emphasize existing verified facts. Cite groundedFactBasis from candidateProfile.
- skillsToLearn: prioritized skills from missing requirements worth learning next.
- tailoredResumeBullets: 3 to 5 tailored resume bullets reframing candidateProfile experience/projects for this JD without inventing metrics or fake skills. Every bullet MUST cite its groundedFactBasis.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              jobTitle: { type: Type.STRING },
              overallSummary: { type: Type.STRING },
              matchScore: { type: Type.INTEGER },
              matchedSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              missingTechnicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              missingSoftSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              experienceGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
              qualificationGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
              missingKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              relevantProjects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
              relevantExperience: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    role: { type: Type.STRING },
                    company: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
              keywordAlignment: { type: Type.ARRAY, items: { type: Type.STRING } },
              suggestedImprovements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    section: { type: Type.STRING },
                    suggestion: { type: Type.STRING },
                    groundedFactBasis: { type: Type.STRING },
                  },
                },
              },
              suggestedProjectImprovements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    projectName: { type: Type.STRING },
                    recommendation: { type: Type.STRING },
                    groundedFactBasis: { type: Type.STRING },
                  },
                },
              },
              skillsToLearn: { type: Type.ARRAY, items: { type: Type.STRING } },
              tailoredResumeBullets: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    targetSection: { type: Type.STRING },
                    originalOrContext: { type: Type.STRING },
                    tailoredBullet: { type: Type.STRING },
                    groundedFactBasis: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      })
    );

    const parsed = parseGeminiJson<{
      jobTitle?: string;
      overallSummary?: string;
      matchScore?: number;
      matchedSkills?: string[];
      missingSkills?: string[];
      missingTechnicalSkills?: string[];
      missingSoftSkills?: string[];
      experienceGaps?: string[];
      qualificationGaps?: string[];
      missingKeywords?: string[];
      relevantProjects?: Array<{ name: string; reason: string }>;
      relevantExperience?: Array<{ role: string; company: string; reason: string }>;
      keywordAlignment?: string[];
      suggestedImprovements?: Array<{
        section: string;
        suggestion: string;
        groundedFactBasis: string;
      }>;
      suggestedProjectImprovements?: Array<{
        projectName: string;
        recommendation: string;
        groundedFactBasis: string;
      }>;
      skillsToLearn?: string[];
      tailoredResumeBullets?: Array<{
        targetSection: string;
        originalOrContext: string;
        tailoredBullet: string;
        groundedFactBasis: string;
      }>;
    }>(response.text, {});

    const matchedSkills = cleanStringArray(parsed.matchedSkills, 40);
    const missingSkills = cleanStringArray(parsed.missingSkills, 40);
    const totalConsidered = matchedSkills.length + missingSkills.length;
    const estimatedSkillOverlap =
      totalConsidered > 0
        ? Math.round((matchedSkills.length / totalConsidered) * 100)
        : 0;
    const rawScore = Math.round(Number(parsed.matchScore));
    const matchScore = Number.isFinite(rawScore)
      ? Math.max(0, Math.min(100, rawScore))
      : estimatedSkillOverlap;

    return {
      jobTitle: String(parsed.jobTitle || 'Target Role').trim().slice(0, 140),
      analysis: {
        overallSummary: String(parsed.overallSummary || '').trim().slice(0, 2000),
        matchScore,
        matchedSkills,
        missingSkills,
        missingTechnicalSkills: cleanStringArray(parsed.missingTechnicalSkills, 25),
        missingSoftSkills: cleanStringArray(parsed.missingSoftSkills, 15),
        experienceGaps: cleanStringArray(parsed.experienceGaps, 12),
        qualificationGaps: cleanStringArray(parsed.qualificationGaps, 12),
        missingKeywords: cleanStringArray(parsed.missingKeywords, 25),
        relevantProjects: Array.isArray(parsed.relevantProjects)
          ? parsed.relevantProjects.slice(0, 12)
          : [],
        relevantExperience: Array.isArray(parsed.relevantExperience)
          ? parsed.relevantExperience.slice(0, 12)
          : [],
        keywordAlignment: cleanStringArray(parsed.keywordAlignment, 30),
        suggestedImprovements: Array.isArray(parsed.suggestedImprovements)
          ? parsed.suggestedImprovements.slice(0, 12)
          : [],
        suggestedProjectImprovements: Array.isArray(parsed.suggestedProjectImprovements)
          ? parsed.suggestedProjectImprovements.slice(0, 10)
          : [],
        skillsToLearn: cleanStringArray(parsed.skillsToLearn, 15),
        tailoredResumeBullets: Array.isArray(parsed.tailoredResumeBullets)
          ? parsed.tailoredResumeBullets.slice(0, 10)
          : [],
        estimatedSkillOverlap,
      },
    };
  });
}

export async function generateAvatarScriptWithGemini(
  profile: ExtractedProfile,
  targetRole: string,
  language: string
): Promise<{
  script: string;
  sectionScripts: {
    intro: string;
    skills: string;
    experience: string;
    projects: string;
  };
}> {
  const key = hashPayload('avatar-script', {
    fullName: profile.fullName,
    targetRole,
    language,
  });

  return deduplicateInFlight(key, async () => {
    const ai = getClient();
    const response = await withRetry((model) =>
      ai.models.generateContent({
        model,
        contents: JSON.stringify({
          targetRole,
          language,
          profile,
        }),
        config: {
          systemInstruction: `Write a spoken-word digital presenter script in ${language} in first-person voice ("Hello, I am...").
The presenter introduces the candidate to recruiters and guides them through the portfolio.
STRICT RULES:
- Use ONLY verified facts from profile.
- Keep sentences natural and conversational for speech synthesis (no markdown, no bullet characters, no URLs).
- intro: 2-3 sentences greeting and value proposition.
- skills: 2 sentences summarizing core skills.
- experience: 2-3 sentences summarizing work history.
- projects: 2-3 sentences highlighting key projects.
- fullScript: cohesive 45-second spoken introduction combining the highlights.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              fullScript: { type: Type.STRING },
              intro: { type: Type.STRING },
              skills: { type: Type.STRING },
              experience: { type: Type.STRING },
              projects: { type: Type.STRING },
            },
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      fullScript?: string;
      intro?: string;
      skills?: string;
      experience?: string;
      projects?: string;
    };

    return {
      script: String(parsed.fullScript || '').trim().slice(0, 4000),
      sectionScripts: {
        intro: String(parsed.intro || '').trim().slice(0, 1200),
        skills: String(parsed.skills || '').trim().slice(0, 1200),
        experience: String(parsed.experience || '').trim().slice(0, 1200),
        projects: String(parsed.projects || '').trim().slice(0, 1200),
      },
    };
  });
}

export async function answerRecruiterQuestionWithGemini(
  question: string,
  publicPortfolioContext: {
    title: string;
    targetRole: string;
    fullName: string;
    professionalTitle: string;
    location: string;
    summary: string;
    recruiterSummary?: string;
    skills: string[];
    workExperience: ExtractedProfile['workExperience'];
    projects: ExtractedProfile['projects'];
    education: ExtractedProfile['education'];
    certifications: string[];
    achievements?: string[];
  },
  language: 'en' | 'hi' = 'en'
): Promise<string> {
  const clippedQ = question.trim().slice(0, 600);
  const langCode = language === 'hi' ? 'hi' : 'en';
  const key = hashPayload('public-ask', {
    clippedQ,
    langCode,
    name: publicPortfolioContext.fullName,
    title: publicPortfolioContext.title,
  });

  return deduplicateInFlight(key, async () => {
    const ai = getClient();
    const languageDirective =
      langCode === 'hi'
        ? 'Respond in clear, natural conversational Hindi (Devanagari script), while keeping technical tool/framework names (like React, TypeScript, Python, AWS) accurate in English.'
        : 'Respond in clear, professional English.';

    const response = await withRetry((model) =>
      ai.models.generateContent({
        model,
        contents: JSON.stringify({
          recruiterQuestion: clippedQ,
          preferredLanguage: langCode === 'hi' ? 'Hindi' : 'English',
          publicPortfolio: publicPortfolioContext,
        }),
        config: {
          systemInstruction: `You are the candidate portfolio presenter assistant answering a recruiter or visitor question. ${languageDirective} Answer concisely (2-4 sentences) using ONLY verified facts inside publicPortfolio. Never invent metrics, companies, skills, or availability. If the portfolio does not contain the answer, state clearly that it is not listed in the published portfolio and invite the visitor to reach out via the contact form.`,
        },
      })
    );

    return (
      response.text?.trim() ||
      (langCode === 'hi'
        ? 'यह जानकारी इस प्रकाशित पोर्टफोलियो में उपलब्ध नहीं है। कृपया नीचे दिए गए संपर्क फ़ॉर्म के माध्यम से सीधे संपर्क करें।'
        : 'That detail is not listed on this published portfolio. Please use the contact form to ask the candidate directly.')
    );
  });
}
