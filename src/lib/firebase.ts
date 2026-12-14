import { initializeApp } from 'firebase/app';
import { GoogleAuthProvider, getAuth } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAP_ADMIN_EMAIL = 'akash.sahoo0017@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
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
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function extractAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  if (err instanceof Error) {
    const match = err.message.match(/\((auth\/[a-z0-9-]+)\)/i);
    if (match) return match[1].toLowerCase();
  }
  return '';
}

export function formatReadableError(err: unknown, fallback = 'Operation failed. Please try again.'): string {
  const authCode = extractAuthErrorCode(err);
  if (authCode) {
    const currentHost =
      typeof window !== 'undefined' && window.location?.hostname
        ? window.location.hostname
        : 'this website domain';

    switch (authCode) {
      case 'auth/unauthorized-domain':
        return `Google Sign-In is not yet authorized for "${currentHost}". Please ask the portal administrator to add "${currentHost}" in Firebase Console under Authentication → Settings → Authorized domains.`;
      case 'auth/popup-closed-by-user':
        return 'Google sign-in was cancelled before completing. Please click Continue with Google and choose your account.';
      case 'auth/cancelled-popup-request':
        return 'A Google sign-in window is already open. Please finish or close it and try again.';
      case 'auth/popup-blocked':
        return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
      case 'auth/operation-not-allowed':
        return 'Google Sign-In is not enabled for this portal. Please enable the Google provider in Firebase Console.';
      case 'auth/network-request-failed':
        return 'Unable to reach Google Sign-In due to a network issue. Please check your internet connection and try again.';
      case 'auth/user-disabled':
        return 'This Google account has been disabled. Please contact the campus administrator.';
      case 'auth/too-many-requests':
        return 'Too many sign-in attempts right now. Please wait a moment and try again.';
      case 'auth/account-exists-with-different-credential':
        return 'An account with this email already exists using a different sign-in method.';
      default:
        return 'Unable to complete Google Sign-In right now. Please try again.';
    }
  }

  if (!(err instanceof Error)) return fallback;
  const msg = err.message || '';
  if (msg.startsWith('{') && msg.includes('"operationType"')) {
    try {
      const parsed = JSON.parse(msg) as FirestoreErrorInfo;
      if (parsed.error.toLowerCase().includes('permission')) {
        return `Permission denied for ${parsed.operationType} on ${parsed.path || 'database'}. Please check your sign-in status.`;
      }
      if (parsed.error.toLowerCase().includes('quota')) {
        return 'Daily database quota exceeded. Please try again later or upgrade the Firebase plan.';
      }
      return parsed.error || fallback;
    } catch {
      return fallback;
    }
  }
  return msg || fallback;
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
