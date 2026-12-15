import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Home, Plus, QrCode, Trash2, X, XCircle } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { getDict, pickLocalized, type LanguageCode } from '../i18n/index.ts';
import type { CampusEvent, StudentRegistration, UserSession } from '../types.ts';

interface RegistrationModalProps {
  event: CampusEvent | null;
  student: UserSession | null;
  lang: LanguageCode;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
  onOpenTicket: (reg: StudentRegistration) => void;
  onGoHome: () => void;
  onCancelRegistration: (reg: StudentRegistration) => Promise<void>;
}

export const RegistrationModal: React.FC<RegistrationModalProps> = ({
  event,
  student,
  lang,
  onClose,
  onSuccess,
  onOpenTicket,
  onGoHome,
  onCancelRegistration,
}) => {
  const t = getDict(lang);
  const [teamName, setTeamName] = useState('');
  const [members, setMembers] = useState<Array<{ member_name: string; member_usn: string; is_leader: boolean }>>(() =>
    student
      ? [{ member_name: student.full_name, member_usn: student.usn || '', is_leader: true }]
      : []
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdReg, setCreatedReg] = useState<StudentRegistration | null>(null);
  const [qrPreviewUrl, setQrPreviewUrl] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!createdReg) {
      setQrPreviewUrl('');
      return;
    }
    QRCode.toDataURL(createdReg.qr_payload || createdReg.registration_code, {
      width: 200,
      margin: 2,
      color: { dark: '#0B1D3A', light: '#FFFFFF' },
    })
      .then(setQrPreviewUrl)
      .catch(() => {});
  }, [createdReg]);

  if (!event || !student) return null;

  const eventTitle = pickLocalized(lang, event.title_en, event.title_kn, event.title_hi);
  const venueName = pickLocalized(lang, event.venue_name_en, event.venue_name_kn, event.venue_name_hi);

  const addMemberRow = () => {
    if (members.length >= event.max_team_size) return;
    setMembers((prev) => [...prev, { member_name: '', member_usn: '', is_leader: false }]);
  };

  const removeMemberRow = (idx: number) => {
    if (members.length <= 1) return;
    setMembers((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (!next.some((m) => m.is_leader) && next[0]) next[0].is_leader = true;
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload =
        event.is_team_event === 1
          ? { team_name: teamName, members }
          : {};
      const res = await apiFetch<{
        registration: {
          id: number;
          registration_code: string;
          qr_payload: string;
          event_id: number;
          team_id: number | null;
          status: 'confirmed';
        };
      }>(`/api/student/events/${event.id}/register`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      const fullReg: StudentRegistration = {
        id: res.registration.id,
        registration_code: res.registration.registration_code,
        event_id: event.id,
        student_id: student.id,
        team_id: res.registration.team_id,
        team_name: event.is_team_event === 1 ? teamName.trim() : null,
        qr_payload: res.registration.qr_payload,
        status: 'confirmed',
        registered_at: new Date().toISOString(),
        title_en: event.title_en,
        title_kn: event.title_kn,
        title_hi: event.title_hi,
        event_date: event.event_date,
        start_time: event.start_time,
        end_time: event.end_time,
        event_status: event.status,
        is_team_event: event.is_team_event,
        category_name_en: event.category_name_en,
        category_name_kn: event.category_name_kn,
        category_name_hi: event.category_name_hi,
        venue_name_en: event.venue_name_en,
        venue_name_kn: event.venue_name_kn,
        venue_name_hi: event.venue_name_hi,
        building_name: event.building_name,
        floor_number: event.floor_number,
        room_number: event.room_number,
        attendance_marked_at: null,
        certificate_code: null,
        certificate_issued_at: null,
      };
      setCreatedReg(fullReg);
      await onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full overflow-hidden my-8">
        <div className="px-6 py-4 bg-[#0B1D3A] text-white flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">{t.registration.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {createdReg ? (
          <div className="p-6 sm:p-8 text-center space-y-4">
            <CheckCircle2 className="w-11 h-11 text-emerald-600 mx-auto" />
            <h3 className="font-display text-2xl font-bold text-[#0B1D3A]">{t.registration.successTitle}</h3>
            <p className="text-sm text-slate-600">{eventTitle}</p>

            {qrPreviewUrl && (
              <div className="mx-auto w-fit p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <img src={qrPreviewUrl} alt="Generated QR Entry Pass" className="w-40 h-40 object-contain mx-auto" />
              </div>
            )}

            <div className="inline-block px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg">
              <span className="text-xs text-slate-500 block">{t.registration.regId}</span>
              <span className="font-mono text-lg font-bold text-[#B4690E]">{createdReg.registration_code}</span>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTicket(createdReg);
                }}
                className="px-4 py-2.5 rounded-lg bg-[#0B1D3A] hover:bg-[#162E54] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <QrCode className="w-4 h-4" />
                {t.registration.viewMyTicket}
              </button>

              {!confirmCancel ? (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="px-4 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <XCircle className="w-4 h-4" />
                  {t.student.cancelRegistration}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={async () => {
                    setError('');
                    setCancelling(true);
                    try {
                      await onCancelRegistration(createdReg);
                      onClose();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : t.common.errorGeneric);
                    } finally {
                      setCancelling(false);
                    }
                  }}
                  className="px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-60"
                >
                  {cancelling ? t.common.loading : t.registration.confirmCancelReg}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoHome();
                }}
                className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-[#0B1D3A] hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Home className="w-4 h-4" />
                {t.registration.backToHome}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{error}</div>
            )}

            {/* Selected Event Summary */}
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
              <p className="text-xs font-semibold text-[#B4690E]">{t.registration.eventDetails}</p>
              <p className="font-display text-base font-bold text-[#0B1D3A]">{eventTitle}</p>
              <p className="text-xs text-slate-600 tabular-nums">
                {event.event_date} · {event.start_time} – {event.end_time} · {venueName}
              </p>
            </div>

            {/* Student Details */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                {t.registration.studentDetails}
              </p>
              <div className="grid grid-cols-2 gap-3 text-sm bg-white border border-slate-200 rounded-lg p-3.5">
                <div>
                  <span className="text-xs text-slate-500 block">{t.auth.fullName}</span>
                  <span className="font-semibold text-[#0B1D3A]">{student.full_name}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">{t.auth.usn}</span>
                  <span className="font-mono font-semibold text-[#0B1D3A]">{student.usn}</span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">
                    {t.auth.department} / {t.auth.year} / {t.auth.section}
                  </span>
                  <span className="font-medium text-slate-800">
                    {student.department} · Yr {student.year} · Sec {student.section}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 block">{t.auth.email}</span>
                  <span className="font-medium text-slate-800 truncate block">{student.email}</span>
                </div>
              </div>
            </div>

            {/* Team Registration Form */}
            {event.is_team_event === 1 && (
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#0B1D3A]">
                    {t.registration.teamDetails} ({event.min_team_size}–{event.max_team_size})
                  </p>
                  {members.length < event.max_team_size && (
                    <button
                      type="button"
                      onClick={addMemberRow}
                      className="text-xs font-semibold text-[#B4690E] hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t.registration.addMember}
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.registration.teamName}
                  </label>
                  <input
                    type="text"
                    required
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    placeholder="e.g., CodeCrafters AMC"
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="space-y-2">
                  {members.map((m, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        required
                        placeholder={t.registration.memberName}
                        value={m.member_name}
                        onChange={(e) => {
                          const next = [...members];
                          next[idx].member_name = e.target.value;
                          setMembers(next);
                        }}
                        className="col-span-5 h-9 px-2.5 text-xs border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        required
                        placeholder={t.registration.memberUsn}
                        value={m.member_usn}
                        onChange={(e) => {
                          const next = [...members];
                          next[idx].member_usn = e.target.value.toUpperCase();
                          setMembers(next);
                        }}
                        className="col-span-4 h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                      <label className="col-span-2 flex items-center gap-1 text-[11px] text-slate-700 cursor-pointer">
                        <input
                          type="radio"
                          name="team-leader"
                          checked={m.is_leader}
                          onChange={() => {
                            setMembers((prev) => prev.map((item, i) => ({ ...item, is_leader: i === idx })));
                          }}
                        />
                        <span>Lead</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => removeMemberRow(idx)}
                        disabled={members.length <= 1}
                        className="col-span-1 h-9 flex items-center justify-center text-slate-400 hover:text-red-600 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700"
              >
                {t.registration.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54]"
              >
                {submitting ? t.common.loading : t.registration.confirmBtn}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
