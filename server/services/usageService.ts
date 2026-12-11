import type {
  BillingHistoryEntry,
  PlanTier,
  TemplateId,
  UsageCounters,
} from '../../src/types/index.ts';
import {
  getFirestoreDocRest,
  upsertFirestoreDocWithServerTimeRest,
} from './firestoreRestService.ts';

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  priceMonthlyUsd: number;
  priceLabel: string;
  description: string;
  limits: {
    maxPortfolios: number;
    maxResumes: number;
    aiEditsPerMonth: number;
    resumeAnalysesPerMonth: number;
    jobMatchesPerMonth: number;
    allowedTemplates: TemplateId[];
    jobMatchingEnabled: boolean;
    customThemeEnabled: boolean;
    externalAvatarVideoEnabled: boolean;
    voiceAgentEnabled: boolean;
  };
}

export const ALL_TEMPLATES: TemplateId[] = [
  'modern-professional',
  'creative-portfolio',
  'developer-portfolio',
  'minimal-professional',
  'aiml-engineer',
  'product-manager',
  'student-fresher',
];

export const PLAN_CATALOG: Record<PlanTier, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free Starter',
    priceMonthlyUsd: 0,
    priceLabel: '$0 / month',
    description:
      'Essential resume parsing, AI review, and live portfolio publishing.',
    limits: {
      maxPortfolios: 2,
      maxResumes: 3,
      aiEditsPerMonth: 25,
      resumeAnalysesPerMonth: 5,
      jobMatchesPerMonth: 5,
      allowedTemplates: ALL_TEMPLATES,
      jobMatchingEnabled: true,
      customThemeEnabled: true,
      externalAvatarVideoEnabled: false,
      voiceAgentEnabled: true,
    },
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    priceMonthlyUsd: 19,
    priceLabel: '$19 / month',
    description:
      'Built for active job seekers running multiple role-specific portfolios and job matches.',
    limits: {
      maxPortfolios: 10,
      maxResumes: 15,
      aiEditsPerMonth: 250,
      resumeAnalysesPerMonth: 50,
      jobMatchesPerMonth: 60,
      allowedTemplates: ALL_TEMPLATES,
      jobMatchingEnabled: true,
      customThemeEnabled: true,
      externalAvatarVideoEnabled: false,
      voiceAgentEnabled: true,
    },
  },
  career_pro: {
    id: 'career_pro',
    name: 'Career Pro',
    priceMonthlyUsd: 39,
    priceLabel: '$39 / month',
    description:
      'High-volume AI career studio with video presenter providers and custom domains.',
    limits: {
      maxPortfolios: 100,
      maxResumes: 50,
      aiEditsPerMonth: 1000,
      resumeAnalysesPerMonth: 250,
      jobMatchesPerMonth: 250,
      allowedTemplates: ALL_TEMPLATES,
      jobMatchingEnabled: true,
      customThemeEnabled: true,
      externalAvatarVideoEnabled: true,
      voiceAgentEnabled: true,
    },
  },
};

export type UsageActionType = 'ai_edit' | 'resume_analysis' | 'job_match';

const memoryUsageCache = new Map<string, UsageCounters>();

export function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function defaultCounters(uid: string, monthKey: string): UsageCounters {
  return {
    userId: uid,
    monthKey,
    aiEditsUsed: 0,
    resumeAnalysesUsed: 0,
    jobMatchesUsed: 0,
    updatedAt: new Date().toISOString(),
  };
}

export async function getUserPlanAndUsage(
  uid: string,
  idToken?: string
): Promise<{
  plan: PlanTier;
  planDef: PlanDefinition;
  usage: UsageCounters;
  remaining: {
    aiEditsRemaining: number;
    resumeAnalysesRemaining: number;
    jobMatchesRemaining: number;
  };
}> {
  const monthKey = currentMonthKey();

  const [subDoc, usageDoc] = await Promise.all([
    idToken ? getFirestoreDocRest('subscriptions', uid, idToken) : Promise.resolve(null),
    idToken ? getFirestoreDocRest('usage', uid, idToken) : Promise.resolve(null),
  ]);

  const rawPlan = String(subDoc?.plan || 'free');
  const plan: PlanTier = ['free', 'pro', 'career_pro'].includes(rawPlan)
    ? (rawPlan as PlanTier)
    : 'free';
  const planDef = PLAN_CATALOG[plan];

  const cached = memoryUsageCache.get(uid);
  let usage = defaultCounters(uid, monthKey);

  if (usageDoc && String(usageDoc.monthKey || '') === monthKey) {
    usage = {
      userId: uid,
      monthKey,
      aiEditsUsed: Math.max(0, Number(usageDoc.aiEditsUsed || 0)),
      resumeAnalysesUsed: Math.max(0, Number(usageDoc.resumeAnalysesUsed || 0)),
      jobMatchesUsed: Math.max(0, Number(usageDoc.jobMatchesUsed || 0)),
      updatedAt: String(usageDoc.updatedAt || new Date().toISOString()),
    };
  }

  if (cached && cached.monthKey === monthKey) {
    usage = {
      userId: uid,
      monthKey,
      aiEditsUsed: Math.max(usage.aiEditsUsed, cached.aiEditsUsed),
      resumeAnalysesUsed: Math.max(usage.resumeAnalysesUsed, cached.resumeAnalysesUsed),
      jobMatchesUsed: Math.max(usage.jobMatchesUsed, cached.jobMatchesUsed),
      updatedAt: cached.updatedAt,
    };
  }

  memoryUsageCache.set(uid, usage);

  return {
    plan,
    planDef,
    usage,
    remaining: {
      aiEditsRemaining: Math.max(0, planDef.limits.aiEditsPerMonth - usage.aiEditsUsed),
      resumeAnalysesRemaining: Math.max(
        0,
        planDef.limits.resumeAnalysesPerMonth - usage.resumeAnalysesUsed
      ),
      jobMatchesRemaining: Math.max(
        0,
        planDef.limits.jobMatchesPerMonth - usage.jobMatchesUsed
      ),
    },
  };
}

