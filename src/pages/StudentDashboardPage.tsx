import React, { useState } from 'react';
import { Award, Bell, Calendar, Check, Download, MapPin, QrCode, Save, Ticket, Trash2, User } from 'lucide-react';
import {
  cancelRegistration,
  confirmWaitlistSeat,
  eraseOwnAccount,
  formatReadableError,
  markNotificationsRead,
  updateStudentProfile,
} from '../lib/api.ts';
import { downloadCertificatePdf } from '../lib/pdfCertificate.ts';
import { getDict, LANGUAGES, pickLocalized, type LanguageCode } from '../i18n/index.ts';
import type {
  AppView,
  CampusEvent,
  CertificateItem,
  NotificationItem,
  StudentRegistration,
  UserSession,
  WaitingListItem,
} from '../types.ts';

interface StudentDashboardPageProps {
  lang: LanguageCode;
  onChangeLang: (lang: LanguageCode) => void;
  student: UserSession;
  events: CampusEvent[];
  registrations: StudentRegistration[];
  waitingList: WaitingListItem[];
  notifications: NotificationItem[];
  certificates: CertificateItem[];
  logoUrl?: string;
  onNavigate: (v: AppView) => void;
  onOpenTicket: (reg: StudentRegistration) => void;
  onRefreshDashboard: () => Promise<void>;
  onProfileUpdated: (updated: UserSession) => void;
  onOpenFeedback: (ev: CampusEvent) => void;
  onAccountErased: () => Promise<void>;
}

type StudentTab = 'overview' | 'registrations' | 'tickets' | 'certificates' | 'notifications' | 'profile';

