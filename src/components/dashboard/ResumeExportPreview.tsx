import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  FileText,
  Info,
  Printer,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import type { ExtractedProfile, ResumeRecord } from '../../types';
import {
  DEFAULT_RESUME_EXPORT_OPTIONS,
  formatFullResume,
  formatResumeSection,
  type ResumeExportOptions,
  type ResumeSectionKey,
} from '../../utils/resumeFormatter';

interface ResumeExportPreviewProps {
  resumes: ResumeRecord[];
  selectedResume: ResumeRecord;
  activeProfile: ExtractedProfile;
  onSelectResume?: (resume: ResumeRecord) => void;
}

function AtsResumeSheet({
  profile,
  options,
}: {
  profile: ExtractedProfile;
  options: ResumeExportOptions;
}) {
  const technicalSkills =
    profile.technicalSkills.length > 0
      ? profile.technicalSkills
      : profile.skills;
  const softSkills = profile.softSkills || [];

  const contactItems: string[] = [];
  if (profile.location) contactItems.push(profile.location);
  if (options.includeEmail && profile.email) contactItems.push(profile.email);
  if (options.includePhone && profile.phone) contactItems.push(profile.phone);
  if (options.includeLinks) {
    if (profile.socialLinks.linkedin) contactItems.push(profile.socialLinks.linkedin);
    if (profile.socialLinks.github) contactItems.push(profile.socialLinks.github);
    if (profile.socialLinks.portfolio) contactItems.push(profile.socialLinks.portfolio);
  }

  return (
    <article
      className="mx-auto max-w-[800px] bg-white px-8 py-9 text-slate-900 sm:px-11 sm:py-10"
      style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
    >
      {/* Header */}
      <header className="border-b border-slate-900 pb-3 text-center">
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">
          {profile.fullName || 'Candidate Name'}
        </h1>
        {profile.professionalTitle && (
          <p className="mt-0.5 text-sm font-semibold text-slate-700">
            {profile.professionalTitle}
          </p>
        )}
        {contactItems.length > 0 && (
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600 break-words">
            {contactItems.join('  |  ')}
          </p>
        )}
      </header>

      <div className="mt-5 space-y-5 text-[13px] leading-relaxed text-slate-800">
        {/* Professional Summary */}
        {profile.summary?.trim() && (
          <section className="space-y-1.5">
            <h2 className="border-b border-slate-300 pb-0.5 text-xs font-bold uppercase tracking-wider text-slate-900">
              Professional Summary
            </h2>
            <p className="whitespace-pre-line">{profile.summary.trim()}</p>
          </section>
        )}

        {/* Skills */}
        {(technicalSkills.length > 0 ||
          softSkills.length > 0 ||
          (options.includeLanguages && profile.languages.length > 0)) && (
          <section className="space-y-1.5">
            <h2 className="border-b border-slate-300 pb-0.5 text-xs font-bold uppercase tracking-wider text-slate-900">
              Skills
            </h2>
            {technicalSkills.length > 0 && (
              <p>
                <strong className="font-semibold text-slate-950">
                  Technical &amp; Core:
                </strong>{' '}
                {technicalSkills.join(', ')}
              </p>
            )}
            {softSkills.length > 0 && (
              <p>
                <strong className="font-semibold text-slate-950">
                  Collaboration &amp; Leadership:
                </strong>{' '}
                {softSkills.join(', ')}
              </p>
            )}
            {options.includeLanguages && profile.languages.length > 0 && (
              <p>
                <strong className="font-semibold text-slate-950">Languages:</strong>{' '}
                {profile.languages.join(', ')}
              </p>
            )}
          </section>
        )}

        {/* Work Experience */}
        {profile.workExperience.length > 0 && (
          <section className="space-y-3">
            <h2 className="border-b border-slate-300 pb-0.5 text-xs font-bold uppercase tracking-wider text-slate-900">
              Work Experience
            </h2>
            {profile.workExperience.map((exp) => {
              const bullets = [...(exp.description || []), ...(exp.achievements || [])]
                .map((b) => b.trim())
                .filter(Boolean);
              return (
                <div key={exp.id} className="break-inside-avoid space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-bold text-slate-950">
                      {exp.position || 'Role'}
                      {exp.company ? ` — ${exp.company}` : ''}
                    </p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      {exp.startDate}
                      {exp.startDate || exp.endDate ? ' – ' : ''}
                      {exp.endDate || 'Present'}
                    </p>
                  </div>
                  {bullets.length > 0 && (
                    <ul className="list-disc space-y-0.5 pl-5">
                      {bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* Projects */}
        {profile.projects.length > 0 && (
          <section className="space-y-3">
            <h2 className="border-b border-slate-300 pb-0.5 text-xs font-bold uppercase tracking-wider text-slate-900">
              Projects
            </h2>
            {profile.projects.map((proj) => (
              <div key={proj.id} className="break-inside-avoid space-y-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold text-slate-950">
                    {proj.name}
                    {proj.role ? ` (${proj.role})` : ''}
                  </p>
                  {proj.technologies.length > 0 && (
                    <p className="text-xs text-slate-600">
                      {proj.technologies.join(', ')}
                    </p>
                  )}
                </div>
                {proj.description && <p>{proj.description}</p>}
                {options.includeLinks && (proj.liveUrl || proj.githubUrl) && (
                  <p className="text-xs text-slate-600 break-all">
                    {[proj.liveUrl, proj.githubUrl].filter(Boolean).join('  |  ')}
                  </p>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Education */}
        {profile.education.length > 0 && (
          <section className="space-y-2">
            <h2 className="border-b border-slate-300 pb-0.5 text-xs font-bold uppercase tracking-wider text-slate-900">
              Education
            </h2>
            {profile.education.map((edu) => (
              <div
                key={edu.id}
                className="flex flex-wrap items-baseline justify-between gap-2 break-inside-avoid"
              >
                <div>
                  <span className="font-bold text-slate-950">
                    {edu.degree}
                    {edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ''}
                  </span>
                  <span className="text-slate-700">
                    {edu.institution ? ` — ${edu.institution}` : ''}
                    {edu.grade ? ` (${edu.grade})` : ''}
                  </span>
                </div>
                {(edu.startDate || edu.endDate) && (
                  <span className="text-xs text-slate-600 tabular-nums">
                    {edu.startDate}
                    {edu.startDate && edu.endDate ? ' – ' : ''}
                    {edu.endDate}
                  </span>
                )}
              </div>
            ))}
          </section>
        )}

        {/* Certifications */}
        {profile.certifications.length > 0 && (
          <section className="space-y-1.5 break-inside-avoid">
            <h2 className="border-b border-slate-300 pb-0.5 text-xs font-bold uppercase tracking-wider text-slate-900">
              Certifications
            </h2>
            <ul className="list-disc space-y-0.5 pl-5">
              {profile.certifications.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ul>
          </section>
        )}

        {/* Achievements */}
        {options.includeAchievements && profile.achievements.length > 0 && (
          <section className="space-y-1.5 break-inside-avoid">
            <h2 className="border-b border-slate-300 pb-0.5 text-xs font-bold uppercase tracking-wider text-slate-900">
              Achievements
            </h2>
            <ul className="list-disc space-y-0.5 pl-5">
              {profile.achievements.map((a, idx) => (
                <li key={idx}>{a}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}

export function ResumeExportPreview({
  resumes,
  selectedResume,
  activeProfile,
  onSelectResume,
}: ResumeExportPreviewProps) {
  const { notify } = useToast();
  const [options, setOptions] = useState<ResumeExportOptions>(
    DEFAULT_RESUME_EXPORT_OPTIONS
  );
  const [copyFormat, setCopyFormat] = useState<'text' | 'markdown'>('text');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      document.body.classList.remove('printing-resume');
    };
  }, []);

  const fileSlug = useMemo(() => {
    const base =
      activeProfile.fullName ||
      selectedResume.fileName.replace(/\.[^.]+$/, '') ||
      'resume';
    return base
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'resume';
  }, [activeProfile.fullName, selectedResume.fileName]);

  const handlePrintPdf = () => {
    document.body.classList.add('printing-resume');
    const cleanup = () => {
      document.body.classList.remove('printing-resume');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    // Fallback cleanup for sandboxed environments where afterprint may not fire
    window.setTimeout(cleanup, 2000);
  };

  const handleCopyText = async (
    text: string,
    key: string,
    label: string
  ) => {
    if (!text.trim()) {
      notify(`Nothing to copy for ${label}.`, 'info');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify(`Copied ${label} (${copyFormat === 'markdown' ? 'Markdown' : 'Plain Text'})`, 'success');
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      notify('Clipboard write was blocked by the browser.', 'error');
    }
  };

  const handleDownloadFile = (fmt: 'text' | 'markdown') => {
    const content = formatFullResume(activeProfile, fmt, options);
    const ext = fmt === 'markdown' ? 'md' : 'txt';
    const mime =
      fmt === 'markdown' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileSlug}-${selectedResume.isImprovedVersion ? 'improved' : 'ats'}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const sectionCopyButtons: Array<{ key: ResumeSectionKey; label: string }> = [
    { key: 'summary', label: 'Summary' },
    { key: 'skills', label: 'Skills' },
    { key: 'experience', label: 'Experience' },
    { key: 'projects', label: 'Projects' },
    { key: 'education', label: 'Education' },
    { key: 'certifications', label: 'Certifications' },
    { key: 'achievements', label: 'Achievements' },
  ];

  const printPortalTarget =
    typeof document !== 'undefined' ? document.body : null;

  return (
    <div className="space-y-5">
      {/* ATS Accuracy & Formatting Disclaimer */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div>
          <p className="font-semibold">
            ATS-Friendly Resume Export (Estimate &amp; Formatting Aid Only)
          </p>
          <p className="mt-0.5 text-amber-800">
            This layout uses a clean single-column structure and standard section
            headings for clear readability. Neither formatting nor any AI score
            guarantees ATS screening outcomes or hiring decisions.
          </p>
        </div>
      </div>

      {/* Export Controls Bar */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <FileText className="h-3.5 w-3.5 text-indigo-700" />
              Version:
            </span>
            {resumes.length > 1 && onSelectResume ? (
              <select
                value={selectedResume.resumeId}
                onChange={(e) => {
                  const next = resumes.find((r) => r.resumeId === e.target.value);
                  if (next) onSelectResume(next);
                }}
                aria-label="Select saved resume version to export"
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              >
                {resumes.map((r) => (
                  <option key={r.resumeId} value={r.resumeId}>
                    {r.fileName} (
                    {r.isImprovedVersion
                      ? r.versionLabel || 'AI Improved'
                      : 'Original'}
                    )
                  </option>
                ))}
              </select>
            ) : (
              <span className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                {selectedResume.isImprovedVersion
                  ? selectedResume.versionLabel || 'AI Improved Version'
                  : 'Original Saved Resume'}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-800 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save as PDF
            </button>
            <button
              type="button"
              onClick={() =>
                void handleCopyText(
                  formatFullResume(activeProfile, copyFormat, options),
                  'full',
                  'Full Resume'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {copiedKey === 'full' ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Copy Full ({copyFormat === 'markdown' ? 'MD' : 'Text'})
            </button>
            <button
              type="button"
              onClick={() => handleDownloadFile('text')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> .txt
            </button>
            <button
              type="button"
              onClick={() => handleDownloadFile('markdown')}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> .md
            </button>
          </div>
        </div>

        {/* Section Inclusion Toggles & Copy Format */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-700">
            {(
              [
                ['includeEmail', 'Email'],
                ['includePhone', 'Phone'],
                ['includeLinks', 'Links'],
                ['includeAchievements', 'Achievements'],
                ['includeLanguages', 'Languages'],
              ] as const
            ).map(([field, label]) => (
              <label key={field} className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={options[field]}
                  onChange={(e) =>
                    setOptions((prev) => ({
                      ...prev,
                      [field]: e.target.checked,
                    }))
                  }
                />
                {label}
              </label>
            ))}
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setCopyFormat('text')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                copyFormat === 'text'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Plain Text
            </button>
            <button
              type="button"
              onClick={() => setCopyFormat('markdown')}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                copyFormat === 'markdown'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Markdown
            </button>
          </div>
        </div>

        {/* Per-Section Quick Copy */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-3">
          <span className="mr-1 text-[11px] font-semibold text-slate-500">
            Copy section ({copyFormat === 'markdown' ? 'Markdown' : 'Plain Text'}):
          </span>
          {sectionCopyButtons.map(({ key, label }) => {
            const formatted = formatResumeSection(
              activeProfile,
              key,
              copyFormat,
              options
            );
            if (!formatted) return null;
            return (
              <button
                key={key}
                type="button"
                onClick={() => void handleCopyText(formatted, key, label)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                {copiedKey === key ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3 text-slate-400" />
                )}
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live ATS Resume Sheet Preview */}
      <div className="overflow-hidden rounded-xl border border-slate-300 bg-slate-200/60 p-4 sm:p-6">
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          <AtsResumeSheet profile={activeProfile} options={options} />
        </div>
      </div>

      {/* Dedicated Hidden Print Portal (visible only during window.print()) */}
      {printPortalTarget &&
        createPortal(
          <div id="resume-print-portal" className="hidden">
            <AtsResumeSheet profile={activeProfile} options={options} />
          </div>,
          printPortalTarget
        )}
    </div>
  );
}
