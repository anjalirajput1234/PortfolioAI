import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  ActivityLogItem,
  AnalyticsEvent,
  AvatarPresenterSettings,
  ContactMessage,
  JobMatchAnalysis,
  PlanTier,
  PortfolioRecord,
  ResumeRecord,
  SubscriptionRecord,
  UserAccount,
} from '../../src/types/index.ts';

export interface StoredUser extends UserAccount {
  passwordHash: string;
}

export interface PasswordResetRecord {
  token: string;
  userId: string;
  expiresAt: string;
  used: boolean;
}

export interface DatabaseSchema {
  users: StoredUser[];
  resumes: ResumeRecord[];
  portfolios: PortfolioRecord[];
  avatarSettings: AvatarPresenterSettings[];
  jobMatches: JobMatchAnalysis[];
  analytics: AnalyticsEvent[];
  messages: ContactMessage[];
  subscriptions: SubscriptionRecord[];
  activities: ActivityLogItem[];
  passwordResets: PasswordResetRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'portfolioai-store.json');

export const PLAN_LIMITS: Record<
  PlanTier,
  SubscriptionRecord['usageLimits']
> = {
  free: {
    maxPortfolios: 2,
    maxResumes: 3,
    aiEditsPerMonth: 25,
    jobMatchingEnabled: true,
    customThemeEnabled: true,
    externalAvatarVideoEnabled: false,
  },
  pro: {
    maxPortfolios: 10,
    maxResumes: 15,
    aiEditsPerMonth: 250,
    jobMatchingEnabled: true,
    customThemeEnabled: true,
    externalAvatarVideoEnabled: false,
  },
  career_pro: {
    maxPortfolios: 100,
    maxResumes: 50,
    aiEditsPerMonth: 1000,
    jobMatchingEnabled: true,
    customThemeEnabled: true,
    externalAvatarVideoEnabled: true,
  },
};

