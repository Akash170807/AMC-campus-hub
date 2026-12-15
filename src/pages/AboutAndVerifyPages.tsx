import React, { useState } from 'react';
import { CheckCircle2, Globe, Search, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { getDict, pickLocalized, type LanguageCode } from '../i18n/index.ts';
import type { AppView } from '../types.ts';

export const VerifyCertificatePage: React.FC<{ lang: LanguageCode }> = ({ lang }) => {
  const t = getDict(lang);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Record<string, string> | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    if (!code.trim()) return;
    setLoading(true);
    try {
      const data = await apiFetch<{ valid: boolean; certificate: Record<string, string> }>(
        `/api/public/certificates/verify/${encodeURIComponent(code.trim())}`
      );
      setResult(data.certificate);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-7 h-7 text-[#D98A16]" />
          <div>
            <h1 className="font-display text-2xl font-bold text-[#0B1D3A]">{t.certificate.verifyTitle}</h1>
            <p className="text-sm text-slate-600">{t.certificate.verifySubtitle}</p>
          </div>
        </div>

        <form onSubmit={handleVerify} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t.certificate.verifyPlaceholder}
            className="flex-1 h-11 px-3.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1D3A]"
          />
          <button
            type="submit"
            disabled={loading}
            className="h-11 px-5 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54] inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            {loading ? t.common.loading : t.certificate.verifyBtn}
          </button>
        </form>

        {error && (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
        )}

        {result && (
          <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
            <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
              <CheckCircle2 className="w-5 h-5" />
              {t.certificate.validMsg}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm pt-2 border-t border-emerald-200">
              <div>
                <p className="text-xs text-emerald-700">{t.ticket.studentName}</p>
                <p className="font-bold text-[#0B1D3A]">{result.student_name}</p>
              </div>
              <div>
                <p className="text-xs text-emerald-700">{t.ticket.usn}</p>
                <p className="font-mono font-bold text-[#0B1D3A]">{result.usn}</p>
              </div>
              <div>
                <p className="text-xs text-emerald-700">{t.ticket.eventName}</p>
                <p className="font-semibold text-[#0B1D3A]">
                  {pickLocalized(lang, result.title_en, result.title_kn, result.title_hi)}
                </p>
              </div>
              <div>
                <p className="text-xs text-emerald-700">{t.certificate.certId}</p>
                <p className="font-mono font-semibold text-[#0B1D3A]">{result.certificate_code}</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const AboutPage: React.FC<{ lang: LanguageCode; onNavigate: (v: AppView) => void }> = ({
  lang,
  onNavigate,
}) => {
  const t = getDict(lang);
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
        <p className="text-xs font-semibold text-[#B4690E]">{t.collegeName}</p>
        <h1 className="font-display text-3xl font-bold text-[#0B1D3A]">{t.sections.aboutTitle}</h1>
        <p className="text-base text-slate-700 leading-relaxed">{t.sections.aboutDesc}</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
        <h2 className="font-display text-xl font-bold text-[#0B1D3A]">{t.sections.contactTitle}</h2>
        <p className="text-sm text-slate-700">{t.sections.contactAddress}</p>
        <div className="flex flex-wrap gap-4 pt-2">
          <a
            href="https://www.amcec.edu.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white"
          >
            <Globe className="w-4 h-4" />
            {t.sections.contactWeb}
          </a>
          <button
            type="button"
            onClick={() => onNavigate('java-blueprint')}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-[#0B1D3A] hover:bg-slate-50"
          >
            {t.sections.javaBlueprintLink}
          </button>
        </div>
      </div>
    </div>
  );
};
