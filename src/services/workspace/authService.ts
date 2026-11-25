import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  signOut,
  type Auth,
  type User
} from 'firebase/auth';
import firebaseConfig from '../../../firebase-applet-config.json';

// Narrowed, secure Google Workspace scopes for Drive & Docs integration
export const GOOGLE_WORKSPACE_SCOPES: string[] = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/documents.readonly',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/documents'
];

const rawConfig = (firebaseConfig as Record<string, string>) || {};
const env = typeof import.meta !== 'undefined' ? (import.meta as unknown as { env?: Record<string, string> }).env : undefined;
const resolvedFirebaseConfig = {
  apiKey: env?.VITE_FIREBASE_API_KEY || rawConfig.apiKey || '',
  authDomain: env?.VITE_FIREBASE_AUTH_DOMAIN || rawConfig.authDomain || '',
  projectId: env?.VITE_FIREBASE_PROJECT_ID || rawConfig.projectId || '',
  storageBucket: env?.VITE_FIREBASE_STORAGE_BUCKET || rawConfig.storageBucket || '',
  messagingSenderId: env?.VITE_FIREBASE_MESSAGING_SENDER_ID || rawConfig.messagingSenderId || '',
  appId: env?.VITE_FIREBASE_APP_ID || rawConfig.appId || ''
};

let cachedAuth: Auth | null = null;
let authInitAttempted = false;

function getAuthSafe(): Auth | null {
  if (cachedAuth) return cachedAuth;
  if (authInitAttempted) return null;
  authInitAttempted = true;
  if (!resolvedFirebaseConfig.apiKey || !resolvedFirebaseConfig.appId) {
    return null;
  }
  try {
    const app: FirebaseApp = !getApps().length
      ? initializeApp(resolvedFirebaseConfig)
      : getApp();
    cachedAuth = getAuth(app);
    return cachedAuth;
  } catch {
    return null;
  }
}

export function getFirebaseAuth(): Auth | null {
  return getAuthSafe();
}

function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  GOOGLE_WORKSPACE_SCOPES.forEach((scope) => {
    provider.addScope(scope);
  });
  provider.setCustomParameters({
    prompt: 'consent',
    access_type: 'offline'
  });
  return provider;
}

// Flag to indicate if we are in the middle of a sign-in flow
let isSigningIn = false;
// Cached access token in memory (never in localStorage per security requirements)
let cachedAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;
const TOKEN_TTL_MS = 55 * 60 * 1000; // 55 minutes (Google OAuth access tokens expire at 60 min)

function getActiveToken(): string | null {
  if (cachedAccessToken && Date.now() >= cachedTokenExpiresAt) {
    cachedAccessToken = null;
    cachedTokenExpiresAt = 0;
  }
  return cachedAccessToken;
}

// Auth state listeners
type AuthCallback = (user: User | null, token: string | null) => void;
const listeners = new Set<AuthCallback>();

export const subscribeAuthState = (callback: AuthCallback): (() => void) => {
  listeners.add(callback);
  callback(cachedAuth?.currentUser ?? null, getActiveToken());
  return () => {
    listeners.delete(callback);
  };
};

const notifyListeners = (user: User | null, token: string | null) => {
  listeners.forEach((cb) => {
    try {
      cb(user, token);
    } catch (err) {
      console.error('[authService] listener error:', err);
    }
  });
};

/**
 * Initialize auth state listener. Call when Google Workspace integration is opened.
 */
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): (() => void) => {
  const authInstance = getAuthSafe();
  if (!authInstance) {
    if (onAuthFailure) onAuthFailure();
    return () => {};
  }
  return onAuthStateChanged(authInstance, async (user: User | null) => {
    if (user) {
      const token = getActiveToken();
      if (token) {
        if (onAuthSuccess) onAuthSuccess(user, token);
        notifyListeners(user, token);
      } else if (!isSigningIn) {
        notifyListeners(user, null);
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      cachedAccessToken = null;
      cachedTokenExpiresAt = 0;
      notifyListeners(null, null);
      if (onAuthFailure) onAuthFailure();
    }
  });
};

/**
 * Must be triggered from a button click or user interaction.
 */
export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  const authInstance = getAuthSafe();
  if (!authInstance) {
    throw new Error('Google Workspace sign-in is unavailable in this environment.');
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(authInstance, createGoogleProvider());
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to retrieve OAuth access token from Firebase credential');
    }

    cachedAccessToken = credential.accessToken;
    cachedTokenExpiresAt = Date.now() + TOKEN_TTL_MS;
    notifyListeners(result.user, cachedAccessToken);
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: unknown) {
    console.error('[authService] Google Sign-in error:', error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

/**
 * Returns the in-memory cached OAuth access token if non-expired.
 */
export const getAccessToken = async (): Promise<string | null> => {
  const token = getActiveToken();
  if (!token && cachedAuth?.currentUser) {
    notifyListeners(cachedAuth.currentUser, null);
  }
  return token;
};

/**
 * Returns current authenticated Firebase user without forcing eager SDK initialization on boot.
 */
export const getCurrentUser = (): User | null => {
  return cachedAuth?.currentUser ?? null;
};

/**
 * Signs the user out and clears the in-memory cached token.
 */
export const logout = async (): Promise<void> => {
  try {
    if (cachedAuth) {
      await signOut(cachedAuth);
    }
    cachedAccessToken = null;
    cachedTokenExpiresAt = 0;
    notifyListeners(null, null);
  } catch (err) {
    console.error('[authService] Logout error:', err);
    throw err;
  }
};
