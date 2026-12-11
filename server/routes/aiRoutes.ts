import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import {
  extractBearerToken,
  requireAuth,
  requireVerifiedEmail,
  type AuthenticatedRequest,
} from '../services/authService.ts';
import {
  analyzeJobMatchWithGemini,
  analyzeResumeImprovementWithGemini,
  answerRecruiterQuestionWithGemini,
  generateAvatarScriptWithGemini,
  generatePortfolioContentWithGemini,
  improveResumeBulletWithGemini,
  improveSectionWithGemini,
} from '../services/geminiService.ts';
import {
  extractResumeText,
  MAX_RESUME_BYTES,
} from '../services/resumeParserService.ts';
import {
  enforceUsageQuota,
  recordUsageConsumption,
} from '../services/usageService.ts';
import { getPublicPortfolioKnowledge } from '../services/voiceAgentService.ts';
import type {
  ExtractedProfile,
  PortfolioRecord,
  WritingTone,
} from '../../src/types/index.ts';

export const aiRouter = Router();

const publicAskLimiter = new Map<string, number[]>();

const jdUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_BYTES },
});

function optionalJdUpload(
  req: AuthenticatedRequest,
  res: import('express').Response,
  next: import('express').NextFunction
) {
  if (req.is('multipart/form-data')) {
    jdUpload.single('jdFile')(req, res, (err) => {
      if (err) {
        res.status(400).json({
          error:
            err instanceof Error
              ? err.message
              : 'Failed to read uploaded job description file.',
        });
        return;
      }
      next();
    });
    return;
  }
  next();
}

aiRouter.post(
  '/generate-portfolio',
  requireAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const idToken = extractBearerToken(req) || undefined;

    const approvedProfile = req.body?.approvedProfile as
      | ExtractedProfile
      | undefined;
    const targetRole = String(req.body?.targetRole || '').trim();
    const tone = (req.body?.tone || 'professional') as WritingTone;

    if (!approvedProfile || !approvedProfile.fullName) {
      res.status(400).json({
        error: 'An approved profile with full name is required to generate portfolio copy.',
      });
      return;
    }
    if (!targetRole) {
      res.status(400).json({ error: 'Target role is required.' });
      return;
    }

    const quota = await enforceUsageQuota(uid, idToken, 'ai_edit');
    if (!quota.allowed) {
      res.status(403).json({
        code: 'PLAN_LIMIT_REACHED',
        plan: quota.plan,
        limit: quota.limit,
        used: quota.used,
        error: quota.message,
      });
      return;
    }

    try {
      const result = await generatePortfolioContentWithGemini(
        approvedProfile,
        targetRole.slice(0, 140),
        tone
      );
      await recordUsageConsumption(uid, idToken, 'ai_edit').catch(() => undefined);
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Gemini failed to generate portfolio content. Please retry.',
      });
    }
  }
);

aiRouter.post(
  '/improve-section',
  requireAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const idToken = extractBearerToken(req) || undefined;

    const sectionName = String(req.body?.sectionName || 'aboutBio').trim();
    const currentText = String(req.body?.currentText || '').trim();
    const instruction = String(req.body?.instruction || '').trim();
    const tone = (req.body?.tone || 'professional') as WritingTone;
    const mode = req.body?.mode === 'grammar' ? 'grammar' : 'rewrite';
    const approvedProfile = req.body?.approvedProfile as
      | ExtractedProfile
      | undefined;

    if (!currentText) {
      res.status(400).json({ error: 'Current section text is required.' });
      return;
    }
    if (!approvedProfile) {
      res.status(400).json({ error: 'Approved profile context is required.' });
      return;
    }

    const quota = await enforceUsageQuota(uid, idToken, 'ai_edit');
    if (!quota.allowed) {
      res.status(403).json({
        code: 'PLAN_LIMIT_REACHED',
        plan: quota.plan,
        limit: quota.limit,
        used: quota.used,
        error: quota.message,
      });
      return;
    }

    try {
      const suggestion = await improveSectionWithGemini(
        sectionName.slice(0, 60),
        currentText.slice(0, 5000),
        (instruction || (mode === 'grammar' ? 'Fix grammar and spelling cleanly.' : 'Make sharper and clearer for recruiters.')).slice(0, 500),
        tone,
        approvedProfile,
        mode
      );
      await recordUsageConsumption(uid, idToken, 'ai_edit').catch(() => undefined);
      res.json(suggestion);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'AI content improvement failed. Existing content was preserved.',
      });
    }
  }
);

