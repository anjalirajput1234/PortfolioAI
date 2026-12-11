import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

export function TermsPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-slate-950"
          >
            PortfolioAI
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-12 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
            Terms of Service
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950">
            PortfolioAI Terms of Service
          </h1>
          <p className="text-xs text-slate-500">
            Effective Date: {new Date().getFullYear()}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-8 space-y-6 text-sm leading-relaxed text-slate-700">
          <section className="space-y-2">
            <h2 className="text-base font-semibold text-slate-950">
              1. Your Content &amp; Accuracy Responsibility
            </h2>
            <p>
              You retain full ownership of the resumes, biographical text, project
              descriptions, images, and portfolios you upload or create in
              PortfolioAI. You are responsible for reviewing and approving all
              AI-extracted or AI-assisted copy before publishing a portfolio.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-slate-950">
              2. Permitted Use &amp; Public Snapshots
            </h2>
            <p>
              Do not upload files containing malware, unlawful content, or
              credentials/secrets belonging to employers or third parties. When
              you publish a portfolio to a public URL, anyone with the link can
              view the snapshot until you unpublish or delete it.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-slate-950">
              3. AI Features &amp; External Integrations
            </h2>
            <p>
              AI portfolio writing, job description keyword comparison, and
              presenter scripts are assistive tools designed to summarize and
              present your existing experience. Job overlap metrics are keyword
              comparisons rather than guarantees of hiring outcomes. Optional
              third-party integrations (Stripe, HeyGen, D-ID, Resend) are
              available only when configured by the workspace operator.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold text-slate-950">
              4. Account Suspension &amp; Termination
            </h2>
            <p>
              You may delete your account and associated cloud data at any time
              from Dashboard → Settings → Privacy &amp; Data. We reserve the
              right to suspend accounts engaged in spam, automated abuse, or
              attempts to bypass security boundaries.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