function hashPasswordForSeed(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function createInitialSeedData(): DatabaseSchema {
  const now = new Date().toISOString();
  const demoUid = 'demo-user-alex-rivera';
  const demoResumeId = 'demo-resume-alex-1';
  const demoPortfolioId = 'demo-portfolio-alex-1';
  const demoPortfolioId2 = 'demo-portfolio-alex-2';

  const demoProfile = {
    fullName: 'Alex Rivera',
    professionalTitle: 'Senior Full Stack & AI Systems Engineer',
    email: 'alex.rivera@example.com',
    phone: '+1 (415) 555-0148',
    location: 'San Francisco, CA',
    summary:
      'Full stack engineer with 6 years of experience architecting TypeScript web platforms, distributed APIs, and production document intelligence workflows.',
    skills: [
      'TypeScript',
      'React',
      'Node.js',
      'PostgreSQL',
      'Cloud Architecture',
      'REST & GraphQL APIs',
      'System Design',
      'Technical Leadership',
    ],
    technicalSkills: [
      'TypeScript',
      'React 19',
      'Node.js',
      'Express',
      'PostgreSQL',
      'Docker',
      'Redis',
      'Tailwind CSS',
    ],
    softSkills: [
      'Technical Mentorship',
      'Cross-Functional Product Strategy',
      'Architecture Reviews',
      'Stakeholder Communication',
    ],
    workExperience: [
      {
        id: 'exp-demo-1',
        company: 'Northstar Ledger Systems',
        position: 'Senior Software Engineer',
        startDate: '2022',
        endDate: 'Present',
        description: [
          'Architected the client analytics portal and real-time reconciliation pipeline using React, TypeScript, and Node.js.',
          'Led API schema design and introduced automated contract testing across 14 backend microservices.',
        ],
        achievements: [
          'Reduced dashboard p95 API latency from 680ms to 190ms through query indexing and edge caching.',
          'Mentored 4 mid-level engineers through weekly architecture reviews.',
        ],
      },
      {
        id: 'exp-demo-2',
        company: 'Fieldwork Cloud',
        position: 'Software Engineer',
        startDate: '2019',
        endDate: '2022',
        description: [
          'Built collaborative document review interfaces and role-based access control workflows for enterprise teams.',
          'Maintained CI/CD release automation and zero-downtime database migrations.',
        ],
        achievements: [
          'Delivered a self-serve onboarding workflow adopted by 120+ enterprise accounts.',
        ],
      },
    ],
    education: [
      {
        id: 'edu-demo-1',
        institution: 'University of Washington',
        degree: 'B.S.',
        fieldOfStudy: 'Computer Science',
        startDate: '2015',
        endDate: '2019',
        grade: '3.8 GPA',
      },
    ],
    projects: [
      {
        id: 'proj-demo-1',
        name: 'PulseMetrics Telemetry Workbench',
        description:
          'Interactive observability portal for inspecting time-series service latency, error budgets, and deployment annotations.',
        technologies: ['React', 'TypeScript', 'Node.js', 'PostgreSQL'],
        role: 'Lead Architect',
        liveUrl: 'https://example.com/pulsemetrics',
        githubUrl: 'https://github.com/example/pulsemetrics',
        imageUrl: '/src/assets/images/project_showcase_fintech_1795446454695.jpg',
      },
      {
        id: 'proj-demo-2',
        name: 'Monograph Design System',
        description:
          'Accessible multi-brand UI component library and editorial documentation portal used across four web applications.',
        technologies: ['TypeScript', 'Tailwind CSS', 'Storybook', 'Vitest'],
        role: 'Core Maintainer',
        liveUrl: 'https://example.com/monograph',
        githubUrl: 'https://github.com/example/monograph',
        imageUrl: '/src/assets/images/project_showcase_design_1795446454833.jpg',
      },
    ],
    certifications: [
      'AWS Certified Solutions Architect – Associate',
      'Google Cloud Professional Cloud Developer',
    ],
    achievements: [
      'Speaker at CascadiaJS on Resilient TypeScript API Boundaries',
      'Published open-source schema validator with 1.2k GitHub stars',
    ],
    languages: ['English (Native)', 'Spanish (Conversational)'],
    socialLinks: {
      linkedin: 'https://linkedin.com/in/alex-rivera-demo',
      github: 'https://github.com/alex-rivera-demo',
      portfolio: 'https://portfolioai.app/p/alex-rivera-demo',
    },
  };

  const daysAgo = (days: number) =>
    new Date(Date.now() - days * 86400000).toISOString();

  return {
    users: [
      {
        uid: demoUid,
        fullName: 'Alex Rivera (Sample Account)',
        email: 'demo@portfolioai.app',
        passwordHash: hashPasswordForSeed('PortfolioDemo2026!'),
        photoURL: '/src/assets/images/avatar_presenter_studio_1795446454441.jpg',
        professionalRole: 'Full Stack Developer',
        primaryGoal: 'Get a job',
        location: 'San Francisco, CA',
        onboardingCompleted: true,
        isDemo: true,
        privacyDefaults: {
          showEmailByDefault: true,
          showPhoneByDefault: false,
          allowResumeDownloadByDefault: true,
        },
        createdAt: daysAgo(14),
        updatedAt: now,
      },
    ],
    resumes: [
      {
        resumeId: demoResumeId,
        userId: demoUid,
        fileName: 'Alex_Rivera_Senior_Engineer_Resume.pdf',
        mimeType: 'application/pdf',
        fileSize: 184320,
        storagePath: '',
        parsingStatus: 'parsed',
        rawTextLength: 2480,
        extractedProfile: demoProfile,
        approvedProfile: demoProfile,
        approved: true,
        createdAt: daysAgo(12),
        updatedAt: daysAgo(12),
      },
    ],
    portfolios: [
      {
        portfolioId: demoPortfolioId,
        userId: demoUid,
        resumeId: demoResumeId,
        title: 'Full Stack & Systems Engineering Portfolio',
        targetRole: 'Senior Full Stack Engineer',
        slug: 'alex-rivera-demo',
        templateId: 'modern-professional',
        tone: 'professional',
        profileData: demoProfile,
        content: {
          heroHeadline:
            'Building resilient web platforms and high-throughput developer tools.',
          heroSubheadline:
            'Senior Full Stack Engineer with 6 years of production experience across TypeScript, React, Node.js, and cloud data pipelines.',
          aboutBio:
            'I design and ship full-stack software systems with a focus on predictable performance, clean API boundaries, and approachable user interfaces. At Northstar Ledger Systems, I led the client analytics architecture and cut p95 latency from 680ms to 190ms.',
          recruiterSummary:
            '6 years shipping production TypeScript, React, and Node.js systems. Proven track record in API performance optimization, design systems, and mentoring engineers.',
          skillsOverview:
            'Core production stack spanning TypeScript frontend architecture, Node.js service design, and relational data modeling.',
          projectHighlights: {
            'proj-demo-1':
              'Built an interactive observability portal enabling engineering teams to trace service latency, error budgets, and deployment impact in one view.',
            'proj-demo-2':
              'Architected a multi-brand UI component system and documentation site powering four production applications.',
          },
          experienceHighlights: {
            'exp-demo-1': [
              'Architected the client analytics portal and real-time reconciliation pipeline using React, TypeScript, and Node.js.',
              'Reduced dashboard p95 API latency from 680ms to 190ms through query indexing and edge caching.',
              'Mentored 4 mid-level engineers through weekly architecture reviews.',
            ],
            'exp-demo-2': [
              'Built collaborative document review interfaces and role-based access control workflows for enterprise teams.',
              'Delivered a self-serve onboarding workflow adopted by 120+ enterprise accounts.',
            ],
          },
          contentSources: {
            heroHeadline: 'ai-generated',
            aboutBio: 'ai-generated',
            recruiterSummary: 'ai-generated',
          },
        },
        theme: {
          primaryColor: '#4338ca',
          fontPairing: 'geometric',
          darkMode: false,
          backgroundStyle: 'clean',
          profileImageUrl:
            '/src/assets/images/avatar_presenter_studio_1795446454441.jpg',
          visibleSections: [
            'about',
            'skills',
            'experience',
            'projects',
            'education',
            'certifications',
            'achievements',
            'contact',
          ],
          sectionOrder: [
            'about',
            'skills',
            'experience',
            'projects',
            'education',
            'certifications',
            'achievements',
            'contact',
          ],
        },
        visibility: {
          showEmail: true,
          showPhone: false,
          allowResumeDownload: false,
          showAvatarPresenter: true,
          allowRecruiterAssistant: true,
        },
        seo: {
          title: 'Alex Rivera — Senior Full Stack & AI Systems Engineer',
          description:
            'Interactive engineering portfolio showcasing production TypeScript platforms, telemetry systems, and architecture work.',
        },
        publicationStatus: 'published',
        customDomainConfigured: false,
        createdAt: daysAgo(10),
        updatedAt: daysAgo(1),
        publishedAt: daysAgo(9),
      },
      {
        portfolioId: demoPortfolioId2,
        userId: demoUid,
        resumeId: demoResumeId,
        title: 'Developer Tools & Design Systems Portfolio',
        targetRole: 'Staff Frontend Architect',
        slug: 'alex-rivera-frontend',
        templateId: 'developer-portfolio',
        tone: 'concise',
        profileData: demoProfile,
        content: {
          heroHeadline: 'Crafting fast, accessible frontend systems at scale.',
          heroSubheadline:
            'Frontend architect specializing in React 19, TypeScript, design systems, and observability tooling.',
          aboutBio:
            'Focused on component ergonomics, zero-latency interfaces, and maintainable TypeScript architectures across product teams.',
          recruiterSummary:
            'Frontend & Design Systems specialist with deep TypeScript and React expertise.',
          skillsOverview:
            'Specializing in accessible component primitives, type-safe state machines, and high-density analytics interfaces.',
          projectHighlights: {
            'proj-demo-1':
              'High-density telemetry workbench rendering real-time latency distributions without layout jitter.',
            'proj-demo-2':
              'Shared design system adopted across four enterprise web products.',
          },
          experienceHighlights: {
            'exp-demo-1': demoProfile.workExperience[0].description,
            'exp-demo-2': demoProfile.workExperience[1].description,
          },
          contentSources: {
            heroHeadline: 'ai-generated',
            aboutBio: 'resume',
            recruiterSummary: 'ai-generated',
          },
        },
        theme: {
          primaryColor: '#4f46e5',
          fontPairing: 'technical',
          darkMode: true,
          backgroundStyle: 'grid',
          profileImageUrl:
            '/src/assets/images/avatar_presenter_studio_1795446454441.jpg',
          visibleSections: [
            'about',
            'skills',
            'projects',
            'experience',
            'education',
            'contact',
          ],
          sectionOrder: [
            'about',
            'skills',
            'projects',
            'experience',
            'education',
            'certifications',
            'achievements',
            'contact',
          ],
        },
        visibility: {
          showEmail: true,
          showPhone: false,
          allowResumeDownload: false,
          showAvatarPresenter: true,
          allowRecruiterAssistant: true,
        },
        seo: {
          title: 'Alex Rivera — Staff Frontend Architect',
          description:
            'Frontend engineering and design systems portfolio for Alex Rivera.',
        },
        publicationStatus: 'draft',
        customDomainConfigured: false,
        createdAt: daysAgo(5),
        updatedAt: daysAgo(2),
      },
    ],
    avatarSettings: [
      {
        userId: demoUid,
        provider: 'browser_speech',
        avatarStyle: 'studio_portrait',
        voice: 'default',
        language: 'en-US',
        script:
          'Hello, I am Alex Rivera, a Senior Full Stack Engineer with six years of experience building TypeScript web platforms and scalable APIs. Welcome to my portfolio—let me walk you through my recent architecture work at Northstar Ledger Systems and two flagship projects.',
        sectionScripts: {
          intro:
            'Hello, I am Alex Rivera, a Senior Full Stack Engineer based in San Francisco with six years of production experience across React, TypeScript, and Node.js.',
          skills:
            'My core technical stack centers on TypeScript, React 19, Node.js, PostgreSQL, and distributed cloud infrastructure, paired with technical mentorship and architecture reviews.',
          experience:
            'Most recently at Northstar Ledger Systems, I architected our client analytics portal and reduced p95 API latency from 680 milliseconds down to 190 milliseconds.',
          projects:
            'Featured projects include PulseMetrics, a telemetry workbench for service observability, and Monograph, an accessible multi-brand design system.',
        },
        enabledOnPublic: true,
        generationStatus: 'ready_browser',
        videoUrl: '',
        updatedAt: daysAgo(3),
      },
    ],
    jobMatches: [],
    analytics: [
      {
        eventId: 'ev-demo-1',
        portfolioId: demoPortfolioId,
        eventType: 'page_view',
        timestamp: daysAgo(6),
        metadata: { visitorHash: 'v-101', referrerSource: 'LinkedIn' },
      },
      {
        eventId: 'ev-demo-2',
        portfolioId: demoPortfolioId,
        eventType: 'page_view',
        timestamp: daysAgo(5),
        metadata: { visitorHash: 'v-102', referrerSource: 'Direct' },
      },
      {
        eventId: 'ev-demo-3',
        portfolioId: demoPortfolioId,
        eventType: 'section_view',
        timestamp: daysAgo(5),
        metadata: {
          visitorHash: 'v-102',
          section: 'projects',
          referrerSource: 'Direct',
        },
      },
      {
        eventId: 'ev-demo-4',
        portfolioId: demoPortfolioId,
        eventType: 'project_click',
        timestamp: daysAgo(4),
        metadata: {
          visitorHash: 'v-103',
          projectName: 'PulseMetrics Telemetry Workbench',
          referrerSource: 'GitHub',
        },
      },
      {
        eventId: 'ev-demo-5',
        portfolioId: demoPortfolioId,
        eventType: 'page_view',
        timestamp: daysAgo(3),
        metadata: { visitorHash: 'v-104', referrerSource: 'LinkedIn' },
      },
      {
        eventId: 'ev-demo-6',
        portfolioId: demoPortfolioId,
        eventType: 'avatar_play',
        timestamp: daysAgo(2),
        metadata: { visitorHash: 'v-105', referrerSource: 'Search' },
      },
      {
        eventId: 'ev-demo-7',
        portfolioId: demoPortfolioId,
        eventType: 'page_view',
        timestamp: daysAgo(1),
        metadata: { visitorHash: 'v-106', referrerSource: 'LinkedIn' },
      },
    ],
    messages: [
      {
        messageId: 'msg-demo-1',
        portfolioId: demoPortfolioId,
        portfolioTitle: 'Full Stack & Systems Engineering Portfolio',
        ownerId: demoUid,
        senderName: 'Maya Lin',
        senderEmail: 'maya.lin@recruiting-example.com',
        subject: 'Staff Full Stack Engineer Opportunity',
        message:
          'Hi Alex, our engineering team reviewed your PulseMetrics case study and latency optimization results. Would you be open to an introductory chat next week?',
        status: 'unread',
        createdAt: daysAgo(1),
      },
    ],
    subscriptions: [
      {
        subscriptionId: `sub-${demoUid}`,
        userId: demoUid,
        plan: 'pro',
        status: 'inactive_billing_pending',
        billingProviderConfigured: false,
        usageLimits: PLAN_LIMITS.pro,
        createdAt: daysAgo(14),
        updatedAt: daysAgo(14),
      },
    ],
    activities: [
      {
        id: 'act-demo-1',
        userId: demoUid,
        type: 'portfolio_published',
        title: 'Published Full Stack & Systems Engineering Portfolio',
        detail: 'Live at /p/alex-rivera-demo',
        createdAt: daysAgo(9),
      },
      {
        id: 'act-demo-2',
        userId: demoUid,
        type: 'message_received',
        title: 'New recruiter inquiry from Maya Lin',
        detail: 'Subject: Staff Full Stack Engineer Opportunity',
        createdAt: daysAgo(1),
      },
    ],
    passwordResets: [],
  };
}

class FileDatabaseRepository {
  private cache: DatabaseSchema | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  private ensureInitialized(): DatabaseSchema {
    if (this.cache) return this.cache;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      const seed = createInitialSeedData();
      fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
      this.cache = seed;
      return seed;
    }
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      this.cache = parsed;
      return parsed;
    } catch {
      const seed = createInitialSeedData();
      fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
      this.cache = seed;
      return seed;
    }
  }

  public read(): DatabaseSchema {
    return this.ensureInitialized();
  }

  public async mutate<T>(fn: (db: DatabaseSchema) => T): Promise<T> {
    const db = this.ensureInitialized();
    const result = fn(db);
    const snapshot = JSON.stringify(db, null, 2);
    this.writeQueue = this.writeQueue.then(async () => {
      const tmp = `${DB_FILE}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      await fs.promises.writeFile(tmp, snapshot, 'utf8');
      await fs.promises.rename(tmp, DB_FILE);
    });
    await this.writeQueue;
    return result;
  }
}

export const dbRepo = new FileDatabaseRepository();
