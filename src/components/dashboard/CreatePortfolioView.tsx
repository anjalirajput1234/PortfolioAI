import React, { useState } from 'react';
import { Eye, Loader2, Sparkles } from 'lucide-react';
import { apiRequest } from '../../services/api';
import {
  createPortfolioRecord,
  DEFAULT_SECTION_ORDER,
  generateUniquePortfolioSlug,
  getSubscription,
  listPortfolios,
  randomId,
} from '../../services/firestoreRepository';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatFriendlyFirestoreError } from '../../lib/firebase';
import type {
  PortfolioContent,
  PortfolioRecord,
  ResumeRecord,
  TemplateId,
  WritingTone,
} from '../../types';
import {
  getTemplateMeta,
  TEMPLATE_CATALOG,
} from '../portfolio-templates/templateCatalog';
import { TemplatePreviewModal } from '../portfolio-templates/TemplatePreviewModal';

interface CreatePortfolioViewProps {
  resumes: ResumeRecord[];
  initialResumeId?: string | null;
  onGoToResumes: () => void;
  onCreated: (portfolio: PortfolioRecord) => void;
}

const TONES: WritingTone[] = [
  'professional',
  'confident',
  'friendly',
  'concise',
  'creative',
];

export function CreatePortfolioView({
  resumes,
  initialResumeId,
  onGoToResumes,
  onCreated,
}: CreatePortfolioViewProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const approvedResumes = resumes.filter((r) => r.approved && r.approvedProfile);
  const [resumeId, setResumeId] = useState<string>(
    initialResumeId || approvedResumes[0]?.resumeId || ''
  );
  const [targetRole, setTargetRole] = useState(
    approvedResumes[0]?.approvedProfile?.professionalTitle ||
      'Full Stack Developer'
  );
  const [title, setTitle] = useState('');
  const [templateId, setTemplateId] = useState<TemplateId>('developer-portfolio');
  const [tone, setTone] = useState<WritingTone>('professional');
  const [generating, setGenerating] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewInitialId, setPreviewInitialId] = useState<TemplateId>(
    'developer-portfolio'
  );

  if (approvedResumes.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center max-w-xl mx-auto">
        <h1 className="font-display text-xl font-bold text-slate-950">
          Approve a resume profile first
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          To preserve factual accuracy, PortfolioAI generates portfolios only
          after you review and approve an extracted resume profile.
        </p>
        <button
          type="button"
          onClick={onGoToResumes}
          className="mt-6 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-800"
        >
          Go to Resume Library
        </button>
      </div>
    );
  }

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const chosenResume =
      approvedResumes.find((r) => r.resumeId === resumeId) || approvedResumes[0];
    if (!chosenResume?.approvedProfile) {
      notify('Please approve a resume profile first.', 'error');
      return;
    }

    setGenerating(true);
    try {
      const [sub, existingPorts] = await Promise.all([
        getSubscription(user.uid).catch(() => null),
        listPortfolios(user.uid),
      ]);
      if (sub && existingPorts.length >= sub.usageLimits.maxPortfolios) {
        notify(
          `Portfolio limit (${sub.usageLimits.maxPortfolios}) reached on your current plan. Delete an existing draft or upgrade.`,
          'error'
        );
        return;
      }

      const aiRes = await apiRequest<{
        content: PortfolioContent;
        seo: { title: string; description: string };
      }>('/api/ai/generate-portfolio', {
        method: 'POST',
        body: JSON.stringify({
          approvedProfile: chosenResume.approvedProfile,
          targetRole: targetRole.trim(),
          tone,
        }),
      });

      const slug = await generateUniquePortfolioSlug(
        `${chosenResume.approvedProfile.fullName}-${targetRole}`
      );

      const tplMeta = getTemplateMeta(templateId);

      const created = await createPortfolioRecord({
        portfolioId: randomId('port'),
        userId: user.uid,
        resumeId: chosenResume.resumeId,
        title: title.trim() || `${targetRole.trim()} Portfolio`,
        targetRole: targetRole.trim(),
        slug,
        templateId,
        tone,
        profileData: structuredClone(chosenResume.approvedProfile),
        content: aiRes.content,
        theme: {
          primaryColor: tplMeta.defaultAccent,
          fontPairing: tplMeta.defaultFontPairing,
          darkMode: tplMeta.defaultDarkMode,
          backgroundStyle: 'clean',
          profileImageUrl: user.photoURL || '',
          visibleSections: [...DEFAULT_SECTION_ORDER],
          sectionOrder: [...DEFAULT_SECTION_ORDER],
        },
        visibility: {
          showEmail: user.privacyDefaults.showEmailByDefault,
          showPhone: user.privacyDefaults.showPhoneByDefault,
          allowResumeDownload: user.privacyDefaults.allowResumeDownloadByDefault,
          showAvatarPresenter: true,
          allowRecruiterAssistant: true,
        },
        seo: aiRes.seo,
        publicationStatus: 'draft',
        customDomainConfigured: false,
      });

      notify('Portfolio generated with Gemini AI', 'success');
      onCreated(created);
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
          Create New Role-Based Portfolio
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Generate a dedicated portfolio tailored to a target role using your
          approved resume facts.
        </p>
      </div>

      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Approved Resume Source
            </label>
            <select
              value={resumeId || approvedResumes[0].resumeId}
              onChange={(e) => setResumeId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {approvedResumes.map((r) => (
                <option key={r.resumeId} value={r.resumeId}>
                  {r.fileName} ({r.approvedProfile?.fullName})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Target Career Role
            </label>
            <input
              type="text"
              required
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g., AI Systems Engineer, Product Manager"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Portfolio Name (internal label)
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={`${targetRole} Portfolio`}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-2">
            Writing Tone
          </label>
          <div className="flex flex-wrap gap-2">
            {TONES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTone(t)}
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                  tone === t
                    ? 'border-indigo-700 bg-indigo-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <label className="block text-xs font-medium text-slate-700">
              Select Template ({TEMPLATE_CATALOG.length} Responsive Designs)
            </label>
            <button
              type="button"
              onClick={() => {
                setPreviewInitialId(templateId);
                setPreviewOpen(true);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:underline"
            >
              <Eye className="h-3.5 w-3.5" /> Interactive Live Preview
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {TEMPLATE_CATALOG.map((tpl) => (
              <div
                key={tpl.id}
                role="button"
                tabIndex={0}
                onClick={() => setTemplateId(tpl.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setTemplateId(tpl.id);
                  }
                }}
                className={`cursor-pointer rounded-xl border p-4 text-left transition-colors flex flex-col justify-between gap-3 ${
                  templateId === tpl.id
                    ? 'border-indigo-700 bg-indigo-50/50 ring-1 ring-indigo-700/20'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                      {tpl.category}
                    </span>
                    <span
                      className="h-3 w-6 rounded-sm border border-slate-200"
                      style={{ backgroundColor: tpl.previewBg }}
                    />
                  </div>
                  <p className="mt-2 text-sm font-semibold text-slate-950">
                    {tpl.name}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {tpl.tagline}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-500 truncate pr-2">
                    {tpl.bestFor}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPreviewInitialId(tpl.id);
                      setPreviewOpen(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50"
                  >
                    <Eye className="h-3 w-3" /> Preview
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Generating Portfolio with Gemini...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate Portfolio
              </>
            )}
          </button>
        </div>
      </form>

      <TemplatePreviewModal
        key={previewInitialId}
        isOpen={previewOpen}
        initialTemplateId={previewInitialId}
        profile={
          (
            approvedResumes.find((r) => r.resumeId === resumeId) ||
            approvedResumes[0]
          )?.approvedProfile
        }
        onClose={() => setPreviewOpen(false)}
        onSelectTemplate={(id) => setTemplateId(id)}
      />
    </div>
  );
}
