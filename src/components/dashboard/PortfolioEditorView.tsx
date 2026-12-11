import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Briefcase,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Files,
  Globe,
  ImagePlus,
  Loader2,
  Lock,
  Monitor,
  Plus,
  Redo2,
  RefreshCw,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Undo2,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import {
  duplicatePortfolioRecord,
  publishPortfolioRecord,
  updatePortfolioRecord,
} from '../../services/firestoreRepository';
import {
  uploadProfileImageToStorage,
  uploadProjectImageToStorage,
} from '../../services/storageService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatFriendlyFirestoreError } from '../../lib/firebase';
import type {
  PortfolioContent,
  PortfolioCustomSection,
  PortfolioRecord,
  PortfolioSectionId,
  TemplateId,
  WritingTone,
} from '../../types';
import { PortfolioRenderer } from '../portfolio-templates/PortfolioRenderer';
import {
  getTemplateMeta,
  TEMPLATE_CATALOG,
} from '../portfolio-templates/templateCatalog';
import { TemplatePreviewModal } from '../portfolio-templates/TemplatePreviewModal';

interface PortfolioEditorViewProps {
  portfolio: PortfolioRecord;
  onBack: () => void;
  onUpdated: (portfolio: PortfolioRecord) => void;
  onDuplicated?: (copy: PortfolioRecord) => void;
}

const SECTION_LABELS: Record<PortfolioSectionId, string> = {
  about: 'About Me',
  skills: 'Skills',
  experience: 'Work Experience',
  projects: 'Projects',
  education: 'Education',
  certifications: 'Certifications',
  achievements: 'Achievements',
  contact: 'Contact',
};

const AI_INSTRUCTIONS = [
  'Improve this section',
  'Make it more professional',
  'Make it shorter',
  'Make it more engaging',
  'Rewrite for recruiters',
  'Simplify the language',
  'Correct grammar',
];

