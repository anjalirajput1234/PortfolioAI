import React, { useEffect, useState } from 'react';
import {
  MessageSquare,
  Pause,
  Play,
  Send,
  Square,
  Volume2,
  Video,
} from 'lucide-react';
import { SafeImage } from '../ui/SafeImage';
import { apiRequest } from '../../services/api';

import type { ExtractedProfile } from '../../types';

export interface PublicAvatarData {
  avatarStyle: 'executive' | 'minimal_card' | 'studio_portrait';
  voice: string;
  language: string;
  script: string;
  sectionScripts: {
    intro: string;
    skills: string;
    experience: string;
    projects: string;
  };
  provider: string;
  generationStatus: string;
  videoUrl: string;
}

export interface PublicAskPortfolioContext {
  title: string;
  targetRole: string;
  fullName: string;
  professionalTitle: string;
  location: string;
  summary: string;
  skills: string[];
  workExperience: ExtractedProfile['workExperience'];
  projects: ExtractedProfile['projects'];
  education: ExtractedProfile['education'];
  certifications: string[];
}

interface PublicAvatarPresenterProps {
  candidateName: string;
  candidateTitle: string;
  profileImageUrl?: string;
  avatar: PublicAvatarData;
  slug?: string;
  portfolioContext?: PublicAskPortfolioContext;
  allowRecruiterAssistant?: boolean;
  darkTheme?: boolean;
  accentColor?: string;
  onTrackEvent?: (eventType: 'avatar_play') => void;
}

type ChapterKey = 'intro' | 'skills' | 'experience' | 'projects';

