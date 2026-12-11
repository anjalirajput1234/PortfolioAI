/**
 * Payload-First Security Test Matrix for PortfolioAI Firestore Rules.
 * Documents the 12 adversarial payloads that must fail with PERMISSION_DENIED.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read of private portfolio',
    collection: 'portfolios/demo-portfolio-alex-2',
    operation: 'get',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user read of another user resume',
    collection: 'resumes/demo-resume-alex-1',
    operation: 'get',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Update adding ghost isAdmin field to user profile',
    collection: 'users/attacker-uid',
    operation: 'update',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: { isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Spoofed userId on portfolio creation',
    collection: 'portfolios/port_spoof_1',
    operation: 'create',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: { portfolioId: 'port_spoof_1', userId: 'victim-uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified email user writing resume',
    collection: 'resumes/res_unverified',
    operation: 'create',
    auth: { uid: 'user-1', email: 'u1@example.com', email_verified: false },
    payload: { resumeId: 'res_unverified', userId: 'user-1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Client-forged createdAt timestamp',
    collection: 'portfolios/port_time_1',
    operation: 'create',
    auth: { uid: 'user-1', email: 'u1@example.com', email_verified: true },
    payload: { portfolioId: 'port_time_1', userId: 'user-1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Self-upgrading subscription plan to career_pro',
    collection: 'subscriptions/user-1',
    operation: 'update',
    auth: { uid: 'user-1', email: 'u1@example.com', email_verified: true },
    payload: { plan: 'career_pro' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Oversized document ID poisoning (>128 chars)',
    collection: `portfolios/${'x'.repeat(200)}`,
    operation: 'create',
    auth: { uid: 'user-1', email: 'u1@example.com', email_verified: true },
    payload: { userId: 'user-1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Blanket list query against users collection',
    collection: 'users',
    operation: 'list',
    auth: { uid: 'user-1', email: 'u1@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Public contact message targeting unpublished slug',
    collection: 'messages/msg_spam_1',
    operation: 'create',
    auth: null,
    payload: { portfolioSlug: 'unpublished-draft-slug', status: 'unread' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Owner mutating sender message body instead of status',
    collection: 'messages/msg-demo-1',
    operation: 'update',
    auth: { uid: 'demo-user-alex-rivera', email: 'demo@portfolioai.app', email_verified: true },
    payload: { message: 'Altered message body', status: 'read' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Non-owner reading portfolio analytics events',
    collection: 'analytics',
    operation: 'list',
    auth: { uid: 'other-user', email: 'other@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
