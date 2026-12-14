import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Award,
  BarChart3,
  Bell,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardList,
  Edit3,
  LayoutDashboard,
  MapPin,
  MessageSquare,
  Plus,
  QrCode,
  Settings,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { AdminAnalyticsCharts } from '../components/AdminAnalyticsCharts.tsx';
import { BrandMark } from '../components/BrandMark.tsx';
import {
  broadcastNotification,
  compressImageFile,
  createAnnouncement,
  createCategory,
  createEvent,
  createVenue,
  deleteAnnouncement,
  deleteEvent,
  deleteVenue,
  eraseOwnAccount,
  fetchAdminOverviewData,
  formatReadableError,
  generateMissingCertificates,
  offerWaitlistSeat,
  saveSiteSettings,
  scanQrAndMarkAttendance,
  updateEvent,
  updateStudentAccount,
  updateVenue,
  type AdminOverviewData,
} from '../lib/api.ts';
import { downloadCertificatePdf } from '../lib/pdfCertificate.ts';
import { getDict, type LanguageCode } from '../i18n/index.ts';
import type {
  Announcement,
  CampusEvent,
  EventCategory,
  UserSession,
  Venue,
} from '../types.ts';

interface AdminDashboardPageProps {
  lang: LanguageCode;
  adminUser: UserSession;
  events: CampusEvent[];
  categories: EventCategory[];
  venues: Venue[];
  announcements: Announcement[];
  settings: Record<string, string>;
  onRefreshPublic: () => Promise<void>;
  onAccountErased: () => Promise<void>;
}

type AdminTab =
  | 'dashboard'
  | 'events'
  | 'students'
  | 'registrations'
  | 'waitingLists'
  | 'scanner'
  | 'attendance'
  | 'certificates'
  | 'notifications'
  | 'feedback'
  | 'venues'
  | 'analytics'
  | 'settings';

function readLocalQrFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read QR image file.'));
    reader.readAsDataURL(file);
  });
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  lang,
  adminUser,
  events,
  categories,
  venues,
  announcements,
  settings,
  onRefreshPublic,
  onAccountErased,
}) => {
  const t = getDict(lang);
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [statusBanner, setStatusBanner] = useState('');
  const [errorBanner, setErrorBanner] = useState('');

  // Event Form state
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [showEventForm, setShowEventForm] = useState(false);
  const [evForm, setEvForm] = useState({
    category_id: categories[0]?.id || 0,
    venue_id: venues[0]?.id || 0,
    title_en: '',
    title_kn: '',
    title_hi: '',
    description_en: '',
    description_kn: '',
    description_hi: '',
    event_date: '2026-12-30',
    start_time: '10:00',
    end_time: '13:00',
    registration_deadline: '2026-12-28',
    department: 'All Departments',
    max_seats: 100,
    is_team_event: false,
    min_team_size: 2,
    max_team_size: 4,
    is_featured: false,
    status: 'upcoming' as 'upcoming' | 'completed' | 'cancelled',
    image_url: '',
  });

  // New Category form
  const [newCatEn, setNewCatEn] = useState('');
  const [newCatKn, setNewCatKn] = useState('');
  const [newCatHi, setNewCatHi] = useState('');

  // QR Scanner state
  const [scanInput, setScanInput] = useState('');
  const [scanEventId, setScanEventId] = useState<string>('');
  const [scanResult, setScanResult] = useState<{
    student_name: string;
    usn: string;
    title_en: string;
    registration_code: string;
    certificate_code: string;
  } | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Notification Broadcast & Announcements state
  const [notifForm, setNotifForm] = useState({
    event_id: '',
    title_en: '',
    title_kn: '',
    title_hi: '',
    message_en: '',
    message_kn: '',
    message_hi: '',
  });

  const [annForm, setAnnForm] = useState({
    title_en: '',
    title_kn: '',
    title_hi: '',
    body_en: '',
    is_pinned: true,
  });

  // Venue Form state
  const [venueForm, setVenueForm] = useState({
    id: null as number | null,
    name_en: '',
    name_kn: '',
    name_hi: '',
    building_name: '',
    floor_number: '',
    room_number: '',
    venue_type: 'Seminar Hall',
    capacity: 120,
    map_x: 50,
    map_y: 50,
    lat: 12.82848,
    lng: 77.58892,
    notes: '',
  });

  // Settings state
  const [logoPreview, setLogoPreview] = useState(settings.college_logo_data_url || '');
  const [mapPreview, setMapPreview] = useState(settings.campus_map_image_data_url || '');
  const [waitlistHours, setWaitlistHours] = useState(Number(settings.waitlist_claim_hours || 12));
  const [savingLogo, setSavingLogo] = useState(false);

  // Student password reset state
  const [resettingStudentId, setResettingStudentId] = useState<number | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [savingStudentAction, setSavingStudentAction] = useState(false);

  // Erase admin account confirmation
  const [confirmEraseAccount, setConfirmEraseAccount] = useState(false);
  const [eraseAccountPassword, setEraseAccountPassword] = useState('');
  const [eraseAccountError, setEraseAccountError] = useState('');
  const [erasingAccount, setErasingAccount] = useState(false);

  useEffect(() => {
    setLogoPreview(settings.college_logo_data_url || '');
    setMapPreview(settings.campus_map_image_data_url || '');
    setWaitlistHours(Number(settings.waitlist_claim_hours || 12));
  }, [settings]);

  const loadAdminOverview = useCallback(async () => {
    try {
      const res = await fetchAdminOverviewData();
      setData(res);
    } catch (err) {
      setErrorBanner(formatReadableError(err));
    }
  }, []);

  useEffect(() => {
    void loadAdminOverview();
  }, [loadAdminOverview]);

  useEffect(() => {
    setEvForm((prev) => ({
      ...prev,
      category_id: categories.some((c) => c.id === prev.category_id)
        ? prev.category_id
        : categories[0]?.id || 0,
      venue_id: venues.some((v) => v.id === prev.venue_id)
        ? prev.venue_id
        : venues[0]?.id || 0,
    }));
  }, [categories, venues]);

  const handleInstantLogoChange = async (file: File) => {
    setErrorBanner('');
    setStatusBanner('');
    setSavingLogo(true);
    try {
      const dataUrl = await compressImageFile(file);
      await saveSiteSettings({ college_logo_data_url: dataUrl });
      setLogoPreview(dataUrl);
      setStatusBanner(t.admin.logoUpdated);
      await onRefreshPublic();
    } catch (err) {
      setErrorBanner(formatReadableError(err));
    } finally {
      setSavingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    setErrorBanner('');
    setStatusBanner('');
    setSavingLogo(true);
    try {
      await saveSiteSettings({ college_logo_data_url: '' });
      setLogoPreview('');
      setStatusBanner('AMC College logo reset to default emblem.');
      await onRefreshPublic();
    } catch (err) {
      setErrorBanner(formatReadableError(err));
    } finally {
      setSavingLogo(false);
    }
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const verifyQrCode = useCallback(
    async (rawQr: string) => {
      setErrorBanner('');
      setStatusBanner('');
      setScanResult(null);
      try {
        const res = await scanQrAndMarkAttendance(rawQr, scanEventId ? Number(scanEventId) : null);
        setScanResult({
          ...res.registration,
          certificate_code: res.certificate_code,
        });
        setStatusBanner(
          `Attendance verified for ${res.registration.student_name} (${res.registration.usn}).`
        );
        await loadAdminOverview();
      } catch (err) {
        setErrorBanner(formatReadableError(err));
      }
    },
    [scanEventId, loadAdminOverview]
  );

  const startCamera = async () => {
    setErrorBanner('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      setErrorBanner(
        'Camera access unavailable. Use QR Image upload or Registration ID verification.'
      );
    }
  };

  useEffect(() => {
    if (!cameraActive) return;
    let rafId = 0;
    const tick = () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imgData.data, imgData.width, imgData.height);
          if (code?.data) {
            stopCamera();
            setScanInput(code.data);
            void verifyQrCode(code.data);
            return;
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [cameraActive, stopCamera, verifyQrCode]);

  const handleQrImageUpload = async (file: File) => {
    setErrorBanner('');
    try {
      const dataUrl = await readLocalQrFileAsDataUrl(file);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code?.data) {
          setScanInput(code.data);
          void verifyQrCode(code.data);
        } else {
          setErrorBanner('No QR code detected in the uploaded image.');
        }
      };
      img.src = dataUrl;
    } catch (err) {
      setErrorBanner(formatReadableError(err));
    }
  };

  const resetEventForm = () => {
    setEditingEventId(null);
    setEvForm({
      category_id: categories[0]?.id || 0,
      venue_id: venues[0]?.id || 0,
      title_en: '',
      title_kn: '',
      title_hi: '',
      description_en: '',
      description_kn: '',
      description_hi: '',
      event_date: '2026-12-30',
      start_time: '10:00',
      end_time: '13:00',
      registration_deadline: '2026-12-28',
      department: 'All Departments',
      max_seats: 100,
      is_team_event: false,
      min_team_size: 2,
      max_team_size: 4,
      is_featured: false,
      status: 'upcoming',
      image_url: '',
    });
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    setStatusBanner('');
    try {
      if (editingEventId) {
        await updateEvent(editingEventId, evForm);
        setStatusBanner('Event updated and saved to database.');
      } else {
        await createEvent(evForm);
        setStatusBanner('New event created and saved to database.');
      }
      setShowEventForm(false);
      resetEventForm();
      await Promise.all([onRefreshPublic(), loadAdminOverview()]);
    } catch (err) {
      setErrorBanner(formatReadableError(err));
    }
  };

  const handleDeleteEvent = async (id: number) => {
    setErrorBanner('');
    setStatusBanner('');
    try {
      await deleteEvent(id);
      setStatusBanner('Event deleted.');
      await Promise.all([onRefreshPublic(), loadAdminOverview()]);
    } catch (err) {
      setErrorBanner(formatReadableError(err));
    }
  };

  const openEditEvent = (ev: CampusEvent) => {
    setEditingEventId(ev.id);
    setEvForm({
      category_id: ev.category_id,
      venue_id: ev.venue_id,
      title_en: ev.title_en,
      title_kn: ev.title_kn,
      title_hi: ev.title_hi,
      description_en: ev.description_en,
      description_kn: ev.description_kn,
      description_hi: ev.description_hi,
      event_date: ev.event_date,
      start_time: ev.start_time,
      end_time: ev.end_time,
      registration_deadline: ev.registration_deadline,
      department: ev.department,
      max_seats: ev.max_seats,
      is_team_event: Boolean(ev.is_team_event),
      min_team_size: ev.min_team_size,
      max_team_size: ev.max_team_size,
      is_featured: Boolean(ev.is_featured),
      status: ev.status,
      image_url: ev.image_url || '',
    });
    setShowEventForm(true);
  };

  const sidebarItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: t.admin.tabs.dashboard, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'events', label: t.admin.tabs.events, icon: <Calendar className="w-4 h-4" /> },
    { id: 'students', label: t.admin.tabs.students, icon: <Users className="w-4 h-4" /> },
    { id: 'registrations', label: t.admin.tabs.registrations, icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'waitingLists', label: t.admin.tabs.waitingLists, icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'scanner', label: t.admin.tabs.scanner, icon: <QrCode className="w-4 h-4" /> },
    { id: 'attendance', label: t.admin.tabs.attendance, icon: <CheckCircle2 className="w-4 h-4" /> },
    { id: 'certificates', label: t.admin.tabs.certificates, icon: <Award className="w-4 h-4" /> },
    { id: 'notifications', label: t.admin.tabs.notifications, icon: <Bell className="w-4 h-4" /> },
    { id: 'feedback', label: t.admin.tabs.feedback, icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'venues', label: t.admin.tabs.venues, icon: <MapPin className="w-4 h-4" /> },
    { id: 'analytics', label: t.admin.tabs.analytics, icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'settings', label: t.admin.tabs.settings, icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 flex flex-col lg:flex-row gap-6">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 bg-white border border-slate-200 rounded-xl p-3 h-fit space-y-2">
        <div className="px-3 py-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <BrandMark logoUrl={logoPreview || settings.college_logo_data_url} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#B4690E] truncate">{t.brandName}</p>
              <h1 className="font-display text-base font-bold text-[#0B1D3A] truncate">{t.admin.title}</h1>
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            <label className="flex-1 px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-[#0B1D3A] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5 text-[#D98A16]" />
              <span>{savingLogo ? t.common.loading : t.admin.changeLogo}</span>
              <input
                type="file"
                accept="image/*"
                disabled={savingLogo}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handleInstantLogoChange(f);
                }}
              />
            </label>
            {logoPreview && (
              <button
                type="button"
                disabled={savingLogo}
                onClick={handleRemoveLogo}
                title={t.admin.removeLogo}
                className="px-2 py-1.5 rounded-md border border-slate-200 text-slate-500 hover:text-red-600 hover:border-red-200 text-[11px]"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
        <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
          {sidebarItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-[#0B1D3A] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B1D3A]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 space-y-6">
        {statusBanner && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
            {statusBanner}
          </div>
        )}
        {errorBanner && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {errorBanner}
          </div>
        )}

        {/* DASHBOARD OVERVIEW */}
        {tab === 'dashboard' && data && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">{t.admin.kpis.totalStudents}</p>
                <p className="font-display text-3xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
                  {data.kpis.totalStudents}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">{t.admin.kpis.totalEvents}</p>
                <p className="font-display text-3xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
                  {data.kpis.totalEvents}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">{t.admin.kpis.totalRegistrations}</p>
                <p className="font-display text-3xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
                  {data.kpis.totalRegistrations}
                </p>
                <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
                  Total seats filled: {data.kpis.totalSeatOccupancy}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">{t.admin.kpis.totalAttendance}</p>
                <p className="font-display text-3xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
                  {data.kpis.totalAttendance}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">{t.admin.kpis.upcomingEvents}</p>
                <p className="font-display text-2xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
                  {data.kpis.upcomingEvents}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">{t.admin.kpis.fullyBooked}</p>
                <p className="font-display text-2xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
                  {data.kpis.fullyBookedEvents}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs text-slate-500">{t.admin.kpis.certificatesIssued}</p>
                <p className="font-display text-2xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
                  {data.kpis.totalCertificates}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('scanner')}
                className="bg-[#0B1D3A] text-white rounded-xl p-5 text-left hover:bg-[#162E54] transition-colors flex flex-col justify-between"
              >
                <QrCode className="w-6 h-6 text-[#F5C469]" />
                <span className="font-display text-sm font-bold">{t.admin.tabs.scanner}</span>
              </button>
            </div>

            {/* AMC College Branding & Logo Quick Control */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <BrandMark logoUrl={logoPreview || settings.college_logo_data_url} size="md" />
                <div>
                  <h2 className="font-display text-base font-bold text-[#0B1D3A]">{t.admin.uploadLogo}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Displayed in the header, QR entry passes, login screens, and participation certificates across all devices.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] hover:bg-[#162E54] text-white inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{savingLogo ? t.common.loading : t.admin.changeLogo}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={savingLogo}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleInstantLogoChange(f);
                    }}
                  />
                </label>
                {logoPreview && (
                  <button
                    type="button"
                    disabled={savingLogo}
                    onClick={handleRemoveLogo}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t.admin.removeLogo}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* MANAGE EVENTS & CATEGORIES */}
        {tab === 'events' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-[#0B1D3A]">{t.admin.tabs.events}</h2>
              <button
                type="button"
                onClick={() => {
                  resetEventForm();
                  setShowEventForm((p) => !p);
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {t.admin.addEvent}
              </button>
            </div>

            {showEventForm && (
              <form onSubmit={handleSaveEvent} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h3 className="font-display text-base font-bold text-[#0B1D3A]">
                  {editingEventId ? t.admin.editEvent : t.admin.addEvent}
                </h3>
                {venues.length === 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <span>Add at least one campus venue before creating an event.</span>
                    <button
                      type="button"
                      onClick={() => setTab('venues')}
                      className="px-3 py-1.5 rounded-md bg-[#0B1D3A] text-white font-semibold"
                    >
                      Go to Venues
                    </button>
                  </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <input
                    required
                    placeholder="Title (English)"
                    value={evForm.title_en}
                    onChange={(e) => setEvForm({ ...evForm, title_en: e.target.value })}
                    className="h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="ಶೀರ್ಷಿಕೆ (Kannada)"
                    value={evForm.title_kn}
                    onChange={(e) => setEvForm({ ...evForm, title_kn: e.target.value })}
                    className="h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="शीर्षक (Hindi)"
                    value={evForm.title_hi}
                    onChange={(e) => setEvForm({ ...evForm, title_hi: e.target.value })}
                    className="h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <textarea
                    required
                    rows={2}
                    placeholder="Description (English)"
                    value={evForm.description_en}
                    onChange={(e) => setEvForm({ ...evForm, description_en: e.target.value })}
                    className="p-2.5 text-sm border border-slate-300 rounded-lg"
                  />
                  <textarea
                    rows={2}
                    placeholder="ವಿವರಣೆ (Kannada)"
                    value={evForm.description_kn}
                    onChange={(e) => setEvForm({ ...evForm, description_kn: e.target.value })}
                    className="p-2.5 text-sm border border-slate-300 rounded-lg"
                  />
                  <textarea
                    rows={2}
                    placeholder="विवरण (Hindi)"
                    value={evForm.description_hi}
                    onChange={(e) => setEvForm({ ...evForm, description_hi: e.target.value })}
                    className="p-2.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <select
                    value={evForm.category_id}
                    onChange={(e) => setEvForm({ ...evForm, category_id: Number(e.target.value) })}
                    className="h-10 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name_en}
                      </option>
                    ))}
                  </select>
                  <select
                    value={evForm.venue_id}
                    onChange={(e) => setEvForm({ ...evForm, venue_id: Number(e.target.value) })}
                    className="h-10 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {venues.length === 0 ? (
                      <option value={0}>No Venues Yet</option>
                    ) : (
                      venues.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name_en}
                        </option>
                      ))
                    )}
                  </select>
                  <input
                    type="text"
                    placeholder="Department"
                    value={evForm.department}
                    onChange={(e) => setEvForm({ ...evForm, department: e.target.value })}
                    className="h-10 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <select
                    value={evForm.status}
                    onChange={(e) =>
                      setEvForm({
                        ...evForm,
                        status: e.target.value as 'upcoming' | 'completed' | 'cancelled',
                      })
                    }
                    className="h-10 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="upcoming">Upcoming</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Event Date</label>
                    <input
                      type="date"
                      required
                      value={evForm.event_date}
                      onChange={(e) => setEvForm({ ...evForm, event_date: e.target.value })}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Start Time</label>
                    <input
                      type="time"
                      value={evForm.start_time}
                      onChange={(e) => setEvForm({ ...evForm, start_time: e.target.value })}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">End Time</label>
                    <input
                      type="time"
                      value={evForm.end_time}
                      onChange={(e) => setEvForm({ ...evForm, end_time: e.target.value })}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Reg. Deadline</label>
                    <input
                      type="date"
                      required
                      value={evForm.registration_deadline}
                      onChange={(e) => setEvForm({ ...evForm, registration_deadline: e.target.value })}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Max Seats</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={evForm.max_seats}
                      onChange={(e) => setEvForm({ ...evForm, max_seats: Number(e.target.value) })}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={evForm.is_team_event}
                      onChange={(e) => setEvForm({ ...evForm, is_team_event: e.target.checked })}
                    />
                    <span>Team Event</span>
                  </label>
                  {evForm.is_team_event && (
                    <div className="inline-flex items-center gap-2">
                      <span className="text-slate-600">Team Size:</span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={evForm.min_team_size}
                        onChange={(e) => setEvForm({ ...evForm, min_team_size: Number(e.target.value) })}
                        className="w-14 h-8 px-2 border border-slate-300 rounded"
                      />
                      <span>to</span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={evForm.max_team_size}
                        onChange={(e) => setEvForm({ ...evForm, max_team_size: Number(e.target.value) })}
                        className="w-14 h-8 px-2 border border-slate-300 rounded"
                      />
                    </div>
                  )}
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={evForm.is_featured}
                      onChange={(e) => setEvForm({ ...evForm, is_featured: e.target.checked })}
                    />
                    <span>Featured Event</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-[#0B1D3A] font-semibold">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{evForm.image_url ? 'Change Event Image' : 'Upload Event Image'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) {
                          const url = await compressImageFile(file);
                          setEvForm((prev) => ({ ...prev, image_url: url }));
                        }
                      }}
                    />
                  </label>
                  {evForm.image_url && (
                    <button
                      type="button"
                      onClick={() => setEvForm({ ...evForm, image_url: '' })}
                      className="text-red-600 hover:underline font-semibold"
                    >
                      Remove Image
                    </button>
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEventForm(false)}
                    className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300"
                  >
                    {t.common.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={!evForm.venue_id || !evForm.category_id}
                    className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white disabled:opacity-50"
                  >
                    {t.common.save}
                  </button>
                </div>
              </form>
            )}

            {/* Events Table */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Event</th>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Seats</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">{t.common.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {events.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-4 text-center text-sm text-slate-500">
                          No events added yet. Click &ldquo;{t.admin.addEvent}&rdquo; above to create one.
                        </td>
                      </tr>
                    ) : (
                      events.map((ev) => (
                        <tr key={ev.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-medium text-[#0B1D3A]">{ev.title_en}</td>
                          <td className="py-3 px-4 tabular-nums text-slate-600">{ev.event_date}</td>
                          <td className="py-3 px-4 font-mono tabular-nums">
                            {ev.registered_count}/{ev.max_seats}
                          </td>
                          <td className="py-3 px-4 capitalize text-slate-600">{ev.status}</td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditEvent(ev)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1D3A] hover:underline"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              {t.admin.editEvent}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEvent(ev.id)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {t.admin.deleteEvent}
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Add Category */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#0B1D3A]">Add Event Category</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <input
                  placeholder="Category (English)"
                  value={newCatEn}
                  onChange={(e) => setNewCatEn(e.target.value)}
                  className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  placeholder="ವರ್ಗ (Kannada)"
                  value={newCatKn}
                  onChange={(e) => setNewCatKn(e.target.value)}
                  className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
                <input
                  placeholder="श्रेणी (Hindi)"
                  value={newCatHi}
                  onChange={(e) => setNewCatHi(e.target.value)}
                  className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newCatEn.trim()) return;
                    setErrorBanner('');
                    setStatusBanner('');
                    try {
                      await createCategory({
                        name_en: newCatEn,
                        name_kn: newCatKn,
                        name_hi: newCatHi,
                      });
                      setNewCatEn('');
                      setNewCatKn('');
                      setNewCatHi('');
                      setStatusBanner('Category added and saved to cloud database.');
                      await onRefreshPublic();
                    } catch (err) {
                      setErrorBanner(formatReadableError(err));
                    }
                  }}
                  className="h-9 px-4 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white"
                >
                  Add Category
                </button>
              </div>
            </div>
          </div>
        )}

        {/* QR SCANNER */}
        {tab === 'scanner' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-2xl">
            <h2 className="font-display text-xl font-bold text-[#0B1D3A]">{t.admin.scanTitle}</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={scanEventId}
                onChange={(e) => setScanEventId(e.target.value)}
                className="h-10 px-3 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Any Event (Verify Automatically)</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    Lock to: {ev.title_en}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2">
                {!cameraActive ? (
                  <button
                    type="button"
                    onClick={startCamera}
                    className="flex-1 h-10 px-3 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white inline-flex items-center justify-center gap-1.5"
                  >
                    <Camera className="w-4 h-4" />
                    {t.admin.startCamera}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="flex-1 h-10 px-3 text-xs font-semibold rounded-lg bg-red-600 text-white"
                  >
                    {t.admin.stopCamera}
                  </button>
                )}

                <label className="h-10 px-3 text-xs font-semibold rounded-lg border border-slate-300 text-[#0B1D3A] inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-slate-50">
                  <Upload className="w-3.5 h-3.5" />
                  <span>QR Image</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleQrImageUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>

            {cameraActive && (
              <div className="rounded-lg overflow-hidden border border-slate-200 bg-black">
                <video ref={videoRef} className="w-full max-h-64 object-cover" muted playsInline />
                <canvas ref={canvasRef} className="hidden" />
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void verifyQrCode(scanInput);
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder={t.admin.scanPlaceholder}
                className="flex-1 h-10 px-3 text-xs font-mono border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="h-10 px-4 text-xs font-semibold rounded-lg bg-[#D98A16] text-white hover:bg-[#C2780E] whitespace-nowrap"
              >
                {t.admin.verifyMarkBtn}
              </button>
            </form>

            {scanResult && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2 text-sm">
                <p className="font-bold text-emerald-900">Verified Entry &amp; Attendance Marked</p>
                <p>
                  <strong>Student:</strong> {scanResult.student_name} ({scanResult.usn})
                </p>
                <p>
                  <strong>Event:</strong> {scanResult.title_en}
                </p>
                <p className="font-mono text-xs text-emerald-800">
                  Registration: {scanResult.registration_code} · Certificate Issued: {scanResult.certificate_code}
                </p>
              </div>
            )}
          </div>
        )}

        {/* STUDENTS */}
        {tab === 'students' && data && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-lg font-bold text-[#0B1D3A]">{t.admin.tabs.students}</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-3 px-4">USN</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Dept / Yr</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.students.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-sm text-slate-500">
                        No registered student profiles yet.
                      </td>
                    </tr>
                  ) : (
                    data.students.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 px-4 font-mono font-semibold text-[#0B1D3A]">{s.usn}</td>
                        <td className="py-3 px-4 font-medium">{s.full_name}</td>
                        <td className="py-3 px-4 text-slate-600">
                          {s.department} · Yr {s.year} ({s.section})
                        </td>
                        <td className="py-3 px-4 text-slate-600">{s.email}</td>
                        <td className="py-3 px-4 space-y-1">
                          <span
                            className={`text-xs font-semibold block ${
                              s.is_active ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {s.is_active ? 'Active' : 'Inactive'}
                          </span>
                          {s.password_reset_requested && (
                            <span className="inline-block text-[11px] font-semibold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                              Reset Requested
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-y-2">
                          {resettingStudentId === s.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="password"
                                minLength={8}
                                value={resetNewPassword}
                                onChange={(e) => setResetNewPassword(e.target.value)}
                                placeholder="Strong password (8+ chars, Aa1)"
                                className="h-8 w-44 px-2 text-xs border border-slate-300 rounded"
                              />
                              <button
                                type="button"
                                disabled={savingStudentAction || resetNewPassword.length < 8}
                                onClick={async () => {
                                  setErrorBanner('');
                                  setSavingStudentAction(true);
                                  try {
                                    await updateStudentAccount(s.id, { new_password: resetNewPassword });
                                    setStatusBanner(`Password updated for ${s.full_name} (${s.usn}).`);
                                    setResettingStudentId(null);
                                    setResetNewPassword('');
                                    await loadAdminOverview();
                                  } catch (err) {
                                    setErrorBanner(formatReadableError(err));
                                  } finally {
                                    setSavingStudentAction(false);
                                  }
                                }}
                                className="h-8 px-2.5 text-xs font-semibold rounded bg-[#0B1D3A] text-white disabled:opacity-50"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResettingStudentId(null);
                                  setResetNewPassword('');
                                }}
                                className="h-8 px-2 text-xs font-semibold text-slate-600 hover:underline"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => {
                                  setResettingStudentId(s.id);
                                  setResetNewPassword('');
                                }}
                                className="text-xs font-semibold text-[#B4690E] hover:underline"
                              >
                                Reset Password
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  setErrorBanner('');
                                  try {
                                    await updateStudentAccount(s.id, { is_active: !s.is_active });
                                    setStatusBanner(
                                      `${s.full_name} marked ${!s.is_active ? 'active' : 'inactive'}.`
                                    );
                                    await loadAdminOverview();
                                  } catch (err) {
                                    setErrorBanner(formatReadableError(err));
                                  }
                                }}
                                className="text-xs font-semibold text-[#0B1D3A] hover:underline"
                              >
                                {s.is_active ? 'Deactivate' : 'Activate'}
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REGISTRATIONS */}
        {tab === 'registrations' && data && (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#0B1D3A]">
                    {t.admin.tabs.registrations}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    Live student records: {data.registrations.length} · Total seat occupancy across events:{' '}
                    {data.kpis.totalSeatOccupancy}
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Reg ID</th>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Event</th>
                      <th className="py-3 px-4">Team</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Attendance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.registrations.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 px-4 text-center text-sm text-slate-500">
                          No live student registrations yet. Once a student registers for an event, their
                          ticket record appears here.
                        </td>
                      </tr>
                    ) : (
                      data.registrations.map((r) => (
                        <tr key={r.id}>
                          <td className="py-3 px-4 font-mono text-xs">{r.registration_code}</td>
                          <td className="py-3 px-4">
                            {r.student_name}{' '}
                            <span className="font-mono text-xs text-slate-500">({r.usn})</span>
                          </td>
                          <td className="py-3 px-4">{r.event_title}</td>
                          <td className="py-3 px-4 text-slate-600">{r.team_name || '—'}</td>
                          <td className="py-3 px-4 capitalize">{r.status}</td>
                          <td className="py-3 px-4 text-xs">
                            {r.attendance_marked_at ? 'Verified' : 'Pending'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="font-display text-base font-bold text-[#0B1D3A]">
                  Event Seat Occupancy Breakdown
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Live registration counts synchronized across every campus event.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Event</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Live Registrations</th>
                      <th className="py-3 px-4">Total Occupied / Capacity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.analytics.eventStats.map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2.5 px-4 font-medium text-[#0B1D3A]">{ev.title_en}</td>
                        <td className="py-2.5 px-4 text-slate-600">{ev.category_name}</td>
                        <td className="py-2.5 px-4 tabular-nums font-semibold text-[#0B1D3A]">
                          {ev.live_registrations}
                        </td>
                        <td className="py-2.5 px-4 tabular-nums">
                          {ev.registered_count} / {ev.max_seats}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* WAITING LISTS */}
        {tab === 'waitingLists' && data && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-lg font-bold text-[#0B1D3A]">
                {t.admin.tabs.waitingLists}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Event</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">USN</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.waitingLists.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 px-4 text-center text-sm text-slate-500">
                        No students currently in waiting lists.
                      </td>
                    </tr>
                  ) : (
                    data.waitingLists.map((w) => (
                      <tr key={w.id}>
                        <td className="py-3 px-4 font-mono tabular-nums">{w.position}</td>
                        <td className="py-3 px-4">{w.event_title}</td>
                        <td className="py-3 px-4">{w.student_name}</td>
                        <td className="py-3 px-4 font-mono">{w.usn}</td>
                        <td className="py-3 px-4 capitalize">{w.status}</td>
                        <td className="py-3 px-4 text-right">
                          {w.status === 'waiting' && (
                            <button
                              type="button"
                              onClick={async () => {
                                setErrorBanner('');
                                try {
                                  await offerWaitlistSeat(
                                    w.id,
                                    Number(settings.waitlist_claim_hours || 12)
                                  );
                                  setStatusBanner(`Seat offered to ${w.student_name}.`);
                                  await loadAdminOverview();
                                } catch (err) {
                                  setErrorBanner(formatReadableError(err));
                                }
                              }}
                              className="text-xs font-semibold text-[#B4690E] hover:underline"
                            >
                              Offer Seat
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ATTENDANCE */}
        {tab === 'attendance' && data && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="font-display text-lg font-bold text-[#0B1D3A]">
                {t.admin.tabs.attendance}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Reg ID</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">USN</th>
                    <th className="py-3 px-4">Event</th>
                    <th className="py-3 px-4">Marked At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.attendanceList.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 px-4 text-center text-sm text-slate-500">
                        No attendance records verified yet.
                      </td>
                    </tr>
                  ) : (
                    data.attendanceList.map((a) => (
                      <tr key={a.id}>
                        <td className="py-3 px-4 font-mono">{a.registration_code}</td>
                        <td className="py-3 px-4">{a.student_name}</td>
                        <td className="py-3 px-4 font-mono">{a.usn}</td>
                        <td className="py-3 px-4">{a.event_title}</td>
                        <td className="py-3 px-4 tabular-nums text-slate-600">
                          {a.marked_at.slice(0, 16).replace('T', ' ')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CERTIFICATES */}
        {tab === 'certificates' && data && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#0B1D3A]">
                {t.admin.tabs.certificates}
              </h2>
              <button
                type="button"
                onClick={async () => {
                  setErrorBanner('');
                  setStatusBanner('');
                  try {
                    const issued = await generateMissingCertificates();
                    setStatusBanner(`Generated ${issued} new certificate(s) for verified attendees.`);
                    await loadAdminOverview();
                  } catch (err) {
                    setErrorBanner(formatReadableError(err));
                  }
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white"
              >
                Generate Missing Certificates
              </button>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-3 px-4">Certificate ID</th>
                      <th className="py-3 px-4">Student</th>
                      <th className="py-3 px-4">Event</th>
                      <th className="py-3 px-4">Issued</th>
                      <th className="py-3 px-4 text-right">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.certificates.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 px-4 text-center text-sm text-slate-500">
                          No certificates issued yet. Verify attendance at the QR scanner to issue certificates.
                        </td>
                      </tr>
                    ) : (
                      data.certificates.map((c) => (
                        <tr key={c.id}>
                          <td className="py-3 px-4 font-mono font-semibold text-[#B4690E]">
                            {c.certificate_code}
                          </td>
                          <td className="py-3 px-4">
                            {c.student_name} ({c.usn})
                          </td>
                          <td className="py-3 px-4">{c.title_en || '—'}</td>
                          <td className="py-3 px-4 tabular-nums">
                            {String(c.issued_at || '').slice(0, 10)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                try {
                                  downloadCertificatePdf(c, logoPreview);
                                } catch (err) {
                                  setErrorBanner(formatReadableError(err));
                                }
                              }}
                              className="text-xs font-semibold text-[#0B1D3A] hover:underline"
                            >
                              Download PDF
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* NOTIFICATIONS & ANNOUNCEMENTS */}
        {tab === 'notifications' && (
          <div className="space-y-6 max-w-3xl">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-[#0B1D3A]">Send Campus Notification</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErrorBanner('');
                  setStatusBanner('');
                  try {
                    const count = await broadcastNotification(notifForm);
                    setNotifForm({
                      event_id: '',
                      title_en: '',
                      title_kn: '',
                      title_hi: '',
                      message_en: '',
                      message_kn: '',
                      message_hi: '',
                    });
                    setStatusBanner(
                      count === 'all'
                        ? 'Notification broadcast to all students.'
                        : Number(count) > 0
                        ? `Notification dispatched (${count} recipient record${count === 1 ? '' : 's'}).`
                        : 'No confirmed registrants found for the selected event.'
                    );
                  } catch (err) {
                    setErrorBanner(formatReadableError(err));
                  }
                }}
                className="space-y-3"
              >
                <select
                  value={notifForm.event_id}
                  onChange={(e) => setNotifForm({ ...notifForm, event_id: e.target.value })}
                  className="w-full h-10 px-3 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">All Students (Campus-Wide)</option>
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      Registrants of: {ev.title_en}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    required
                    placeholder="Title (EN)"
                    value={notifForm.title_en}
                    onChange={(e) => setNotifForm({ ...notifForm, title_en: e.target.value })}
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="ಶೀರ್ಷಿಕೆ (KN)"
                    value={notifForm.title_kn}
                    onChange={(e) => setNotifForm({ ...notifForm, title_kn: e.target.value })}
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="शीर्षक (HI)"
                    value={notifForm.title_hi}
                    onChange={(e) => setNotifForm({ ...notifForm, title_hi: e.target.value })}
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <textarea
                  required
                  rows={3}
                  placeholder="Message (EN)"
                  value={notifForm.message_en}
                  onChange={(e) => setNotifForm({ ...notifForm, message_en: e.target.value })}
                  className="w-full p-3 text-xs border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white"
                >
                  Send Notification
                </button>
              </form>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0B1D3A]">
                Publish Campus Notice Board Announcement
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErrorBanner('');
                  setStatusBanner('');
                  try {
                    await createAnnouncement(annForm);
                    setAnnForm({ title_en: '', title_kn: '', title_hi: '', body_en: '', is_pinned: true });
                    setStatusBanner('Announcement published on Campus Notice Board.');
                    await onRefreshPublic();
                  } catch (err) {
                    setErrorBanner(formatReadableError(err));
                  }
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    required
                    placeholder="Notice Title (EN)"
                    value={annForm.title_en}
                    onChange={(e) => setAnnForm({ ...annForm, title_en: e.target.value })}
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="ಶೀರ್ಷಿಕೆ (KN)"
                    value={annForm.title_kn}
                    onChange={(e) => setAnnForm({ ...annForm, title_kn: e.target.value })}
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="शीर्षक (HI)"
                    value={annForm.title_hi}
                    onChange={(e) => setAnnForm({ ...annForm, title_hi: e.target.value })}
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <textarea
                  required
                  rows={2}
                  placeholder="Announcement message (EN)"
                  value={annForm.body_en}
                  onChange={(e) => setAnnForm({ ...annForm, body_en: e.target.value })}
                  className="w-full p-3 text-xs border border-slate-300 rounded-lg"
                />
                <div className="flex items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={annForm.is_pinned}
                      onChange={(e) => setAnnForm({ ...annForm, is_pinned: e.target.checked })}
                    />
                    <span>Pin to Home Notice Board</span>
                  </label>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#D98A16] text-white"
                  >
                    Publish Notice
                  </button>
                </div>
              </form>

              {announcements.length > 0 && (
                <div className="divide-y divide-slate-100 pt-2">
                  {announcements.map((a) => (
                    <div key={a.id} className="py-3 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-[#0B1D3A]">
                          {a.title_en} {a.is_pinned ? '· Pinned' : ''}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">{a.body_en}</p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          setErrorBanner('');
                          try {
                            await deleteAnnouncement(a.id);
                            setStatusBanner('Announcement deleted.');
                            await onRefreshPublic();
                          } catch (err) {
                            setErrorBanner(formatReadableError(err));
                          }
                        }}
                        className="text-xs font-semibold text-red-600 hover:underline shrink-0"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* FEEDBACK */}
        {tab === 'feedback' && data && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#0B1D3A]">{t.admin.tabs.feedback}</h2>
            {data.feedbacks.length === 0 ? (
              <p className="text-sm text-slate-500">No student feedback submitted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {data.feedbacks.map((f) => (
                  <div key={f.id} className="py-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-sm text-[#0B1D3A]">
                        {f.event_title} · {f.student_name} ({f.usn})
                      </p>
                      <span className="font-mono text-xs font-bold text-[#B4690E]">{f.rating}/5 ★</span>
                    </div>
                    <p className="text-xs text-slate-700">
                      <strong>{f.overall_experience}:</strong> {f.comments}
                    </p>
                    {f.suggestions && (
                      <p className="text-xs text-slate-500">Suggestions: {f.suggestions}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VENUES */}
        {tab === 'venues' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErrorBanner('');
                  setStatusBanner('');
                  try {
                    if (venueForm.id) {
                      await updateVenue(venueForm.id, venueForm);
                      setStatusBanner('Venue updated and saved permanently to cloud database.');
                    } else {
                      await createVenue(venueForm);
                      setStatusBanner('New venue added and saved permanently to cloud database.');
                    }
                    setVenueForm({
                      id: null,
                      name_en: '',
                      name_kn: '',
                      name_hi: '',
                      building_name: '',
                      floor_number: '',
                      room_number: '',
                      venue_type: 'Seminar Hall',
                      capacity: 120,
                      map_x: 50,
                      map_y: 50,
                      lat: 12.82848,
                      lng: 77.58892,
                      notes: '',
                    });
                    await onRefreshPublic();
                  } catch (err) {
                    setErrorBanner(formatReadableError(err));
                  }
                }}
                className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[#0B1D3A]">
                    {venueForm.id ? 'Edit Campus Venue' : 'Add Campus Venue'}
                  </h2>
                  {venueForm.id && (
                    <button
                      type="button"
                      onClick={() =>
                        setVenueForm({
                          id: null,
                          name_en: '',
                          name_kn: '',
                          name_hi: '',
                          building_name: '',
                          floor_number: '',
                          room_number: '',
                          venue_type: 'Seminar Hall',
                          capacity: 120,
                          map_x: 50,
                          map_y: 50,
                          lat: 12.82848,
                          lng: 77.58892,
                          notes: '',
                        })
                      }
                      className="text-xs font-semibold text-slate-500 hover:text-[#0B1D3A]"
                    >
                      Clear / New
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Venue Name (EN) *
                    </label>
                    <input
                      required
                      placeholder="e.g., Central Auditorium"
                      value={venueForm.name_en}
                      onChange={(e) => setVenueForm({ ...venueForm, name_en: e.target.value })}
                      className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Building Name *
                    </label>
                    <input
                      required
                      placeholder="e.g., Main Block"
                      value={venueForm.building_name}
                      onChange={(e) => setVenueForm({ ...venueForm, building_name: e.target.value })}
                      className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Room / Hall
                    </label>
                    <input
                      placeholder="Optional (e.g., Hall A-101)"
                      value={venueForm.room_number}
                      onChange={(e) => setVenueForm({ ...venueForm, room_number: e.target.value })}
                      className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input
                    placeholder="Venue Name (KN)"
                    value={venueForm.name_kn}
                    onChange={(e) => setVenueForm({ ...venueForm, name_kn: e.target.value })}
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    placeholder="Venue Name (HI)"
                    value={venueForm.name_hi}
                    onChange={(e) => setVenueForm({ ...venueForm, name_hi: e.target.value })}
                    className="h-9 px-3 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Floor</label>
                    <input
                      placeholder="e.g., Ground Floor"
                      value={venueForm.floor_number}
                      onChange={(e) => setVenueForm({ ...venueForm, floor_number: e.target.value })}
                      className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Venue Type
                    </label>
                    <select
                      value={venueForm.venue_type}
                      onChange={(e) => setVenueForm({ ...venueForm, venue_type: e.target.value })}
                      className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="Auditorium">Auditorium</option>
                      <option value="Seminar Hall">Seminar Hall</option>
                      <option value="Laboratory">Laboratory</option>
                      <option value="Classroom">Classroom</option>
                      <option value="Sports Ground">Sports Ground</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Capacity</label>
                    <input
                      type="number"
                      min={1}
                      placeholder="120"
                      value={venueForm.capacity}
                      onChange={(e) => setVenueForm({ ...venueForm, capacity: Number(e.target.value) })}
                      className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-9 px-4 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54]"
                  >
                    {venueForm.id ? 'Update Venue' : 'Add Venue'}
                  </button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Pin X (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min={2}
                      max={98}
                      value={venueForm.map_x}
                      onChange={(e) => {
                        const x = Number(e.target.value);
                        setVenueForm({
                          ...venueForm,
                          map_x: x,
                          lng: Number((77.58892 + (x - 50) * 0.000022).toFixed(6)),
                        });
                      }}
                      className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Pin Y (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min={2}
                      max={98}
                      value={venueForm.map_y}
                      onChange={(e) => {
                        const y = Number(e.target.value);
                        setVenueForm({
                          ...venueForm,
                          map_y: y,
                          lat: Number((12.82848 + (50 - y) * 0.000018).toFixed(6)),
                        });
                      }}
                      className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Latitude</label>
                    <input
                      type="number"
                      step="0.00001"
                      value={venueForm.lat}
                      onChange={(e) => setVenueForm({ ...venueForm, lat: Number(e.target.value) })}
                      className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Longitude</label>
                    <input
                      type="number"
                      step="0.00001"
                      value={venueForm.lng}
                      onChange={(e) => setVenueForm({ ...venueForm, lng: Number(e.target.value) })}
                      className="w-full h-8 px-2 text-xs border border-slate-300 rounded bg-white font-mono tabular-nums"
                    />
                  </div>
                </div>

                <input
                  placeholder="Navigation notes for students..."
                  value={venueForm.notes}
                  onChange={(e) => setVenueForm({ ...venueForm, notes: e.target.value })}
                  className="w-full h-9 px-3 text-xs border border-slate-300 rounded-lg"
                />
              </form>

              {/* Click-to-place Google Maps pin pad */}
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <p className="text-xs font-bold text-[#0B1D3A]">
                  Click Google Maps to Place Venue Pin ({venueForm.lat}°, {venueForm.lng}°)
                </p>
                <div
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Number(
                      Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100)).toFixed(1)
                    );
                    const y = Number(
                      Math.max(6, Math.min(94, ((e.clientY - rect.top) / rect.height) * 100)).toFixed(1)
                    );
                    setVenueForm((prev) => ({
                      ...prev,
                      map_x: x,
                      map_y: y,
                      lat: Number((12.82848 + (50 - y) * 0.000018).toFixed(6)),
                      lng: Number((77.58892 + (x - 50) * 0.000022).toFixed(6)),
                    }));
                  }}
                  className="relative aspect-[16/10] w-full rounded-lg overflow-hidden bg-slate-100 border border-slate-300 cursor-crosshair"
                >
                  <iframe
                    title="AMC Engineering College Google Maps Pin Pad"
                    src="https://www.google.com/maps/embed?origin=mfe&pb=!1m4!2m1!1s12.82848,77.58892!5e1!6i18"
                    className="w-full h-full border-0 pointer-events-none"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />

                  {venues.map((v) => {
                    const isActive = venueForm.id === v.id;
                    const px = isActive ? venueForm.map_x : v.map_x;
                    const py = isActive ? venueForm.map_y : v.map_y;
                    return (
                      <span
                        key={v.id}
                        style={{ left: `${px}%`, top: `${py}%` }}
                        className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-bold shadow ${
                          isActive ? 'bg-[#D98A16] text-white z-20 ring-2 ring-white' : 'bg-[#0B1D3A] text-white z-10'
                        }`}
                      >
                        {v.venue_type}
                      </span>
                    );
                  })}

                  {venueForm.id === null && (
                    <span
                      style={{ left: `${venueForm.map_x}%`, top: `${venueForm.map_y}%` }}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-600 text-white z-20 ring-2 ring-white"
                    >
                      New Pin
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {venues.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">
                  No campus venues added yet. Fill in the form above to add a venue.
                </p>
              ) : (
                venues.map((v) => (
                  <div key={v.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-semibold text-sm text-[#0B1D3A]">{v.name_en}</p>
                      <p className="text-xs text-slate-600">
                        {v.building_name} · {v.floor_number} · {v.room_number} (Cap: {v.capacity}) ·{' '}
                        <span className="font-mono">
                          ({v.map_x}%, {v.map_y}%)
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setVenueForm({
                            id: v.id,
                            name_en: v.name_en,
                            name_kn: v.name_kn,
                            name_hi: v.name_hi,
                            building_name: v.building_name,
                            floor_number: v.floor_number,
                            room_number: v.room_number,
                            venue_type: v.venue_type,
                            capacity: v.capacity,
                            map_x: v.map_x,
                            map_y: v.map_y,
                            lat: v.lat ?? Number((12.82848 + (50 - v.map_y) * 0.000018).toFixed(6)),
                            lng: v.lng ?? Number((77.58892 + (v.map_x - 50) * 0.000022).toFixed(6)),
                            notes: v.notes,
                          })
                        }
                        className="text-xs font-semibold text-[#B4690E] hover:underline"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setErrorBanner('');
                          setStatusBanner('');
                          try {
                            await deleteVenue(v.id);
                            setStatusBanner('Venue deleted.');
                            await onRefreshPublic();
                          } catch (err) {
                            setErrorBanner(formatReadableError(err));
                          }
                        }}
                        className="text-xs font-semibold text-red-600 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ANALYTICS */}
        {tab === 'analytics' && data && (
          <AdminAnalyticsCharts
            eventStats={data.analytics.eventStats}
            deptStats={data.analytics.deptStats}
            upcomingCount={data.kpis.upcomingEvents}
            completedCount={data.kpis.completedEvents}
            totalAttendance={data.kpis.totalAttendance}
            totalCertificates={data.kpis.totalCertificates}
          />
        )}

        {/* SETTINGS: OFFICIAL LOGO & CAMPUS MAP UPLOAD */}
        {tab === 'settings' && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 max-w-2xl">
            <h2 className="font-display text-xl font-bold text-[#0B1D3A]">{t.admin.tabs.settings}</h2>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#0B1D3A]">{t.admin.uploadLogo}</label>
              <div className="flex flex-wrap items-center gap-4">
                <BrandMark logoUrl={logoPreview} size="lg" />
                <label className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0B1D3A] inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5 text-[#D98A16]" />
                  <span>{t.admin.changeLogo}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) setLogoPreview(await compressImageFile(f));
                    }}
                  />
                </label>
                {logoPreview && (
                  <button
                    type="button"
                    onClick={() => setLogoPreview('')}
                    className="px-3 py-2 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t.admin.removeLogo}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[#0B1D3A]">
                {t.admin.uploadCampusMap}
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) setMapPreview(await compressImageFile(f));
                }}
                className="text-xs"
              />
            </div>

            <div className="space-y-1 max-w-xs">
              <label className="block text-xs font-semibold text-[#0B1D3A]">
                Waiting List Seat Claim Limit (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={72}
                value={waitlistHours}
                onChange={(e) => setWaitlistHours(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="button"
              onClick={async () => {
                setErrorBanner('');
                setStatusBanner('');
                try {
                  await saveSiteSettings({
                    college_logo_data_url: logoPreview,
                    campus_map_image_data_url: mapPreview,
                    waitlist_claim_hours: waitlistHours,
                  });
                  setStatusBanner(
                    'Settings saved to database and synchronized across header, tickets, and certificates.'
                  );
                  await onRefreshPublic();
                } catch (err) {
                  setErrorBanner(formatReadableError(err));
                }
              }}
              className="px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54]"
            >
              {t.admin.saveSettings}
            </button>

            <div className="pt-5 border-t border-slate-200 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-[#0B1D3A]">Administrator Login Persistence</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Your administrator profile ({adminUser.email}) stays stored in the server database across logouts
                  and restarts until you explicitly erase it.
                </p>
              </div>
              {!confirmEraseAccount ? (
                <button
                  type="button"
                  onClick={() => {
                    setConfirmEraseAccount(true);
                    setEraseAccountPassword('');
                    setEraseAccountError('');
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Erase Administrator Profile &amp; Saved Login
                </button>
              ) : (
                <div className="p-4 rounded-lg bg-red-50 border border-red-200 space-y-3 max-w-md">
                  <p className="text-xs font-semibold text-red-800">
                    Enter your current administrator password to permanently erase this administrator account from the database.
                  </p>
                  <input
                    type="password"
                    value={eraseAccountPassword}
                    onChange={(e) => setEraseAccountPassword(e.target.value)}
                    placeholder="Current administrator password"
                    className="w-full h-9 px-3 text-xs border border-red-200 rounded-md bg-white"
                  />
                  {eraseAccountError && <p className="text-xs text-red-700">{eraseAccountError}</p>}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={erasingAccount || !eraseAccountPassword}
                      onClick={async () => {
                        setEraseAccountError('');
                        setErasingAccount(true);
                        try {
                          await eraseOwnAccount(eraseAccountPassword);
                          await onAccountErased();
                        } catch (err) {
                          setEraseAccountError(formatReadableError(err));
                        } finally {
                          setErasingAccount(false);
                        }
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {erasingAccount ? t.common.loading : 'Confirm Erase'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmEraseAccount(false);
                        setEraseAccountPassword('');
                        setEraseAccountError('');
                      }}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-md border border-slate-300 bg-white text-slate-700"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
