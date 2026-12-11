import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FileCheck2,
  Info,
  Loader2,
  Printer,
  RefreshCw,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import {
  createResumeImprovementReport,
  deleteResumeImprovementReport,
  listResumeImprovements,
  randomId,
  saveImprovedResumeVersion,
  updateResumeImprovementBullets,
} from '../../services/firestoreRepository';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatFriendlyFirestoreError } from '../../lib/firebase';
import type {
  ExtractedProfile,
  ResumeBulletSuggestion,
  ResumeImprovementReport,
  ResumeRecord,
} from '../../types';

interface ResumeImprovementPanelProps {
  resume: ResumeRecord;
  profile: ExtractedProfile;
  onSavedVersion: (newResume: ResumeRecord) => void;
  onOpenExport?: () => void;
  onRefresh: () => Promise<void>;
}

export function ResumeImprovementPanel({
  resume,
  profile,
  onSavedVersion,
  onOpenExport,
  onRefresh,
}: ResumeImprovementPanelProps) {
  const { user } = useAuth();
  const { notify } = useToast();

  const [targetRole, setTargetRole] = useState(
    profile.professionalTitle || ''
  );
  const [reports, setReports] = useState<ResumeImprovementReport[]>([]);
  const [activeReport, setActiveReport] =
    useState<ResumeImprovementReport | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [rewritingBulletId, setRewritingBulletId] = useState<string | null>(
    null
  );
  const [bulletInstructions, setBulletInstructions] = useState<
    Record<string, string>
  >({});
  const [applyGrammarFixes, setApplyGrammarFixes] = useState(true);
  const [versionLabel, setVersionLabel] = useState('AI Improved');
  const [savingVersion, setSavingVersion] = useState(false);

  useEffect(() => {
    setTargetRole(profile.professionalTitle || '');
  }, [resume.resumeId, profile.professionalTitle]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoadingHistory(true);
    listResumeImprovements(user.uid)
      .then((all) => {
        if (!active) return;
        const forResume = all.filter((r) => r.resumeId === resume.resumeId);
        setReports(forResume);
        setActiveReport(forResume[0] || null);
      })
      .catch(() => {
        if (active) {
          setReports([]);
          setActiveReport(null);
        }
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [user, resume.resumeId]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || analyzing) return;
    setAnalyzing(true);
    try {
      const result = await apiRequest<
        Omit<
          ResumeImprovementReport,
          'improvementId' | 'resumeId' | 'userId' | 'targetRole' | 'createdAt' | 'updatedAt'
        >
      >('/api/ai/analyze-resume', {
        method: 'POST',
        body: JSON.stringify({
          profile,
          targetRole: targetRole.trim() || profile.professionalTitle || 'General Role',
        }),
      });

      const saved = await createResumeImprovementReport({
        improvementId: randomId('imp'),
        resumeId: resume.resumeId,
        userId: user.uid,
        targetRole: targetRole.trim() || profile.professionalTitle || 'General Role',
        overallScore: result.overallScore,
        atsScore: result.atsScore,
        scoreDisclaimer: result.scoreDisclaimer,
        formattingAnalysis: result.formattingAnalysis,
        missingSections: result.missingSections,
        missingSkills: result.missingSkills,
        weakBullets: result.weakBullets,
        grammarIssues: result.grammarIssues,
        sectionFeedback: result.sectionFeedback,
        actionableRecommendations: result.actionableRecommendations,
      });

      setReports((prev) => [saved, ...prev]);
      setActiveReport(saved);
      notify('AI resume review completed and saved', 'success');
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSetBulletStatus = async (
    bulletId: string,
    status: 'accepted' | 'rejected' | 'pending'
  ) => {
    if (!activeReport) return;
    const nextBullets = activeReport.weakBullets.map((b) =>
      b.id === bulletId ? { ...b, status } : b
    );
    const updatedReport = { ...activeReport, weakBullets: nextBullets };
    setActiveReport(updatedReport);
    setReports((prev) =>
      prev.map((r) =>
        r.improvementId === activeReport.improvementId ? updatedReport : r
      )
    );
    try {
      await updateResumeImprovementBullets(activeReport.improvementId, nextBullets);
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    }
  };

  const handleCustomRewriteBullet = async (bullet: ResumeBulletSuggestion) => {
    if (!activeReport) return;
    setRewritingBulletId(bullet.id);
    try {
      const instruction =
        bulletInstructions[bullet.id]?.trim() ||
        'Make clearer, stronger, and ATS-friendly without inventing metrics.';
      const res = await apiRequest<{ improvedText: string; reason: string }>(
        '/api/ai/improve-bullet',
        {
          method: 'POST',
          body: JSON.stringify({
            section: bullet.section,
            itemLabel: bullet.itemLabel,
            originalText: bullet.originalText,
            instruction,
            profile,
          }),
        }
      );

      const nextBullets = activeReport.weakBullets.map((b) =>
        b.id === bullet.id
          ? {
              ...b,
              improvedText: res.improvedText,
              reason: res.reason,
              status: 'pending' as const,
            }
          : b
      );
      const updatedReport = { ...activeReport, weakBullets: nextBullets };
      setActiveReport(updatedReport);
      setReports((prev) =>
        prev.map((r) =>
          r.improvementId === activeReport.improvementId ? updatedReport : r
        )
      );
      await updateResumeImprovementBullets(activeReport.improvementId, nextBullets);
      notify('Bullet suggestion updated with Gemini AI', 'success');
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    } finally {
      setRewritingBulletId(null);
    }
  };

  const handleSaveImprovedVersion = async () => {
    if (!activeReport || savingVersion) return;
    const acceptedBullets = activeReport.weakBullets.filter(
      (b) => b.status === 'accepted'
    );
    if (
      acceptedBullets.length === 0 &&
      (!applyGrammarFixes || activeReport.grammarIssues.length === 0)
    ) {
      notify(
        'Accept at least one bullet improvement (or enable grammar fixes) before saving a new resume version.',
        'info'
      );
      return;
    }

    setSavingVersion(true);
    try {
      const nextProfile: ExtractedProfile = structuredClone(profile);

      // Apply accepted bullet rewrites without mutating the original resume record
      for (const bullet of acceptedBullets) {
        const needle = bullet.originalText.trim();
        if (bullet.section === 'summary') {
          if (needle && nextProfile.summary.includes(needle)) {
            nextProfile.summary = nextProfile.summary.replace(
              needle,
              bullet.improvedText
            );
          } else {
            nextProfile.summary = bullet.improvedText;
          }
        } else if (bullet.section === 'experience') {
          let replaced = false;
          nextProfile.workExperience = nextProfile.workExperience.map((exp) => {
            const matchesItem =
              (bullet.itemId && exp.id === bullet.itemId) ||
              (exp.company &&
                bullet.itemLabel.toLowerCase().includes(exp.company.toLowerCase()));
            const nextDesc = exp.description.map((line) => {
              if (!replaced && line.trim() === needle) {
                replaced = true;
                return bullet.improvedText;
              }
              return line;
            });
            const nextAch = exp.achievements.map((line) => {
              if (!replaced && line.trim() === needle) {
                replaced = true;
                return bullet.improvedText;
              }
              return line;
            });
            if (!replaced && matchesItem) {
              const fuzzyIdx = nextDesc.findIndex(
                (l) =>
                  needle.length > 10 &&
                  l.toLowerCase().includes(needle.slice(0, 24).toLowerCase())
              );
              if (fuzzyIdx >= 0) {
                nextDesc[fuzzyIdx] = bullet.improvedText;
                replaced = true;
              }
            }
            return { ...exp, description: nextDesc, achievements: nextAch };
          });
          if (!replaced && nextProfile.workExperience.length > 0) {
            const targetIdx = bullet.itemId
              ? nextProfile.workExperience.findIndex((e) => e.id === bullet.itemId)
              : 0;
            const idx = targetIdx >= 0 ? targetIdx : 0;
            nextProfile.workExperience[idx].description = [
              ...nextProfile.workExperience[idx].description,
              bullet.improvedText,
            ];
          }
        } else if (bullet.section === 'project') {
          let replaced = false;
          nextProfile.projects = nextProfile.projects.map((proj) => {
            const matchesItem =
              (bullet.itemId && proj.id === bullet.itemId) ||
              (proj.name &&
                bullet.itemLabel.toLowerCase().includes(proj.name.toLowerCase()));
            if (!replaced && needle && proj.description.includes(needle)) {
              replaced = true;
              return {
                ...proj,
                description: proj.description.replace(needle, bullet.improvedText),
              };
            }
            if (!replaced && matchesItem) {
              replaced = true;
              return { ...proj, description: bullet.improvedText };
            }
            return proj;
          });
        }
      }

      // Optionally apply safe exact-match grammar fixes
      if (applyGrammarFixes && activeReport.grammarIssues.length > 0) {
        for (const g of activeReport.grammarIssues) {
          if (!g.original || !g.suggestion || g.original === g.suggestion) continue;
          if (nextProfile.summary.includes(g.original)) {
            nextProfile.summary = nextProfile.summary.replace(
              g.original,
              g.suggestion
            );
          }
          nextProfile.workExperience = nextProfile.workExperience.map((exp) => ({
            ...exp,
            description: exp.description.map((d) =>
              d.includes(g.original) ? d.replace(g.original, g.suggestion) : d
            ),
            achievements: exp.achievements.map((a) =>
              a.includes(g.original) ? a.replace(g.original, g.suggestion) : a
            ),
          }));
          nextProfile.projects = nextProfile.projects.map((p) => ({
            ...p,
            description: p.description.includes(g.original)
              ? p.description.replace(g.original, g.suggestion)
              : p.description,
          }));
        }
      }

      const newVersion = await saveImprovedResumeVersion(
        resume,
        nextProfile,
        versionLabel.trim() || 'AI Improved'
      );
      await onRefresh();
      onSavedVersion(newVersion);
      notify(
        'Saved improved resume as a new version (original preserved)',
        'success'
      );
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    } finally {
      setSavingVersion(false);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    try {
      await deleteResumeImprovementReport(reportId);
      const remaining = reports.filter((r) => r.improvementId !== reportId);
      setReports(remaining);
      setActiveReport(remaining[0] || null);
      notify('Resume analysis report removed', 'info');
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    }
  };

  const acceptedCount =
    activeReport?.weakBullets.filter((b) => b.status === 'accepted').length || 0;

  return (
    <div className="space-y-6">
      {/* Run New Analysis Form */}
      <form
        onSubmit={handleAnalyze}
        className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3"
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-xs font-semibold text-slate-800">
              Target Role for Resume Scoring &amp; Keyword Audit
            </label>
            <input
              type="text"
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value)}
              placeholder="e.g., Senior Backend Engineer, Product Manager"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={analyzing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
          >
            {analyzing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Analyzing Resume...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                {activeReport ? 'Run Fresh AI Audit' : 'Analyze Resume with Gemini'}
              </>
            )}
          </button>
        </div>

        {reports.length > 1 && (
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
            <span className="text-slate-600 font-medium">Saved audits:</span>
            {reports.map((rep) => (
              <button
                key={rep.improvementId}
                type="button"
                onClick={() => setActiveReport(rep)}
                className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                  activeReport?.improvementId === rep.improvementId
                    ? 'border-indigo-700 bg-white text-indigo-800'
                    : 'border-slate-200 bg-white/70 text-slate-600 hover:bg-white'
                }`}
              >
                {rep.targetRole} ({rep.overallScore}/100)
              </button>
            ))}
          </div>
        )}
      </form>

      {loadingHistory ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-40 animate-pulse rounded-xl bg-slate-100" />
        </div>
      ) : !activeReport ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
          Run an AI Resume Audit above to view your Overall Score, ATS Estimate,
          weak bullet rewrites, grammar fixes, and missing section insights.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Disclaimer Banner */}
          <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">AI Score &amp; ATS Estimate Notice</p>
                <p className="mt-0.5 text-amber-800">
                  {activeReport.scoreDisclaimer}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleDeleteReport(activeReport.improvementId)}
              className="text-amber-800 hover:text-rose-700 p-1"
              title="Delete this audit report"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Score Cards */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <p className="text-xs font-medium text-slate-500">
                Overall Resume Score (AI Est.)
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-slate-950 tabular-nums">
                {activeReport.overallScore}
                <span className="text-sm font-normal text-slate-400"> / 100</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <p className="text-xs font-medium text-slate-500">
                ATS Readability Estimate
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-indigo-700 tabular-nums">
                {activeReport.atsScore}
                <span className="text-sm font-normal text-slate-400"> / 100</span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <p className="text-xs font-medium text-slate-500">
                Structure &amp; Formatting
              </p>
              <p className="mt-2 font-display text-3xl font-bold text-emerald-700 tabular-nums">
                {activeReport.formattingAnalysis.score}
                <span className="text-sm font-normal text-slate-400"> / 100</span>
              </p>
            </div>
          </div>

          {/* Formatting Analysis & Missing Signals */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-semibold text-slate-900">
                Formatting &amp; Structure Analysis
              </h3>
              {activeReport.formattingAnalysis.strengths.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-emerald-700">
                    Strengths
                  </p>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {activeReport.formattingAnalysis.strengths.map((s, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {activeReport.formattingAnalysis.issues.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-amber-700">
                    Issues to Address
                  </p>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {activeReport.formattingAnalysis.issues.map((s, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <h3 className="text-xs font-semibold text-slate-900">
                Missing Sections &amp; Role Keywords
              </h3>
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  Missing or Thin Sections
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {activeReport.missingSections.length === 0 ? (
                    <span className="text-xs text-emerald-700">
                      All core sections present.
                    </span>
                  ) : (
                    activeReport.missingSections.map((sec, i) => (
                      <span
                        key={i}
                        className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] text-rose-800"
                      >
                        {sec}
                      </span>
                    ))
                  )}
                </div>
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500">
                  Suggested Skills for {activeReport.targetRole} (only add if verified)
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {activeReport.missingSkills.length === 0 ? (
                    <span className="text-xs text-emerald-700">
                      Strong role keyword coverage.
                    </span>
                  ) : (
                    activeReport.missingSkills.map((sk, i) => (
                      <span
                        key={i}
                        className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-900"
                      >
                        {sk}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Section-by-Section Feedback */}
          {activeReport.sectionFeedback.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-900">
                Section-by-Section Feedback
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {activeReport.sectionFeedback.map((fb, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">
                        {fb.section}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          fb.status === 'strong'
                            ? 'bg-emerald-50 text-emerald-700'
                            : fb.status === 'missing'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {fb.status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-slate-600">{fb.summary}</p>
                    <p className="text-indigo-800 font-medium">
                      Tip: {fb.recommendation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Weak Bullet Points Side-by-Side Comparison */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-950">
                  Bullet Point Improvements ({activeReport.weakBullets.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Review each side-by-side rewrite, give custom instructions if
                  needed, and accept the ones you want in your new resume version.
                </p>
              </div>
              <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-800">
                {acceptedCount} accepted
              </span>
            </div>

            {activeReport.weakBullets.length === 0 ? (
              <div className="rounded-xl border border-slate-200 p-4 text-xs text-slate-500">
                No weak bullet points flagged for this resume.
              </div>
            ) : (
              <div className="space-y-3">
                {activeReport.weakBullets.map((b) => (
                  <div
                    key={b.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      b.status === 'accepted'
                        ? 'border-emerald-300 bg-emerald-50/30'
                        : b.status === 'rejected'
                        ? 'border-slate-200 bg-slate-50/70 opacity-75'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                          {b.section}
                        </span>
                        <span className="font-semibold text-slate-900">
                          {b.itemLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSetBulletStatus(b.id, 'accepted')}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                            b.status === 'accepted'
                              ? 'bg-emerald-700 text-white'
                              : 'border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          <Check className="h-3 w-3" />
                          {b.status === 'accepted' ? 'Accepted' : 'Accept'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetBulletStatus(b.id, 'rejected')}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium ${
                            b.status === 'rejected'
                              ? 'bg-slate-700 text-white'
                              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <X className="h-3 w-3" />
                          {b.status === 'rejected' ? 'Rejected' : 'Reject'}
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <p className="text-[11px] font-semibold text-slate-500">
                          Original
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700">
                          {b.originalText}
                        </p>
                      </div>
                      <div className="rounded-lg border border-indigo-200 bg-white p-3">
                        <p className="text-[11px] font-semibold text-indigo-700">
                          AI Suggested Rewrite
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-900">
                          {b.improvedText}
                        </p>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-600">
                      <strong>Why:</strong> {b.reason}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={bulletInstructions[b.id] || ''}
                        onChange={(e) =>
                          setBulletInstructions((prev) => ({
                            ...prev,
                            [b.id]: e.target.value,
                          }))
                        }
                        placeholder="Custom instruction (e.g., Emphasize architecture, shorter)..."
                        className="flex-1 min-w-[200px] rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={rewritingBulletId === b.id}
                        onClick={() => handleCustomRewriteBullet(b)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {rewritingBulletId === b.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5 text-indigo-700" />
                        )}
                        Regenerate Bullet
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Grammar & Spelling Issues */}
          {activeReport.grammarIssues.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  Grammar &amp; Clarity Fixes ({activeReport.grammarIssues.length})
                </h3>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={applyGrammarFixes}
                    onChange={(e) => setApplyGrammarFixes(e.target.checked)}
                  />
                  Include grammar fixes in new version
                </label>
              </div>
              <div className="space-y-2">
                {activeReport.grammarIssues.map((g, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs space-y-1"
                  >
                    <p className="font-semibold text-slate-700">{g.location}</p>
                    <p className="text-rose-700 line-through">{g.original}</p>
                    <p className="text-emerald-800 font-medium">{g.suggestion}</p>
                    <p className="text-[11px] text-slate-500">{g.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Actionable Recommendations */}
          {activeReport.actionableRecommendations.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-4 space-y-2">
              <h3 className="text-xs font-semibold text-slate-900">
                Actionable Next Steps
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {activeReport.actionableRecommendations.map((rec, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <Wand2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-700" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Save as New Improved Resume Version */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-indigo-950 flex items-center gap-1.5">
                <FileCheck2 className="h-4 w-4 text-indigo-700" />
                Save as Improved Resume Version (Original Unchanged)
              </p>
              <p className="mt-0.5 text-[11px] text-indigo-800">
                Creates a brand-new approved resume entry with {acceptedCount}{' '}
                accepted rewrite{acceptedCount === 1 ? '' : 's'}
                {applyGrammarFixes && activeReport.grammarIssues.length > 0
                  ? ' plus grammar fixes'
                  : ''}
                . Your original upload stays untouched.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                placeholder="Version label"
                className="w-36 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={savingVersion}
                onClick={handleSaveImprovedVersion}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {savingVersion ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                Save Improved Version
              </button>
              {onOpenExport && (
                <button
                  type="button"
                  onClick={onOpenExport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3.5 py-2 text-xs font-medium text-indigo-800 hover:bg-indigo-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Export PDF
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
