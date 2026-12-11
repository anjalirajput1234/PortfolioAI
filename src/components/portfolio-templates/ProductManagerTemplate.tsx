import React from 'react';
import {
  Compass,
  Download,
  ExternalLink,
  Layers,
  Linkedin,
  Mail,
  MapPin,
} from 'lucide-react';
import type { PortfolioSectionId } from '../../types';
import { SafeImage } from '../ui/SafeImage';
import { CustomSectionsBlock } from './CustomSectionsBlock';
import type { TemplateRenderProps } from './ModernProfessionalTemplate';
import { PublicAvatarPresenter } from './PublicAvatarPresenter';

export function ProductManagerTemplate({
  portfolio,
  recruiterMode,
  onProjectClick,
  onDownloadResume,
  onTrackAvatarPlay,
  contactFormSlot,
  slug,
}: TemplateRenderProps) {
  const { profileData, content, theme, visibility } = portfolio;
  const accent = theme.primaryColor || '#2563eb';
  const visible = new Set(theme.visibleSections);

  const renderSection = (sectionId: PortfolioSectionId) => {
    if (!visible.has(sectionId)) return null;

    switch (sectionId) {
      case 'about':
        return (
          <section key="about" id="about" className="border-t border-slate-200 py-10">
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-4">
                <h2 className="text-lg font-bold text-slate-900">Product Philosophy</h2>
                <p className="mt-1 text-xs text-slate-500">Strategy, discovery & delivery</p>
              </div>
              <div className="md:col-span-8 space-y-4">
                <p className="whitespace-pre-line text-base leading-relaxed text-slate-700">
                  {content.aboutBio || profileData.summary}
                </p>
                {recruiterMode && content.recruiterSummary && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-sm text-slate-800">
                    <p className="text-xs font-semibold text-blue-900 mb-1">
                      Executive Recruiter Brief
                    </p>
                    {content.recruiterSummary}
                  </div>
                )}
              </div>
            </div>
          </section>
        );

      case 'projects':
        if (profileData.projects.length === 0) return null;
        return (
          <section key="projects" id="projects" className="border-t border-slate-200 py-10">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Product Initiatives & Case Studies
                </h2>
                <p className="text-xs text-slate-500">
                  Zero-to-one launches, growth experiments & roadmaps
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {profileData.projects.length} Initiatives
              </span>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              {profileData.projects.map((proj) => (
                <article
                  key={proj.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                        <Layers className="h-3.5 w-3.5" style={{ color: accent }} />
                        {proj.role || 'Product Lead'}
                      </span>
                      <span>{proj.technologies.slice(0, 3).join(' · ')}</span>
                    </div>
                    <h3 className="mt-2.5 text-base font-bold text-slate-900">{proj.name}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {content.projectHighlights?.[proj.id] || proj.description}
                    </p>
                  </div>
                  {proj.liveUrl && (
                    <div className="mt-4 border-t border-slate-100 pt-3">
                      <a
                        href={proj.liveUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => onProjectClick?.(proj.name)}
                        style={{ color: accent }}
                        className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                      >
                        Read Case Study <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        );

      case 'experience':
        if (profileData.workExperience.length === 0) return null;
        return (
          <section key="experience" id="experience" className="border-t border-slate-200 py-10">
            <h2 className="text-lg font-bold text-slate-900 mb-6">Leadership & Impact</h2>
            <div className="space-y-6">
              {profileData.workExperience.map((exp) => (
                <article
                  key={exp.id}
                  className="rounded-2xl border border-slate-200 bg-white p-6"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {exp.position} · {exp.company}
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {exp.startDate} – {exp.endDate || 'Present'}
                    </span>
                  </div>
                  <ul className="mt-3 space-y-1.5 text-sm text-slate-700 list-disc pl-4">
                    {(content.experienceHighlights?.[exp.id]?.length
                      ? content.experienceHighlights[exp.id]
                      : exp.description
                    ).map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </section>
        );

      case 'skills': {
        const tech =
          profileData.technicalSkills.length > 0
            ? profileData.technicalSkills
            : profileData.skills;
        if (tech.length === 0 && profileData.softSkills.length === 0) return null;
        return (
          <section key="skills" id="skills" className="border-t border-slate-200 py-10">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Product & Domain Toolkit</h2>
            <div className="grid gap-6 sm:grid-cols-2">
              {tech.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-500 mb-3">
                    Analytics, Tech & Execution
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {tech.map((s, i) => (
                      <span
                        key={i}
                        className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {profileData.softSkills.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-500 mb-3">
                    Leadership & Stakeholder Alignment
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {profileData.softSkills.map((s, i) => (
                      <span
                        key={i}
                        className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        );
      }

      case 'education':
        if (profileData.education.length === 0) return null;
        return (
          <section key="education" id="education" className="border-t border-slate-200 py-10">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Education</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {profileData.education.map((edu) => (
                <div key={edu.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <p className="text-sm font-semibold text-slate-900">
                    {edu.degree} {edu.fieldOfStudy}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    {edu.institution} · {edu.startDate}–{edu.endDate}
                  </p>
                </div>
              ))}
            </div>
          </section>
        );

      case 'certifications':
        if (profileData.certifications.length === 0) return null;
        return (
          <section key="certifications" className="border-t border-slate-200 py-8">
            <h2 className="text-lg font-bold text-slate-900 mb-3">Certifications</h2>
            <p className="text-sm text-slate-700">{profileData.certifications.join(' · ')}</p>
          </section>
        );

      case 'achievements':
        if (profileData.achievements.length === 0) return null;
        return (
          <section key="achievements" className="border-t border-slate-200 py-8">
            <h2 className="text-lg font-bold text-slate-900 mb-3">Outcomes & Recognition</h2>
            <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
              {profileData.achievements.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </section>
        );

      case 'contact':
        return (
          <section key="contact" id="contact" className="border-t border-slate-200 py-10">
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-5 space-y-3">
                <h2 className="text-lg font-bold text-slate-900">Let&apos;s Connect</h2>
                <p className="text-sm text-slate-600">
                  Open to senior product leadership, advisory, and growth initiatives.
                </p>
                {visibility.showEmail && profileData.email && (
                  <p className="flex items-center gap-2 text-sm text-slate-700">
                    <Mail className="h-4 w-4 text-slate-400" /> {profileData.email}
                  </p>
                )}
                {profileData.socialLinks.linkedin && (
                  <a
                    href={profileData.socialLinks.linkedin}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 text-sm text-slate-700 hover:underline"
                  >
                    <Linkedin className="h-4 w-4 text-slate-400" /> LinkedIn
                  </a>
                )}
              </div>
              <div className="md:col-span-7">{contactFormSlot}</div>
            </div>
          </section>
        );
    }
  };

  return (
    <div className="min-h-full bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-5xl px-6 py-12">
        <header className="rounded-2xl border border-slate-200 bg-white p-8 mb-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold" style={{ color: accent }}>
              <Compass className="h-4 w-4" />
              <span>{profileData.professionalTitle || portfolio.targetRole}</span>
              {profileData.location && (
                <span className="text-slate-500 font-normal">
                  · <MapPin className="inline h-3 w-3" /> {profileData.location}
                </span>
              )}
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              {profileData.fullName}
            </h1>
            <p className="text-lg font-medium text-slate-800">{content.heroHeadline}</p>
            <p className="text-sm text-slate-600 leading-relaxed">{content.heroSubheadline}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href="#projects"
                style={{ backgroundColor: accent }}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                View Case Studies
              </a>
              <a
                href="#contact"
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Reach Out
              </a>
              {visibility.allowResumeDownload && onDownloadResume && (
                <button
                  type="button"
                  onClick={onDownloadResume}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800"
                >
                  <Download className="h-3.5 w-3.5" /> Resume
                </button>
              )}
            </div>
          </div>

          {theme.profileImageUrl && (
            <div className="h-32 w-32 shrink-0 overflow-hidden rounded-2xl border border-slate-200">
              <SafeImage
                src={theme.profileImageUrl}
                alt={profileData.fullName}
                className="h-full w-full object-cover"
                fallbackLabel={profileData.fullName}
              />
            </div>
          )}
        </header>

        <div className="mb-10 grid grid-cols-3 gap-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <p className="text-xs text-slate-500">Experience Roles</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {profileData.workExperience.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Product Case Studies</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {profileData.projects.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Core Capabilities</p>
            <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
              {profileData.technicalSkills.length || profileData.skills.length}
            </p>
          </div>
        </div>

        {visibility.showAvatarPresenter && portfolio.avatarPresenter && (
          <div className="pb-10">
            <PublicAvatarPresenter
              candidateName={profileData.fullName}
              candidateTitle={profileData.professionalTitle || portfolio.targetRole}
              profileImageUrl={theme.profileImageUrl}
              avatar={portfolio.avatarPresenter}
              slug={slug}
              portfolioContext={{
                title: portfolio.title,
                targetRole: portfolio.targetRole,
                fullName: profileData.fullName,
                professionalTitle: profileData.professionalTitle,
                location: profileData.location,
                summary: content.aboutBio || profileData.summary,
                skills:
                  profileData.technicalSkills.length > 0
                    ? profileData.technicalSkills
                    : profileData.skills,
                workExperience: profileData.workExperience,
                projects: profileData.projects,
                education: profileData.education,
                certifications: profileData.certifications,
              }}
              allowRecruiterAssistant={visibility.allowRecruiterAssistant}
              accentColor={accent}
              onTrackEvent={onTrackAvatarPlay}
            />
          </div>
        )}

        {theme.sectionOrder.map((secId) => renderSection(secId))}
        <CustomSectionsBlock
          sections={content.customSections}
          accent={accent}
          headingClass="text-lg font-bold text-slate-900"
        />
      </div>
    </div>
  );
}
