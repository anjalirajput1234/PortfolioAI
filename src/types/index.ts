export type PlanTier = 'free' | 'pro' | 'career_pro';

export type TemplateId =
  | 'modern-professional'
  | 'creative-portfolio'
  | 'developer-portfolio'
  | 'minimal-professional'
  | 'aiml-engineer'
  | 'product-manager'
  | 'student-fresher';

export type WritingTone = 'professional' | 'friendly' | 'confident' | 'concise' | 'creative';

export type PortfolioSectionId =
  | 'about'
  | 'skills'
  | 'experience'
  | 'projects'
  | 'education'
  | 'certifications'
  | 'achievements'
  | 'contact';

export interface WorkExperienceItem {
  id: string;
  company: string;
  position: string;
  startDate: string;
  endDate: string;
  description: string[];
  achievements: string[];
}

export interface EducationItem {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startDate: string;
  endDate: string;
  grade: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  description: string;
  technologies: string[];
  role: string;
  liveUrl: string;
  githubUrl: string;
  imageUrl?: string;
}

export interface SocialLinks {
  linkedin: string;
  github: string;
  portfolio: string;
}

export interface ExtractedProfile {
  fullName: string;
  professionalTitle: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  skills: string[];
  technicalSkills: string[];
  softSkills: string[];
  workExperience: WorkExperienceItem[];
  education: EducationItem[];
  projects: ProjectItem[];
  certifications: string[];
  achievements: string[];
  languages: string[];
  socialLinks: SocialLinks;
}

