import { updateProfile, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  stripUndefined,
  toIsoString,
  withFirestoreRetry,
} from '../lib/firebase';
import { deleteStoragePath, uploadResumeBytesToStorage } from './storageService';
import type {
  ActivityLogItem,
  AnalyticsEvent,
  AnalyticsEventType,
  AnalyticsSummary,
  AvatarPresenterSettings,
  ContactMessage,
  ExtractedProfile,
  JobMatchAnalysis,
  NotificationItem,
  PlanTier,
  PortfolioContent,
  PortfolioRecord,
  PortfolioSectionId,
  PublicPortfolioSnapshot,
  ResumeBulletSuggestion,
  ResumeImprovementReport,
  ResumeRecord,
  SubscriptionRecord,
  TemplateId,
  UserAccount,
  WritingTone,
} from '../types';

export const ADMIN_EMAIL = 'mahendrasinghm380@gmail.com';

export const PLAN_LIMITS: Record<
  PlanTier,
  SubscriptionRecord['usageLimits']
> = {
  free: {
    maxPortfolios: 2,
    maxResumes: 3,
    aiEditsPerMonth: 25,
    resumeAnalysesPerMonth: 5,
    jobMatchesPerMonth: 5,
    jobMatchingEnabled: true,
    customThemeEnabled: true,
    externalAvatarVideoEnabled: false,
  },
  pro: {
    maxPortfolios: 10,
    maxResumes: 15,
    aiEditsPerMonth: 250,
    resumeAnalysesPerMonth: 50,
    jobMatchesPerMonth: 60,
    jobMatchingEnabled: true,
    customThemeEnabled: true,
    externalAvatarVideoEnabled: false,
  },
  career_pro: {
    maxPortfolios: 100,
    maxResumes: 50,
    aiEditsPerMonth: 1000,
    resumeAnalysesPerMonth: 250,
    jobMatchesPerMonth: 250,
    jobMatchingEnabled: true,
    customThemeEnabled: true,
    externalAvatarVideoEnabled: true,
  },
};

export const DEFAULT_SECTION_ORDER: PortfolioSectionId[] = [
  'about',
  'skills',
  'experience',
  'projects',
  'education',
  'certifications',
  'achievements',
  'contact',
];

export function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

