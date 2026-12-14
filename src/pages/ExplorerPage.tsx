import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { EventCard } from '../components/EventCard.tsx';
import { getDict, pickLocalized, type LanguageCode } from '../i18n/index.ts';
import type { CampusEvent, EventCategory } from '../types.ts';

interface ExplorerPageProps {
  lang: LanguageCode;
  events: CampusEvent[];
  categories: EventCategory[];
  registeredEventIds: Set<number>;
  waitlistedEventIds: Set<number>;
  onSelectRegister: (ev: CampusEvent) => void;
  onJoinWaitlist: (ev: CampusEvent) => void;
  onOpenFeedback?: (ev: CampusEvent) => void;
}

export const ExplorerPage: React.FC<ExplorerPageProps> = ({
  lang,
  events,
  categories,
  registeredEventIds,
  waitlistedEventIds,
  onSelectRegister,
  onJoinWaitlist,
  onOpenFeedback,
}) => {
  const t = getDict(lang);
  const [search, setSearch] = useState('');
  const [categorySlug, setCategorySlug] = useState('all');
  const [department, setDepartment] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'completed'>('all');

  const departments = useMemo(() => {
    const set = new Set<string>();
    events.forEach((e) => set.add(e.department));
    return Array.from(set);
  }, [events]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return events.filter((e) => {
      if (categorySlug !== 'all' && e.category_slug !== categorySlug) return false;
      if (department !== 'all' && e.department !== department) return false;
      if (dateFilter && e.event_date !== dateFilter) return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (q) {
        const hay = `${e.title_en} ${e.title_kn} ${e.title_hi} ${e.description_en} ${e.venue_name_en} ${e.department}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [events, search, categorySlug, department, dateFilter, statusFilter]);

  const resetFilters = () => {
    setSearch('');
    setCategorySlug('all');
    setDepartment('all');
    setDateFilter('');
    setStatusFilter('all');
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0B1D3A]">{t.explorer.title}</h1>
        <p className="text-sm sm:text-base text-slate-600">{t.explorer.subtitle}</p>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.explorer.searchPlaceholder}
              className="w-full h-10 pl-9 pr-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B1D3A]"
            />
          </div>

          <select
            value={categorySlug}
            onChange={(e) => setCategorySlug(e.target.value)}
            aria-label={t.explorer.allCategories}
            className="h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white text-[#0B1D3A]"
          >
            <option value="all">{t.explorer.allCategories}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {pickLocalized(lang, c.name_en, c.name_kn, c.name_hi)}
              </option>
            ))}
          </select>

          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            aria-label={t.explorer.allDepartments}
            className="h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white text-[#0B1D3A]"
          >
            <option value="all">{t.explorer.allDepartments}</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label={t.explorer.date}
            className="h-10 px-3 text-sm border border-slate-200 rounded-lg bg-white text-[#0B1D3A] tabular-nums"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'upcoming', 'completed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === st ? 'bg-white text-[#0B1D3A] shadow-xs' : 'text-slate-600 hover:text-[#0B1D3A]'
                }`}
              >
                {st === 'all'
                  ? t.explorer.statusAll
                  : st === 'upcoming'
                  ? t.explorer.statusUpcoming
                  : t.explorer.statusCompleted}
              </button>
            ))}
          </div>

          {(search || categorySlug !== 'all' || department !== 'all' || dateFilter || statusFilter !== 'all') && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[#B4690E] hover:underline"
            >
              {t.explorer.resetFilters}
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <p className="text-slate-600 text-sm">{t.explorer.noEvents}</p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white"
          >
            {t.explorer.resetFilters}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((ev) => (
            <EventCard
              key={ev.id}
              event={ev}
              lang={lang}
              isRegistered={registeredEventIds.has(ev.id)}
              isWaitlisted={waitlistedEventIds.has(ev.id)}
              onSelectRegister={onSelectRegister}
              onJoinWaitlist={onJoinWaitlist}
              onOpenFeedback={onOpenFeedback}
            />
          ))}
        </div>
      )}
    </div>
  );
};
