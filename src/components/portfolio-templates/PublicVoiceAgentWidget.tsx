import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Conversation,
  type DisconnectionDetails,
  type MessagePayload,
} from '@elevenlabs/client';
import {
  AlertCircle,
  Bot,
  Globe,
  Loader2,
  Mail,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  PhoneCall,
  PhoneOff,
  RefreshCw,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import type {
  PublicPortfolioSnapshot,
  VoiceAgentSessionResponse,
  VoiceAgentStatus,
} from '../../types';

export type VoiceWidgetState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'speaking'
  | 'fallback'
  | 'error';

export type AssistantDisplayStatus = VoiceWidgetState | 'thinking';

interface TranscriptEntry {
  id: string;
  role: 'user' | 'agent';
  text: string;
  source: 'voice' | 'text';
}

interface SanitizedKnowledgePayload {
  slug: string;
  portfolioTitle: string;
  targetRole: string;
  candidate: {
    fullName: string;
    professionalTitle: string;
    location: string;
  };
  summary: string;
  recruiterSummary: string;
  skills: {
    technical: string[];
    soft: string[];
  };
  experience: Array<{
    position: string;
    company: string;
    period: string;
    highlights: string[];
  }>;
  projects: Array<{
    name: string;
    role: string;
    description: string;
    technologies: string[];
    liveUrl?: string;
    githubUrl?: string;
  }>;
  education: Array<{
    degree: string;
    fieldOfStudy: string;
    institution: string;
    period: string;
  }>;
  certifications: string[];
  achievements: string[];
}

interface PublicVoiceAgentWidgetProps {
  portfolio: PublicPortfolioSnapshot;
  voiceStatus: VoiceAgentStatus | null;
  statusLoading?: boolean;
  recruiterMode: boolean;
  onTrackVoiceSession: () => void;
  variant?: 'floating' | 'inline';
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  isOwnerPreview?: boolean;
  isDraftPreview?: boolean;
}

const STARTER_QUESTIONS: Record<'en' | 'hi', string[]> = {
  en: [
    'Tell me about your top projects',
    'What are your core technical skills?',
    'Summarize your experience & education',
    'Why should we hire you?',
  ],
  hi: [
    'अपने प्रमुख प्रोजेक्ट्स के बारे में बताइए',
    'आपकी मुख्य तकनीकी स्किल्स क्या हैं?',
    'अपने कार्य अनुभव और शिक्षा का सारांश दीजिए',
    'हमें आपको क्यों हायर करना चाहिए?',
  ],
};

function isQuotaMessage(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('quota') ||
    lower.includes('credit') ||
    lower.includes('balance') ||
    lower.includes('limit') ||
    lower.includes('exhausted') ||
    lower.includes('402') ||
    lower.includes('429')
  );
}

function isOverrideRejectedMessage(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('override') ||
    lower.includes('not allowed') ||
    lower.includes('cannot override')
  );
}

