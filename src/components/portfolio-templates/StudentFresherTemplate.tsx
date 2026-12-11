import React from 'react';
import {
  Award,
  Download,
  ExternalLink,
  Github,
  GraduationCap,
  Linkedin,
  Mail,
  MapPin,
} from 'lucide-react';
import type { PortfolioSectionId } from '../../types';
import { SafeImage } from '../ui/SafeImage';
import { CustomSectionsBlock } from './CustomSectionsBlock';
import type { TemplateRenderProps } from './ModernProfessionalTemplate';
import { PublicAvatarPresenter } from './PublicAvatarPresenter';

export function StudentFresherTemplate({
  portfolio,
  recruiterMode,
  onProjectClick,
  onDownloadResume,
  onTrackAvatarPlay,
  contactFormSlot,
  slug,
}: TemplateRenderProps) {
  const { profileData, content, theme, visibility } = portfolio;
  const accent = theme.primaryColor || '#0d9488';
  const visible = new Set(theme.visibleSections);

  const renderSection = (sectionId: PortfolioSectionId) => {
    if (!visible.has(sectionId)) return null;

    switch (sectionId) {
      case 'about':
        return (
          <section key="about" id="about" className="border-t border-teal-100 py-10">
            <h2 className="text-lg font-bold text-slate-900">About Me</h2>
            <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {content.aboutBio || profileData.summary}
            </p>
            {recruiterMode && content.recruiterSummary && (
              <p className="mt-4 rounded-xl border border-teal-200 bg-white p-4 text-sm text-slate-700">
                {content.recruiterSummary}
              </p>
            )}
          </section>
        );

      case 'education':
        if (profileData.education.length === 0) return null;
        return (
          <section key="education" id="education" className="border-t border-teal-100 py-10">
            <div className="flex items-center gap-2 mb-5">
              <GraduationCap className="h-5 w-5" style={{ color: accent }} />
              <h2 className="text-lg font-bold text-slate-900">Education & Coursework</h2>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {profileData.education.map((edu) => (
                <div key={edu.id} className="rounded-2xl border border-teal-100 bg-white p-5">
                  <p className="text-sm font-bold text-slate-900">
                    {edu.degree}
                    {edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ''}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{edu.institution}</p>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {edu.startDate} – {edu.endDate}
                    </span>
                    {edu.grade && <span className="font-semibold text-teal-700">{edu.grade}</span>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        );

      case 'projects':
        if (profileData.projects.length === 0) return null;
        return (
          <section key="projects" id="projects" className="border-t border-teal-100 py-10">
            <h2 className="text-lg font-bold text-slate-900 mb-5">
              Featured Academic & Personal Projects
            </h2>
            <div className="grid gap-5 md:grid-cols-2">
              {profileData.projects.map((proj) => (
                <article
                  key={proj.id}
                  className="flex flex-col justify-between rounded-2xl border border-teal-100 bg-white p-5"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{proj.role || 'Builder'}</span>
                      <span>{proj.technologies.slice(0, 3).join(' · ')}</span>
                    </div>
                    <h3 className="mt-2 text-base font-bold text-slate-900">{proj.name}</h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                      {content.projectHighlights?.[proj.id] || proj.description}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-3 text-xs font-semibold">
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
                        <Github className="h-3.5 w-3.5" /> GitHub
                      </a>
                    )}
                  </div>
                </article>
              ))}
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
          <section key="skills" id="skills" className="border-t border-teal-100 py-10">
            <h2 className="text-lg font-bold text-slate-900 mb-4">Technical & Core Skills</h2>
            <div className="flex flex-wrap gap-2">
              {list.map((skill, i) => (
                <span
                  key={i}
                  className="rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
                >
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
          <section key="experience" id="experience" className="border-t border-teal-100 py-10">
            <h2 className="text-lg font-bold text-slate-900 mb-5">
              Internships & Practical Experience
            </h2>
            <div className="space-y-4">
              {profileData.workExperience.map((exp) => (
                <div key={exp.id} className="rounded-2xl border border-teal-100 bg-white p-5">
                  <div className="flex flex-wrap justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {exp.position} · {exp.company}
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {exp.startDate} – {exp.endDate || 'Present'}
                    </span>
                  </div>
                  <ul className="mt-2.5 space-y-1.5 text-sm text-slate-600 list-disc pl-4">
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

      case 'certifications':
        if (profileData.certifications.length === 0) return null;
        return (
          <section key="certifications" className="border-t border-teal-100 py-8">
            <h2 className="text-lg font-bold text-slate-900 mb-3">Certifications</h2>
            <div className="flex flex-wrap gap-2">
              {profileData.certifications.map((c, i) => (
                <span
                  key={i}
                  className="rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  {c}
                </span>
              ))}
            </div>
          </section>
        );

      case 'achievements':
        if (profileData.achievements.length === 0) return null;
        return (
          <section key="achievements" className="border-t border-teal-100 py-8">
            <div className="flex items-center gap-2 mb-3">
              <Award className="h-4 w-4" style={{ color: accent }} />
              <h2 className="text-lg font-bold text-slate-900">Hackathons & Achievements</h2>
            </div>
            <ul className="space-y-1.5 text-sm text-slate-700 list-disc pl-4">
              {profileData.achievements.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </section>
        );

      case 'contact':
        return (
          <section key="contact" id="contact" className="border-t border-teal-100 py-10">
            <div className="grid gap-8 md:grid-cols-12">
              <div className="md:col-span-5 space-y-3">
                <h2 className="text-lg font-bold text-slate-900">Contact & Links</h2>
                <p className="text-sm text-slate-600">
                  Seeking internships, graduate roles, and collaborative engineering projects.
                </p>
                {visibility.showEmail && profileData.email && (
                  <p className="flex items-center gap-2 text-sm text-slate-700">
                    <Mail className="h-4 w-4 text-slate-400" /> {profileData.email}
                  </p>
                )}
                {profileData.socialLinks.github && (
                  <a
                    href={profileData.socialLinks.github}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2 text-sm text-slate-700 hover:underline"
                  >
                    <Github className="h-4 w-4 text-slate-400" /> GitHub
                  </a>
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
    <div className="min-h-full bg-gradient-to-b from-teal-50/70 to-white text-slate-900">
      <div className="mx-auto max-w-5xl px-6 py-12">
        <header className="flex flex-col gap-6 pb-10 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold" style={{ color: accent }}>
              {profileData.professionalTitle || portfolio.targetRole}
              {profileData.location && (
                <span className="text-slate-500 font-normal">
                  {' · '}
                  <MapPin className="inline h-3 w-3" /> {profileData.location}
                </span>
              )}
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              {profileData.fullName}
            </h1>
            <p className="text-lg font-medium text-slate-800">{content.heroHeadline}</p>
            <p className="text-sm leading-relaxed text-slate-600">{content.heroSubheadline}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href="#projects"
                style={{ backgroundColor: accent }}
                className="rounded-lg px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                Explore Projects
              </a>
              <a
                href="#contact"
                className="rounded-lg border border-teal-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-teal-50"
              >
                Contact
              </a>
              {visibility.allowResumeDownload && onDownloadResume && (
                <button
                  type="button"
                  onClick={onDownloadResume}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800"
                >
                  <Download className="h-3.5 w-3.5" /> Resume
                </button>
              )}
            </div>
          </div>

          {theme.profileImageUrl && (
            <div className="h-32 w-32 shrink-0 overflow-hidden rounded-2xl border border-teal-200">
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
          headingClass="text-lg font-bold text-slate-900"
        />
      </div>
    </div>
  );
}
