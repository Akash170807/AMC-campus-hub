import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Home, Printer, X, XCircle } from 'lucide-react';
import { BrandMark } from './BrandMark.tsx';
import { getDict, pickLocalized, type LanguageCode } from '../i18n/index.ts';
import type { StudentRegistration, UserSession } from '../types.ts';

interface QrTicketModalProps {
  registration: StudentRegistration | null;
  student: UserSession | null;
  lang: LanguageCode;
  logoUrl?: string;
  onClose: () => void;
  onGoHome?: () => void;
  onCancelRegistration?: (reg: StudentRegistration) => Promise<void>;
}

export const QrTicketModal: React.FC<QrTicketModalProps> = ({
  registration,
  student,
  lang,
  logoUrl,
  onClose,
  onGoHome,
  onCancelRegistration,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const t = getDict(lang);

  useEffect(() => {
    setConfirmCancel(false);
    setCancelling(false);
    if (!registration) return;
    QRCode.toDataURL(registration.qr_payload || registration.registration_code, {
      width: 240,
      margin: 2,
      color: { dark: '#0B1D3A', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch((err) => console.error('QR generation failed:', err));
  }, [registration]);

  if (!registration || !student) return null;

  const canCancel =
    Boolean(onCancelRegistration) &&
    registration.status === 'confirmed' &&
    registration.event_status !== 'completed' &&
    !registration.attendance_marked_at;

  const eventTitle = pickLocalized(lang, registration.title_en, registration.title_kn, registration.title_hi);
  const venueName = pickLocalized(
    lang,
    registration.venue_name_en,
    registration.venue_name_kn,
    registration.venue_name_hi
  );

  const handleDownloadTicket = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 500;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 900, 500);
    ctx.fillStyle = '#0B1D3A';
    ctx.fillRect(0, 0, 900, 96);

    ctx.fillStyle = '#F5C469';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('AMC ENGINEERING COLLEGE, BENGALURU', 32, 34);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('AMC CAMPUS HUB — QR ENTRY TICKET', 32, 68);

    ctx.fillStyle = '#0B1D3A';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(eventTitle.slice(0, 44), 32, 150);

    ctx.fillStyle = '#475569';
    ctx.font = '16px sans-serif';
    ctx.fillText(`${t.ticket.studentName}: ${student.full_name}`, 32, 200);
    ctx.fillText(`${t.ticket.usn}: ${student.usn || ''}`, 32, 232);
    ctx.fillText(`${t.ticket.eventDate}: ${registration.event_date} (${registration.start_time})`, 32, 264);
    ctx.fillText(`${t.ticket.eventVenue}: ${venueName}`, 32, 296);
    ctx.fillStyle = '#B4690E';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`${t.ticket.regId}: ${registration.registration_code}`, 32, 348);

    if (qrDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 630, 140, 230, 230);
        const link = document.createElement('a');
        link.download = `${registration.registration_code}_ticket.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
      };
      img.src = qrDataUrl;
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden">
        <div className="bg-[#0B1D3A] text-white px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandMark logoUrl={logoUrl} size="sm" />
            <div className="min-w-0">
              <p className="text-[11px] text-[#F5C469] font-medium truncate">{t.collegeName}</p>
              <h3 className="font-display text-base font-bold truncate">{t.ticket.heading}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="h-9 w-9 flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 no-print"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          <div className="md:col-span-2 space-y-3">
            <div>
              <p className="text-xs text-slate-500">{t.ticket.eventName}</p>
              <p className="font-display text-xl font-bold text-[#0B1D3A]">{eventTitle}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm pt-2 border-t border-slate-100">
              <div>
                <p className="text-xs text-slate-500">{t.ticket.studentName}</p>
                <p className="font-semibold text-[#0B1D3A]">{student.full_name}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t.ticket.usn}</p>
                <p className="font-mono font-semibold text-[#0B1D3A]">{student.usn}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t.ticket.eventDate}</p>
                <p className="font-medium text-slate-800 tabular-nums">
                  {registration.event_date} · {registration.start_time}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">{t.ticket.eventVenue}</p>
                <p className="font-medium text-slate-800">{venueName}</p>
              </div>
            </div>
            {registration.team_name && (
              <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
                <strong>{t.ticket.team}:</strong> {registration.team_name}
              </div>
            )}
            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs text-slate-500">{t.ticket.regId}</p>
              <p className="font-mono text-base font-bold text-[#B4690E] tabular-nums">
                {registration.registration_code}
              </p>
            </div>
            <p className="text-xs text-slate-500">{t.ticket.validForEntry}</p>
          </div>

          <div className="flex flex-col items-center justify-center p-4 bg-slate-50 border border-slate-200 rounded-xl">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="QR Entry Ticket" className="w-44 h-44 object-contain" />
            ) : (
              <div className="w-44 h-44 bg-slate-200 animate-pulse rounded" />
            )}
            <span className="mt-2 text-[11px] font-mono text-slate-600">{registration.registration_code}</span>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-2">
            {onGoHome && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoHome();
                }}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#0B1D3A] hover:bg-slate-100 inline-flex items-center gap-1.5"
              >
                <Home className="w-3.5 h-3.5" />
                {t.registration.backToHome}
              </button>
            )}

            {canCancel && onCancelRegistration && (
              !confirmCancel ? (
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 inline-flex items-center gap-1.5"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  {t.student.cancelRegistration}
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={async () => {
                      setCancelling(true);
                      try {
                        await onCancelRegistration(registration);
                        onClose();
                      } finally {
                        setCancelling(false);
                      }
                    }}
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-60"
                  >
                    {cancelling ? t.common.loading : t.registration.confirmCancelReg}
                  </button>
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => setConfirmCancel(false)}
                    className="px-2.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                  >
                    {t.common.close}
                  </button>
                </div>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadTicket}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#0B1D3A] hover:bg-slate-100 inline-flex items-center gap-2"
            >
              <Download className="w-3.5 h-3.5" />
              {t.student.downloadTicket}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54] inline-flex items-center gap-2"
            >
              <Printer className="w-3.5 h-3.5" />
              {t.student.printTicket}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
