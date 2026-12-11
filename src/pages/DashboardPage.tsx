import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  CheckCheck,
  CreditCard,
  FileText,
  FolderKanban,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  MailCheck,
  Menu,
  Mic,
  PlusSquare,
  RefreshCw,
  Settings,
  Target,
  X,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import {
  ADMIN_EMAIL,
  cloneSamplePortfolioToWorkspace,
  deletePortfolioRecord,
  duplicatePortfolioRecord,
  listActivities,
  listNotifications,
  listOwnerAnalyticsEvents,
  listOwnerMessages,
  listPortfolios,
  listResumes,
  markAllNotificationsRead,
  publishPortfolioRecord,
  runAdminLegacyMigration,
  updatePortfolioRecord,
} from '../services/firestoreRepository';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  ActivityLogItem,
  ContactMessage,
  NotificationItem,
  PortfolioContent,
  PortfolioRecord,
  PortfolioSEO,
  ResumeRecord,
} from '../types';
import { OnboardingWizard } from '../components/auth/OnboardingWizard';
import { OverviewView } from '../components/dashboard/OverviewView';
import { PortfoliosView } from '../components/dashboard/PortfoliosView';
import { CreatePortfolioView } from '../components/dashboard/CreatePortfolioView';
import { ResumeLibraryView } from '../components/dashboard/ResumeLibraryView';
import { PortfolioEditorView } from '../components/dashboard/PortfolioEditorView';
import { AvatarStudioView } from '../components/dashboard/AvatarStudioView';
import { JobMatchingView } from '../components/dashboard/JobMatchingView';
import { AnalyticsView } from '../components/dashboard/AnalyticsView';
import { MessagesView } from '../components/dashboard/MessagesView';
import { SettingsView } from '../components/dashboard/SettingsView';
import { HelpSupportView } from '../components/dashboard/HelpSupportView';
import { UpgradeView } from '../components/dashboard/UpgradeView';

type DashboardTab =
  | 'overview'
  | 'portfolios'
  | 'create'
  | 'resumes'
  | 'avatar'
  | 'job-matching'
  | 'analytics'
  | 'messages'
  | 'upgrade'
  | 'settings'
  | 'help';

interface OverviewState {
  stats: {
    totalPortfolios: number;
    publishedPortfolios: number;
    totalViews: number;
    resumesCount: number;
    approvedResumesCount: number;
    unreadMessages: number;
  };
  portfolios: PortfolioRecord[];
  resumes: ResumeRecord[];
  activities: ActivityLogItem[];
  messages: ContactMessage[];
  notifications: NotificationItem[];
}

