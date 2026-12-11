import { Router } from 'express';
import {
  extractBearerToken,
  requireAuth,
  requireVerifiedEmail,
  type AuthenticatedRequest,
} from '../services/authService.ts';
import {
  getAllAvatarProviderStatuses,
  getAvatarAdapter,
} from '../services/avatarProviderService.ts';
import {
  createStripeCheckoutSession,
  getBillingStatus,
  isEmailNotificationConfigured,
  sendContactNotificationEmail,
} from '../services/emailBillingService.ts';
import {
  buildBillingHistory,
  getUserPlanAndUsage,
  PLAN_CATALOG,
} from '../services/usageService.ts';
import {
  createVoiceAgentSignedSession,
  getPublicPortfolioKnowledge,
  getVoiceAgentStatus,
} from '../services/voiceAgentService.ts';
import type { AvatarProviderType, PlanTier } from '../../src/types/index.ts';

// ---------------------------------------------------------------------------
// Avatar Presenter Provider Routes (stateless; client saves state to Firestore)
// ---------------------------------------------------------------------------
export const avatarRouter = Router();

avatarRouter.get('/providers', requireAuth, (_req, res) => {
  res.json({ providers: getAllAvatarProviderStatuses() });
});

avatarRouter.post(
  '/render-video',
  requireAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const provider = (req.body?.provider || 'heygen') as AvatarProviderType;
    const script = String(req.body?.script || '').trim();
    const avatarStyle = String(req.body?.avatarStyle || 'studio_portrait');
    const voice = String(req.body?.voice || 'default');
    const language = String(req.body?.language || 'en-US');

    if (!script && provider !== 'browser_speech') {
      res.status(400).json({ error: 'Presenter script is required to render video.' });
      return;
    }

    const adapter = getAvatarAdapter(provider);
    const result = await adapter.generateVideo({
      userId: req.firebaseUser!.uid,
      script,
      avatarStyle,
      voice,
      language,
    });

    res.json({ result });
  }
);

avatarRouter.get(
  '/status/:provider/:jobId',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    const provider = String(req.params.provider || '') as AvatarProviderType;
    const jobId = String(req.params.jobId || '').trim();
    if (!['heygen', 'd_id', 'browser_speech'].includes(provider) || !jobId) {
      res.status(400).json({ error: 'Valid provider and jobId are required.' });
      return;
    }
    const adapter = getAvatarAdapter(provider);
    const result = await adapter.checkStatus(jobId);
    res.json({ result });
  }
);

// ---------------------------------------------------------------------------
// Billing Status, Plans, Usage Counters & Optional Stripe Checkout Routes
// ---------------------------------------------------------------------------
export const billingRouter = Router();

billingRouter.get('/status', requireAuth, (_req, res) => {
  res.json(getBillingStatus());
});

billingRouter.get('/plans', (_req, res) => {
  const billing = getBillingStatus();
  res.json({
    plans: Object.values(PLAN_CATALOG),
    billingConfigured: billing.billingConfigured,
    billingStatus: billing,
  });
});

billingRouter.get('/usage', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const idToken = extractBearerToken(req) || undefined;
    const summary = await getUserPlanAndUsage(req.firebaseUser!.uid, idToken);
    const billing = getBillingStatus();
    res.json({
      ...summary,
      billingConfigured: billing.billingConfigured,
      billingStatus: billing,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load usage summary.',
    });
  }
});

billingRouter.get('/history', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const idToken = extractBearerToken(req) || undefined;
    const { plan } = await getUserPlanAndUsage(req.firebaseUser!.uid, idToken);
    const billing = getBillingStatus();
    res.json({
      billingConfigured: billing.billingConfigured,
      billingStatus: billing,
      history: buildBillingHistory(plan, billing.billingConfigured),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load billing history.',
    });
  }
});

billingRouter.post(
  '/create-checkout-session',
  requireAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const plan = req.body?.plan as PlanTier;
    if (!['free', 'pro', 'career_pro'].includes(plan)) {
      res.status(400).json({ error: 'Invalid plan selected.' });
      return;
    }
    if (plan === 'free') {
      const billing = getBillingStatus();
      res.json({
        billingConfigured: billing.billingConfigured,
        mode: billing.mode,
        message: 'Free tier does not require a Stripe checkout session.',
      });
      return;
    }

    const origin =
      process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
        ? process.env.APP_URL
        : `${req.protocol}://${req.get('host')}`;

    const result = await createStripeCheckoutSession({
      uid: req.firebaseUser!.uid,
      email: req.firebaseUser!.email,
      plan,
      successUrl: `${origin}/dashboard?tab=upgrade&checkout=success`,
      cancelUrl: `${origin}/dashboard?tab=upgrade&checkout=cancelled`,
    });
    res.json(result);
  }
);

