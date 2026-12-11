import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { aiRouter } from './server/routes/aiRoutes.ts';
import {
  avatarRouter,
  billingRouter,
  notificationsRouter,
  voiceAgentRouter,
} from './server/routes/featureRoutes.ts';
import { migrationRouter } from './server/routes/migrationRoutes.ts';
import { resumeRouter } from './server/routes/resumeRoutes.ts';
import { getVoiceAgentStatus } from './server/services/voiceAgentService.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Structured request observability log (excludes secrets, tokens, and PII)
  app.use((req, res, next) => {
    if (!req.path.startsWith('/api/')) {
      next();
      return;
    }
    const requestId = crypto.randomBytes(4).toString('hex');
    const startedAt = Date.now();
    res.setHeader('X-Request-Id', requestId);
    res.on('finish', () => {
      const durationMs = Date.now() - startedAt;
      console.info(
        JSON.stringify({
          ts: new Date().toISOString(),
          requestId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs,
        })
      );
    });
    next();
  });

  app.get('/api/health', (_req, res) => {
    const firebaseCfgPath = path.resolve(
      process.cwd(),
      'firebase-applet-config.json'
    );
    let firebaseProjectId = '';
    if (fs.existsSync(firebaseCfgPath)) {
      try {
        const parsed = JSON.parse(
          fs.readFileSync(firebaseCfgPath, 'utf8')
        ) as { projectId?: string };
        firebaseProjectId = parsed.projectId || '';
      } catch {
        // ignore
      }
    }

    res.json({
      ok: true,
      service: 'PortfolioAI',
      firebaseConfigured: Boolean(firebaseProjectId),
      firebaseProjectId,
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY &&
          process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
      ),
      stripeConfigured: Boolean(
        process.env.STRIPE_SECRET_KEY &&
          process.env.STRIPE_SECRET_KEY.trim().length > 8
      ),
      emailConfigured: Boolean(
        process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL
      ),
      elevenLabsConfigured: getVoiceAgentStatus().configured,
    });
  });

  // Stateless Firebase-verified AI, parsing, avatar, billing, voice agent, email & migration routes
  app.use('/api/resumes', resumeRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/avatar', avatarRouter);
  app.use('/api/billing', billingRouter);
  app.use('/api/voice-agent', voiceAgentRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/migration', migrationRouter);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PortfolioAI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PortfolioAI server:', err);
  process.exit(1);
});
