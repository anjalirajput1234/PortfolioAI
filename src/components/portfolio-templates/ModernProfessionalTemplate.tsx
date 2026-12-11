import React from 'react';
import {
  Briefcase,
  Download,
  ExternalLink,
  Github,
  Globe,
  GraduationCap,
  Linkedin,
  Mail,
  MapPin,
} from 'lucide-react';
import type { PortfolioRecord, PortfolioSectionId } from '../../types';
import { SafeImage } from '../ui/SafeImage';
import { CustomSectionsBlock } from './CustomSectionsBlock';
import {
  PublicAvatarPresenter,
  type PublicAvatarData,
} from './PublicAvatarPresenter';

export type RenderablePortfolio = Omit<
  PortfolioRecord,
  'userId' | 'resumeId' | 'tone' | 'customDomainConfigured' | 'createdAt'
> & {
  userId?: string;
  resumeId?: string;
  tone?: PortfolioRecord['tone'];
  customDomainConfigured?: boolean;
  createdAt?: string;
  resumeDownloadUrl?: string;
  resumeFileName?: string;
  avatarPresenter?: PublicAvatarData | null;
};

export interface TemplateRenderProps {
  portfolio: RenderablePortfolio;
  recruiterMode: boolean;
  onProjectClick?: (projectName: string) => void;
  onDownloadResume?: () => void;
  onTrackAvatarPlay?: () => void;
  contactFormSlot: React.ReactNode;
  slug?: string;
}