export function PublicAvatarPresenter({
  candidateName,
  candidateTitle,
  profileImageUrl,
  avatar,
  slug,
  portfolioContext,
  allowRecruiterAssistant = true,
  darkTheme = false,
  accentColor = '#4338ca',
  onTrackEvent,
}: PublicAvatarPresenterProps) {
  const [activeChapter, setActiveChapter] = useState<ChapterKey>('intro');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [speechSupported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window
  );
  const [qaOpen, setQaOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaHistory, setQaHistory] = useState<
    Array<{ q: string; a: string }>
  >([]);

  useEffect(() => {
    return () => {
      if (speechSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [speechSupported]);

  const currentScript =
    avatar.sectionScripts?.[activeChapter] || avatar.script || '';

  const handlePlay = (chapter: ChapterKey = activeChapter) => {
    setActiveChapter(chapter);
    const textToSpeak = avatar.sectionScripts?.[chapter] || avatar.script;
    if (!speechSupported || !textToSpeak) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = avatar.language || 'en-US';

    const voices = window.speechSynthesis.getVoices();
    if (avatar.voice && avatar.voice !== 'default') {
      const matched = voices.find((v) => v.name === avatar.voice);
      if (matched) utterance.voice = matched;
    }

    utterance.onstart = () => {
      setIsSpeaking(true);
      setIsPaused(false);
      onTrackEvent?.('avatar_play');
    };
    utterance.onend = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
      setIsPaused(false);
    };
    window.speechSynthesis.speak(utterance);
  };

  const handleTogglePause = () => {
    if (!speechSupported) return;
    if (isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else if (isSpeaking) {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  };

  const handleStop = () => {
    if (!speechSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
    setIsPaused(false);
  };

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!slug && !portfolioContext) || !question.trim() || qaLoading) return;
    const asked = question.trim();
    setQaLoading(true);
    setQuestion('');
    try {
      const data = await apiRequest<{ answer: string }>('/api/ai/public-ask', {
        method: 'POST',
        body: JSON.stringify({
          question: asked,
          portfolioContext: portfolioContext || {
            title: candidateName,
            targetRole: candidateTitle,
            fullName: candidateName,
            professionalTitle: candidateTitle,
            location: '',
            summary: currentScript,
            skills: [],
            workExperience: [],
            projects: [],
            education: [],
            certifications: [],
          },
        }),
      });
      setQaHistory((prev) => [...prev, { q: asked, a: data.answer }]);
    } catch (err) {
      setQaHistory((prev) => [
        ...prev,
        {
          q: asked,
          a:
            err instanceof Error
              ? err.message
              : 'Unable to answer right now.',
        },
      ]);
    } finally {
      setQaLoading(false);
    }
  };

  const surfaceClass = darkTheme
    ? 'border-slate-800 bg-slate-900/90 text-slate-100'
    : 'border-slate-200 bg-white text-slate-900';

  const mutedClass = darkTheme ? 'text-slate-400' : 'text-slate-600';

  const chapters: Array<{ key: ChapterKey; label: string }> = [
    { key: 'intro', label: 'Introduction' },
    { key: 'skills', label: 'Core Skills' },
    { key: 'experience', label: 'Experience' },
    { key: 'projects', label: 'Projects' },
  ];

  return (
    <section
      aria-label="Digital Candidate Presenter"
      className={`rounded-2xl border p-6 shadow-sm ${surfaceClass}`}
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-4">
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200/70">
            <SafeImage
              src={
                profileImageUrl ||
                '/src/assets/images/avatar_presenter_studio_1795446454441.jpg'
              }
              alt={`${candidateName} presenter portrait`}
              className="h-full w-full object-cover"
              fallbackLabel={candidateName.slice(0, 2).toUpperCase()}
            />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
              <span style={{ color: accentColor }}>Digital Presenter</span>
              <span className={mutedClass} aria-hidden="true">
                ·
              </span>
              <span className={mutedClass}>
                {avatar.videoUrl
                  ? 'Video Presenter'
                  : 'Interactive Text & Voice Walkthrough'}
              </span>
            </div>
            <h3 className="mt-1 text-lg font-semibold">
              {candidateName} — {candidateTitle}
            </h3>
            <p className={`mt-1 text-sm ${mutedClass}`}>
              Select a chapter to hear or read a grounded walkthrough of this portfolio.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {speechSupported ? (
            <>
              {!isSpeaking ? (
                <button
                  type="button"
                  onClick={() => handlePlay(activeChapter)}
                  style={{ backgroundColor: accentColor }}
                  className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap"
                >
                  <Play className="h-3.5 w-3.5" />
                  Play Walkthrough
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                      darkTheme
                        ? 'border-slate-700 bg-slate-800 text-slate-100'
                        : 'border-slate-200 bg-slate-50 text-slate-800'
                    }`}
                  >
                    {isPaused ? (
                      <>
                        <Play className="h-3.5 w-3.5" /> Resume
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleStop}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                      darkTheme
                        ? 'border-slate-700 bg-slate-800 text-slate-300'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <Square className="h-3.5 w-3.5" /> Stop
                  </button>
                </>
              )}
            </>
          ) : (
            <span className={`text-[11px] font-medium ${mutedClass}`}>
              Voice playback unavailable in this browser — read chapters below
            </span>
          )}

          {allowRecruiterAssistant && slug && (
            <button
              type="button"
              onClick={() => setQaOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                darkTheme
                  ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                  : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {qaOpen ? 'Hide Recruiter Q&A' : 'Ask About Profile'}
            </button>
          )}
        </div>
      </div>

      {/* External Video Render if connected & generated */}
      {avatar.videoUrl && (
        <div className="mt-5 overflow-hidden rounded-xl border border-slate-200/70 bg-black">
          <video
            src={avatar.videoUrl}
            controls
            className="aspect-video w-full max-h-80 object-cover"
          />
        </div>
      )}

      {/* Chapter Selector */}
      <div
        className={`mt-5 flex flex-wrap gap-1.5 rounded-xl p-1 ${
          darkTheme ? 'bg-slate-800/80' : 'bg-slate-100'
        }`}
      >
        {chapters.map((c) => {
          const active = activeChapter === c.key;
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => {
                setActiveChapter(c.key);
                if (isSpeaking) handlePlay(c.key);
              }}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? darkTheme
                    ? 'bg-slate-950 text-white shadow-sm'
                    : 'bg-white text-slate-900 shadow-sm'
                  : darkTheme
                  ? 'text-slate-300 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {c.label}
            </button>
          );
        })}
      </div>

      {/* Spoken Script Display */}
      <div
        className={`mt-4 rounded-xl border p-4 ${
          darkTheme
            ? 'border-slate-800 bg-slate-950/60'
            : 'border-slate-200/80 bg-slate-50/70'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className={`inline-flex items-center gap-1.5 font-medium ${mutedClass}`}>
            <Volume2 className="h-3.5 w-3.5" />
            {isSpeaking && !isPaused
              ? 'Speaking chapter...'
              : isPaused
              ? 'Paused'
              : 'Presenter Script'}
          </span>
          {!avatar.videoUrl && (
            <span className={`inline-flex items-center gap-1 ${mutedClass}`}>
              <Video className="h-3 w-3" />
              Text & browser speech mode
            </span>
          )}
        </div>
        <p className="mt-2.5 text-sm leading-relaxed">
          “{currentScript}”
        </p>
      </div>

      {/* Optional Recruiter Q&A Assistant */}
      {qaOpen && allowRecruiterAssistant && slug && (
        <div
          className={`mt-4 rounded-xl border p-4 ${
            darkTheme
              ? 'border-slate-800 bg-slate-950/80'
              : 'border-slate-200 bg-slate-50'
          }`}
        >
          <p className="text-xs font-medium">
            Recruiter Profile Q&amp;A (answers strictly from approved portfolio data)
          </p>
          {qaHistory.length > 0 && (
            <div className="mt-3 space-y-3 max-h-56 overflow-y-auto pr-1">
              {qaHistory.map((item, idx) => (
                <div key={idx} className="space-y-1 text-xs">
                  <p className="font-semibold">Q: {item.q}</p>
                  <p className={`leading-relaxed ${mutedClass}`}>{item.a}</p>
                </div>
              ))}
            </div>
          )}
          <form onSubmit={handleAskQuestion} className="mt-3 flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about specific skills, architecture work, or availability..."
              className={`flex-1 rounded-lg border px-3 py-2 text-xs focus:outline-none ${
                darkTheme
                  ? 'border-slate-700 bg-slate-900 text-slate-100 placeholder:text-slate-500'
                  : 'border-slate-200 bg-white text-slate-900 placeholder:text-slate-400'
              }`}
            />
            <button
              type="submit"
              disabled={qaLoading || !question.trim()}
              style={{ backgroundColor: accentColor }}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              {qaLoading ? 'Answering...' : 'Ask'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