export interface UserAccount {
  uid: string;
  fullName: string;
  email: string;
  photoURL: string;
  professionalRole: string;
  primaryGoal: string;
  location: string;
  onboardingCompleted: boolean;
  isDemo?: boolean;
  privacyDefaults: {
    showEmailByDefault: boolean;
    showPhoneByDefault: boolean;
    allowResumeDownloadByDefault: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionRecord {
  subscriptionId: string;
  userId: string;
  plan: PlanTier;
  status: 'active' | 'inactive_billing_pending';
  billingProviderConfigured: boolean;
  usageLimits: {
    maxPortfolios: number;
    maxResumes: number;
    aiEditsPerMonth: number;
    resumeAnalysesPerMonth?: number;
    jobMatchesPerMonth?: number;
    jobMatchingEnabled: boolean;
    customThemeEnabled: boolean;
    externalAvatarVideoEnabled: boolean;
  };
  createdAt: string;
  updatedAt: string;
}

export interface UsageCounters {
  userId: string;
  monthKey: string;
  aiEditsUsed: number;
  resumeAnalysesUsed: number;
  jobMatchesUsed: number;
  updatedAt: string;
}

export interface BillingHistoryEntry {
  id: string;
  date: string;
  plan: PlanTier;
  amountLabel: string;
  status: 'paid' | 'pending_provider' | 'free_tier';
  description: string;
}

export interface ResumeRecord {
  resumeId: string;
  userId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  downloadUrl?: string;
  parsingStatus: 'uploading' | 'extracting' | 'parsed' | 'failed';
  parsingError?: string;
  rawTextLength: number;
  extractedProfile: ExtractedProfile;
  approvedProfile: ExtractedProfile | null;
  approved: boolean;
  originalResumeId?: string;
  isImprovedVersion?: boolean;
  versionLabel?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeBulletSuggestion {
  id: string;
  section: 'experience' | 'project' | 'summary';
  itemId?: string;
  itemLabel: string;
  originalText: string;
  improvedText: string;
  reason: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface ResumeGrammarIssue {
  location: string;
  original: string;
  suggestion: string;
  explanation: string;
}

export interface ResumeImprovementReport {
  improvementId: string;
  resumeId: string;
  userId: string;
  targetRole: string;
  overallScore: number;
  atsScore: number;
  scoreDisclaimer: string;
  formattingAnalysis: {
    score: number;
    strengths: string[];
    issues: string[];
  };
  missingSections: string[];
  missingSkills: string[];
  weakBullets: ResumeBulletSuggestion[];
  grammarIssues: ResumeGrammarIssue[];
  sectionFeedback: Array<{
    section: string;
    status: 'strong' | 'needs_work' | 'missing';
    summary: string;
    recommendation: string;
  }>;
  actionableRecommendations: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioCustomSection {
  id: string;
  title: string;
  subtitle?: string;
  content: string;
  items?: string[];
  visible: boolean;
}

export interface PortfolioContent {
  heroHeadline: string;
  heroSubheadline: string;
  aboutBio: string;
  recruiterSummary: string;
  skillsOverview: string;
  projectHighlights: Record<string, string>; // projectId -> enhanced description
  experienceHighlights: Record<string, string[]>; // expId -> enhanced bullets
  customSections?: PortfolioCustomSection[];
  contentSources: {
    heroHeadline: 'resume' | 'ai-generated' | 'user-edited';
    aboutBio: 'resume' | 'ai-generated' | 'user-edited';
    recruiterSummary: 'resume' | 'ai-generated' | 'user-edited';
  };
}

export interface PortfolioTheme {
  primaryColor: string;
  fontPairing: 'geometric' | 'editorial' | 'technical';
  darkMode: boolean;
  backgroundStyle: 'clean' | 'tinted' | 'grid';
  profileImageUrl: string;
  visibleSections: PortfolioSectionId[];
  sectionOrder: PortfolioSectionId[];
}

export interface PortfolioVisibility {
  showEmail: boolean;
  showPhone: boolean;
  allowResumeDownload: boolean;
  showAvatarPresenter: boolean;
  allowRecruiterAssistant: boolean;
}

export interface PortfolioSEO {
  title: string;
  description: string;
}

export interface PortfolioRecord {
  portfolioId: string;
  userId: string;
  resumeId: string;
  title: string;
  targetRole: string;
  slug: string;
  templateId: TemplateId;
  tone: WritingTone;
  profileData: ExtractedProfile;
  content: PortfolioContent;
  theme: PortfolioTheme;
  visibility: PortfolioVisibility;
  seo: PortfolioSEO;
  publicationStatus: 'draft' | 'published';
  customDomainConfigured: boolean;
  customDomain?: string;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export type AvatarProviderType = 'browser_speech' | 'heygen' | 'd_id';

export interface AvatarPresenterSettings {
  userId: string;
  provider: AvatarProviderType;
  avatarStyle: 'executive' | 'minimal_card' | 'studio_portrait';
  voice: string;
  language: string;
  script: string;
  sectionScripts: {
    intro: string;
    skills: string;
    experience: string;
    projects: string;
  };
  enabledOnPublic: boolean;
  generationStatus: 'ready_browser' | 'awaiting_credentials' | 'generating' | 'video_ready' | 'failed';
  videoJobId?: string;
  videoUrl: string;
  updatedAt: string;
}

export interface JobMatchAnalysis {
  matchId: string;
  userId: string;
  portfolioId: string;
  jobTitle: string;
  jobDescription: string;
  analysis: {
    overallSummary: string;
    matchScore?: number;
    matchedSkills: string[];
    missingSkills: string[];
    missingTechnicalSkills?: string[];
    missingSoftSkills?: string[];
    experienceGaps?: string[];
    qualificationGaps?: string[];
    missingKeywords?: string[];
    relevantProjects: Array<{ name: string; reason: string }>;
    relevantExperience: Array<{ role: string; company: string; reason: string }>;
    keywordAlignment: string[];
    suggestedImprovements: Array<{
      section: string;
      suggestion: string;
      groundedFactBasis: string;
    }>;
    suggestedProjectImprovements?: Array<{
      projectName: string;
      recommendation: string;
      groundedFactBasis: string;
    }>;
    skillsToLearn?: string[];
    tailoredResumeBullets?: Array<{
      targetSection: string;
      originalOrContext: string;
      tailoredBullet: string;
      groundedFactBasis: string;
    }>;
    estimatedSkillOverlap?: number;
  };
  createdAt: string;
}

export type AnalyticsEventType =
  | 'page_view'
  | 'section_view'
  | 'project_click'
  | 'resume_download'
  | 'avatar_play'
  | 'contact_submit'
  | 'recruiter_mode_view'
  | 'voice_agent_session';

export interface AnalyticsEvent {
  eventId: string;
  portfolioId: string;
  portfolioSlug?: string;
  ownerId?: string;
  eventType: AnalyticsEventType;
  timestamp: string;
  metadata: {
    visitorHash: string;
    section?: string;
    projectName?: string;
    referrerSource: 'Direct' | 'LinkedIn' | 'GitHub' | 'Search' | 'Other';
  };
}

export interface AnalyticsSummary {
  totalViews: number;
  uniqueVisitors: number;
  projectClicks: number;
  contactSubmissions: number;
  resumeDownloads: number;
  avatarPlays: number;
  recruiterInteractions: number;
  voiceAgentConversations: number;
  viewsOverTime: Array<{ date: string; views: number; unique: number }>;
  topSections: Array<{ section: string; count: number }>;
  topProjects: Array<{ projectName: string; clicks: number }>;
  referrers: Array<{ source: string; count: number }>;
  recentActivity: Array<{ eventType: string; detail: string; timestamp: string }>;
}

export interface ContactMessage {
  messageId: string;
  portfolioId: string;
  portfolioSlug?: string;
  portfolioTitle: string;
  ownerId: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
  status: 'unread' | 'read';
  createdAt: string;
}

export interface ActivityLogItem {
  id: string;
  userId: string;
  type:
    | 'resume_uploaded'
    | 'resume_improved'
    | 'profile_approved'
    | 'portfolio_created'
    | 'portfolio_published'
    | 'job_matched'
    | 'message_received';
  title: string;
  detail: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  detail: string;
  read: boolean;
  createdAt: string;
}

export interface AvatarProviderStatus {
  id: AvatarProviderType;
  name: string;
  description: string;
  configured: boolean;
  requiresCredentials: boolean;
  envVarName?: string;
  capabilities: string[];
}

export interface VoiceAgentStatus {
  provider: 'elevenlabs';
  configured: boolean;
  agentIdConfigured: boolean;
  apiKeyConfigured: boolean;
  supportedLanguages: Array<{ code: string; label: string }>;
  message: string;
}

export interface VoiceAgentSessionContext {
  language: 'en' | 'hi';
  firstMessage: string;
  systemPrompt: string;
  dynamicVariables: Record<string, string>;
}

export interface VoiceAgentSessionResponse {
  configured: boolean;
  status:
    | 'ready'
    | 'awaiting_credentials'
    | 'quota_exceeded'
    | 'not_found'
    | 'disabled'
    | 'upstream_error';
  fallbackMode?: 'text_qa';
  signedUrl?: string;
  sessionContext?: VoiceAgentSessionContext;
  message: string;
}

export interface PublicPortfolioSnapshot {
  portfolioId: string;
  userId: string;
  slug: string;
  title: string;
  targetRole: string;
  templateId: TemplateId;
  profileData: ExtractedProfile;
  content: PortfolioContent;
  theme: PortfolioTheme;
  visibility: PortfolioVisibility;
  seo: PortfolioSEO;
  publicationStatus: 'published';
  resumeDownloadUrl?: string;
  resumeFileName?: string;
  publishedAt?: string;
  updatedAt: string;
  avatarPresenter?: {
    avatarStyle: 'executive' | 'minimal_card' | 'studio_portrait';
    voice: string;
    language: string;
    script: string;
    sectionScripts: {
      intro: string;
      skills: string;
      experience: string;
      projects: string;
    };
    provider: string;
    generationStatus: string;
    videoUrl: string;
  } | null;
}