export function DashboardPage() {
  const {
    user,
    firebaseUser,
    emailVerified,
    needsEmailVerification,
    resendVerificationEmail,
    refreshVerificationStatus,
    logout,
  } = useAuth();
  const { notify, confirm } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialParamTab = searchParams.get('tab') as DashboardTab | null;
  const [tab, setTab] = useState<DashboardTab>(
    initialParamTab &&
      [
        'overview',
        'portfolios',
        'create',
        'resumes',
        'avatar',
        'job-matching',
        'analytics',
        'messages',
        'upgrade',
        'settings',
        'help',
      ].includes(initialParamTab)
      ? initialParamTab
      : 'overview'
  );
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const [migrationPending, setMigrationPending] = useState(false);
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);

  const [data, setData] = useState<OverviewState>({
    stats: {
      totalPortfolios: 0,
      publishedPortfolios: 0,
      totalViews: 0,
      resumesCount: 0,
      approvedResumesCount: 0,
      unreadMessages: 0,
    },
    portfolios: [],
    resumes: [],
    activities: [],
    messages: [],
    notifications: [],
  });

  const [editingPortfolio, setEditingPortfolio] =
    useState<PortfolioRecord | null>(null);
  const [preselectedResumeId, setPreselectedResumeId] = useState<string | null>(
    null
  );
  const [analyticsPortfolioId, setAnalyticsPortfolioId] =
    useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isAdmin = user?.email.toLowerCase() === ADMIN_EMAIL;

  const loadDashboard = useCallback(async () => {
    if (!user || !emailVerified) return;
    try {
      const [
        portfolios,
        resumes,
        activities,
        analyticsEvents,
        messages,
        notifications,
      ] = await Promise.all([
        listPortfolios(user.uid),
        listResumes(user.uid),
        listActivities(user.uid),
        listOwnerAnalyticsEvents(user.uid),
        listOwnerMessages(user.uid),
        listNotifications(user.uid),
      ]);

      const totalViews = analyticsEvents.filter(
        (ev) => ev.eventType === 'page_view'
      ).length;
      const unreadMessages = messages.filter((m) => m.status === 'unread').length;

      setData({
        stats: {
          totalPortfolios: portfolios.length,
          publishedPortfolios: portfolios.filter(
            (p) => p.publicationStatus === 'published'
          ).length,
          totalViews,
          resumesCount: resumes.length,
          approvedResumesCount: resumes.filter((r) => r.approved).length,
          unreadMessages,
        },
        portfolios,
        resumes,
        activities,
        messages,
        notifications,
      });

      if (user.email.toLowerCase() === ADMIN_EMAIL) {
        apiRequest<{ migrated: boolean }>('/api/migration/status')
          .then((st) => setMigrationPending(!st.migrated))
          .catch(() => {});
      }
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Unable to load dashboard data.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [user, emailVerified, notify]);

  useEffect(() => {
    if (user && emailVerified) {
      void loadDashboard();
    } else {
      setLoading(false);
    }
  }, [user, emailVerified, loadDashboard]);

  if (!user) return null;

  // Email Verification Gate for newly created Email/Password accounts
  if (needsEmailVerification) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm text-center space-y-5">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
            <MailCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-950">
              Verify your email address
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              To protect your private resumes and portfolios, please verify{' '}
              <strong className="text-slate-900">{user.email}</strong> using the
              verification link sent to your inbox.
            </p>
          </div>
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={verifyingEmail}
              onClick={async () => {
                setVerifyingEmail(true);
                try {
                  const verified = await refreshVerificationStatus();
                  if (verified) {
                    notify('Email verified — welcome to PortfolioAI', 'success');
                  } else {
                    notify(
                      'Verification not detected yet. Check your inbox or spam folder.',
                      'info'
                    );
                  }
                } finally {
                  setVerifyingEmail(false);
                }
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-800 disabled:opacity-50"
            >
              {verifyingEmail ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              I&apos;ve Verified My Email — Continue
            </button>
            <button
              type="button"
              disabled={resendingEmail}
              onClick={async () => {
                setResendingEmail(true);
                try {
                  await resendVerificationEmail();
                  notify('Verification email sent', 'success');
                } catch (err) {
                  notify(
                    err instanceof Error ? err.message : 'Unable to send email.',
                    'error'
                  );
                } finally {
                  setResendingEmail(false);
                }
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {resendingEmail ? 'Sending...' : 'Resend Verification Email'}
            </button>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/');
              }}
              className="w-full rounded-lg px-4 py-2 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!user.onboardingCompleted) {
    return (
      <OnboardingWizard
        onComplete={async (uploaded) => {
          await loadDashboard();
          if (uploaded) {
            setTab('resumes');
          }
        }}
      />
    );
  }

  const handleTogglePublish = async (p: PortfolioRecord) => {
    const nextPublish = p.publicationStatus !== 'published';
    try {
      await publishPortfolioRecord(p, nextPublish);
      await loadDashboard();
      notify(
        nextPublish ? 'Portfolio published live' : 'Portfolio moved to draft',
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed.', 'error');
    }
  };

  const handleRegenerate = async (p: PortfolioRecord) => {
    notify('Regenerating portfolio content with Gemini AI...', 'info');
    try {
      const generated = await apiRequest<{
        content: PortfolioContent;
        seo: PortfolioSEO;
      }>('/api/ai/generate-portfolio', {
        method: 'POST',
        body: JSON.stringify({
          approvedProfile: p.profileData,
          targetRole: p.targetRole,
          tone: p.tone,
        }),
      });
      await updatePortfolioRecord(
        {
          ...p,
          content: generated.content,
          seo: generated.seo,
        },
        p.slug
      );
      await loadDashboard();
      notify('Portfolio content regenerated', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Regeneration failed.',
        'error'
      );
    }
  };

  const handleDeletePortfolio = async (p: PortfolioRecord) => {
    const ok = await confirm({
      title: 'Delete Portfolio',
      description: `Delete "${p.title}" (/p/${p.slug}) permanently? This cannot be undone.`,
      confirmLabel: 'Delete Portfolio',
      destructive: true,
    });
    if (!ok) return;
    try {
      await deletePortfolioRecord(p);
      await loadDashboard();
      notify('Portfolio deleted', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleDuplicatePortfolio = async (p: PortfolioRecord) => {
    try {
      const copy = await duplicatePortfolioRecord(p);
      await loadDashboard();
      setEditingPortfolio(copy);
      notify('Portfolio duplicated as a new draft version', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Unable to duplicate portfolio.',
        'error'
      );
    }
  };

  const handleLoadSamplePortfolio = async () => {
    try {
      const created = await cloneSamplePortfolioToWorkspace(user);
      await loadDashboard();
      setEditingPortfolio(created);
      notify('Sample portfolio cloned into your workspace', 'success');
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Unable to load sample portfolio.',
        'error'
      );
    }
  };

  const handleRunAdminMigration = async () => {
    if (!firebaseUser) return;
    try {
      const token = await firebaseUser.getIdToken(true);
      const result = await runAdminLegacyMigration(token);
      setMigrationPending(false);
      await loadDashboard();
      notify(
        `Migrated ${result.migratedPortfolios} portfolio(s) and ${result.migratedResumes} resume(s) to Firebase`,
        'success'
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Firebase migration failed.',
        'error'
      );
    }
  };

  const handleCopyUrl = (p: PortfolioRecord) => {
    const url = `${window.location.origin}/p/${p.slug}`;
    navigator.clipboard?.writeText(url);
    setCopiedId(p.portfolioId);
    notify('Public portfolio URL copied', 'success', url);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const unreadNotificationsCount =
    data.notifications.filter((n) => !n.read).length + data.stats.unreadMessages;

  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'portfolios', label: 'My Portfolios', icon: FolderKanban },
    { id: 'create', label: 'Create Portfolio', icon: PlusSquare },
    { id: 'resumes', label: 'Resume Library', icon: FileText },
    { id: 'avatar', label: 'AI Avatar', icon: Mic },
    { id: 'job-matching', label: 'Job Matching', icon: Target },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    {
      id: 'messages',
      label: 'Messages',
      icon: Mail,
      badge: data.stats.unreadMessages,
    },
    { id: 'upgrade', label: 'Plans & Usage', icon: CreditCard },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'help', label: 'Help & Support', icon: HelpCircle },
  ];

  const activeNavLabel = editingPortfolio
    ? `Editing: ${editingPortfolio.title}`
    : navItems.find((n) => n.id === tab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 border-r border-slate-200 bg-white flex flex-col transition-transform lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <Link
            to="/"
            className="font-display text-lg font-bold tracking-tight text-slate-950"
          >
            PortfolioAI
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:text-slate-700 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = !editingPortfolio && tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setEditingPortfolio(null);
                  setTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-indigo-50 text-indigo-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="font-code text-xs font-semibold text-indigo-700 tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-900">
              {user.fullName}
            </p>
            <p className="truncate text-[11px] text-slate-500">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
            className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 min-w-0">
              <span className="hidden sm:inline">Workspace</span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-slate-900">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="Notifications"
              className="relative rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <Bell className="h-4 w-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-indigo-700 px-1 text-[10px] font-semibold text-white tabular-nums">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-11 z-40 w-80 rounded-2xl border border-slate-200 bg-white p-4 shadow-lg space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <p className="text-xs font-semibold text-slate-900">
                    Notifications
                  </p>
                  {data.notifications.some((n) => !n.read) && (
                    <button
                      type="button"
                      onClick={async () => {
                        await markAllNotificationsRead(user.uid);
                        await loadDashboard();
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-700 hover:underline"
                    >
                      <CheckCheck className="h-3 w-3" /> Mark all read
                    </button>
                  )}
                </div>

                <div className="max-h-64 overflow-y-auto space-y-2 text-xs">
                  {data.stats.unreadMessages > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        setEditingPortfolio(null);
                        setTab('messages');
                      }}
                      className="w-full rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-left"
                    >
                      <p className="font-semibold text-indigo-950">
                        {data.stats.unreadMessages} unread contact inquiry
                        {data.stats.unreadMessages > 1 ? 'ies' : ''}
                      </p>
                      <p className="mt-0.5 text-indigo-800">
                        Open Messages inbox →
                      </p>
                    </button>
                  )}

                  {data.notifications.length === 0 &&
                  data.stats.unreadMessages === 0 ? (
                    <p className="py-4 text-center text-slate-500">
                      No new notifications.
                    </p>
                  ) : (
                    data.notifications.slice(0, 8).map((n) => (
                      <div
                        key={n.id}
                        className={`rounded-xl border p-2.5 ${
                          n.read
                            ? 'border-slate-100 bg-white text-slate-600'
                            : 'border-indigo-200 bg-indigo-50/50 text-slate-900'
                        }`}
                      >
                        <p className="font-medium">{n.title}</p>
                        {n.detail && (
                          <p className="mt-0.5 text-[11px] opacity-80">
                            {n.detail}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            <Link
              to="/p/alex-rivera-demo"
              target="_blank"
              className="hidden sm:inline-block text-xs font-medium text-slate-600 hover:text-slate-950"
            >
              Sample Portfolio
            </Link>
          </div>
        </header>

        <main className="flex-1 p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {loading ? (
            <div className="space-y-4">
              <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
                <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
                <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
                <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
              </div>
            </div>
          ) : editingPortfolio ? (
            <PortfolioEditorView
              portfolio={editingPortfolio}
              onBack={() => {
                setEditingPortfolio(null);
                void loadDashboard();
              }}
              onUpdated={(updated) => {
                setEditingPortfolio(updated);
                void loadDashboard();
              }}
              onDuplicated={(copy) => {
                setEditingPortfolio(copy);
                void loadDashboard();
              }}
            />
          ) : (
            <>
              {tab === 'overview' && (
                <OverviewView
                  stats={data.stats}
                  portfolios={data.portfolios}
                  resumes={data.resumes}
                  activities={data.activities}
                  onNavigate={(nextTab) => setTab(nextTab as DashboardTab)}
                  onEditPortfolio={(p) => setEditingPortfolio(p)}
                  onTogglePublish={handleTogglePublish}
                  onRegeneratePortfolio={handleRegenerate}
                  onDeletePortfolio={handleDeletePortfolio}
                  onViewAnalytics={(pid) => {
                    setAnalyticsPortfolioId(pid);
                    setTab('analytics');
                  }}
                  onLoadSamplePortfolio={handleLoadSamplePortfolio}
                  showAdminMigrationBanner={isAdmin && migrationPending}
                  onRunAdminMigration={handleRunAdminMigration}
                  copiedId={copiedId}
                  onCopyUrl={handleCopyUrl}
                />
              )}
              {tab === 'portfolios' && (
                <PortfoliosView
                  portfolios={data.portfolios}
                  onCreateNew={() => setTab('create')}
                  onEdit={(p) => setEditingPortfolio(p)}
                  onTogglePublish={handleTogglePublish}
                  onRegenerate={handleRegenerate}
                  onDuplicate={handleDuplicatePortfolio}
                  onDelete={handleDeletePortfolio}
                  onViewAnalytics={(pid) => {
                    setAnalyticsPortfolioId(pid);
                    setTab('analytics');
                  }}
                  copiedId={copiedId}
                  onCopyUrl={handleCopyUrl}
                />
              )}
              {tab === 'create' && (
                <CreatePortfolioView
                  resumes={data.resumes}
                  initialResumeId={preselectedResumeId}
                  onGoToResumes={() => setTab('resumes')}
                  onCreated={(newPort) => {
                    void loadDashboard();
                    setEditingPortfolio(newPort);
                  }}
                />
              )}
              {tab === 'resumes' && (
                <ResumeLibraryView
                  resumes={data.resumes}
                  onRefresh={loadDashboard}
                  onProceedToCreate={(rid) => {
                    setPreselectedResumeId(rid);
                    setTab('create');
                  }}
                />
              )}
              {tab === 'avatar' && (
                <AvatarStudioView
                  portfolios={data.portfolios}
                  resumes={data.resumes}
                  onGoToSettings={() => setTab('settings')}
                />
              )}
              {tab === 'job-matching' && (
                <JobMatchingView
                  portfolios={data.portfolios}
                  onGoToCreate={() => setTab('create')}
                  onDraftCreated={(draft) => {
                    void loadDashboard();
                    setEditingPortfolio(draft);
                  }}
                />
              )}
              {tab === 'analytics' && (
                <AnalyticsView
                  portfolios={data.portfolios}
                  initialPortfolioId={analyticsPortfolioId}
                />
              )}
              {tab === 'messages' && (
                <MessagesView onChanged={loadDashboard} />
              )}
              {tab === 'upgrade' && (
                <UpgradeView
                  portfoliosCount={data.portfolios.length}
                  resumesCount={data.resumes.length}
                />
              )}
              {tab === 'settings' && (
                <SettingsView onOpenUpgrade={() => setTab('upgrade')} />
              )}
              {tab === 'help' && <HelpSupportView />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
