import fs from 'node:fs';
import path from 'node:path';
import mammoth from 'mammoth';
import { extractText } from 'unpdf';

const LEGACY_UPLOADS_ROOT = path.resolve(process.cwd(), 'data', 'uploads');
export const MAX_RESUME_BYTES = 10 * 1024 * 1024; // 10MB

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx']);
const ALLOWED_MIMES = new Set([
  '',
  'application/pdf',
  'application/x-pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/octet-stream', // fallback when browser omits docx/pdf mime, guarded by extension & header check
]);

const EXTRACTION_TIMEOUT_MS = 25000;

export function validateResumeFile(
  fileName: string,
  mimeType: string,
  size: number
): { valid: boolean; ext: string; error?: string } {
  const ext = path.extname(fileName || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      ext,
      error: 'Unsupported file type. Please upload a PDF or DOCX resume.',
    };
  }
  const normalizedMime = (mimeType || '').trim().toLowerCase();
  if (!ALLOWED_MIMES.has(normalizedMime)) {
    return {
      valid: false,
      ext,
      error: 'Invalid MIME type. Only PDF and DOCX files are permitted.',
    };
  }
  if (size <= 0 || size > MAX_RESUME_BYTES) {
    return {
      valid: false,
      ext,
      error: 'File size must be between 1 byte and 10 MB.',
    };
  }
  return { valid: true, ext };
}

function hasValidFileSignature(buffer: Buffer, ext: string): boolean {
  if (!buffer || buffer.length < 4) return false;
  if (ext === '.pdf') {
    const headerSlice = buffer.subarray(0, Math.min(1024, buffer.length)).toString('latin1');
    return headerSlice.includes('%PDF-');
  }
  if (ext === '.docx') {
    // DOCX is a ZIP container starting with PK\x03\x04 (or PK\x05\x06)
    return buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05);
  }
  return false;
}

async function withExtractionTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('Document text extraction timed out. Try a smaller file or paste your resume text.'));
        }, EXTRACTION_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function extractResumeText(
  buffer: Buffer,
  ext: string
): Promise<{ text: string; isLikelyScanned: boolean }> {
  if (!hasValidFileSignature(buffer, ext)) {
    throw new Error(
      ext === '.pdf'
        ? 'Invalid or corrupted PDF file (missing %PDF header).'
        : 'Invalid or corrupted DOCX file.'
    );
  }

  if (ext === '.pdf') {
    const result = await withExtractionTimeout(
      extractText(new Uint8Array(buffer), {
        mergePages: true,
      })
    );
    const text = (
      Array.isArray(result.text)
        ? result.text.join('\n')
        : String(result.text || '')
    )
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .trim();

    // Multi-page or image-heavy PDFs with < 40 selectable characters are typically scanned images
    const isLikelyScanned = text.length < 40;
    return { text, isLikelyScanned };
  }
  if (ext === '.docx') {
    const result = await withExtractionTimeout(mammoth.extractRawText({ buffer }));
    const text = String(result.value || '')
      .replace(/\r\n/g, '\n')
      .trim();
    return { text, isLikelyScanned: false };
  }
  throw new Error('Unsupported resume format. Upload PDF or DOCX.');
}

export interface LegacyUploadFile {
  userId: string;
  resumeId: string;
  fileName: string;
  mimeType: string;
  base64: string;
}

export async function readLegacyUploadsForMigration(
  resumeRecords: Array<{
    userId: string;
    resumeId: string;
    fileName: string;
    mimeType: string;
    storagePath: string;
  }>
): Promise<LegacyUploadFile[]> {
  if (!fs.existsSync(LEGACY_UPLOADS_ROOT)) return [];
  const results: LegacyUploadFile[] = [];

  for (const r of resumeRecords) {
    if (!r.storagePath) continue;
    try {
      const resolved = path.resolve(process.cwd(), r.storagePath);
      if (!resolved.startsWith(LEGACY_UPLOADS_ROOT + path.sep)) continue;
      if (!fs.existsSync(resolved)) continue;
      const buf = await fs.promises.readFile(resolved);
      results.push({
        userId: r.userId,
        resumeId: r.resumeId,
        fileName: r.fileName,
        mimeType:
          r.mimeType ||
          (r.fileName.toLowerCase().endsWith('.pdf')
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
        base64: buf.toString('base64'),
      });
    } catch {
      // skip unreadable legacy file
    }
  }
  return results;
}
