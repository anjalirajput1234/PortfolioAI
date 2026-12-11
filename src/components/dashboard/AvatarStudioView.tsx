import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  MessageSquare,
  RefreshCw,
  Save,
  Sparkles,
  Video,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../services/api';
import {
  defaultAvatarSettingsForUser,
  getAvatarSettings,
  saveAvatarSettings,
} from '../../services/firestoreRepository';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  AvatarPresenterSettings,
  AvatarProviderStatus,
  AvatarProviderType,
  PortfolioRecord,
  PublicPortfolioSnapshot,
  ResumeRecord,
  VoiceAgentStatus,
} from '../../types';
import { PublicAvatarPresenter } from '../portfolio-templates/PublicAvatarPresenter';
import { PublicVoiceAgentWidget } from '../portfolio-templates/PublicVoiceAgentWidget';

interface AvatarStudioViewProps {
  portfolios: PortfolioRecord[];
  resumes?: ResumeRecord[];
  onGoToSettings: () => void;
}

export function AvatarStudioView({
  portfolios,
  resumes = [],
  onGoToSettings,
}: AvatarStudioViewProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const [settings, setSettings] = useState<AvatarPresenterSettings | null>(null);
  const [providers, setProviders] = useState<AvatarProviderStatus[]>([]);
  const [voiceStatus, setVoiceStatus] = useState<VoiceAgentStatus | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedPortfolioId, setSelectedPortfolioId] = useState(
    portfolios[0]?.portfolioId || ''
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generatingScript, setGeneratingScript] = useState(false);
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [refreshingVoice, setRefreshingVoice] = useState(false);
  const [testAssistantOpen, setTestAssistantOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    if (!selectedPortfolioId && portfolios[0]?.portfolioId) {
      setSelectedPortfolioId(portfolios[0].portfolioId);
    }
  }, [portfolios, selectedPortfolioId]);

  useEffect(() => {
    if (!user) return;
    let active = true;

    const load = async () => {
      try {
        const [avSettings, provRes, voiceRes] = await Promise.all([
          getAvatarSettings(user.uid),
          apiRequest<{ providers: AvatarProviderStatus[] }>('/api/avatar/providers'),
          apiRequest<VoiceAgentStatus>('/api/voice-agent/status').catch(() => null),
        ]);
        if (!active) return;
        setSettings(
          avSettings || defaultAvatarSettingsForUser(user.uid, user.fullName)
        );
        setProviders(provRes.providers);
        if (voiceRes) setVoiceStatus(voiceRes);
      } catch (err) {
        if (!active) return;
        notify(
          err instanceof Error ? err.message : 'Unable to load avatar studio.',
          'error'
        );
        setSettings(defaultAvatarSettingsForUser(user.uid, user.fullName));
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const populateVoices = () => {
        setVoices(window.speechSynthesis.getVoices());
      };
      populateVoices();
      window.speechSynthesis.onvoiceschanged = populateVoices;
    }

    return () => {
      active = false;
    };
  }, [user, notify]);

  // Poll active external video render job if status === 'generating'
  useEffect(() => {
    if (
      !settings ||
      settings.generationStatus !== 'generating' ||
      !settings.videoJobId ||
      settings.provider === 'browser_speech'
    ) {
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await apiRequest<{
          result: {
            status: 'awaiting_credentials' | 'generating' | 'video_ready' | 'failed';
            videoUrl: string;
            videoJobId?: string;
            message: string;
          };
        }>(
          `/api/avatar/status/${encodeURIComponent(settings.provider)}/${encodeURIComponent(settings.videoJobId || '')}`
        );
        if (cancelled) return;
        setStatusMessage(res.result.message);

        if (res.result.status !== 'generating') {
          const updated: AvatarPresenterSettings = {
            ...settings,
            generationStatus: res.result.status,
            videoUrl: res.result.videoUrl || settings.videoUrl,
            updatedAt: new Date().toISOString(),
          };
          const saved = await saveAvatarSettings(updated);
          if (!cancelled) {
            setSettings(saved);
            notify(
              res.result.message,
              res.result.status === 'video_ready' ? 'success' : 'error'
            );
          }
        }
      } catch {
        // Keep polling gracefully on transient hiccups
      }
    };

    const timer = window.setInterval(() => {
      void poll();
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [settings, notify]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const saved = await saveAvatarSettings(settings);
      setSettings(saved);
      notify('AI presenter settings saved to Firebase', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const activePortfolio = portfolios.find(
    (p) => p.portfolioId === selectedPortfolioId
  );
  const approvedResume =
    resumes.find((r) => r.approved && r.approvedProfile) || resumes[0];
  const activeProfile =
    activePortfolio?.profileData ||
    approvedResume?.approvedProfile ||
    approvedResume?.extractedProfile;

  const previewSnapshot = useMemo<PublicPortfolioSnapshot | null>(() => {
    if (!activePortfolio && !activeProfile && !user) return null;
    const baseProfile = activeProfile || {
      fullName: user?.fullName || 'Candidate',
      professionalTitle: user?.professionalRole || 'Professional',
      email: '',
      phone: '',
      location: '',
      summary: '',
      skills: [],
      technicalSkills: [],
      softSkills: [],
      workExperience: [],
      education: [],
      projects: [],
      certifications: [],
      achievements: [],
      languages: [],
      socialLinks: {
        linkedin: '',
        github: '',
        portfolio: '',
      },
    };

    return {
      portfolioId: activePortfolio?.portfolioId || 'owner_preview',
      userId: user?.uid || '',
      slug: activePortfolio?.slug || 'owner-preview',
      title:
        activePortfolio?.title ||
        `${baseProfile.fullName || 'My'} Portfolio Preview`,
      targetRole:
        activePortfolio?.targetRole ||
        baseProfile.professionalTitle ||
        user?.professionalRole ||
        'Candidate',
      templateId: activePortfolio?.templateId || 'modern-professional',
      profileData: {
        ...baseProfile,
        email: '',
        phone: '',
      },
      content: activePortfolio?.content || {
        heroHeadline: baseProfile.professionalTitle || 'Portfolio Preview',
        heroSubheadline: '',
        aboutBio: baseProfile.summary || '',
        recruiterSummary: baseProfile.summary || '',
        skillsOverview: '',
        projectHighlights: {},
        experienceHighlights: {},
        contentSources: {
          heroHeadline: 'resume',
          aboutBio: 'resume',
          recruiterSummary: 'resume',
        },
      },
      theme: activePortfolio?.theme || {
        primaryColor: '#4338ca',
        fontPairing: 'geometric',
        darkMode: false,
        backgroundStyle: 'clean',
        profileImageUrl: user?.photoURL || '',
        visibleSections: [],
        sectionOrder: [],
      },
      visibility: activePortfolio?.visibility || {
        showEmail: false,
        showPhone: false,
        allowResumeDownload: false,
        showAvatarPresenter: true,
        allowRecruiterAssistant: true,
      },
      seo: activePortfolio?.seo || { title: '', description: '' },
      publicationStatus: 'published',
      updatedAt: activePortfolio?.updatedAt || new Date().toISOString(),
    };
  }, [activePortfolio, activeProfile, user]);

  const handleGenerateScript = async () => {
    if (!settings) return;
    if (!activeProfile) {
      notify(
        'Upload and approve a resume (or create a portfolio) before generating a tailored script.',
        'error'
      );
      return;
    }

    setGeneratingScript(true);
    try {
      const res = await apiRequest<{
        script: string;
        sectionScripts: AvatarPresenterSettings['sectionScripts'];
      }>('/api/ai/avatar-script', {
        method: 'POST',
        body: JSON.stringify({
          profile: activeProfile,
          targetRole:
            activePortfolio?.targetRole ||
            activeProfile.professionalTitle ||
            user?.professionalRole ||
            'Candidate',
          language: settings.language,
        }),
      });

      const updated: AvatarPresenterSettings = {
        ...settings,
        script: res.script || settings.script,
        sectionScripts: res.sectionScripts || settings.sectionScripts,
        updatedAt: new Date().toISOString(),
      };
      const saved = await saveAvatarSettings(updated);
      setSettings(saved);
      notify('Presenter script generated from approved profile', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Script generation failed.',
        'error'
      );
    } finally {
      setGeneratingScript(false);
    }
  };

  const handleRenderExternalVideo = async (provider: AvatarProviderType) => {
    if (!settings) return;
    setRenderingVideo(true);
    try {
      const res = await apiRequest<{
        result: {
          status: 'awaiting_credentials' | 'generating' | 'video_ready' | 'failed';
          videoUrl: string;
          videoJobId?: string;
          message: string;
        };
      }>('/api/avatar/render-video', {
        method: 'POST',
        body: JSON.stringify({
          provider,
          script: settings.script || settings.sectionScripts.intro,
          avatarStyle: settings.avatarStyle,
          voice: settings.voice,
          language: settings.language,
        }),
      });

      setStatusMessage(res.result.message);
      const nextSettings: AvatarPresenterSettings = {
        ...settings,
        provider,
        generationStatus: res.result.status,
        videoJobId: res.result.videoJobId,
        videoUrl: res.result.videoUrl || '',
        updatedAt: new Date().toISOString(),
      };
      const saved = await saveAvatarSettings(nextSettings);
      setSettings(saved);
      notify(
        res.result.message,
        res.result.status === 'video_ready'
          ? 'success'
          : res.result.status === 'failed'
          ? 'error'
          : 'info'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Video request failed.', 'error');
    } finally {
      setRenderingVideo(false);
    }
  };

  const handleManualStatusCheck = async () => {
    if (!settings || !settings.videoJobId) return;
    try {
      const res = await apiRequest<{
        result: {
          status: 'awaiting_credentials' | 'generating' | 'video_ready' | 'failed';
          videoUrl: string;
          message: string;
        };
      }>(
        `/api/avatar/status/${encodeURIComponent(settings.provider)}/${encodeURIComponent(settings.videoJobId)}`
      );
      setStatusMessage(res.result.message);
      if (res.result.status !== settings.generationStatus || res.result.videoUrl) {
        const saved = await saveAvatarSettings({
          ...settings,
          generationStatus: res.result.status,
          videoUrl: res.result.videoUrl || settings.videoUrl,
          updatedAt: new Date().toISOString(),
        });
        setSettings(saved);
      }
      notify(res.result.message, res.result.status === 'video_ready' ? 'success' : 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Status check failed.', 'error');
    }
  };

  const handleRefreshVoiceStatus = async () => {
    setRefreshingVoice(true);
    try {
      const latest = await apiRequest<VoiceAgentStatus>('/api/voice-agent/status');
      setVoiceStatus(latest);
      notify(
        latest.configured
          ? 'ElevenLabs voice agent credentials verified'
          : latest.message,
        latest.configured ? 'success' : 'info'
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Unable to check voice agent status.',
        'error'
      );
    } finally {
      setRefreshingVoice(false);
    }
  };

  if (loading || !settings) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            AI Avatar Presenter Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure your digital professional presenter to introduce your
            profile, skills, experience, and projects to recruiters.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Save Presenter
        </button>
      </div>

      {/* Active Render Status Banner */}
      {(settings.generationStatus === 'generating' || statusMessage) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-950">
          <div className="flex items-center gap-2">
            {settings.generationStatus === 'generating' && (
              <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
            )}
            <span>
              <strong>Presenter Status ({settings.generationStatus}):</strong>{' '}
              {statusMessage || 'Rendering video in the background...'}
            </span>
          </div>
          {settings.videoJobId && settings.generationStatus === 'generating' && (
            <button
              type="button"
              onClick={handleManualStatusCheck}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-3 py-1 font-medium text-indigo-800 hover:bg-indigo-100"
            >
              <RefreshCw className="h-3 w-3" /> Check Status
            </button>
          )}
        </div>
      )}

      {/* Live Interactive Preview */}
      <PublicAvatarPresenter
        candidateName={
          activePortfolio?.profileData.fullName ||
          activeProfile?.fullName ||
          user?.fullName ||
          'Candidate'
        }
        candidateTitle={
          activePortfolio?.profileData.professionalTitle ||
          activeProfile?.professionalTitle ||
          user?.professionalRole ||
          'Professional'
        }
        profileImageUrl={
          activePortfolio?.theme.profileImageUrl || user?.photoURL
        }
        avatar={settings}
        allowRecruiterAssistant={false}
      />

      {/* Configuration Form & Providers */}
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <h2 className="text-base font-semibold text-slate-950">
              Presenter Script &amp; Voice
            </h2>
            <div className="flex items-center gap-2">
              {portfolios.length > 0 && (
                <select
                  value={selectedPortfolioId}
                  onChange={(e) => setSelectedPortfolioId(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  {portfolios.map((p) => (
                    <option key={p.portfolioId} value={p.portfolioId}>
                      {p.title}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleGenerateScript}
                disabled={generatingScript}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {generatingScript ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Generate Script with Gemini
              </button>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Visual Style
              </label>
              <select
                value={settings.avatarStyle}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    avatarStyle: e.target
                      .value as AvatarPresenterSettings['avatarStyle'],
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="studio_portrait">Studio Portrait</option>
                <option value="executive">Executive Brief</option>
                <option value="minimal_card">Minimalist Card</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Language
              </label>
              <select
                value={settings.language}
                onChange={(e) =>
                  setSettings({ ...settings, language: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="es-ES">Spanish</option>
                <option value="fr-FR">French</option>
                <option value="de-DE">German</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Browser Speech Voice
              </label>
              <select
                value={settings.voice}
                onChange={(e) =>
                  setSettings({ ...settings, voice: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              >
                <option value="default">System Default</option>
                {voices.slice(0, 20).map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-800">
            <span>Enable AI Presenter on Public Portfolios</span>
            <input
              type="checkbox"
              checked={settings.enabledOnPublic}
              onChange={(e) =>
                setSettings({ ...settings, enabledOnPublic: e.target.checked })
              }
            />
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Full Elevator Pitch Script (used for rendered video avatars)
            </label>
            <textarea
              rows={3}
              value={settings.script}
              onChange={(e) =>
                setSettings({ ...settings, script: e.target.value })
              }
              className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-xs leading-relaxed"
            />
          </div>

          <div className="space-y-3">
            {(
              [
                ['intro', 'Chapter 1: Introduction'],
                ['skills', 'Chapter 2: Core Skills'],
                ['experience', 'Chapter 3: Work Experience'],
                ['projects', 'Chapter 4: Featured Projects'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="block text-xs font-semibold text-slate-700">
                  {label}
                </label>
                <textarea
                  rows={2}
                  value={settings.sectionScripts[key]}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sectionScripts: {
                        ...settings.sectionScripts,
                        [key]: e.target.value,
                      },
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-xs leading-relaxed"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Modular Provider Status */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-950">
              Presenter Delivery Modes
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              PortfolioAI uses a modular presenter adapter. Text &amp; browser
              speech runs immediately; external AI video rendering requires
              server-side provider credentials.
            </p>

            <div className="space-y-3">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-950">
                      {p.name}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        p.configured ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {p.configured ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Connected
                        </>
                      ) : (
                        <>
                          <Info className="h-3.5 w-3.5" /> Awaiting Credentials
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{p.description}</p>
                  {p.requiresCredentials && (
                    <div className="pt-1 flex items-center justify-between gap-2">
                      <span className="font-code text-[11px] text-slate-500">
                        Secret: {p.envVarName}
                      </span>
                      {p.configured ? (
                        <button
                          type="button"
                          onClick={() => handleRenderExternalVideo(p.id)}
                          disabled={renderingVideo}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
                        >
                          <Video className="h-3.5 w-3.5" />
                          {renderingVideo ? 'Submitting...' : 'Render Video'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={onGoToSettings}
                          className="text-xs font-medium text-indigo-700 hover:underline"
                        >
                          Integration Guide →
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* ElevenLabs Conversational AI Voice Agent Readiness */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-950">
                Conversational AI Voice Agent (ElevenLabs)
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRefreshVoiceStatus()}
                  disabled={refreshingVoice}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  title="Re-check server environment secrets"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${refreshingVoice ? 'animate-spin' : ''}`}
                  />
                  Refresh
                </button>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-medium ${
                    voiceStatus?.configured ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {voiceStatus?.configured ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Connected
                    </>
                  ) : (
                    <>
                      <Info className="h-3.5 w-3.5" /> Awaiting Credentials
                    </>
                  )}
                </span>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-600">
              {voiceStatus?.message ||
                'Supports real-time voice Q&A grounded strictly in your published portfolio data.'}
            </p>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {[
                {
                  label: 'ELEVENLABS_API_KEY',
                  ready: Boolean(voiceStatus?.apiKeyConfigured),
                },
                {
                  label: 'ELEVENLABS_AGENT_ID',
                  ready: Boolean(voiceStatus?.agentIdConfigured),
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                >
                  <span className="font-code text-slate-700 truncate">
                    {item.label}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                      item.ready ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {item.ready ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <AlertCircle className="h-3 w-3" />
                    )}
                    {item.ready ? 'Set' : 'Missing'}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {(
                voiceStatus?.supportedLanguages || [
                  { code: 'en', label: 'English' },
                  { code: 'hi', label: 'Hindi (हिन्दी)' },
                ]
              ).map((lang) => (
                <span
                  key={lang.code}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-700"
                >
                  {lang.label}
                </span>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] space-y-2">
              <p className="font-semibold text-slate-800">
                Public Knowledge &amp; Live Widget
              </p>
              {activePortfolio?.publicationStatus === 'published' ? (
                <>
                  <p className="font-code text-indigo-700 break-all">
                    /api/voice-agent/knowledge/{activePortfolio.slug}
                  </p>
                  <p className="text-slate-600">
                    Active on <span className="font-code">/p/{activePortfolio.slug}</span> and Recruiter Mode when{' '}
                    <span className="font-medium">Recruiter Assistant</span> visibility is enabled. Automatically falls back to grounded Text Q&amp;A if ElevenLabs free tier credits run out.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setTestAssistantOpen(true)}
                      disabled={!previewSnapshot}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Test Live Assistant
                    </button>
                    <Link
                      to={`/p/${activePortfolio.slug}?mode=recruiter`}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-indigo-700 hover:bg-slate-50"
                    >
                      Open in Recruiter Mode
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-slate-500">
                    Publish a portfolio to expose read-only public knowledge and live English/Hindi voice Q&amp;A on your public portfolio &amp; Recruiter Mode. Private drafts remain strictly hidden.
                  </p>
                  {previewSnapshot && (
                    <button
                      type="button"
                      onClick={() => setTestAssistantOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-800"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Test Live Assistant
                    </button>
                  )}
                </>
              )}
              <p className="font-code text-slate-500 pt-0.5">
                Server Secrets: ELEVENLABS_API_KEY &amp; ELEVENLABS_AGENT_ID
              </p>
            </div>
          </div>
        </div>
      </div>

      {testAssistantOpen && previewSnapshot && (
        <PublicVoiceAgentWidget
          variant="floating"
          portfolio={previewSnapshot}
          voiceStatus={voiceStatus}
          recruiterMode={false}
          isOpen={testAssistantOpen}
          onOpenChange={setTestAssistantOpen}
          isOwnerPreview={true}
          isDraftPreview={activePortfolio?.publicationStatus !== 'published'}
          onTrackVoiceSession={() => {}}
        />
      )}
    </div>
  );
}
