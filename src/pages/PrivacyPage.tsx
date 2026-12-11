import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Database, Lock, ShieldCheck, Trash2 } from 'lucide-react';

export function PrivacyPage() {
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

      <main className="mx-auto max-w-4xl px-6 py-12 space-y-8">
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">
            Privacy &amp; Data Controls
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950">
            How PortfolioAI Protects Your Career Data
          </h1>
          <p className="text-sm leading-relaxed text-slate-600">
            PortfolioAI is built around explicit owner consent, strict tenant
            isolation, and transparent AI processing.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2">
            <Lock className="h-5 w-5 text-indigo-700" />
            <h2 className="text-sm font-semibold text-slate-950">
              Private by Default
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              Uploaded resumes, parsed profile drafts, unpublished portfolios,
              analytics logs, and contact inquiries are strictly scoped to your
              verified Firebase account. Visitors can only view snapshots you
              explicitly publish.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2">
            <ShieldCheck className="h-5 w-5 text-indigo-700" />
            <h2 className="text-sm font-semibold text-slate-950">
              PII &amp; Resume Download Controls
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              You decide per portfolio whether your email address, phone number,
              or uploaded resume PDF/DOCX is exposed on published pages. When
              hidden, fields are stripped from the public snapshot before saving.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2">
            <Database className="h-5 w-5 text-indigo-700" />
            <h2 className="text-sm font-semibold text-slate-950">
              AI Grounding &amp; Server-Side Calls
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              Gemini AI parsing, rewriting, and job matching execute exclusively
              on the server using your approved profile data as context. AI
              outputs are never fabricated silently or applied without your
              review.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2">
            <Trash2 className="h-5 w-5 text-indigo-700" />
            <h2 className="text-sm font-semibold text-slate-950">
              Full Export &amp; Account Deletion
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              Export a complete JSON archive of your account, resumes,
              portfolios, and inquiries anytime in Dashboard → Settings, or
              permanently delete your account, Firestore records, and Storage
              files in one action.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
