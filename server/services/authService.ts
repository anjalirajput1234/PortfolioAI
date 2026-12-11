import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export const ADMIN_EMAIL = 'mahendrasinghm380@gmail.com';

interface FirebaseAppletConfig {
  projectId: string;
}

function loadFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (parsed.projectId) return parsed.projectId;
  } catch {
    // fallback to env var
  }
  return process.env.FIREBASE_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '';
}

function getFirebaseAdminAuth() {
  if (!getApps().length) {
    const projectId = loadFirebaseProjectId();
    // Initialize ONLY with projectId for IAM-free ID token verification
    initializeApp(projectId ? { projectId } : undefined);
  }
  return getAuth();
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export interface AuthenticatedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return null;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }

  try {
    const decoded = await getFirebaseAdminAuth().verifyIdToken(token);
    req.firebaseUser = {
      uid: decoded.uid,
      email: String(decoded.email || '').toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
    };
    next();
  } catch {
    res.status(401).json({
      error: 'Firebase authentication token is expired or invalid. Please sign in again.',
    });
  }
}

export function requireVerifiedEmail(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.firebaseUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!req.firebaseUser.emailVerified) {
    res.status(403).json({
      error: 'Email verification is required before using AI or workspace actions.',
    });
    return;
  }
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.firebaseUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (
    req.firebaseUser.email !== ADMIN_EMAIL ||
    !req.firebaseUser.emailVerified
  ) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}
