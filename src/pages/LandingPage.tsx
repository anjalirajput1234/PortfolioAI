import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Check,
  ChevronDown,
  FileText,
  Layers,
  Mic,
  Palette,
  ShieldCheck,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { SafeImage } from '../components/ui/SafeImage';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'register') => void;
  isAuthenticated: boolean;
}

const FAQ_ITEMS = [
  {
    q: 'Does PortfolioAI invent work experience or metrics?',
    a: 'No. Every resume extraction and portfolio rewrite runs under strict factual grounding rules. Missing fields stay blank until you add them, and AI-suggested phrasing is clearly labeled for your review before publishing.',
  },
  {
    q: 'Which resume file formats are supported?',
    a: 'You can upload PDF and DOCX resumes up to 10 MB. Server-side text extraction reads your document and structures your profile for review before generating any portfolio.',
  },
  {
    q: 'How does the AI Avatar Presenter work?',
    a: 'Your presenter writes a structured walkthrough of your introduction, skills, experience, and projects from your approved profile. It works immediately using interactive chapter cards and browser Web Speech synthesis, and supports external video providers like HeyGen or D-ID when server credentials are connected.',
  },
  {
    q: 'Can I tailor different portfolios for different roles?',
    a: 'Yes. From one approved resume you can generate separate role-based portfolios—for example, Full Stack Engineer vs. Product Manager—and run job description match analysis to highlight relevant verified skills.',
  },
];

