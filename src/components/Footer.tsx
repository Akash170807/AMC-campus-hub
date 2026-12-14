import React from 'react';
import { getDict, type LanguageCode } from '../i18n/index.ts';
import type { AppView } from '../types.ts';

interface FooterProps {
  lang: LanguageCode;
  onNavigate: (v: AppView) => void;
}

export const Footer: React.FC<FooterProps> = ({ lang, onNavigate }) => {
  const t = getDict(lang);
  return (
    <footer className="bg-white border-t border-slate-200 mt-auto no-print">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-1">
          <p className="font-display text-sm font-bold text-[#0B1D3A]">
            {t.brandName} · {t.collegeName}
          </p>
          <p className="text-xs text-slate-500">{t.tagline}</p>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600">
          <button type="button" onClick={() => onNavigate('explore')} className="hover:text-[#0B1D3A]">
            {t.nav.explore}
          </button>
          <button type="button" onClick={() => onNavigate('calendar')} className="hover:text-[#0B1D3A]">
            {t.nav.calendar}
          </button>
          <button type="button" onClick={() => onNavigate('campus-map')} className="hover:text-[#0B1D3A]">
            {t.nav.campusMap}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('verify-certificate')}
            className="hover:text-[#0B1D3A]"
          >
            {t.hero.verifyCertBtn}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('java-blueprint')}
            className="hover:text-[#0B1D3A]"
          >
            {t.sections.javaBlueprintLink}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin-login')}
            className="hover:text-[#0B1D3A]"
          >
            {t.auth.switchToAdmin}
          </button>
        </div>
      </div>
    </footer>
  );
};
