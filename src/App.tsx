import { useCallback, useEffect, useMemo, useState } from 'react';
import { Footer } from './components/Footer.tsx';
import { FeedbackModal } from './components/FeedbackModal.tsx';
import { Navbar } from './components/Navbar.tsx';
import { QrTicketModal } from './components/QrTicketModal.tsx';
import { RegistrationModal } from './components/RegistrationModal.tsx';
import { type LanguageCode } from './i18n/index.ts';
import { apiFetch, setMemoryAuthToken } from './lib/api.ts';
import {
  loadAdminFullBackup,
  loadPublicBackup,
  saveAdminFullBackup,
  savePublicBackup,
  type AdminFullBackupEnvelope,
  type PublicBackupEnvelope,
} from './lib/campusBackup.ts';
import { AboutPage, VerifyCertificatePage } from './pages/AboutAndVerifyPages.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { AuthPages } from './pages/AuthPages.tsx';
import { CalendarPage } from './pages/CalendarPage.tsx';
import { CampusMapPage } from './pages/CampusMapPage.tsx';
import { ExplorerPage } from './pages/ExplorerPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { JavaBlueprintPage } from './pages/JavaBlueprintPage.tsx';
import { StudentDashboardPage } from './pages/StudentDashboardPage.tsx';
import type {
  Announcement,
  AppView,
  CampusEvent,
  CertificateItem,
  EventCategory,
  NotificationItem,
  StudentRegistration,
  UserSession,
  Venue,
  WaitingListItem,
} from './types.ts';