export function slugify(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function defaultAvatarSettingsForUser(
  userId: string,
  fullName: string
): AvatarPresenterSettings {
  return {
    userId,
    provider: 'browser_speech',
    avatarStyle: 'studio_portrait',
    voice: 'default',
    language: 'en-US',
    script: `Hello, I am ${fullName || 'a candidate'}. Welcome to my portfolio. Explore my featured projects, technical skills, and work experience below.`,
    sectionScripts: {
      intro: `Hello, I am ${fullName || 'a candidate'}. Welcome to my interactive portfolio.`,
      skills: 'Here is an overview of my core skills and technical competencies.',
      experience: 'Let me walk you through my professional experience and impact.',
      projects: 'These featured projects demonstrate how I solve real problems.',
    },
    enabledOnPublic: true,
    generationStatus: 'ready_browser',
    videoUrl: '',
    updatedAt: new Date().toISOString(),
  };
}

function mapUserDoc(data: Record<string, unknown>, fallbackUid: string): UserAccount {
  const privacy = (data.privacyDefaults as Record<string, unknown>) || {};
  return {
    uid: String(data.uid || fallbackUid),
    fullName: String(data.fullName || 'User'),
    email: String(data.email || ''),
    photoURL: String(data.photoURL || ''),
    professionalRole: String(data.professionalRole || ''),
    primaryGoal: String(data.primaryGoal || ''),
    location: String(data.location || ''),
    onboardingCompleted: Boolean(data.onboardingCompleted),
    isDemo: Boolean(data.isDemo),
    privacyDefaults: {
      showEmailByDefault: privacy.showEmailByDefault !== false,
      showPhoneByDefault: Boolean(privacy.showPhoneByDefault),
      allowResumeDownloadByDefault: Boolean(privacy.allowResumeDownloadByDefault),
    },
    createdAt: toIsoString(data.createdAt, new Date().toISOString()),
    updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
  };
}

function mapSubscriptionDoc(
  data: Record<string, unknown>,
  fallbackUid: string
): SubscriptionRecord {
  const plan = (['free', 'pro', 'career_pro'].includes(String(data.plan))
    ? data.plan
    : 'free') as PlanTier;
  const limits = (data.usageLimits as SubscriptionRecord['usageLimits']) || PLAN_LIMITS[plan];
  return {
    subscriptionId: String(data.subscriptionId || `sub_${fallbackUid}`),
    userId: String(data.userId || fallbackUid),
    plan,
    status:
      data.status === 'inactive_billing_pending'
        ? 'inactive_billing_pending'
        : 'active',
    billingProviderConfigured: Boolean(data.billingProviderConfigured),
    usageLimits: {
      maxPortfolios: Number(limits.maxPortfolios ?? PLAN_LIMITS[plan].maxPortfolios),
      maxResumes: Number(limits.maxResumes ?? PLAN_LIMITS[plan].maxResumes),
      aiEditsPerMonth: Number(
        limits.aiEditsPerMonth ?? PLAN_LIMITS[plan].aiEditsPerMonth
      ),
      jobMatchingEnabled: limits.jobMatchingEnabled !== false,
      customThemeEnabled: limits.customThemeEnabled !== false,
      externalAvatarVideoEnabled: Boolean(limits.externalAvatarVideoEnabled),
    },
    createdAt: toIsoString(data.createdAt, new Date().toISOString()),
    updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
  };
}

function mapResumeDoc(data: Record<string, unknown>, docId: string): ResumeRecord {
  return {
    resumeId: String(data.resumeId || docId),
    userId: String(data.userId || ''),
    fileName: String(data.fileName || ''),
    mimeType: String(data.mimeType || 'application/pdf'),
    fileSize: Number(data.fileSize || 0),
    storagePath: String(data.storagePath || ''),
    downloadUrl: data.downloadUrl ? String(data.downloadUrl) : undefined,
    parsingStatus: (data.parsingStatus as ResumeRecord['parsingStatus']) || 'parsed',
    parsingError: data.parsingError ? String(data.parsingError) : undefined,
    rawTextLength: Number(data.rawTextLength || 0),
    extractedProfile: data.extractedProfile as ExtractedProfile,
    approvedProfile: (data.approvedProfile as ExtractedProfile | null) || null,
    approved: Boolean(data.approved),
    originalResumeId: data.originalResumeId ? String(data.originalResumeId) : undefined,
    isImprovedVersion: Boolean(data.isImprovedVersion),
    versionLabel: data.versionLabel ? String(data.versionLabel) : undefined,
    createdAt: toIsoString(data.createdAt, new Date().toISOString()),
    updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
  };
}

function mapPortfolioDoc(
  data: Record<string, unknown>,
  docId: string
): PortfolioRecord {
  return {
    portfolioId: String(data.portfolioId || docId),
    userId: String(data.userId || ''),
    resumeId: String(data.resumeId || ''),
    title: String(data.title || 'Portfolio'),
    targetRole: String(data.targetRole || 'Professional'),
    slug: String(data.slug || docId),
    templateId: (data.templateId as TemplateId) || 'modern-professional',
    tone: (data.tone as WritingTone) || 'professional',
    profileData: data.profileData as ExtractedProfile,
    content: data.content as PortfolioContent,
    theme: data.theme as PortfolioRecord['theme'],
    visibility: data.visibility as PortfolioRecord['visibility'],
    seo: data.seo as PortfolioRecord['seo'],
    publicationStatus:
      data.publicationStatus === 'published' ? 'published' : 'draft',
    customDomainConfigured: Boolean(data.customDomainConfigured),
    customDomain: data.customDomain ? String(data.customDomain) : undefined,
    createdAt: toIsoString(data.createdAt, new Date().toISOString()),
    updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
    publishedAt: data.publishedAt ? toIsoString(data.publishedAt) : undefined,
  };
}

// ---------------------------------------------------------------------------
// User Bootstrap & Profile Operations
// ---------------------------------------------------------------------------
export async function getUserAccount(uid: string): Promise<UserAccount | null> {
  const path = `users/${uid}`;
  try {
    const snap = await withFirestoreRetry(() => getDoc(doc(db, 'users', uid)));
    if (!snap.exists()) return null;
    return mapUserDoc(snap.data(), uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function ensureUserBootstrap(
  fbUser: FirebaseUser,
  fullNameOverride?: string
): Promise<UserAccount> {
  const uid = fbUser.uid;
  const existing = await getUserAccount(uid);

  const fallbackName =
    (fullNameOverride || fbUser.displayName || fbUser.email?.split('@')[0] || 'Creator')
      .trim()
      .slice(0, 120);

  if (existing) {
    return existing;
  }

  // Only create user/subscription/avatar docs once email is verified (per firestore.rules)
  if (!fbUser.emailVerified) {
    return {
      uid,
      fullName: fallbackName,
      email: fbUser.email || '',
      photoURL: fbUser.photoURL || '',
      professionalRole: '',
      primaryGoal: '',
      location: '',
      onboardingCompleted: false,
      isDemo: false,
      privacyDefaults: {
        showEmailByDefault: true,
        showPhoneByDefault: false,
        allowResumeDownloadByDefault: false,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  const userPayload = stripUndefined({
    uid,
    fullName: fallbackName,
    email: (fbUser.email || '').toLowerCase(),
    photoURL: (fbUser.photoURL || '').slice(0, 2000),
    professionalRole: '',
    primaryGoal: '',
    location: '',
    onboardingCompleted: false,
    isDemo: false,
    privacyDefaults: {
      showEmailByDefault: true,
      showPhoneByDefault: false,
      allowResumeDownloadByDefault: false,
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await withFirestoreRetry(() => setDoc(doc(db, 'users', uid), userPayload));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }

  // Bootstrap free subscription
  try {
    const subRef = doc(db, 'subscriptions', uid);
    const subSnap = await getDoc(subRef);
    if (!subSnap.exists()) {
      await withFirestoreRetry(() =>
        setDoc(subRef, {
          subscriptionId: `sub_${uid}`,
          userId: uid,
          plan: 'free',
          status: 'active',
          billingProviderConfigured: false,
          usageLimits: PLAN_LIMITS.free,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `subscriptions/${uid}`);
  }

  // Bootstrap avatar presenter defaults
  try {
    const avRef = doc(db, 'avatarSettings', uid);
    const avSnap = await getDoc(avRef);
    if (!avSnap.exists()) {
      const defaults = defaultAvatarSettingsForUser(uid, fallbackName);
      await withFirestoreRetry(() =>
        setDoc(avRef, {
          userId: uid,
          provider: defaults.provider,
          avatarStyle: defaults.avatarStyle,
          voice: defaults.voice,
          language: defaults.language,
          script: defaults.script,
          sectionScripts: defaults.sectionScripts,
          enabledOnPublic: defaults.enabledOnPublic,
          generationStatus: defaults.generationStatus,
          videoUrl: '',
          updatedAt: serverTimestamp(),
        })
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `avatarSettings/${uid}`);
  }

  return (await getUserAccount(uid)) || mapUserDoc(userPayload, uid);
}

export async function updateUserOnboarding(
  uid: string,
  payload: {
    professionalRole?: string;
    primaryGoal?: string;
    onboardingCompleted: boolean;
  }
): Promise<UserAccount> {
  const path = `users/${uid}`;
  try {
    await withFirestoreRetry(() =>
      updateDoc(
        doc(db, 'users', uid),
        stripUndefined({
          professionalRole: payload.professionalRole?.slice(0, 120),
          primaryGoal: payload.primaryGoal?.slice(0, 120),
          onboardingCompleted: Boolean(payload.onboardingCompleted),
          updatedAt: serverTimestamp(),
        })
      )
    );
    const updated = await getUserAccount(uid);
    if (!updated) throw new Error('User profile missing after update.');
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateUserProfileAndPrivacy(
  uid: string,
  patch: Partial<
    Pick<
      UserAccount,
      'fullName' | 'professionalRole' | 'location' | 'photoURL' | 'privacyDefaults'
    >
  >
): Promise<UserAccount> {
  const path = `users/${uid}`;
  try {
    await withFirestoreRetry(() =>
      updateDoc(
        doc(db, 'users', uid),
        stripUndefined({
          ...(patch.fullName !== undefined
            ? { fullName: patch.fullName.trim().slice(0, 120) || 'Creator' }
            : {}),
          ...(patch.professionalRole !== undefined
            ? { professionalRole: patch.professionalRole.trim().slice(0, 120) }
            : {}),
          ...(patch.location !== undefined
            ? { location: patch.location.trim().slice(0, 120) }
            : {}),
          ...(patch.photoURL !== undefined
            ? { photoURL: patch.photoURL.trim().slice(0, 2000) }
            : {}),
          ...(patch.privacyDefaults !== undefined
            ? { privacyDefaults: patch.privacyDefaults }
            : {}),
          updatedAt: serverTimestamp(),
        })
      )
    );
    if (
      patch.fullName !== undefined &&
      auth.currentUser &&
      auth.currentUser.uid === uid
    ) {
      const nextName = patch.fullName.trim().slice(0, 120) || 'Creator';
      try {
        await updateProfile(auth.currentUser, { displayName: nextName });
      } catch {
        // Non-fatal if Firebase Auth profile sync fails
      }
    }
    const updated = await getUserAccount(uid);
    if (!updated) throw new Error('User profile missing.');
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getSubscription(uid: string): Promise<SubscriptionRecord | null> {
  const path = `subscriptions/${uid}`;
  try {
    const snap = await withFirestoreRetry(() =>
      getDoc(doc(db, 'subscriptions', uid))
    );
    if (!snap.exists()) return null;
    return mapSubscriptionDoc(snap.data(), uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

// ---------------------------------------------------------------------------
// Activity & Notification Logging
// ---------------------------------------------------------------------------
export async function logActivity(
  userId: string,
  type: ActivityLogItem['type'],
  title: string,
  detail: string
): Promise<void> {
  const id = randomId('act');
  const path = `activities/${id}`;
  try {
    await setDoc(doc(db, 'activities', id), {
      id,
      userId,
      type: type.slice(0, 60),
      title: title.slice(0, 200),
      detail: detail.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listActivities(userId: string): Promise<ActivityLogItem[]> {
  try {
    const q = query(collection(db, 'activities'), where('userId', '==', userId));
    const snap = await withFirestoreRetry(() => getDocs(q));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          userId: String(data.userId || userId),
          type: (data.type as ActivityLogItem['type']) || 'portfolio_created',
          title: String(data.title || ''),
          detail: String(data.detail || ''),
          createdAt: toIsoString(data.createdAt, new Date().toISOString()),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'activities');
  }
}

export async function createNotification(
  userId: string,
  type: string,
  title: string,
  detail: string
): Promise<void> {
  const id = randomId('notif');
  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      id,
      userId,
      type: type.slice(0, 60),
      title: title.slice(0, 200),
      detail: detail.slice(0, 400),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listNotifications(
  userId: string
): Promise<NotificationItem[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('userId', '==', userId)
    );
    const snap = await withFirestoreRetry(() => getDocs(q));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          userId: String(data.userId || userId),
          type: String(data.type || 'info'),
          title: String(data.title || ''),
          detail: String(data.detail || ''),
          read: Boolean(data.read),
          createdAt: toIsoString(data.createdAt, new Date().toISOString()),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 25);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(
  notificationId: string
): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const items = await listNotifications(userId);
  const unread = items.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const item of unread) {
      batch.update(doc(db, 'notifications', item.id), { read: true });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

// ---------------------------------------------------------------------------
// Resumes CRUD
// ---------------------------------------------------------------------------
export async function listResumes(userId: string): Promise<ResumeRecord[]> {
  try {
    const q = query(collection(db, 'resumes'), where('userId', '==', userId));
    const snap = await withFirestoreRetry(() => getDocs(q));
    return snap.docs
      .map((d) => mapResumeDoc(d.data(), d.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'resumes');
  }
}

export async function getResumeById(
  resumeId: string
): Promise<ResumeRecord | null> {
  const path = `resumes/${resumeId}`;
  try {
    const snap = await withFirestoreRetry(() =>
      getDoc(doc(db, 'resumes', resumeId))
    );
    if (!snap.exists()) return null;
    return mapResumeDoc(snap.data(), snap.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveNewResumeRecord(
  record: Omit<ResumeRecord, 'createdAt' | 'updatedAt'>
): Promise<ResumeRecord> {
  const path = `resumes/${record.resumeId}`;
  try {
    await withFirestoreRetry(() =>
      setDoc(
        doc(db, 'resumes', record.resumeId),
        stripUndefined({
          resumeId: record.resumeId,
          userId: record.userId,
          fileName: record.fileName.slice(0, 240),
          mimeType: record.mimeType.slice(0, 140),
          fileSize: Math.max(0, Math.round(record.fileSize)),
          storagePath: record.storagePath.slice(0, 500),
          downloadUrl: record.downloadUrl?.slice(0, 2000),
          parsingStatus: record.parsingStatus,
          parsingError: record.parsingError?.slice(0, 1000),
          rawTextLength: Math.max(0, Math.round(record.rawTextLength)),
          extractedProfile: record.extractedProfile,
          approvedProfile: record.approvedProfile,
          approved: Boolean(record.approved),
          ...(record.originalResumeId
            ? { originalResumeId: record.originalResumeId.slice(0, 128) }
            : {}),
          ...(record.isImprovedVersion !== undefined
            ? { isImprovedVersion: Boolean(record.isImprovedVersion) }
            : {}),
          ...(record.versionLabel
            ? { versionLabel: record.versionLabel.slice(0, 120) }
            : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
    );
    if (record.parsingStatus === 'parsed') {
      await logActivity(
        record.userId,
        record.isImprovedVersion ? 'resume_improved' : 'resume_uploaded',
        record.isImprovedVersion
          ? `Saved improved resume: ${record.fileName}`
          : `Parsed resume: ${record.fileName}`,
        record.isImprovedVersion
          ? `Improved version (${record.versionLabel || 'AI Refined'}) saved alongside original`
          : 'Ready for profile review and approval'
      );
    }
    const created = await getResumeById(record.resumeId);
    if (!created) throw new Error('Saved resume could not be read back.');
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveImprovedResumeVersion(
  originalResume: ResumeRecord,
  improvedProfile: ExtractedProfile,
  versionLabel = 'AI Improved'
): Promise<ResumeRecord> {
  const newResumeId = randomId('res');
  const baseName = originalResume.fileName.replace(/\.(pdf|docx)$/i, '');
  const extMatch = originalResume.fileName.match(/\.(pdf|docx)$/i);
  const suffix = extMatch ? extMatch[0] : '';
  const newFileName = `${baseName} (${versionLabel})${suffix}`.slice(0, 240);

  return saveNewResumeRecord({
    resumeId: newResumeId,
    userId: originalResume.userId,
    fileName: newFileName,
    mimeType: originalResume.mimeType,
    fileSize: originalResume.fileSize,
    storagePath: '',
    parsingStatus: 'parsed',
    rawTextLength: originalResume.rawTextLength,
    extractedProfile: improvedProfile,
    approvedProfile: improvedProfile,
    approved: true,
    originalResumeId: originalResume.originalResumeId || originalResume.resumeId,
    isImprovedVersion: true,
    versionLabel: versionLabel.slice(0, 120),
  });
}

export async function updateResumeParsingOrReplacement(
  resumeId: string,
  patch: Partial<
    Pick<
      ResumeRecord,
      | 'fileName'
      | 'mimeType'
      | 'fileSize'
      | 'storagePath'
      | 'downloadUrl'
      | 'parsingStatus'
      | 'parsingError'
      | 'rawTextLength'
      | 'extractedProfile'
      | 'approvedProfile'
      | 'approved'
    >
  >
): Promise<ResumeRecord> {
  const path = `resumes/${resumeId}`;
  try {
    await withFirestoreRetry(() =>
      updateDoc(
        doc(db, 'resumes', resumeId),
        stripUndefined({
          ...patch,
          ...(patch.parsingError === undefined ? { parsingError: '' } : {}),
          updatedAt: serverTimestamp(),
        })
      )
    );
    const updated = await getResumeById(resumeId);
    if (!updated) throw new Error('Resume not found after update.');
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveAndApproveResumeProfile(
  resume: ResumeRecord,
  profile: ExtractedProfile,
  approve: boolean
): Promise<ResumeRecord> {
  const path = `resumes/${resume.resumeId}`;
  try {
    await withFirestoreRetry(() =>
      updateDoc(
        doc(db, 'resumes', resume.resumeId),
        stripUndefined({
          extractedProfile: profile,
          ...(approve
            ? { approvedProfile: profile, approved: true }
            : {}),
          updatedAt: serverTimestamp(),
        })
      )
    );
    if (approve) {
      await logActivity(
        resume.userId,
        'profile_approved',
        `Approved profile from ${resume.fileName}`,
        `${profile.technicalSkills.length || profile.skills.length} skills · ${profile.workExperience.length} roles · ${profile.projects.length} projects`
      );
    }
    const updated = await getResumeById(resume.resumeId);
    if (!updated) throw new Error('Resume not found.');
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteResumeRecord(resume: ResumeRecord): Promise<void> {
  const path = `resumes/${resume.resumeId}`;
  if (resume.storagePath) {
    await deleteStoragePath(resume.storagePath);
  }
  try {
    await withFirestoreRetry(() =>
      deleteDoc(doc(db, 'resumes', resume.resumeId))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// AI Resume Improvement Reports CRUD
// ---------------------------------------------------------------------------
function mapResumeImprovementDoc(
  data: Record<string, unknown>,
  docId: string
): ResumeImprovementReport {
  const fmt = (data.formattingAnalysis as Record<string, unknown>) || {};
  return {
    improvementId: String(data.improvementId || docId),
    resumeId: String(data.resumeId || ''),
    userId: String(data.userId || ''),
    targetRole: String(data.targetRole || ''),
    overallScore: Number(data.overallScore ?? 0),
    atsScore: Number(data.atsScore ?? 0),
    scoreDisclaimer: String(
      data.scoreDisclaimer ||
        'AI-generated estimates for guidance only — does not guarantee recruiter or ATS outcomes.'
    ),
    formattingAnalysis: {
      score: Number(fmt.score ?? 0),
      strengths: Array.isArray(fmt.strengths) ? fmt.strengths.map(String) : [],
      issues: Array.isArray(fmt.issues) ? fmt.issues.map(String) : [],
    },
    missingSections: Array.isArray(data.missingSections)
      ? data.missingSections.map(String)
      : [],
    missingSkills: Array.isArray(data.missingSkills)
      ? data.missingSkills.map(String)
      : [],
    weakBullets: Array.isArray(data.weakBullets)
      ? (data.weakBullets as ResumeBulletSuggestion[])
      : [],
    grammarIssues: Array.isArray(data.grammarIssues)
      ? (data.grammarIssues as ResumeImprovementReport['grammarIssues'])
      : [],
    sectionFeedback: Array.isArray(data.sectionFeedback)
      ? (data.sectionFeedback as ResumeImprovementReport['sectionFeedback'])
      : [],
    actionableRecommendations: Array.isArray(data.actionableRecommendations)
      ? data.actionableRecommendations.map(String)
      : [],
    createdAt: toIsoString(data.createdAt, new Date().toISOString()),
    updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
  };
}

export async function listResumeImprovements(
  userId: string
): Promise<ResumeImprovementReport[]> {
  try {
    const q = query(
      collection(db, 'resumeImprovements'),
      where('userId', '==', userId)
    );
    const snap = await withFirestoreRetry(() => getDocs(q));
    return snap.docs
      .map((d) => mapResumeImprovementDoc(d.data(), d.id))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'resumeImprovements');
  }
}

export async function createResumeImprovementReport(
  report: Omit<ResumeImprovementReport, 'createdAt' | 'updatedAt'>
): Promise<ResumeImprovementReport> {
  const path = `resumeImprovements/${report.improvementId}`;
  try {
    await withFirestoreRetry(() =>
      setDoc(
        doc(db, 'resumeImprovements', report.improvementId),
        stripUndefined({
          improvementId: report.improvementId,
          resumeId: report.resumeId,
          userId: report.userId,
          targetRole: report.targetRole.slice(0, 160),
          overallScore: Math.max(0, Math.min(100, Math.round(report.overallScore))),
          atsScore: Math.max(0, Math.min(100, Math.round(report.atsScore))),
          scoreDisclaimer: report.scoreDisclaimer.slice(0, 400),
          formattingAnalysis: report.formattingAnalysis,
          missingSections: report.missingSections,
          missingSkills: report.missingSkills,
          weakBullets: report.weakBullets,
          grammarIssues: report.grammarIssues,
          sectionFeedback: report.sectionFeedback,
          actionableRecommendations: report.actionableRecommendations,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
    );
    const snap = await getDoc(doc(db, 'resumeImprovements', report.improvementId));
    return snap.exists()
      ? mapResumeImprovementDoc(snap.data(), snap.id)
      : {
          ...report,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateResumeImprovementBullets(
  improvementId: string,
  weakBullets: ResumeBulletSuggestion[]
): Promise<void> {
  const path = `resumeImprovements/${improvementId}`;
  try {
    await withFirestoreRetry(() =>
      updateDoc(doc(db, 'resumeImprovements', improvementId), {
        weakBullets,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteResumeImprovementReport(
  improvementId: string
): Promise<void> {
  const path = `resumeImprovements/${improvementId}`;
  try {
    await withFirestoreRetry(() =>
      deleteDoc(doc(db, 'resumeImprovements', improvementId))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Portfolios & Public Snapshots CRUD
// ---------------------------------------------------------------------------
export async function listPortfolios(
  userId: string
): Promise<PortfolioRecord[]> {
  try {
    const q = query(
      collection(db, 'portfolios'),
      where('userId', '==', userId)
    );
    const snap = await withFirestoreRetry(() => getDocs(q));
    return snap.docs
      .map((d) => mapPortfolioDoc(d.data(), d.id))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'portfolios');
  }
}

export async function getPortfolioById(
  portfolioId: string
): Promise<PortfolioRecord | null> {
  const path = `portfolios/${portfolioId}`;
  try {
    const snap = await withFirestoreRetry(() =>
      getDoc(doc(db, 'portfolios', portfolioId))
    );
    if (!snap.exists()) return null;
    return mapPortfolioDoc(snap.data(), snap.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function isPublicSlugAvailable(
  slug: string,
  currentPortfolioId?: string
): Promise<boolean> {
  const clean = slugify(slug);
  if (clean.length < 3) return false;
  try {
    const snap = await getDoc(doc(db, 'publicPortfolios', clean));
    if (!snap.exists()) return true;
    const data = snap.data();
    return Boolean(currentPortfolioId && data.portfolioId === currentPortfolioId);
  } catch {
    return false;
  }
}

export async function generateUniquePortfolioSlug(base: string): Promise<string> {
  const clean = slugify(base) || 'portfolio';
  const baseValid = clean.length >= 3 ? clean : `${clean}-site`;
  let candidate = baseValid;
  let suffix = 1;
  while (suffix < 20) {
    const ok = await isPublicSlugAvailable(candidate);
    if (ok) return candidate;
    candidate = `${baseValid.slice(0, 50)}-${suffix++}`;
  }
  return `${baseValid.slice(0, 44)}-${randomId('s')}`;
}

export async function createPortfolioRecord(
  portfolio: Omit<PortfolioRecord, 'createdAt' | 'updatedAt'>
): Promise<PortfolioRecord> {
  const path = `portfolios/${portfolio.portfolioId}`;
  try {
    await withFirestoreRetry(() =>
      setDoc(
        doc(db, 'portfolios', portfolio.portfolioId),
        stripUndefined({
          portfolioId: portfolio.portfolioId,
          userId: portfolio.userId,
          resumeId: portfolio.resumeId,
          title: portfolio.title.slice(0, 160),
          targetRole: portfolio.targetRole.slice(0, 160),
          slug: portfolio.slug,
          templateId: portfolio.templateId,
          tone: portfolio.tone,
          profileData: portfolio.profileData,
          content: portfolio.content,
          theme: portfolio.theme,
          visibility: portfolio.visibility,
          seo: portfolio.seo,
          publicationStatus: portfolio.publicationStatus,
          customDomainConfigured: Boolean(portfolio.customDomainConfigured),
          ...(portfolio.customDomain
            ? { customDomain: portfolio.customDomain.slice(0, 200) }
            : {}),
          ...(portfolio.publishedAt ? { publishedAt: portfolio.publishedAt } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
    );
    await logActivity(
      portfolio.userId,
      'portfolio_created',
      `Created "${portfolio.title}"`,
      `Template: ${portfolio.templateId} · Tone: ${portfolio.tone}`
    );
    const created = await getPortfolioById(portfolio.portfolioId);
    if (!created) throw new Error('Portfolio could not be read back.');
    return created;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

async function syncPublicSnapshot(
  portfolio: PortfolioRecord,
  previousSlug?: string
): Promise<void> {
  if (previousSlug && previousSlug !== portfolio.slug) {
    try {
      await deleteDoc(doc(db, 'publicPortfolios', previousSlug));
    } catch {
      // ignore if previous snapshot did not exist
    }
  }

  if (portfolio.publicationStatus !== 'published') {
    try {
      await deleteDoc(doc(db, 'publicPortfolios', portfolio.slug));
    } catch {
      // ignore if not published yet
    }
    return;
  }

  const [avatar, resume] = await Promise.all([
    getAvatarSettings(portfolio.userId).catch(() => null),
    portfolio.resumeId
      ? getResumeById(portfolio.resumeId).catch(() => null)
      : Promise.resolve(null),
  ]);

  const safeProfile: ExtractedProfile = {
    ...portfolio.profileData,
    email: portfolio.visibility.showEmail ? portfolio.profileData.email : '',
    phone: portfolio.visibility.showPhone ? portfolio.profileData.phone : '',
  };

  const publicPayload = stripUndefined({
    portfolioId: portfolio.portfolioId,
    userId: portfolio.userId,
    slug: portfolio.slug,
    title: portfolio.title.slice(0, 160),
    targetRole: portfolio.targetRole.slice(0, 160),
    templateId: portfolio.templateId,
    profileData: safeProfile,
    content: portfolio.content,
    theme: portfolio.theme,
    visibility: portfolio.visibility,
    seo: portfolio.seo,
    publicationStatus: 'published',
    ...(portfolio.visibility.allowResumeDownload && resume?.downloadUrl
      ? {
          resumeDownloadUrl: resume.downloadUrl.slice(0, 2000),
          resumeFileName: resume.fileName.slice(0, 240),
        }
      : { resumeDownloadUrl: '', resumeFileName: '' }),
    avatarPresenter:
      portfolio.visibility.showAvatarPresenter && avatar?.enabledOnPublic
        ? {
            avatarStyle: avatar.avatarStyle,
            voice: avatar.voice,
            language: avatar.language,
            script: avatar.script,
            sectionScripts: avatar.sectionScripts,
            provider: avatar.provider,
            generationStatus: avatar.generationStatus,
            videoUrl: avatar.videoUrl,
          }
        : null,
    publishedAt: portfolio.publishedAt || new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });

  const pubPath = `publicPortfolios/${portfolio.slug}`;
  try {
    await withFirestoreRetry(() =>
      setDoc(doc(db, 'publicPortfolios', portfolio.slug), publicPayload)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, pubPath);
  }
}

export async function updatePortfolioRecord(
  portfolio: PortfolioRecord,
  previousSlug?: string
): Promise<PortfolioRecord> {
  const cleanSlug = slugify(portfolio.slug);
  if (cleanSlug.length < 3) {
    throw new Error('Public URL slug must be at least 3 characters (a-z, 0-9, hyphens).');
  }
  if (cleanSlug !== previousSlug) {
    const available = await isPublicSlugAvailable(cleanSlug, portfolio.portfolioId);
    if (!available) {
      throw new Error('That public URL slug is already taken.');
    }
  }

  const normalized: PortfolioRecord = {
    ...portfolio,
    slug: cleanSlug,
    title: portfolio.title.trim().slice(0, 160) || 'Portfolio',
    targetRole: portfolio.targetRole.trim().slice(0, 160) || 'Professional',
  };

  const path = `portfolios/${normalized.portfolioId}`;
  try {
    await withFirestoreRetry(() =>
      updateDoc(
        doc(db, 'portfolios', normalized.portfolioId),
        stripUndefined({
          title: normalized.title,
          targetRole: normalized.targetRole,
          slug: normalized.slug,
          templateId: normalized.templateId,
          tone: normalized.tone,
          profileData: normalized.profileData,
          content: normalized.content,
          theme: normalized.theme,
          visibility: normalized.visibility,
          seo: normalized.seo,
          publicationStatus: normalized.publicationStatus,
          customDomainConfigured: Boolean(normalized.customDomainConfigured),
          ...(normalized.customDomain !== undefined
            ? { customDomain: normalized.customDomain.trim().slice(0, 200) }
            : {}),
          ...(normalized.publishedAt ? { publishedAt: normalized.publishedAt } : {}),
          updatedAt: serverTimestamp(),
        })
      )
    );
    await syncPublicSnapshot(normalized, previousSlug);
    const updated = await getPortfolioById(normalized.portfolioId);
    if (!updated) throw new Error('Portfolio missing after update.');
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function publishPortfolioRecord(
  portfolio: PortfolioRecord,
  publish: boolean
): Promise<PortfolioRecord> {
  const next: PortfolioRecord = {
    ...portfolio,
    publicationStatus: publish ? 'published' : 'draft',
    publishedAt: publish
      ? portfolio.publishedAt || new Date().toISOString()
      : portfolio.publishedAt,
  };
  const updated = await updatePortfolioRecord(next, portfolio.slug);
  await logActivity(
    portfolio.userId,
    'portfolio_published',
    `${publish ? 'Published' : 'Unpublished'} "${updated.title}"`,
    publish ? `Live at /p/${updated.slug}` : 'Moved back to private draft'
  );
  return updated;
}

export async function duplicatePortfolioRecord(
  source: PortfolioRecord,
  newTitle?: string
): Promise<PortfolioRecord> {
  const slug = await generateUniquePortfolioSlug(`${source.slug}-v2`);
  return createPortfolioRecord({
    portfolioId: randomId('port'),
    userId: source.userId,
    resumeId: source.resumeId,
    title: (newTitle || `${source.title} (Copy)`).slice(0, 160),
    targetRole: source.targetRole,
    slug,
    templateId: source.templateId,
    tone: source.tone,
    profileData: source.profileData,
    content: source.content,
    theme: source.theme,
    visibility: source.visibility,
    seo: source.seo,
    publicationStatus: 'draft',
    customDomainConfigured: false,
  });
}

export async function deletePortfolioRecord(
  portfolio: PortfolioRecord
): Promise<void> {
  if (portfolio.publicationStatus === 'published') {
    try {
      await deleteDoc(doc(db, 'publicPortfolios', portfolio.slug));
    } catch {
      // ignore if missing
    }
  }
  const path = `portfolios/${portfolio.portfolioId}`;
  try {
    await withFirestoreRetry(() =>
      deleteDoc(doc(db, 'portfolios', portfolio.portfolioId))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Public Portfolio Access, Analytics Tracking & Contact Submission
// ---------------------------------------------------------------------------
export async function getPublicPortfolioBySlug(
  slug: string
): Promise<PublicPortfolioSnapshot | null> {
  const clean = slugify(slug);
  if (clean.length < 3) return null;
  const path = `publicPortfolios/${clean}`;
  try {
    const snap = await withFirestoreRetry(() =>
      getDoc(doc(db, 'publicPortfolios', clean))
    );
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data.publicationStatus !== 'published') return null;
    return {
      portfolioId: String(data.portfolioId),
      userId: String(data.userId),
      slug: String(data.slug || clean),
      title: String(data.title || 'Portfolio'),
      targetRole: String(data.targetRole || ''),
      templateId: (data.templateId as TemplateId) || 'modern-professional',
      profileData: data.profileData as ExtractedProfile,
      content: data.content as PortfolioContent,
      theme: data.theme as PortfolioRecord['theme'],
      visibility: data.visibility as PortfolioRecord['visibility'],
      seo: data.seo as PortfolioRecord['seo'],
      publicationStatus: 'published',
      resumeDownloadUrl: data.resumeDownloadUrl
        ? String(data.resumeDownloadUrl)
        : undefined,
      resumeFileName: data.resumeFileName ? String(data.resumeFileName) : undefined,
      publishedAt: data.publishedAt ? toIsoString(data.publishedAt) : undefined,
      updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
      avatarPresenter:
        (data.avatarPresenter as PublicPortfolioSnapshot['avatarPresenter']) ||
        null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

function getBrowserVisitorHash(slug: string): string {
  const dayKey = new Date().toISOString().slice(0, 10);
  const storageKey = `portfolioai_vh_${dayKey}_${slug}`;
  try {
    const existing = window.sessionStorage.getItem(storageKey);
    if (existing) return existing;
    const hash = randomId('v').slice(0, 12);
    window.sessionStorage.setItem(storageKey, hash);
    return hash;
  } catch {
    return randomId('v').slice(0, 12);
  }
}

function detectReferrerSource(
  rawRef: string
): 'Direct' | 'LinkedIn' | 'GitHub' | 'Search' | 'Other' {
  const ref = (rawRef || '').toLowerCase();
  if (ref.includes('linkedin')) return 'LinkedIn';
  if (ref.includes('github')) return 'GitHub';
  if (ref.includes('google') || ref.includes('bing') || ref.includes('duckduckgo')) {
    return 'Search';
  }
  return ref ? 'Other' : 'Direct';
}

export async function trackPublicPortfolioEvent(
  publicPortfolio: Pick<PublicPortfolioSnapshot, 'portfolioId' | 'slug' | 'userId'>,
  eventType: AnalyticsEventType,
  extra?: { section?: string; projectName?: string; referrer?: string }
): Promise<void> {
  const eventId = randomId('ev');
  const visitorHash = getBrowserVisitorHash(publicPortfolio.slug);
  // Deduplicate repeated page_views within the same browser session for a slug
  if (eventType === 'page_view') {
    const seenKey = `portfolioai_pv_${publicPortfolio.slug}`;
    try {
      if (window.sessionStorage.getItem(seenKey)) return;
      window.sessionStorage.setItem(seenKey, '1');
    } catch {
      // ignore storage errors
    }
  }

  try {
    await setDoc(
      doc(db, 'analytics', eventId),
      stripUndefined({
        eventId,
        portfolioId: publicPortfolio.portfolioId,
        portfolioSlug: publicPortfolio.slug,
        ownerId: publicPortfolio.userId,
        eventType,
        timestamp: serverTimestamp(),
        metadata: stripUndefined({
          visitorHash,
          section: extra?.section?.slice(0, 40),
          projectName: extra?.projectName?.slice(0, 100),
          referrerSource: detectReferrerSource(extra?.referrer || ''),
        }),
      })
    );
  } catch (err) {
    // Non-blocking for public visitor analytics
    console.warn('Analytics event skipped:', err);
  }
}

export async function submitPublicContactMessage(
  publicPortfolio: Pick<
    PublicPortfolioSnapshot,
    'portfolioId' | 'slug' | 'title' | 'userId'
  >,
  payload: {
    senderName: string;
    senderEmail: string;
    subject: string;
    message: string;
  }
): Promise<string> {
  const messageId = randomId('msg');
  const path = `messages/${messageId}`;
  try {
    await withFirestoreRetry(() =>
      setDoc(doc(db, 'messages', messageId), {
        messageId,
        portfolioId: publicPortfolio.portfolioId,
        portfolioSlug: publicPortfolio.slug,
        portfolioTitle: publicPortfolio.title.slice(0, 160),
        ownerId: publicPortfolio.userId,
        senderName: payload.senderName.trim().slice(0, 100),
        senderEmail: payload.senderEmail.trim().slice(0, 200),
        subject: (payload.subject.trim() || 'Portfolio Inquiry').slice(0, 160),
        message: payload.message.trim().slice(0, 2500),
        status: 'unread',
        createdAt: serverTimestamp(),
      })
    );
    await trackPublicPortfolioEvent(publicPortfolio, 'contact_submit');
    return messageId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---------------------------------------------------------------------------
// Avatar Settings CRUD
// ---------------------------------------------------------------------------
export async function getAvatarSettings(
  userId: string
): Promise<AvatarPresenterSettings | null> {
  const path = `avatarSettings/${userId}`;
  try {
    const snap = await withFirestoreRetry(() =>
      getDoc(doc(db, 'avatarSettings', userId))
    );
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      userId: String(data.userId || userId),
      provider:
        (data.provider as AvatarPresenterSettings['provider']) || 'browser_speech',
      avatarStyle:
        (data.avatarStyle as AvatarPresenterSettings['avatarStyle']) ||
        'studio_portrait',
      voice: String(data.voice || 'default'),
      language: String(data.language || 'en-US'),
      script: String(data.script || ''),
      sectionScripts:
        (data.sectionScripts as AvatarPresenterSettings['sectionScripts']) || {
          intro: '',
          skills: '',
          experience: '',
          projects: '',
        },
      enabledOnPublic: Boolean(data.enabledOnPublic),
      generationStatus:
        (data.generationStatus as AvatarPresenterSettings['generationStatus']) ||
        'ready_browser',
      videoJobId: data.videoJobId ? String(data.videoJobId) : undefined,
      videoUrl: String(data.videoUrl || ''),
      updatedAt: toIsoString(data.updatedAt, new Date().toISOString()),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveAvatarSettings(
  settings: AvatarPresenterSettings
): Promise<AvatarPresenterSettings> {
  const path = `avatarSettings/${settings.userId}`;
  try {
    await withFirestoreRetry(() =>
      setDoc(
        doc(db, 'avatarSettings', settings.userId),
        stripUndefined({
          userId: settings.userId,
          provider: settings.provider,
          avatarStyle: settings.avatarStyle,
          voice: (settings.voice || 'default').slice(0, 160),
          language: (settings.language || 'en-US').slice(0, 40),
          script: (settings.script || '').slice(0, 5000),
          sectionScripts: settings.sectionScripts,
          enabledOnPublic: Boolean(settings.enabledOnPublic),
          generationStatus: settings.generationStatus,
          ...(settings.videoJobId
            ? { videoJobId: settings.videoJobId.slice(0, 200) }
            : {}),
          videoUrl: (settings.videoUrl || '').slice(0, 2000),
          updatedAt: serverTimestamp(),
        })
      )
    );
    const saved = await getAvatarSettings(settings.userId);
    return saved || settings;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Job Matches CRUD
// ---------------------------------------------------------------------------
export async function listJobMatches(
  userId: string
): Promise<JobMatchAnalysis[]> {
  try {
    const q = query(
      collection(db, 'jobMatches'),
      where('userId', '==', userId)
    );
    const snap = await withFirestoreRetry(() => getDocs(q));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          matchId: String(data.matchId || d.id),
          userId: String(data.userId || userId),
          portfolioId: String(data.portfolioId || ''),
          jobTitle: String(data.jobTitle || 'Target Role'),
          jobDescription: String(data.jobDescription || ''),
          analysis: data.analysis as JobMatchAnalysis['analysis'],
          createdAt: toIsoString(data.createdAt, new Date().toISOString()),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'jobMatches');
  }
}

export async function createJobMatchRecord(
  record: Omit<JobMatchAnalysis, 'createdAt'>
): Promise<JobMatchAnalysis> {
  const path = `jobMatches/${record.matchId}`;
  try {
    await withFirestoreRetry(() =>
      setDoc(doc(db, 'jobMatches', record.matchId), {
        matchId: record.matchId,
        userId: record.userId,
        portfolioId: record.portfolioId,
        jobTitle: record.jobTitle.slice(0, 160),
        jobDescription: record.jobDescription.slice(0, 15000),
        analysis: record.analysis,
        createdAt: serverTimestamp(),
      })
    );
    await logActivity(
      record.userId,
      'job_matched',
      `Analyzed job match: ${record.jobTitle}`,
      `${record.analysis.matchedSkills.length} matched skills · ${record.analysis.missingSkills.length} gaps noted`
    );
    return {
      ...record,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

// ---------------------------------------------------------------------------
// Contact Messages Inbox CRUD
// ---------------------------------------------------------------------------
export async function listOwnerMessages(
  ownerId: string
): Promise<ContactMessage[]> {
  try {
    const q = query(
      collection(db, 'messages'),
      where('ownerId', '==', ownerId)
    );
    const snap = await withFirestoreRetry(() => getDocs(q));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          messageId: String(data.messageId || d.id),
          portfolioId: String(data.portfolioId || ''),
          portfolioSlug: data.portfolioSlug ? String(data.portfolioSlug) : undefined,
          portfolioTitle: String(data.portfolioTitle || ''),
          ownerId: String(data.ownerId || ownerId),
          senderName: String(data.senderName || ''),
          senderEmail: String(data.senderEmail || ''),
          subject: String(data.subject || 'Portfolio Inquiry'),
          message: String(data.message || ''),
          status: data.status === 'read' ? ('read' as const) : ('unread' as const),
          createdAt: toIsoString(data.createdAt, new Date().toISOString()),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'messages');
  }
}

export async function updateMessageStatus(
  messageId: string,
  status: 'unread' | 'read'
): Promise<void> {
  const path = `messages/${messageId}`;
  try {
    await withFirestoreRetry(() =>
      updateDoc(doc(db, 'messages', messageId), { status })
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMessageRecord(messageId: string): Promise<void> {
  const path = `messages/${messageId}`;
  try {
    await withFirestoreRetry(() =>
      deleteDoc(doc(db, 'messages', messageId))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Analytics Queries & Aggregation
// ---------------------------------------------------------------------------
export async function listOwnerAnalyticsEvents(
  ownerId: string
): Promise<AnalyticsEvent[]> {
  try {
    const q = query(
      collection(db, 'analytics'),
      where('ownerId', '==', ownerId)
    );
    const snap = await withFirestoreRetry(() => getDocs(q));
    return snap.docs
      .map((d) => {
        const data = d.data();
        const meta = (data.metadata as Record<string, unknown>) || {};
        return {
          eventId: String(data.eventId || d.id),
          portfolioId: String(data.portfolioId || ''),
          portfolioSlug: data.portfolioSlug
            ? String(data.portfolioSlug)
            : undefined,
          ownerId: String(data.ownerId || ownerId),
          eventType: data.eventType as AnalyticsEventType,
          timestamp: toIsoString(data.timestamp, new Date().toISOString()),
          metadata: {
            visitorHash: String(meta.visitorHash || 'anon'),
            section: meta.section ? String(meta.section) : undefined,
            projectName: meta.projectName ? String(meta.projectName) : undefined,
            referrerSource:
              (meta.referrerSource as AnalyticsEvent['metadata']['referrerSource']) ||
              'Direct',
          },
        };
      })
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'analytics');
  }
}

export function buildAnalyticsSummary(
  allEvents: AnalyticsEvent[],
  portfolios: PortfolioRecord[],
  portfolioIdFilter: string,
  dateRange: '7d' | '30d' | '90d' | 'all'
): { summary: AnalyticsSummary; filteredEvents: AnalyticsEvent[] } {
  const allowedIds = new Set(
    portfolioIdFilter === 'all'
      ? portfolios.map((p) => p.portfolioId)
      : portfolios
          .filter((p) => p.portfolioId === portfolioIdFilter)
          .map((p) => p.portfolioId)
  );

  const nowMs = Date.now();
  const cutoffMs =
    dateRange === '7d'
      ? nowMs - 7 * 86400000
      : dateRange === '30d'
      ? nowMs - 30 * 86400000
      : dateRange === '90d'
      ? nowMs - 90 * 86400000
      : 0;

  const filteredEvents = allEvents.filter((ev) => {
    if (!allowedIds.has(ev.portfolioId)) return false;
    if (cutoffMs > 0) {
      const ts = new Date(ev.timestamp).getTime();
      if (Number.isFinite(ts) && ts < cutoffMs) return false;
    }
    return true;
  });

  const views = filteredEvents.filter((e) => e.eventType === 'page_view');
  const uniqueVisitors = new Set(views.map((v) => v.metadata.visitorHash)).size;

  const bucketDays = dateRange === '90d' ? 30 : dateRange === '30d' ? 30 : 7;
  const seriesMap = new Map<string, { views: number; hashes: Set<string> }>();
  for (let i = bucketDays - 1; i >= 0; i--) {
    const d = new Date(nowMs - i * 86400000).toISOString().slice(0, 10);
    seriesMap.set(d, { views: 0, hashes: new Set() });
  }
  for (const ev of views) {
    const day = ev.timestamp.slice(0, 10);
    if (!seriesMap.has(day) && (dateRange === 'all' || dateRange === '90d')) {
      seriesMap.set(day, { views: 0, hashes: new Set() });
    }
    const bucket = seriesMap.get(day);
    if (bucket) {
      bucket.views += 1;
      bucket.hashes.add(ev.metadata.visitorHash);
    }
  }

  const sectionCounts = new Map<string, number>();
  const refCounts = new Map<string, number>();
  const projectCounts = new Map<string, number>();
  for (const ev of filteredEvents) {
    if (ev.eventType === 'section_view' && ev.metadata.section) {
      sectionCounts.set(
        ev.metadata.section,
        (sectionCounts.get(ev.metadata.section) || 0) + 1
      );
    }
    if (ev.eventType === 'project_click' && ev.metadata.projectName) {
      projectCounts.set(
        ev.metadata.projectName,
        (projectCounts.get(ev.metadata.projectName) || 0) + 1
      );
    }
    if (ev.eventType === 'page_view') {
      refCounts.set(
        ev.metadata.referrerSource,
        (refCounts.get(ev.metadata.referrerSource) || 0) + 1
      );
    }
  }

  const summary: AnalyticsSummary = {
    totalViews: views.length,
    uniqueVisitors,
    projectClicks: filteredEvents.filter((e) => e.eventType === 'project_click')
      .length,
    contactSubmissions: filteredEvents.filter(
      (e) => e.eventType === 'contact_submit'
    ).length,
    resumeDownloads: filteredEvents.filter(
      (e) => e.eventType === 'resume_download'
    ).length,
    avatarPlays: filteredEvents.filter((e) => e.eventType === 'avatar_play')
      .length,
    recruiterInteractions: filteredEvents.filter(
      (e) => e.eventType === 'recruiter_mode_view'
    ).length,
    voiceAgentConversations: filteredEvents.filter(
      (e) => e.eventType === 'voice_agent_session'
    ).length,
    viewsOverTime: Array.from(seriesMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, val]) => ({
        date,
        views: val.views,
        unique: val.hashes.size,
      })),
    topSections: Array.from(sectionCounts.entries())
      .map(([section, count]) => ({ section, count }))
      .sort((a, b) => b.count - a.count),
    topProjects: Array.from(projectCounts.entries())
      .map(([projectName, clicks]) => ({ projectName, clicks }))
      .sort((a, b) => b.clicks - a.clicks)
      .slice(0, 8),
    referrers: Array.from(refCounts.entries())
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count),
    recentActivity: filteredEvents
      .slice(-15)
      .reverse()
      .map((e) => ({
        eventType: e.eventType,
        detail:
          e.metadata.projectName ||
          e.metadata.section ||
          `Source: ${e.metadata.referrerSource}`,
        timestamp: e.timestamp,
      })),
  };

  return { summary, filteredEvents };
}

// ---------------------------------------------------------------------------
// Data Export & Account Deletion
// ---------------------------------------------------------------------------
export async function exportAllUserData(user: UserAccount): Promise<string> {
  const [resumes, portfolios, avatar, jobMatches, messages, subscription, analytics] =
    await Promise.all([
      listResumes(user.uid),
      listPortfolios(user.uid),
      getAvatarSettings(user.uid),
      listJobMatches(user.uid),
      listOwnerMessages(user.uid),
      getSubscription(user.uid),
      listOwnerAnalyticsEvents(user.uid),
    ]);

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      account: user,
      subscription,
      resumes,
      portfolios,
      avatarSettings: avatar,
      jobMatches,
      messages,
      analyticsEventsCount: analytics.length,
    },
    null,
    2
  );
}

export async function deleteAllUserData(uid: string): Promise<void> {
  const [
    resumes,
    improvements,
    portfolios,
    jobMatches,
    messages,
    analytics,
    activities,
    notifications,
  ] = await Promise.all([
    listResumes(uid),
    listResumeImprovements(uid).catch(() => []),
    listPortfolios(uid),
    listJobMatches(uid),
    listOwnerMessages(uid),
    listOwnerAnalyticsEvents(uid),
    listActivities(uid),
    listNotifications(uid),
  ]);

  for (const r of resumes) {
    if (r.storagePath) await deleteStoragePath(r.storagePath);
  }
  for (const p of portfolios) {
    if (p.publicationStatus === 'published') {
      await deleteDoc(doc(db, 'publicPortfolios', p.slug)).catch(() => {});
    }
  }

  const deletions: Array<Promise<void>> = [
    ...resumes.map((r) => deleteDoc(doc(db, 'resumes', r.resumeId))),
    ...improvements.map((imp) =>
      deleteDoc(doc(db, 'resumeImprovements', imp.improvementId))
    ),
    ...portfolios.map((p) => deleteDoc(doc(db, 'portfolios', p.portfolioId))),
    ...jobMatches.map((m) => deleteDoc(doc(db, 'jobMatches', m.matchId))),
    ...messages.map((m) => deleteDoc(doc(db, 'messages', m.messageId))),
    ...analytics.map((a) => deleteDoc(doc(db, 'analytics', a.eventId))),
    ...activities.map((a) => deleteDoc(doc(db, 'activities', a.id))),
    ...notifications.map((n) => deleteDoc(doc(db, 'notifications', n.id))),
    deleteDoc(doc(db, 'usage', uid)).catch(() => {}),
    deleteDoc(doc(db, 'avatarSettings', uid)).catch(() => {}),
    deleteDoc(doc(db, 'subscriptions', uid)).catch(() => {}),
    deleteDoc(doc(db, 'users', uid)).catch(() => {}),
  ];
  await Promise.all(deletions);
}

// ---------------------------------------------------------------------------
// Sample Workspace Seed & Admin Legacy JSON -> Firebase Migration
// ---------------------------------------------------------------------------
export async function cloneSamplePortfolioToWorkspace(
  user: UserAccount
): Promise<PortfolioRecord> {
  const res = await fetch('/api/migration/legacy-demo');
  if (!res.ok) {
    throw new Error('Unable to load sample demo portfolio.');
  }
  const sample = (await res.json()) as {
    resume: ResumeRecord;
    portfolio: PortfolioRecord;
  };

  const newResumeId = randomId('res');
  const clonedProfile: ExtractedProfile = {
    ...sample.resume.extractedProfile,
    fullName: user.fullName || sample.resume.extractedProfile.fullName,
    email: user.email || sample.resume.extractedProfile.email,
  };

  await saveNewResumeRecord({
    resumeId: newResumeId,
    userId: user.uid,
    fileName: sample.resume.fileName,
    mimeType: sample.resume.mimeType,
    fileSize: sample.resume.fileSize,
    storagePath: '',
    parsingStatus: 'parsed',
    rawTextLength: sample.resume.rawTextLength,
    extractedProfile: clonedProfile,
    approvedProfile: clonedProfile,
    approved: true,
  });

  const slug = await generateUniquePortfolioSlug(
    `${user.fullName || 'portfolio'}-sample`
  );
  const newPortfolio = await createPortfolioRecord({
    portfolioId: randomId('port'),
    userId: user.uid,
    resumeId: newResumeId,
    title: `${user.fullName || 'Sample'} — Full Stack Portfolio`,
    targetRole: sample.portfolio.targetRole,
    slug,
    templateId: sample.portfolio.templateId,
    tone: sample.portfolio.tone,
    profileData: clonedProfile,
    content: sample.portfolio.content,
    theme: {
      ...sample.portfolio.theme,
      profileImageUrl:
        user.photoURL || sample.portfolio.theme.profileImageUrl || '',
    },
    visibility: sample.portfolio.visibility,
    seo: {
      title: `${user.fullName || 'Sample'} — ${sample.portfolio.targetRole}`,
      description: sample.portfolio.seo.description,
    },
    publicationStatus: 'draft',
    customDomainConfigured: false,
  });

  return newPortfolio;
}

export interface LegacyMigrationPayload {
  alreadyVerified: boolean;
  users: UserAccount[];
  subscriptions: SubscriptionRecord[];
  resumes: ResumeRecord[];
  portfolios: PortfolioRecord[];
  avatarSettings: AvatarPresenterSettings[];
  messages: ContactMessage[];
  analytics: AnalyticsEvent[];
  activities: ActivityLogItem[];
  legacyFiles: Array<{
    userId: string;
    resumeId: string;
    fileName: string;
    mimeType: string;
    base64: string;
  }>;
}

export async function runAdminLegacyMigration(
  idToken: string,
  onProgress?: (msg: string) => void
): Promise<{
  migratedUsers: number;
  migratedResumes: number;
  migratedPortfolios: number;
  migratedFiles: number;
}> {
  onProgress?.('Fetching legacy JSON repository and upload files...');
  const resp = await fetch('/api/migration/legacy-data', {
    headers: {
      Authorization: `Bearer ${idToken}`,
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Failed to read legacy repository.');
  }
  const data = (await resp.json()) as LegacyMigrationPayload;

  // 1. Migrate legacy uploaded files to Firebase Storage (best effort; clear message if Storage not yet activated)
  const uploadedUrls = new Map<string, { storagePath: string; downloadUrl: string }>();
  let migratedFiles = 0;
  for (const lf of data.legacyFiles || []) {
    try {
      onProgress?.(`Uploading ${lf.fileName} to Firebase Storage...`);
      const binary = atob(lf.base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const uploaded = await uploadResumeBytesToStorage(
        lf.userId,
        lf.resumeId,
        lf.fileName,
        lf.mimeType,
        bytes
      );
      uploadedUrls.set(lf.resumeId, uploaded);
      migratedFiles++;
    } catch (err) {
      console.warn('Legacy file Storage migration skipped:', err);
    }
  }

  // 2. Migrate users
  onProgress?.('Migrating users and subscriptions to Cloud Firestore...');
  for (const u of data.users) {
    await setDoc(
      doc(db, 'users', u.uid),
      stripUndefined({
        uid: u.uid,
        fullName: u.fullName.slice(0, 120),
        email: u.email.slice(0, 200),
        photoURL: (u.photoURL || '').slice(0, 2000),
        professionalRole: (u.professionalRole || '').slice(0, 120),
        primaryGoal: (u.primaryGoal || '').slice(0, 120),
        location: (u.location || '').slice(0, 120),
        onboardingCompleted: Boolean(u.onboardingCompleted),
        isDemo: Boolean(u.isDemo),
        privacyDefaults: u.privacyDefaults,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  }

  for (const sub of data.subscriptions) {
    await setDoc(doc(db, 'subscriptions', sub.userId), {
      subscriptionId: sub.subscriptionId,
      userId: sub.userId,
      plan: sub.plan,
      status: sub.status,
      billingProviderConfigured: Boolean(sub.billingProviderConfigured),
      usageLimits: sub.usageLimits,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 3. Migrate resumes
  onProgress?.('Migrating resumes to Cloud Firestore...');
  for (const r of data.resumes) {
    const up = uploadedUrls.get(r.resumeId);
    await setDoc(
      doc(db, 'resumes', r.resumeId),
      stripUndefined({
        resumeId: r.resumeId,
        userId: r.userId,
        fileName: r.fileName,
        mimeType: r.mimeType,
        fileSize: r.fileSize,
        storagePath: up?.storagePath || r.storagePath || '',
        ...(up?.downloadUrl ? { downloadUrl: up.downloadUrl } : {}),
        parsingStatus: r.parsingStatus,
        ...(r.parsingError ? { parsingError: r.parsingError } : {}),
        rawTextLength: r.rawTextLength,
        extractedProfile: r.extractedProfile,
        approvedProfile: r.approvedProfile,
        approved: Boolean(r.approved),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  }

  // 4. Migrate avatar settings
  for (const av of data.avatarSettings) {
    await setDoc(
      doc(db, 'avatarSettings', av.userId),
      stripUndefined({
        userId: av.userId,
        provider: av.provider,
        avatarStyle: av.avatarStyle,
        voice: av.voice || 'default',
        language: av.language || 'en-US',
        script: av.script || '',
        sectionScripts: av.sectionScripts,
        enabledOnPublic: Boolean(av.enabledOnPublic),
        generationStatus: av.generationStatus,
        videoUrl: av.videoUrl || '',
        updatedAt: serverTimestamp(),
      })
    );
  }

  // 5. Migrate portfolios and published publicPortfolios
  onProgress?.('Migrating portfolios and public snapshots...');
  for (const p of data.portfolios) {
    await setDoc(
      doc(db, 'portfolios', p.portfolioId),
      stripUndefined({
        portfolioId: p.portfolioId,
        userId: p.userId,
        resumeId: p.resumeId,
        title: p.title,
        targetRole: p.targetRole,
        slug: p.slug,
        templateId: p.templateId,
        tone: p.tone,
        profileData: p.profileData,
        content: p.content,
        theme: p.theme,
        visibility: p.visibility,
        seo: p.seo,
        publicationStatus: p.publicationStatus,
        customDomainConfigured: Boolean(p.customDomainConfigured),
        ...(p.publishedAt ? { publishedAt: p.publishedAt } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    if (p.publicationStatus === 'published') {
      const av = data.avatarSettings.find((a) => a.userId === p.userId);
      const safeProfile: ExtractedProfile = {
        ...p.profileData,
        email: p.visibility.showEmail ? p.profileData.email : '',
        phone: p.visibility.showPhone ? p.profileData.phone : '',
      };
      await setDoc(
        doc(db, 'publicPortfolios', p.slug),
        stripUndefined({
          portfolioId: p.portfolioId,
          userId: p.userId,
          slug: p.slug,
          title: p.title,
          targetRole: p.targetRole,
          templateId: p.templateId,
          profileData: safeProfile,
          content: p.content,
          theme: p.theme,
          visibility: p.visibility,
          seo: p.seo,
          publicationStatus: 'published',
          avatarPresenter:
            p.visibility.showAvatarPresenter && av?.enabledOnPublic
              ? {
                  avatarStyle: av.avatarStyle,
                  voice: av.voice,
                  language: av.language,
                  script: av.script,
                  sectionScripts: av.sectionScripts,
                  provider: av.provider,
                  generationStatus: av.generationStatus,
                  videoUrl: av.videoUrl,
                }
              : null,
          publishedAt: p.publishedAt || new Date().toISOString(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  // 6. Migrate messages, analytics & activities
  const portById = new Map(data.portfolios.map((p) => [p.portfolioId, p]));
  for (const m of data.messages) {
    const p = portById.get(m.portfolioId);
    await setDoc(doc(db, 'messages', m.messageId), {
      messageId: m.messageId,
      portfolioId: m.portfolioId,
      portfolioSlug: m.portfolioSlug || p?.slug || 'alex-rivera-demo',
      portfolioTitle: m.portfolioTitle,
      ownerId: m.ownerId,
      senderName: m.senderName,
      senderEmail: m.senderEmail,
      subject: m.subject || 'Portfolio Inquiry',
      message: m.message,
      status: m.status,
      createdAt: serverTimestamp(),
    });
  }

  for (const ev of data.analytics) {
    const p = portById.get(ev.portfolioId);
    if (!p) continue;
    await setDoc(
      doc(db, 'analytics', ev.eventId),
      stripUndefined({
        eventId: ev.eventId,
        portfolioId: ev.portfolioId,
        portfolioSlug: p.slug,
        ownerId: p.userId,
        eventType: ev.eventType,
        timestamp: serverTimestamp(),
        metadata: ev.metadata,
      })
    );
  }

  for (const act of data.activities) {
    await setDoc(doc(db, 'activities', act.id), {
      id: act.id,
      userId: act.userId,
      type: act.type,
      title: act.title,
      detail: act.detail,
      createdAt: serverTimestamp(),
    });
  }

  // 7. Verify critical migrated doc directly from Firestore server before marking verified
  onProgress?.('Verifying migrated records directly from Cloud Firestore...');
  const firstPub = data.portfolios.find((p) => p.publicationStatus === 'published');
  if (firstPub) {
    const verifySnap = await getDocFromServer(
      doc(db, 'publicPortfolios', firstPub.slug)
    );
    if (!verifySnap.exists()) {
      throw new Error('Verification failed: public portfolio snapshot not found on Firestore.');
    }
  }

  await fetch('/api/migration/mark-verified', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'X-Requested-With': 'XMLHttpRequest',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      migratedUsers: data.users.length,
      migratedResumes: data.resumes.length,
      migratedPortfolios: data.portfolios.length,
      migratedFiles,
    }),
  });

  return {
    migratedUsers: data.users.length,
    migratedResumes: data.resumes.length,
    migratedPortfolios: data.portfolios.length,
    migratedFiles,
  };
}