aiRouter.post(
  '/analyze-resume',
  requireAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const idToken = extractBearerToken(req) || undefined;

    const profile = req.body?.profile as ExtractedProfile | undefined;
    const rawText = String(req.body?.rawText || '').trim();
    const targetRole = String(req.body?.targetRole || '').trim();

    if (!profile || (!profile.fullName && !profile.summary && !profile.workExperience?.length)) {
      res.status(400).json({
        error: 'Parsed or approved resume profile data is required for AI resume analysis.',
      });
      return;
    }

    const quota = await enforceUsageQuota(uid, idToken, 'resume_analysis');
    if (!quota.allowed) {
      res.status(403).json({
        code: 'PLAN_LIMIT_REACHED',
        plan: quota.plan,
        limit: quota.limit,
        used: quota.used,
        error: quota.message,
      });
      return;
    }

    try {
      const report = await analyzeResumeImprovementWithGemini(
        profile,
        rawText,
        targetRole.slice(0, 140)
      );
      await recordUsageConsumption(uid, idToken, 'resume_analysis').catch(() => undefined);
      res.json(report);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Resume improvement analysis failed. Please retry.',
      });
    }
  }
);

aiRouter.post(
  '/improve-bullet',
  requireAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const idToken = extractBearerToken(req) || undefined;

    const sectionRaw = String(req.body?.section || 'experience');
    const section =
      sectionRaw === 'project' || sectionRaw === 'summary' ? sectionRaw : 'experience';
    const itemLabel = String(req.body?.itemLabel || section).trim();
    const originalText = String(req.body?.originalText || '').trim();
    const instruction = String(req.body?.instruction || '').trim();
    const profile = req.body?.profile as ExtractedProfile | undefined;

    if (!originalText) {
      res.status(400).json({ error: 'Original bullet text is required.' });
      return;
    }
    if (!profile) {
      res.status(400).json({ error: 'Resume profile context is required.' });
      return;
    }

    const quota = await enforceUsageQuota(uid, idToken, 'ai_edit');
    if (!quota.allowed) {
      res.status(403).json({
        code: 'PLAN_LIMIT_REACHED',
        plan: quota.plan,
        limit: quota.limit,
        used: quota.used,
        error: quota.message,
      });
      return;
    }

    try {
      const result = await improveResumeBulletWithGemini(
        section,
        itemLabel.slice(0, 140),
        originalText.slice(0, 1500),
        instruction.slice(0, 500),
        profile
      );
      await recordUsageConsumption(uid, idToken, 'ai_edit').catch(() => undefined);
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to rewrite bullet point.',
      });
    }
  }
);