export default function App() {
  const [lang, setLang] = useState<LanguageCode>('en');
  const [view, setView] = useState<AppView>('home');
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Public bootstrap data
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [categories, setCategories] = useState<EventCategory[]>([]);
  const [venues, setVenues] = useState<Venue[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [events, setEvents] = useState<CampusEvent[]>([]);

  // Student dashboard data
  const [registrations, setRegistrations] = useState<StudentRegistration[]>([]);
  const [waitingList, setWaitingList] = useState<WaitingListItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [certificates, setCertificates] = useState<CertificateItem[]>([]);

  // Modals
  const [registeringEvent, setRegisteringEvent] = useState<CampusEvent | null>(null);
  const [viewingTicket, setViewingTicket] = useState<StudentRegistration | null>(null);
  const [feedbackEvent, setFeedbackEvent] = useState<CampusEvent | null>(null);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  }, []);

  const hasAnyAdminBackupData = (data: AdminFullBackupEnvelope['data'] | undefined): boolean => {
    if (!data) return false;
    return (
      (data.venues?.length || 0) > 0 ||
      (data.events?.length || 0) > 0 ||
      (data.announcements?.length || 0) > 0 ||
      (data.students?.length || 0) > 0 ||
      (data.registrations?.length || 0) > 0 ||
      Boolean(data.site_settings?.some((s) => s.key === 'college_logo_data_url' && s.value))
    );
  };

  const syncOrRestoreAdminBackup = useCallback(async (allowRestore: boolean) => {
    try {
      const backupRes = await apiFetch<AdminFullBackupEnvelope & { needsAdminRestore?: boolean }>(
        '/api/admin/backup'
      );
      const serverEmpty =
        backupRes.data.venues.length === 0 &&
        backupRes.data.events.length === 0 &&
        backupRes.data.announcements.length === 0 &&
        backupRes.data.students.length === 0;

      if (allowRestore && (backupRes.needsAdminRestore || serverEmpty)) {
        const savedFull = await loadAdminFullBackup();
        if (savedFull && hasAnyAdminBackupData(savedFull.data)) {
          await apiFetch('/api/admin/restore-backup', {
            method: 'POST',
            body: JSON.stringify({ data: savedFull.data }),
          });
          const refreshed = await apiFetch<AdminFullBackupEnvelope>('/api/admin/backup');
          await saveAdminFullBackup({ updatedAt: refreshed.updatedAt, data: refreshed.data });
          return true;
        }
      }

      await saveAdminFullBackup({ updatedAt: backupRes.updatedAt, data: backupRes.data });
      return false;
    } catch {
      return false;
    }
  }, []);

  const loadPublicData = useCallback(
    async (options?: { allowRestore?: boolean; syncAdmin?: boolean }) => {
      const allowRestore = options?.allowRestore ?? false;
      type BootstrapResponse = {
        settings: Record<string, string>;
        categories: EventCategory[];
        venues: Venue[];
        announcements: Announcement[];
        events: CampusEvent[];
        hasClaimedAdmin?: boolean;
        publicBackup?: PublicBackupEnvelope;
      };

      let res = await apiFetch<BootstrapResponse>('/api/public/bootstrap');
      if (allowRestore && !res.hasClaimedAdmin && !res.publicBackup?.hasUserData) {
        const savedPublic = await loadPublicBackup();
        if (savedPublic && savedPublic.hasUserData) {
          const restoreRes = await apiFetch<{ restored: boolean }>('/api/public/restore-backup', {
            method: 'POST',
            body: JSON.stringify({ payloadJson: savedPublic.payloadJson, sig: savedPublic.sig }),
          }).catch(() => ({ restored: false }));
          if (restoreRes.restored) {
            res = await apiFetch<BootstrapResponse>('/api/public/bootstrap');
          }
        }
      }

      if (res.publicBackup && (res.hasClaimedAdmin || res.publicBackup.hasUserData)) {
        await savePublicBackup(res.publicBackup);
      }

      setSettings(res.settings || {});
      setCategories(res.categories || []);
      setVenues(res.venues || []);
      setAnnouncements(res.announcements || []);
      setEvents(res.events || []);

      if (options?.syncAdmin) {
        await syncOrRestoreAdminBackup(false);
      }
    },
    [syncOrRestoreAdminBackup]
  );

  const loadStudentDashboard = useCallback(async () => {
    try {
      const res = await apiFetch<{
        registrations: StudentRegistration[];
        waitingList: WaitingListItem[];
        notifications: NotificationItem[];
        certificates: CertificateItem[];
      }>('/api/student/dashboard');
      setRegistrations(res.registrations || []);
      setWaitingList(res.waitingList || []);
      setNotifications(res.notifications || []);
      setCertificates(res.certificates || []);
    } catch {
      // Ignore when not logged in as student
    }
  }, []);

  useEffect(() => {
    Promise.all([
      loadPublicData({ allowRestore: true }),
      apiFetch<{ user: UserSession | null }>('/api/auth/me')
        .then(async (res) => {
          setUser(res.user);
          if (res.user?.role === 'student') {
            await loadStudentDashboard();
          } else if (res.user?.role === 'admin') {
            const restored = await syncOrRestoreAdminBackup(true);
            if (restored) {
              await loadPublicData({ allowRestore: false });
            }
          }
        })
        .catch(() => {}),
    ]).finally(() => setLoading(false));
  }, [loadPublicData, loadStudentDashboard, syncOrRestoreAdminBackup]);

  const handleLanguageChange = (newLang: LanguageCode) => {
    setLang(newLang);
    if (user?.role === 'student') {
      apiFetch('/api/auth/language', {
        method: 'PATCH',
        body: JSON.stringify({ preferred_lang: newLang }),
      }).catch(() => {});
    }
  };

  const handleNavigate = (nextView: AppView) => {
    // Protect authenticated student/admin views
    if (nextView === 'student-dashboard' && (!user || user.role !== 'student')) {
      setView('login');
      return;
    }
    if (nextView === 'admin-dashboard' && (!user || user.role !== 'admin')) {
      setView('admin-login');
      return;
    }
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAuthenticated = async (authedUser: UserSession) => {
    setUser(authedUser);
    if (authedUser.role === 'student') {
      await loadStudentDashboard();
      setView('student-dashboard');
    } else {
      const restored = await syncOrRestoreAdminBackup(true);
      if (restored) {
        await loadPublicData({ allowRestore: false });
      }
      setView('admin-dashboard');
    }
  };

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setMemoryAuthToken(null);
    setUser(null);
    setRegistrations([]);
    setWaitingList([]);
    setNotifications([]);
    setCertificates([]);
    setView('home');
  };

  const handleAccountErased = async () => {
    setMemoryAuthToken(null);
    setUser(null);
    setRegistrations([]);
    setWaitingList([]);
    setNotifications([]);
    setCertificates([]);
    await loadPublicData().catch(() => {});
    setView('home');
    showToast('success', 'Your account and stored login info have been erased.');
  };

  const handleSelectRegister = (ev: CampusEvent) => {
    if (!user) {
      showToast('error', 'Please log in with your student account to register.');
      setView('login');
      return;
    }
    if (user.role !== 'student') {
      showToast('error', 'Switch to a student account to register for events.');
      return;
    }
    setRegisteringEvent(ev);
  };

  const handleJoinWaitlist = async (ev: CampusEvent) => {
    if (!user || user.role !== 'student') {
      showToast('error', 'Please log in as a student to join the waiting list.');
      setView('login');
      return;
    }
    try {
      const res = await apiFetch<{ position: number }>(`/api/student/events/${ev.id}/waitlist`, {
        method: 'POST',
      });
      showToast('success', `Added to waiting list at position #${res.position}.`);
      await Promise.all([loadPublicData(), loadStudentDashboard()]);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not join waiting list.');
    }
  };

  const handleCancelRegistration = async (reg: StudentRegistration) => {
    try {
      await apiFetch(`/api/student/registrations/${reg.id}`, { method: 'DELETE' });
      showToast('success', 'Registration cancelled and seat released.');
      await Promise.all([loadPublicData(), loadStudentDashboard()]);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Could not cancel registration.');
      throw err;
    }
  };

  const registeredEventIds = useMemo(
    () => new Set(registrations.filter((r) => r.status === 'confirmed').map((r) => r.event_id)),
    [registrations]
  );

  const waitlistedEventIds = useMemo(
    () => new Set(waitingList.map((w) => w.event_id)),
    [waitingList]
  );

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => n.is_read === 0 && n.student_id !== null).length,
    [notifications]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FB] text-[#0B1D3A]">
      <Navbar
        currentView={view}
        onNavigate={handleNavigate}
        lang={lang}
        onChangeLang={handleLanguageChange}
        user={user}
        unreadNotifications={unreadNotifications}
        logoUrl={settings.college_logo_data_url}
        onLogout={handleLogout}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-lg shadow-lg border text-xs font-semibold bg-white border-slate-200 text-[#0B1D3A]">
          <span className={toast.type === 'error' ? 'text-red-700' : 'text-emerald-700'}>{toast.text}</span>
        </div>
      )}

      <main className="flex-1">
        {loading ? (
          <div className="max-w-[1280px] mx-auto px-6 py-20 text-center text-sm text-slate-500">
            Loading AMC Campus Hub...
          </div>
        ) : (
          <>
            {view === 'home' && (
              <HomePage
                lang={lang}
                events={events}
                announcements={announcements}
                user={user}
                registeredEventIds={registeredEventIds}
                waitlistedEventIds={waitlistedEventIds}
                onNavigate={handleNavigate}
                onSelectRegister={handleSelectRegister}
                onJoinWaitlist={handleJoinWaitlist}
              />
            )}

            {view === 'explore' && (
              <ExplorerPage
                lang={lang}
                events={events}
                categories={categories}
                registeredEventIds={registeredEventIds}
                waitlistedEventIds={waitlistedEventIds}
                onSelectRegister={handleSelectRegister}
                onJoinWaitlist={handleJoinWaitlist}
                onOpenFeedback={
                  user?.role === 'student' ? (ev) => setFeedbackEvent(ev) : undefined
                }
              />
            )}

            {view === 'calendar' && (
              <CalendarPage lang={lang} events={events} onSelectRegister={handleSelectRegister} />
            )}

            {view === 'campus-map' && (
              <CampusMapPage
                lang={lang}
                venues={venues}
                events={events}
                user={user}
                myRegistrations={registrations}
                onNavigate={handleNavigate}
                onRefreshPublic={() => loadPublicData({ syncAdmin: user?.role === 'admin' })}
              />
            )}

            {view === 'about' && <AboutPage lang={lang} onNavigate={handleNavigate} />}

            {view === 'verify-certificate' && <VerifyCertificatePage lang={lang} />}

            {view === 'java-blueprint' && <JavaBlueprintPage />}

            {(view === 'login' || view === 'signup' || view === 'admin-login') && (
              <AuthPages
                mode={view}
                lang={lang}
                logoUrl={settings.college_logo_data_url}
                onChangeLang={handleLanguageChange}
                onNavigate={handleNavigate}
                onAuthenticated={handleAuthenticated}
              />
            )}

            {view === 'student-dashboard' && user?.role === 'student' && (
              <StudentDashboardPage
                lang={lang}
                onChangeLang={handleLanguageChange}
                student={user}
                events={events}
                registrations={registrations}
                waitingList={waitingList}
                notifications={notifications}
                certificates={certificates}
                logoUrl={settings.college_logo_data_url}
                onNavigate={handleNavigate}
                onOpenTicket={(reg) => setViewingTicket(reg)}
                onRefreshDashboard={async () => {
                  await Promise.all([loadPublicData(), loadStudentDashboard()]);
                }}
                onOpenFeedback={(ev) => setFeedbackEvent(ev)}
                onAccountErased={handleAccountErased}
              />
            )}

            {view === 'admin-dashboard' && user?.role === 'admin' && (
              <AdminDashboardPage
                lang={lang}
                events={events}
                categories={categories}
                venues={venues}
                settings={settings}
                onRefreshPublic={() => loadPublicData({ syncAdmin: true })}
                onAccountErased={handleAccountErased}
              />
            )}
          </>
        )}
      </main>

      <Footer lang={lang} onNavigate={handleNavigate} />

      {registeringEvent && user?.role === 'student' && (
        <RegistrationModal
          event={registeringEvent}
          student={user}
          lang={lang}
          onClose={() => setRegisteringEvent(null)}
          onSuccess={async () => {
            await Promise.all([loadPublicData(), loadStudentDashboard()]);
          }}
          onOpenTicket={(reg) => setViewingTicket(reg)}
          onGoHome={() => handleNavigate('home')}
          onCancelRegistration={handleCancelRegistration}
        />
      )}

      <QrTicketModal
        registration={viewingTicket}
        student={user}
        lang={lang}
        logoUrl={settings.college_logo_data_url}
        onClose={() => setViewingTicket(null)}
        onGoHome={() => handleNavigate('home')}
        onCancelRegistration={user?.role === 'student' ? handleCancelRegistration : undefined}
      />

      {feedbackEvent && (
        <FeedbackModal
          event={feedbackEvent}
          lang={lang}
          onClose={() => setFeedbackEvent(null)}
          onSubmitted={async () => {
            showToast('success', 'Thank you! Your event feedback has been recorded.');
            await loadStudentDashboard();
          }}
        />
      )}
    </div>
  );
}
