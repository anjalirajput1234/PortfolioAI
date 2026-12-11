import React, { useState } from 'react';
import {
  Download,
  ExternalLink,
  Github,
  Linkedin,
  Mail,
  Moon,
  Sun,
  Terminal,
} from 'lucide-react';
import type { PortfolioSectionId } from '../../types';
import { SafeImage } from '../ui/SafeImage';
import { CustomSectionsBlock } from './CustomSectionsBlock';
import { PublicAvatarPresenter } from './PublicAvatarPresenter';
import type { TemplateRenderProps } from './ModernProfessionalTemplate';

export function DeveloperPortfolioTemplate({
  portfolio,
  recruiterMode,
  onProjectClick,
  onDownloadResume,
  onTrackAvatarPlay,
  contactFormSlot,
  slug,
}: TemplateRenderProps) {
  const { profileData, content, theme, visibility } = portfolio;
  const [dark, setDark] = useState(theme.darkMode);
  const accent = theme.primaryColor || '#6366f1';
  const visible = new Set(theme.visibleSections);

  const bgMain = dark
    ? 'bg-slate-950 text-slate-100'
    : 'bg-slate-50 text-slate-900';
  const cardCls = dark
    ? 'border-slate-800 bg-slate-900 text-slate-100'
    : 'border-slate-200 bg-white text-slate-900';
  const borderSubtle = dark ? 'border-slate-800' : 'border-slate-200';
  const muted = dark ? 'text-slate-400' : 'text-slate-600';

  const renderSection = (sectionId: PortfolioSectionId) => {
    if (!visible.has(sectionId)) return null;

    switch (sectionId) {
      case 'skills': {
        const tech =
          profileData.technicalSkills.length > 0
            ? profileData.technicalSkills
            : profileData.skills;
        if (tech.length === 0) return null;
        return (
          <section key="skills" id="skills" className={`border-t py-12 ${borderSubtle}`}>
            <h2 className="font-code text-sm font-semibold tracking-tight">
              Technical Stack
            </h2>
            <p className={`mt-1 text-sm ${muted}`}>{content.skillsOverview}</p>
            <div className="mt-5 grid gap-2.5 sm:grid-cols-3 md:grid-cols-4">
              {tech.map((skill, idx) => (
                <div
                  key={`${skill}-${idx}`}
                  className={`rounded-lg border px-3 py-2 font-code text-xs ${cardCls}`}
                >
                  {skill}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'projects':
        if (profileData.projects.length === 0) return null;
        return (
          <section key="projects" id="projects" className={`border-t py-12 ${borderSubtle}`}>
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-code text-sm font-semibold tracking-tight">
                Engineering Projects
              </h2>
              <span className={`font-code text-xs tabular-nums ${muted}`}>
                {profileData.projects.length} repositories / builds
              </span>
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              {profileData.projects.map((proj) => (
                <article
                  key={proj.id}
                  className={`flex flex-col justify-between rounded-xl border p-5 ${cardCls}`}
                >
                  <div>
                    {proj.imageUrl && (
                      <div className={`mb-4 overflow-hidden rounded-lg border ${borderSubtle}`}>
                        <SafeImage
                          src={proj.imageUrl}
                          alt={proj.name}
                          className="aspect-video w-full object-cover"
                          fallbackLabel={proj.name}
                        />
                      </div>
                    )}
                    <div className={`flex items-center justify-between text-xs ${muted}`}>
                      <span className="font-code">{proj.role || 'Author'}</span>
                      <span className="font-code">
                        {proj.technologies.slice(0, 3).join(' · ')}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-semibold">{proj.name}</h3>
                    <p className={`mt-2 text-sm leading-relaxed ${muted}`}>
                      {content.projectHighlights?.[proj.id] || proj.description}
                    </p>
                  </div>
                  <div className={`mt-4 flex items-center gap-4 border-t pt-3 text-xs font-medium ${borderSubtle}`}>
                    {proj.githubUrl && (
                      <a
                        href={proj.githubUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => onProjectClick?.(proj.name)}
                        className="inline-flex items-center gap-1.5 hover:underline"
                      >
                        <Github className="h-3.5 w-3.5" /> Code
                      </a>
                    )}
                    {proj.liveUrl && (
                      <a
                        href={proj.liveUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => onProjectClick?.(proj.name)}
                        style={{ color: accent }}
                        className="inline-flex items-center gap-1.5 hover:underline"
                      >
                        Deployment <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        );

      case 'experience':
        if (profileData.workExperience.length === 0) return null;
        return (
          <section key="experience" id="experience" className={`border-t py-12 ${borderSubtle}`}>
            <h2 className="font-code text-sm font-semibold tracking-tight mb-6">
              Work Experience
            </h2>
            <div className="space-y-6">
              {profileData.workExperience.map((exp) => (
                <div key={exp.id} className={`rounded-xl border p-5 ${cardCls}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-base font-semibold">
                      {exp.position} · {exp.company}
                    </h3>
                    <span className={`font-code text-xs tabular-nums ${muted}`}>
                      {exp.startDate} – {exp.endDate || 'Present'}
                    </span>
                  </div>
                  <ul className={`mt-3 space-y-1.5 text-sm list-disc pl-4 ${muted}`}>
                    {(content.experienceHighlights?.[exp.id]?.length
                      ? content.experienceHighlights[exp.id]
                      : exp.description
                    ).map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        );

      case 'about':
        return (
          <section key="about" id="about" className={`border-t py-12 ${borderSubtle}`}>
            <h2 className="font-code text-sm font-semibold tracking-tight mb-3">
              Engineering Profile
            </h2>
            <p className={`whitespace-pre-line text-sm leading-relaxed max-w-3xl ${muted}`}>
              {content.aboutBio || profileData.summary}
            </p>
            {recruiterMode && content.recruiterSummary && (
              <p className={`mt-4 rounded-xl border p-4 text-sm ${cardCls}`}>
                {content.recruiterSummary}
              </p>
            )}
          </section>
        );

      case 'education':
        if (profileData.education.length === 0) return null;
        return (
          <section key="education" id="education" className={`border-t py-10 ${borderSubtle}`}>
            <h2 className="font-code text-sm font-semibold tracking-tight mb-4">
              Education
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {profileData.education.map((edu) => (
                <div key={edu.id} className={`rounded-xl border p-4 ${cardCls}`}>
                  <p className="text-sm font-semibold">
                    {edu.degree} {edu.fieldOfStudy}
                  </p>
                  <p className={`mt-1 text-xs ${muted}`}>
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
          <section key="certifications" className={`border-t py-10 ${borderSubtle}`}>
            <h2 className="font-code text-sm font-semibold tracking-tight mb-3">
              Certifications
            </h2>
            <ul className={`space-y-1.5 text-sm list-disc pl-4 ${muted}`}>
              {profileData.certifications.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </section>
        );

      case 'achievements':
        if (profileData.achievements.length === 0) return null;
        return (
          <section key="achievements" className={`border-t py-10 ${borderSubtle}`}>
            <h2 className="font-code text-sm font-semibold tracking-tight mb-3">
              Achievements
            </h2>
            <ul className={`space-y-1.5 text-sm list-disc pl-4 ${muted}`}>
              {profileData.achievements.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </section>
        );

      case 'contact':
        return (
          <section key="contact" id="contact" className={`border-t py-12 ${borderSubtle}`}>
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-5 space-y-3">
                <h2 className="font-code text-sm font-semibold tracking-tight">
                  Contact
                </h2>
                <p className={`text-sm ${muted}`}>
                  Send a direct engineering inquiry or connect on GitHub and LinkedIn.
                </p>
                <div className={`space-y-2 text-xs font-code ${muted}`}>
                  {visibility.showEmail && profileData.email && (
                    <p className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5" /> {profileData.email}
                    </p>
                  )}
                  {profileData.socialLinks.github && (
                    <a
                      href={profileData.socialLinks.github}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 hover:underline"
                    >
                      <Github className="h-3.5 w-3.5" /> GitHub
                    </a>
                  )}
                  {profileData.socialLinks.linkedin && (
                    <a
                      href={profileData.socialLinks.linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 hover:underline"
                    >
                      <Linkedin className="h-3.5 w-3.5" /> LinkedIn
                    </a>
                  )}
                </div>
              </div>
              <div className="md:col-span-7">{contactFormSlot}</div>
            </div>
          </section>
        );
    }
  };

  return (
    <div className={`min-h-full transition-colors ${bgMain}`}>
      <div className="mx-auto max-w-5xl px-6 py-10">
        {/* Top Utility Strip */}
        <div className="flex items-center justify-between pb-10">
          <div className="inline-flex items-center gap-2 font-code text-xs">
            <Terminal className="h-4 w-4" style={{ color: accent }} />
            <span>{profileData.fullName}</span>
          </div>
          <button
            type="button"
            onClick={() => setDark((d) => !d)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${cardCls}`}
          >
            {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {dark ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>

        {/* Hero */}
        <header className="flex flex-col gap-6 pb-12 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl space-y-3">
            <p className="font-code text-xs font-medium" style={{ color: accent }}>
              {profileData.professionalTitle || portfolio.targetRole}
              {profileData.location ? ` · ${profileData.location}` : ''}
            </p>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {content.heroHeadline}
            </h1>
            <p className={`text-sm leading-relaxed ${muted}`}>
              {content.heroSubheadline}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href="#projects"
                style={{ backgroundColor: accent }}
                className="rounded-lg px-4 py-2 text-xs font-medium text-white hover:opacity-90 whitespace-nowrap"
              >
                Inspect Projects
              </a>
              <a
                href="#contact"
                className={`rounded-lg border px-4 py-2 text-xs font-medium whitespace-nowrap ${cardCls}`}
              >
                Contact
              </a>
              {visibility.allowResumeDownload && onDownloadResume && (
                <button
                  type="button"
                  onClick={onDownloadResume}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-medium whitespace-nowrap ${cardCls}`}
                >
                  <Download className="h-3.5 w-3.5" /> Resume
                </button>
              )}
            </div>
          </div>

          {theme.profileImageUrl && (
            <div className={`h-28 w-28 shrink-0 overflow-hidden rounded-xl border ${borderSubtle}`}>
              <SafeImage
                src={theme.profileImageUrl}
                alt={profileData.fullName}
                className="h-full w-full object-cover"
                fallbackLabel={profileData.fullName}
              />
            </div>
          )}
        </header>

        {visibility.showAvatarPresenter && portfolio.avatarPresenter && (
          <div className="pb-10">
            <PublicAvatarPresenter
              candidateName={profileData.fullName}
              candidateTitle={
                profileData.professionalTitle || portfolio.targetRole
              }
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
              darkTheme={dark}
              accentColor={accent}
              onTrackEvent={onTrackAvatarPlay}
            />
          </div>
        )}

        {theme.sectionOrder.map((secId) => renderSection(secId))}
        <CustomSectionsBlock
          sections={content.customSections}
          dark={dark}
          accent={accent}
          headingClass="font-code text-sm font-semibold tracking-tight"
        />
      </div>
    </div>
  );
}
