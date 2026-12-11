import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, formatFriendlyFirestoreError, googleProvider } from '../lib/firebase';
import { registerTokenProvider, setAuthToken } from '../services/api';
import { ensureUserBootstrap } from '../services/firestoreRepository';
import type { UserAccount } from '../types';

function mapFirebaseAuthError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');

  switch (code) {
    case 'auth/operation-not-allowed':
      return new Error(
        'Email/Password sign-in is not yet enabled in Firebase Authentication for this project. Use "Continue with Google" or enable Email/Password in Firebase Console → Authentication → Sign-in method.'
      );
    case 'auth/invalid-email':
      return new Error('Please enter a valid email address.');
    case 'auth/user-disabled':
      return new Error('This account has been disabled.');
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new Error('Invalid email or password.');
    case 'auth/email-already-in-use':
      return new Error('An account with this email already exists. Try signing in instead.');
    case 'auth/account-exists-with-different-credential':
      return new Error(
        'An account already exists with this email using a different sign-in method. Try signing in with Google.'
      );
    case 'auth/weak-password':
      return new Error('Password should be at least 8 characters long.');
    case 'auth/popup-closed-by-user':
      return new Error('Google Sign-In popup was closed before completing.');
    case 'auth/cancelled-popup-request':
      return new Error('Another sign-in window is already open. Please complete or close it.');
    case 'auth/popup-blocked':
      return new Error('Popup was blocked by your browser. Allow popups for this site and try again.');
    case 'auth/unauthorized-domain':
      return new Error(
        'This domain is not authorized in Firebase Console → Authentication → Settings → Authorized domains.'
      );
    case 'auth/network-request-failed':
      return new Error('Network error contacting Firebase Authentication. Check your connection and try again.');
    case 'auth/too-many-requests':
      return new Error('Too many authentication attempts. Please wait a moment and try again.');
    case 'auth/requires-recent-login':
      return new Error('Please re-enter your current password to confirm this sensitive action.');
    default:
      return new Error(formatFriendlyFirestoreError(msg || 'Authentication failed.'));
  }
}

interface AuthContextValue {
  user: UserAccount | null;
  firebaseUser: FirebaseUser | null;
  emailVerified: boolean;
  needsEmailVerification: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserAccount>;
  register: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<UserAccount>;
  loginWithGoogle: () => Promise<UserAccount>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  changeAccountPassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<void>;
  deleteFirebaseAuthUser: () => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<UserAccount | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const [loading, setLoading] = useState(true);
  const pendingDisplayNameRef = useRef<string | null>(null);

  const syncFirebaseUser = useCallback(
    async (
      fbUser: FirebaseUser | null,
      fullNameOverride?: string,
      throwOnError = false
    ) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setAuthToken(null);
        setUser(null);
        setLoading(false);
        return null;
      }

      try {
        const token = await fbUser.getIdToken();
        setAuthToken(token);
        const resolvedName =
          fullNameOverride?.trim() ||
          pendingDisplayNameRef.current?.trim() ||
          undefined;
        const profile = await ensureUserBootstrap(fbUser, resolvedName);
        setUser(profile);
        return profile;
      } catch (err) {
        console.error('Failed to bootstrap Firebase user profile:', err);
        setUser(null);
        if (throwOnError) {
          throw err;
        }
        return null;
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    registerTokenProvider(async () => {
      if (!auth.currentUser) return null;
      return auth.currentUser.getIdToken();
    });

    const unsub = onAuthStateChanged(auth, (fbUser) => {
      void syncFirebaseUser(fbUser);
    });
    return () => unsub();
  }, [syncFirebaseUser]);

  const refreshUser = useCallback(async () => {
    if (!auth.currentUser) {
      setUser(null);
      return;
    }
    await syncFirebaseUser(auth.currentUser);
  }, [syncFirebaseUser]);

  const login = async (email: string, password: string) => {
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const profile = await syncFirebaseUser(cred.user, undefined, true);
      if (!profile) throw new Error('Unable to load workspace profile.');
      return profile;
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  };

  const register = async (
    fullName: string,
    email: string,
    password: string
  ) => {
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      throw new Error('Please enter your full name (at least 2 characters).');
    }
    if (password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    pendingDisplayNameRef.current = trimmedName;
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      await updateProfile(cred.user, { displayName: trimmedName });
      try {
        await cred.user.reload();
      } catch {
        // Ignore reload errors if offline; displayName is already updated locally
      }
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Non-fatal if rate-limited; user can click resend in verification gate
      }
      const activeUser = auth.currentUser || cred.user;
      const profile = await syncFirebaseUser(activeUser, trimmedName, true);
      if (!profile) throw new Error('Unable to initialize workspace profile.');
      return profile;
    } catch (err) {
      throw mapFirebaseAuthError(err);
    } finally {
      pendingDisplayNameRef.current = null;
    }
  };

  const loginWithGoogle = async () => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const profile = await syncFirebaseUser(cred.user, undefined, true);
      if (!profile) throw new Error('Unable to load Google account profile.');
      return profile;
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  };

  const sendPasswordReset = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) throw new Error('No signed-in user.');
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  };

  const refreshVerificationStatus = async () => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    await syncFirebaseUser(auth.currentUser);
    return Boolean(auth.currentUser.emailVerified);
  };

  const changeAccountPassword = async (
    currentPassword: string,
    newPassword: string
  ) => {
    const current = auth.currentUser;
    if (!current || !current.email) {
      throw new Error('No email/password session found.');
    }
    try {
      const credential = EmailAuthProvider.credential(
        current.email,
        currentPassword
      );
      await reauthenticateWithCredential(current, credential);
      await updatePassword(current, newPassword);
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  };

  const deleteFirebaseAuthUser = async () => {
    const current = auth.currentUser;
    if (!current) return;
    try {
      await deleteUser(current);
      setAuthToken(null);
      setUser(null);
      setFirebaseUser(null);
    } catch (err) {
      throw mapFirebaseAuthError(err);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setAuthToken(null);
    setFirebaseUser(null);
    setUser(null);
  };

  const emailVerified = Boolean(firebaseUser?.emailVerified);
  const needsEmailVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        emailVerified,
        needsEmailVerification,
        loading,
        login,
        register,
        loginWithGoogle,
        sendPasswordReset,
        resendVerificationEmail,
        refreshVerificationStatus,
        changeAccountPassword,
        deleteFirebaseAuthUser,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
