import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  Database,
  Download,
  KeyRound,
  Loader2,
  MailCheck,
  Shield,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import {
  ADMIN_EMAIL,
  deleteAllUserData,
  exportAllUserData,
  getSubscription,
  runAdminLegacyMigration,
  updateUserProfileAndPrivacy,
} from '../../services/firestoreRepository';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  AvatarProviderStatus,
  PlanTier,
  SubscriptionRecord,
} from '../../types';

interface SettingsViewProps {
  onOpenUpgrade?: () => void;
}

export function SettingsView({ onOpenUpgrade }: SettingsViewProps = {}) {
  const {
    user,
    firebaseUser,
    setUser,
    changeAccountPassword,
    deleteFirebaseAuthUser,
    logout,
  } = useAuth();
  const { notify, confirm } = useToast();
  const [tab, setTab] = useState<
    'profile' | 'privacy' | 'billing' | 'integrations'
  >('profile');
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [professionalRole, setProfessionalRole] = useState(
    user?.professionalRole || ''
  );
  const [location, setLocation] = useState(user?.location || '');
  const [privacyDefaults, setPrivacyDefaults] = useState(
    user?.privacyDefaults || {
      showEmailByDefault: true,
      showPhoneByDefault: false,
      allowResumeDownloadByDefault: false,
    }
  );
  const [subscription, setSubscription] = useState<SubscriptionRecord | null>(
    null
  );
  const [billingConfigured, setBillingConfigured] = useState(false);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [providers, setProviders] = useState<AvatarProviderStatus[]>([]);
  const [migrationStatus, setMigrationStatus] = useState<{
    migrated: boolean;
    legacyRecordCounts?: { users: number; resumes: number; portfolios: number };
  } | null>(null);
  const [migrationLog, setMigrationLog] = useState('');
  const [migrating, setMigrating] = useState(false);
  const [checkingOut, setCheckingOut] = useState<PlanTier | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const hasPasswordProvider = Boolean(
    firebaseUser?.providerData.some((p) => p.providerId === 'password')
  );
  const isAdmin = user?.email.toLowerCase() === ADMIN_EMAIL;

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName || '');
    setProfessionalRole(user.professionalRole || '');
    setLocation(user.location || '');
    setPrivacyDefaults(user.privacyDefaults);

    Promise.all([
      getSubscription(user.uid),
      apiRequest<{ billingConfigured: boolean }>('/api/billing/status'),
      apiRequest<{ providers: AvatarProviderStatus[] }>('/api/avatar/providers'),
      apiRequest<{ emailConfigured: boolean }>('/api/notifications/status'),
      apiRequest<{
        migrated: boolean;
        legacyRecordCounts?: { users: number; resumes: number; portfolios: number };
      }>('/api/migration/status'),
    ])
      .then(([sub, billing, avatar, notif, mig]) => {
        if (sub) setSubscription(sub);
        setBillingConfigured(billing.billingConfigured);
        setProviders(avatar.providers);
        setEmailConfigured(notif.emailConfigured);
        setMigrationStatus(mig);
      })
      .catch(() => {});
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const updated = await updateUserProfileAndPrivacy(user.uid, {
        fullName,
        professionalRole,
        location,
        privacyDefaults,
      });
      setUser(updated);
      notify('Profile & privacy settings updated in Firestore', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await changeAccountPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      notify('Password updated', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Password change failed.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportData = async () => {
    if (!user) return;
    try {
      const jsonStr = await exportAllUserData(user);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'portfolioai-data-export.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('Data export downloaded', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed.', 'error');
    }
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    const ok = await confirm({
      title: 'Delete Account & All Data',
      description:
        'This permanently removes your Firebase user account, uploaded resumes in Storage, portfolios, analytics, and messages. This cannot be undone.',
      confirmLabel: 'Permanently Delete Account',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteAllUserData(user.uid);
      await deleteFirebaseAuthUser();
      notify('Account and all cloud data permanently deleted', 'info');
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Deletion requires recent sign-in. Sign out, sign back in, and retry.',
        'error'
      );
      if (String(err).includes('requires-recent-login')) {
        await logout();
      }
    }
  };

  const handleUpgradeCheckout = async (plan: PlanTier) => {
    setCheckingOut(plan);
    try {
      const res = await apiRequest<{
        billingConfigured: boolean;
        checkoutUrl?: string;
        message: string;
      }>('/api/billing/create-checkout-session', {
        method: 'POST',
        body: JSON.stringify({ plan }),
      });
      if (res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
      } else {
        notify(res.message, 'info');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Checkout unavailable.', 'error');
    } finally {
      setCheckingOut(null);
    }
  };

  const handleRunMigration = async () => {
    if (!firebaseUser) return;
    setMigrating(true);
    try {
      const token = await firebaseUser.getIdToken(true);
      const result = await runAdminLegacyMigration(token, (msg) =>
        setMigrationLog(msg)
      );
      setMigrationStatus((prev) => (prev ? { ...prev, migrated: true } : prev));
      setMigrationLog(
        `Verified: ${result.migratedUsers} user(s), ${result.migratedResumes} resume(s), ${result.migratedPortfolios} portfolio(s), ${result.migratedFiles} Storage file(s).`
      );
      notify('Legacy repository migrated & verified in Firebase', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Migration failed.',
        'error'
      );
    } finally {
      setMigrating(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
          Settings &amp; Privacy
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage account credentials, default portfolio visibility, plan limits,
          and external integrations.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 w-fit">
        {(
          [
            ['profile', 'Profile & Password'],
            ['privacy', 'Privacy & Data'],
            ['billing', 'Plan & Billing'],
            ['integrations', 'Integrations'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium ${
              tab === k
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-950">
              Account Profile
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Full Name
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Email Address
                </label>
                <input
                  type="email"
                  disabled
                  value={user?.email || ''}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Professional Role
                </label>
                <input
                  type="text"
                  value={professionalRole}
                  onChange={(e) => setProfessionalRole(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Location
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save Profile
            </button>
          </form>

          {hasPasswordProvider ? (
            <form
              onSubmit={handleChangePassword}
              className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <h2 className="text-base font-semibold text-slate-950 flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-slate-500" /> Password Management
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    New Password (min 8 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg border border-slate-200 bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                Update Password
              </button>
            </form>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-600">
              Signed in via <strong>Google Authentication</strong>. Password and
              multi-factor settings are managed through your Google Account.
            </div>
          )}
        </div>
      )}

      {tab === 'privacy' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-950 flex items-center gap-2">
              <Shield className="h-4 w-4 text-indigo-700" /> Default Portfolio
              Visibility
            </h2>
            <div className="space-y-2">
              <label className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-xs font-medium text-slate-800">
                <span>Show email address on newly created portfolios</span>
                <input
                  type="checkbox"
                  checked={privacyDefaults.showEmailByDefault}
                  onChange={(e) =>
                    setPrivacyDefaults({
                      ...privacyDefaults,
                      showEmailByDefault: e.target.checked,
                    })
                  }
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-xs font-medium text-slate-800">
                <span>Show phone number on newly created portfolios</span>
                <input
                  type="checkbox"
                  checked={privacyDefaults.showPhoneByDefault}
                  onChange={(e) =>
                    setPrivacyDefaults({
                      ...privacyDefaults,
                      showPhoneByDefault: e.target.checked,
                    })
                  }
                />
              </label>
              <label className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3 text-xs font-medium text-slate-800">
                <span>Allow visitors to download uploaded resume by default</span>
                <input
                  type="checkbox"
                  checked={privacyDefaults.allowResumeDownloadByDefault}
                  onChange={(e) =>
                    setPrivacyDefaults({
                      ...privacyDefaults,
                      allowResumeDownloadByDefault: e.target.checked,
                    })
                  }
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800"
            >
              Save Privacy Defaults
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-950">
              Your Data &amp; Retention
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportData}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" /> Export All Data (JSON)
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete Account
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-950 flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-indigo-700" />
                Subscription Plan:{' '}
                <span className="uppercase text-indigo-700">
                  {subscription?.plan || 'free'}
                </span>
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {billingConfigured
                  ? 'Stripe checkout integration is connected.'
                  : 'Stripe billing is inactive (awaiting STRIPE_SECRET_KEY in server secrets). Paid upgrades remain inactive until connected.'}
              </p>
            </div>
            {onOpenUpgrade && (
              <button
                type="button"
                onClick={onOpenUpgrade}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-medium text-indigo-800 hover:bg-indigo-100"
              >
                View Monthly Usage &amp; History →
              </button>
            )}
          </div>

          {subscription && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Portfolio Limit</p>
                <p className="mt-1 font-display text-xl font-bold tabular-nums">
                  {subscription.usageLimits.maxPortfolios}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Resume Library Limit</p>
                <p className="mt-1 font-display text-xl font-bold tabular-nums">
                  {subscription.usageLimits.maxResumes}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs text-slate-500">Monthly AI Edits</p>
                <p className="mt-1 font-display text-xl font-bold tabular-nums">
                  {subscription.usageLimits.aiEditsPerMonth}
                </p>
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 border-t border-slate-100 pt-5">
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-950">Pro Plan</p>
                <span className="font-code text-xs font-semibold text-slate-700">
                  10 Portfolios · 250 AI edits/mo
                </span>
              </div>
              <button
                type="button"
                disabled={checkingOut === 'pro'}
                onClick={() => handleUpgradeCheckout('pro')}
                className="w-full rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {checkingOut === 'pro'
                  ? 'Connecting...'
                  : billingConfigured
                  ? 'Upgrade to Pro via Stripe'
                  : 'Check Pro Upgrade Availability'}
              </button>
            </div>
            <div className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-950">
                  Career Pro Plan
                </p>
                <span className="font-code text-xs font-semibold text-slate-700">
                  100 Portfolios · Video Avatars
                </span>
              </div>
              <button
                type="button"
                disabled={checkingOut === 'career_pro'}
                onClick={() => handleUpgradeCheckout('career_pro')}
                className="w-full rounded-lg border border-indigo-200 bg-indigo-700 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
              >
                {checkingOut === 'career_pro'
                  ? 'Connecting...'
                  : billingConfigured
                  ? 'Upgrade to Career Pro via Stripe'
                  : 'Check Career Pro Availability'}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'integrations' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-950">
              External Provider Status
            </h2>
            <p className="text-xs text-slate-600">
              API credentials are managed exclusively through server-side
              environment secrets and are never exposed in the browser.
            </p>
            <div className="space-y-3">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-4 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{p.name}</p>
                    <p className="mt-0.5 text-slate-500">{p.description}</p>
                  </div>
                  <span
                    className={`font-semibold ${
                      p.configured ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {p.configured ? 'Configured' : 'Awaiting Secret'}
                  </span>
                </div>
              ))}

              <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <MailCheck className="h-3.5 w-3.5 text-slate-600" />
                    Transactional Email Alerts (Resend)
                  </p>
                  <p className="mt-0.5 text-slate-500">
                    Optional email alerts on new portfolio contact inquiries
                    (RESEND_API_KEY + RESEND_FROM_EMAIL).
                  </p>
                </div>
                <span
                  className={`font-semibold ${
                    emailConfigured ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {emailConfigured ? 'Configured' : 'Awaiting Secret'}
                </span>
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-indigo-950 flex items-center gap-2">
                    <Database className="h-4 w-4 text-indigo-700" />
                    Admin: Legacy Repository Migration to Firebase
                  </h3>
                  <p className="mt-1 text-xs text-indigo-800">
                    Status:{' '}
                    {migrationStatus?.migrated
                      ? 'Verified & Migrated to Cloud Firestore'
                      : 'Pending migration verification'}{' '}
                    {migrationStatus?.legacyRecordCounts &&
                      `(${migrationStatus.legacyRecordCounts.portfolios} legacy portfolio(s), ${migrationStatus.legacyRecordCounts.resumes} resume(s))`}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={migrating}
                  onClick={handleRunMigration}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
                >
                  {migrating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {migrationStatus?.migrated
                    ? 'Re-run Firebase Migration'
                    : 'Run Firebase Migration'}
                </button>
              </div>
              {migrationLog && (
                <p className="font-code text-[11px] text-indigo-900">
                  {migrationLog}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