billingRouter.post(
  '/upgrade-request',
  requireAuth,
  requireVerifiedEmail,
  async (req: AuthenticatedRequest, res) => {
    const requestedPlan = String(req.body?.requestedPlan || '') as PlanTier;
    const note = String(req.body?.note || '')
      .trim()
      .slice(0, 300);

    if (!['pro', 'career_pro'].includes(requestedPlan)) {
      res.status(400).json({
        error: 'Please select Pro or Career Pro for an upgrade request.',
      });
      return;
    }

    try {
      const idToken = extractBearerToken(req) || undefined;
      const { plan: currentPlan } = await getUserPlanAndUsage(
        req.firebaseUser!.uid,
        idToken
      );
      const billing = getBillingStatus();
      const targetDef = PLAN_CATALOG[requestedPlan];

      res.json({
        ok: true,
        requestId: `upreq_${Date.now().toString(36)}`,
        requestedPlan,
        planName: targetDef.name,
        priceLabel: targetDef.priceLabel,
        note,
        status: 'pending_billing_setup',
        billingConfigured: billing.billingConfigured,
        mode: billing.mode,
        currentPlan,
        chargedAmountUsd: 0,
        recordedAt: new Date().toISOString(),
        message: billing.billingConfigured
          ? `Upgrade request recorded for ${targetDef.name} (${billing.mode === 'test' ? 'Stripe Test Mode' : 'Stripe Live'}). No charge was processed.`
          : `Upgrade request recorded for ${targetDef.name}. Live payments are not active until Stripe keys are configured, so your account remains on ${PLAN_CATALOG[currentPlan].name} with $0 charged.`,
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Unable to record upgrade request.',
      });
    }
  }
);

// ---------------------------------------------------------------------------
// ElevenLabs Conversational AI Voice Agent Readiness Routes (Public Portfolio Only)
// ---------------------------------------------------------------------------
export const voiceAgentRouter = Router();
const voiceSessionLimiter = new Map<string, number[]>();

voiceAgentRouter.get('/status', (_req, res) => {
  res.json(getVoiceAgentStatus());
});

voiceAgentRouter.get('/knowledge/:slug', async (req, res) => {
  const slug = String(req.params.slug || '').trim();
  if (!slug) {
    res.status(400).json({ error: 'Portfolio slug is required.' });
    return;
  }
  try {
    const knowledge = await getPublicPortfolioKnowledge(slug);
    if (!knowledge) {
      res.status(404).json({
        error: 'Published portfolio not found or recruiter assistant is disabled by the owner.',
      });
      return;
    }
    res.json({ knowledge });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load public portfolio knowledge.',
    });
  }
});

voiceAgentRouter.post('/session', async (req, res) => {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const hits = (voiceSessionLimiter.get(ip) || []).filter((t) => now - t < 60 * 1000);
  if (hits.length >= 10) {
    res.status(429).json({
      configured: getVoiceAgentStatus().configured,
      status: 'quota_exceeded',
      fallbackMode: 'text_qa',
      message: 'Too many voice session requests from this IP. Please wait a minute or use Text Q&A below.',
    });
    return;
  }
  hits.push(now);
  voiceSessionLimiter.set(ip, hits);

  const slug = String(req.body?.slug || '').trim();
  const language = req.body?.language === 'hi' ? 'hi' : 'en';

  if (!slug) {
    res.status(400).json({ error: 'Published portfolio slug is required.' });
    return;
  }

  const session = await createVoiceAgentSignedSession({ slug, language });
  if (session.status === 'not_found') {
    res.status(404).json(session);
    return;
  }
  if (session.status === 'disabled') {
    res.status(403).json(session);
    return;
  }
  if (session.status === 'awaiting_credentials') {
    res.status(501).json(session);
    return;
  }
  if (session.status === 'quota_exceeded') {
    res.status(402).json(session);
    return;
  }
  if (session.status === 'upstream_error') {
    res.status(502).json(session);
    return;
  }
  res.json(session);
});

// ---------------------------------------------------------------------------
// Modular Email Notification Route (requires RESEND_API_KEY, otherwise clean noop)
// ---------------------------------------------------------------------------
export const notificationsRouter = Router();
const emailLimiter = new Map<string, number[]>();

notificationsRouter.get('/status', requireAuth, (_req, res) => {
  res.json({ emailConfigured: isEmailNotificationConfigured() });
});

notificationsRouter.post('/contact-email', async (req, res) => {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const hits = (emailLimiter.get(ip) || []).filter((t) => now - t < 15 * 60 * 1000);
  if (hits.length >= 6) {
    res.status(429).json({ error: 'Notification rate limit exceeded.' });
    return;
  }
  hits.push(now);
  emailLimiter.set(ip, hits);

  const recipientEmail = String(req.body?.recipientEmail || '').trim();
  const portfolioTitle = String(req.body?.portfolioTitle || 'Portfolio').trim();
  const senderName = String(req.body?.senderName || '').trim();
  const senderEmail = String(req.body?.senderEmail || '').trim();
  const subject = String(req.body?.subject || 'Portfolio Inquiry').trim();
  const messagePreview = String(req.body?.message || '').trim();

  if (!recipientEmail || !senderName || !senderEmail || !messagePreview) {
    res.status(400).json({ error: 'Missing required email fields.' });
    return;
  }

  const result = await sendContactNotificationEmail({
    recipientEmail,
    portfolioTitle,
    senderName,
    senderEmail,
    subject,
    messagePreview,
  });
  res.json(result);
});
