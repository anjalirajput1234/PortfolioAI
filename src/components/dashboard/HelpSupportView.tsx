import React from 'react';
import { BookOpen, FileCheck2, ShieldAlert, Sparkles } from 'lucide-react';

export function HelpSupportView() {
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
          Help &amp; Support
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          How PortfolioAI processes resumes, maintains factual accuracy, and
          publishes your portfolio safely.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
          <FileCheck2 className="h-5 w-5 text-indigo-700" />
          <h2 className="text-sm font-semibold text-slate-950">
            1. Resume Upload &amp; Review
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            Upload selectable-text PDF or DOCX files (up to 10 MB). Review and
            approve the extracted profile before generating any portfolio.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
          <Sparkles className="h-5 w-5 text-indigo-700" />
          <h2 className="text-sm font-semibold text-slate-950">
            2. Grounded Gemini AI Editing
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            All rewrites and job match analyses stay anchored to your approved
            profile facts. Suggestions never replace your text without approval.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
          <BookOpen className="h-5 w-5 text-indigo-700" />
          <h2 className="text-sm font-semibold text-slate-950">
            3. AI Avatar Presenter Modes
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            Interactive chapter walkthroughs and browser Web Speech work out of
            the box. Connect HeyGen or D-ID secrets on the server to unlock
            rendered video avatars.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-2">
          <ShieldAlert className="h-5 w-5 text-indigo-700" />
          <h2 className="text-sm font-semibold text-slate-950">
            4. Privacy &amp; Publication Control
          </h2>
          <p className="text-xs leading-relaxed text-slate-600">
            Draft portfolios are private. Only published portfolios are
            accessible at /p/your-slug, and email, phone, or resume downloads
            stay hidden unless you enable them.
          </p>
        </div>
      </div>
    </div>
  );
}
