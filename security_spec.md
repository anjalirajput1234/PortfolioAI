# PortfolioAI Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Isolation**: Every user document (`/users/{userId}`), resume (`/resumes/{resumeId}`), private portfolio (`/portfolios/{portfolioId}`), avatar config (`/avatarSettings/{userId}`), job match (`/jobMatches/{matchId}`), activity (`/activities/{id}`), notification (`/notifications/{id}`), subscription (`/subscriptions/{userId}`), and inbox message (`/messages/{messageId}`) may only be read or mutated by its authenticated owner (`request.auth.uid == userId/ownerId`) or a verified admin (`mahendrasinghm380@gmail.com` with `email_verified == true`).
2. **Public/Private Split**: Only sanitized snapshots in `/publicPortfolios/{slug}` with `publicationStatus == 'published'` are readable via `get` without authentication. Private drafts in `/portfolios/{portfolioId}` and unverified contact info remain inaccessible to other users or recruiters.
3. **Slug & Parent Ownership**: Publishing to `/publicPortfolios/{slug}` requires `exists()` and `get()` validation confirming the parent `/portfolios/{portfolioId}` document exists and belongs to the caller.
4. **Immutable Ownership & Timestamps**: `userId`/`ownerId`/`uid` and `createdAt` cannot be modified after creation. Create timestamps must equal `request.time`; update `updatedAt` must equal `request.time`.
5. **No Self-Privilege Escalation**: Users cannot write `role` or `isAdmin` fields, and cannot directly upgrade `/subscriptions/{userId}` from `'free'` to paid plans via client writes.

## 2. The "Dirty Dozen" Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read of private portfolio** (`/portfolios/port-1` without auth).
2. **Cross-user read of another user's resume** (`/resumes/res-other` as `userA`).
3. **Ghost field injection / Shadow Update** on `/users/{uid}` adding `{ isAdmin: true }`.
4. **Spoofed ownerId on create** (`/portfolios/port-1` with `userId: "victim-uid"`).
5. **Unverified email write** (`email_verified: false` creating `/resumes/res-1`).
6. **Client-forged timestamp** (`/portfolios/port-1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`).
7. **Self-upgrade subscription** (`/subscriptions/{uid}` updating `plan: "career_pro"` as standard user).
8. **Oversized ID poisoning** (`/portfolios/${'a'.repeat(200)}`).
9. **Blanket list query** (`collection(db, 'users')` without `where('uid', '==', auth.uid)`).
10. **Public message targeting unpublished portfolio** (`/messages/msg-1` referencing non-existent `/publicPortfolios/draft-slug`).
11. **Inbox message tampering** (`/messages/msg-1` updating `message` body or `senderEmail` instead of only `status`).
12. **Public read of visitor analytics** (`getDocs(collection(db, 'analytics'))` by unauthenticated visitor or non-owner).
