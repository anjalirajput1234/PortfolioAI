import type { TemplateId } from '../../types';

export interface TemplateCatalogEntry {
  id: TemplateId;
  name: string;
  tagline: string;
  category: string;
  bestFor: string;
  defaultAccent: string;
  defaultDarkMode: boolean;
  defaultFontPairing: 'geometric' | 'editorial' | 'technical';
  previewBg: string;
  previewSurface: string;
  previewText: string;
}

export const TEMPLATE_CATALOG: TemplateCatalogEntry[] = [
  {
    id: 'developer-portfolio',
    name: 'Modern Developer Portfolio',
    tagline: 'Clean engineering architecture, repositories & dark/light toggle',
    category: 'Engineering',
    bestFor: 'Full-Stack, Backend, Frontend & Systems Engineers',
    defaultAccent: '#6366f1',
    defaultDarkMode: true,
    defaultFontPairing: 'technical',
    previewBg: '#020617',
    previewSurface: '#0f172a',
    previewText: '#f8fafc',
  },
  {
    id: 'minimal-professional',
    name: 'Minimal Professional Portfolio',
    tagline: 'Swiss-grid typography with distraction-free executive clarity',
    category: 'Executive & Minimal',
    bestFor: 'Consultants, Architects, Analysts & Senior Generalists',
    defaultAccent: '#18181b',
    defaultDarkMode: false,
    defaultFontPairing: 'geometric',
    previewBg: '#ffffff',
    previewSurface: '#fafafa',
    previewText: '#18181b',
  },
  {
    id: 'creative-portfolio',
    name: 'Creative Portfolio',
    tagline: 'Editorial case studies, warm surfaces & visual showcase grid',
    category: 'Design & Creative',
    bestFor: 'Product Designers, Creative Technologists & Brand Leads',
    defaultAccent: '#0f172a',
    defaultDarkMode: false,
    defaultFontPairing: 'editorial',
    previewBg: '#fafaf9',
    previewSurface: '#ffffff',
    previewText: '#1c1917',
  },
  {
    id: 'aiml-engineer',
    name: 'AI/ML Engineer Portfolio',
    tagline: 'Model architecture focus, technical stack matrix & lab benchmarks',
    category: 'AI & Research',
    bestFor: 'Machine Learning Engineers, Data Scientists & Applied AI Researchers',
    defaultAccent: '#10b981',
    defaultDarkMode: true,
    defaultFontPairing: 'technical',
    previewBg: '#090d16',
    previewSurface: '#111827',
    previewText: '#ecfdf5',
  },
  {
    id: 'product-manager',
    name: 'Product Manager Portfolio',
    tagline: 'Outcome-driven product narratives, KPIs & cross-functional impact',
    category: 'Product & Strategy',
    bestFor: 'Product Managers, Founders, Growth & Strategy Leads',
    defaultAccent: '#2563eb',
    defaultDarkMode: false,
    defaultFontPairing: 'geometric',
    previewBg: '#f8fafc',
    previewSurface: '#ffffff',
    previewText: '#0f172a',
  },
  {
    id: 'student-fresher',
    name: 'Student and Fresher Portfolio',
    tagline: 'Education-first layout highlighting projects, coursework & certifications',
    category: 'Early Career',
    bestFor: 'Students, New Graduates, Interns & Bootcamp Fellows',
    defaultAccent: '#0d9488',
    defaultDarkMode: false,
    defaultFontPairing: 'geometric',
    previewBg: '#f0fdfa',
    previewSurface: '#ffffff',
    previewText: '#134e4a',
  },
  {
    id: 'modern-professional',
    name: 'Classic Modern Professional',
    tagline: 'Balanced two-column resume-to-web presentation for all roles',
    category: 'Versatile',
    bestFor: 'All Industries, Operations, Marketing & Engineering',
    defaultAccent: '#4338ca',
    defaultDarkMode: false,
    defaultFontPairing: 'geometric',
    previewBg: '#ffffff',
    previewSurface: '#f8fafc',
    previewText: '#0f172a',
  },
];

export function getTemplateMeta(templateId: TemplateId): TemplateCatalogEntry {
  return (
    TEMPLATE_CATALOG.find((t) => t.id === templateId) || TEMPLATE_CATALOG[0]
  );
}