aiRouter.post(
  '/job-match',
  requireAuth,
  requireVerifiedEmail,
  optionalJdUpload,
  async (req: AuthenticatedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const idToken = extractBearerToken(req) || undefined;

    let jobDescription = String(req.body?.jobDescription || '').trim();
    let portfolio = req.body?.portfolio as
      | Pick<PortfolioRecord, 'title' | 'profileData'>
      | string
      | undefined;

    if (typeof portfolio === 'string') {
      try {
        portfolio = JSON.parse(portfolio) as Pick<PortfolioRecord, 'title' | 'profileData'>;
      } catch {
        portfolio = undefined;
      }
    }

    if (req.file) {
      const ext = path.extname(req.file.originalname || '').toLowerCase();
      try {
        if (ext === '.txt' || ext === '.md') {
          const text = req.file.buffer.toString('utf8').trim();
          jobDescription = jobDescription ? `${jobDescription}\n\n${text}` : text;
        } else if (ext === '.pdf' || ext === '.docx') {
          const extracted = await extractResumeText(req.file.buffer, ext);
          const text = extracted.text.trim();
          jobDescription = jobDescription ? `${jobDescription}\n\n${text}` : text;
        } else {
          res.status(400).json({
            error: 'Unsupported JD file type. Please upload a .txt, .pdf, or .docx file.',
          });
          return;
        }
      } catch (fileErr) {
        res.status(400).json({
          error:
            fileErr instanceof Error
              ? fileErr.message
              : 'Could not extract text from uploaded job description file.',
        });
        return;
      }
    }

    if (jobDescription.length < 40) {
      res.status(400).json({
        error: 'Please paste or upload a full job description (at least 40 characters).',
      });
      return;
    }
    if (!portfolio || !portfolio.profileData) {
      res.status(400).json({
        error: 'Selected portfolio profile data is required.',
      });
      return;
    }

    const quota = await enforceUsageQuota(uid, idToken, 'job_match');
    if (!quota.allowed) {
      res.status(403).json({
        code: 'PLAN_LIMIT_REACHED',
        plan: quota.plan,
        limit: quota.limit,
        used: quota.used,
        error: quota.message,
      });
      return;
    }

    try {
      const result = await analyzeJobMatchWithGemini(jobDescription, portfolio);
      await recordUsageConsumption(uid, idToken, 'job_match').catch(() => undefined);
      res.json({ ...result, extractedJobDescription: jobDescription.slice(0, 16000) });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Job match analysis failed. Please retry.',
      });
    }
  }
);

aiRouter.post(
  '/avatar-script',
  requireAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const uid = req.firebaseUser!.uid;
    const idToken = extractBearerToken(req) || undefined;

    const profile = req.body?.profile as ExtractedProfile | undefined;
    const targetRole = String(req.body?.targetRole || 'Candidate').trim();
    const language = String(req.body?.language || 'English').trim();

    if (!profile || !profile.fullName) {
      res.status(400).json({
        error: 'Approved profile data is required to generate an AI presenter script.',
      });
      return;
    }

    const quota = await enforceUsageQuota(uid, idToken, 'ai_edit');
    if (!quota.allowed) {
      res.status(403).json({
        code: 'PLAN_LIMIT_REACHED',
        plan: quota.plan,
        limit: quota.limit,
        used: quota.used,
        error: quota.message,
      });
      return;
    }

    try {
      const result = await generateAvatarScriptWithGemini(
        profile,
        targetRole.slice(0, 140),
        language.slice(0, 40)
      );
      await recordUsageConsumption(uid, idToken, 'ai_edit').catch(() => undefined);
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'Failed to generate presenter script.',
      });
    }
  }
);

