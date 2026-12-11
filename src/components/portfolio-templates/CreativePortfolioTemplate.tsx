import React from 'react';
import { ArrowUpRight, Download, Github, Mail, MapPin } from 'lucide-react';
import type { PortfolioSectionId } from '../../types';
import { SafeImage } from '../ui/SafeImage';
import { CustomSectionsBlock } from './CustomSectionsBlock';
import { PublicAvatarPresenter } from './PublicAvatarPresenter';
import type { TemplateRenderProps } from './ModernProfessionalTemplate';

export function CreativePortfolioTemplate({
  portfolio,
  recruiterMode,
  onProjectClick,
  onDownloadResume,
  onTrackAvatarPlay,
  contactFormSlot,
  slug,
}: TemplateRenderProps) {
  const { profileData, content, theme, visibility } = portfolio;
  const accent = theme.primaryColor || '#0f172a';
  const visible = new Set(theme.visibleSections);

  const renderSection = (sectionId: PortfolioSectionId) => {
    if (!visible.has(sectionId)) return null;

    switch (sectionId) {
      case 'projects':
        if (profileData.projects.length === 0) return null;
        return (
          <section key="projects" id="projects" className="py-14 border-t border-stone-200">
            <div className="flex items-baseline justify-between mb-8">
              <h2 className="font-editorial text-2xl font-semibold tracking-tight text-stone-950">
                Selected Works
              </h2>
              <span className="text-xs text-stone-500 tabular-nums">
                {profileData.projects.length} Case Studies
              </span>
            </div>
            <div className="grid gap-8 md:grid-cols-2">
              {profileData.projects.map((proj, idx) => {
                const desc =
                  content.projectHighlights?.[proj.id] || proj.description;
                const fallbackImg =
                  idx % 2 === 0
                    ? '/src/assets/images/project_showcase_design_1795446454833.jpg'
                    : '/src/assets/images/project_showcase_fintech_1795446454695.jpg';
                return (
                  <article
                    key={proj.id}
                    className={`group flex flex-col justify-between overflow-hidden rounded-2xl border border-stone-200 bg-white ${
                      idx === 0 && profileData.projects.length > 2
                        ? 'md:col-span-2'
                        : ''
                    }`}
                  >
                    <div className="overflow-hidden border-b border-stone-100">
                      <SafeImage
                        src={proj.imageUrl || fallbackImg}
                        alt={proj.name}
                        className="aspect-[16/10] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        fallbackLabel={proj.name}
                      />
                    </div>
                    <div className="p-6 space-y-3">
                      <div className="flex items-center justify-between text-xs text-stone-500">
                        <span>{proj.role || 'Lead'}</span>
                        <span>{proj.technologies.slice(0, 4).join(' · ')}</span>
                      </div>
                      <h3 className="font-editorial text-xl font-semibold text-stone-950">
                        {proj.name}
                      </h3>
                      <p className="text-sm leading-relaxed text-stone-600">
                        {desc}
                      </p>
                      <div className="flex items-center gap-5 pt-2 text-xs font-medium">
                        {proj.liveUrl && (
                          <a
                            href={proj.liveUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => onProjectClick?.(proj.name)}
                            style={{ color: accent }}
                            className="inline-flex items-center gap-1 hover:underline"
                          >
                            View Case Study <ArrowUpRight className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {proj.githubUrl && (
                          <a
                            href={proj.githubUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={() => onProjectClick?.(proj.name)}
                            className="inline-flex items-center gap-1 text-stone-700 hover:underline"
                          >
                            <Github className="h-3.5 w-3.5" /> Source
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );

      case 'about':
        return (
          <section key="about" id="about" className="py-14 border-t border-stone-200">
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-4">
                <h2 className="font-editorial text-2xl font-semibold text-stone-950">
                  Practice &amp; Approach
                </h2>
              </div>
              <div className="md:col-span-8 space-y-4">
                <p className="whitespace-pre-line text-base leading-relaxed text-stone-700">
                  {content.aboutBio || profileData.summary}
                </p>
                {recruiterMode && content.recruiterSummary && (
                  <p className="rounded-xl border border-stone-200 bg-white p-4 text-sm text-stone-700">
                    {content.recruiterSummary}
                  </p>
                )}
              </div>
            </div>
          </section>
        );

      case 'skills': {
        const list =
          profileData.technicalSkills.length > 0
            ? profileData.technicalSkills
            : profileData.skills;
        if (list.length === 0) return null;
        return (
          <section key="skills" id="skills" className="py-14 border-t border-stone-200">
            <h2 className="font-editorial text-2xl font-semibold text-stone-950 mb-6">
              Disciplines &amp; Tooling
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
              {list.map((skill, idx) => (
                <div
                  key={`${skill}-${idx}`}
                  className="rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm font-medium text-stone-800"
                >
                  {skill}
                </div>
              ))}
            </div>
          </section>
        );
      }

      case 'experience':
        if (profileData.workExperience.length === 0) return null;
        return (
          <section key="experience" id="experience" className="py-14 border-t border-stone-200">
            <h2 className="font-editorial text-2xl font-semibold text-stone-950 mb-8">
              Career Chronology
            </h2>
            <div className="space-y-8">
              {profileData.workExperience.map((exp) => (
                <div
                  key={exp.id}
                  className="grid gap-4 border-b border-stone-200/70 pb-6 last:border-b-0 md:grid-cols-12"
                >
                  <div className="md:col-span-4">
                    <p className="text-sm font-semibold text-stone-950">
                      {exp.company}
                    </p>
                    <p className="text-xs text-stone-500 tabular-nums">
                      {exp.startDate} – {exp.endDate || 'Present'}
                    </p>
                  </div>
                  <div className="md:col-span-8 space-y-2">
                    <h3 className="text-base font-semibold text-stone-900">
                      {exp.position}
                    </h3>
                    <ul className="space-y-1.5 text-sm text-stone-700 list-disc pl-4">
                      {(content.experienceHighlights?.[exp.id]?.length
                        ? content.experienceHighlights[exp.id]
                        : exp.description
                      ).map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </div>
          </section>
        );

      case 'education':
        if (profileData.education.length === 0) return null;
        return (
          <section key="education" id="education" className="py-12 border-t border-stone-200">
            <h2 className="font-editorial text-xl font-semibold text-stone-950 mb-5">
              Education
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {profileData.education.map((edu) => (
                <div
                  key={edu.id}
                  className="rounded-xl border border-stone-200 bg-white p-4"
                >
                  <p className="text-sm font-semibold text-stone-900">
                    {edu.degree} {edu.fieldOfStudy}
                  </p>
                  <p className="text-xs text-stone-600 mt-1">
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
          <section key="certifications" className="py-10 border-t border-stone-200">
            <h2 className="font-editorial text-xl font-semibold text-stone-950 mb-4">
              Certifications
            </h2>
            <p className="text-sm text-stone-700">
              {profileData.certifications.join(' · ')}
            </p>
          </section>
        );

      case 'achievements':
        if (profileData.achievements.length === 0) return null;
        return (
          <section key="achievements" className="py-10 border-t border-stone-200">
            <h2 className="font-editorial text-xl font-semibold text-stone-950 mb-4">
              Honors &amp; Talks
            </h2>
            <ul className="space-y-1.5 text-sm text-stone-700 list-disc pl-4">
              {profileData.achievements.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </section>
        );

      case 'contact':
        return (
          <section key="contact" id="contact" className="py-14 border-t border-stone-200">
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-5 space-y-3">
                <h2 className="font-editorial text-2xl font-semibold text-stone-950">
                  Commission or Hire
                </h2>
                <p className="text-sm text-stone-600">
                  Available for select collaborations, advisory, and full-time roles.
                </p>
                {visibility.showEmail && profileData.email && (
                  <p className="text-sm text-stone-800 inline-flex items-center gap-2">
                    <Mail className="h-4 w-4 text-stone-500" />
                    {profileData.email}
                  </p>
                )}
              </div>
              <div className="md:col-span-7">{contactFormSlot}</div>
            </div>
          </section>
        );
    }
  };

  return (
    <div className="min-h-full bg-stone-50 text-stone-900">
      <div className="mx-auto max-w-5xl px-6 py-14">
        <header className="grid gap-10 pb-14 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-xs font-medium text-stone-500">
              {profileData.professionalTitle || portfolio.targetRole}
              {profileData.location && (
                <>
                  {' '}
                  · <MapPin className="inline h-3 w-3" /> {profileData.location}
                </>
              )}
            </p>
            <h1 className="font-editorial text-4xl font-semibold tracking-tight text-stone-950 sm:text-5xl">
              {profileData.fullName}
            </h1>
            <p className="text-xl leading-snug text-stone-800">
              {content.heroHeadline}
            </p>
            <p className="text-sm leading-relaxed text-stone-600">
              {content.heroSubheadline}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href="#projects"
                style={{ backgroundColor: accent }}
                className="rounded-lg px-5 py-2.5 text-sm font-medium text-white hover:opacity-90 whitespace-nowrap"
              >
                Explore Works
              </a>
              <a
                href="#contact"
                className="rounded-lg border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-100 whitespace-nowrap"
              >
                Start a Conversation
              </a>
              {visibility.allowResumeDownload && onDownloadResume && (
                <button
                  type="button"
                  onClick={onDownloadResume}
                  className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-100 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" /> Resume
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
              <SafeImage
                src={
                  theme.profileImageUrl ||
                  '/src/assets/images/project_showcase_design_1795446454833.jpg'
                }
                alt={profileData.fullName}
                className="aspect-[4/3] w-full object-cover"
                fallbackLabel={profileData.fullName}
              />
            </div>
          </div>
        </header>

        {visibility.showAvatarPresenter && portfolio.avatarPresenter && (
          <div className="pb-12">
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

        {theme.sectionOrder.map((secId) => renderSection(secId))}
        <CustomSectionsBlock
          sections={content.customSections}
          accent={accent}
          headingClass="font-editorial text-2xl font-semibold text-stone-950"
        />
      </div>
    </div>
  );
}
