import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Info,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import { createNotification } from '../../services/firestoreRepository';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  BillingHistoryEntry,
  PlanTier,
  UsageCounters,
} from '../../types';

interface PlanLimitsShape {
  maxPortfolios: number;
  maxResumes: number;
  aiEditsPerMonth: number;
  resumeAnalysesPerMonth: number;
  jobMatchesPerMonth: number;
  jobMatchingEnabled: boolean;
  customThemeEnabled: boolean;
  externalAvatarVideoEnabled: boolean;
  voiceAgentEnabled: boolean;
}

interface PlanCatalogItem {
  id: PlanTier;
  name: string;
  priceMonthlyUsd: number;
  priceLabel: string;
  description: string;
  limits: PlanLimitsShape;
}

interface BillingStatusShape {
  billingConfigured: boolean;
  secretKeyConfigured: boolean;
  proPriceConfigured: boolean;
  careerProPriceConfigured: boolean;
  mode: 'unconfigured' | 'test' | 'live';
  provider: 'stripe';
  message: string;
}

interface UpgradeRequestReceipt {
  requestId: string;
  requestedPlan: PlanTier;
  planName: string;
  priceLabel: string;
  note: string;
  status: string;
  currentPlan: PlanTier;
  chargedAmountUsd: number;
  recordedAt: string;
  message: string;
}

interface UpgradeViewProps {
  portfoliosCount: number;
  resumesCount: number;
}

function buildPlanFeatureList(limits: PlanLimitsShape): string[] {
  const list = [
    `Up to ${limits.maxPortfolios} portfolios`,
    `Up to ${limits.maxResumes} resume versions`,
    `${limits.aiEditsPerMonth} AI portfolio edits & scripts / month`,
    `${limits.resumeAnalysesPerMonth} AI resume reviews & scores / month`,
    `${limits.jobMatchesPerMonth} AI job description matches / month`,
    'All 7 responsive portfolio templates & custom sections',
  ];
  if (limits.voiceAgentEnabled) {
    list.push('ElevenLabs voice agent & Recruiter Q&A readiness');
  }
  if (limits.externalAvatarVideoEnabled) {
    list.push('External AI Video Avatar (HeyGen / D-ID) support');
  }
  return list;
}

