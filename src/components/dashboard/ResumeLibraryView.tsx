import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  apiRequest,
  ApiError,
  uploadResumeStreamWithProgress,
} from '../../services/api';
import {
  deleteResumeRecord,
  getSubscription,
  randomId,
  saveAndApproveResumeProfile,
  saveNewResumeRecord,
  updateResumeParsingOrReplacement,
} from '../../services/firestoreRepository';
import {
  deleteStoragePath,
  uploadResumeToStorage,
} from '../../services/storageService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatFriendlyFirestoreError } from '../../lib/firebase';
import type { ExtractedProfile, ResumeRecord } from '../../types';
import { ResumeExportPreview } from './ResumeExportPreview';
import { ResumeImprovementPanel } from './ResumeImprovementPanel';

interface ResumeLibraryViewProps {
  resumes: ResumeRecord[];
  onRefresh: () => Promise<void>;
  onProceedToCreate: (resumeId: string) => void;
}

function emptyExtractedProfile(): ExtractedProfile {
  return {
    fullName: '',
    professionalTitle: '',
    email: '',
    phone: '',
    location: '',
    summary: '',
    skills: [],
    technicalSkills: [],
    softSkills: [],
    workExperience: [],
    education: [],
    projects: [],
    certifications: [],
    achievements: [],
    languages: [],
    socialLinks: { linkedin: '', github: '', portfolio: '' },
  };
}

