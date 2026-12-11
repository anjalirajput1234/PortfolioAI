import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import {
  buildAnalyticsSummary,
  listOwnerAnalyticsEvents,
} from '../../services/firestoreRepository';
import { useAuth } from '../../context/AuthContext';
import type { AnalyticsEvent, PortfolioRecord } from '../../types';

interface AnalyticsViewProps {
  portfolios: PortfolioRecord[];
  initialPortfolioId?: string;
}

export function AnalyticsView({
  portfolios,
  initialPortfolioId = 'all',
}: AnalyticsViewProps) {
  const { user } = useAuth();
  const [selectedPortfolio, setSelectedPortfolio] = useState(initialPortfolioId);
  const [dateRange, setDateRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d');
  const [events, setEvents] = useState<AnalyticsEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSelectedPortfolio(initialPortfolioId);
  }, [initialPortfolioId]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    listOwnerAnalyticsEvents(user.uid)
      .then((list) => {
        if (active) setEvents(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const { summary, filteredEvents } = useMemo(
    () => buildAnalyticsSummary(events, portfolios, selectedPortfolio, dateRange),
    [events, portfolios, selectedPortfolio, dateRange]
  );

  const maxDailyViews = Math.max(
    1,
    ...(summary.viewsOverTime.map((d) => d.views) || [1])
  );

  const maxReferrerCount = Math.max(
    1,
    ...(summary.referrers.map((r) => r.count) || [1])
  );

  const handleExportCsv = () => {
    const header = [
      'eventId',
      'portfolioId',
      'portfolioSlug',
      'eventType',
      'timestamp',
      'referrerSource',
      'section',
      'projectName',
    ];
    const escapeCell = (val: string) =>
      `"${String(val || '').replace(/"/g, '""')}"`;
    const rows = filteredEvents.map((ev) => [
      ev.eventId,
      ev.portfolioId,
      ev.portfolioSlug || '',
      ev.eventType,
      ev.timestamp,
      ev.metadata.referrerSource || '',
      ev.metadata.section || '',
      ev.metadata.projectName || '',
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map(escapeCell).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portfolioai-analytics-${dateRange}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            portfolioFilter: selectedPortfolio,
            dateRange,
            summary,
            events: filteredEvents,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portfolioai-analytics-${dateRange}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Build SVG polyline points for Views & Unique Visitors trend chart
  const chartPoints = summary.viewsOverTime;
  const svgWidth = Math.max(420, chartPoints.length * 26);
  const svgHeight = 170;
  const padX = 24;
  const padTop = 18;
  const padBottom = 26;
  const plotW = svgWidth - padX * 2;
  const plotH = svgHeight - padTop - padBottom;

  const toX = (idx: number) =>
    chartPoints.length <= 1
      ? padX + plotW / 2
      : padX + (idx / (chartPoints.length - 1)) * plotW;
  const toY = (val: number) =>
    padTop + plotH - (val / maxDailyViews) * plotH;

  const viewsPath = chartPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx)} ${toY(pt.views)}`)
    .join(' ');
  const uniquePath = chartPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${toX(idx)} ${toY(pt.unique)}`)
    .join(' ');

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            Portfolio Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Privacy-conscious engagement metrics, recruiter interactions, and
            project click analytics.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={dateRange}
            onChange={(e) =>
              setDateRange(e.target.value as '7d' | '30d' | '90d' | 'all')
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="all">All Time</option>
          </select>
          <select
            value={selectedPortfolio}
            onChange={(e) => setSelectedPortfolio(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
          >
            <option value="all">All Portfolios</option>
            {portfolios.map((p) => (
              <option key={p.portfolioId} value={p.portfolioId}>
                {p.title}
              </option>
            ))}
          </select>
          {filteredEvents.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> JSON
              </button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl bg-slate-200"
            />
          ))}
        </div>
      ) : summary.totalViews === 0 && summary.recentActivity.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <BarChart3 className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            No visitor analytics recorded yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
            Publish a portfolio and share its public link. Views, recruiter mode
            switches, project clicks, resume downloads, and voice agent sessions
            will appear here.
          </p>
        </div>
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Total Views', summary.totalViews],
              ['Unique Visitors', summary.uniqueVisitors],
              ['Project Clicks', summary.projectClicks],
              ['Contact Inquiries', summary.contactSubmissions],
              ['Resume Downloads', summary.resumeDownloads],
              ['Presenter Plays', summary.avatarPlays],
              ['Recruiter Interactions', summary.recruiterInteractions],
              ['Voice Agent Sessions', summary.voiceAgentConversations],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-xl border border-slate-200 bg-white p-4"
              >
                <p className="text-xs font-medium text-slate-500">{label}</p>
                <p className="mt-2 font-display text-2xl font-bold text-slate-950 tabular-nums">
                  {val}
                </p>
              </div>
            ))}
          </div>

          {/* Views & Unique Visitors SVG Chart */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-950">
                Views &amp; Unique Visitors Trend (
                {dateRange === '7d'
                  ? 'Last 7 Days'
                  : dateRange === '30d'
                  ? 'Last 30 Days'
                  : dateRange === '90d'
                  ? 'Last 90 Days'
                  : 'All Time'}
                )
              </h2>
              <div className="flex items-center gap-4 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-indigo-700" />
                  Views
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
                  Unique Visitors
                </span>
              </div>
            </div>

            {chartPoints.length > 0 && (
              <div className="overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  className="w-full min-w-[420px] h-44"
                  role="img"
                  aria-label="Views and Unique Visitors over time"
                >
                  {[0, 0.5, 1].map((frac) => {
                    const y = padTop + plotH * (1 - frac);
                    return (
                      <line
                        key={frac}
                        x1={padX}
                        x2={svgWidth - padX}
                        y1={y}
                        y2={y}
                        stroke="#e2e8f0"
                        strokeDasharray="3 3"
                      />
                    );
                  })}

                  <path
                    d={viewsPath}
                    fill="none"
                    stroke="#4338ca"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <path
                    d={uniquePath}
                    fill="none"
                    stroke="#059669"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                    strokeLinecap="round"
                  />

                  {chartPoints.map((pt, idx) => {
                    const cx = toX(idx);
                    const cyViews = toY(pt.views);
                    const cyUnique = toY(pt.unique);
                    const showLabel =
                      chartPoints.length <= 10 ||
                      idx === 0 ||
                      idx === chartPoints.length - 1 ||
                      idx % Math.ceil(chartPoints.length / 7) === 0;
                    return (
                      <g key={pt.date}>
                        <circle cx={cx} cy={cyViews} r="3.5" fill="#4338ca">
                          <title>{`${pt.date}: ${pt.views} views`}</title>
                        </circle>
                        <circle cx={cx} cy={cyUnique} r="3" fill="#059669">
                          <title>{`${pt.date}: ${pt.unique} unique visitors`}</title>
                        </circle>
                        {showLabel && (
                          <text
                            x={cx}
                            y={svgHeight - 6}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#64748b"
                          >
                            {pt.date.slice(5)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>

          {/* Breakdowns: Top Projects, Referrers, Top Sections, Recent Events */}
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 className="text-sm font-semibold text-slate-950">
                Top Viewed Projects
              </h3>
              {summary.topProjects.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No project link clicks yet.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {summary.topProjects.map((p) => (
                    <div
                      key={p.projectName}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <span className="truncate text-slate-700">
                        {p.projectName}
                      </span>
                      <span className="font-code font-semibold text-indigo-700 tabular-nums shrink-0">
                        {p.clicks}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 className="text-sm font-semibold text-slate-950">
                Referral Sources
              </h3>
              {summary.referrers.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">No visits yet.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {summary.referrers.map((r) => {
                    const pct = Math.round((r.count / maxReferrerCount) * 100);
                    return (
                      <div key={r.source} className="space-y-1 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-700">{r.source}</span>
                          <span className="font-code font-semibold text-slate-900 tabular-nums">
                            {r.count}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full bg-indigo-700"
                            style={{ width: `${Math.max(8, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 className="text-sm font-semibold text-slate-950">
                Top Viewed Sections
              </h3>
              {summary.topSections.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No section-level events yet.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {summary.topSections.map((s) => (
                    <div
                      key={s.section}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="capitalize text-slate-700">
                        {s.section}
                      </span>
                      <span className="font-code font-semibold text-slate-900 tabular-nums">
                        {s.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h3 className="text-sm font-semibold text-slate-950">
                Recent Aggregated Events
              </h3>
              <div className="mt-4 space-y-2.5 max-h-48 overflow-y-auto">
                {summary.recentActivity.map((ev, idx) => (
                  <div key={idx} className="text-xs">
                    <p className="font-medium text-slate-800">
                      {ev.eventType.replace(/_/g, ' ')} · {ev.detail}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(ev.timestamp).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
