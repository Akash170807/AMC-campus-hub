import React from 'react';
import { Calendar, Clock, MapPin, Users } from 'lucide-react';
import type { CampusEvent } from '../types.ts';
import { getDict, pickLocalized, type LanguageCode } from '../i18n/index.ts';

interface EventCardProps {
  event: CampusEvent;
  lang: LanguageCode;
  isRegistered?: boolean;
  isWaitlisted?: boolean;
  onSelectRegister: (event: CampusEvent) => void;
  onJoinWaitlist: (event: CampusEvent) => void;
  onOpenFeedback?: (event: CampusEvent) => void;
}

const ThemeArtwork: React.FC<{ theme: string; title: string }> = ({ theme, title }) => {
  const initials = title
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="relative h-full w-full bg-gradient-to-br from-[#0B1D3A] via-[#132C54] to-[#1D3E72] flex flex-col justify-between p-5 text-white overflow-hidden">
      <svg
        aria-hidden="true"
        className="absolute right-0 bottom-0 h-36 w-36 text-[#D98A16]/15 pointer-events-none"
        viewBox="0 0 120 120"
        fill="none"
      >
        <circle cx="90" cy="90" r="65" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="90" cy="90" r="42" stroke="currentColor" strokeWidth="1" />
        <path d="M25 95 L95 25" stroke="currentColor" strokeWidth="1" />
      </svg>
      <div className="text-[11px] font-mono tracking-wider text-[#F5C469] uppercase">
        {theme}
      </div>
      <div className="flex items-end justify-between">
        <span className="font-display text-3xl font-bold tracking-tight text-white/90">{initials}</span>
        <span className="text-xs text-slate-300">AMC Campus Hub</span>
      </div>
    </div>
  );
};

export const EventCard: React.FC<EventCardProps> = ({
  event,
  lang,
  isRegistered = false,
  isWaitlisted = false,
  onSelectRegister,
  onJoinWaitlist,
  onOpenFeedback,
}) => {
  const t = getDict(lang);
  const title = pickLocalized(lang, event.title_en, event.title_kn, event.title_hi);
  const description = pickLocalized(lang, event.description_en, event.description_kn, event.description_hi);
  const categoryName = pickLocalized(lang, event.category_name_en, event.category_name_kn, event.category_name_hi);
  const venueName = pickLocalized(lang, event.venue_name_en, event.venue_name_kn, event.venue_name_hi);

  const pct = event.max_seats > 0 ? Math.min(100, Math.round((event.registered_count / event.max_seats) * 100)) : 0;
  const isCompleted = event.status === 'completed';

  return (
    <article className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm">
      <div className="relative aspect-[4/3] w-full bg-slate-100 overflow-hidden">
        {event.image_url ? (
          <img
            src={event.image_url}
            alt={title}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <ThemeArtwork theme={event.visual_theme || 'campus'} title={title} />
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col">
        {/* Zero-pill clean metadata line */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 mb-2">
          <span className="text-[#B4690E] font-semibold">{categoryName}</span>
          <span aria-hidden="true">·</span>
          <span>{event.department}</span>
          {event.is_sample === 1 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-slate-500">{t.sections.demoLabel}</span>
            </>
          )}
        </div>

        <h3 className="font-display text-lg font-bold text-[#0B1D3A] leading-snug mb-2 text-balance">
          {title}
        </h3>

        <p className="text-sm text-slate-600 leading-relaxed mb-4 line-clamp-3">{description}</p>

        <div className="space-y-1.5 text-xs text-slate-600 mb-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="tabular-nums">{event.event_date}</span>
            <span aria-hidden="true" className="text-slate-300">|</span>
            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="tabular-nums">
              {event.start_time} – {event.end_time}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">{venueName}</span>
          </div>
          <div className="flex items-center gap-2">
            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>
              {event.is_team_event === 1
                ? `${t.explorer.teamEvent} (${event.min_team_size}–${event.max_team_size})`
                : t.explorer.individualEvent}
            </span>
          </div>
        </div>

        {/* Live Seat Availability Counter */}
        <div className="mt-auto pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between text-xs mb-1.5 tabular-nums">
            <span className="text-slate-600">
              {t.explorer.registeredStudents}:{' '}
              <strong className="text-[#0B1D3A]">
                {event.registered_count}/{event.max_seats}
              </strong>
            </span>
            <span
              className={`font-semibold ${
                event.available_seats === 0 ? 'text-red-700' : event.available_seats <= 10 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {t.explorer.availableSeats}: {event.available_seats}
            </span>
          </div>
          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden mb-3">
            <div
              className={`h-full transition-all duration-300 ${
                pct >= 100 ? 'bg-red-600' : pct >= 80 ? 'bg-[#D98A16]' : 'bg-[#0B1D3A]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 tabular-nums truncate">
              {t.explorer.deadline}: {event.registration_deadline}
            </span>

            {isCompleted ? (
              onOpenFeedback ? (
                <button
                  type="button"
                  onClick={() => onOpenFeedback(event)}
                  className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-[#0B1D3A] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {t.explorer.giveFeedback}
                </button>
              ) : (
                <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0">
                  {t.explorer.statusCompleted}
                </span>
              )
            ) : isRegistered ? (
              <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                {t.explorer.alreadyRegistered}
              </span>
            ) : isWaitlisted ? (
              <span className="text-xs font-semibold text-amber-700 whitespace-nowrap shrink-0">
                {t.explorer.onWaitlist}
              </span>
            ) : event.is_deadline_passed ? (
              <span className="text-xs font-semibold text-slate-500 whitespace-nowrap shrink-0">
                {t.explorer.registrationClosed}
              </span>
            ) : event.is_full ? (
              <button
                type="button"
                onClick={() => onJoinWaitlist(event)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-amber-50 text-[#9A5804] border border-amber-300 hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
              >
                {t.explorer.joinWaitlist}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectRegister(event)}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54] transition-colors whitespace-nowrap shrink-0"
              >
                {t.explorer.registerNow}
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
