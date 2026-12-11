import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  Check,
  ClipboardList,
  Copy,
  Eye,
  Linkedin,
  Lock,
  Mic,
} from 'lucide-react';
import {
  getPublicPortfolioBySlug,
  trackPublicPortfolioEvent,
} from '../services/firestoreRepository';
import { useToast } from '../context/ToastContext';
import type { PublicPortfolioSnapshot, VoiceAgentStatus } from '../types';
import { PortfolioRenderer } from '../components/portfolio-templates/PortfolioRenderer';
import { PublicVoiceAgentWidget } from '../components/portfolio-templates/PublicVoiceAgentWidget';
import { RecruiterQuickBriefCard } from '../components/portfolio-templates/RecruiterQuickBriefCard';

function setMetaTag(
  selector: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
) {
  let el = document.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function PublicPortfolioPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { notify } = useToast();
  const [portfolio, setPortfolio] = useState<PublicPortfolioSnapshot | null>(
    null
  );
  const [isLegacyDemo, setIsLegacyDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<VoiceAgentStatus | null>(null);
  const [voiceStatusLoading, setVoiceStatusLoading] = useState(true);

  const recruiterMode = searchParams.get('mode') === 'recruiter';
  const [briefOpen, setBriefOpen] = useState(
    () =>
      searchParams.get('mode') === 'recruiter' ||
      searchParams.get('brief') === '1'
  );
  const [assistantOpen, setAssistantOpen] = useState(
    () => searchParams.get('assistant') === '1'
  );

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!slug) return;
      setLoading(true);
      setError('');
      setIsLegacyDemo(false);
      setVoiceStatusLoading(true);
      document.title = 'Loading Portfolio — PortfolioAI';

      try {
        let snapshot = await getPublicPortfolioBySlug(slug);
        let fallbackDemo = false;

        if (!snapshot && slug === 'alex-rivera-demo') {
          const resp = await fetch('/api/migration/legacy-demo');
          if (resp.ok) {
            const payload = (await resp.json()) as {
              publicSnapshot?: PublicPortfolioSnapshot;
            };
            if (payload.publicSnapshot) {
              snapshot = payload.publicSnapshot;
              fallbackDemo = true;
            }
          }
        }

        if (!active) return;
        if (!snapshot) {
          document.title = 'Portfolio Unavailable — PortfolioAI';
          setError(
            'This portfolio is currently set to Unpublished / Private Draft by its owner, or does not exist.'
          );
          return;
        }

        setPortfolio(snapshot);
        setIsLegacyDemo(fallbackDemo);

        const rawTitle = snapshot.seo?.title?.trim();
        const pageTitle = rawTitle
          ? rawTitle.includes('PortfolioAI')
            ? rawTitle
            : `${rawTitle} | PortfolioAI`
          : `${snapshot.profileData.fullName} — ${snapshot.targetRole} | PortfolioAI`;
        const pageDesc =
          snapshot.seo?.description?.trim() ||
          snapshot.content.recruiterSummary ||
          'Professional portfolio built with PortfolioAI.';
        const shareUrl = `${window.location.origin}/p/${snapshot.slug}`;

        document.title = pageTitle;
        setMetaTag('meta[name="description"]', 'name', 'description', pageDesc);
        setMetaTag('meta[property="og:title"]', 'property', 'og:title', pageTitle);
        setMetaTag(
          'meta[property="og:description"]',
          'property',
          'og:description',
          pageDesc
        );
        setMetaTag('meta[property="og:url"]', 'property', 'og:url', shareUrl);

        if (!fallbackDemo) {
          void trackPublicPortfolioEvent(snapshot, 'page_view', {
            referrer: document.referrer || '',
          });
        }
        fetch('/api/voice-agent/status')
          .then((r) => (r.ok ? r.json() : null))
          .then((st: VoiceAgentStatus | null) => {
            if (active && st) setVoiceStatus(st);
          })
          .catch(() => {})
          .finally(() => {
            if (active) setVoiceStatusLoading(false);
          });
      } catch (err) {
        if (!active) return;
        document.title = 'Portfolio Unavailable — PortfolioAI';
        setError(
          err instanceof Error
            ? err.message
            : 'This portfolio is unavailable or unpublished.'
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
      const defaultTitle =
        'PortfolioAI — Your Resume. Your Story. Your AI Portfolio.';
      const defaultDesc =
        'Turn your resume into an AI-powered portfolio with structured profile extraction, role-tailored themes, and an interactive AI presenter.';
      document.title = defaultTitle;
      setMetaTag('meta[name="description"]', 'name', 'description', defaultDesc);
      setMetaTag('meta[property="og:title"]', 'property', 'og:title', defaultTitle);
      setMetaTag(
        'meta[property="og:description"]',
        'property',
        'og:description',
        defaultDesc
      );
      const ogUrl = document.querySelector('meta[property="og:url"]');
      if (ogUrl) ogUrl.remove();
    };
  }, [slug]);

  const handleTrackEvent = (
    eventType: 'project_click' | 'resume_download' | 'avatar_play',
    extra?: { projectName?: string }
  ) => {
    if (!portfolio || isLegacyDemo) return;
    void trackPublicPortfolioEvent(portfolio, eventType, extra);
  };

  const handleTrackVoiceSession = () => {
    if (!portfolio || isLegacyDemo) return;
    void trackPublicPortfolioEvent(portfolio, 'voice_agent_session');
  };

  const toggleRecruiterMode = () => {
    const next = new URLSearchParams(searchParams);
    if (recruiterMode) {
      next.delete('mode');
    } else {
      next.set('mode', 'recruiter');
      setBriefOpen(true);
      if (portfolio && !isLegacyDemo) {
        void trackPublicPortfolioEvent(portfolio, 'recruiter_mode_view');
      }
    }
    setSearchParams(next);
  };

  const toggleBriefOpen = () => {
    const nextState = !briefOpen;
    setBriefOpen(nextState);
    if (nextState && portfolio && !isLegacyDemo) {
      void trackPublicPortfolioEvent(portfolio, 'recruiter_mode_view');
    }
  };

  const handleDownloadResumeFromBrief = () => {
    if (!portfolio || isLegacyDemo || !portfolio.resumeDownloadUrl) return;
    handleTrackEvent('resume_download');
    const a = document.createElement('a');
    a.href = portfolio.resumeDownloadUrl;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.download = portfolio.resumeFileName || `${portfolio.slug}-resume`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleCopyUrl = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard?.writeText(url);
      setCopied(true);
      notify(
        recruiterMode
          ? 'Recruiter view link copied'
          : 'Public portfolio link copied',
        'success',
        url
      );
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Unable to copy automatically — copy the URL from your browser bar.', 'info');
    }
  };

  const linkedInShareUrl = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
    typeof window !== 'undefined' ? window.location.href : ''
  )}`;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-2xl space-y-4">
          <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
          <div className="h-44 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-32 animate-pulse rounded-2xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (error || !portfolio) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <Lock className="h-5 w-5" />
          </div>
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
            Unpublished / Private Draft or Not Found
          </div>
          <h1 className="mt-3 text-xl font-semibold text-slate-900">
            Portfolio Unavailable
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {error ||
              'This portfolio is currently set to Unpublished / Private Draft by its owner, or does not exist.'}
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800"
          >
            <ArrowLeft className="h-4 w-4" /> Back to PortfolioAI
          </Link>
        </div>
      </div>
    );
  }

  const floatingVoiceAssistant = portfolio.visibility.allowRecruiterAssistant ? (
    <PublicVoiceAgentWidget
      variant="floating"
      portfolio={portfolio}
      voiceStatus={voiceStatus}
      statusLoading={voiceStatusLoading}
      recruiterMode={recruiterMode}
      isOpen={assistantOpen}
      onOpenChange={setAssistantOpen}
      onTrackVoiceSession={handleTrackVoiceSession}
    />
  ) : null;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Subtle Top Utility Bar for Recruiter Mode & Sharing */}
      <div className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to="/"
              className="text-xs font-semibold text-indigo-700 hover:underline whitespace-nowrap shrink-0"
            >
              PortfolioAI
            </Link>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <span className="truncate text-xs text-slate-600">
              {portfolio.profileData.fullName} · {portfolio.targetRole}
            </span>
            {isLegacyDemo ? (
              <span className="hidden md:inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800 whitespace-nowrap shrink-0">
                Public Demo
              </span>
            ) : (
              <span className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 whitespace-nowrap shrink-0">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                Live Public
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {portfolio.visibility.allowRecruiterAssistant && (
              <button
                type="button"
                onClick={() => setAssistantOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100 whitespace-nowrap"
              >
                <Mic className="h-3.5 w-3.5" /> Ask AI Assistant
              </button>
            )}
            <button
              type="button"
              onClick={toggleBriefOpen}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                briefOpen
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              Recruiter Brief
            </button>
            <button
              type="button"
              onClick={toggleRecruiterMode}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                recruiterMode
                  ? 'border-indigo-700 bg-indigo-700 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {recruiterMode ? (
                <>
                  <Briefcase className="h-3.5 w-3.5" /> Recruiter View On
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" /> Recruiter Mode
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleCopyUrl}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                copied
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied Link!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copy Link
                </>
              )}
            </button>
            <a
              href={linkedInShareUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Linkedin className="h-3.5 w-3.5" /> Share
            </a>
          </div>
        </div>
      </div>

      <main className="flex-1">
        {briefOpen && (
          <div className="mx-auto max-w-5xl px-6 pt-6">
            <RecruiterQuickBriefCard
              portfolio={portfolio}
              isPublicLive={!isLegacyDemo}
              onClose={() => setBriefOpen(false)}
              onContactOwner={() => {
                const target =
                  document.getElementById('contact') ||
                  document.querySelector('form');
                target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              onOpenVoiceAgent={
                portfolio.visibility.allowRecruiterAssistant
                  ? () => setAssistantOpen(true)
                  : undefined
              }
              onProjectClick={(projectName) =>
                handleTrackEvent('project_click', { projectName })
              }
              onDownloadResume={handleDownloadResumeFromBrief}
            />
          </div>
        )}

        <PortfolioRenderer
          portfolio={portfolio}
          recruiterMode={recruiterMode}
          isPublicLive={!isLegacyDemo}
          onTrackEvent={handleTrackEvent}
        />
      </main>

      {floatingVoiceAssistant}

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        Published with{' '}
        <Link to="/" className="font-medium text-indigo-700 hover:underline">
          PortfolioAI
        </Link>{' '}
        · Your Resume. Your Story. Your AI Portfolio.
      </footer>
    </div>
  );
}
