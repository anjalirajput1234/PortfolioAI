import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  FileUp,
  Loader2,
  Plus,
  Target,
  X,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import {
  createJobMatchRecord,
  createPortfolioRecord,
  DEFAULT_SECTION_ORDER,
  generateUniquePortfolioSlug,
  listJobMatches,
  randomId,
} from '../../services/firestoreRepository';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  JobMatchAnalysis,
  PortfolioContent,
  PortfolioRecord,
  PortfolioSEO,
} from '../../types';

interface JobMatchingViewProps {
  portfolios: PortfolioRecord[];
  onDraftCreated: (portfolio: PortfolioRecord) => void;
  onGoToCreate: () => void;
}

export function JobMatchingView({
  portfolios,
  onDraftCreated,
  onGoToCreate,
}: JobMatchingViewProps) {
  const { user } = useAuth();
  const { notify } = useToast();
  const jdFileInputRef = useRef<HTMLInputElement | null>(null);

  const [portfolioId, setPortfolioId] = useState(
    portfolios[0]?.portfolioId || ''
  );
  const [jobDescription, setJobDescription] = useState('');
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [matches, setMatches] = useState<JobMatchAnalysis[]>([]);
  const [activeMatch, setActiveMatch] = useState<JobMatchAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [creatingDraft, setCreatingDraft] = useState(false);
  const [copiedBulletIdx, setCopiedBulletIdx] = useState<number | null>(null);

  const [compareMode, setCompareMode] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  useEffect(() => {
    if (!portfolioId && portfolios[0]?.portfolioId) {
      setPortfolioId(portfolios[0].portfolioId);
    }
  }, [portfolios, portfolioId]);

  useEffect(() => {
    if (!user) return;
    listJobMatches(user.uid)
      .then((list) => {
        setMatches(list);
        if (list[0]) setActiveMatch(list[0]);
      })
      .catch(() => {});
  }, [user]);

  if (portfolios.length === 0) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <Target className="mx-auto h-8 w-8 text-indigo-700" />
        <h1 className="mt-3 font-display text-xl font-bold text-slate-950">
          Create a portfolio first
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Job description matching compares a job posting against one of your
          existing portfolios.
        </p>
        <button
          type="button"
          onClick={onGoToCreate}
          className="mt-5 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-800"
        >
          Create Portfolio
        </button>
      </div>
    );
  }

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!jdFile && jobDescription.trim().length < 40) {
      notify(
        'Paste at least 40 characters or upload a .txt, .pdf, or .docx job description.',
        'error'
      );
      return;
    }

    const selected =
      portfolios.find((p) => p.portfolioId === portfolioId) || portfolios[0];
    if (!selected) return;

    setAnalyzing(true);
    try {
      let res: {
        jobTitle: string;
        analysis: JobMatchAnalysis['analysis'];
        extractedJobDescription?: string;
      };

      const portfolioSummaryPayload = {
        title: selected.title,
        profileData: selected.profileData,
      };

      if (jdFile) {
        const fd = new FormData();
        fd.append('jdFile', jdFile);
        if (jobDescription.trim()) {
          fd.append('jobDescription', jobDescription.trim());
        }
        fd.append('portfolio', JSON.stringify(portfolioSummaryPayload));
        res = await apiRequest('/api/ai/job-match', {
          method: 'POST',
          body: fd,
        });
        if (res.extractedJobDescription) {
          setJobDescription(res.extractedJobDescription);
        }
      } else {
        res = await apiRequest('/api/ai/job-match', {
          method: 'POST',
          body: JSON.stringify({
            jobDescription: jobDescription.trim(),
            portfolio: portfolioSummaryPayload,
          }),
        });
      }

      const persistedJd = (
        res.extractedJobDescription ||
        jobDescription ||
        jdFile?.name ||
        'Uploaded Job Description'
      ).slice(0, 15000);

      const savedMatch = await createJobMatchRecord({
        matchId: randomId('match'),
        userId: user.uid,
        portfolioId: selected.portfolioId,
        jobTitle: res.jobTitle,
        jobDescription: persistedJd,
        analysis: res.analysis,
      });

      setMatches((prev) => [savedMatch, ...prev]);
      setActiveMatch(savedMatch);
      setCompareMode(false);
      setJdFile(null);
      notify('Job match analysis saved to Firestore', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Analysis failed.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCreateDraft = async (match: JobMatchAnalysis) => {
    if (!user) return;
    const basePortfolio =
      portfolios.find((p) => p.portfolioId === match.portfolioId) ||
      portfolios[0];
    if (!basePortfolio) return;

    setCreatingDraft(true);
    try {
      const generated = await apiRequest<{
        content: PortfolioContent;
        seo: PortfolioSEO;
      }>('/api/ai/generate-portfolio', {
        method: 'POST',
        body: JSON.stringify({
          approvedProfile: basePortfolio.profileData,
          targetRole: match.jobTitle,
          tone: basePortfolio.tone,
        }),
      });

      const slug = await generateUniquePortfolioSlug(
        `${basePortfolio.profileData.fullName}-${match.jobTitle}`
      );
      const draft = await createPortfolioRecord({
        portfolioId: randomId('port'),
        userId: user.uid,
        resumeId: basePortfolio.resumeId,
        title: `${basePortfolio.profileData.fullName} — ${match.jobTitle}`,
        targetRole: match.jobTitle,
        slug,
        templateId: basePortfolio.templateId,
        tone: basePortfolio.tone,
        profileData: basePortfolio.profileData,
        content: generated.content,
        theme: {
          ...basePortfolio.theme,
          sectionOrder:
            basePortfolio.theme.sectionOrder?.length > 0
              ? basePortfolio.theme.sectionOrder
              : DEFAULT_SECTION_ORDER,
        },
        visibility: basePortfolio.visibility,
        seo: generated.seo,
        publicationStatus: 'draft',
        customDomainConfigured: false,
      });

      notify('Tailored draft created from verified profile facts', 'success');
      onDraftCreated(draft);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Unable to create draft.',
        'error'
      );
    } finally {
      setCreatingDraft(false);
    }
  };

  const toggleCompareSelection = (matchId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(matchId)) {
        return prev.filter((id) => id !== matchId);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), matchId];
      }
      return [...prev, matchId];
    });
  };

  const comparedMatches = matches.filter((m) => compareIds.includes(m.matchId));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            Job Description Matching
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Paste or upload any job description (.txt, .pdf, .docx) to inspect
            match score, technical &amp; soft skill gaps, tailored bullets, and
            multi-job comparisons.
          </p>
        </div>

        {matches.length >= 2 && (
          <button
            type="button"
            onClick={() => {
              setCompareMode((v) => {
                const next = !v;
                if (next && compareIds.length === 0) {
                  setCompareIds(matches.slice(0, 2).map((m) => m.matchId));
                }
                return next;
              });
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
              compareMode
                ? 'border-indigo-700 bg-indigo-700 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            {compareMode ? 'Exit Comparison' : 'Compare Saved Jobs'}
          </button>
        )}
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleAnalyze}
          className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 space-y-4 h-fit"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Select Portfolio to Compare
            </label>
            <select
              value={portfolioId || portfolios[0].portfolioId}
              onChange={(e) => setPortfolioId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              {portfolios.map((p) => (
                <option key={p.portfolioId} value={p.portfolioId}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-700">
                Paste or Upload Job Description
              </label>
              <button
                type="button"
                onClick={() => jdFileInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:underline"
              >
                <FileUp className="h-3.5 w-3.5" /> Upload .txt / .pdf / .docx
              </button>
              <input
                ref={jdFileInputRef}
                type="file"
                accept=".txt,.md,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  setJdFile(f);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </div>

            {jdFile && (
              <div className="mt-2 flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs text-indigo-900">
                <span className="truncate font-medium">
                  Attached: {jdFile.name}
                </span>
                <button
                  type="button"
                  onClick={() => setJdFile(null)}
                  className="text-indigo-700 hover:text-indigo-950 ml-2"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <textarea
              rows={8}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder={
                jdFile
                  ? 'Optional extra notes or role context (uploaded file text will be extracted automatically)...'
                  : 'Paste the role responsibilities, required skills, and qualifications...'
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 p-3 text-xs leading-relaxed"
            />
          </div>

          <button
            type="submit"
            disabled={analyzing}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing Alignment with Gemini...
              </>
            ) : (
              <>
                <Target className="h-4 w-4" />
                Analyze Match
              </>
            )}
          </button>

          {matches.length > 0 && (
            <div className="border-t border-slate-100 pt-4 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-600">
                  Saved Job Analyses ({matches.length})
                </p>
                {compareMode && (
                  <span className="text-[11px] text-indigo-700 font-medium">
                    Select 2–3 to compare
                  </span>
                )}
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {matches.map((m) => {
                  const checked = compareIds.includes(m.matchId);
                  const scoreVal =
                    m.analysis.matchScore ?? m.analysis.estimatedSkillOverlap;
                  return (
                    <div
                      key={m.matchId}
                      onClick={() =>
                        compareMode
                          ? toggleCompareSelection(m.matchId)
                          : setActiveMatch(m)
                      }
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (compareMode) toggleCompareSelection(m.matchId);
                          else setActiveMatch(m);
                        }
                      }}
                      className={`cursor-pointer w-full rounded-lg border px-3 py-2 text-left text-xs flex items-center justify-between gap-2 ${
                        compareMode
                          ? checked
                            ? 'border-indigo-700 bg-indigo-50 text-indigo-950 font-semibold'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                          : activeMatch?.matchId === m.matchId
                          ? 'border-indigo-700 bg-indigo-50 text-indigo-950 font-semibold'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {compareMode && (
                          <input
                            type="checkbox"
                            readOnly
                            checked={checked}
                            className="shrink-0"
                          />
                        )}
                        <span className="truncate">{m.jobTitle}</span>
                      </span>
                      <span className="font-code shrink-0 text-[11px]">
                        {scoreVal !== undefined
                          ? `${scoreVal}%`
                          : `${m.analysis.matchedSkills.length} matched`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </form>

        <div className="lg:col-span-7">
          {compareMode ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-950">
                  Side-by-Side Job Match Comparison ({comparedMatches.length})
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Compare fit score, verified skill overlap, technical/soft gaps,
                  and recommended learning priorities across saved job analyses.
                </p>
              </div>
              {comparedMatches.length < 2 ? (
                <p className="text-xs text-slate-500">
                  Select at least 2 saved job analyses on the left to compare side
                  by side.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200">
                        <th className="py-2 pr-3 font-semibold text-slate-500 w-36">
                          Dimension
                        </th>
                        {comparedMatches.map((cm) => (
                          <th
                            key={cm.matchId}
                            className="py-2 px-3 font-semibold text-slate-950 min-w-[170px]"
                          >
                            {cm.jobTitle}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2.5 pr-3 font-medium text-slate-600">
                          Match / Overlap
                        </td>
                        {comparedMatches.map((cm) => (
                          <td
                            key={cm.matchId}
                            className="py-2.5 px-3 font-code font-semibold text-indigo-700"
                          >
                            {cm.analysis.matchScore ??
                              cm.analysis.estimatedSkillOverlap ??
                              '—'}
                            % match
                            {cm.analysis.estimatedSkillOverlap !== undefined &&
                              ` (${cm.analysis.estimatedSkillOverlap}% overlap)`}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-3 font-medium text-slate-600">
                          Matched Skills
                        </td>
                        {comparedMatches.map((cm) => (
                          <td key={cm.matchId} className="py-2.5 px-3 text-slate-700">
                            {cm.analysis.matchedSkills.slice(0, 6).join(', ') ||
                              'None'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-3 font-medium text-slate-600">
                          Missing Technical
                        </td>
                        {comparedMatches.map((cm) => (
                          <td key={cm.matchId} className="py-2.5 px-3 text-amber-800">
                            {(
                              cm.analysis.missingTechnicalSkills ||
                              cm.analysis.missingSkills
                            )
                              .slice(0, 6)
                              .join(', ') || 'None'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-3 font-medium text-slate-600">
                          Missing Soft Skills
                        </td>
                        {comparedMatches.map((cm) => (
                          <td key={cm.matchId} className="py-2.5 px-3 text-slate-600">
                            {(cm.analysis.missingSoftSkills || [])
                              .slice(0, 5)
                              .join(', ') || 'None'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-3 font-medium text-slate-600">
                          Experience Gaps
                        </td>
                        {comparedMatches.map((cm) => (
                          <td key={cm.matchId} className="py-2.5 px-3 text-slate-600">
                            {(cm.analysis.experienceGaps || [])[0] ||
                              'No major experience gaps flagged'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2.5 pr-3 font-medium text-slate-600">
                          Action
                        </td>
                        {comparedMatches.map((cm) => (
                          <td key={cm.matchId} className="py-2.5 px-3">
                            <button
                              type="button"
                              onClick={() => handleCreateDraft(cm)}
                              disabled={creatingDraft}
                              className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                            >
                              Create Tailored Draft
                            </button>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : !activeMatch ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
              Paste or upload a job description on the left to inspect transparent
              skill alignment, gap analysis, tailored bullets, and draft
              suggestions.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-medium text-indigo-700">
                      Transparent Match Analysis
                    </p>
                    {activeMatch.analysis.matchScore !== undefined && (
                      <span className="rounded-md bg-indigo-700 px-2 py-0.5 font-code text-xs font-semibold text-white">
                        {activeMatch.analysis.matchScore}% Match Score (Est.)
                      </span>
                    )}
                    {activeMatch.analysis.estimatedSkillOverlap !== undefined && (
                      <span className="rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 font-code text-xs font-semibold text-indigo-800">
                        {activeMatch.analysis.estimatedSkillOverlap}% Skill Overlap
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 text-lg font-bold text-slate-950">
                    {activeMatch.jobTitle}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => handleCreateDraft(activeMatch)}
                  disabled={creatingDraft}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {creatingDraft ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Create Tailored Draft
                </button>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-slate-600">
                Scores reflect verified profile evidence compared against job
                requirements — they are analytical estimates, not a hiring
                guarantee.
              </div>

              <p className="text-sm leading-relaxed text-slate-700">
                {activeMatch.analysis.overallSummary}
              </p>

              {/* Verified vs Missing Skills */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    Verified Skills Found ({activeMatch.analysis.matchedSkills.length})
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {activeMatch.analysis.matchedSkills.map((s) => (
                      <span
                        key={s}
                        className="rounded border border-emerald-200 bg-white px-2 py-0.5 text-xs text-emerald-900"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-2.5">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                    Missing Technical Skills (
                    {(
                      activeMatch.analysis.missingTechnicalSkills ||
                      activeMatch.analysis.missingSkills
                    ).length}
                    )
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      activeMatch.analysis.missingTechnicalSkills ||
                      activeMatch.analysis.missingSkills
                    ).length === 0 ? (
                      <span className="text-xs text-amber-800">
                        No missing technical skills detected.
                      </span>
                    ) : (
                      (
                        activeMatch.analysis.missingTechnicalSkills ||
                        activeMatch.analysis.missingSkills
                      ).map((s) => (
                        <span
                          key={s}
                          className="rounded border border-amber-200 bg-white px-2 py-0.5 text-xs text-amber-900"
                        >
                          {s}
                        </span>
                      ))
                    )}
                  </div>
                  {(activeMatch.analysis.missingSoftSkills || []).length > 0 && (
                    <div className="pt-1 border-t border-amber-200/70">
                      <p className="text-[11px] font-semibold text-amber-900 mb-1">
                        Missing Soft / Leadership Signals
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {activeMatch.analysis.missingSoftSkills!.map((s) => (
                          <span
                            key={s}
                            className="rounded border border-amber-200 bg-white px-2 py-0.5 text-[11px] text-amber-900"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Experience & Qualification Gaps + Missing Keywords */}
              {((activeMatch.analysis.experienceGaps?.length || 0) > 0 ||
                (activeMatch.analysis.qualificationGaps?.length || 0) > 0 ||
                (activeMatch.analysis.missingKeywords?.length || 0) > 0) && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {((activeMatch.analysis.experienceGaps?.length || 0) > 0 ||
                    (activeMatch.analysis.qualificationGaps?.length || 0) > 0) && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4 space-y-2">
                      <h3 className="text-xs font-semibold text-rose-950">
                        Experience &amp; Qualification Gaps
                      </h3>
                      <ul className="space-y-1 text-xs text-rose-900 list-disc pl-4">
                        {(activeMatch.analysis.experienceGaps || []).map((g, i) => (
                          <li key={`eg-${i}`}>{g}</li>
                        ))}
                        {(activeMatch.analysis.qualificationGaps || []).map(
                          (g, i) => (
                            <li key={`qg-${i}`}>{g}</li>
                          )
                        )}
                      </ul>
                    </div>
                  )}

                  {(activeMatch.analysis.missingKeywords?.length || 0) > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2">
                      <h3 className="text-xs font-semibold text-slate-900">
                        Missing ATS Keywords
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {activeMatch.analysis.missingKeywords!.map((kw, i) => (
                          <span
                            key={i}
                            className="rounded border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-700"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tailored Resume Bullets */}
              {(activeMatch.analysis.tailoredResumeBullets?.length || 0) > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-slate-800">
                    Tailored Resume Bullets (Strictly Factual)
                  </h3>
                  <div className="space-y-2">
                    {activeMatch.analysis.tailoredResumeBullets!.map((tb, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-3.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-indigo-900">
                            {tb.targetSection}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(tb.tailoredBullet);
                              setCopiedBulletIdx(idx);
                              setTimeout(() => setCopiedBulletIdx(null), 1500);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                          >
                            {copiedBulletIdx === idx ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" /> Copy Bullet
                              </>
                            )}
                          </button>
                        </div>
                        <p className="font-medium text-slate-900">
                          {tb.tailoredBullet}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Grounded in: {tb.groundedFactBasis}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Suggested Project Improvements & Skills to Learn */}
              {((activeMatch.analysis.suggestedProjectImprovements?.length || 0) >
                0 ||
                (activeMatch.analysis.skillsToLearn?.length || 0) > 0) && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {(activeMatch.analysis.suggestedProjectImprovements?.length ||
                    0) > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-slate-800">
                        Project Framing Improvements
                      </h3>
                      {activeMatch.analysis.suggestedProjectImprovements!.map(
                        (pi, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border border-slate-200 p-3 text-xs space-y-1"
                          >
                            <p className="font-semibold text-slate-900">
                              {pi.projectName}
                            </p>
                            <p className="text-slate-600">{pi.recommendation}</p>
                            <p className="text-[11px] text-slate-400">
                              Grounded in: {pi.groundedFactBasis}
                            </p>
                          </div>
                        )
                      )}
                    </div>
                  )}

                  {(activeMatch.analysis.skillsToLearn?.length || 0) > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5 text-indigo-700" />
                        Recommended Skills to Learn
                      </h3>
                      <div className="rounded-lg border border-slate-200 p-3 space-y-1.5">
                        {activeMatch.analysis.skillsToLearn!.map((sk, idx) => (
                          <p key={idx} className="text-xs text-slate-700">
                            • {sk}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeMatch.analysis.relevantProjects.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-800 mb-2">
                    Most Relevant Projects
                  </h3>
                  <div className="space-y-2">
                    {activeMatch.analysis.relevantProjects.map((rp) => (
                      <div
                        key={rp.name}
                        className="rounded-lg border border-slate-200 p-3 text-xs"
                      >
                        <p className="font-semibold text-slate-900">{rp.name}</p>
                        <p className="mt-0.5 text-slate-600">{rp.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeMatch.analysis.relevantExperience?.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-800 mb-2">
                    Most Relevant Experience
                  </h3>
                  <div className="space-y-2">
                    {activeMatch.analysis.relevantExperience.map((re, idx) => (
                      <div
                        key={`${re.company}-${idx}`}
                        className="rounded-lg border border-slate-200 p-3 text-xs"
                      >
                        <p className="font-semibold text-slate-900">
                          {re.role} · {re.company}
                        </p>
                        <p className="mt-0.5 text-slate-600">{re.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeMatch.analysis.keywordAlignment?.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-800 mb-2">
                    Keyword Alignment Notes
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {activeMatch.analysis.keywordAlignment.map((kw, i) => (
                      <span
                        key={i}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {activeMatch.analysis.suggestedImprovements.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-slate-800 mb-2">
                    Grounded Portfolio Improvements
                  </h3>
                  <div className="space-y-2">
                    {activeMatch.analysis.suggestedImprovements.map((imp, i) => (
                      <div
                        key={i}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                      >
                        <p className="font-semibold text-slate-900">
                          {imp.section}: {imp.suggestion}
                        </p>
                        <p className="text-slate-500">
                          Grounded in: {imp.groundedFactBasis}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
