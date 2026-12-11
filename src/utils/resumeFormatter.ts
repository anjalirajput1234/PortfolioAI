import type { ExtractedProfile } from '../types';

export interface ResumeExportOptions {
  includeEmail: boolean;
  includePhone: boolean;
  includeLinks: boolean;
  includeAchievements: boolean;
  includeLanguages: boolean;
}

export const DEFAULT_RESUME_EXPORT_OPTIONS: ResumeExportOptions = {
  includeEmail: true,
  includePhone: true,
  includeLinks: true,
  includeAchievements: true,
  includeLanguages: true,
};

export type ResumeSectionKey =
  | 'header'
  | 'summary'
  | 'skills'
  | 'experience'
  | 'projects'
  | 'education'
  | 'certifications'
  | 'achievements';

function getCombinedSkills(profile: ExtractedProfile): {
  technical: string[];
  soft: string[];
} {
  const technical =
    profile.technicalSkills.length > 0
      ? profile.technicalSkills
      : profile.skills;
  const soft = profile.softSkills || [];
  return { technical, soft };
}

function getContactLine(
  profile: ExtractedProfile,
  options: ResumeExportOptions
): string {
  const parts: string[] = [];
  if (profile.location) parts.push(profile.location);
  if (options.includeEmail && profile.email) parts.push(profile.email);
  if (options.includePhone && profile.phone) parts.push(profile.phone);
  if (options.includeLinks) {
    if (profile.socialLinks.linkedin) parts.push(profile.socialLinks.linkedin);
    if (profile.socialLinks.github) parts.push(profile.socialLinks.github);
    if (profile.socialLinks.portfolio) parts.push(profile.socialLinks.portfolio);
  }
  return parts.join(' | ');
}