export function ResumeLibraryView({
  resumes,
  onRefresh,
  onProceedToCreate,
}: ResumeLibraryViewProps) {
  const { user } = useAuth();
  const { notify, confirm } = useToast();
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadStage, setUploadStage] = useState<
    'validating' | 'uploading' | 'parsing' | 'ai_analyzing' | 'saving' | 'complete' | null
  >(null);
  const [uploadStatusMsg, setUploadStatusMsg] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [storageWarning, setStorageWarning] = useState('');
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [pastedResumeText, setPastedResumeText] = useState('');
  const [pastedFileName, setPastedFileName] = useState('Pasted_Resume.txt');
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(
    resumes[0]?.resumeId || null
  );
  const [editingProfile, setEditingProfile] = useState<ExtractedProfile | null>(
    () =>
      resumes[0]
        ? structuredClone(
            resumes[0].approvedProfile || resumes[0].extractedProfile
          )
        : null
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [newSkill, setNewSkill] = useState('');
  const [detailTab, setDetailTab] = useState<'profile' | 'improve' | 'export'>('profile');

  const selectedResume =
    resumes.find((r) => r.resumeId === selectedId) || resumes[0] || null;

  const selectResume = (r: ResumeRecord) => {
    setSelectedId(r.resumeId);
    setEditingProfile(
      structuredClone(r.approvedProfile || r.extractedProfile)
    );
  };

  const handleFileUpload = async (file: File, replaceTarget?: ResumeRecord) => {
    if (!user || uploading) return;
    setUploadError('');
    setStorageWarning('');
    setUploading(true);
    setUploadStage('validating');
    setUploadPct(5);
    setUploadStatusMsg(`Validating "${file.name}"...`);

    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.pdf') && !ext.endsWith('.docx')) {
      setUploading(false);
      setUploadStage(null);
      setUploadPct(0);
      setUploadError('Unsupported file format. Please upload a PDF or DOCX file.');
      return;
    }
    if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
      setUploading(false);
      setUploadStage(null);
      setUploadPct(0);
      setUploadError('File must be between 1 byte and 10 MB.');
      return;
    }

    if (!replaceTarget) {
      try {
        const sub = await getSubscription(user.uid);
        if (sub && resumes.length >= sub.usageLimits.maxResumes) {
          setUploading(false);
          setUploadStage(null);
          setUploadPct(0);
          setUploadError(
            `Resume library limit (${sub.usageLimits.maxResumes}) reached on your ${sub.plan} plan. Delete an older resume or replace an existing one.`
          );
          return;
        }
      } catch {
        // continue if subscription lookup unavailable
      }
    }

    setUploadStage('uploading');
    setUploadPct(10);
    setUploadStatusMsg('Uploading resume file...');

    const resumeId = replaceTarget ? replaceTarget.resumeId : randomId('res');
    const mimeType =
      file.type ||
      (ext.endsWith('.pdf')
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');

    try {
      let storagePath = '';
      let downloadUrl: string | undefined;

      try {
        setUploadStatusMsg('Uploading original file to Firebase Storage...');
        const stored = await uploadResumeToStorage(
          user.uid,
          resumeId,
          file,
          (pct) => {
            setUploadPct(10 + Math.round((pct / 100) * 18)); // 10% -> 28%
          }
        );
        storagePath = stored.storagePath;
        downloadUrl = stored.downloadUrl;
      } catch (storageErr) {
        const warnMsg =
          storageErr instanceof Error
            ? storageErr.message
            : 'Firebase Storage unavailable; continuing with server parsing.';
        console.warn('Firebase Storage upload warning:', warnMsg);
        setStorageWarning(
          'Cloud Storage bucket is not initialized yet; your parsed resume profile will still be saved in Cloud Firestore.'
        );
      }

      setUploadStage('uploading');
      setUploadPct(28);
      setUploadStatusMsg('Sending resume to parser...');

      const fd = new FormData();
      fd.append('resume', file);
      const extracted = await uploadResumeStreamWithProgress<{
        rawTextLength: number;
        extractedProfile: ExtractedProfile;
      }>('/api/resumes/extract-text?stream=1', fd, {
        onUploadProgress: (pct) => {
          setUploadStage('uploading');
          setUploadPct(28 + Math.round((pct / 100) * 12)); // 28% -> 40%
          setUploadStatusMsg(`Uploading resume to parser (${pct}%)...`);
        },
        onStageEvent: (evt) => {
          if (evt.stage === 'parsing') {
            setUploadStage('parsing');
            setUploadPct(evt.progress ?? 50);
            setUploadStatusMsg(
              evt.message || 'Parsing document and extracting text...'
            );
          } else if (evt.stage === 'ai_analyzing') {
            setUploadStage('ai_analyzing');
            setUploadPct(evt.progress ?? 75);
            setUploadStatusMsg(
              evt.message || 'Analyzing resume content with Gemini AI...'
            );
          } else if (evt.stage === 'saving') {
            setUploadStage('saving');
            setUploadPct(95);
            setUploadStatusMsg('Saving structured profile to Cloud Firestore...');
          }
        },
      });

      setUploadStage('saving');
      setUploadPct(95);
      setUploadStatusMsg('Saving structured profile to Cloud Firestore...');

      let savedRecord: ResumeRecord;
      if (replaceTarget) {
        if (
          replaceTarget.storagePath &&
          replaceTarget.storagePath !== storagePath
        ) {
          await deleteStoragePath(replaceTarget.storagePath);
        }
        savedRecord = await updateResumeParsingOrReplacement(
          replaceTarget.resumeId,
          {
            fileName: file.name,
            mimeType,
            fileSize: file.size,
            storagePath,
            downloadUrl,
            parsingStatus: 'parsed',
            parsingError: undefined,
            rawTextLength: extracted.rawTextLength,
            extractedProfile: extracted.extractedProfile,
          }
        );
      } else {
        savedRecord = await saveNewResumeRecord({
          resumeId,
          userId: user.uid,
          fileName: file.name,
          mimeType,
          fileSize: file.size,
          storagePath,
          downloadUrl,
          parsingStatus: 'parsed',
          rawTextLength: extracted.rawTextLength,
          extractedProfile: extracted.extractedProfile,
          approvedProfile: null,
          approved: false,
        });
      }

      setUploadStage('complete');
      setUploadPct(100);
      setUploadStatusMsg('Resume successfully processed.');
      await onRefresh();
      selectResume(savedRecord);
      setShowTextFallback(false);
      notify(
        replaceTarget
          ? 'Resume replaced & re-parsed with Gemini AI'
          : 'Resume extracted with Gemini AI',
        'success',
        'Review and approve your extracted profile below.'
      );
    } catch (err) {
      const apiErr = err instanceof ApiError ? err : null;
      const msg = formatFriendlyFirestoreError(err);
      setUploadError(msg);
      if (apiErr?.code === 'SCANNED_PDF' || apiErr?.code === 'EXTRACTION_FAILED') {
        setShowTextFallback(true);
        setPastedFileName(file.name);
      }
      if (!replaceTarget) {
        // Record failed attempt only if not replacing an existing valid record
        try {
          await saveNewResumeRecord({
            resumeId,
            userId: user.uid,
            fileName: file.name,
            mimeType,
            fileSize: file.size,
            storagePath: '',
            parsingStatus: 'failed',
            parsingError: msg,
            rawTextLength: 0,
            extractedProfile: emptyExtractedProfile(),
            approvedProfile: null,
            approved: false,
          });
          await onRefresh();
        } catch {
          // ignore
        }
      }
      notify('Resume parsing issue', 'error', msg);
    } finally {
      setUploading(false);
      setUploadStage(null);
      setUploadPct(0);
      setUploadStatusMsg('');
      setReplacingId(null);
    }
  };

  const handlePastedTextParse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || uploading) return;
    if (pastedResumeText.trim().length < 40) {
      setUploadError('Please paste at least 40 characters of resume text.');
      return;
    }
    setUploadError('');
    setUploading(true);
    setUploadStage('ai_analyzing');
    setUploadPct(70);
    setUploadStatusMsg('Analyzing pasted resume text with Gemini AI...');
    try {
      const extracted = await apiRequest<{
        rawTextLength: number;
        extractedProfile: ExtractedProfile;
      }>('/api/resumes/extract-text', {
        method: 'POST',
        body: JSON.stringify({
          pastedText: pastedResumeText.trim(),
          fileName: pastedFileName,
        }),
      });

      setUploadStage('saving');
      setUploadPct(95);
      setUploadStatusMsg('Saving structured profile to Cloud Firestore...');

      const saved = await saveNewResumeRecord({
        resumeId: randomId('res'),
        userId: user.uid,
        fileName: pastedFileName || 'Pasted_Resume.txt',
        mimeType: 'text/plain',
        fileSize: pastedResumeText.length,
        storagePath: '',
        parsingStatus: 'parsed',
        rawTextLength: extracted.rawTextLength,
        extractedProfile: extracted.extractedProfile,
        approvedProfile: null,
        approved: false,
      });

      setUploadStage('complete');
      setUploadPct(100);
      await onRefresh();
      selectResume(saved);
      setShowTextFallback(false);
      setPastedResumeText('');
      notify('Resume text parsed with Gemini AI', 'success');
    } catch (err) {
      const msg = formatFriendlyFirestoreError(err);
      setUploadError(msg);
      notify('Parsing failed', 'error', msg);
    } finally {
      setUploading(false);
      setUploadStage(null);
      setUploadPct(0);
      setUploadStatusMsg('');
    }
  };

  const handleDelete = async (r: ResumeRecord) => {
    const ok = await confirm({
      title: 'Delete Resume',
      description: `Permanently delete "${r.fileName}" and its Firebase Storage file? Existing portfolios retain their approved snapshots.`,
      confirmLabel: 'Delete Resume',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteResumeRecord(r);
      notify('Resume deleted', 'info');
      await onRefresh();
      setEditingProfile(null);
      setSelectedId(null);
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    }
  };

  const handleSaveProfile = async (approve: boolean) => {
    if (!selectedResume || !editingProfile) return;
    if (approve && !editingProfile.fullName.trim()) {
      notify('Full name is required before approving your profile.', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await saveAndApproveResumeProfile(
        selectedResume,
        editingProfile,
        approve
      );
      await onRefresh();
      selectResume(updated);
      notify(
        approve ? 'Profile approved & saved to Firestore' : 'Profile draft saved',
        'success'
      );
    } catch (err) {
      notify(formatFriendlyFirestoreError(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const activeProfile =
    editingProfile ||
    (selectedResume
      ? selectedResume.approvedProfile || selectedResume.extractedProfile
      : null);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
            Resume Library &amp; Profile Review
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload a PDF or DOCX resume to Firebase Storage. Verify extracted
            facts before generating your portfolio—PortfolioAI never fabricates
            missing fields.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowTextFallback((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ClipboardPaste className="h-3.5 w-3.5 text-indigo-700" />
          {showTextFallback ? 'Hide Text / OCR Fallback' : 'Scanned PDF / Paste Text Fallback'}
        </button>
      </div>

      {/* Hidden Replace Input */}
      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(e) => {
          const f = e.target.files?.[0];
          const target = resumes.find((r) => r.resumeId === replacingId);
          if (f && target) {
            void handleFileUpload(f, target);
          }
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFileUpload(f);
        }}
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
          dragging
            ? 'border-indigo-600 bg-indigo-50/50'
            : 'border-slate-300 bg-white'
        }`}
      >
        {uploading ? (
          <div className="space-y-3 py-2">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-indigo-700" />
            <p className="text-sm font-semibold text-slate-900">
              {uploadStatusMsg || 'Processing resume...'} ({uploadPct}%)
            </p>
            <div className="mx-auto h-2 w-72 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full bg-indigo-700 transition-all duration-300 ${
                  uploadStage === 'ai_analyzing' || uploadStage === 'parsing'
                    ? 'animate-pulse'
                    : ''
                }`}
                style={{ width: `${uploadPct}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">
              {uploadStage === 'validating' && 'Step 1 of 5: Validating file'}
              {uploadStage === 'uploading' && 'Step 2 of 5: Uploading file'}
              {uploadStage === 'parsing' &&
                'Step 3 of 5: Parsing PDF/DOCX text'}
              {uploadStage === 'ai_analyzing' &&
                'Step 4 of 5: Gemini AI structured analysis in progress'}
              {uploadStage === 'saving' &&
                'Step 5 of 5: Saving to Cloud Firestore'}
              {uploadStage === 'complete' && 'Complete'}
            </p>
          </div>
        ) : (
          <label className="cursor-pointer block">
            <FileUp className="mx-auto h-8 w-8 text-indigo-700" />
            <p className="mt-3 text-sm font-semibold text-slate-900">
              Drag and drop your resume here, or click to browse
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Supported formats: PDF, DOCX (multi-page supported) · Maximum size: 10 MB
            </p>
            <input
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleFileUpload(f);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
        )}

        {storageWarning && !uploadError && (
          <div className="mt-4 inline-flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-left text-xs text-amber-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{storageWarning}</span>
          </div>
        )}

        {uploadError && (
          <div className="mt-4 inline-flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-left text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{uploadError}</span>
            <button
              type="button"
              onClick={() => setUploadError('')}
              className="font-semibold text-rose-700 hover:underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* OCR / Pasted Resume Text Fallback */}
      {showTextFallback && (
        <form
          onSubmit={handlePastedTextParse}
          className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-6 space-y-4"
        >
          <div>
            <h2 className="text-sm font-semibold text-slate-950">
              Scanned PDF / Direct Text Extraction Fallback
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Image-only scanned PDFs do not expose selectable text without external
              OCR. Paste your resume text (or OCR output) below so Gemini AI can
              structure it accurately into your workspace.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Label / File Name
              </label>
              <input
                type="text"
                value={pastedFileName}
                onChange={(e) => setPastedFileName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Resume Text
            </label>
            <textarea
              rows={6}
              required
              minLength={40}
              value={pastedResumeText}
              onChange={(e) => setPastedResumeText(e.target.value)}
              placeholder="Paste the complete text from your resume..."
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowTextFallback(false)}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
            >
              {uploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Parse Pasted Text with Gemini
            </button>
          </div>
        </form>
      )}

      {/* Resumes List + Review Form */}
      {resumes.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No resumes uploaded yet. Upload your PDF or DOCX above to begin.
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Column: Resume List */}
          <div className="lg:col-span-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Uploaded Resumes ({resumes.length})
            </h2>
            {resumes.map((r) => {
              const selected = selectedResume?.resumeId === r.resumeId;
              return (
                <div
                  key={r.resumeId}
                  onClick={() => selectResume(r)}
                  className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                    selected
                      ? 'border-indigo-700 bg-indigo-50/40'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {r.fileName}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span>
                            {r.approved
                              ? 'Approved Profile'
                              : r.parsingStatus === 'failed'
                              ? 'Parsing Failed'
                              : 'Needs Review'}
                          </span>
                          <span>·</span>
                          <span>{Math.max(1, Math.round(r.fileSize / 1024))} KB</span>
                          {r.isImprovedVersion && (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                              {r.versionLabel || 'AI Improved'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReplacingId(r.resumeId);
                        replaceInputRef.current?.click();
                      }}
                      className="inline-flex items-center gap-1 text-indigo-700 hover:underline"
                    >
                      <Upload className="h-3 w-3" /> Replace
                    </button>
                    {r.parsingStatus === 'failed' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowTextFallback(true);
                          setPastedFileName(r.fileName);
                        }}
                        className="inline-flex items-center gap-1 text-amber-700 hover:underline"
                      >
                        <RefreshCw className="h-3 w-3" /> Paste Text
                      </button>
                    )}
                    {r.parsingStatus !== 'failed' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          selectResume(r);
                          setDetailTab('export');
                        }}
                        className="inline-flex items-center gap-1 text-slate-700 hover:text-indigo-700"
                      >
                        <Printer className="h-3 w-3" /> Export PDF
                      </button>
                    )}
                    {r.downloadUrl && (
                      <a
                        href={r.downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900"
                      >
                        <Download className="h-3 w-3" /> Download
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(r);
                      }}
                      className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 ml-auto"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: Review & Edit Extracted Profile */}
          <div className="lg:col-span-8">
            {selectedResume && activeProfile && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium">
                      {selectedResume.approved ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Profile Approved
                        </span>
                      ) : (
                        <span className="text-amber-700">
                          Pending Fact Review
                        </span>
                      )}
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500">
                        {selectedResume.fileName}
                      </span>
                    </div>
                    <h2 className="mt-1 text-lg font-bold text-slate-950">
                      Review &amp; Edit Extracted Profile
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setDetailTab('profile')}
                        className={`rounded-md px-3 py-1.5 font-medium ${
                          detailTab === 'profile'
                            ? 'bg-white text-slate-950 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Extracted Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailTab('improve')}
                        className={`rounded-md px-3 py-1.5 font-medium ${
                          detailTab === 'improve'
                            ? 'bg-white text-indigo-800 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        AI Resume Review &amp; Score
                      </button>
                      <button
                        type="button"
                        onClick={() => setDetailTab('export')}
                        className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 font-medium ${
                          detailTab === 'export'
                            ? 'bg-white text-indigo-800 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Printer className="h-3 w-3" />
                        ATS Print / PDF
                      </button>
                    </div>
                    {detailTab === 'profile' && (
                      <>
                        <button
                          type="button"
                          disabled={savingProfile}
                          onClick={() => handleSaveProfile(false)}
                          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Save Draft
                        </button>
                        <button
                          type="button"
                          disabled={savingProfile}
                          onClick={() => handleSaveProfile(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800"
                        >
                          {savingProfile ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Approve Profile
                        </button>
                      </>
                    )}
                    {selectedResume.approved && (
                      <button
                        type="button"
                        onClick={() => onProceedToCreate(selectedResume.resumeId)}
                        className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        Generate Portfolio →
                      </button>
                    )}
                  </div>
                </div>

                {detailTab === 'improve' ? (
                  <ResumeImprovementPanel
                    resume={selectedResume}
                    profile={activeProfile}
                    onSavedVersion={(newVer) => {
                      selectResume(newVer);
                      setDetailTab('export');
                    }}
                    onOpenExport={() => setDetailTab('export')}
                    onRefresh={onRefresh}
                  />
                ) : detailTab === 'export' ? (
                  <ResumeExportPreview
                    resumes={resumes}
                    selectedResume={selectedResume}
                    activeProfile={activeProfile}
                    onSelectResume={(r) => selectResume(r)}
                  />
                ) : (
                  <>

                {selectedResume.parsingStatus === 'failed' &&
                  selectedResume.parsingError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                      {selectedResume.parsingError} Use Replace Resume, Paste Text
                      Fallback, or fill in your profile fields manually below.
                    </div>
                  )}

                {/* Basic Identity */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={activeProfile.fullName}
                      onChange={(e) =>
                        setEditingProfile({
                          ...activeProfile,
                          fullName: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Professional Title
                    </label>
                    <input
                      type="text"
                      value={activeProfile.professionalTitle}
                      onChange={(e) =>
                        setEditingProfile({
                          ...activeProfile,
                          professionalTitle: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Email
                    </label>
                    <input
                      type="email"
                      value={activeProfile.email}
                      onChange={(e) =>
                        setEditingProfile({
                          ...activeProfile,
                          email: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Location
                    </label>
                    <input
                      type="text"
                      value={activeProfile.location}
                      onChange={(e) =>
                        setEditingProfile({
                          ...activeProfile,
                          location: e.target.value,
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* Summary */}
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Professional Summary
                  </label>
                  <textarea
                    rows={3}
                    value={activeProfile.summary}
                    onChange={(e) =>
                      setEditingProfile({
                        ...activeProfile,
                        summary: e.target.value,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                {/* Skills */}
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Technical &amp; Core Skills
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {activeProfile.technicalSkills.map((sk, idx) => (
                      <span
                        key={`${sk}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800"
                      >
                        {sk}
                        <button
                          type="button"
                          onClick={() =>
                            setEditingProfile({
                              ...activeProfile,
                              technicalSkills:
                                activeProfile.technicalSkills.filter(
                                  (_, i) => i !== idx
                                ),
                            })
                          }
                          className="text-slate-400 hover:text-rose-600"
                          aria-label={`Remove ${sk}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      value={newSkill}
                      onChange={(e) => setNewSkill(e.target.value)}
                      placeholder="Add a verified skill..."
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newSkill.trim()) {
                          e.preventDefault();
                          setEditingProfile({
                            ...activeProfile,
                            technicalSkills: [
                              ...activeProfile.technicalSkills,
                              newSkill.trim(),
                            ],
                          });
                          setNewSkill('');
                        }
                      }}
                      className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newSkill.trim()) return;
                        setEditingProfile({
                          ...activeProfile,
                          technicalSkills: [
                            ...activeProfile.technicalSkills,
                            newSkill.trim(),
                          ],
                        });
                        setNewSkill('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add
                    </button>
                  </div>
                </div>

                {/* Work Experience */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-800">
                      Work Experience ({activeProfile.workExperience.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProfile({
                          ...activeProfile,
                          workExperience: [
                            ...activeProfile.workExperience,
                            {
                              id: `exp-${Date.now()}`,
                              company: '',
                              position: '',
                              startDate: '',
                              endDate: '',
                              description: [''],
                              achievements: [],
                            },
                          ],
                        })
                      }
                      className="text-xs font-medium text-indigo-700 hover:underline"
                    >
                      + Add Role
                    </button>
                  </div>
                  {activeProfile.workExperience.map((exp, idx) => (
                    <div
                      key={exp.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          placeholder="Position"
                          value={exp.position}
                          onChange={(e) => {
                            const next = [...activeProfile.workExperience];
                            next[idx] = { ...exp, position: e.target.value };
                            setEditingProfile({
                              ...activeProfile,
                              workExperience: next,
                            });
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
                        />
                        <input
                          type="text"
                          placeholder="Company"
                          value={exp.company}
                          onChange={(e) => {
                            const next = [...activeProfile.workExperience];
                            next[idx] = { ...exp, company: e.target.value };
                            setEditingProfile({
                              ...activeProfile,
                              workExperience: next,
                            });
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Start Date"
                          value={exp.startDate}
                          onChange={(e) => {
                            const next = [...activeProfile.workExperience];
                            next[idx] = { ...exp, startDate: e.target.value };
                            setEditingProfile({
                              ...activeProfile,
                              workExperience: next,
                            });
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        />
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="End Date"
                            value={exp.endDate}
                            onChange={(e) => {
                              const next = [...activeProfile.workExperience];
                              next[idx] = { ...exp, endDate: e.target.value };
                              setEditingProfile({
                                ...activeProfile,
                                workExperience: next,
                              });
                            }}
                            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setEditingProfile({
                                ...activeProfile,
                                workExperience:
                                  activeProfile.workExperience.filter(
                                    (_, i) => i !== idx
                                  ),
                              })
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-rose-600 hover:bg-rose-50"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Responsibilities (one per line)"
                        value={exp.description.join('\n')}
                        onChange={(e) => {
                          const next = [...activeProfile.workExperience];
                          next[idx] = {
                            ...exp,
                            description: e.target.value.split('\n'),
                          };
                          setEditingProfile({
                            ...activeProfile,
                            workExperience: next,
                          });
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>

                {/* Projects */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-800">
                      Projects ({activeProfile.projects.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProfile({
                          ...activeProfile,
                          projects: [
                            ...activeProfile.projects,
                            {
                              id: `proj-${Date.now()}`,
                              name: '',
                              description: '',
                              technologies: [],
                              role: '',
                              liveUrl: '',
                              githubUrl: '',
                            },
                          ],
                        })
                      }
                      className="text-xs font-medium text-indigo-700 hover:underline"
                    >
                      + Add Project
                    </button>
                  </div>
                  {activeProfile.projects.map((proj, idx) => (
                    <div
                      key={proj.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          placeholder="Project Name"
                          value={proj.name}
                          onChange={(e) => {
                            const next = [...activeProfile.projects];
                            next[idx] = { ...proj, name: e.target.value };
                            setEditingProfile({
                              ...activeProfile,
                              projects: next,
                            });
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium"
                        />
                        <input
                          type="text"
                          placeholder="Your Role"
                          value={proj.role}
                          onChange={(e) => {
                            const next = [...activeProfile.projects];
                            next[idx] = { ...proj, role: e.target.value };
                            setEditingProfile({
                              ...activeProfile,
                              projects: next,
                            });
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        />
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Project description"
                        value={proj.description}
                        onChange={(e) => {
                          const next = [...activeProfile.projects];
                          next[idx] = { ...proj, description: e.target.value };
                          setEditingProfile({
                            ...activeProfile,
                            projects: next,
                          });
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                      />
                      <div className="grid gap-3 sm:grid-cols-3">
                        <input
                          type="text"
                          placeholder="Technologies (comma-separated)"
                          value={proj.technologies.join(', ')}
                          onChange={(e) => {
                            const next = [...activeProfile.projects];
                            next[idx] = {
                              ...proj,
                              technologies: e.target.value
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            };
                            setEditingProfile({
                              ...activeProfile,
                              projects: next,
                            });
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        />
                        <input
                          type="url"
                          placeholder="GitHub URL"
                          value={proj.githubUrl}
                          onChange={(e) => {
                            const next = [...activeProfile.projects];
                            next[idx] = { ...proj, githubUrl: e.target.value };
                            setEditingProfile({
                              ...activeProfile,
                              projects: next,
                            });
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                        />
                        <div className="flex gap-2">
                          <input
                            type="url"
                            placeholder="Live URL"
                            value={proj.liveUrl}
                            onChange={(e) => {
                              const next = [...activeProfile.projects];
                              next[idx] = { ...proj, liveUrl: e.target.value };
                              setEditingProfile({
                                ...activeProfile,
                                projects: next,
                              });
                            }}
                            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setEditingProfile({
                                ...activeProfile,
                                projects: activeProfile.projects.filter(
                                  (_, i) => i !== idx
                                ),
                              })
                            }
                            className="rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-rose-600"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Social Links */}
                <div className="grid gap-3 sm:grid-cols-3 border-t border-slate-100 pt-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      LinkedIn URL
                    </label>
                    <input
                      type="url"
                      value={activeProfile.socialLinks.linkedin}
                      onChange={(e) =>
                        setEditingProfile({
                          ...activeProfile,
                          socialLinks: {
                            ...activeProfile.socialLinks,
                            linkedin: e.target.value,
                          },
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      GitHub URL
                    </label>
                    <input
                      type="url"
                      value={activeProfile.socialLinks.github}
                      onChange={(e) =>
                        setEditingProfile({
                          ...activeProfile,
                          socialLinks: {
                            ...activeProfile.socialLinks,
                            github: e.target.value,
                          },
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Existing Website
                    </label>
                    <input
                      type="url"
                      value={activeProfile.socialLinks.portfolio}
                      onChange={(e) =>
                        setEditingProfile({
                          ...activeProfile,
                          socialLinks: {
                            ...activeProfile.socialLinks,
                            portfolio: e.target.value,
                          },
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
