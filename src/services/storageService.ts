import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { storage } from '../lib/firebase';

export const MAX_RESUME_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

function sanitizeFilename(name: string): string {
  return (name || 'file')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
}

function formatStorageError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (
    msg.includes('storage/unauthorized') ||
    msg.includes('storage/unauthenticated')
  ) {
    return new Error(
      'Firebase Storage upload permission denied. Verify your email or check Storage rules.'
    );
  }
  if (
    msg.includes('storage/unknown') ||
    msg.includes('storage/bucket-not-found') ||
    msg.includes('storage/retry-limit-exceeded') ||
    msg.includes('storage/canceled') ||
    msg.includes('404')
  ) {
    return new Error(
      'Firebase Storage bucket is unavailable or not initialized yet in Firebase Console.'
    );
  }
  return err instanceof Error ? err : new Error(msg || 'Storage upload failed.');
}

function uploadWithProgress(
  path: string,
  data: Blob | Uint8Array | File,
  contentType: string,
  onProgress?: (percent: number) => void,
  options?: { stallTimeoutMs?: number; totalTimeoutMs?: number }
): Promise<{ storagePath: string; downloadUrl: string }> {
  const stallTimeoutMs = options?.stallTimeoutMs ?? 5000;
  const totalTimeoutMs = options?.totalTimeoutMs ?? 20000;

  return new Promise((resolve, reject) => {
    const storageRef = ref(storage, path);
    const task = uploadBytesResumable(storageRef, data, { contentType });

    let settled = false;
    let lastBytesTransferred = 0;

    const cleanup = () => {
      clearTimeout(stallTimer);
      clearTimeout(totalTimer);
    };

    const failAndCancel = (reason: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        task.cancel();
      } catch {
        // ignore cancel errors
      }
      reject(new Error(reason));
    };

    let stallTimer = setTimeout(() => {
      if (lastBytesTransferred === 0) {
        failAndCancel(
          'Firebase Storage upload stalled (bucket may not be initialized or reachable).'
        );
      }
    }, stallTimeoutMs);

    const totalTimer = setTimeout(() => {
      failAndCancel('Firebase Storage upload timed out.');
    }, totalTimeoutMs);

    task.on(
      'state_changed',
      (snap) => {
        if (settled) return;
        if (snap.bytesTransferred > lastBytesTransferred) {
          lastBytesTransferred = snap.bytesTransferred;
          clearTimeout(stallTimer);
          stallTimer = setTimeout(() => {
            failAndCancel('Firebase Storage upload stalled without progress.');
          }, stallTimeoutMs);
        }
        if (snap.totalBytes > 0 && onProgress) {
          onProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(formatStorageError(err));
      },
      async () => {
        if (settled) return;
        settled = true;
        cleanup();
        try {
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          resolve({ storagePath: path, downloadUrl });
        } catch (err) {
          reject(formatStorageError(err));
        }
      }
    );
  });
}

export async function uploadResumeToStorage(
  userId: string,
  resumeId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ storagePath: string; downloadUrl: string }> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
    throw new Error('Only PDF and DOCX resume files are permitted.');
  }
  if (file.size <= 0 || file.size > MAX_RESUME_BYTES) {
    throw new Error('Resume file size must be between 1 byte and 10 MB.');
  }
  const contentType = lower.endsWith('.pdf')
    ? 'application/pdf'
    : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const safeName = sanitizeFilename(file.name);
  const path = `resumes/${userId}/${resumeId}/${safeName}`;
  return uploadWithProgress(path, file, contentType, onProgress);
}

export async function uploadResumeBytesToStorage(
  userId: string,
  resumeId: string,
  fileName: string,
  mimeType: string,
  bytes: Uint8Array
): Promise<{ storagePath: string; downloadUrl: string }> {
  const safeName = sanitizeFilename(fileName);
  const path = `resumes/${userId}/${resumeId}/${safeName}`;
  return uploadWithProgress(path, bytes, mimeType);
}

export async function uploadProfileImageToStorage(
  userId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ storagePath: string; downloadUrl: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files are allowed for profile photos.');
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    throw new Error('Profile image must be smaller than 2 MB.');
  }
  const safeName = sanitizeFilename(file.name);
  const path = `profileImages/${userId}/${Date.now()}_${safeName}`;
  return uploadWithProgress(path, file, file.type, onProgress);
}

export async function uploadProjectImageToStorage(
  userId: string,
  portfolioId: string,
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ storagePath: string; downloadUrl: string }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files are allowed for project screenshots.');
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
    throw new Error('Project image must be smaller than 2 MB.');
  }
  const safeName = sanitizeFilename(file.name);
  const path = `projectImages/${userId}/${portfolioId}/${Date.now()}_${safeName}`;
  return uploadWithProgress(path, file, file.type, onProgress);
}

export async function deleteStoragePath(storagePath: string): Promise<void> {
  if (!storagePath) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('storage/object-not-found')) return;
    console.warn('Unable to delete Storage object:', storagePath, msg);
  }
}
