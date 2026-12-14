import React, { useState } from 'react';
import {
  ArrowRight,
  Box,
  Calendar,
  Clock,
  Compass,
  Globe,
  MapPin,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import heroCampusImage from '../assets/images/hero_amc_campus_hub_1796919543178.jpg';
import { EventCard } from '../components/EventCard.tsx';
import { getDict, pickLocalized, type LanguageCode } from '../i18n/index.ts';
import type { Announcement, AppView, CampusEvent, UserSession } from '../types.ts';

interface HomePageProps {
  lang: LanguageCode;
  events: CampusEvent[];
  announcements: Announcement[];
  user: UserSession | null;
  registeredEventIds: Set<number>;
  waitlistedEventIds: Set<number>;
  onNavigate: (view: AppView) => void;
  onSelectRegister: (ev: CampusEvent) => void;
  onJoinWaitlist: (ev: CampusEvent) => void;
}

type DisciplineFilter = 'all' | 'technical' | 'cultural' | 'sports' | 'workshops';

export const HomePage: React.FC<HomePageProps> = ({
  lang,
  events,
  announcements,
  user,
  registeredEventIds,
  waitlistedEventIds,
  onNavigate,
  onSelectRegister,
  onJoinWaitlist,
}) => {
  const t = getDict(lang);
  const [activeDiscipline, setActiveDiscipline] = useState<DisciplineFilter>('all');

  const featuredEvents = events
    .filter((e) => e.is_featured && e.status === 'upcoming')
    .slice(0, 4);
  const spotlightEvent =
    featuredEvents[0] || events.find((e) => e.status === 'upcoming') || events[0] || null;
  const secondaryFeatured = featuredEvents.slice(1, 4);

  const upcomingEvents = events.filter((e) => e.status === 'upcoming').slice(0, 3);
  const technicalEvents = events.filter((e) =>
    ['technical', 'coding', 'hackathon', 'exhibition', 'robotics'].includes(e.category_slug)
  );
  const culturalEvents = events.filter((e) =>
    ['cultural', 'dance', 'singing', 'photography'].includes(e.category_slug)
  );
  const sportsEvents = events.filter((e) => e.category_slug === 'sports');
  const workshopEvents = events.filter((e) => ['workshop', 'seminar'].includes(e.category_slug));

  const totalUpcomingCount = events.filter((e) => e.status === 'upcoming').length;
  const totalSeatsOpen = events
    .filter((e) => e.status === 'upcoming')
    .reduce((acc, e) => acc + e.available_seats, 0);

  const spotlightPct =
    spotlightEvent && spotlightEvent.max_seats > 0
      ? Math.min(100, Math.round((spotlightEvent.registered_count / spotlightEvent.max_seats) * 100))
      : 0;

  return (
    <div className="space-y-16 pb-16">
      {/* 1. Asymmetric Editorial Hero with Live Event Spotlight */}
      <section className="relative bg-[#0B1D3A] text-white overflow-hidden">
        <div className="absolute inset-0">
          <img
            src={heroCampusImage}
            alt="AMC Engineering College Bengaluru Campus Auditorium"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B1D3A] via-[#0B1D3A]/90 to-[#0B1D3A]/65" />
        </div>

        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 py-16 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs sm:text-sm font-semibold tracking-wide text-[#F5C469]">
                {t.collegeName} · {t.tagline}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight leading-[1.06] text-balance">
                {t.hero.heading}
              </h1>
              <p className="text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl">
                {t.hero.subtitle}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('explore')}
                  className="px-6 py-3 rounded-lg bg-[#D98A16] hover:bg-[#C2780E] text-white text-sm font-semibold transition-colors inline-flex items-center gap-2 whitespace-nowrap shadow-sm"
                >
                  {t.hero.exploreBtn}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(user ? (user.role === 'admin' ? 'admin-dashboard' : 'student-dashboard') : 'login')
                  }
                  className="px-6 py-3 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  {user ? t.nav.dashboard : t.hero.loginBtn}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('verify-certificate')}
                  className="px-3 py-3 text-sm font-medium text-slate-200 hover:text-white underline-offset-4 hover:underline whitespace-nowrap"
                >
                  {t.hero.verifyCertBtn}
                </button>
              </div>
            </div>

            {/* Right Column: Live Featured Campus Spotlight */}
            {spotlightEvent && (
              <div className="lg:col-span-5">
                <div className="bg-white text-[#0B1D3A] rounded-2xl overflow-hidden border border-white/15 shadow-xl">
                  <div className="relative aspect-[16/9] w-full bg-slate-100 overflow-hidden">
                    {spotlightEvent.image_url ? (
                      <img
                        src={spotlightEvent.image_url}
                        alt={pickLocalized(
                          lang,
                          spotlightEvent.title_en,
                          spotlightEvent.title_kn,
                          spotlightEvent.title_hi
                        )}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#0B1D3A] to-[#1D3E72]" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B1D3A]/85 via-transparent to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2 text-white">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5C469]">
                        <Sparkles className="w-3.5 h-3.5" />
                        {t.sections.featuredSpotlight}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-slate-200">
                        {spotlightEvent.event_date}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 space-y-4">
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-slate-500">
                        <span className="font-semibold text-[#B4690E]">
                          {pickLocalized(
                            lang,
                            spotlightEvent.category_name_en,
                            spotlightEvent.category_name_kn,
                            spotlightEvent.category_name_hi
                          )}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{spotlightEvent.department}</span>
                      </p>
                      <h2 className="font-display text-xl font-bold text-[#0B1D3A] leading-snug">
                        {pickLocalized(
                          lang,
                          spotlightEvent.title_en,
                          spotlightEvent.title_kn,
                          spotlightEvent.title_hi
                        )}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span className="tabular-nums">
                          {spotlightEvent.start_time} – {spotlightEvent.end_time}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        <span className="truncate">
                          {pickLocalized(
                            lang,
                            spotlightEvent.venue_name_en,
                            spotlightEvent.venue_name_kn,
                            spotlightEvent.venue_name_hi
                          )}
                        </span>
                      </span>
                    </div>

                    <div className="pt-2 border-t border-slate-100 space-y-2.5">
                      <div className="flex items-center justify-between text-xs tabular-nums">
                        <span className="text-slate-500">
                          {t.explorer.registeredStudents}:{' '}
                          <strong className="text-[#0B1D3A]">
                            {spotlightEvent.registered_count}/{spotlightEvent.max_seats}
                          </strong>
                        </span>
                        <span className="font-semibold text-emerald-700">
                          {t.explorer.availableSeats}: {spotlightEvent.available_seats}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#D98A16] transition-all duration-300"
                          style={{ width: `${spotlightPct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => onNavigate('explore')}
                          className="text-xs font-semibold text-[#0B1D3A] hover:text-[#B4690E] whitespace-nowrap"
                        >
                          {t.sections.viewAll} →
                        </button>

                        {registeredEventIds.has(spotlightEvent.id) ? (
                          <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap">
                            {t.explorer.alreadyRegistered}
                          </span>
                        ) : waitlistedEventIds.has(spotlightEvent.id) ? (
                          <span className="text-xs font-semibold text-amber-700 whitespace-nowrap">
                            {t.explorer.onWaitlist}
                          </span>
                        ) : spotlightEvent.is_full ? (
                          <button
                            type="button"
                            onClick={() => onJoinWaitlist(spotlightEvent)}
                            className="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-50 text-[#9A5804] border border-amber-300 hover:bg-amber-100 whitespace-nowrap"
                          >
                            {t.explorer.joinWaitlist}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectRegister(spotlightEvent)}
                            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54] whitespace-nowrap"
                          >
                            {t.explorer.registerNow}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Full-width 4-column institutional strip */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 -mt-8 relative z-10">
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="p-5 text-left hover:bg-slate-50/80 transition-colors rounded-tl-xl lg:rounded-l-xl"
          >
            <p className="text-xs font-medium text-slate-500">{t.explorer.statusUpcoming}</p>
            <p className="font-display text-2xl font-bold text-[#0B1D3A] mt-1 tabular-nums">
              {totalUpcomingCount}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="p-5 text-left hover:bg-slate-50/80 transition-colors rounded-tr-xl lg:rounded-none"
          >
            <p className="text-xs font-medium text-slate-500">{t.explorer.availableSeats}</p>
            <p className="font-display text-2xl font-bold text-[#B4690E] mt-1 tabular-nums">
              {totalSeatsOpen}
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('campus-map')}
            className="p-5 text-left hover:bg-slate-50/80 transition-colors rounded-bl-xl lg:rounded-none"
          >
            <p className="text-xs font-medium text-slate-500">{t.nav.campusMap}</p>
            <p className="font-display text-lg font-bold text-[#0B1D3A] mt-1 inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#D98A16]" />
              Google Maps · 3D
            </p>
          </button>
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">{t.selectLanguage}</p>
            <p className="font-display text-lg font-bold text-[#0B1D3A] mt-1">EN · ಕನ್ನಡ · हिन्दी</p>
          </div>
        </div>
      </section>

      {/* 2. Featured Events Showcase */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex items-end justify-between gap-4 border-b border-slate-200 pb-3">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1D3A]">
            {t.sections.featured}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="text-sm font-semibold text-[#B4690E] hover:text-[#0B1D3A] inline-flex items-center gap-1 whitespace-nowrap"
          >
            {t.sections.viewAll}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {(secondaryFeatured.length > 0 ? secondaryFeatured : featuredEvents).length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3 bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">{t.explorer.noEvents}</p>
              <button
                type="button"
                onClick={() => onNavigate(user?.role === 'admin' ? 'admin-dashboard' : 'admin-login')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white"
              >
                {user?.role === 'admin' ? t.nav.adminConsole : t.auth.switchToAdmin}
              </button>
            </div>
          ) : (
            (secondaryFeatured.length > 0 ? secondaryFeatured : featuredEvents).map((ev) => (
              <EventCard
                key={ev.id}
                event={ev}
                lang={lang}
                isRegistered={registeredEventIds.has(ev.id)}
                isWaitlisted={waitlistedEventIds.has(ev.id)}
                onSelectRegister={onSelectRegister}
                onJoinWaitlist={onJoinWaitlist}
              />
            ))
          )}
        </div>
      </section>

      {/* 3. Interactive Campus Location, Venue Schematic & 3D Tour Strip */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#B4690E]">
              <Compass className="w-4 h-4" />
              <span className="font-mono tabular-nums">12.82848° N, 77.58892° E</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1D3A]">
              {t.sections.campusShowcaseHeading}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              {t.sections.campusShowcaseDesc}
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('campus-map')}
                className="px-5 py-2.5 rounded-lg bg-[#0B1D3A] hover:bg-[#162E54] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                <MapPin className="w-4 h-4 text-[#F5C469]" />
                {t.sections.openTour3d}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1D3A] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                <Calendar className="w-4 h-4 text-[#B4690E]" />
                {t.nav.calendar}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="bg-[#F6F8FB] border border-slate-200 rounded-xl p-4 space-y-1.5">
              <MapPin className="w-5 h-5 text-[#0B1D3A]" />
              <p className="font-display text-sm font-bold text-[#0B1D3A]">{t.campusMap.tabGoogleMap}</p>
              <p className="text-xs text-slate-600">Editable venue pins overlaid directly on Google Maps.</p>
            </div>
            <div className="bg-[#F6F8FB] border border-slate-200 rounded-xl p-4 space-y-1.5">
              <Box className="w-5 h-5 text-[#D98A16]" />
              <p className="font-display text-sm font-bold text-[#0B1D3A]">{t.campusMap.tabTour3d}</p>
              <p className="text-xs text-slate-600">Interactive 360° campus panorama exploration.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Upcoming Events */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="flex items-end justify-between gap-4 border-b border-slate-200 pb-3">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1D3A]">
            {t.sections.upcoming}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('calendar')}
            className="text-sm font-semibold text-[#0B1D3A] hover:text-[#B4690E] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Calendar className="w-4 h-4" />
            {t.nav.calendar}
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {upcomingEvents.length === 0 ? (
            <div className="md:col-span-2 lg:col-span-3 bg-white border border-slate-200 rounded-xl p-8 text-center">
              <p className="text-sm text-slate-500">{t.explorer.noEvents}</p>
            </div>
          ) : (
            upcomingEvents.map((ev) => (
              <EventCard
                key={ev.id}
                event={ev}
                lang={lang}
                isRegistered={registeredEventIds.has(ev.id)}
                isWaitlisted={waitlistedEventIds.has(ev.id)}
                onSelectRegister={onSelectRegister}
                onJoinWaitlist={onJoinWaitlist}
              />
            ))
          )}
        </div>
      </section>

      {/* 5. Event Categories Showcase with Clean Track Filter Bar */}
      <section className="bg-white border-y border-slate-200 py-14">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-12">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['all', t.sections.allTracks],
                  ['technical', t.sections.technical],
                  ['cultural', t.sections.cultural],
                  ['sports', t.sections.sports],
                  ['workshops', t.sections.workshops],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveDiscipline(key)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    activeDiscipline === key
                      ? 'bg-[#0B1D3A] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="text-xs font-semibold text-[#B4690E] hover:text-[#0B1D3A] inline-flex items-center gap-1 whitespace-nowrap"
            >
              {t.sections.viewAll}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {(activeDiscipline === 'all' || activeDiscipline === 'technical') && (
            <div className="space-y-5">
              <h2 className="font-display text-2xl font-bold text-[#0B1D3A] border-b border-slate-200 pb-2.5">
                {t.sections.technical}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {technicalEvents.slice(0, 3).map((ev) => (
                  <EventCard
                    key={ev.id}
                    event={ev}
                    lang={lang}
                    isRegistered={registeredEventIds.has(ev.id)}
                    isWaitlisted={waitlistedEventIds.has(ev.id)}
                    onSelectRegister={onSelectRegister}
                    onJoinWaitlist={onJoinWaitlist}
                  />
                ))}
              </div>
            </div>
          )}

          {(activeDiscipline === 'all' || activeDiscipline === 'cultural') && (
            <div className="space-y-5">
              <h2 className="font-display text-2xl font-bold text-[#0B1D3A] border-b border-slate-200 pb-2.5">
                {t.sections.cultural}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {culturalEvents.slice(0, 3).map((ev) => (
                  <EventCard
                    key={ev.id}
                    event={ev}
                    lang={lang}
                    isRegistered={registeredEventIds.has(ev.id)}
                    isWaitlisted={waitlistedEventIds.has(ev.id)}
                    onSelectRegister={onSelectRegister}
                    onJoinWaitlist={onJoinWaitlist}
                  />
                ))}
              </div>
            </div>
          )}

          {(activeDiscipline === 'all' || activeDiscipline === 'sports' || activeDiscipline === 'workshops') && (
            <div
              className={`grid grid-cols-1 ${
                activeDiscipline === 'all' ? 'lg:grid-cols-2' : ''
              } gap-10`}
            >
              {(activeDiscipline === 'all' || activeDiscipline === 'sports') && (
                <div className="space-y-5">
                  <h2 className="font-display text-2xl font-bold text-[#0B1D3A] border-b border-slate-200 pb-2.5">
                    {t.sections.sports}
                  </h2>
                  <div
                    className={`grid grid-cols-1 ${
                      activeDiscipline === 'sports' ? 'md:grid-cols-2 lg:grid-cols-3' : ''
                    } gap-6`}
                  >
                    {sportsEvents.slice(0, 3).map((ev) => (
                      <EventCard
                        key={ev.id}
                        event={ev}
                        lang={lang}
                        isRegistered={registeredEventIds.has(ev.id)}
                        isWaitlisted={waitlistedEventIds.has(ev.id)}
                        onSelectRegister={onSelectRegister}
                        onJoinWaitlist={onJoinWaitlist}
                      />
                    ))}
                  </div>
                </div>
              )}

              {(activeDiscipline === 'all' || activeDiscipline === 'workshops') && (
                <div className="space-y-5">
                  <h2 className="font-display text-2xl font-bold text-[#0B1D3A] border-b border-slate-200 pb-2.5">
                    {t.sections.workshops}
                  </h2>
                  <div
                    className={`grid grid-cols-1 ${
                      activeDiscipline === 'workshops' ? 'md:grid-cols-2 lg:grid-cols-3' : ''
                    } gap-6`}
                  >
                    {workshopEvents.slice(0, 3).map((ev) => (
                      <EventCard
                        key={ev.id}
                        event={ev}
                        lang={lang}
                        isRegistered={registeredEventIds.has(ev.id)}
                        isWaitlisted={waitlistedEventIds.has(ev.id)}
                        onSelectRegister={onSelectRegister}
                        onJoinWaitlist={onJoinWaitlist}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 6. College Announcements */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-5">
        <h2 className="font-display text-2xl font-bold text-[#0B1D3A] border-b border-slate-200 pb-2.5">
          {t.sections.announcements}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {announcements.length === 0 ? (
            <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">
              No announcements published yet.
            </div>
          ) : (
            announcements.map((ann) => (
              <div key={ann.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-2 hover:border-slate-300 transition-colors">
                <p className="text-xs font-mono text-[#B4690E] tabular-nums">{ann.published_at.slice(0, 10)}</p>
                <h3 className="font-display text-lg font-bold text-[#0B1D3A]">
                  {pickLocalized(lang, ann.title_en, ann.title_kn, ann.title_hi)}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {pickLocalized(lang, ann.body_en, ann.body_kn, ann.body_hi)}
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* 7. About AMC Campus Hub & Contact Information */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6">
        <div className="bg-[#0B1D3A] text-white rounded-2xl p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 space-y-4">
            <h2 className="font-display text-2xl sm:text-3xl font-bold">{t.sections.aboutTitle}</h2>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
              {t.sections.aboutDesc}
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('campus-map')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-2"
              >
                <MapPin className="w-3.5 h-3.5 text-[#F5C469]" />
                {t.nav.campusMap}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('verify-certificate')}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-2"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#F5C469]" />
                {t.hero.verifyCertBtn}
              </button>
            </div>
          </div>

          <div className="space-y-3 border-t lg:border-t-0 lg:border-l border-white/15 pt-6 lg:pt-0 lg:pl-8 text-sm">
            <h3 className="font-display text-lg font-bold text-[#F5C469]">{t.sections.contactTitle}</h3>
            <p className="text-slate-200">{t.sections.contactAddress}</p>
            <p className="text-slate-300 text-xs">{t.sections.contactHelp}</p>
            <a
              href="https://www.amcec.edu.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F5C469] hover:underline"
            >
              <Globe className="w-3.5 h-3.5" />
              {t.sections.contactWeb}: www.amcec.edu.in
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
