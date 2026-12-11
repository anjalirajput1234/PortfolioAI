import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, FileUp, Loader2 } from 'lucide-react';
import { uploadResumeStreamWithProgress } from '../../services/api';
import {
  randomId,
  saveNewResumeRecord,
  updateUserOnboarding,
} from '../../services/firestoreRepository';
import { uploadResumeToStorage } from '../../services/storageService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatFriendlyFirestoreError } from '../../lib/firebase';
import type { ExtractedProfile, ResumeRecord } from '../../types';

const ROLES = [
  'Student',
  'Software Developer',
  'AI/ML Engineer',
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'Product Manager',
  'UI/UX Designer',
  'Data Analyst',
  'Freelancer',
  'Other',
];

const GOALS = [
  'Get a job',
  'Get an internship',
  'Attract clients',
  'Build a professional online presence',
  'Change career direction',
];

interface OnboardingWizardProps {
  onComplete: (uploadedResume?: ResumeRecord) => void;
}

export function OnboardingWizard({ onComplete }: OnboardingWizardProps) {
  const { user, setUser } = useAuth();
  const { notify } = useToast();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [role, setRole] = useState(user?.professionalRole || 'Software Developer');
  const [goal, setGoal] = useState(user?.primaryGoal || 'Get a job');
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStageMsg, setUploadStageMsg] = useState('');
  const [uploadError, setUploadError] = useState('');

  const saveOnboarding = async (completed = true) => {
    if (!user) return false;
    setSaving(true);
    try {
      const updated = await updateUserOnboarding(user.uid, {
        professionalRole: role,
        primaryGoal: goal,
        onboardingCompleted: completed,
      });
      setUser(updated);
      return true;
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Unable to save onboarding.',
        'error'
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    const ok = await saveOnboarding(true);
    if (ok) onComplete();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user || saving) return;

    setUploadError('');
    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.pdf') && !ext.endsWith('.docx')) {
      setUploadError('Unsupported file format. Please upload a PDF or DOCX file.');
      return;
    }
    if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
      setUploadError('File must be between 1 byte and 10 MB.');
      return;
    }

    setSaving(true);
    setUploadProgress(10);
    setUploadStageMsg('Preparing resume upload...');

    try {
      const resumeId = randomId('res');

      let storagePath = '';
      let downloadUrl: string | undefined;
      try {
        setUploadStageMsg('Uploading file to Firebase Storage...');
        const stored = await uploadResumeToStorage(
          user.uid,
          resumeId,
          file,
          (pct) => setUploadProgress(10 + Math.round((pct / 100) * 18))
        );
        storagePath = stored.storagePath;
        downloadUrl = stored.downloadUrl;
      } catch (storageErr) {
        console.warn('Storage upload warning:', storageErr);
      }

      setUploadProgress(28);
      setUploadStageMsg('Sending resume to parser...');

      const fd = new FormData();
      fd.append('resume', file);
      const extracted = await uploadResumeStreamWithProgress<{
        rawTextLength: number;
        extractedProfile: ExtractedProfile;
      }>('/api/resumes/extract-text?stream=1', fd, {
        onUploadProgress: (pct) => {
          setUploadProgress(28 + Math.round((pct / 100) * 12));
          setUploadStageMsg(`Uploading resume to parser (${pct}%)...`);
        },
        onStageEvent: (evt) => {
          if (evt.progress) {
            setUploadProgress(evt.progress);
          }
          if (evt.message) {
            setUploadStageMsg(evt.message);
          }
        },
      });

      setUploadProgress(95);
      setUploadStageMsg('Saving parsed profile to Cloud Firestore...');

      const saved = await saveNewResumeRecord({
        resumeId,
        userId: user.uid,
        fileName: file.name,
        mimeType:
          file.type ||
          (ext.endsWith('.pdf')
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
        fileSize: file.size,
        storagePath,
        downloadUrl,
        parsingStatus: 'parsed',
        rawTextLength: extracted.rawTextLength,
        extractedProfile: extracted.extractedProfile,
        approvedProfile: null,
        approved: false,
      });

      setUploadProgress(100);
      setUploadStageMsg('Resume successfully processed.');
      const updated = await updateUserOnboarding(user.uid, {
        professionalRole: role,
        primaryGoal: goal,
        onboardingCompleted: true,
      });
      setUser(updated);
      notify('Resume parsed and ready for review', 'success');
      onComplete(saved);
    } catch (err) {
      setUploadError(formatFriendlyFirestoreError(err));
    } finally {
      setSaving(false);
      setUploadProgress(0);
      setUploadStageMsg('');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-semibold text-indigo-700">
            Step {step} of 4
          </span>
          <button
            type="button"
            onClick={handleSkip}
            disabled={saving}
            className="font-medium text-slate-500 hover:text-slate-900"
          >
            Skip for now
          </button>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full bg-indigo-700 transition-all duration-300"
            style={{ width: `${(step / 4) * 100}%` }}
          />
        </div>

        {step === 1 && (
          <div className="mt-8 space-y-5">
            <h1 className="font-display text-2xl font-bold text-slate-950">
              Welcome to PortfolioAI, {user?.fullName || 'there'}.
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              Let’s personalize your workspace in under a minute. We’ll ask
              about your target role, primary goal, and optionally parse your
              existing resume into a structured profile.
            </p>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 space-y-1.5">
              <p className="font-semibold text-slate-800">
                Our Accuracy Commitment
              </p>
              <p>
                PortfolioAI only uses facts verified from your uploaded resume
                and manual edits—never fabricating experience, degrees, or metrics.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-800"
            >
              Get Started <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="mt-8 space-y-5">
            <h2 className="font-display text-xl font-bold text-slate-950">
              What is your primary professional role?
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {ROLES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setRole(item)}
                  className={`flex items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
                    role === item
                      ? 'border-indigo-700 bg-indigo-50 text-indigo-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{item}</span>
                  {role === item && (
                    <CheckCircle2 className="h-4 w-4 text-indigo-700" />
                  )}
                </button>
              ))}
            </div>
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-800"
              >
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="mt-8 space-y-5">
            <h2 className="font-display text-xl font-bold text-slate-950">
              What is your primary goal with PortfolioAI?
            </h2>
            <div className="space-y-2.5">
              {GOALS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setGoal(item)}
                  className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm font-medium transition-colors ${
                    goal === item
                      ? 'border-indigo-700 bg-indigo-50 text-indigo-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{item}</span>
                  {goal === item && (
                    <CheckCircle2 className="h-4 w-4 text-indigo-700" />
                  )}
                </button>
              ))}
            </div>
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-800"
              >
                Continue <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="mt-8 space-y-5">
            <h2 className="font-display text-xl font-bold text-slate-950">
              Upload your resume to get started
            </h2>
            <p className="text-sm text-slate-600">
              Upload a PDF or DOCX resume (max 10 MB). Gemini AI will structure
              your experience for your review before generating any portfolio.
            </p>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-10 text-center hover:border-indigo-500 hover:bg-indigo-50/30 transition-colors">
              {saving ? (
                <div className="space-y-2.5 w-full max-w-xs">
                  <Loader2 className="mx-auto h-8 w-8 animate-spin text-indigo-700" />
                  <p className="text-sm font-semibold text-slate-900">
                    {uploadStageMsg || 'Processing resume...'} ({uploadProgress}%)
                  </p>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full bg-indigo-700 transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <FileUp className="h-8 w-8 text-indigo-700" />
                  <p className="mt-3 text-sm font-semibold text-slate-900">
                    Click to select PDF or DOCX resume
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Max 10 MB · Stored securely in Firebase Storage
                  </p>
                </>
              )}
              <input
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={handleFileChange}
                disabled={saving}
                className="hidden"
              />
            </label>

            {uploadError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                {uploadError}
              </div>
            )}

            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(3)}
                disabled={saving}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleSkip}
                disabled={saving}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Finish &amp; Go to Dashboard
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
