import React, { useEffect, useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { LogIn, ShieldCheck, UserCheck } from 'lucide-react';
import { BrandMark } from '../components/BrandMark.tsx';
import {
  ensureAdminSeedDefaults,
  getStudentSession,
  resolveAdminSession,
  upsertStudentProfile,
} from '../lib/campusFirestore.ts';
import { auth, formatReadableError, googleProvider } from '../lib/firebase.ts';
import { getDict, LANGUAGES, type LanguageCode } from '../i18n/index.ts';
import type { AppView, UserSession } from '../types.ts';

interface AuthPagesProps {
  mode: 'login' | 'signup' | 'admin-login';
  lang: LanguageCode;
  logoUrl?: string;
  firebaseUser: User | null;
  onChangeLang: (lang: LanguageCode) => void;
  onNavigate: (view: AppView) => void;
  onAuthenticated: (user: UserSession) => void | Promise<void>;
}

const DEPARTMENTS = ['CSE', 'ISE', 'AI & ML', 'ECE', 'EEE', 'ME', 'Civil'];

export const AuthPages: React.FC<AuthPagesProps> = ({
  mode,
  lang,
  logoUrl,
  firebaseUser,
  onChangeLang,
  onNavigate,
  onAuthenticated,
}) => {
  const t = getDict(lang);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Student first-time profile setup (when Google user has no /users/{uid} doc yet)
  const [needsProfileSetup, setNeedsProfileSetup] = useState(false);
  const [activeFbUser, setActiveFbUser] = useState<User | null>(firebaseUser);
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [usn, setUsn] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [year, setYear] = useState(3);
  const [section, setSection] = useState('A');

  useEffect(() => {
    setError('');
    setActiveFbUser(firebaseUser);
    if (firebaseUser?.displayName) {
      setFullName((prev) => prev || firebaseUser.displayName || '');
    }
    if (mode === 'admin-login') {
      setNeedsProfileSetup(false);
    }
  }, [mode, firebaseUser]);

  const LanguageSelectorBar = (
    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-semibold text-slate-600">{t.selectLanguage}:</span>
      <div className="flex items-center gap-1.5">
        {LANGUAGES.map((l) => (
          <button
            key={l.code}
            type="button"
            onClick={() => onChangeLang(l.code)}
            className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
              lang === l.code
                ? 'bg-[#0B1D3A] text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            {l.nativeLabel}
          </button>
        ))}
      </div>
    </div>
  );

  const handleStudentGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const fbUser = cred.user;
      setActiveFbUser(fbUser);
      setFullName(fbUser.displayName || '');

      const existing = await getStudentSession(fbUser);
      if (existing) {
        if (existing.is_active === false) {
          await signOut(auth);
          setError('Your student account is currently deactivated. Please contact the campus administrator.');
          return;
        }
        await onAuthenticated(existing);
        return;
      }

      // First-time student: show 1-time academic profile form (saved permanently across devices)
      setNeedsProfileSetup(true);
    } catch (err) {
      setError(formatReadableError(err, t.common.errorGeneric));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveStudentProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUser = activeFbUser || auth.currentUser;
    if (!targetUser) {
      setError('Please sign in with Google first.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const session = await upsertStudentProfile(targetUser, {
        full_name: fullName,
        usn,
        department,
        year,
        section,
        preferred_lang: lang,
      });
      setNeedsProfileSetup(false);
      await onAuthenticated(session);
    } catch (err) {
      setError(formatReadableError(err, t.common.errorGeneric));
    } finally {
      setLoading(false);
    }
  };

  const handleAdminGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const fbUser = cred.user;
      const adminSession = await resolveAdminSession(fbUser);
      if (!adminSession) {
        await signOut(auth);
        setError(
          `The account ${fbUser.email || ''} is not authorized as an Administrator. Please sign in with the authorized Administrator Google account.`
        );
        return;
      }
      await ensureAdminSeedDefaults();
      await onAuthenticated(adminSession);
    } catch (err) {
      setError(formatReadableError(err, t.common.errorGeneric));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F6F8FB] py-10 px-4 flex items-center justify-center">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        {/* College Brand Header */}
        <div className="flex items-center gap-3.5 pb-4 border-b border-slate-100">
          <BrandMark logoUrl={logoUrl} size="lg" />
          <div>
            <p className="text-xs font-semibold text-[#B4690E]">{t.collegeName}</p>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B1D3A]">
              {mode === 'admin-login'
                ? t.auth.adminLoginTitle
                : needsProfileSetup
                ? 'Complete Student Profile'
                : mode === 'signup'
                ? t.auth.studentSignupTitle
                : t.auth.studentLoginTitle}
            </h1>
          </div>
        </div>

        {/* Visible Language Selector */}
        {LanguageSelectorBar}

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700">
            {error}
          </div>
        )}

        {/* STUDENT SIGN-IN / PROFILE SETUP */}
        {(mode === 'login' || mode === 'signup') && !needsProfileSetup && (
          <div className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2 font-semibold text-[#0B1D3A]">
                <UserCheck className="w-4 h-4 text-[#D98A16]" />
                <span>Saved Across Every Device</span>
              </div>
              <p className="leading-relaxed">
                Sign in with your Google account. Once your academic details (Name, USN, Department, Year, Section)
                are saved, they stay linked to your account across every device and session until you choose to erase them.
              </p>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleStudentGoogleSignIn}
              className="w-full h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <LogIn className="w-4 h-4 text-[#F5C469]" />
              {loading ? t.common.loading : 'Continue with Google'}
            </button>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onNavigate(mode === 'login' ? 'signup' : 'login')}
                className="font-semibold text-[#0B1D3A] hover:underline"
              >
                {mode === 'login' ? t.auth.createAccount : t.auth.alreadyHaveAccount}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin-login')}
                className="font-semibold text-slate-600 hover:text-[#0B1D3A]"
              >
                {t.auth.switchToAdmin}
              </button>
            </div>
          </div>
        )}

        {(mode === 'login' || mode === 'signup') && needsProfileSetup && activeFbUser && (
          <form onSubmit={handleSaveStudentProfile} className="space-y-4">
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Signed in as <strong>{activeFbUser.email}</strong>. Enter your academic details once—they will remain saved on all devices.
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.auth.fullName}</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.auth.usn}</label>
                <input
                  type="text"
                  required
                  value={usn}
                  onChange={(e) => setUsn(e.target.value.toUpperCase())}
                  placeholder="1AM24CS045"
                  className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.auth.department}</label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full h-10 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.auth.year}</label>
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="w-full h-10 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {[1, 2, 3, 4].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.auth.section}</label>
                <select
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  className="w-full h-10 px-2.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {['A', 'B', 'C', 'D'].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={loading}
                className="flex-1 h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54] transition-colors disabled:opacity-60"
              >
                {loading ? t.common.loading : 'Save Profile & Continue'}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await signOut(auth).catch(() => {});
                  setNeedsProfileSetup(false);
                  setActiveFbUser(null);
                }}
                className="h-11 px-4 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Switch Account
              </button>
            </div>
          </form>
        )}

        {/* ADMIN LOGIN */}
        {mode === 'admin-login' && (
          <div className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2 font-semibold text-[#0B1D3A]">
                <ShieldCheck className="w-4 h-4 text-[#D98A16]" />
                <span>Authorized Campus Administrator Access</span>
              </div>
              <p className="leading-relaxed">
                Sign in with your authorized Administrator Google account. All venues, events, campus logo,
                registrations, and attendance records sync directly to the cloud across every device.
              </p>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={handleAdminGoogleSignIn}
              className="w-full h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4 text-[#F5C469]" />
              {loading ? t.common.loading : 'Sign in with Google (Administrator)'}
            </button>

            <p className="text-center text-xs pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="font-semibold text-slate-600 hover:underline"
              >
                {t.auth.switchToStudent}
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
