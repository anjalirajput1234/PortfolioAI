import React from 'react';
import {
  Briefcase,
  Code2,
  Download,
  ExternalLink,
  FileText,
  Github,
  GraduationCap,
  Layers,
  Mail,
  MapPin,
  Mic,
  X,
} from 'lucide-react';
import type { PublicPortfolioSnapshot } from '../../types';

interface RecruiterQuickBriefCardProps {
  portfolio: PublicPortfolioSnapshot;
  isPublicLive: boolean;
  onClose: () => void;
  onContactOwner: () => void;
  onOpenVoiceAgent?: () => void;
  onProjectClick?: (projectName: string) => void;
  onDownloadResume?: () => void;
}

export function RecruiterQuickBriefCard({
  portfolio,
  isPublicLive,
  onClose,
  onContactOwner,
  onOpenVoiceAgent,
  onProjectClick,
  onDownloadResume,
}: RecruiterQuickBriefCardProps) {
  const { profileData, content, theme, visibility } = portfolio;
  const visible = new Set(theme.visibleSections || []);
  const accent = theme.primaryColor || '#4338ca';

  const showAbout = visible.has('about');
  const showExperience =
    visible.has('experience') && profileData.workExperience.length > 0;
  const showSkills = visible.has('skills');
  const showProjects =
    visible.has('projects') && profileData.projects.length > 0;
  const showEducation =
    visible.has('education') && profileData.education.length > 0;

  const techSkills =
    profileData.technicalSkills.length > 0
      ? profileData.technicalSkills
      : profileData.skills;
  const topSkills = techSkills.slice(0, 12);
  const softSkills = (profileData.softSkills || []).slice(0, 5);
  const featuredProjects = profileData.projects.slice(0, 3);
  const recentRoles = profileData.workExperience.slice(0, 3);

  const briefSummary =
    content.recruiterSummary?.trim() ||
    (showAbout ? content.aboutBio?.trim() || profileData.summary?.trim() : '');

  return (
    <section
      id="recruiter-quick-brief"
      aria-label="Recruiter Quick-Brief"
      className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm space-y-5"
    >
      {/* Header & Direct Actions */}
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 md:flex-row md:items-start md:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-700">
            <FileText className="h-3.5 w-3.5" />
            <span>Recruiter Quick-Brief</span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-600 font-medium">
              {portfolio.targetRole || profileData.professionalTitle}
            </span>
          </div>
          <h2 className="font-display text-xl font-bold text-slate-950">
            {profileData.fullName}
          </h2>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            {profileData.professionalTitle && (
              <span>{profileData.professionalTitle}</span>
            )}
            {profileData.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 text-slate-400" />
                {profileData.location}
              </span>
            )}
            {visibility.showEmail && profileData.email && (
              <a
                href={`mailto:${profileData.email}`}
                className="text-indigo-700 hover:underline"
              >
                {profileData.email}
              </a>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onContactOwner}
            style={{ backgroundColor: accent }}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
          >
            <Mail className="h-3.5 w-3.5" />
            Contact {profileData.fullName.split(' ')[0] || 'Owner'}
          </button>

          {visibility.allowRecruiterAssistant && onOpenVoiceAgent && (
            <button
              type="button"
              onClick={onOpenVoiceAgent}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-medium text-indigo-800 hover:bg-indigo-100 whitespace-nowrap"
            >
              <Mic className="h-3.5 w-3.5" />
              Open Voice Agent
            </button>
          )}

          {isPublicLive &&
            visibility.allowResumeDownload &&
            portfolio.resumeDownloadUrl &&
            onDownloadResume && (
              <button
                type="button"
                onClick={onDownloadResume}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Resume
              </button>
            )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Recruiter Quick-Brief"
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Role Highlights & Overview */}
      {(briefSummary || showExperience) && (
        <div className="grid gap-5 lg:grid-cols-12">
          {briefSummary && (
            <div
              className={
                showExperience ? 'lg:col-span-5 space-y-1.5' : 'lg:col-span-12 space-y-1.5'
              }
            >
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Briefcase className="h-3.5 w-3.5 text-indigo-700" />
                Executive Snapshot
              </h3>
              <p className="text-xs leading-relaxed text-slate-700">
                {briefSummary}
              </p>
            </div>
          )}

          {showExperience && (
            <div
              className={
                briefSummary ? 'lg:col-span-7 space-y-2' : 'lg:col-span-12 space-y-2'
              }
            >
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Role Highlights ({profileData.workExperience.length} published)
              </h3>
              <div className="space-y-2">
                {recentRoles.map((exp) => {
                  const bullets =
                    content.experienceHighlights?.[exp.id]?.length > 0
                      ? content.experienceHighlights[exp.id]
                      : exp.description;
                  const topHighlight = bullets[0] || exp.achievements[0] || '';
                  return (
                    <div
                      key={exp.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900">
                          {exp.position} · {exp.company}
                        </p>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {exp.startDate} – {exp.endDate || 'Present'}
                        </span>
                      </div>
                      {topHighlight && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-600">
                          {topHighlight}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Top Skills & Education */}
      {(showSkills && (topSkills.length > 0 || softSkills.length > 0)) ||
      showEducation ? (
        <div className="grid gap-5 border-t border-slate-100 pt-4 md:grid-cols-12">
          {showSkills && (topSkills.length > 0 || softSkills.length > 0) && (
            <div
              className={
                showEducation ? 'md:col-span-7 space-y-2' : 'md:col-span-12 space-y-2'
              }
            >
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Code2 className="h-3.5 w-3.5 text-indigo-700" />
                Top Published Skills
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {topSkills.map((sk, idx) => (
                  <span
                    key={`${sk}-${idx}`}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                  >
                    {sk}
                  </span>
                ))}
                {softSkills.map((sk, idx) => (
                  <span
                    key={`soft-${sk}-${idx}`}
                    className="rounded-md border border-indigo-100 bg-indigo-50/50 px-2.5 py-1 text-xs font-medium text-indigo-900"
                  >
                    {sk}
                  </span>
                ))}
              </div>
            </div>
          )}

          {showEducation && (
            <div
              className={
                showSkills && (topSkills.length > 0 || softSkills.length > 0)
                  ? 'md:col-span-5 space-y-2'
                  : 'md:col-span-12 space-y-2'
              }
            >
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <GraduationCap className="h-3.5 w-3.5 text-indigo-700" />
                Education
              </h3>
              <div className="space-y-2">
                {profileData.education.slice(0, 3).map((edu) => (
                  <div
                    key={edu.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs"
                  >
                    <p className="font-semibold text-slate-900">
                      {edu.degree}
                      {edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ''}
                    </p>
                    <p className="text-slate-600">
                      {edu.institution}
                      {edu.endDate ? ` · ${edu.endDate}` : ''}
                      {edu.grade ? ` · ${edu.grade}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Featured Projects */}
      {showProjects && (
        <div className="space-y-2.5 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Layers className="h-3.5 w-3.5 text-indigo-700" />
              Featured Projects
            </h3>
            <a
              href="#projects"
              className="text-xs font-medium text-indigo-700 hover:underline"
            >
              Jump to all projects →
            </a>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {featuredProjects.map((proj) => {
              const desc =
                content.projectHighlights?.[proj.id] || proj.description;
              return (
                <article
                  key={proj.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-950">
                      {proj.name}
                    </p>
                    {proj.role && (
                      <p className="text-[11px] text-slate-500">{proj.role}</p>
                    )}
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 line-clamp-3">
                      {desc}
                    </p>
                    {proj.technologies.length > 0 && (
                      <p className="mt-2 text-[11px] font-medium text-slate-500">
                        {proj.technologies.slice(0, 4).join(' · ')}
                      </p>
                    )}
                  </div>
                  {(proj.liveUrl || proj.githubUrl) && (
                    <div className="mt-3 flex items-center gap-3 border-t border-slate-200/70 pt-2 text-[11px] font-medium">
                      {proj.liveUrl && (
                        <a
                          href={proj.liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => onProjectClick?.(proj.name)}
                          className="inline-flex items-center gap-1 text-indigo-700 hover:underline"
                        >
                          Live <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {proj.githubUrl && (
                        <a
                          href={proj.githubUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => onProjectClick?.(proj.name)}
                          className="inline-flex items-center gap-1 text-slate-700 hover:underline"
                        >
                          <Github className="h-3 w-3" /> Code
                        </a>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
