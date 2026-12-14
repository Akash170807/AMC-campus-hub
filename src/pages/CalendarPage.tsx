import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, MapPin } from 'lucide-react';
import { getDict, pickLocalized, type LanguageCode } from '../i18n/index.ts';
import type { CampusEvent } from '../types.ts';

interface CalendarPageProps {
  lang: LanguageCode;
  events: CampusEvent[];
  onSelectRegister: (ev: CampusEvent) => void;
}

export const CalendarPage: React.FC<CalendarPageProps> = ({ lang, events, onSelectRegister }) => {
  const t = getDict(lang);
  const [cursor, setCursor] = useState(() => new Date(2026, 11, 1)); // Dec 2026 where sample events start
  const [selectedDate, setSelectedDate] = useState<string>('2026-12-22');

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CampusEvent[]>();
    for (const ev of events) {
      const list = map.get(ev.event_date) || [];
      list.push(ev);
      map.set(ev.event_date, list);
    }
    return map;
  }, [events]);

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = cursor.toLocaleDateString(lang === 'kn' ? 'kn-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN', {
    month: 'long',
    year: 'numeric',
  });

  const cells: Array<{ day: number | null; iso: string | null }> = [];
  for (let i = 0; i < firstDay; i++) cells.push({ day: null, iso: null });
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(month + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    cells.push({ day: d, iso: `${year}-${mm}-${dd}` });
  }

  const dayEvents = eventsByDate.get(selectedDate) || [];

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-[#0B1D3A]">{t.calendar.title}</h1>
        <p className="text-sm sm:text-base text-slate-600 mt-1">{t.calendar.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display text-xl font-bold text-[#0B1D3A]">{monthLabel}</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCursor(new Date(year, month - 1, 1))}
                className="h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-[#0B1D3A] hover:bg-slate-50 inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                {t.calendar.prevMonth}
              </button>
              <button
                type="button"
                onClick={() => setCursor(new Date(year, month + 1, 1))}
                className="h-9 px-3 rounded-lg border border-slate-200 text-xs font-semibold text-[#0B1D3A] hover:bg-slate-50 inline-flex items-center gap-1"
              >
                {t.calendar.nextMonth}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-500 mb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {cells.map((cell, idx) => {
              if (!cell.day || !cell.iso) {
                return <div key={`empty-${idx}`} className="h-16 sm:h-20 bg-slate-50/50 rounded-lg" />;
              }
              const list = eventsByDate.get(cell.iso) || [];
              const isSelected = selectedDate === cell.iso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDate(cell.iso!)}
                  className={`h-16 sm:h-20 p-2 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                    isSelected
                      ? 'border-[#0B1D3A] bg-[#0B1D3A] text-white'
                      : list.length > 0
                      ? 'border-amber-300 bg-amber-50/50 hover:bg-amber-50 text-[#0B1D3A]'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <span className="text-xs font-semibold tabular-nums">{cell.day}</span>
                  {list.length > 0 && (
                    <span
                      className={`text-[10px] font-semibold truncate ${
                        isSelected ? 'text-[#F5C469]' : 'text-[#B4690E]'
                      }`}
                    >
                      {list.length} {list.length === 1 ? 'event' : 'events'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Date Events */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-[#0B1D3A] tabular-nums">
            {t.calendar.scheduledOn} {selectedDate}
          </h3>
          {dayEvents.length === 0 ? (
            <p className="text-sm text-slate-500">{t.calendar.noEventsOnDate}</p>
          ) : (
            <div className="space-y-4 divide-y divide-slate-100">
              {dayEvents.map((ev) => (
                <div key={ev.id} className="pt-3 first:pt-0 space-y-2">
                  <p className="text-xs font-semibold text-[#B4690E]">
                    {pickLocalized(lang, ev.category_name_en, ev.category_name_kn, ev.category_name_hi)}
                  </p>
                  <h4 className="font-display text-base font-bold text-[#0B1D3A]">
                    {pickLocalized(lang, ev.title_en, ev.title_kn, ev.title_hi)}
                  </h4>
                  <div className="text-xs text-slate-600 space-y-1">
                    <div className="flex items-center gap-1.5 tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {ev.start_time} – {ev.end_time}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      {pickLocalized(lang, ev.venue_name_en, ev.venue_name_kn, ev.venue_name_hi)}
                    </div>
                  </div>
                  {ev.status === 'upcoming' && !ev.is_full && !ev.is_deadline_passed && (
                    <button
                      type="button"
                      onClick={() => onSelectRegister(ev)}
                      className="mt-2 w-full py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54]"
                    >
                      {t.explorer.registerNow}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