export function ModernProfessionalTemplate({
  portfolio,
  recruiterMode,
  onProjectClick,
  onDownloadResume,
  onTrackAvatarPlay,
  contactFormSlot,
  slug,
}: TemplateRenderProps) {
  const { profileData, content, theme, visibility } = portfolio;
  const accent = theme.primaryColor || '#4338ca';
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
          <section
            key="about"
            id="about"
            className="border-t border-slate-200 py-12"
          >
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-4">
                <h2 className={`text-lg font-semibold text-slate-900 ${fontClass}`}>
                  About
                </h2>
                {profileData.languages.length > 0 && (
                  <p className="mt-2 text-xs text-slate-500">
                    Languages: {profileData.languages.join(' · ')}
                  </p>
                )}
              </div>
              <div className="md:col-span-8 space-y-4">
                <p className="whitespace-pre-line text-base leading-relaxed text-slate-700">
                  {content.aboutBio || profileData.summary}
                </p>
                {recruiterMode && content.recruiterSummary && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-semibold text-slate-700">
                      Recruiter Brief
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-700">
                      {content.recruiterSummary}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>
        );

      case 'skills': {
        const allTech =
          profileData.technicalSkills.length > 0
            ? profileData.technicalSkills
            : profileData.skills;
        if (allTech.length === 0 && profileData.softSkills.length === 0) {
          return null;
        }
        return (
          <section
            key="skills"
            id="skills"
            className="border-t border-slate-200 py-12"
          >
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-4">
                <h2 className={`text-lg font-semibold text-slate-900 ${fontClass}`}>
                  Capabilities &amp; Skills
                </h2>
                {content.skillsOverview && (
                  <p className="mt-2 text-sm text-slate-600">
                    {content.skillsOverview}
                  </p>
                )}
              </div>
              <div className="md:col-span-8 grid gap-6 sm:grid-cols-2">
                {allTech.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500">
                      Technical &amp; Core
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {allTech.map((skill, idx) => (
                        <span
                          key={`${skill}-${idx}`}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {profileData.softSkills.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-slate-500">
                      Leadership &amp; Collaboration
                    </h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {profileData.softSkills.map((skill, idx) => (
                        <span
                          key={`${skill}-${idx}`}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      }

      case 'experience':
        if (profileData.workExperience.length === 0) return null;
        return (
          <section
            key="experience"
            id="experience"
            className="border-t border-slate-200 py-12"
          >
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-4">
                <h2 className={`text-lg font-semibold text-slate-900 ${fontClass}`}>
                  Experience
                </h2>
              </div>
              <div className="md:col-span-8 space-y-8">
                {profileData.workExperience.map((exp) => {
                  const bullets =
                    content.experienceHighlights?.[exp.id]?.length > 0
                      ? content.experienceHighlights[exp.id]
                      : exp.description;
                  return (
                    <article key={exp.id} className="space-y-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-base font-semibold text-slate-900">
                          {exp.position} · {exp.company}
                        </h3>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {exp.startDate} – {exp.endDate || 'Present'}
                        </span>
                      </div>
                      {bullets.length > 0 && (
                        <ul className="space-y-1.5 text-sm leading-relaxed text-slate-700 list-disc pl-4">
                          {bullets.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      )}
                      {exp.achievements.length > 0 && (
                        <ul className="space-y-1 text-sm text-slate-700 list-disc pl-4">
                          {exp.achievements.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        );

      case 'projects':
        if (profileData.projects.length === 0) return null;
        return (
          <section
            key="projects"
            id="projects"
            className="border-t border-slate-200 py-12"
          >
            <div className="flex items-baseline justify-between mb-6">
              <h2 className={`text-lg font-semibold text-slate-900 ${fontClass}`}>
                Selected Projects
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {profileData.projects.length} featured
              </span>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              {profileData.projects.map((proj) => {
                const desc =
                  content.projectHighlights?.[proj.id] || proj.description;
                return (
                  <article
                    key={proj.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6"
                  >
                    <div>
                      {proj.imageUrl && (
                        <div className="mb-4 overflow-hidden rounded-xl border border-slate-100">
                          <SafeImage
                            src={proj.imageUrl}
                            alt={proj.name}
                            className="aspect-video w-full object-cover"
                            fallbackLabel={proj.name}
                          />
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>{proj.role || 'Contributor'}</span>
                        <span>{proj.technologies.slice(0, 3).join(' · ')}</span>
                      </div>
                      <h3 className="mt-2 text-base font-semibold text-slate-900">
                        {proj.name}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {desc}
                      </p>
                    </div>
                    <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 text-xs font-medium">
                      {proj.liveUrl && (
                        <a
                          href={proj.liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => onProjectClick?.(proj.name)}
                          style={{ color: accent }}
                          className="inline-flex items-center gap-1 hover:underline"
                        >
                          Live Demo <ExternalLink className="h-3 w-3" />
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
                          <Github className="h-3.5 w-3.5" /> Repository
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );

      case 'education':
        if (profileData.education.length === 0) return null;
        return (
          <section
            key="education"
            id="education"
            className="border-t border-slate-200 py-12"
          >
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-4">
                <h2 className={`text-lg font-semibold text-slate-900 ${fontClass}`}>
                  Education
                </h2>
              </div>
              <div className="md:col-span-8 space-y-5">
                {profileData.education.map((edu) => (
                  <div
                    key={edu.id}
                    className="flex flex-wrap items-baseline justify-between gap-2"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {edu.degree}
                        {edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ''}
                      </h3>
                      <p className="text-sm text-slate-600">
                        {edu.institution}
                        {edu.grade ? ` · ${edu.grade}` : ''}
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {edu.startDate} – {edu.endDate}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        );

      case 'certifications':
        if (profileData.certifications.length === 0) return null;
        return (
          <section
            key="certifications"
            id="certifications"
            className="border-t border-slate-200 py-10"
          >
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-4">
                <h2 className={`text-lg font-semibold text-slate-900 ${fontClass}`}>
                  Certifications
                </h2>
              </div>
              <ul className="md:col-span-8 space-y-2 text-sm text-slate-700 list-disc pl-4">
                {profileData.certifications.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          </section>
        );

      case 'achievements':
        if (profileData.achievements.length === 0) return null;
        return (
          <section
            key="achievements"
            id="achievements"
            className="border-t border-slate-200 py-10"
          >
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-4">
                <h2 className={`text-lg font-semibold text-slate-900 ${fontClass}`}>
                  Recognition &amp; Achievements
                </h2>
              </div>
              <ul className="md:col-span-8 space-y-2 text-sm text-slate-700 list-disc pl-4">
                {profileData.achievements.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          </section>
        );

      case 'contact':
        return (
          <section
            key="contact"
            id="contact"
            className="border-t border-slate-200 py-12"
          >
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-5 space-y-4">
                <h2 className={`text-lg font-semibold text-slate-900 ${fontClass}`}>
                  Get in Touch
                </h2>
                <p className="text-sm leading-relaxed text-slate-600">
                  Reach out directly regarding roles, engineering advisory, or technical collaboration.
                </p>
                <div className="space-y-2 text-sm text-slate-700">
                  {visibility.showEmail && profileData.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4 text-slate-400" />
                      <a
                        href={`mailto:${profileData.email}`}
                        className="hover:underline"
                      >
                        {profileData.email}
                      </a>
                    </div>
                  )}
                  {profileData.socialLinks.linkedin && (
                    <div className="flex items-center gap-2">
                      <Linkedin className="h-4 w-4 text-slate-400" />
                      <a
                        href={profileData.socialLinks.linkedin}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:underline"
                      >
                        LinkedIn Profile
                      </a>
                    </div>
                  )}
                  {profileData.socialLinks.github && (
                    <div className="flex items-center gap-2">
                      <Github className="h-4 w-4 text-slate-400" />
                      <a
                        href={profileData.socialLinks.github}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:underline"
                      >
                        GitHub Profile
                      </a>
                    </div>
                  )}
                  {profileData.socialLinks.portfolio && (
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4 text-slate-400" />
                      <a
                        href={profileData.socialLinks.portfolio}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:underline"
                      >
                        Personal Site
                      </a>
                    </div>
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
    <div
      className={`min-h-full ${
        theme.backgroundStyle === 'tinted' ? 'bg-slate-50' : 'bg-white'
      } text-slate-900`}
    >
      <div className="mx-auto max-w-5xl px-6 py-12">
        {/* Hero */}
        <header className="flex flex-col gap-8 pb-12 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span style={{ color: accent }}>
                {profileData.professionalTitle || portfolio.targetRole}
              </span>
              {profileData.location && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {profileData.location}
                  </span>
                </>
              )}
            </div>
            <h1
              className={`text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl ${fontClass}`}
            >
              {profileData.fullName}
            </h1>
            <p className="text-lg font-medium text-slate-800">
              {content.heroHeadline}
            </p>
            <p className="text-sm leading-relaxed text-slate-600">
              {content.heroSubheadline}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {profileData.projects.length > 0 && (
                <a
                  href="#projects"
                  style={{ backgroundColor: accent }}
                  className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-white hover:opacity-90 whitespace-nowrap"
                >
                  <Briefcase className="h-4 w-4" />
                  View Projects
                </a>
              )}
              <a
                href="#contact"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
              >
                Contact Me
              </a>
              {visibility.allowResumeDownload && onDownloadResume && (
                <button
                  type="button"
                  onClick={onDownloadResume}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  Download Resume
                </button>
              )}
            </div>
          </div>

          {theme.profileImageUrl && (
            <div className="h-36 w-36 shrink-0 overflow-hidden rounded-2xl border border-slate-200 sm:h-44 sm:w-44">
              <SafeImage
                src={theme.profileImageUrl}
                alt={profileData.fullName}
                className="h-full w-full object-cover"
                fallbackLabel={profileData.fullName}
              />
            </div>
          )}
        </header>

        {/* AI Avatar Presenter */}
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
              accentColor={accent}
              onTrackEvent={onTrackAvatarPlay}
            />
          </div>
        )}

        {/* Quick Recruiter Strip when Recruiter Mode is active */}
        {recruiterMode && (
          <div className="mb-10 grid grid-cols-2 gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-5 sm:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Experience</p>
              <p className="mt-1 text-base font-semibold text-slate-900 tabular-nums">
                {profileData.workExperience.length} Roles
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Featured Projects</p>
              <p className="mt-1 text-base font-semibold text-slate-900 tabular-nums">
                {profileData.projects.length} Shipped
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Verified Skills</p>
              <p className="mt-1 text-base font-semibold text-slate-900 tabular-nums">
                {profileData.technicalSkills.length || profileData.skills.length} Listed
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Education</p>
              <p className="mt-1 text-sm font-semibold text-slate-900 truncate">
                <GraduationCap className="mr-1 inline h-4 w-4 text-slate-400" />
                {profileData.education[0]?.degree || 'Listed below'}
              </p>
            </div>
          </div>
        )}

        {/* Ordered Sections */}
        {theme.sectionOrder.map((secId) => renderSection(secId))}
        <CustomSectionsBlock
          sections={content.customSections}
          accent={accent}
          headingClass={`text-lg font-semibold text-slate-900 ${fontClass}`}
        />
      </div>
    </div>
  );
}
