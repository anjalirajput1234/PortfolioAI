import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Files,
  Lock,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { PortfolioRecord } from '../../types';
import { getTemplateMeta } from '../portfolio-templates/templateCatalog';

interface PortfoliosViewProps {
  portfolios: PortfolioRecord[];
  onCreateNew: () => void;
  onEdit: (p: PortfolioRecord) => void;
  onTogglePublish: (p: PortfolioRecord) => void;
  onRegenerate: (p: PortfolioRecord) => void;
  onDuplicate?: (p: PortfolioRecord) => void;
  onDelete: (p: PortfolioRecord) => void;
  onViewAnalytics: (portfolioId: string) => void;
  copiedId: string | null;
  onCopyUrl: (p: PortfolioRecord) => void;
}

export function PortfoliosView({
  portfolios,
  onCreateNew,
  onEdit,
  onTogglePublish,
  onRegenerate,
  onDuplicate,
  onDelete,
  onViewAnalytics,
  copiedId,
  onCopyUrl,
}: PortfoliosViewProps) {
  const [filter, setFilter] = useState<'all' | 'published' | 'draft'>('all');

  const filtered = portfolios.filter((p) => {
    if (filter === 'published') return p.publicationStatus === 'published';
    if (filter === 'draft') return p.publicationStatus === 'draft';
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            My Portfolios
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Create and manage multiple role-targeted portfolios from your
            verified resume profile.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800"
        >
          <Plus className="h-4 w-4" /> Create Portfolio
        </button>
      </div>

      <div className="flex rounded-lg bg-slate-100 p-1 w-fit">
        {(
          [
            ['all', `All (${portfolios.length})`],
            [
              'published',
              `Live Public (${
                portfolios.filter((p) => p.publicationStatus === 'published')
                  .length
              })`,
            ],
            [
              'draft',
              `Unpublished / Draft (${
                portfolios.filter((p) => p.publicationStatus === 'draft').length
              })`,
            ],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${
              filter === k
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-medium text-slate-700">
            No portfolios match this filter.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800"
          >
            <Plus className="h-3.5 w-3.5" /> New Portfolio
          </button>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((p) => {
            const isPublished = p.publicationStatus === 'published';
            return (
              <div
                key={p.portfolioId}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    {isPublished ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                        Live Public
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <Lock className="h-3 w-3" />
                        Unpublished / Draft
                      </span>
                    )}
                    <span>{getTemplateMeta(p.templateId).name}</span>
                  </div>
                  <h2 className="mt-2.5 text-lg font-semibold text-slate-950">
                    {p.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Role Focus: {p.targetRole} · Tone: {p.tone}
                  </p>
                  <p className="mt-2 font-code text-xs text-slate-500">
                    /p/{p.slug}
                    {!isPublished && (
                      <span className="ml-2 font-sans text-[11px] text-amber-700">
                        (Private until published)
                      </span>
                    )}
                  </p>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onEdit(p)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit &amp; Customize
                    </button>
                    <button
                      type="button"
                      onClick={() => onTogglePublish(p)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium text-white ${
                        isPublished
                          ? 'bg-slate-600 hover:bg-slate-700'
                          : 'bg-indigo-700 hover:bg-indigo-800'
                      }`}
                    >
                      {isPublished ? 'Unpublish' : 'Publish Live'}
                    </button>
                    {isPublished && (
                      <Link
                        to={`/p/${p.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" /> Preview Live
                      </Link>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
                    <button
                      type="button"
                      onClick={() => onCopyUrl(p)}
                      className={`inline-flex items-center gap-1 transition-colors ${
                        copiedId === p.portfolioId
                          ? 'text-emerald-700 font-semibold'
                          : 'hover:text-slate-950'
                      }`}
                      title={
                        isPublished
                          ? 'Copy live public portfolio URL'
                          : 'Copy draft URL (publish first so others can view it)'
                      }
                    >
                      {copiedId === p.portfolioId ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                          Link!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />{' '}
                          {isPublished ? 'Copy Public Link' : 'Copy Draft Link'}
                        </>
                      )}
                    </button>
                  <button
                    type="button"
                    onClick={() => onRegenerate(p)}
                    className="inline-flex items-center gap-1 hover:text-slate-950"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Regenerate
                  </button>
                  {onDuplicate && (
                    <button
                      type="button"
                      onClick={() => onDuplicate(p)}
                      className="inline-flex items-center gap-1 hover:text-slate-950"
                    >
                      <Files className="h-3.5 w-3.5" /> Duplicate
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onViewAnalytics(p.portfolioId)}
                    className="inline-flex items-center gap-1 hover:text-slate-950"
                  >
                    <BarChart3 className="h-3.5 w-3.5" /> Analytics
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(p)}
                    className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 ml-auto"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
