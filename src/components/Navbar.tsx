import React, { useState } from 'react';
import { Bell, Menu, X } from 'lucide-react';
import { BrandMark } from './BrandMark.tsx';
import { getDict, LANGUAGES, type LanguageCode } from '../i18n/index.ts';
import type { AppView, UserSession } from '../types.ts';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  lang: LanguageCode;
  onChangeLang: (lang: LanguageCode) => void;
  user: UserSession | null;
  unreadNotifications: number;
  logoUrl?: string;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  lang,
  onChangeLang,
  user,
  unreadNotifications,
  logoUrl,
  onLogout,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = getDict(lang);

  const navLinks: Array<{ view: AppView; label: string }> = [
    { view: 'home', label: t.nav.home },
    { view: 'explore', label: t.nav.explore },
    { view: 'calendar', label: t.nav.calendar },
    { view: 'campus-map', label: t.nav.campusMap },
    { view: 'about', label: t.nav.about },
  ];

  const handleNav = (v: AppView) => {
    onNavigate(v);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 no-print">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D98A16] rounded-md"
        >
          <BrandMark logoUrl={logoUrl} size="sm" />
          <span className="font-display text-lg font-bold tracking-tight text-[#0B1D3A] whitespace-nowrap">
            {t.brandName}
          </span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600">
          {navLinks.map((item) => (
            <button
              key={item.view}
              type="button"
              onClick={() => handleNav(item.view)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                currentView === item.view
                  ? 'border-[#D98A16] text-[#0B1D3A] font-semibold'
                  : 'border-transparent hover:text-[#0B1D3A]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Zone 3: Language + Primary action */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          <label htmlFor="nav-lang-select" className="sr-only">
            {t.selectLanguage}
          </label>
          <select
            id="nav-lang-select"
            value={lang}
            onChange={(e) => onChangeLang(e.target.value as LanguageCode)}
            className="h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg text-[#0B1D3A] focus-visible:outline-2 focus-visible:outline-[#D98A16] cursor-pointer"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.nativeLabel}
              </option>
            ))}
          </select>

          {user ? (
            <div className="flex items-center gap-2">
              {user.role === 'student' && (
                <button
                  type="button"
                  onClick={() => handleNav('student-dashboard')}
                  aria-label={t.student.notifications}
                  className="relative h-9 w-9 flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D98A16] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unreadNotifications}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleNav(user.role === 'admin' ? 'admin-dashboard' : 'student-dashboard')}
                className="h-9 px-3.5 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54] whitespace-nowrap shrink-0"
              >
                {user.role === 'admin' ? t.nav.adminConsole : t.nav.dashboard}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="h-9 px-3 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                {t.nav.logout}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNav('login')}
                className="h-9 px-3.5 text-xs font-semibold text-[#0B1D3A] hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0"
              >
                {t.nav.login}
              </button>
              <button
                type="button"
                onClick={() => handleNav('signup')}
                className="h-9 px-4 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54] whitespace-nowrap shrink-0"
              >
                {t.nav.signup}
              </button>
            </div>
          )}
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle Menu"
          className="lg:hidden h-10 w-10 flex items-center justify-center rounded-lg border border-slate-200 text-[#0B1D3A]"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
          <div className="flex flex-wrap gap-2 pb-2 border-b border-slate-100">
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => onChangeLang(l.code)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border ${
                  lang === l.code
                    ? 'bg-[#0B1D3A] text-white border-[#0B1D3A]'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                {l.nativeLabel}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-1">
            {navLinks.map((item) => (
              <button
                key={item.view}
                type="button"
                onClick={() => handleNav(item.view)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  currentView === item.view ? 'bg-slate-100 text-[#0B1D3A] font-semibold' : 'text-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => handleNav(user.role === 'admin' ? 'admin-dashboard' : 'student-dashboard')}
                  className="flex-1 py-2.5 px-4 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white"
                >
                  {user.role === 'admin' ? t.nav.adminConsole : t.nav.dashboard}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    setMobileOpen(false);
                  }}
                  className="py-2.5 px-4 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700"
                >
                  {t.nav.logout}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('login')}
                  className="flex-1 py-2.5 px-4 text-xs font-semibold rounded-lg border border-slate-300 text-[#0B1D3A]"
                >
                  {t.nav.login}
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('signup')}
                  className="flex-1 py-2.5 px-4 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white"
                >
                  {t.nav.signup}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