export function PortfolioEditorView({
  portfolio,
  onBack,
  onUpdated,
  onDuplicated,
}: PortfolioEditorViewProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const [draft, setDraft] = useState<PortfolioRecord>(() =>
    structuredClone(portfolio)
  );
  const [past, setPast] = useState<PortfolioRecord[]>([]);
  const [future, setFuture] = useState<PortfolioRecord[]>([]);
  const [dirty, setDirty] = useState(false);
  const [autoSaveState, setAutoSaveState] = useState<
    'saved' | 'unsaved' | 'saving' | 'error'
  >('saved');
  const savedSlugRef = useRef(portfolio.slug);

  const [activeTab, setActiveTab] = useState<
    'design' | 'ai-editor' | 'projects-exp' | 'publish'
  >('design');
  const [previewDevice, setPreviewDevice] = useState<
    'desktop' | 'tablet' | 'mobile'
  >('desktop');
  const [recruiterPreview, setRecruiterPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [uploadingImageFor, setUploadingImageFor] = useState<string | null>(null);
  const [copiedMode, setCopiedMode] = useState<'public' | 'recruiter' | null>(
    null
  );

  // Side-by-side AI Editor state
  const [targetField, setTargetField] = useState<
    'heroHeadline' | 'heroSubheadline' | 'aboutBio' | 'recruiterSummary'
  >('aboutBio');
  const [aiTone, setAiTone] = useState<WritingTone>(draft.tone);
  const [aiInstruction, setAiInstruction] = useState(AI_INSTRUCTIONS[0]);
  const [aiLoading, setAiLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<{
    original: string;
    suggested: string;
    rationale: string;
  } | null>(null);

  const applyDraftChange = useCallback(
    (updater: (prev: PortfolioRecord) => PortfolioRecord) => {
      setDraft((prev) => {
        const next = updater(prev);
        setPast((h) => [...h.slice(-24), prev]);
        setFuture([]);
        setDirty(true);
        setAutoSaveState('unsaved');
        return next;
      });
    },
    []
  );

  const handleUndo = () => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setFuture((f) => [draft, ...f.slice(0, 24)]);
    setPast((h) => h.slice(0, -1));
    setDraft(previous);
    setDirty(true);
    setAutoSaveState('unsaved');
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setPast((h) => [...h.slice(-24), draft]);
    setFuture((f) => f.slice(1));
    setDraft(next);
    setDirty(true);
    setAutoSaveState('unsaved');
  };

  const persistDraft = useCallback(
    async (record: PortfolioRecord, silent = false) => {
      setAutoSaveState('saving');
      if (!silent) setSaving(true);
      try {
        const saved = await updatePortfolioRecord(record, savedSlugRef.current);
        savedSlugRef.current = saved.slug;
        setDraft(saved);
        setDirty(false);
        setAutoSaveState('saved');
        onUpdated(saved);
        if (!silent) notify('Portfolio changes saved', 'success');
      } catch (err) {
        setAutoSaveState('error');
        if (!silent) notify(formatFriendlyFirestoreError(err), 'error');
      } finally {
        if (!silent) setSaving(false);
      }
    },
    [notify, onUpdated]
  );

  // Debounced autosave (2.5s after last edit)
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => {
      void persistDraft(draft, true);
    }, 2500);
    return () => clearTimeout(timer);
  }, [dirty, draft, persistDraft]);

  const handleTogglePublish = async () => {
    const nextPublish = draft.publicationStatus !== 'published';
    setSaving(true);
    try {
      const savedFirst = await updatePortfolioRecord(draft, savedSlugRef.current);
      savedSlugRef.current = savedFirst.slug;
      const published = await publishPortfolioRecord(savedFirst, nextPublish);
      setDraft(published);
      setDirty(false);
      setAutoSaveState('saved');
      onUpdated(published);
      notify(
        nextPublish ? 'Portfolio published live' : 'Portfolio moved to draft',
        'success'
      );
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateAll = async () => {
    setRegenerating(true);
    try {
      const aiRes = await apiRequest<{
        content: PortfolioContent;
        seo: { title: string; description: string };
      }>('/api/ai/generate-portfolio', {
        method: 'POST',
        body: JSON.stringify({
          approvedProfile: draft.profileData,
          targetRole: draft.targetRole,
          tone: draft.tone,
        }),
      });
      const nextDraft: PortfolioRecord = {
        ...draft,
        content: aiRes.content,
        seo: aiRes.seo,
      };
      setPast((h) => [...h.slice(-24), draft]);
      setFuture([]);
      await persistDraft(nextDraft, false);
      notify('Regenerated copy with Gemini AI', 'success');
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    } finally {
      setRegenerating(false);
    }
  };

  const handleDuplicate = async () => {
    if (duplicating) return;
    setDuplicating(true);
    try {
      const saved = await updatePortfolioRecord(draft, savedSlugRef.current);
      savedSlugRef.current = saved.slug;
      const copy = await duplicatePortfolioRecord(saved);
      notify('Portfolio duplicated as a new draft version', 'success');
      if (onDuplicated) {
        onDuplicated(copy);
      } else {
        onUpdated(copy);
      }
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    } finally {
      setDuplicating(false);
    }
  };

  const handleSwitchTemplate = (nextId: TemplateId) => {
    const meta = getTemplateMeta(nextId);
    applyDraftChange((prev) => ({
      ...prev,
      templateId: nextId,
      theme: {
        ...prev.theme,
        darkMode: meta.defaultDarkMode,
        fontPairing: meta.defaultFontPairing,
      },
    }));
  };

  const handleRunSectionAI = async (overrideMode?: 'grammar' | 'rewrite') => {
    const original = draft.content[targetField] || '';
    const mode =
      overrideMode ||
      (aiInstruction === 'Correct grammar' ? 'grammar' : 'rewrite');
    setAiLoading(true);
    try {
      const res = await apiRequest<{
        suggestedText: string;
        rationale: string;
      }>('/api/ai/improve-section', {
        method: 'POST',
        body: JSON.stringify({
          sectionName: targetField,
          currentText: original,
          instruction:
            mode === 'grammar'
              ? 'Fix grammar, spelling, and clarity without altering facts.'
              : aiInstruction,
          tone: aiTone,
          mode,
          approvedProfile: draft.profileData,
        }),
      });
      setSuggestion({
        original,
        suggested: res.suggestedText,
        rationale: res.rationale,
      });
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAcceptSuggestion = () => {
    if (!suggestion) return;
    applyDraftChange((prev) => ({
      ...prev,
      content: {
        ...prev.content,
        [targetField]: suggestion.suggested,
        contentSources: {
          ...prev.content.contentSources,
          ...(targetField !== 'heroSubheadline'
            ? { [targetField]: 'ai-generated' as const }
            : {}),
        },
      },
    }));
    setSuggestion(null);
    notify('Suggestion applied to draft', 'info');
  };

  const handleProfileImageFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingImageFor('profile');
    try {
      const uploaded = await uploadProfileImageToStorage(user.uid, file);
      applyDraftChange((prev) => ({
        ...prev,
        theme: { ...prev.theme, profileImageUrl: uploaded.downloadUrl },
      }));
      notify('Profile photo uploaded to Firebase Storage', 'success');
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    } finally {
      setUploadingImageFor(null);
      e.target.value = '';
    }
  };

  const handleProjectImageFile = async (
    projectId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploadingImageFor(projectId);
    try {
      const uploaded = await uploadProjectImageToStorage(
        user.uid,
        draft.portfolioId,
        file
      );
      applyDraftChange((prev) => ({
        ...prev,
        profileData: {
          ...prev.profileData,
          projects: prev.profileData.projects.map((p) =>
            p.id === projectId ? { ...p, imageUrl: uploaded.downloadUrl } : p
          ),
        },
      }));
      notify('Project image uploaded to Firebase Storage', 'success');
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    } finally {
      setUploadingImageFor(null);
      e.target.value = '';
    }
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const order = [...draft.theme.sectionOrder];
    const target = idx + dir;
    if (target < 0 || target >= order.length) return;
    [order[idx], order[target]] = [order[target], order[idx]];
    applyDraftChange((prev) => ({
      ...prev,
      theme: { ...prev.theme, sectionOrder: order },
    }));
  };

  const toggleSectionVisibility = (sec: PortfolioSectionId) => {
    const set = new Set(draft.theme.visibleSections);
    if (set.has(sec)) set.delete(sec);
    else set.add(sec);
    applyDraftChange((prev) => ({
      ...prev,
      theme: { ...prev.theme, visibleSections: Array.from(set) },
    }));
  };

  const publicUrl = `${window.location.origin}/p/${draft.slug}`;

  const previewWidthClass =
    previewDevice === 'mobile'
      ? 'w-[390px]'
      : previewDevice === 'tablet'
      ? 'w-[768px] max-w-full'
      : 'w-full';

  return (
    <div className="space-y-4">
      {/* Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate text-sm font-semibold text-slate-950">
                {draft.title}
              </p>
              <span
                className={`text-[11px] font-medium ${
                  autoSaveState === 'saved'
                    ? 'text-emerald-700'
                    : autoSaveState === 'saving'
                    ? 'text-indigo-700'
                    : autoSaveState === 'error'
                    ? 'text-rose-700'
                    : 'text-amber-700'
                }`}
              >
                {autoSaveState === 'saved' && '· Saved'}
                {autoSaveState === 'saving' && '· Saving...'}
                {autoSaveState === 'unsaved' && '· Unsaved changes'}
                {autoSaveState === 'error' && '· Autosave paused (check slug)'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              {draft.publicationStatus === 'published' ? (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                  Live Public
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  <Lock className="h-2.5 w-2.5" />
                  Unpublished / Draft
                </span>
              )}
              <span className="font-code text-xs text-slate-500">
                /p/{draft.slug}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={past.length === 0}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
              title="Undo"
              aria-label="Undo edit"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={future.length === 0}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
              title="Redo"
              aria-label="Redo edit"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setPreviewDevice('desktop')}
              className={`rounded-md px-2 py-1 text-xs font-medium ${
                previewDevice === 'desktop'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
              title="Desktop Preview"
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('tablet')}
              className={`rounded-md px-2 py-1 text-xs font-medium ${
                previewDevice === 'tablet'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
              title="Tablet Preview (768px)"
            >
              <Tablet className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPreviewDevice('mobile')}
              className={`rounded-md px-2 py-1 text-xs font-medium ${
                previewDevice === 'mobile'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
              title="Mobile Preview (390px)"
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRecruiterPreview((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
              recruiterPreview
                ? 'border-indigo-700 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" /> Recruiter View
          </button>

          <button
            type="button"
            onClick={handleRegenerateAll}
            disabled={regenerating}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`}
            />
            Regenerate
          </button>

          <button
            type="button"
            onClick={handleDuplicate}
            disabled={duplicating}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            title="Save a duplicate copy as a separate portfolio version"
          >
            {duplicating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Files className="h-3.5 w-3.5" />
            )}
            Duplicate
          </button>

          <button
            type="button"
            onClick={() => persistDraft(draft, false)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save
          </button>

          <button
            type="button"
            onClick={handleTogglePublish}
            disabled={saving}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium text-white ${
              draft.publicationStatus === 'published'
                ? 'bg-emerald-700 hover:bg-emerald-800'
                : 'bg-indigo-700 hover:bg-indigo-800'
            }`}
          >
            {draft.publicationStatus === 'published' ? 'Published' : 'Publish'}
          </button>
        </div>
      </div>

      {/* Split Workspace: Controls + Live Preview */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Controls */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 space-y-5 h-fit">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['design', 'Theme'],
                ['ai-editor', 'AI Copy'],
                ['projects-exp', 'Projects'],
                ['publish', 'Publish'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setActiveTab(k)}
                className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeTab === k
                    ? 'bg-white text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeTab === 'design' && (
            <div className="space-y-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Template
                  </label>
                  <button
                    type="button"
                    onClick={() => setTemplateModalOpen(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:underline"
                  >
                    <Eye className="h-3 w-3" /> Preview All Templates
                  </button>
                </div>
                <select
                  value={draft.templateId}
                  onChange={(e) =>
                    handleSwitchTemplate(e.target.value as TemplateId)
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {TEMPLATE_CATALOG.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name} ({tpl.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Accent Color
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      type="color"
                      value={draft.theme.primaryColor}
                      onChange={(e) =>
                        applyDraftChange((prev) => ({
                          ...prev,
                          theme: {
                            ...prev.theme,
                            primaryColor: e.target.value,
                          },
                        }))
                      }
                      className="h-9 w-12 cursor-pointer rounded border border-slate-200"
                    />
                    <span className="font-code text-xs text-slate-600">
                      {draft.theme.primaryColor}
                    </span>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Typography
                  </label>
                  <select
                    value={draft.theme.fontPairing}
                    onChange={(e) =>
                      applyDraftChange((prev) => ({
                        ...prev,
                        theme: {
                          ...prev.theme,
                          fontPairing: e.target.value as
                            | 'geometric'
                            | 'editorial'
                            | 'technical',
                        },
                      }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <option value="geometric">Geometric Sans</option>
                    <option value="editorial">Editorial Serif</option>
                    <option value="technical">Technical Mono</option>
                  </select>
                </div>
              </div>

              {(draft.templateId === 'developer-portfolio' ||
                draft.templateId === 'aiml-engineer') && (
                <label className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs font-medium text-slate-800">
                  <span>Default Dark Mode ({getTemplateMeta(draft.templateId).name})</span>
                  <input
                    type="checkbox"
                    checked={draft.theme.darkMode}
                    onChange={(e) =>
                      applyDraftChange((prev) => ({
                        ...prev,
                        theme: { ...prev.theme, darkMode: e.target.checked },
                      }))
                    }
                  />
                </label>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Profile Photo (Firebase Storage, max 2 MB)
                </label>
                <div className="mt-1.5 flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                    {uploadingImageFor === 'profile' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" />
                    )}
                    Upload Image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleProfileImageFile}
                      className="hidden"
                    />
                  </label>
                  {draft.theme.profileImageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        applyDraftChange((prev) => ({
                          ...prev,
                          theme: { ...prev.theme, profileImageUrl: '' },
                        }))
                      }
                      className="text-xs text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Section Visibility &amp; Order
                </p>
                <div className="space-y-1.5">
                  {draft.theme.sectionOrder.map((sec, idx) => (
                    <div
                      key={sec}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      <label className="flex items-center gap-2 font-medium text-slate-800">
                        <input
                          type="checkbox"
                          checked={draft.theme.visibleSections.includes(sec)}
                          onChange={() => toggleSectionVisibility(sec)}
                        />
                        {SECTION_LABELS[sec]}
                      </label>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveSection(idx, -1)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          aria-label="Move up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, 1)}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          aria-label="Move down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'ai-editor' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Section to Edit
                  </label>
                  <select
                    value={targetField}
                    onChange={(e) => {
                      setTargetField(
                        e.target.value as
                          | 'heroHeadline'
                          | 'heroSubheadline'
                          | 'aboutBio'
                          | 'recruiterSummary'
                      );
                      setSuggestion(null);
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="heroHeadline">Hero Headline</option>
                    <option value="heroSubheadline">Hero Subheadline</option>
                    <option value="aboutBio">About Bio</option>
                    <option value="recruiterSummary">Recruiter Brief</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Tone
                  </label>
                  <select
                    value={aiTone}
                    onChange={(e) => setAiTone(e.target.value as WritingTone)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs capitalize"
                  >
                    {(
                      [
                        'professional',
                        'friendly',
                        'confident',
                        'concise',
                        'creative',
                      ] as const
                    ).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    Current Content
                  </span>
                  <span className="text-slate-500">
                    Source:{' '}
                    {targetField === 'heroSubheadline'
                      ? 'AI / Resume'
                      : draft.content.contentSources[targetField]}
                  </span>
                </div>
                <textarea
                  rows={4}
                  value={draft.content[targetField]}
                  onChange={(e) =>
                    applyDraftChange((prev) => ({
                      ...prev,
                      content: {
                        ...prev.content,
                        [targetField]: e.target.value,
                        contentSources: {
                          ...prev.content.contentSources,
                          ...(targetField !== 'heroSubheadline'
                            ? { [targetField]: 'user-edited' as const }
                            : {}),
                        },
                      },
                    }))
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-200 p-3 text-xs leading-relaxed"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  AI Improvement &amp; Grammar Actions
                </label>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={aiInstruction}
                    onChange={(e) => setAiInstruction(e.target.value)}
                    className="flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  >
                    {AI_INSTRUCTIONS.map((inst) => (
                      <option key={inst} value={inst}>
                        {inst}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleRunSectionAI()}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    {aiLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    Suggest Rewrite
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRunSectionAI('grammar')}
                    disabled={aiLoading}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Fix Grammar
                  </button>
                </div>
              </div>

              {suggestion && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                  <p className="text-xs font-semibold text-indigo-900">
                    Side-by-Side Comparison (Not Applied Until Accepted)
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Original
                      </p>
                      <p className="mt-1 text-xs text-slate-700">
                        {suggestion.original}
                      </p>
                    </div>
                    <div className="rounded-lg border border-indigo-300 bg-white p-2.5">
                      <p className="text-[11px] font-semibold text-indigo-700">
                        Gemini Suggested
                      </p>
                      <p className="mt-1 text-xs text-slate-900">
                        {suggestion.suggested}
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {suggestion.rationale}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleAcceptSuggestion}
                      className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-800"
                    >
                      Accept Suggestion
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRunSectionAI()}
                      disabled={aiLoading}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Regenerate
                    </button>
                    <button
                      type="button"
                      onClick={() => setSuggestion(null)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'projects-exp' && (
            <div className="space-y-5 max-h-[650px] overflow-y-auto pr-1">
              <div>
                <h3 className="text-xs font-semibold text-slate-800 mb-2">
                  Projects &amp; Case Study Images ({draft.profileData.projects.length})
                </h3>
                <div className="space-y-3">
                  {draft.profileData.projects.map((proj, idx) => (
                    <div
                      key={proj.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                    >
                      <input
                        type="text"
                        value={proj.name}
                        onChange={(e) =>
                          applyDraftChange((prev) => ({
                            ...prev,
                            profileData: {
                              ...prev.profileData,
                              projects: prev.profileData.projects.map((p, i) =>
                                i === idx ? { ...p, name: e.target.value } : p
                              ),
                            },
                          }))
                        }
                        placeholder="Project Name"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                      />
                      <textarea
                        rows={2}
                        value={
                          draft.content.projectHighlights?.[proj.id] ??
                          proj.description
                        }
                        onChange={(e) =>
                          applyDraftChange((prev) => ({
                            ...prev,
                            content: {
                              ...prev.content,
                              projectHighlights: {
                                ...prev.content.projectHighlights,
                                [proj.id]: e.target.value,
                              },
                            },
                          }))
                        }
                        placeholder="Project highlight description"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50">
                          {uploadingImageFor === proj.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <ImagePlus className="h-3 w-3 text-indigo-700" />
                          )}
                          {proj.imageUrl ? 'Replace Image' : 'Upload Project Image'}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleProjectImageFile(proj.id, e)}
                            className="hidden"
                          />
                        </label>
                        {proj.imageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              applyDraftChange((prev) => ({
                                ...prev,
                                profileData: {
                                  ...prev.profileData,
                                  projects: prev.profileData.projects.map((p, i) =>
                                    i === idx ? { ...p, imageUrl: '' } : p
                                  ),
                                },
                              }))
                            }
                            className="text-[11px] text-rose-600 hover:underline"
                          >
                            Remove Image
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold text-slate-800 mb-2">
                  Experience Bullets ({draft.profileData.workExperience.length})
                </h3>
                <div className="space-y-3">
                  {draft.profileData.workExperience.map((exp) => {
                    const bullets =
                      draft.content.experienceHighlights?.[exp.id] ||
                      exp.description;
                    return (
                      <div
                        key={exp.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                      >
                        <p className="text-xs font-semibold text-slate-900">
                          {exp.position} · {exp.company}
                        </p>
                        <textarea
                          rows={3}
                          value={bullets.join('\n')}
                          onChange={(e) =>
                            applyDraftChange((prev) => ({
                              ...prev,
                              content: {
                                ...prev.content,
                                experienceHighlights: {
                                  ...prev.content.experienceHighlights,
                                  [exp.id]: e.target.value.split('\n'),
                                },
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Social & Portfolio Links */}
              <div className="border-t border-slate-100 pt-4 space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-800">
                  Social &amp; Repository Links
                </h3>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    type="url"
                    placeholder="GitHub URL"
                    value={draft.profileData.socialLinks.github}
                    onChange={(e) =>
                      applyDraftChange((prev) => ({
                        ...prev,
                        profileData: {
                          ...prev.profileData,
                          socialLinks: {
                            ...prev.profileData.socialLinks,
                            github: e.target.value,
                          },
                        },
                      }))
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="url"
                    placeholder="LinkedIn URL"
                    value={draft.profileData.socialLinks.linkedin}
                    onChange={(e) =>
                      applyDraftChange((prev) => ({
                        ...prev,
                        profileData: {
                          ...prev.profileData,
                          socialLinks: {
                            ...prev.profileData.socialLinks,
                            linkedin: e.target.value,
                          },
                        },
                      }))
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="url"
                    placeholder="Website URL"
                    value={draft.profileData.socialLinks.portfolio}
                    onChange={(e) =>
                      applyDraftChange((prev) => ({
                        ...prev,
                        profileData: {
                          ...prev.profileData,
                          socialLinks: {
                            ...prev.profileData.socialLinks,
                            portfolio: e.target.value,
                          },
                        },
                      }))
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              {/* Custom Sections Builder */}
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-800">
                    Custom Sections ({(draft.content.customSections || []).length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const nextSec: PortfolioCustomSection = {
                        id: `csec-${Date.now()}`,
                        title: 'Publications & Speaking',
                        subtitle: '',
                        content: '',
                        items: [],
                        visible: true,
                      };
                      applyDraftChange((prev) => ({
                        ...prev,
                        content: {
                          ...prev.content,
                          customSections: [
                            ...(prev.content.customSections || []),
                            nextSec,
                          ],
                        },
                      }));
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Custom Section
                  </button>
                </div>

                {(draft.content.customSections || []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Add optional custom sections (e.g., Publications, Open Source,
                    Awards, Volunteer Leadership).
                  </p>
                ) : (
                  <div className="space-y-3">
                    {(draft.content.customSections || []).map((csec, cidx) => (
                      <div
                        key={csec.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                            <input
                              type="checkbox"
                              checked={csec.visible !== false}
                              onChange={(e) =>
                                applyDraftChange((prev) => ({
                                  ...prev,
                                  content: {
                                    ...prev.content,
                                    customSections: (
                                      prev.content.customSections || []
                                    ).map((s, i) =>
                                      i === cidx
                                        ? { ...s, visible: e.target.checked }
                                        : s
                                    ),
                                  },
                                }))
                              }
                            />
                            Visible
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              applyDraftChange((prev) => ({
                                ...prev,
                                content: {
                                  ...prev.content,
                                  customSections: (
                                    prev.content.customSections || []
                                  ).filter((_, i) => i !== cidx),
                                },
                              }))
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:underline"
                          >
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        </div>
                        <input
                          type="text"
                          value={csec.title}
                          placeholder="Section Title"
                          onChange={(e) =>
                            applyDraftChange((prev) => ({
                              ...prev,
                              content: {
                                ...prev.content,
                                customSections: (
                                  prev.content.customSections || []
                                ).map((s, i) =>
                                  i === cidx ? { ...s, title: e.target.value } : s
                                ),
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                        />
                        <input
                          type="text"
                          value={csec.subtitle || ''}
                          placeholder="Optional Subtitle"
                          onChange={(e) =>
                            applyDraftChange((prev) => ({
                              ...prev,
                              content: {
                                ...prev.content,
                                customSections: (
                                  prev.content.customSections || []
                                ).map((s, i) =>
                                  i === cidx
                                    ? { ...s, subtitle: e.target.value }
                                    : s
                                ),
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <textarea
                          rows={2}
                          value={csec.content}
                          placeholder="Narrative summary..."
                          onChange={(e) =>
                            applyDraftChange((prev) => ({
                              ...prev,
                              content: {
                                ...prev.content,
                                customSections: (
                                  prev.content.customSections || []
                                ).map((s, i) =>
                                  i === cidx
                                    ? { ...s, content: e.target.value }
                                    : s
                                ),
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <textarea
                          rows={2}
                          value={(csec.items || []).join('\n')}
                          placeholder="Optional bullet items (one per line)"
                          onChange={(e) =>
                            applyDraftChange((prev) => ({
                              ...prev,
                              content: {
                                ...prev.content,
                                customSections: (
                                  prev.content.customSections || []
                                ).map((s, i) =>
                                  i === cidx
                                    ? {
                                        ...s,
                                        items: e.target.value
                                          .split('\n')
                                          .map((l) => l.trimEnd())
                                          .filter(Boolean),
                                      }
                                    : s
                                ),
                              },
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'publish' && (
            <div className="space-y-4">
              {/* Clear Publication Status Card */}
              {draft.publicationStatus === 'published' ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                      <span className="h-2 w-2 rounded-full bg-emerald-600" />
                      Live Public Portfolio
                    </span>
                    <Link
                      to={`/p/${draft.slug}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline"
                    >
                      Open Live <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                  <p className="font-code truncate text-[11px] text-emerald-900 bg-white/80 rounded-lg border border-emerald-200 px-2.5 py-1.5">
                    {publicUrl}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(publicUrl);
                        setCopiedMode('public');
                        notify('Public portfolio link copied', 'success', publicUrl);
                        setTimeout(() => setCopiedMode(null), 2000);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        copiedMode === 'public'
                          ? 'border-emerald-400 bg-emerald-100 text-emerald-900'
                          : 'border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-100/60'
                      }`}
                    >
                      {copiedMode === 'public' ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedMode === 'public' ? 'Copied Public Link!' : 'Copy Public Link'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const recruiterUrl = `${publicUrl}?mode=recruiter`;
                        navigator.clipboard?.writeText(recruiterUrl);
                        setCopiedMode('recruiter');
                        notify(
                          'Recruiter brief link copied',
                          'success',
                          recruiterUrl
                        );
                        setTimeout(() => setCopiedMode(null), 2000);
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        copiedMode === 'recruiter'
                          ? 'border-indigo-300 bg-indigo-100 text-indigo-900'
                          : 'border-emerald-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {copiedMode === 'recruiter' ? (
                        <Check className="h-3.5 w-3.5 text-indigo-700" />
                      ) : (
                        <Briefcase className="h-3.5 w-3.5 text-indigo-700" />
                      )}
                      {copiedMode === 'recruiter'
                        ? 'Copied Recruiter Link!'
                        : 'Copy Recruiter Mode Link'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900">
                      <Lock className="h-3.5 w-3.5" />
                      Unpublished / Private Draft
                    </span>
                    <button
                      type="button"
                      onClick={handleTogglePublish}
                      disabled={saving}
                      className="rounded-lg bg-indigo-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-800 disabled:opacity-50"
                    >
                      Publish Live
                    </button>
                  </div>
                  <p className="text-[11px] leading-relaxed text-amber-900">
                    This portfolio is currently private. Visitors opening{' '}
                    <span className="font-code font-semibold">/p/{draft.slug}</span>{' '}
                    see an Unpublished / Unavailable notice until you publish it.
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Public URL Slug
                </label>
                <div className="mt-1 flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <span className="text-slate-500">/p/</span>
                  <input
                    type="text"
                    value={draft.slug}
                    onChange={(e) =>
                      applyDraftChange((prev) => ({
                        ...prev,
                        slug: e.target.value,
                      }))
                    }
                    className="ml-1 flex-1 bg-transparent font-code text-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              {/* Custom Domain DNS Configuration */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <Globe className="h-3.5 w-3.5 text-indigo-700" />
                  Custom Domain (DNS Configuration)
                </label>
                <input
                  type="text"
                  value={draft.customDomain || ''}
                  onChange={(e) =>
                    applyDraftChange((prev) => ({
                      ...prev,
                      customDomain: e.target.value,
                      customDomainConfigured: Boolean(e.target.value.trim()),
                    }))
                  }
                  placeholder="portfolio.yourdomain.com"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-code text-xs"
                />
                <p className="text-[11px] leading-relaxed text-slate-500">
                  Point a <span className="font-code font-semibold">CNAME</span>{' '}
                  record from your subdomain to your Firebase Hosting / Cloud Run
                  service host, then add the custom domain inside Firebase Console
                  → Hosting.
                </p>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold text-slate-700">
                  Public Visibility Controls
                </p>
                {(
                  [
                    ['showEmail', 'Show contact email address publicly'],
                    ['showPhone', 'Show phone number publicly'],
                    ['allowResumeDownload', 'Allow visitors to download resume'],
                    ['showAvatarPresenter', 'Show AI Avatar Presenter'],
                    [
                      'allowRecruiterAssistant',
                      'Allow Recruiter Q&A on public portfolio',
                    ],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
                  >
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={draft.visibility[key]}
                      onChange={(e) =>
                        applyDraftChange((prev) => ({
                          ...prev,
                          visibility: {
                            ...prev.visibility,
                            [key]: e.target.checked,
                          },
                        }))
                      }
                    />
                  </label>
                ))}
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <label className="block text-xs font-semibold text-slate-700">
                  SEO Page Title
                </label>
                <input
                  type="text"
                  value={draft.seo.title}
                  onChange={(e) =>
                    applyDraftChange((prev) => ({
                      ...prev,
                      seo: { ...prev.seo, title: e.target.value },
                    }))
                  }
                  placeholder={`${draft.profileData.fullName} — ${draft.targetRole}`}
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
                <label className="block text-xs font-semibold text-slate-700">
                  SEO Description
                </label>
                <textarea
                  rows={2}
                  value={draft.seo.description}
                  onChange={(e) =>
                    applyDraftChange((prev) => ({
                      ...prev,
                      seo: { ...prev.seo, description: e.target.value },
                    }))
                  }
                  placeholder={
                    draft.content.recruiterSummary ||
                    'Concise summary shown in browser tabs and shared social cards.'
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Share &amp; Browser Tab Preview
                  </p>
                  <p className="text-xs font-semibold text-indigo-700 truncate">
                    {(() => {
                      const t = draft.seo.title?.trim();
                      if (!t) {
                        return `${draft.profileData.fullName} — ${draft.targetRole} | PortfolioAI`;
                      }
                      return t.includes('PortfolioAI')
                        ? t
                        : `${t} | PortfolioAI`;
                    })()}
                  </p>
                  <p className="font-code text-[11px] text-emerald-700 truncate">
                    {publicUrl}
                  </p>
                  <p className="text-[11px] text-slate-600 line-clamp-2">
                    {draft.seo.description?.trim() ||
                      draft.content.recruiterSummary ||
                      'Professional portfolio built with PortfolioAI.'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Live Preview */}
        <div className="lg:col-span-7 flex justify-center">
          <div
            className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all ${previewWidthClass}`}
          >
            <div className="border-b border-slate-200 bg-slate-100 px-4 py-2 text-xs text-slate-500 flex items-center justify-between">
              <span>
                Live Preview (
                {previewDevice === 'mobile'
                  ? '390px Mobile'
                  : previewDevice === 'tablet'
                  ? '768px Tablet'
                  : 'Desktop'}
                )
              </span>
              <span className="font-code">/p/{draft.slug}</span>
            </div>
            <div className="max-h-[760px] overflow-y-auto">
              <PortfolioRenderer
                portfolio={draft}
                recruiterMode={recruiterPreview}
                isPublicLive={false}
              />
            </div>
          </div>
        </div>
      </div>

      <TemplatePreviewModal
        key={draft.templateId}
        isOpen={templateModalOpen}
        initialTemplateId={draft.templateId}
        portfolioOverride={draft}
        onClose={() => setTemplateModalOpen(false)}
        onSelectTemplate={(id) => handleSwitchTemplate(id)}
      />
    </div>
  );
}
