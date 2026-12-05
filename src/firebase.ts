import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'kaizura01@gmail.com';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig?.projectId &&
      firebaseConfig.projectId !== 'remixed-project-id' &&
      firebaseConfig?.apiKey &&
      firebaseConfig?.firestoreDatabaseId
  );
}

const PREFERRED_ADMIN_GOOGLE_EMAIL_KEY = 'psb_preferred_admin_google_email';
const EMAIL_ID_REGEX = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;

export function normalizeGoogleEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function isValidGoogleEmail(email: string): boolean {
  const clean = normalizeGoogleEmail(email);
  return clean.length >= 5 && clean.length <= 200 && EMAIL_ID_REGEX.test(clean);
}

export function getPreferredAdminGoogleEmail(): string {
  try {
    const saved = localStorage.getItem(PREFERRED_ADMIN_GOOGLE_EMAIL_KEY);
    if (saved && isValidGoogleEmail(saved)) {
      return normalizeGoogleEmail(saved);
    }
  } catch {
    // ignore storage restrictions
  }
  return BOOTSTRAPPED_ADMIN_EMAIL;
}

export function setPreferredAdminGoogleEmail(email: string): string {
  const clean = normalizeGoogleEmail(email);
  const finalEmail = isValidGoogleEmail(clean) ? clean : BOOTSTRAPPED_ADMIN_EMAIL;
  try {
    localStorage.setItem(PREFERRED_ADMIN_GOOGLE_EMAIL_KEY, finalEmail);
  } catch {
    // ignore storage restrictions
  }
  return finalEmail;
}

export function isBootstrappedAdminUser(user: User | null | undefined): boolean {
  return Boolean(
    user &&
      user.emailVerified === true &&
      String(user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
  );
}

export async function signInWithGooglePopup(loginHint?: string): Promise<User> {
  const provider = new GoogleAuthProvider();
  const cleanHint = normalizeGoogleEmail(loginHint || '');
  provider.setCustomParameters({
    prompt: 'select_account',
    ...(isValidGoogleEmail(cleanHint) ? { login_hint: cleanHint } : {})
  });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

// Validate connection to Firestore on startup
async function testConnection() {
  if (!isFirebaseConfigured()) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
