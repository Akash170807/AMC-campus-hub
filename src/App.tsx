import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { Footer } from './components/Footer.tsx';
import { FeedbackModal } from './components/FeedbackModal.tsx';
import { Navbar } from './components/Navbar.tsx';
import { QrTicketModal } from './components/QrTicketModal.tsx';
import { RegistrationModal } from './components/RegistrationModal.tsx';
import { type LanguageCode } from './i18n/index.ts';
import {
  cancelRegistration,
  ensureAdminSeedDefaults,
  fetchPublicCatalog,
  fetchStudentDashboard,
  getStudentSession,
  joinWaitingList,
  resolveAdminSession,
  subscribePublicCatalog,
  updateStudentLanguage,
} from './lib/campusFirestore.ts';
import { auth, formatReadableError } from './lib/firebase.ts';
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

function readInitialLang(): LanguageCode {
  try {
    const saved = localStorage.getItem('amc_lang');
    if (saved === 'en' || saved === 'kn' || saved === 'hi') return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'en';
}

export default function App() {
  const [lang, setLang] = useState<LanguageCode>(readInitialLang);
  const [view, setView] = useState<AppView>('home');
  const viewRef = useRef<AppView>('home');
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [user, setUser] = useState<UserSession | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [catalogReady, setCatalogReady] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Live Firestore public catalog state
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

  const loadPublicData = useCallback(async () => {
    try {
      const catalog = await fetchPublicCatalog();
      setSettings(catalog.settings);
      setCategories(catalog.categories);
      setVenues(catalog.venues);
      setAnnouncements(catalog.announcements);
      setEvents(catalog.events);
    } catch (err) {
      showToast('error', formatReadableError(err));
    }
  }, [showToast]);

  // Real-time Firestore catalog subscription (persists across all devices)
  useEffect(() => {
    const unsubscribe = subscribePublicCatalog(
      (catalog) => {
        setSettings(catalog.settings);
        setCategories(catalog.categories);
        setVenues(catalog.venues);
        setAnnouncements(catalog.announcements);
        setEvents(catalog.events);
        setCatalogReady(true);
      },
      (err) => {
        console.error('Public catalog subscription error:', err);
        setCatalogReady(true);
      }
    );
    return () => unsubscribe();
  }, []);

  // Firebase Authentication session listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUser(null);
        setRegistrations([]);
        setWaitingList([]);
        setNotifications([]);
        setCertificates([]);
        setAuthReady(true);
        return;
      }

      try {
        if (viewRef.current === 'admin-login' || viewRef.current === 'admin-dashboard') {
          const adminSession = await resolveAdminSession(fbUser);
          if (adminSession) {
            await ensureAdminSeedDefaults();
            setUser(adminSession);
            setAuthReady(true);
            return;
          }
        }

        const studentSession = await getStudentSession(fbUser);
        if (studentSession) {
          setUser(studentSession);
          if (studentSession.preferred_lang) {
            setLang(studentSession.preferred_lang);
          }
          setAuthReady(true);
          return;
        }

        const adminFallback = await resolveAdminSession(fbUser);
        if (adminFallback) {
          await ensureAdminSeedDefaults();
          setUser(adminFallback);
          setAuthReady(true);
          return;
        }

        // Signed in with Google but hasn't finished 1-time student academic setup yet
        setUser(null);
      } catch (err) {
        console.error('Auth resolution error:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsubscribe();
  }, []);

  const loadStudentDashboard = useCallback(async () => {
    if (!user || user.role !== 'student') return;
    try {
      const res = await fetchStudentDashboard(user.uid, events);
      setRegistrations(res.registrations);
      setWaitingList(res.waitingList);
      setNotifications(res.notifications);
      setCertificates(res.certificates);
    } catch (err) {
      showToast('error', formatReadableError(err));
    }
  }, [user, events, showToast]);

  useEffect(() => {
    if (authReady && user?.role === 'student') {
      void loadStudentDashboard();
    }
  }, [authReady, user, loadStudentDashboard]);

  const handleLanguageChange = (newLang: LanguageCode) => {
    setLang(newLang);
    try {
      localStorage.setItem('amc_lang', newLang);
    } catch {
      // Ignore storage access errors
    }
    if (user?.role === 'student') {
      void updateStudentLanguage(user.uid, newLang).catch(() => {});
    }
  };

  const handleNavigate = (nextView: AppView) => {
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
      if (authedUser.preferred_lang) {
        setLang(authedUser.preferred_lang);
      }
      try {
        const res = await fetchStudentDashboard(authedUser.uid, events);
        setRegistrations(res.registrations);
        setWaitingList(res.waitingList);
        setNotifications(res.notifications);
        setCertificates(res.certificates);
      } catch {
        // Handled by effect on user state change
      }
      setView('student-dashboard');
    } else {
      await loadPublicData();
      setView('admin-dashboard');
    }
  };

  const handleLogout = async () => {
    await signOut(auth).catch(() => {});
    setUser(null);
    setRegistrations([]);
    setWaitingList([]);
    setNotifications([]);
    setCertificates([]);
    setView('home');
  };

  const handleAccountErased = async () => {
    await signOut(auth).catch(() => {});
    setUser(null);
    setRegistrations([]);
    setWaitingList([]);
    setNotifications([]);
    setCertificates([]);
    await loadPublicData().catch(() => {});
    setView('home');
    showToast('success', 'Your profile and stored login information have been erased.');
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
      const res = await joinWaitingList(ev, user);
      showToast('success', `Added to waiting list at position #${res.position}.`);
      await loadStudentDashboard();
    } catch (err) {
      showToast('error', formatReadableError(err));
    }
  };

  const handleCancelRegistration = async (reg: StudentRegistration) => {
    try {
      await cancelRegistration(reg);
      showToast('success', 'Registration cancelled and seat released.');
      await loadStudentDashboard();
    } catch (err) {
      showToast('error', formatReadableError(err));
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
    () => notifications.filter((n) => !n.is_read && n.student_uid !== null).length,
    [notifications]
  );

  const loading = !authReady || !catalogReady;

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
          <span className={toast.type === 'error' ? 'text-red-700' : 'text-emerald-700'}>
            {toast.text}
          </span>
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
                onRefreshPublic={loadPublicData}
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
                firebaseUser={firebaseUser}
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
                onRefreshDashboard={loadStudentDashboard}
                onProfileUpdated={(updated) => setUser(updated)}
                onOpenFeedback={(ev) => setFeedbackEvent(ev)}
                onAccountErased={handleAccountErased}
              />
            )}

            {view === 'admin-dashboard' && user?.role === 'admin' && (
              <AdminDashboardPage
                lang={lang}
                adminUser={user}
                events={events}
                categories={categories}
                venues={venues}
                announcements={announcements}
                settings={settings}
                onRefreshPublic={loadPublicData}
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
          onSuccess={loadStudentDashboard}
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
          student={user}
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