export async function enforceUsageQuota(
  uid: string,
  idToken: string | undefined,
  action: UsageActionType
): Promise<{
  allowed: boolean;
  plan: PlanTier;
  limit: number;
  used: number;
  message?: string;
}> {
  const { plan, planDef, usage } = await getUserPlanAndUsage(uid, idToken);

  if (action === 'ai_edit') {
    const limit = planDef.limits.aiEditsPerMonth;
    if (usage.aiEditsUsed >= limit) {
      return {
        allowed: false,
        plan,
        limit,
        used: usage.aiEditsUsed,
        message: `Monthly AI edit limit (${limit}) reached on your ${planDef.name} plan. Upgrade your plan or wait until next month.`,
      };
    }
    return { allowed: true, plan, limit, used: usage.aiEditsUsed };
  }

  if (action === 'resume_analysis') {
    const limit = planDef.limits.resumeAnalysesPerMonth;
    if (usage.resumeAnalysesUsed >= limit) {
      return {
        allowed: false,
        plan,
        limit,
        used: usage.resumeAnalysesUsed,
        message: `Monthly AI resume analysis limit (${limit}) reached on your ${planDef.name} plan.`,
      };
    }
    return { allowed: true, plan, limit, used: usage.resumeAnalysesUsed };
  }

  const limit = planDef.limits.jobMatchesPerMonth;
  if (usage.jobMatchesUsed >= limit) {
    return {
      allowed: false,
      plan,
      limit,
      used: usage.jobMatchesUsed,
      message: `Monthly job match limit (${limit}) reached on your ${planDef.name} plan.`,
    };
  }
  return { allowed: true, plan, limit, used: usage.jobMatchesUsed };
}

export async function recordUsageConsumption(
  uid: string,
  idToken: string | undefined,
  action: UsageActionType
): Promise<UsageCounters> {
  const { usage } = await getUserPlanAndUsage(uid, idToken);
  const updated: UsageCounters = {
    ...usage,
    aiEditsUsed:
      action === 'ai_edit' ? usage.aiEditsUsed + 1 : usage.aiEditsUsed,
    resumeAnalysesUsed:
      action === 'resume_analysis'
        ? usage.resumeAnalysesUsed + 1
        : usage.resumeAnalysesUsed,
    jobMatchesUsed:
      action === 'job_match' ? usage.jobMatchesUsed + 1 : usage.jobMatchesUsed,
    updatedAt: new Date().toISOString(),
  };

  memoryUsageCache.set(uid, updated);

  if (idToken) {
    await upsertFirestoreDocWithServerTimeRest(
      'usage',
      uid,
      {
        userId: updated.userId,
        monthKey: updated.monthKey,
        aiEditsUsed: updated.aiEditsUsed,
        resumeAnalysesUsed: updated.resumeAnalysesUsed,
        jobMatchesUsed: updated.jobMatchesUsed,
      },
      ['updatedAt'],
      idToken
    );
  }

  return updated;
}

export function buildBillingHistory(plan: PlanTier, billingConfigured: boolean): BillingHistoryEntry[] {
  const currentYearMonth = currentMonthKey();
  if (plan === 'free') {
    return [
      {
        id: `bh_free_${currentYearMonth}`,
        date: new Date().toISOString(),
        plan: 'free',
        amountLabel: '$0.00',
        status: 'free_tier',
        description: 'Free Starter Plan — active monthly workspace quota',
      },
    ];
  }

  return [
    {
      id: `bh_${plan}_${currentYearMonth}`,
      date: new Date().toISOString(),
      plan,
      amountLabel: `$${PLAN_CATALOG[plan].priceMonthlyUsd}.00`,
      status: billingConfigured ? 'paid' : 'pending_provider',
      description: `${PLAN_CATALOG[plan].name} subscription`,
    },
  ];
}