export function LandingPage({ onOpenAuth, isAuthenticated }: LandingPageProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activePreviewStep, setActivePreviewStep] = useState<
    'resume' | 'parsing' | 'portfolio' | 'avatar'
  >('portfolio');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Brand Wordmark */}
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
          >
            PortfolioAI
          </Link>

          {/* Zone 2: 5 Single-Line Navigation Links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#product"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Product
            </a>
            <a
              href="#features"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#templates"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Templates
            </a>
            <a
              href="#pricing"
              className="hover:text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-4 shrink-0">
            {isAuthenticated ? (
              <Link
                to="/dashboard"
                className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap shrink-0"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="text-sm font-medium text-slate-700 hover:text-slate-950 whitespace-nowrap shrink-0"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap shrink-0"
                >
                  Get Started
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-7xl px-6 pt-14 pb-20 lg:pt-20">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <p className="text-xs font-semibold tracking-wide text-indigo-700">
              Your Resume. Your Story. Your AI Portfolio.
            </p>
            <h1 className="font-display text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl leading-[1.1]">
              Turn Your Resume Into an AI-Powered Portfolio.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-slate-600">
              Upload your resume, let AI build your professional portfolio, and
              introduce yourself to the world with your own AI presenter.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {isAuthenticated ? (
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-3 text-sm font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap"
                >
                  Build My Portfolio <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-3 text-sm font-medium text-white hover:bg-indigo-800 transition-colors whitespace-nowrap"
                >
                  Build My Portfolio <ArrowRight className="h-4 w-4" />
                </button>
              )}
              <Link
                to="/p/alex-rivera-demo"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Explore Demo
              </Link>
            </div>
            <p className="text-xs text-slate-500">
              Supports PDF &amp; DOCX · Grounded AI extraction · Public shareable URLs
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm flex flex-col">
              <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-slate-200">
                <SafeImage
                  src="/src/assets/images/hero_portfolio_studio_1795446454895.jpg"
                  alt="PortfolioAI studio workspace preview"
                  className="h-full w-full object-cover"
                  fallbackLabel="PortfolioAI Workspace"
                />
              </div>
              <div id="product" className="p-5 flex-1 flex flex-col justify-between">
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {(
                    [
                      ['resume', '1. Resume Upload'],
                      ['parsing', '2. AI Extraction'],
                      ['portfolio', '3. Live Portfolio'],
                      ['avatar', '4. AI Presenter'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActivePreviewStep(key)}
                      className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        activePreviewStep === key
                          ? 'bg-white text-slate-950 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  {activePreviewStep === 'resume' && (
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                          <Upload className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            Senior_Engineer_Resume.pdf
                          </p>
                          <p className="text-xs text-slate-500">
                            PDF or DOCX · Validated &amp; extracted server-side
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-indigo-700">
                        Ready to Parse
                      </span>
                    </div>
                  )}
                  {activePreviewStep === 'parsing' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                        <span className="inline-flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-indigo-700" />
                          Gemini Structured Profile Extraction
                        </span>
                        <span className="text-emerald-700">Factual Review Required</span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Extracts Experience, Projects, Skills, and Education strictly from resume text—never inventing titles or metrics.
                      </p>
                    </div>
                  )}
                  {activePreviewStep === 'portfolio' && (
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Alex Rivera — Senior Full Stack Portfolio
                        </p>
                        <p className="text-xs text-slate-600">
                          Modern Professional Template · Recruiter Mode Enabled
                        </p>
                      </div>
                      <Link
                        to="/p/alex-rivera-demo"
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Open Live Sample
                      </Link>
                    </div>
                  )}
                  {activePreviewStep === 'avatar' && (
                    <div className="flex items-center gap-3">
                      <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200">
                        <SafeImage
                          src="/src/assets/images/avatar_presenter_studio_1795446454441.jpg"
                          alt="AI Presenter preview"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          Digital Professional Presenter
                        </p>
                        <p className="text-xs text-slate-600">
                          Narrates intro, projects &amp; experience with browser speech or external video adapters.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* A. How It Works */}
      <section
        id="how-it-works"
        className="border-t border-slate-200 bg-white py-20"
      >
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-950">
              How PortfolioAI works
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Go from a static PDF resume to an interactive, recruiter-ready
              portfolio site in four structured steps.
            </p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                num: '01. Upload Your Resume',
                desc: 'Drag and drop a PDF or DOCX resume. Files are validated and stored securely.',
              },
              {
                num: '02. Let AI Understand Your Profile',
                desc: 'Gemini extracts skills, work history, projects, and education for your factual review.',
              },
              {
                num: '03. Generate Your Portfolio',
                desc: 'Select a target role, writing tone, and template to generate structured portfolio copy.',
              },
              {
                num: '04. Customize and Publish',
                desc: 'Configure your AI presenter, tailor sections, and publish to a shareable public URL.',
              },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6"
              >
                <h3 className="text-base font-semibold text-slate-950">
                  {step.num}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* B. Features Bento Grid */}
      <section id="features" className="border-t border-slate-200 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-950">
              Built for career clarity, not generic templates
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Every tool inside PortfolioAI keeps your real experience at the
              center while helping recruiters understand your impact quickly.
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: FileText,
                title: 'AI Resume Parsing',
                desc: 'Extract structured experience, projects, education, and skills from PDF and DOCX files with an explicit review gate.',
                span: 'md:col-span-2',
              },
              {
                icon: Mic,
                title: 'AI Avatar Presenter',
                desc: 'Guided chapter walkthroughs presenting your intro, skills, and flagship projects.',
                span: '',
              },
              {
                icon: Layers,
                title: 'Multiple Role-Based Portfolios',
                desc: 'Create dedicated portfolios for Full Stack, Frontend, or Product roles from one approved resume.',
                span: '',
              },
              {
                icon: Target,
                title: 'Job Description Matching',
                desc: 'Compare your portfolio against any job posting to spot matched skills, keyword gaps, and grounded improvements.',
                span: '',
              },
              {
                icon: Briefcase,
                title: 'Recruiter-Friendly Mode',
                desc: 'One-click distraction-free view highlighting role count, verified stack, resume download, and direct contact.',
                span: '',
              },
              {
                icon: Sparkles,
                title: 'AI Content Improvement',
                desc: 'Rewrite sections side-by-side in five tones while preserving factual accuracy.',
                span: '',
              },
              {
                icon: BarChart3,
                title: 'Portfolio Analytics',
                desc: 'Privacy-conscious tracking of views, unique visitors, project link clicks, and referrals.',
                span: '',
              },
              {
                icon: Palette,
                title: 'Instant Portfolio & Custom Themes',
                desc: 'Switch templates, colors, typography pairings, and section ordering without losing saved content.',
                span: '',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className={`rounded-2xl border border-slate-200 bg-white p-6 ${feat.span}`}
                >
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-slate-950">
                    {feat.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">
                    {feat.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* C. AI Avatar Presenter Spotlight */}
      <section className="border-t border-slate-200 bg-white py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <SafeImage
                  src="/src/assets/images/avatar_presenter_studio_1795446454441.jpg"
                  alt="Digital professional presenter portrait"
                  className="aspect-square w-full object-cover"
                  fallbackLabel="AI Presenter"
                />
              </div>
            </div>
            <div className="lg:col-span-7 space-y-5">
              <p className="text-xs font-semibold text-indigo-700">
                AI Avatar Presenter
              </p>
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-950">
                Meet Your Digital Professional Presenter.
              </h2>
              <p className="text-base leading-relaxed text-slate-600">
                More than a generic chat widget, your AI presenter acts as a
                structured digital spokesperson—introducing your career story,
                explaining technical skills, walking through flagship projects,
                and guiding recruiters through your portfolio.
              </p>
              <div className="grid gap-4 sm:grid-cols-2 pt-2">
                {[
                  'Personalized intro & section scripts from approved facts',
                  'Built-in chapter reader & browser speech synthesis',
                  'Optional Recruiter Q&A grounded in public portfolio data',
                  'Modular HeyGen & D-ID video provider architecture',
                ].map((point) => (
                  <div
                    key={point}
                    className="flex items-start gap-2.5 text-sm text-slate-700"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                    <span>{point}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* D. Portfolio Templates */}
      <section id="templates" className="border-t border-slate-200 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-950">
                Three distinct portfolio templates
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Switch templates at any time without re-entering your resume data.
              </p>
            </div>
            <Link
              to="/p/alex-rivera-demo"
              className="text-sm font-medium text-indigo-700 hover:underline whitespace-nowrap"
            >
              View Live Demo Portfolio
            </Link>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {[
              {
                name: 'Modern Professional',
                audience: 'Software Engineers & Corporate Leads',
                desc: 'Editorial precision, clean typography, structured experience timeline, and balanced recruiter brief.',
                img: '/src/assets/images/hero_portfolio_studio_1795446454895.jpg',
              },
              {
                name: 'Creative Portfolio',
                audience: 'Designers, Product & Creative Leads',
                desc: 'Large Fraunces serif display headings with visual case-study cards and monograph layout.',
                img: '/src/assets/images/project_showcase_design_1795446454833.jpg',
              },
              {
                name: 'Developer Portfolio',
                audience: 'Full Stack, AI & Systems Engineers',
                desc: 'Dark and light theme toggle, monospace technical stack grid, and GitHub-first project cards.',
                img: '/src/assets/images/project_showcase_fintech_1795446454695.jpg',
              },
            ].map((tpl) => (
              <div
                key={tpl.name}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white flex flex-col"
              >
                <div className="aspect-[4/3] overflow-hidden border-b border-slate-200">
                  <SafeImage
                    src={tpl.img}
                    alt={`${tpl.name} template preview`}
                    className="h-full w-full object-cover"
                    fallbackLabel={tpl.name}
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-indigo-700">
                      {tpl.audience}
                    </p>
                    <h3 className="mt-1.5 text-lg font-semibold text-slate-950">
                      {tpl.name}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">
                      {tpl.desc}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* E. Who Is It For? */}
      <section className="border-t border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-6">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            Designed for every stage of your career
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              'Students & Fresh Graduates',
              'Software & AI Developers',
              'UI/UX & Creative Designers',
              'Product Managers',
              'Freelancers & Consultants',
              'Data Analysts',
              'Experienced Professionals',
              'Active Job Seekers',
            ].map((role) => (
              <div
                key={role}
                className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm font-medium text-slate-800"
              >
                {role}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* F. Pricing */}
      <section id="pricing" className="border-t border-slate-200 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-950">
              Transparent plans &amp; capabilities
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Start free today. Paid billing tiers remain inactive until payment
              credentials are connected.
            </p>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            {[
              {
                name: 'Free',
                audience: 'For getting your first portfolio live',
                price: '$0',
                period: 'Always free',
                status: 'Active Today',
                items: [
                  'Up to 2 role-based portfolios',
                  'Up to 3 uploaded resumes (PDF & DOCX)',
                  'Gemini resume parsing & profile review',
                  'All 3 portfolio templates & public URL',
                  'Interactive text & browser speech presenter',
                ],
                cta: 'Start Free',
              },
              {
                name: 'Pro',
                audience: 'For active job seekers tailoring applications',
                price: '$19',
                period: 'per month · Billing inactive',
                status: 'Planned / Pending Stripe Config',
                items: [
                  'Up to 10 role-based portfolios',
                  '250 AI section rewrites per month',
                  'Unlimited job description match reports',
                  'Enhanced visitor & section analytics',
                  'Priority recruiter contact inbox',
                ],
                cta: 'Get Started Free',
              },
              {
                name: 'Career Pro',
                audience: 'For executives & external video avatar workflows',
                price: '$49',
                period: 'per month · Billing inactive',
                status: 'Planned / Pending Provider Keys',
                items: [
                  'Up to 100 role-based portfolios',
                  'External HeyGen / D-ID video avatar rendering',
                  'Custom domain & advanced recruiter suite',
                  'Full career data export & priority support',
                ],
                cta: 'Get Started Free',
              },
            ].map((plan, idx) => (
              <div
                key={plan.name}
                className={`rounded-2xl border bg-white p-6 flex flex-col justify-between ${
                  idx === 1 ? 'border-indigo-600 shadow-sm' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-indigo-700">
                      {plan.status}
                    </span>
                  </div>
                  <h3 className="mt-2 text-xl font-bold text-slate-950">
                    {plan.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">{plan.audience}</p>
                  <div className="mt-5 flex items-baseline gap-2">
                    <span className="font-display text-3xl font-bold text-slate-950 tabular-nums">
                      {plan.price}
                    </span>
                    <span className="text-xs text-slate-500">{plan.period}</span>
                  </div>
                  <ul className="mt-6 space-y-2.5 border-t border-slate-100 pt-5 text-sm text-slate-700">
                    {plan.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className={`mt-8 w-full rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                    idx === 1
                      ? 'bg-indigo-700 text-white hover:bg-indigo-800'
                      : 'border border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {plan.cta}
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* G. FAQ */}
      <section className="border-t border-slate-200 bg-white py-20">
        <div className="mx-auto max-w-3xl px-6">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            Frequently asked questions
          </h2>
          <div className="mt-8 divide-y divide-slate-200 border-t border-b border-slate-200">
            {FAQ_ITEMS.map((item, idx) => {
              const open = openFaq === idx;
              return (
                <div key={item.q} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left text-sm font-semibold text-slate-900"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        open ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {open && (
                    <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* H. Final CTA */}
      <section className="border-t border-slate-200 py-20">
        <div className="mx-auto max-w-4xl px-6 text-center space-y-5">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h2 className="font-display text-3xl font-bold tracking-tight text-slate-950">
            Ready to launch your AI-powered portfolio?
          </h2>
          <p className="mx-auto max-w-xl text-sm leading-relaxed text-slate-600">
            Upload your resume, verify your extracted career facts, and publish
            a tailored website with your own interactive presenter in minutes.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="rounded-lg bg-indigo-700 px-6 py-3 text-sm font-medium text-white hover:bg-indigo-800"
            >
              Build My Portfolio
            </button>
            <Link
              to="/p/alex-rivera-demo"
              className="rounded-lg border border-slate-300 bg-white px-6 py-3 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Explore Demo
            </Link>
          </div>
        </div>
      </section>

      {/* I. Footer */}
      <footer className="border-t border-slate-200 bg-white py-12">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-4">
            <div>
              <p className="font-display text-base font-bold text-slate-950">
                PortfolioAI
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Your Resume. Your Story. Your AI Portfolio.
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-900">Product</p>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li>
                  <a href="#features" className="hover:text-slate-950">
                    Features
                  </a>
                </li>
                <li>
                  <a href="#templates" className="hover:text-slate-950">
                    Templates
                  </a>
                </li>
                <li>
                  <a href="#pricing" className="hover:text-slate-950">
                    Pricing
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-900">Resources</p>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li>
                  <Link to="/p/alex-rivera-demo" className="hover:text-slate-950">
                    Sample Portfolio
                  </Link>
                </li>
                <li>
                  <a href="#how-it-works" className="hover:text-slate-950">
                    How It Works
                  </a>
                </li>
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-900">Company &amp; Legal</p>
              <ul className="mt-3 space-y-2 text-xs text-slate-600">
                <li>
                  <Link to="/privacy" className="hover:text-slate-950">
                    Privacy &amp; Data Controls
                  </Link>
                </li>
                <li>
                  <Link to="/terms" className="hover:text-slate-950">
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-10 border-t border-slate-100 pt-6 text-xs text-slate-500">
            © {new Date().getFullYear()} PortfolioAI. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
}