aiRouter.post('/public-ask', async (req, res) => {
  const clientKey = req.ip || 'unknown';
  const nowMs = Date.now();
  const hits = (publicAskLimiter.get(clientKey) || []).filter(
    (ts) => nowMs - ts < 60 * 1000
  );
  if (hits.length >= 12) {
    res.status(429).json({
      error: 'Too many questions asked in the last minute. Please pause briefly.',
    });
    return;
  }
  hits.push(nowMs);
  publicAskLimiter.set(clientKey, hits);

  const question = String(req.body?.question || '').trim();
  if (question.length < 3) {
    res.status(400).json({ error: 'Please enter a specific question.' });
    return;
  }

  const language = req.body?.language === 'hi' ? 'hi' : 'en';
  const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim() : '';
  const ctx = req.body?.portfolioContext as
    | {
        title?: string;
        targetRole?: string;
        fullName?: string;
        professionalTitle?: string;
        location?: string;
        summary?: string;
        recruiterSummary?: string;
        skills?: string[];
        workExperience?: ExtractedProfile['workExperience'];
        projects?: ExtractedProfile['projects'];
        education?: ExtractedProfile['education'];
        certifications?: string[];
        achievements?: string[];
      }
    | undefined;

  let authoritativeContext: {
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
  } | null = null;

  if (slug) {
    const pubKnowledge = await getPublicPortfolioKnowledge(slug).catch(() => null);
    if (pubKnowledge) {
      authoritativeContext = {
        title: pubKnowledge.portfolioTitle.slice(0, 160),
        targetRole: pubKnowledge.targetRole.slice(0, 160),
        fullName: pubKnowledge.candidate.fullName.slice(0, 120),
        professionalTitle: pubKnowledge.candidate.professionalTitle.slice(0, 140),
        location: pubKnowledge.candidate.location.slice(0, 120),
        summary: pubKnowledge.summary.slice(0, 3000),
        recruiterSummary: pubKnowledge.recruiterSummary.slice(0, 2000),
        skills: [
          ...pubKnowledge.skills.technical,
          ...pubKnowledge.skills.soft,
        ].slice(0, 60),
        workExperience: pubKnowledge.experience.map((exp, idx) => ({
          id: `exp_${idx}`,
          company: exp.company,
          position: exp.position,
          startDate: exp.period.split('–')[0]?.trim() || '',
          endDate: exp.period.split('–')[1]?.trim() || '',
          description: exp.highlights,
          achievements: [],
        })),
        projects: pubKnowledge.projects.map((proj, idx) => ({
          id: `proj_${idx}`,
          name: proj.name,
          role: proj.role,
          description: proj.description,
          technologies: proj.technologies,
          liveUrl: proj.liveUrl || '',
          githubUrl: proj.githubUrl || '',
        })),
        education: pubKnowledge.education.map((edu, idx) => ({
          id: `edu_${idx}`,
          institution: edu.institution,
          degree: edu.degree,
          fieldOfStudy: edu.fieldOfStudy,
          startDate: edu.period.split('–')[0]?.trim() || '',
          endDate: edu.period.split('–')[1]?.trim() || '',
          grade: '',
        })),
        certifications: pubKnowledge.certifications.slice(0, 20),
        achievements: pubKnowledge.achievements.slice(0, 20),
      };
    }
  }

  if (!authoritativeContext && (!ctx || !ctx.fullName)) {
    res.status(400).json({ error: 'Public portfolio context is required.' });
    return;
  }

  const finalContext = authoritativeContext || {
    title: String(ctx?.title || '').slice(0, 160),
    targetRole: String(ctx?.targetRole || '').slice(0, 160),
    fullName: String(ctx?.fullName || '').slice(0, 120),
    professionalTitle: String(ctx?.professionalTitle || '').slice(0, 140),
    location: String(ctx?.location || '').slice(0, 120),
    summary: String(ctx?.summary || '').slice(0, 3000),
    recruiterSummary: String(ctx?.recruiterSummary || '').slice(0, 2000),
    skills: Array.isArray(ctx?.skills) ? ctx.skills.map(String).slice(0, 60) : [],
    workExperience: Array.isArray(ctx?.workExperience)
      ? ctx.workExperience.slice(0, 15)
      : [],
    projects: Array.isArray(ctx?.projects) ? ctx.projects.slice(0, 15) : [],
    education: Array.isArray(ctx?.education) ? ctx.education.slice(0, 10) : [],
    certifications: Array.isArray(ctx?.certifications)
      ? ctx.certifications.map(String).slice(0, 20)
      : [],
    achievements: Array.isArray(ctx?.achievements)
      ? ctx.achievements.map(String).slice(0, 20)
      : [],
  };

  try {
    const answer = await answerRecruiterQuestionWithGemini(
      question,
      finalContext,
      language
    );
    res.json({ answer });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to process question right now.',
    });
  }
});
