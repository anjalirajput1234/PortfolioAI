import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { dbRepo } from '../db/repository.ts';
import {
  requireAdmin,
  requireAuth,
  type AuthenticatedRequest,
} from '../services/authService.ts';
import { readLegacyUploadsForMigration } from '../services/resumeParserService.ts';
import type { PublicPortfolioSnapshot } from '../../src/types/index.ts';

export const migrationRouter = Router();

const VERIFIED_MARKER_PATH = path.resolve(
  process.cwd(),
  'data',
  '.migration-verified.json'
);

// Public read-only demo sample portfolio (from local JSON store until migrated to Firestore)
migrationRouter.get('/legacy-demo', (_req, res) => {
  const db = dbRepo.read();
  const demoPortfolio = db.portfolios.find(
    (p) => p.slug === 'alex-rivera-demo' && p.publicationStatus === 'published'
  );
  const demoResume = db.resumes.find((r) => r.userId === demoPortfolio?.userId);
  const demoAvatar = db.avatarSettings.find(
    (a) => a.userId === demoPortfolio?.userId
  );

  if (!demoPortfolio || !demoResume) {
    res.status(404).json({ error: 'Sample portfolio data is not available.' });
    return;
  }

  const safeProfile = {
    ...demoPortfolio.profileData,
    email: demoPortfolio.visibility.showEmail
      ? demoPortfolio.profileData.email
      : '',
    phone: demoPortfolio.visibility.showPhone
      ? demoPortfolio.profileData.phone
      : '',
  };

  const publicSnapshot: PublicPortfolioSnapshot = {
    portfolioId: demoPortfolio.portfolioId,
    userId: demoPortfolio.userId,
    slug: demoPortfolio.slug,
    title: demoPortfolio.title,
    targetRole: demoPortfolio.targetRole,
    templateId: demoPortfolio.templateId,
    profileData: safeProfile,
    content: demoPortfolio.content,
    theme: demoPortfolio.theme,
    visibility: demoPortfolio.visibility,
    seo: demoPortfolio.seo,
    publicationStatus: 'published',
    publishedAt: demoPortfolio.publishedAt,
    updatedAt: demoPortfolio.updatedAt,
    avatarPresenter:
      demoPortfolio.visibility.showAvatarPresenter && demoAvatar?.enabledOnPublic
        ? {
            avatarStyle: demoAvatar.avatarStyle,
            voice: demoAvatar.voice,
            language: demoAvatar.language,
            script: demoAvatar.script,
            sectionScripts: demoAvatar.sectionScripts,
            provider: demoAvatar.provider,
            generationStatus: demoAvatar.generationStatus,
            videoUrl: demoAvatar.videoUrl,
          }
        : null,
  };

  res.json({
    resume: demoResume,
    portfolio: demoPortfolio,
    publicSnapshot,
  });
});

// Admin-only legacy store export for one-click migration into Cloud Firestore & Storage
migrationRouter.get(
  '/legacy-data',
  requireAuth,
  requireAdmin,
  async (_req: AuthenticatedRequest, res) => {
    const db = dbRepo.read();
    const sanitizedUsers = db.users.map(({ passwordHash: _ignored, ...safe }) => safe);
    const legacyFiles = await readLegacyUploadsForMigration(db.resumes);

    res.json({
      alreadyVerified: fs.existsSync(VERIFIED_MARKER_PATH),
      users: sanitizedUsers,
      subscriptions: db.subscriptions,
      resumes: db.resumes,
      portfolios: db.portfolios,
      avatarSettings: db.avatarSettings,
      messages: db.messages,
      analytics: db.analytics,
      activities: db.activities,
      legacyFiles,
    });
  }
);

migrationRouter.get(
  '/status',
  requireAuth,
  (_req: AuthenticatedRequest, res) => {
    let verifiedInfo: Record<string, unknown> | null = null;
    if (fs.existsSync(VERIFIED_MARKER_PATH)) {
      try {
        verifiedInfo = JSON.parse(
          fs.readFileSync(VERIFIED_MARKER_PATH, 'utf8')
        ) as Record<string, unknown>;
      } catch {
        verifiedInfo = { verified: true };
      }
    }
    res.json({
      migrated: Boolean(verifiedInfo),
      verifiedInfo,
      legacyRecordCounts: {
        users: dbRepo.read().users.length,
        resumes: dbRepo.read().resumes.length,
        portfolios: dbRepo.read().portfolios.length,
      },
    });
  }
);

migrationRouter.post(
  '/mark-verified',
  requireAuth,
  requireAdmin,
  async (req: AuthenticatedRequest, res) => {
    const marker = {
      verified: true,
      verifiedAt: new Date().toISOString(),
      verifiedBy: req.firebaseUser!.email,
      migratedUsers: Number(req.body?.migratedUsers || 0),
      migratedResumes: Number(req.body?.migratedResumes || 0),
      migratedPortfolios: Number(req.body?.migratedPortfolios || 0),
      migratedFiles: Number(req.body?.migratedFiles || 0),
    };
    await fs.promises.mkdir(path.dirname(VERIFIED_MARKER_PATH), {
      recursive: true,
    });
    await fs.promises.writeFile(
      VERIFIED_MARKER_PATH,
      JSON.stringify(marker, null, 2),
      'utf8'
    );
    res.json({ ok: true, marker });
  }
);