export const StudentDashboardPage: React.FC<StudentDashboardPageProps> = ({
  lang,
  onChangeLang,
  student,
  events,
  registrations,
  waitingList,
  notifications,
  certificates,
  logoUrl,
  onNavigate,
  onOpenTicket,
  onRefreshDashboard,
  onProfileUpdated,
  onOpenFeedback,
  onAccountErased,
}) => {
  const t = getDict(lang);
  const [tab, setTab] = useState<StudentTab>('overview');
  const [actionMsg, setActionMsg] = useState('');
  const [confirmErase, setConfirmErase] = useState(false);
  const [erasePassword, setErasePassword] = useState('');
  const [eraseError, setEraseError] = useState('');
  const [erasing, setErasing] = useState(false);

  // Editable profile fields
  const [editName, setEditName] = useState(student.full_name);
  const [editUsn, setEditUsn] = useState(student.usn || '');
  const [editDept, setEditDept] = useState(student.department || 'CSE');
  const [editYear, setEditYear] = useState(student.year || 1);
  const [editSection, setEditSection] = useState(student.section || 'A');
  const [savingProfile, setSavingProfile] = useState(false);

  const confirmedRegs = registrations.filter((r) => r.status === 'confirmed');
  const upcomingConfirmed = confirmedRegs.filter((r) => r.event_status === 'upcoming');
  const unreadCount = notifications.filter((n) => !n.is_read && n.student_id !== null).length;

  const handleCancel = async (reg: StudentRegistration) => {
    setActionMsg('');
    try {
      await cancelRegistration(reg.id);
      setActionMsg('Registration cancelled and seat released.');
      await onRefreshDashboard();
    } catch (err) {
      setActionMsg(formatReadableError(err, t.common.errorGeneric));
    }
  };

  const handleConfirmWaitlist = async (waitItem: WaitingListItem) => {
    setActionMsg('');
    try {
      await confirmWaitlistSeat(waitItem.id);
      setActionMsg('Seat confirmed from waiting list!');
      await onRefreshDashboard();
    } catch (err) {
      setActionMsg(formatReadableError(err, t.common.errorGeneric));
    }
  };

  const handleMarkAllRead = async () => {
    await markNotificationsRead();
    await onRefreshDashboard();
  };

  const tabs: Array<{ id: StudentTab; label: string }> = [
    { id: 'overview', label: t.student.overview },
    { id: 'registrations', label: t.student.myRegistrations },
    { id: 'tickets', label: t.student.myTickets },
    { id: 'certificates', label: t.student.myCertificates },
    { id: 'notifications', label: `${t.student.notifications}${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
    { id: 'profile', label: t.student.myProfile },
  ];

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Welcome & Language Bar */}
      <div className="bg-[#0B1D3A] text-white rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#F5C469]">
            {student.usn} · {student.department} · Year {student.year} ({student.section})
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">
            {t.student.welcome}, {student.full_name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 bg-white/10 p-1 rounded-lg">
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => onChangeLang(l.code)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  lang === l.code ? 'bg-[#D98A16] text-white' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                {l.nativeLabel}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-white text-[#0B1D3A] hover:bg-slate-100 whitespace-nowrap"
          >
            {t.nav.explore}
          </button>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-t-lg border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'border-[#0B1D3A] text-[#0B1D3A] bg-white'
                : 'border-transparent text-slate-600 hover:text-[#0B1D3A]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {actionMsg && (
        <div className="p-3.5 rounded-lg bg-slate-100 border border-slate-300 text-sm text-[#0B1D3A] font-medium">
          {actionMsg}
        </div>
      )}

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">{t.student.totalRegistered}</p>
              <p className="font-display text-3xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
                {confirmedRegs.length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">{t.student.upcomingRegistered}</p>
              <p className="font-display text-3xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
                {upcomingConfirmed.length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">{t.student.availableEvents}</p>
              <p className="font-display text-3xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
                {events.filter((e) => e.status === 'upcoming' && !e.is_full).length}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs text-slate-500">{t.student.certificatesEarned}</p>
              <p className="font-display text-3xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
                {certificates.length}
              </p>
            </div>
          </div>

          {/* Quick-Access Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <button
              type="button"
              onClick={() => setTab('tickets')}
              className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-[#0B1D3A] transition-colors space-y-2"
            >
              <Ticket className="w-6 h-6 text-[#D98A16]" />
              <h3 className="font-display text-base font-bold text-[#0B1D3A]">{t.student.myTickets}</h3>
              <p className="text-xs text-slate-600">{confirmedRegs.length} active QR entry passes</p>
            </button>
            <button
              type="button"
              onClick={() => setTab('certificates')}
              className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-[#0B1D3A] transition-colors space-y-2"
            >
              <Award className="w-6 h-6 text-[#D98A16]" />
              <h3 className="font-display text-base font-bold text-[#0B1D3A]">{t.student.myCertificates}</h3>
              <p className="text-xs text-slate-600">{certificates.length} verified PDF certificates</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('campus-map')}
              className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-[#0B1D3A] transition-colors space-y-2"
            >
              <MapPin className="w-6 h-6 text-[#D98A16]" />
              <h3 className="font-display text-base font-bold text-[#0B1D3A]">{t.nav.campusMap}</h3>
              <p className="text-xs text-slate-600">{t.student.findOnMap}</p>
            </button>
          </div>

          {/* Waiting List Offers */}
          {waitingList.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-[#0B1D3A]">{t.explorer.onWaitlist}</h2>
              <div className="space-y-3">
                {waitingList.map((w) => (
                  <div
                    key={w.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg bg-amber-50 border border-amber-200"
                  >
                    <div>
                      <p className="font-semibold text-sm text-[#0B1D3A]">
                        {pickLocalized(lang, w.title_en, w.title_kn, w.title_hi)}
                      </p>
                      <p className="text-xs text-amber-900 mt-0.5 tabular-nums">
                        {t.student.waitingPosition}: #{w.position} · {w.event_date}
                      </p>
                    </div>
                    {w.status === 'offered' ? (
                      <button
                        type="button"
                        onClick={() => handleConfirmWaitlist(w)}
                        className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white"
                      >
                        {t.student.confirmWaitlistSeat}
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-amber-800">{w.status}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MY REGISTRATIONS & MY TICKETS */}
      {(tab === 'registrations' || tab === 'tickets') && (
        <div className="space-y-4">
          {confirmedRegs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <p className="text-sm text-slate-600">{t.student.noRegistrations}</p>
              <button
                type="button"
                onClick={() => onNavigate('explore')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white"
              >
                {t.hero.exploreBtn}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {confirmedRegs.map((reg) => {
                const matchedEvent = events.find((e) => e.id === reg.event_id);
                return (
                  <div key={reg.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-mono font-semibold text-[#B4690E]">
                          {reg.registration_code}
                        </p>
                        <h3 className="font-display text-lg font-bold text-[#0B1D3A] mt-0.5">
                          {pickLocalized(lang, reg.title_en, reg.title_kn, reg.title_hi)}
                        </h3>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          reg.attendance_marked_at ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {reg.attendance_marked_at ? t.student.attendanceVerified : t.student.attendancePending}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 space-y-1">
                      <div className="flex items-center gap-1.5 tabular-nums">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {reg.event_date} · {reg.start_time} – {reg.end_time}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {pickLocalized(lang, reg.venue_name_en, reg.venue_name_kn, reg.venue_name_hi)}
                      </div>
                      {reg.team_name && (
                        <p className="font-medium text-[#0B1D3A]">
                          {t.ticket.team}: {reg.team_name} ({reg.team_members?.length || 0} members)
                        </p>
                      )}
                    </div>

                    <div className="mt-auto pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenTicket(reg)}
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white inline-flex items-center gap-1.5"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        {t.student.viewTicket}
                      </button>

                      {reg.event_status === 'completed' && matchedEvent && (
                        <button
                          type="button"
                          onClick={() => onOpenFeedback(matchedEvent)}
                          className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-[#0B1D3A]"
                        >
                          {t.explorer.giveFeedback}
                        </button>
                      )}

                      {reg.event_status === 'upcoming' && !reg.attendance_marked_at && (
                        <button
                          type="button"
                          onClick={() => handleCancel(reg)}
                          className="ml-auto px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg"
                        >
                          {t.student.cancelRegistration}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MY CERTIFICATES */}
      {tab === 'certificates' && (
        <div>
          {certificates.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              {t.student.noCertificates}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {certificates.map((cert) => (
                <div key={cert.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-mono font-semibold text-[#B4690E]">{cert.certificate_code}</p>
                      <h3 className="font-display text-lg font-bold text-[#0B1D3A] mt-1">
                        {pickLocalized(lang, cert.title_en, cert.title_kn, cert.title_hi)}
                      </h3>
                      <p className="text-xs text-slate-500 tabular-nums mt-1">
                        {t.certificate.issuedOn}: {cert.issued_at.slice(0, 10)}
                      </p>
                    </div>
                    <Award className="w-7 h-7 text-[#D98A16] shrink-0" />
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadCertificatePdf(cert, logoUrl)}
                    className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54] inline-flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    {t.student.downloadPdf}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* NOTIFICATIONS */}
      {tab === 'notifications' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[#0B1D3A] inline-flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#D98A16]" />
              {t.student.notifications}
            </h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-xs font-semibold text-[#B4690E] hover:underline inline-flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                {t.student.markAllRead}
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="text-sm text-slate-500">{t.student.noNotifications}</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <div key={n.id} className={`py-3.5 ${!n.is_read && n.student_id !== null ? 'bg-amber-50/40 px-3 rounded-lg' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm text-[#0B1D3A]">
                      {pickLocalized(lang, n.title_en, n.title_kn, n.title_hi)}
                    </p>
                    <span className="text-[11px] text-slate-500 tabular-nums">{n.created_at.slice(0, 16)}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {pickLocalized(lang, n.message_en, n.message_kn, n.message_hi)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MY PROFILE */}
      {tab === 'profile' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-xl space-y-5">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
            <User className="w-6 h-6 text-[#0B1D3A]" />
            <h2 className="font-display text-lg font-bold text-[#0B1D3A]">{t.student.myProfile}</h2>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingProfile(true);
              setActionMsg('');
              try {
                const updated = await updateStudentProfile({
                  full_name: editName,
                  usn: editUsn,
                  department: editDept,
                  year: editYear,
                  section: editSection,
                  preferred_lang: lang,
                });
                onProfileUpdated(updated);
                setActionMsg('Your student profile has been saved.');
              } catch (err) {
                setActionMsg(formatReadableError(err, 'Unable to update profile.'));
              } finally {
                setSavingProfile(false);
              }
            }}
            className="space-y-4 text-sm"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.auth.fullName}</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.auth.usn}</label>
                <input
                  type="text"
                  required
                  value={editUsn}
                  onChange={(e) => setEditUsn(e.target.value.toUpperCase())}
                  className="w-full h-9 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.auth.department}</label>
                <select
                  value={editDept}
                  onChange={(e) => setEditDept(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {['CSE', 'ISE', 'AI & ML', 'ECE', 'EEE', 'ME', 'Civil'].map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.auth.year}</label>
                <select
                  value={editYear}
                  onChange={(e) => setEditYear(Number(e.target.value))}
                  className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {[1, 2, 3, 4].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">{t.auth.section}</label>
                <select
                  value={editSection}
                  onChange={(e) => setEditSection(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {['A', 'B', 'C', 'D'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <p className="text-xs text-slate-500">{t.auth.email}</p>
              <p className="font-semibold text-[#0B1D3A]">{student.email}</p>
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54] inline-flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              {savingProfile ? t.common.loading : 'Save Profile Changes'}
            </button>
          </form>

          <div className="pt-4 mt-2 border-t border-slate-200 space-y-3">
            <div>
              <p className="text-xs font-bold text-[#0B1D3A]">Stored Profile Persistence</p>
              <p className="text-xs text-slate-500 mt-0.5">
                Your academic details remain saved across all devices and logouts until you explicitly erase them.
              </p>
            </div>
            {!confirmErase ? (
              <button
                type="button"
                onClick={() => {
                  setConfirmErase(true);
                  setEraseError('');
                }}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Erase My Stored Profile &amp; Sign Out
              </button>
            ) : (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 space-y-2.5">
                <p className="text-xs font-semibold text-red-800">
                  Enter your current password to permanently erase your student profile and registrations:
                </p>
                <input
                  type="password"
                  value={erasePassword}
                  onChange={(e) => setErasePassword(e.target.value)}
                  placeholder="Current password"
                  className="w-full h-9 px-3 text-xs border border-red-200 rounded-md bg-white"
                />
                {eraseError && <p className="text-xs text-red-700">{eraseError}</p>}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={erasing || !erasePassword}
                    onClick={async () => {
                      setEraseError('');
                      setErasing(true);
                      try {
                        await eraseOwnAccount(erasePassword);
                        await onAccountErased();
                      } catch (err) {
                        setEraseError(formatReadableError(err, 'Unable to erase profile.'));
                      } finally {
                        setErasing(false);
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-md bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    {erasing ? t.common.loading : 'Confirm Erase'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmErase(false);
                      setErasePassword('');
                      setEraseError('');
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-300 bg-white text-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
