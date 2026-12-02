import { getApps, initializeApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getAdditionalUserInfo,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateCurrentUser,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { getDownloadURL, getStorage, ref as storageRef, uploadBytes } from 'firebase/storage';
import firebaseAppletConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseAppletConfig);

export let analytics: Analytics | null = null;
if (typeof window !== 'undefined' && firebaseAppletConfig.measurementId) {
  isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      // Ignore analytics init failures in restricted iframes
    });
}

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogleAccount(loginHint?: string) {
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');
  provider.setCustomParameters(
    loginHint
      ? { prompt: 'select_account', login_hint: loginHint }
      : { prompt: 'select_account' }
  );
  return signInWithPopup(auth, provider);
}

const accountSessionAuthCache = new Map<string, Auth>();

function getAccountSessionAuth(uid: string): Auth {
  const existingCached = accountSessionAuthCache.get(uid);
  if (existingCached) return existingCached;
  const appName = `zifily_acct_${uid}`;
  const subApp =
    getApps().find((a) => a.name === appName) ||
    initializeApp(firebaseAppletConfig, appName);
  const subAuth = getAuth(subApp);
  accountSessionAuthCache.set(uid, subAuth);
  return subAuth;
}

export async function saveUserSessionToVault(user: User | null): Promise<void> {
  if (!user || !user.uid) return;
  try {
    const subAuth = getAccountSessionAuth(user.uid);
    await subAuth.authStateReady();
    await updateCurrentUser(subAuth, user);
  } catch (err) {
    console.warn('Could not save account session to vault', err);
  }
}

export async function restoreUserSessionFromVault(uid: string): Promise<boolean> {
  if (!uid) return false;
  try {
    const subAuth = getAccountSessionAuth(uid);
    await subAuth.authStateReady();
    const cachedUser = subAuth.currentUser;
    if (!cachedUser || cachedUser.uid !== uid) {
      return false;
    }
    await cachedUser.getIdToken(true);
    await updateCurrentUser(auth, cachedUser);
    return true;
  } catch (err) {
    console.warn('Could not restore cached account session', err);
    return false;
  }
}

export async function removeUserSessionFromVault(uid: string | null | undefined): Promise<void> {
  if (!uid) return;
  try {
    const subAuth = getAccountSessionAuth(uid);
    await subAuth.authStateReady();
    if (subAuth.currentUser) {
      await signOut(subAuth);
    }
  } catch (err) {
    console.warn('Could not remove account session from vault', err);
  }
}

export const db: Firestore =
  firebaseAppletConfig.firestoreDatabaseId &&
  firebaseAppletConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, firebaseAppletConfig.firestoreDatabaseId)
    : getFirestore(app);

export const storage = getStorage(app);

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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => stripUndefinedDeep(item))
      .filter((item) => item !== undefined) as unknown as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    // Preserve Firestore FieldValue / Timestamp / Date objects intact
    return value;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) continue;
    const cleaned = stripUndefinedDeep(v);
    if (cleaned !== undefined) {
      out[k] = cleaned;
    }
  }
  return out as T;
}

export async function verifyBackendSession(user: User): Promise<{
  valid: boolean;
  uid?: string;
  isAdmin?: boolean;
} | null> {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ idToken }),
    });
    if (!res.ok) return null;
    return (await res.json()) as { valid: boolean; uid?: string; isAdmin?: boolean };
  } catch {
    return null;
  }
}

export function getChatThreadId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function formatFileSizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

