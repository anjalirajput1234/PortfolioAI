import { Router } from 'express';
import multer from 'multer';
import {
  requireAuth,
  requireVerifiedEmail,
  type AuthenticatedRequest,
} from '../services/authService.ts';
import { extractResumeProfileWithGemini } from '../services/geminiService.ts';
import {
  extractResumeText,
  MAX_RESUME_BYTES,
  validateResumeFile,
} from '../services/resumeParserService.ts';

export const resumeRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_RESUME_BYTES },
});

resumeRouter.post(
  '/extract-text',
  requireAuth,
  requireVerifiedEmail,
  (req, res, next) => {
    req.setTimeout(120000);
    res.setTimeout(120000);
    const contentType = String(req.headers['content-type'] || '');
    if (contentType.includes('application/json')) {
      next();
      return;
    }
    upload.single('resume')(req, res, (err) => {
      if (err) {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(400).json({ error: 'Resume exceeds the 10 MB maximum limit.' });
          return;
        }
        res.status(400).json({ error: 'File upload failed. Please try again.' });
        return;
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res) => {
    const wantsStream =
      String(req.headers.accept || '').includes('application/x-ndjson') ||
      req.query.stream === '1';

    let streamStarted = false;
    const ensureStreamHeaders = () => {
      if (!wantsStream || streamStarted) return;
      streamStarted = true;
      res.status(200);
      res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
    };

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!wantsStream || res.writableEnded) return;
      ensureStreamHeaders();
      res.write(`${JSON.stringify(payload)}\n`);
    };

    const sendError = (statusCode: number, error: string, code?: string) => {
      if (wantsStream) {
        writeEvent({ type: 'error', statusCode, code, error });
        res.end();
      } else {
        res.status(statusCode).json(code ? { code, error } : { error });
      }
    };

    const pastedText =
      typeof req.body?.pastedText === 'string' ? req.body.pastedText.trim() : '';

    let rawText = '';

    if (pastedText.length >= 40) {
      rawText = pastedText;
      writeEvent({
        type: 'progress',
        stage: 'parsing',
        progress: 65,
        message: 'Preparing pasted resume text...',
      });
    } else {
      const file = req.file;
      if (!file) {
        sendError(
          400,
          'Please upload a PDF/DOCX resume or paste at least 40 characters of resume text.'
        );
        return;
      }

      const validation = validateResumeFile(
        file.originalname,
        file.mimetype,
        file.size
      );
      if (!validation.valid) {
        sendError(400, validation.error || 'Unsupported file.');
        return;
      }

      writeEvent({
        type: 'progress',
        stage: 'parsing',
        progress: 48,
        message: `Parsing ${validation.ext.toUpperCase().slice(1)} document and extracting text...`,
      });

      try {
        const extracted = await extractResumeText(file.buffer, validation.ext);
        if (extracted.isLikelyScanned || extracted.text.length < 40) {
          sendError(
            422,
            'This PDF appears to be a scanned image or contains fewer than 40 characters of selectable text. Please upload a text-based PDF/DOCX or paste your resume text using the Text Fallback panel.',
            'SCANNED_PDF'
          );
          return;
        }
        rawText = extracted.text;
        writeEvent({
          type: 'progress',
          stage: 'parsing',
          progress: 68,
          message: `Extracted ${rawText.length.toLocaleString()} characters from resume.`,
        });
      } catch (err) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to extract text from this file. Ensure the PDF contains selectable text, upload a DOCX file, or paste your resume text manually.';
        sendError(422, msg, 'EXTRACTION_FAILED');
        return;
      }
    }

    try {
      const extractedProfile = await extractResumeProfileWithGemini(
        rawText,
        (status) => {
          const progress =
            status.stage === 'analyzing'
              ? 74
              : status.stage === 'retrying'
              ? 82
              : 88;
          writeEvent({
            type: 'progress',
            stage: 'ai_analyzing',
            progress,
            message: status.message,
          });
        }
      );

      if (wantsStream) {
        writeEvent({
          type: 'complete',
          stage: 'saving',
          progress: 95,
          rawTextLength: rawText.length,
          extractedProfile,
        });
        res.end();
      } else {
        res.status(200).json({
          rawTextLength: rawText.length,
          extractedProfile,
        });
      }
    } catch (err) {
      sendError(
        502,
        err instanceof Error
          ? err.message
          : 'Gemini AI extraction failed. Please retry.',
        'AI_EXTRACTION_FAILED'
      );
    }
  }
);
