import React, { useState } from 'react';
import { Check, Eye, Monitor, Smartphone, Tablet, X } from 'lucide-react';
import type { ExtractedProfile, TemplateId } from '../../types';
import { DEFAULT_SECTION_ORDER } from '../../services/firestoreRepository';
import { PortfolioRenderer } from './PortfolioRenderer';
import type { RenderablePortfolio } from './ModernProfessionalTemplate';
import { getTemplateMeta, TEMPLATE_CATALOG } from './templateCatalog';

interface TemplatePreviewModalProps {
  isOpen: boolean;
  initialTemplateId: TemplateId;
  profile?: ExtractedProfile | null;
  portfolioOverride?: RenderablePortfolio | null;
  onClose: () => void;
  onSelectTemplate: (templateId: TemplateId) => void;
}

const FALLBACK_PREVIEW_PROFILE: ExtractedProfile = {
  fullName: 'Jordan Patel',
  professionalTitle: 'Senior Full-Stack & AI Engineer',
  email: 'jordan@example.com',
  phone: '',
  location: 'San Francisco, CA',
  summary:
    'Engineer focused on resilient web platforms, LLM evaluation pipelines, and developer tooling.',
  skills: ['TypeScript', 'React', 'Node.js', 'Python', 'PostgreSQL', 'Docker'],
  technicalSkills: ['TypeScript', 'React', 'Node.js', 'Python', 'PostgreSQL', 'Docker'],
  softSkills: ['System Design', 'Technical Leadership', 'Mentoring'],
  workExperience: [
    {
      id: 'preview-exp-1',
      company: 'CloudScale Systems',
      position: 'Senior Software Engineer',
      startDate: '2022',
      endDate: 'Present',
      description: [
        'Architected real-time analytics ingestion pipelines serving 40k+ daily workspace queries.',
        'Led frontend architecture migration to React 19 and strict TypeScript.',
      ],
      achievements: ['Reduced dashboard P95 latency from 620ms to 140ms.'],
    },
  ],
  education: [
    {
      id: 'preview-edu-1',
      institution: 'University of Washington',
      degree: 'B.S.',
      fieldOfStudy: 'Computer Science',
      startDate: '2017',
      endDate: '2021',
      grade: '3.8 GPA',
    },
  ],
  projects: [
    {
      id: 'preview-proj-1',
      name: 'EvalBench Studio',
      description:
        'Open-source evaluation harness for testing retrieval accuracy and latency across LLM providers.',
      technologies: ['Python', 'FastAPI', 'React', 'TypeScript'],
      role: 'Creator & Maintainer',
      liveUrl: 'https://example.com',
      githubUrl: 'https://github.com/example',
    },
    {
      id: 'preview-proj-2',
      name: 'StreamPulse Telemetry',
      description:
        'Lightweight browser & server tracing dashboard with live funnel breakdown.',
      technologies: ['TypeScript', 'Tailwind CSS', 'Node.js'],
      role: 'Lead Engineer',
      liveUrl: 'https://example.com',
      githubUrl: '',
    },
  ],
  certifications: ['AWS Certified Solutions Architect – Associate'],
  achievements: ['Speaker at JS Systems Conf 2025'],
  languages: ['English', 'Hindi'],
  socialLinks: {
    linkedin: 'https://linkedin.com',
    github: 'https://github.com',
    portfolio: '',
  },
};

export function TemplatePreviewModal({
  isOpen,
  initialTemplateId,
  profile,
  portfolioOverride,
  onClose,
  onSelectTemplate,
}: TemplatePreviewModalProps) {
  const [activeId, setActiveId] = useState<TemplateId>(initialTemplateId);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');

  if (!isOpen) return null;

  const meta = getTemplateMeta(activeId);
  const effectiveProfile = profile && profile.fullName ? profile : FALLBACK_PREVIEW_PROFILE;

  const previewPortfolio: RenderablePortfolio = portfolioOverride
    ? {
        ...portfolioOverride,
        templateId: activeId,
        theme: {
          ...portfolioOverride.theme,
          primaryColor: meta.defaultAccent,
          darkMode: meta.defaultDarkMode,
          fontPairing: meta.defaultFontPairing,
        },
      }
    : {
        portfolioId: 'preview',
        slug: 'preview',
        title: `${effectiveProfile.fullName} — Portfolio`,
        targetRole: effectiveProfile.professionalTitle || 'Software Engineer',
        templateId: activeId,
        profileData: effectiveProfile,
        content: {
          heroHeadline: `${effectiveProfile.professionalTitle || 'Engineer'} shipping reliable products.`,
          heroSubheadline: effectiveProfile.summary,
          aboutBio: effectiveProfile.summary,
          recruiterSummary: `${effectiveProfile.fullName} brings verified experience across ${effectiveProfile.technicalSkills.slice(0, 4).join(', ')}.`,
          skillsOverview: 'Core technical stack and leadership competencies.',
          projectHighlights: {},
          experienceHighlights: {},
          contentSources: {
            heroHeadline: 'resume',
            aboutBio: 'resume',
            recruiterSummary: 'resume',
          },
        },
        theme: {
          primaryColor: meta.defaultAccent,
          fontPairing: meta.defaultFontPairing,
          darkMode: meta.defaultDarkMode,
          backgroundStyle: 'clean',
          profileImageUrl: '',
          visibleSections: DEFAULT_SECTION_ORDER,
          sectionOrder: DEFAULT_SECTION_ORDER,
        },
        visibility: {
          showEmail: true,
          showPhone: false,
          allowResumeDownload: true,
          showAvatarPresenter: false,
          allowRecruiterAssistant: false,
        },
        seo: {
          title: effectiveProfile.fullName,
          description: effectiveProfile.summary,
        },
        publicationStatus: 'draft',
        updatedAt: new Date().toISOString(),
      };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6">
      <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Eye className="h-4 w-4 text-indigo-600" />
              Interactive Template Preview — {meta.name}
            </h2>
            <p className="text-xs text-slate-500">{meta.bestFor}</p>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                  viewport === 'desktop' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Monitor className="h-3.5 w-3.5" /> Desktop
              </button>
              <button
                type="button"
                onClick={() => setViewport('tablet')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                  viewport === 'tablet' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Tablet className="h-3.5 w-3.5" /> Tablet
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                  viewport === 'mobile' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" /> Mobile
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                onSelectTemplate(activeId);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              <Check className="h-3.5 w-3.5" /> Use This Template
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
              aria-label="Close template preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Template Selector Strip */}
        <div className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-slate-50 px-5 py-2.5">
          {TEMPLATE_CATALOG.map((tpl) => {
            const active = tpl.id === activeId;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setActiveId(tpl.id)}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-left text-xs transition-colors ${
                  active
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-900 font-semibold'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tpl.name}
              </button>
            );
          })}
        </div>

        {/* Live Scrollable Canvas */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6">
          <div
            className={`mx-auto overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-all ${
              viewport === 'mobile'
                ? 'max-w-[390px]'
                : viewport === 'tablet'
                ? 'max-w-[768px]'
                : 'max-w-full'
            }`}
          >
            <PortfolioRenderer portfolio={previewPortfolio} recruiterMode={false} isPublicLive={false} />
          </div>
        </div>
      </div>
    </div>
  );
}
