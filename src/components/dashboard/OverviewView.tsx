import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Check,
  Copy,
  CreditCard,
  Database,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  ActivityLogItem,
  PortfolioRecord,
  ResumeRecord,
} from '../../types';
import { useAuth } from '../../context/AuthContext';
import { getTemplateMeta } from '../portfolio-templates/templateCatalog';

interface OverviewStats {
  totalPortfolios: number;
  publishedPortfolios: number;
  totalViews: number;
  resumesCount: number;
  approvedResumesCount: number;
  unreadMessages: number;
}

interface OverviewViewProps {
  stats: OverviewStats;
  portfolios: PortfolioRecord[];
  resumes: ResumeRecord[];
  activities: ActivityLogItem[];
  onNavigate: (tab: string) => void;
  onEditPortfolio: (portfolio: PortfolioRecord) => void;
  onTogglePublish: (portfolio: PortfolioRecord) => void;
  onRegeneratePortfolio: (portfolio: PortfolioRecord) => void;
  onDeletePortfolio: (portfolio: PortfolioRecord) => void;
  onViewAnalytics: (portfolioId: string) => void;
  onLoadSamplePortfolio: () => Promise<void>;
  showAdminMigrationBanner?: boolean;
  onRunAdminMigration?: () => Promise<void>;
  copiedId: string | null;
  onCopyUrl: (portfolio: PortfolioRecord) => void;
}

export function OverviewView({
  stats,
  portfolios,
  resumes,
  activities,
  onNavigate,
  onEditPortfolio,
  onTogglePublish,
  onRegeneratePortfolio,
  onDeletePortfolio,
  onViewAnalytics,
  onLoadSamplePortfolio,
  showAdminMigrationBanner,
  onRunAdminMigration,
  copiedId,
  onCopyUrl,
}: OverviewViewProps) {
  const { user } = useAuth();
  const [loadingSample, setLoadingSample] = useState(false);
  const [migrating, setMigrating] = useState(false);

  const resumeStatusLabel =
    stats.approvedResumesCount > 0
      ? `${stats.approvedResumesCount} Approved`
      : stats.resumesCount > 0
      ? 'Needs Review'
      : 'No Resume Uploaded';

  return (
    <div className="space-y-8">
      {/* Admin Legacy Data Migration Banner */}
      {showAdminMigrationBanner && onRunAdminMigration && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50 p-4">
          <div className="flex items-start gap-3">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700" />
            <div>
              <p className="text-sm font-semibold text-indigo-950">
                Legacy Local Repository Detected
              </p>
              <p className="text-xs text-indigo-800">
                Migrate existing portfolios, demo data, and uploaded resume files
                into Cloud Firestore &amp; Firebase Storage. Local backups remain
                intact until verified.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={migrating}
            onClick={async () => {
              setMigrating(true);
              try {
                await onRunAdminMigration();
              } finally {
                setMigrating(false);
              }
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
          >
            {migrating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Run Firebase Migration
          </button>
        </div>
      )}

      {/* Welcome & Primary Quick Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            Welcome back, {user?.fullName || 'Creator'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your verified resume profile, role-based portfolios, and
            recruiter engagement.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('upgrade')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <CreditCard className="h-4 w-4 text-slate-500" />
            Plans &amp; Usage
          </button>
          <button
            type="button"
            onClick={() => onNavigate('resumes')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <FileText className="h-4 w-4 text-slate-500" />
            {resumes.length === 0 ? 'Upload Resume' : 'Resume Library'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('create')}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Create Portfolio
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Portfolios</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-950 tabular-nums">
            {stats.totalPortfolios}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Published Live</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-950 tabular-nums">
            {stats.publishedPortfolios}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Views</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-950 tabular-nums">
            {stats.totalViews}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Resume Status</p>
          <p className="mt-2 text-base font-semibold text-slate-950">
            {resumeStatusLabel}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Unread Messages</p>
          <p className="mt-2 font-display text-2xl font-bold text-slate-950 tabular-nums">
            {stats.unreadMessages}
          </p>
        </div>
      </div>

      {/* Main Content Split: Portfolios + Recent Activity */}
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Recent Portfolios
            </h2>
            {portfolios.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('portfolios')}
                className="text-xs font-medium text-indigo-700 hover:underline"
              >
                View all ({portfolios.length})
              </button>
            )}
          </div>

          {portfolios.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <Globe className="mx-auto h-8 w-8 text-slate-400" />
              <h3 className="mt-3 text-base font-semibold text-slate-900">
                No portfolios generated yet
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
                {stats.approvedResumesCount === 0
                  ? 'Upload your PDF or DOCX resume, review and approve your extracted profile, or load a sample portfolio to test the editor.'
                  : 'Your approved resume profile is ready. Generate a tailored portfolio in one click.'}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(
                      stats.approvedResumesCount === 0 ? 'resumes' : 'create'
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800"
                >
                  <Plus className="h-4 w-4" />
                  {stats.approvedResumesCount === 0
                    ? 'Upload & Review Resume'
                    : 'Create First Portfolio'}
                </button>
                <button
                  type="button"
                  disabled={loadingSample}
                  onClick={async () => {
                    setLoadingSample(true);
                    try {
                      await onLoadSamplePortfolio();
                    } finally {
                      setLoadingSample(false);
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {loadingSample ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-indigo-700" />
                  )}
                  Load Sample Portfolio
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {portfolios.slice(0, 4).map((p) => (
                <div
                  key={p.portfolioId}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span
                          className={
                            p.publicationStatus === 'published'
                              ? 'font-semibold text-emerald-700'
                              : 'font-medium text-amber-700'
                          }
                        >
                          {p.publicationStatus === 'published'
                            ? 'Published'
                            : 'Private Draft'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{getTemplateMeta(p.templateId).name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{p.targetRole}</span>
                      </div>
                      <h3 className="mt-1 text-base font-semibold text-slate-950">
                        {p.title}
                      </h3>
                      <p className="mt-0.5 font-code text-xs text-slate-500">
                        /p/{p.slug}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onEditPortfolio(p)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" /> Edit &amp; Customize
                      </button>
                      <button
                        type="button"
                        onClick={() => onTogglePublish(p)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium text-white ${
                          p.publicationStatus === 'published'
                            ? 'bg-slate-700 hover:bg-slate-800'
                            : 'bg-indigo-700 hover:bg-indigo-800'
                        }`}
                      >
                        {p.publicationStatus === 'published'
                          ? 'Unpublish'
                          : 'Publish'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs font-medium text-slate-600">
                    {p.publicationStatus === 'published' && (
                      <Link
                        to={`/p/${p.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 text-indigo-700 hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Open Live URL
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => onCopyUrl(p)}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      {copiedId === p.portfolioId ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" /> Copy URL
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRegeneratePortfolio(p)}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Regenerate AI Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewAnalytics(p.portfolioId)}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      <BarChart3 className="h-3.5 w-3.5" /> Analytics
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePortfolio(p)}
                      className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 ml-auto"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="lg:col-span-4 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Recent Activity
          </h2>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            {activities.length === 0 ? (
              <p className="text-sm text-slate-500">
                Activity will appear here as you upload resumes, approve profiles,
                and publish portfolios.
              </p>
            ) : (
              <div className="space-y-4 divide-y divide-slate-100">
                {activities.map((act) => (
                  <div key={act.id} className="pt-3 first:pt-0">
                    <p className="text-sm font-medium text-slate-900">
                      {act.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {act.detail} ·{' '}
                      {new Date(act.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