export function formatResumeSection(
  profile: ExtractedProfile,
  section: ResumeSectionKey,
  format: 'markdown' | 'text',
  options: ResumeExportOptions = DEFAULT_RESUME_EXPORT_OPTIONS
): string {
  const { technical, soft } = getCombinedSkills(profile);

  switch (section) {
    case 'header': {
      const contact = getContactLine(profile, options);
      if (format === 'markdown') {
        const lines = [`# ${profile.fullName || 'Candidate Name'}`];
        if (profile.professionalTitle) lines.push(`**${profile.professionalTitle}**`);
        if (contact) lines.push(contact);
        return lines.join('\n');
      }
      const lines = [(profile.fullName || 'Candidate Name').toUpperCase()];
      if (profile.professionalTitle) lines.push(profile.professionalTitle);
      if (contact) lines.push(contact);
      return lines.join('\n');
    }

    case 'summary': {
      if (!profile.summary?.trim()) return '';
      return format === 'markdown'
        ? `## Professional Summary\n${profile.summary.trim()}`
        : `PROFESSIONAL SUMMARY\n${profile.summary.trim()}`;
    }

    case 'skills': {
      if (technical.length === 0 && soft.length === 0 && profile.languages.length === 0) {
        return '';
      }
      const lines: string[] = [format === 'markdown' ? '## Skills' : 'SKILLS'];
      if (technical.length > 0) {
        lines.push(
          format === 'markdown'
            ? `- **Technical & Core:** ${technical.join(', ')}`
            : `Technical & Core: ${technical.join(', ')}`
        );
      }
      if (soft.length > 0) {
        lines.push(
          format === 'markdown'
            ? `- **Collaboration & Leadership:** ${soft.join(', ')}`
            : `Collaboration & Leadership: ${soft.join(', ')}`
        );
      }
      if (options.includeLanguages && profile.languages.length > 0) {
        lines.push(
          format === 'markdown'
            ? `- **Languages:** ${profile.languages.join(', ')}`
            : `Languages: ${profile.languages.join(', ')}`
        );
      }
      return lines.join('\n');
    }

    case 'experience': {
      if (profile.workExperience.length === 0) return '';
      const blocks = profile.workExperience.map((exp) => {
        const title = `${exp.position || 'Role'} — ${exp.company || 'Company'}`;
        const dates = `${exp.startDate || ''} - ${exp.endDate || 'Present'}`.trim();
        const bullets = [...(exp.description || []), ...(exp.achievements || [])]
          .map((b) => b.trim())
          .filter(Boolean);
        if (format === 'markdown') {
          return [
            `### ${title} (${dates})`,
            ...bullets.map((b) => `- ${b}`),
          ].join('\n');
        }
        return [
          `${title} (${dates})`,
          ...bullets.map((b) => `* ${b}`),
        ].join('\n');
      });
      return `${format === 'markdown' ? '## Work Experience' : 'WORK EXPERIENCE'}\n${blocks.join('\n\n')}`;
    }

    case 'projects': {
      if (profile.projects.length === 0) return '';
      const blocks = profile.projects.map((proj) => {
        const heading = proj.role ? `${proj.name} (${proj.role})` : proj.name;
        const tech =
          proj.technologies.length > 0
            ? `Technologies: ${proj.technologies.join(', ')}`
            : '';
        const links = options.includeLinks
          ? [proj.liveUrl, proj.githubUrl].filter(Boolean).join(' | ')
          : '';
        if (format === 'markdown') {
          return [
            `### ${heading}`,
            proj.description,
            tech ? `- ${tech}` : '',
            links ? `- Links: ${links}` : '',
          ]
            .filter(Boolean)
            .join('\n');
        }
        return [
          heading,
          proj.description ? `* ${proj.description}` : '',
          tech ? `* ${tech}` : '',
          links ? `* Links: ${links}` : '',
        ]
          .filter(Boolean)
          .join('\n');
      });
      return `${format === 'markdown' ? '## Projects' : 'PROJECTS'}\n${blocks.join('\n\n')}`;
    }

    case 'education': {
      if (profile.education.length === 0) return '';
      const rows = profile.education.map((edu) => {
        const degree = `${edu.degree}${edu.fieldOfStudy ? ` in ${edu.fieldOfStudy}` : ''}`;
        const dates = `${edu.startDate || ''} - ${edu.endDate || ''}`.trim();
        const grade = edu.grade ? ` (${edu.grade})` : '';
        const line = `${degree} — ${edu.institution}${grade}${dates ? ` | ${dates}` : ''}`;
        return format === 'markdown' ? `- ${line}` : `* ${line}`;
      });
      return `${format === 'markdown' ? '## Education' : 'EDUCATION'}\n${rows.join('\n')}`;
    }

    case 'certifications': {
      if (profile.certifications.length === 0) return '';
      const rows = profile.certifications.map((c) =>
        format === 'markdown' ? `- ${c}` : `* ${c}`
      );
      return `${format === 'markdown' ? '## Certifications' : 'CERTIFICATIONS'}\n${rows.join('\n')}`;
    }

    case 'achievements': {
      if (!options.includeAchievements || profile.achievements.length === 0) {
        return '';
      }
      const rows = profile.achievements.map((a) =>
        format === 'markdown' ? `- ${a}` : `* ${a}`
      );
      return `${format === 'markdown' ? '## Achievements' : 'ACHIEVEMENTS'}\n${rows.join('\n')}`;
    }
  }
}

export function formatFullResume(
  profile: ExtractedProfile,
  format: 'markdown' | 'text',
  options: ResumeExportOptions = DEFAULT_RESUME_EXPORT_OPTIONS
): string {
  const order: ResumeSectionKey[] = [
    'header',
    'summary',
    'skills',
    'experience',
    'projects',
    'education',
    'certifications',
    'achievements',
  ];
  return order
    .map((sec) => formatResumeSection(profile, sec, format, options))
    .filter((chunk) => chunk.trim().length > 0)
    .join('\n\n');
}