export function UpgradeView({
  portfoliosCount,
  resumesCount,
}: UpgradeViewProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const [plans, setPlans] = useState<PlanCatalogItem[]>([]);
  const [currentPlan, setCurrentPlan] = useState<PlanTier>('free');
  const [limits, setLimits] = useState<PlanLimitsShape | null>(null);
  const [usage, setUsage] = useState<UsageCounters | null>(null);
  const [history, setHistory] = useState<BillingHistoryEntry[]>([]);
  const [billingStatus, setBillingStatus] = useState<BillingStatusShape>({
    billingConfigured: false,
    secretKeyConfigured: false,
    proPriceConfigured: false,
    careerProPriceConfigured: false,
    mode: 'unconfigured',
    provider: 'stripe',
    message:
      'Live payments are inactive until Stripe credentials are configured in server secrets.',
  });
  const [loading, setLoading] = useState(true);
  const [checkingOut, setCheckingOut] = useState<PlanTier | null>(null);

  // Configure Stripe / Test Mode + Non-Production Upgrade Request state
  const [setupOpen, setSetupOpen] = useState(false);
  const [requestPlan, setRequestPlan] = useState<'pro' | 'career_pro'>('pro');
  const [requestNote, setRequestNote] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestReceipt, setRequestReceipt] =
    useState<UpgradeRequestReceipt | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    Promise.all([
      apiRequest<{
        plans: PlanCatalogItem[];
        billingConfigured: boolean;
        billingStatus?: BillingStatusShape;
      }>('/api/billing/plans'),
      apiRequest<{
        plan: PlanTier;
        planDef: PlanCatalogItem;
        usage: UsageCounters;
        billingConfigured: boolean;
        billingStatus?: BillingStatusShape;
      }>('/api/billing/usage'),
      apiRequest<{
        billingConfigured: boolean;
        billingStatus?: BillingStatusShape;
        history: BillingHistoryEntry[];
      }>('/api/billing/history'),
    ])
      .then(([plansRes, usageRes, histRes]) => {
        if (!active) return;
        setPlans(plansRes.plans);
        setCurrentPlan(usageRes.plan);
        setLimits(usageRes.planDef?.limits || null);
        setUsage(usageRes.usage);
        if (usageRes.billingStatus) {
          setBillingStatus(usageRes.billingStatus);
        } else if (plansRes.billingStatus) {
          setBillingStatus(plansRes.billingStatus);
        } else {
          setBillingStatus((prev) => ({
            ...prev,
            billingConfigured: usageRes.billingConfigured,
          }));
        }
        setHistory(histRes.history);
      })
      .catch((err) => {
        if (!active) return;
        notify(
          err instanceof Error ? err.message : 'Unable to load plans and usage.',
          'error'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, notify]);

  const handleCheckout = async (plan: PlanTier) => {
    setCheckingOut(plan);
    try {
      const res = await apiRequest<{
        billingConfigured: boolean;
        mode?: 'unconfigured' | 'test' | 'live';
        checkoutUrl?: string;
        message: string;
      }>('/api/billing/create-checkout-session', {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
      } else {
        notify(res.message, 'info');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Checkout unavailable.', 'error');
    } finally {
      setCheckingOut(null);
    }
  };

  const handleOpenUpgradeRequest = (plan: 'pro' | 'career_pro') => {
    setRequestPlan(plan);
    setSetupOpen(true);
    setTimeout(() => {
      document
        .getElementById('stripe-upgrade-request-panel')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 50);
  };

  const handleSubmitUpgradeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSubmittingRequest(true);
    try {
      const receipt = await apiRequest<UpgradeRequestReceipt>(
        '/api/billing/upgrade-request',
        {
          method: 'POST',
          body: JSON.stringify({
            requestedPlan: requestPlan,
            note: requestNote,
          }),
        }
      );
      setRequestReceipt(receipt);
      setRequestNote('');

      // Record an honest owner notification in Firestore (never alters plan or fakes payment)
      await createNotification(
        user.uid,
        'upgrade_request',
        `Upgrade Request Noted: ${receipt.planName} (No Charge)`,
        `${receipt.message}${receipt.note ? ` Note: ${receipt.note}` : ''}`.slice(
          0,
          400
        )
      ).catch(() => {});

      notify(
        'Upgrade request recorded — no payment processed',
        'info',
        receipt.message
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Unable to record upgrade request.',
        'error'
      );
    } finally {
      setSubmittingRequest(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="h-36 animate-pulse rounded-2xl bg-slate-200" />
        <div className="grid gap-4 md:grid-cols-3">
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      </div>
    );
  }

  const usageMeters = [
    {
      label: 'Monthly AI Edits & Scripts',
      used: usage?.aiEditsUsed ?? 0,
      limit: limits?.aiEditsPerMonth ?? 25,
    },
    {
      label: 'Monthly Resume AI Audits',
      used: usage?.resumeAnalysesUsed ?? 0,
      limit: limits?.resumeAnalysesPerMonth ?? 5,
    },
    {
      label: 'Monthly Job Match Analyses',
      used: usage?.jobMatchesUsed ?? 0,
      limit: limits?.jobMatchesPerMonth ?? 5,
    },
    {
      label: 'Active Portfolios',
      used: portfoliosCount,
      limit: limits?.maxPortfolios ?? 2,
    },
    {
      label: 'Resume Versions',
      used: resumesCount,
      limit: limits?.maxResumes ?? 3,
    },
  ];

  const isTestMode = billingStatus.mode === 'test';
  const isLiveReady =
    billingStatus.billingConfigured && billingStatus.mode === 'live';

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            Subscription Plan &amp; Monthly Usage
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track real-time monthly AI quotas enforced across your account and
            compare Free, Pro, and Career Pro plans.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              isLiveReady
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : isTestMode
                ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {isLiveReady
              ? 'Stripe Live Active'
              : isTestMode
              ? 'Stripe Test Mode Active'
              : 'Live Payments Inactive'}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 uppercase">
            <Sparkles className="h-3.5 w-3.5" /> Current Plan:{' '}
            {currentPlan.replace('_', ' ')}
          </span>
        </div>
      </div>

      {/* Honest Payment & Stripe Readiness Banner */}
      <div
        className={`rounded-2xl border px-5 py-4 space-y-3 ${
          isLiveReady
            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
            : isTestMode
            ? 'border-indigo-200 bg-indigo-50/70 text-indigo-950'
            : 'border-amber-200 bg-amber-50/70 text-amber-950'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold text-sm">
                {isLiveReady
                  ? 'Stripe Live Checkout Connected'
                  : isTestMode
                  ? 'Stripe Test Mode Connected (Non-Production Cards Only)'
                  : 'Live Payments Inactive — Stripe Configuration Pending'}
              </p>
              <p className="mt-1 leading-relaxed opacity-90">
                {billingStatus.message} All plan quotas and backend enforcement (
                <span className="font-code">403 PLAN_LIMIT_REACHED</span>) remain
                actively enforced—no paid plans are granted without confirmed
                billing.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSetupOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-current/20 bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-white shrink-0"
          >
            <Wrench className="h-3.5 w-3.5" />
            Configure Stripe / Test Mode
            {setupOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Collapsible Configure Stripe / Test Mode & Non-Production Upgrade Request Panel */}
      {setupOpen && (
        <div
          id="stripe-upgrade-request-panel"
          className="grid gap-6 lg:grid-cols-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          {/* Left: Server-side Stripe Test Mode Setup Status */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-700" />
              <h2 className="text-base font-semibold text-slate-950">
                Stripe &amp; Test Mode Configuration
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Secret keys are read strictly on the server (never in browser
              code). Live payments stay disabled until Stripe keys and Price IDs
              are set in server environment secrets. For non-production testing,
              use a Stripe <span className="font-code font-semibold">sk_test_...</span>{' '}
              key.
            </p>

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs">
              <p className="font-semibold text-slate-800">
                Server Environment Readiness
              </p>
              {[
                {
                  name: 'STRIPE_SECRET_KEY',
                  ready: billingStatus.secretKeyConfigured,
                  hint: billingStatus.secretKeyConfigured
                    ? billingStatus.mode === 'test'
                      ? 'Configured (Test Mode sk_test_)'
                      : 'Configured (Live Key)'
                    : 'Missing (set sk_test_... for Test Mode)',
                },
                {
                  name: 'STRIPE_PRO_PRICE_ID',
                  ready: billingStatus.proPriceConfigured,
                  hint: billingStatus.proPriceConfigured
                    ? 'Configured'
                    : 'Missing Stripe Price ID for Pro',
                },
                {
                  name: 'STRIPE_CAREER_PRO_PRICE_ID',
                  ready: billingStatus.careerProPriceConfigured,
                  hint: billingStatus.careerProPriceConfigured
                    ? 'Configured'
                    : 'Missing Stripe Price ID for Career Pro',
                },
              ].map((envItem) => (
                <div
                  key={envItem.name}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                >
                  <span className="font-code font-medium text-slate-900">
                    {envItem.name}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      envItem.ready ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {envItem.ready ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5" />
                    )}
                    {envItem.hint}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Right: Non-Production Upgrade Request Flow */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-950">
                Non-Production Upgrade Request
              </h2>
              <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                $0.00 Charged
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Record interest in a higher plan while Stripe billing is inactive
              or in sandbox testing. Submitting a request does{' '}
              <strong className="text-slate-900">not</strong> charge a card or
              simulate a paid transaction.
            </p>

            <form onSubmit={handleSubmitUpgradeRequest} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Requested Plan
                </label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  {(['pro', 'career_pro'] as const).map((tier) => {
                    const p = plans.find((item) => item.id === tier);
                    const active = requestPlan === tier;
                    return (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setRequestPlan(tier)}
                        className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                          active
                            ? 'border-indigo-700 bg-indigo-50 text-indigo-950'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span className="block font-semibold">
                          {p?.name || (tier === 'pro' ? 'Pro' : 'Career Pro')}
                        </span>
                        <span className="text-[11px] opacity-80">
                          {p?.priceLabel || (tier === 'pro' ? '$19 / month' : '$39 / month')}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Optional Note (Use Case or Expected Volume)
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder="e.g., Preparing 5 role-targeted portfolios for Q3 interviews..."
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-700 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submittingRequest}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
              >
                {submittingRequest ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                Submit Non-Production Upgrade Request ($0 Charged)
              </button>
            </form>

            {requestReceipt && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs text-indigo-950 space-y-1">
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span>
                    Request Recorded: {requestReceipt.planName} (
                    {requestReceipt.priceLabel})
                  </span>
                  <span className="font-code text-[11px] uppercase">
                    {requestReceipt.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-indigo-900">{requestReceipt.message}</p>
                <p className="font-code text-[11px] text-indigo-700">
                  Ref: {requestReceipt.requestId} · Current Active Plan:{' '}
                  {requestReceipt.currentPlan.replace('_', ' ')} · Charged: $0.00
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Usage Meters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-950">
            Usage This Billing Period ({usage?.monthKey || 'Current Month'})
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {usageMeters.map((m) => {
            const pct = Math.min(
              100,
              Math.round((m.used / Math.max(1, m.limit)) * 100)
            );
            const nearLimit = pct >= 85;
            return (
              <div
                key={m.label}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2"
              >
                <p className="text-xs font-medium text-slate-600">{m.label}</p>
                <p className="font-display text-xl font-bold text-slate-950 tabular-nums">
                  {m.used}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    / {m.limit}
                  </span>
                </p>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full transition-all ${
                      nearLimit ? 'bg-amber-600' : 'bg-indigo-700'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pricing & Plan Comparison */}
      <div className="grid gap-6 lg:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = plan.id === currentPlan;
          const features = buildPlanFeatureList(plan.limits);
          return (
            <div
              key={plan.id}
              className={`flex flex-col justify-between rounded-2xl border p-6 space-y-5 ${
                isCurrent
                  ? 'border-indigo-700 bg-indigo-50/30 ring-1 ring-indigo-700/20'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-slate-950">{plan.name}</h3>
                  {isCurrent && (
                    <span className="rounded bg-indigo-700 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                      Active
                    </span>
                  )}
                </div>
                <p className="font-display text-3xl font-bold text-slate-950">
                  {plan.priceLabel}
                </p>
                <p className="text-xs text-slate-600">{plan.description}</p>

                <ul className="space-y-2 pt-2 border-t border-slate-100 text-xs text-slate-700">
                  {features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {isCurrent ? (
                <button
                  type="button"
                  disabled
                  className="w-full rounded-lg border border-indigo-200 bg-white px-4 py-2 text-xs font-semibold text-indigo-800 opacity-80"
                >
                  Current Active Plan
                </button>
              ) : plan.id === 'free' ? (
                <div className="text-center text-xs text-slate-500 py-2">
                  Included baseline tier
                </div>
              ) : (
                <div className="space-y-2">
                  {billingStatus.billingConfigured ? (
                    <button
                      type="button"
                      disabled={checkingOut === plan.id}
                      onClick={() => handleCheckout(plan.id)}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                    >
                      {checkingOut === plan.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CreditCard className="h-3.5 w-3.5" />
                      )}
                      {isTestMode
                        ? `Launch ${plan.name} Test Checkout`
                        : `Upgrade to ${plan.name}`}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenUpgradeRequest(
                            plan.id === 'career_pro' ? 'career_pro' : 'pro'
                          )
                        }
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Request {plan.name} Upgrade (No Charge)
                      </button>
                      <button
                        type="button"
                        disabled={checkingOut === plan.id}
                        onClick={() => handleCheckout(plan.id)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {checkingOut === plan.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <CreditCard className="h-3 w-3" />
                        )}
                        Check Stripe Checkout Readiness
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Billing History */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-950">
          Billing &amp; Plan History
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-4 font-medium">Date</th>
                <th className="py-2 pr-4 font-medium">Plan</th>
                <th className="py-2 pr-4 font-medium">Description</th>
                <th className="py-2 pr-4 font-medium">Amount</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((item) => (
                <tr key={item.id}>
                  <td className="py-2.5 pr-4 font-code text-slate-600">
                    {new Date(item.date).toLocaleDateString()}
                  </td>
                  <td className="py-2.5 pr-4 font-semibold uppercase text-slate-900">
                    {item.plan.replace('_', ' ')}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-700">
                    {item.description}
                  </td>
                  <td className="py-2.5 pr-4 font-code text-slate-900">
                    {item.amountLabel}
                  </td>
                  <td className="py-2.5">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {item.status.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
