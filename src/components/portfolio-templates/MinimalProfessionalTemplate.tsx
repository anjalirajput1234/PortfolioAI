import React from 'react';
import {
  Download,
  ExternalLink,
  Github,
  Globe,
  Linkedin,
  Mail,
  MapPin,
} from 'lucide-react';
import type { PortfolioSectionId } from '../../types';
import { SafeImage } from '../ui/SafeImage';
import { CustomSectionsBlock } from './CustomSectionsBlock';
import type { TemplateRenderProps } from './ModernProfessionalTemplate';
import { PublicAvatarPresenter } from './PublicAvatarPresenter';

export function MinimalProfessionalTemplate({
  portfolio,
  recruiterMode,
  onProjectClick,
  onDownloadResume,
  onTrackAvatarPlay,
  contactFormSlot,
  slug,
}: TemplateRenderProps) {
  const { profileData, content, theme, visibility } = portfolio;
  const accent = theme.primaryColor || '#18181b';
  const visible = new Set(theme.visibleSections);
  const fontClass =
    theme.fontPairing === 'editorial'
      ? 'font-editorial'
      : theme.fontPairing === 'technical'
      ? 'font-code'
      : 'font-display';

  const renderSection = (sectionId: PortfolioSectionId) => {
    if (!visible.has(sectionId)) return null;

    switch (sectionId) {
      case 'about':
        return (
          <section key="about" id="about" className="border-t border-zinc-200 py-10">
            <h2 className={`text-xs font-semibold uppercase tracking-widest text-zinc-400 ${fontClass}`}>
              Overview
            </h2>
            <p className="mt-4 max-w-2xl whitespace-pre-line text-base leading-relaxed text-zinc-700">
              {content.aboutBio || profileData.summary}
            </p>
            {recruiterMode && content.recruiterSummary && (
              <p className="mt-4 border-l-2 border-zinc-900 pl-4 text-sm text-zinc-600">
                {content.recruiterSummary}
              </p>
            )}
          </section>
        );

      case 'skills': {
        const list =
          profileData.technicalSkills.length > 0
            ? profileData.technicalSkills
            : profileData.skills;
        if (list.length === 0 && profileData.softSkills.length === 0) return null;
        return (
          <section key="skills" id="skills" className="border-t border-zinc-200 py-10">
            <h2 className={`text-xs font-semibold uppercase tracking-widest text-zinc-400 ${fontClass}`}>
              Core Competencies
            </h2>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-800">
              {[...list, ...profileData.softSkills].map((skill, idx) => (
                <span key={`${skill}-${idx}`} className="border-b border-zinc-200 pb-0.5">
                  {skill}
                </span>
              ))}
            </div>
          </section>
        );
      }

      case 'experience':
        if (profileData.workExperience.length === 0) return null;
        return (
          <section key="experience" id="experience" className="border-t border-zinc-200 py-10">
            <h2 className={`text-xs font-semibold uppercase tracking-widest text-zinc-400 mb-6 ${fontClass}`}>
              Experience
            </h2>
            <div className="space-y-8">
              {profileData.workExperience.map((exp) => {
                const bullets =
                  content.experienceHighlights?.[exp.id]?.length > 0
                    ? content.experienceHighlights[exp.id]
                    : exp.description;
                return (
                  <article key={exp.id} className="grid gap-2 md:grid-cols-12">
                    <div className="md:col-span-4">
                      <p className="text-sm font-semibold text-zinc-950">{exp.company}</p>
                      <p className="text-xs text-zinc-500 tabular-nums">
                        {exp.startDate} – {exp.endDate || 'Present'}
                      </p>
                    </div>
                    <div className="md:col-span-8">
                      <h3 className="text-sm font-semibold text-zinc-900">{exp.position}</h3>
                      <ul className="mt-2 space-y-1.5 text-sm text-zinc-600 list-disc pl-4">
                        {bullets.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );

      case 'projects':
        if (profileData.projects.length === 0) return null;
        return (
          <section key="projects" id="projects" className="border-t border-zinc-200 py-10">
            <h2 className={`text-xs font-semibold uppercase tracking-widest text-zinc-400 mb-6 ${fontClass}`}>
              Selected Work
            </h2>
            <div className="space-y-6">
              {profileData.projects.map((proj) => (
                <article
                  key={proj.id}
                  className="flex flex-col gap-3 border-b border-zinc-100 pb-6 last:border-b-0 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="max-w-xl space-y-1.5">
                    <h3 className="text-base font-semibold text-zinc-950">{proj.name}</h3>
                    <p className="text-sm text-zinc-600 leading-relaxed">
                      {content.projectHighlights?.[proj.id] || proj.description}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {proj.technologies.join(' · ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4 text-xs font-medium">
                    {proj.liveUrl && (
                      <a
                        href={proj.liveUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => onProjectClick?.(proj.name)}
                        style={{ color: accent }}
                        className="inline-flex items-center gap-1 hover:underline"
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
                        className="inline-flex items-center gap-1 text-zinc-700 hover:underline"
                      >
                        <Github className="h-3.5 w-3.5" /> Code
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </section>
        );

      case 'education':
        if (profileData.education.length === 0) return null;
        return (
          <section key="education" id="education" className="border-t border-zinc-200 py-10">
            <h2 className={`text-xs font-semibold uppercase tracking-widest text-zinc-400 mb-4 ${fontClass}`}>
              Education
            </h2>
            <div className="space-y-3">
              {profileData.education.map((edu) => (
                <div key={edu.id} className="flex flex-wrap justify-between gap-2 text-sm">
                  <div>
                    <span className="font-semibold text-zinc-900">
                      {edu.degree} {edu.fieldOfStudy}
                    </span>{' '}
                    <span className="text-zinc-600">— {edu.institution}</span>
                  </div>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {edu.startDate} – {edu.endDate}
                  </span>
                </div>
              ))}
            </div>
          </section>
        );

      case 'certifications':
        if (profileData.certifications.length === 0) return null;
        return (
          <section key="certifications" className="border-t border-zinc-200 py-8">
            <h2 className={`text-xs font-semibold uppercase tracking-widest text-zinc-400 mb-3 ${fontClass}`}>
              Credentials
            </h2>
            <p className="text-sm text-zinc-700">{profileData.certifications.join(' · ')}</p>
          </section>
        );

      case 'achievements':
        if (profileData.achievements.length === 0) return null;
        return (
          <section key="achievements" className="border-t border-zinc-200 py-8">
            <h2 className={`text-xs font-semibold uppercase tracking-widest text-zinc-400 mb-3 ${fontClass}`}>
              Recognition
            </h2>
            <ul className="space-y-1 text-sm text-zinc-700 list-disc pl-4">
              {profileData.achievements.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </section>
        );

      case 'contact':
        return (
          <section key="contact" id="contact" className="border-t border-zinc-200 py-10">
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-5 space-y-3">
                <h2 className={`text-xs font-semibold uppercase tracking-widest text-zinc-400 ${fontClass}`}>
                  Contact
                </h2>
                <p className="text-sm text-zinc-600">
                  Direct inquiries, executive advisory, and role conversations.
                </p>
                <div className="space-y-1.5 text-sm text-zinc-700">
                  {visibility.showEmail && profileData.email && (
                    <p className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 text-zinc-400" /> {profileData.email}
                    </p>
                  )}
                  {profileData.socialLinks.linkedin && (
                    <a
                      href={profileData.socialLinks.linkedin}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 hover:underline"
                    >
                      <Linkedin className="h-3.5 w-3.5 text-zinc-400" /> LinkedIn
                    </a>
                  )}
                  {profileData.socialLinks.github && (
                    <a
                      href={profileData.socialLinks.github}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 hover:underline"
                    >
                      <Github className="h-3.5 w-3.5 text-zinc-400" /> GitHub
                    </a>
                  )}
                  {profileData.socialLinks.portfolio && (
                    <a
                      href={profileData.socialLinks.portfolio}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-2 hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5 text-zinc-400" /> Website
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
    <div className="min-h-full bg-white text-zinc-900">
      <div className="mx-auto max-w-4xl px-6 py-14">
        <header className="flex flex-col gap-6 pb-12 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3 max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-widest text-zinc-500">
              {profileData.professionalTitle || portfolio.targetRole}
              {profileData.location && (
                <>
                  {' · '}
                  <MapPin className="inline h-3 w-3" /> {profileData.location}
                </>
              )}
            </p>
            <h1 className={`text-4xl font-semibold tracking-tight text-zinc-950 ${fontClass}`}>
              {profileData.fullName}
            </h1>
            <p className="text-base text-zinc-700">{content.heroHeadline}</p>
            <p className="text-sm text-zinc-500 leading-relaxed">{content.heroSubheadline}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href="#contact"
                style={{ backgroundColor: accent }}
                className="rounded-lg px-4 py-2 text-xs font-medium text-white hover:opacity-90"
              >
                Get in Touch
              </a>
              {visibility.allowResumeDownload && onDownloadResume && (
                <button
                  type="button"
                  onClick={onDownloadResume}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
                >
                  <Download className="h-3.5 w-3.5" /> Resume
                </button>
              )}
            </div>
          </div>
          {theme.profileImageUrl && (
            <div className="h-28 w-28 shrink-0 overflow-hidden rounded-full border border-zinc-200">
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
          headingClass={`text-xs font-semibold uppercase tracking-widest text-zinc-400 ${fontClass}`}
        />
      </div>
    </div>
  );
}