export function PublicVoiceAgentWidget({
  portfolio,
  voiceStatus,
  statusLoading = false,
  recruiterMode,
  onTrackVoiceSession,
  variant = 'floating',
  isOpen: controlledOpen,
  onOpenChange,
  isOwnerPreview = false,
  isDraftPreview = false,
}: PublicVoiceAgentWidgetProps) {
  const [internalOpen, setInternalOpen] = useState(variant === 'inline');
  const isOpen =
    variant === 'inline'
      ? true
      : controlledOpen !== undefined
      ? controlledOpen
      : internalOpen;

  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onOpenChange?.(next);
  };

  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [uiState, setUiState] = useState<VoiceWidgetState>('idle');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [micMuted, setMicMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [verifiedKnowledge, setVerifiedKnowledge] =
    useState<SanitizedKnowledgePayload | null>(null);

  const [showTextQa, setShowTextQa] = useState(true);
  const [textInput, setTextInput] = useState('');
  const [textLoading, setTextLoading] = useState(false);

  const conversationRef = useRef<Conversation | null>(null);
  const userEndedRef = useRef(false);
  const retriedWithoutOverridesRef = useRef(false);
  const sessionTrackedRef = useRef(false);
  const hasReceivedMessageRef = useRef(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const isLiveSession =
    uiState === 'connecting' || uiState === 'listening' || uiState === 'speaking';

  const trackSessionOnce = () => {
    if (sessionTrackedRef.current) return;
    sessionTrackedRef.current = true;
    onTrackVoiceSession();
  };

  // Fetch authoritative sanitized public knowledge when assistant opens on a published portfolio
  useEffect(() => {
    if (!isOpen || isDraftPreview || !portfolio.slug) return;
    let active = true;
    fetch(`/api/voice-agent/knowledge/${encodeURIComponent(portfolio.slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { knowledge?: SanitizedKnowledgePayload } | null) => {
        if (active && data?.knowledge) {
          setVerifiedKnowledge(data.knowledge);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, isDraftPreview, portfolio.slug]);

  useEffect(() => {
    if (!statusLoading && voiceStatus && !voiceStatus.configured && !isLiveSession) {
      setUiState('fallback');
      setShowTextQa(true);
      setStatusNotice(
        'Live voice Q&A is not activated yet. Ask questions using grounded Text Chat Q&A below.'
      );
    } else if (
      !statusLoading &&
      voiceStatus?.configured &&
      uiState === 'fallback' &&
      !errorMessage &&
      !statusNotice
    ) {
      setUiState('idle');
    }
  }, [
    statusLoading,
    voiceStatus,
    isLiveSession,
    uiState,
    errorMessage,
    statusNotice,
  ]);

  // Smooth scroll transcript to newest bubble
  useEffect(() => {
    if (isOpen) {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [transcript, textLoading, isOpen]);

  // Real WebAudio volume level polling strictly while active
  useEffect(() => {
    if (uiState !== 'listening' && uiState !== 'speaking') {
      setAudioLevel(0);
      return;
    }
    const timer = window.setInterval(() => {
      const conv = conversationRef.current;
      if (!conv) return;
      try {
        const level =
          uiState === 'speaking' ? conv.getOutputVolume() : conv.getInputVolume();
        setAudioLevel(
          Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0
        );
      } catch {
        setAudioLevel(0);
      }
    }, 120);
    return () => window.clearInterval(timer);
  }, [uiState]);

  // Ensure WebSocket/audio session closes cleanly on unmount or portfolio slug change
  useEffect(() => {
    return () => {
      userEndedRef.current = true;
      const active = conversationRef.current;
      conversationRef.current = null;
      if (active) {
        void active.endSession().catch(() => {});
      }
    };
  }, [portfolio.slug]);

  const publicAskContext = useMemo(() => {
    if (verifiedKnowledge) {
      return {
        title: verifiedKnowledge.portfolioTitle,
        targetRole: verifiedKnowledge.targetRole,
        fullName: verifiedKnowledge.candidate.fullName,
        professionalTitle: verifiedKnowledge.candidate.professionalTitle,
        location: verifiedKnowledge.candidate.location,
        summary: verifiedKnowledge.summary,
        recruiterSummary: verifiedKnowledge.recruiterSummary,
        skills: [
          ...verifiedKnowledge.skills.technical,
          ...verifiedKnowledge.skills.soft,
        ],
        workExperience: verifiedKnowledge.experience.map((e, i) => ({
          id: `exp_${i}`,
          company: e.company,
          position: e.position,
          location: '',
          startDate: e.period.split('–')[0]?.trim() || '',
          endDate: e.period.split('–')[1]?.trim() || '',
          current: false,
          description: e.highlights,
        })),
        projects: verifiedKnowledge.projects.map((p, i) => ({
          id: `proj_${i}`,
          name: p.name,
          role: p.role,
          description: p.description,
          technologies: p.technologies,
          liveUrl: p.liveUrl || '',
          githubUrl: p.githubUrl || '',
        })),
        education: verifiedKnowledge.education.map((edu, i) => ({
          id: `edu_${i}`,
          institution: edu.institution,
          degree: edu.degree,
          fieldOfStudy: edu.fieldOfStudy,
          startDate: edu.period.split('–')[0]?.trim() || '',
          endDate: edu.period.split('–')[1]?.trim() || '',
          gpa: '',
        })),
        certifications: verifiedKnowledge.certifications,
        achievements: verifiedKnowledge.achievements,
      };
    }

    const profile = portfolio.profileData;
    return {
      title: portfolio.title,
      targetRole: portfolio.targetRole,
      fullName: profile.fullName,
      professionalTitle: profile.professionalTitle,
      location: profile.location,
      summary: portfolio.content.aboutBio || profile.summary,
      recruiterSummary: portfolio.content.recruiterSummary,
      skills:
        profile.technicalSkills?.length > 0
          ? [...profile.technicalSkills, ...(profile.softSkills || [])]
          : profile.skills || [],
      workExperience: profile.workExperience || [],
      projects: profile.projects || [],
      education: profile.education || [],
      certifications: profile.certifications || [],
      achievements: profile.achievements || [],
    };
  }, [verifiedKnowledge, portfolio]);

  const appendTranscript = (entry: TranscriptEntry) => {
    setTranscript((prev) => {
      const idx = prev.findIndex(
        (m) => m.id === entry.id && m.role === entry.role
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = entry;
        return copy;
      }
      return [...prev, entry];
    });
  };

  const stopActiveSession = async (nextState: VoiceWidgetState = 'idle') => {
    userEndedRef.current = true;
    const conv = conversationRef.current;
    conversationRef.current = null;
    setMicMuted(false);
    setAudioLevel(0);
    if (conv) {
      try {
        await conv.endSession();
      } catch {
        // Ignore teardown errors
      }
    }
    setUiState(nextState);
  };

  const startVoiceConversation = async (allowOverrides = true) => {
    if (isLiveSession) return;

    if (isDraftPreview) {
      setUiState('fallback');
      setShowTextQa(true);
      setStatusNotice(
        'This portfolio is still a Private Draft. Publish it to activate live ElevenLabs voice sessions; Text Chat Q&A preview works right now.'
      );
      return;
    }

    setErrorMessage('');
    setStatusNotice('');
    setUiState('connecting');
    userEndedRef.current = false;
    hasReceivedMessageRef.current = false;
    if (allowOverrides) {
      retriedWithoutOverridesRef.current = false;
    }

    // 1. Check browser microphone support & permission first
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setUiState('fallback');
      setShowTextQa(true);
      setStatusNotice(
        'Microphone audio capture is unavailable in this browser. Continue with grounded Text Chat Q&A below.'
      );
      return;
    }

    try {
      const testStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      testStream.getTracks().forEach((t) => t.stop());
    } catch (micErr) {
      const errName =
        micErr && typeof micErr === 'object' && 'name' in micErr
          ? String((micErr as { name?: string }).name || '')
          : '';
      const msg =
        errName === 'NotAllowedError' || errName === 'PermissionDeniedError'
          ? 'Microphone permission was denied in your browser.'
          : errName === 'NotFoundError'
          ? 'No microphone device was detected.'
          : micErr instanceof Error
          ? micErr.message
          : 'Microphone permission denied.';
      setUiState('fallback');
      setShowTextQa(true);
      setStatusNotice(
        `${msg} Allow microphone access to speak, or ask questions via Text Chat Q&A below.`
      );
      return;
    }

    // 2. Request signed session from server (ELEVENLABS_API_KEY & ELEVENLABS_AGENT_ID stay server-side)
    let sessionData: VoiceAgentSessionResponse;
    try {
      const resp = await fetch('/api/voice-agent/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: portfolio.slug, language }),
      });
      sessionData = (await resp.json()) as VoiceAgentSessionResponse;

      if (!resp.ok || sessionData.status !== 'ready' || !sessionData.signedUrl) {
        if (
          resp.status === 402 ||
          resp.status === 429 ||
          resp.status === 501 ||
          sessionData.status === 'quota_exceeded' ||
          sessionData.status === 'awaiting_credentials'
        ) {
          setUiState('fallback');
          setShowTextQa(true);
          setStatusNotice(
            sessionData.message ||
              'ElevenLabs voice credits or configuration unavailable. Continued with Text Chat Q&A.'
          );
          return;
        }
        setUiState('error');
        setShowTextQa(true);
        setErrorMessage(
          sessionData.message || 'Unable to start live voice session.'
        );
        return;
      }
    } catch {
      setUiState('error');
      setShowTextQa(true);
      setErrorMessage(
        'Could not reach the voice session endpoint. Continue with Text Chat Q&A below.'
      );
      return;
    }

    // 3. Connect live ElevenLabs Conversational AI WebSocket session via signedUrl
    const ctx = sessionData.sessionContext;
    try {
      const conversation = await Conversation.startSession({
        signedUrl: sessionData.signedUrl,
        connectionType: 'websocket',
        ...(ctx?.dynamicVariables
          ? { dynamicVariables: ctx.dynamicVariables }
          : {}),
        ...(allowOverrides && ctx
          ? {
              overrides: {
                agent: {
                  language: ctx.language,
                  firstMessage: ctx.firstMessage,
                  prompt: { prompt: ctx.systemPrompt },
                },
              },
            }
          : {}),
        onConnect: () => {
          setUiState('listening');
          setStatusNotice(
            language === 'hi'
              ? 'लाइव वॉइस कनेक्टेड है — अब आप हिंदी में बोल सकते हैं।'
              : 'Live voice connected — speak your question clearly.'
          );
          trackSessionOnce();
          if (!allowOverrides && ctx?.systemPrompt) {
            try {
              conversationRef.current?.sendContextualUpdate(ctx.systemPrompt);
            } catch {
              // Ignore if connection is closing
            }
          }
        },
        onModeChange: ({ mode }) => {
          setUiState(mode === 'speaking' ? 'speaking' : 'listening');
        },
        onMessage: (payload: MessagePayload) => {
          hasReceivedMessageRef.current = true;
          if (!payload.message?.trim()) return;
          appendTranscript({
            id: `voice-${payload.event_id || Date.now()}`,
            role: payload.role,
            text: payload.message,
            source: 'voice',
          });
        },
        onAgentResponseCorrection: ({
          original_agent_response,
          corrected_agent_response,
        }) => {
          if (!corrected_agent_response) return;
          setTranscript((prev) =>
            prev.map((m) =>
              m.role === 'agent' && m.text === original_agent_response
                ? { ...m, text: corrected_agent_response }
                : m
            )
          );
        },
        onError: (msg: string) => {
          if (userEndedRef.current) return;
          if (isQuotaMessage(msg)) {
            setUiState('fallback');
            setShowTextQa(true);
            setStatusNotice(
              'ElevenLabs free tier credits or rate limit reached during the call. Continued with Text Chat Q&A.'
            );
            return;
          }
          setErrorMessage(msg || 'Voice connection encountered an error.');
          setUiState('error');
          setShowTextQa(true);
        },
        onDisconnect: (details: DisconnectionDetails) => {
          conversationRef.current = null;
          setMicMuted(false);
          setAudioLevel(0);

          if (userEndedRef.current || details.reason === 'user') {
            setUiState('idle');
            setStatusNotice('');
            return;
          }

          if (details.reason === 'agent') {
            setUiState('idle');
            setStatusNotice('Voice session ended.');
            return;
          }

          const combinedErr =
            `${details.message || ''} ${details.closeReason || ''}`.trim();
          if (
            allowOverrides &&
            !retriedWithoutOverridesRef.current &&
            !hasReceivedMessageRef.current &&
            isOverrideRejectedMessage(combinedErr)
          ) {
            retriedWithoutOverridesRef.current = true;
            void startVoiceConversation(false);
            return;
          }

          if (isQuotaMessage(combinedErr)) {
            setUiState('fallback');
            setShowTextQa(true);
            setStatusNotice(
              'ElevenLabs free tier credits or quota limit reached. Continued with grounded Text Chat Q&A.'
            );
            return;
          }

          setUiState('error');
          setShowTextQa(true);
          setErrorMessage(
            combinedErr ||
              'Live voice session disconnected unexpectedly. You can retry or use Text Chat Q&A below.'
          );
        },
      });

      conversationRef.current = conversation;
    } catch (err) {
      conversationRef.current = null;
      const errText =
        err instanceof Error ? err.message : 'Unable to connect voice session.';
      if (isQuotaMessage(errText)) {
        setUiState('fallback');
        setShowTextQa(true);
        setStatusNotice(
          'ElevenLabs voice credits exhausted. Continued with grounded Text Chat Q&A.'
        );
      } else {
        setUiState('error');
        setShowTextQa(true);
        setErrorMessage(errText);
      }
    }
  };

  const handleToggleMute = () => {
    const conv = conversationRef.current;
    if (!conv) return;
    const nextMuted = !micMuted;
    try {
      conv.setMicMuted(nextMuted);
      setMicMuted(nextMuted);
    } catch {
      // Ignore mute error
    }
  };

  const handleTextAsk = async (submittedQuestion: string) => {
    const q = submittedQuestion.trim();
    if (!q || textLoading) return;

    trackSessionOnce();

    // If a live ElevenLabs voice conversation is already open, send text straight into the voice session!
    if (conversationRef.current && conversationRef.current.isOpen()) {
      appendTranscript({
        id: `user-text-${Date.now()}`,
        role: 'user',
        text: q,
        source: 'voice',
      });
      setTextInput('');
      conversationRef.current.sendUserMessage(q);
      return;
    }

    setTextLoading(true);
    setTextInput('');
    appendTranscript({
      id: `qa-q-${Date.now()}`,
      role: 'user',
      text: q,
      source: 'text',
    });

    try {
      const res = await apiRequest<{ answer: string }>('/api/ai/public-ask', {
        method: 'POST',
        body: JSON.stringify({
          slug: isDraftPreview ? undefined : portfolio.slug,
          question: q,
          language,
          portfolioContext: publicAskContext,
        }),
      });
      appendTranscript({
        id: `qa-a-${Date.now()}`,
        role: 'agent',
        text: res.answer,
        source: 'text',
      });
    } catch (err) {
      appendTranscript({
        id: `qa-err-${Date.now()}`,
        role: 'agent',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to answer right now. Please use the contact form on this page.',
        source: 'text',
      });
    } finally {
      setTextLoading(false);
    }
  };

  const handleScrollToContact = () => {
    if (isOwnerPreview) return;
    setOpen(false);
    setTimeout(() => {
      const target =
        document.getElementById('contact') || document.querySelector('form');
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const displayStatus: AssistantDisplayStatus = textLoading ? 'thinking' : uiState;

  const stateBadgeConfig: Record<
    AssistantDisplayStatus,
    { label: string; badgeClass: string }
  > = {
    idle: {
      label: 'Ready',
      badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    },
    connecting: {
      label: 'Connecting',
      badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    },
    listening: {
      label: micMuted ? 'Listening (Muted)' : 'Listening',
      badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    },
    speaking: {
      label: 'Speaking',
      badgeClass: 'border-indigo-300 bg-indigo-100 text-indigo-800',
    },
    thinking: {
      label: 'Thinking',
      badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    },
    fallback: {
      label: 'Text Q&A Mode',
      badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    },
    error: {
      label: 'Error',
      badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    },
  };

  const badge = stateBadgeConfig[displayStatus];
  const liveVoiceEnabled = Boolean(voiceStatus?.configured) && !isDraftPreview;
  const candidateName = publicAskContext.fullName || portfolio.profileData.fullName;

  const drawerCard = (
    <section
      id="voice-assistant"
      aria-label="Portfolio AI Chatbot and Voice Assistant"
      className={
        variant === 'floating'
          ? 'fixed bottom-20 right-4 sm:right-5 z-50 w-[calc(100vw-2rem)] sm:w-[430px] max-h-[82vh] flex flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden'
          : `rounded-2xl border p-5 shadow-sm transition-colors ${
              recruiterMode
                ? 'border-indigo-300 bg-indigo-50/40'
                : 'border-slate-200 bg-white'
            }`
      }
    >
      {/* Header */}
      <div
        className={`flex items-start justify-between gap-3 ${
          variant === 'floating'
            ? 'border-b border-slate-200 bg-slate-950 px-4 py-3.5 text-white'
            : 'pb-3'
        }`}
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
              <Bot
                className={`h-4 w-4 ${
                  variant === 'floating' ? 'text-indigo-300' : 'text-indigo-700'
                }`}
              />
              {recruiterMode
                ? 'Recruiter AI Assistant'
                : `${candidateName} · AI Assistant`}
            </span>
            <span
              data-testid="voice-agent-state"
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.badgeClass}`}
            >
              {(displayStatus === 'connecting' || displayStatus === 'thinking') && (
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
              )}
              {(displayStatus === 'idle' ||
                displayStatus === 'listening' ||
                displayStatus === 'speaking') && (
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
              )}
              {badge.label}
            </span>
          </div>
          <p
            className={`text-[11px] truncate ${
              variant === 'floating' ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            {isOwnerPreview
              ? 'Owner Test Preview · Grounded in portfolio data'
              : 'Powered by ElevenLabs · Grounded in published portfolio'}
          </p>
        </div>

        {variant === 'floating' && (
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close AI Assistant"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors shrink-0"
          >
            {isLiveSession ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <X className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      {/* Language Toggle & Voice Call Controls */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 ${
          variant === 'floating'
            ? 'border-b border-slate-100 bg-slate-50 px-4 py-2.5'
            : 'pb-3'
        }`}
      >
        <div
          className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5"
          role="group"
          aria-label="Conversation language"
        >
          <Globe className="ml-2 mr-1 h-3.5 w-3.5 text-slate-400" />
          {(
            [
              { code: 'en', label: 'English' },
              { code: 'hi', label: 'हिन्दी' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.code}
              type="button"
              disabled={isLiveSession}
              title={
                isLiveSession
                  ? 'End active voice call to switch language'
                  : `Switch to ${opt.label}`
              }
              onClick={() => setLanguage(opt.code)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                language === opt.code
                  ? 'bg-indigo-700 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {!isLiveSession ? (
            liveVoiceEnabled ? (
              <button
                type="button"
                disabled={statusLoading}
                onClick={() => void startVoiceConversation(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50 whitespace-nowrap"
              >
                {uiState === 'error' || uiState === 'fallback' ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" /> Retry Voice Call
                  </>
                ) : (
                  <>
                    <PhoneCall className="h-3.5 w-3.5" /> Start Voice Call
                  </>
                )}
              </button>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600">
                <MessageSquare className="h-3 w-3 text-indigo-700" />
                {isDraftPreview ? 'Draft Text Preview' : 'Text Chat Ready'}
              </span>
            )
          ) : (
            <>
              <button
                type="button"
                onClick={handleToggleMute}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                  micMuted
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {micMuted ? (
                  <>
                    <MicOff className="h-3.5 w-3.5" /> Unmute
                  </>
                ) : (
                  <>
                    <Mic className="h-3.5 w-3.5" /> Mute
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void stopActiveSession('idle')}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 whitespace-nowrap"
              >
                <PhoneOff className="h-3.5 w-3.5" /> End Call
              </button>
            </>
          )}
        </div>
      </div>

      {/* Real WebAudio Input/Output Meter (strictly while live call is active) */}
      {(uiState === 'listening' || uiState === 'speaking') && (
        <div
          className={`flex items-center gap-3 border-b border-indigo-100 bg-indigo-50/70 px-4 py-2 ${
            variant === 'inline' ? 'mt-3 rounded-xl border' : ''
          }`}
        >
          <Volume2 className="h-4 w-4 text-indigo-700 shrink-0" />
          <div className="flex-1">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white">
              <div
                className={`h-full transition-all duration-100 ${
                  uiState === 'speaking' ? 'bg-indigo-600' : 'bg-emerald-600'
                }`}
                style={{ width: `${Math.round(audioLevel * 100)}%` }}
              />
            </div>
          </div>
          <span className="text-[11px] font-semibold text-indigo-900 whitespace-nowrap">
            {uiState === 'speaking'
              ? 'Agent speaking...'
              : micMuted
              ? 'Mic muted'
              : 'Listening...'}
          </span>
        </div>
      )}

      {/* Notices / Error Banners */}
      {(statusNotice || errorMessage) && (
        <div
          className={`px-4 py-2 text-[11px] leading-relaxed border-b ${
            errorMessage
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-amber-200 bg-amber-50/70 text-amber-900'
          }`}
        >
          {errorMessage ? (
            <p className="flex items-start gap-1.5 font-medium">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{errorMessage}</span>
            </p>
          ) : (
            <p className="font-medium">{statusNotice}</p>
          )}
        </div>
      )}

      {/* Scrollable Chat + Transcript Body */}
      <div
        className={
          variant === 'floating'
            ? 'flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-slate-50/60 min-h-[240px]'
            : 'mt-3 max-h-72 overflow-y-auto space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5'
        }
      >
        {/* Welcome / Overview Bubble */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700 shadow-xs space-y-2">
          <p>
            {language === 'hi' ? (
              <>
                नमस्ते! मैं <strong className="text-slate-950">{candidateName}</strong> का AI असिस्टेंट हूँ। आप मुझसे वॉइस कॉल या टेक्स्ट चैट के माध्यम से उनके प्रोजेक्ट्स, स्किल्स, अनुभव या उपलब्धियों के बारे में पूछ सकते हैं।
              </>
            ) : (
              <>
                Hi! Ask me anything about{' '}
                <strong className="text-slate-950">{candidateName}</strong>’s
                published projects, technical skills, work experience, or
                achievements via live voice or text chat.
              </>
            )}
          </p>

          {/* One-Click Suggested Question Chips */}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {STARTER_QUESTIONS[language].map((promptText) => (
              <button
                key={promptText}
                type="button"
                disabled={textLoading}
                onClick={() => void handleTextAsk(promptText)}
                className="rounded-lg border border-indigo-200 bg-indigo-50/60 px-2.5 py-1 text-[11px] font-medium text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 text-left transition-colors"
              >
                {promptText}
              </button>
            ))}
          </div>
        </div>

        {/* Live Voice + Text Transcript Bubbles */}
        {transcript.map((item) => (
          <div
            key={item.id}
            className={`flex flex-col ${
              item.role === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                item.role === 'user'
                  ? 'bg-indigo-700 text-white rounded-br-sm'
                  : 'border border-slate-200 bg-white text-slate-800 rounded-bl-sm'
              }`}
            >
              <div className="mb-0.5 flex items-center gap-1.5 text-[10px] opacity-75">
                <span className="font-semibold">
                  {item.role === 'user' ? 'You' : 'AI Assistant'}
                </span>
                <span>·</span>
                <span>{item.source === 'voice' ? 'Voice' : 'Text'}</span>
              </div>
              <p className="whitespace-pre-wrap">{item.text}</p>
            </div>
          </div>
        ))}

        {textLoading && (
          <div className="flex items-start">
            <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600 shadow-xs">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-700" />
              {language === 'hi'
                ? 'प्रकाशित पोर्टफोलियो से उत्तर तैयार किया जा रहा है...'
                : 'Thinking based on published portfolio...'}
            </div>
          </div>
        )}

        <div ref={transcriptEndRef} />
      </div>

      {/* Bottom Chat Input Composer */}
      {(showTextQa || isLiveSession || uiState === 'fallback') && (
        <div
          className={
            variant === 'floating'
              ? 'border-t border-slate-200 bg-white px-4 py-3 space-y-2'
              : 'mt-3 space-y-2'
          }
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleTextAsk(textInput);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={
                isLiveSession
                  ? language === 'hi'
                    ? 'वॉइस सेशन में टेक्स्ट संदेश भेजें...'
                    : 'Send a text message into the live call...'
                  : language === 'hi'
                  ? 'प्रोजेक्ट्स, स्किल्स या अनुभव के बारे में पूछें...'
                  : 'Ask about projects, skills, or experience...'
              }
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={textLoading || !textInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50 whitespace-nowrap"
            >
              {textLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Send
            </button>
          </form>

          {!isOwnerPreview && (
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Grounded strictly in published portfolio data</span>
              <button
                type="button"
                onClick={handleScrollToContact}
                className="inline-flex items-center gap-1 font-medium text-indigo-700 hover:underline"
              >
                <Mail className="h-3 w-3" />
                Contact {candidateName.split(' ')[0]}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );

  if (variant === 'inline') {
    return drawerCard;
  }

  return (
    <>
      {isOpen && drawerCard}

      {/* Floating Bottom-Right Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Minimize AI Assistant' : 'Ask AI Assistant'}
        className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 rounded-2xl border border-indigo-500/30 bg-slate-950 px-4 py-3 text-xs font-semibold text-white shadow-xl hover:bg-slate-900 transition-all"
      >
        <span className="relative flex h-2.5 w-2.5 shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span
            className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
              isLiveSession ? 'bg-indigo-400' : 'bg-emerald-400'
            }`}
          />
        </span>
        {isLiveSession ? (
          <>
            <Mic className="h-4 w-4 text-emerald-300" />
            <span>
              {uiState === 'speaking' ? 'Speaking...' : 'Listening...'}
            </span>
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4 text-indigo-300" />
            <span>
              {recruiterMode ? 'Recruiter AI Assistant' : 'Ask AI Assistant'}
            </span>
          </>
        )}
      </button>
    </>
  );
}