async function compressImageToBlobAndUrl(
  file: File,
  maxDimension = 960,
  quality = 0.74,
  maxInlineChars = 105000
): Promise<{ blob: Blob; dataUrl: string }> {
  const rawUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Invalid image'));
      image.src = rawUrl;
    });

    let width = img.naturalWidth || 800;
    let height = img.naturalHeight || 800;
    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.max(1, Math.round((height * maxDimension) / width));
        width = maxDimension;
      } else {
        width = Math.max(1, Math.round((width * maxDimension) / height));
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const fallbackUrl = await readFileAsDataUrl(file);
      return { blob: file, dataUrl: fallbackUrl };
    }
    ctx.drawImage(img, 0, 0, width, height);

    let currentQuality = quality;
    let dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
    while (dataUrl.length > maxInlineChars && currentQuality > 0.34) {
      currentQuality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
    }

    if (dataUrl.length > maxInlineChars) {
      const scale = 0.65;
      canvas.width = Math.max(240, Math.round(width * scale));
      canvas.height = Math.max(240, Math.round(height * scale));
      const smallCtx = canvas.getContext('2d');
      if (smallCtx) {
        smallCtx.drawImage(img, 0, 0, canvas.width, canvas.height);
        dataUrl = canvas.toDataURL('image/jpeg', 0.6);
      }
    }

    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((b) => resolve(b || file), 'image/jpeg', currentQuality);
    });

    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(rawUrl);
  }
}

let storageDisabledForSession = false;

async function tryUploadToStorage(path: string, data: Blob, timeoutMs = 2800): Promise<string | null> {
  if (storageDisabledForSession) return null;
  try {
    const ref = storageRef(storage, path);
    const uploadPromise = uploadBytes(ref, data).then((snap) => getDownloadURL(snap.ref));
    const timeoutPromise = new Promise<null>((resolve) => {
      window.setTimeout(() => resolve(null), timeoutMs);
    });
    const result = await Promise.race([uploadPromise, timeoutPromise]);
    if (typeof result === 'string' && result.length > 0) {
      return result;
    }
    storageDisabledForSession = true;
    return null;
  } catch {
    storageDisabledForSession = true;
    return null;
  }
}

export async function uploadMediaAsset(
  file: File,
  folder: string
): Promise<{ url: string; kind: 'image' | 'video' | 'file'; sizeLabel: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 60) || 'asset';
  const uid = auth.currentUser?.uid || 'anon';
  const path = `${folder}/${uid}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${safeName}`;

  if (file.type.startsWith('image/')) {
    const maxInlineChars = (folder === 'work_posts' || folder === 'listings') ? 95000 : 180000;
    const { blob, dataUrl } = await compressImageToBlobAndUrl(file, 960, 0.74, maxInlineChars);
    const storageUrl = await tryUploadToStorage(path, blob, 2800);
    return {
      url: storageUrl || dataUrl,
      kind: 'image',
      sizeLabel: formatFileSizeLabel(blob.size || file.size),
    };
  }

  if (file.type.startsWith('video/')) {
    const storageUrl = await tryUploadToStorage(path, file, 6000);
    if (storageUrl) {
      return {
        url: storageUrl,
        kind: 'video',
        sizeLabel: formatFileSizeLabel(file.size),
      };
    }
    if (file.size <= 400 * 1024) {
      const dataUrl = await readFileAsDataUrl(file);
      return {
        url: dataUrl,
        kind: 'video',
        sizeLabel: formatFileSizeLabel(file.size),
      };
    }
    throw new Error('Video exceeds 400 KB inline limit when Cloud Storage is unavailable.');
  }

  const storageUrl = await tryUploadToStorage(path, file, 4500);
  if (storageUrl) {
    return {
      url: storageUrl,
      kind: 'file',
      sizeLabel: formatFileSizeLabel(file.size),
    };
  }
  if (file.size <= 400 * 1024) {
    const dataUrl = await readFileAsDataUrl(file);
    return {
      url: dataUrl,
      kind: 'file',
      sizeLabel: formatFileSizeLabel(file.size),
    };
  }
  throw new Error('Document exceeds 400 KB inline limit when Cloud Storage is unavailable.');
}

export {
  arrayRemove,
  arrayUnion,
  collection,
  createUserWithEmailAndPassword,
  deleteDoc,
  deleteUser,
  doc,
  EmailAuthProvider,
  getAdditionalUserInfo,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onAuthStateChanged,
  onSnapshot,
  orderBy,
  query,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  serverTimestamp,
  setDoc,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateDoc,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  where,
  writeBatch,
};
export type { User };
