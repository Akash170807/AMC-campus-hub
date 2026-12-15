import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, ShieldCheck, Trash2, UserCheck } from 'lucide-react';
import { BrandMark } from '../components/BrandMark.tsx';
import {
  clearSavedAdminAccount,
  findSavedStudentAccount,
  getSavedAdminAccount,
  getSavedStudentAccounts,
  removeSavedStudentAccount,
  saveAdminAccount,
  saveStudentAccount,
  type SavedAdminAccount,
  type SavedStudentAccount,
} from '../lib/accountVault.ts';
import { apiFetch, setMemoryAuthToken } from '../lib/api.ts';
import { getDict, LANGUAGES, type LanguageCode } from '../i18n/index.ts';
import type { AppView, UserSession } from '../types.ts';

interface AuthPagesProps {
  mode: 'login' | 'signup' | 'admin-login';
  lang: LanguageCode;
  logoUrl?: string;
  onChangeLang: (lang: LanguageCode) => void;
  onNavigate: (view: AppView) => void;
  onAuthenticated: (user: UserSession) => void;
}

const DEPARTMENTS = ['CSE', 'ISE', 'AI & ML', 'ECE', 'EEE', 'ME', 'Civil'];

export const AuthPages: React.FC<AuthPagesProps> = ({
  mode,
  lang,
  logoUrl,
  onChangeLang,
  onNavigate,
  onAuthenticated,
}) => {
  const t = getDict(lang);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

  // Saved account info (persisted until the user explicitly erases)
  const [savedStudents, setSavedStudents] = useState<SavedStudentAccount[]>(() => getSavedStudentAccounts());
  const [confirmEraseStudentKey, setConfirmEraseStudentKey] = useState<string | null>(null);
  const [savedAdmin, setSavedAdmin] = useState<SavedAdminAccount | null>(() => getSavedAdminAccount());
  const [confirmEraseAdmin, setConfirmEraseAdmin] = useState(false);

  // Student Login state
  const [loginIdentifier, setLoginIdentifier] = useState(() => getSavedStudentAccounts()[0]?.email || '');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Forgot password state
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotUsn, setForgotUsn] = useState('');

  // Signup state
  const [fullName, setFullName] = useState('');
  const [usn, setUsn] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [year, setYear] = useState(3);
  const [section, setSection] = useState('A');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Admin state
  const [adminStatus, setAdminStatus] = useState<{ hasClaimedAdmin: boolean; hasEnvPasscode: boolean } | null>(null);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState(() => getSavedAdminAccount()?.email || '');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  useEffect(() => {
    setError('');
    setSuccessMsg('');
    setForgotMode(false);
    setConfirmEraseAdmin(false);
    setConfirmEraseStudentKey(null);

    const localStudents = getSavedStudentAccounts();
    setSavedStudents(localStudents);
    if (mode === 'login' && localStudents.length > 0) {
      setLoginIdentifier((prev) => prev || localStudents[0].email);
    }

    const localAdmin = getSavedAdminAccount();
    setSavedAdmin(localAdmin);
    if (mode === 'admin-login') {
      if (localAdmin) {
        setAdminEmail((prev) => prev || localAdmin.email);
      }
      setAdminStatus(null);
      apiFetch<{ hasClaimedAdmin: boolean; hasEnvPasscode: boolean }>('/api/auth/admin/status', {
        cache: 'no-store',
      })
        .then(setAdminStatus)
        .catch(() => setAdminStatus({ hasClaimedAdmin: Boolean(localAdmin), hasEnvPasscode: false }));
    }
  }, [mode]);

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

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const matchedSaved = findSavedStudentAccount(loginIdentifier);
      const res = await apiFetch<{
        user: UserSession;
        token: string;
        recoveryProfile?: Omit<SavedStudentAccount, 'saved_at'>;
      }>('/api/auth/student/login', {
        method: 'POST',
        body: JSON.stringify({
          email: loginIdentifier,
          password: loginPassword,
          preferred_lang: lang,
          recoveryProfile: matchedSaved || undefined,
        }),
      });
      if (res.recoveryProfile) {
        saveStudentAccount(res.recoveryProfile);
        setSavedStudents(getSavedStudentAccounts());
      }
      setMemoryAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/student/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: forgotEmail, usn: forgotUsn }),
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  const handleStudentSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{
        user: UserSession;
        token: string;
        recoveryProfile?: Omit<SavedStudentAccount, 'saved_at'>;
      }>('/api/auth/student/signup', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          usn,
          department,
          year,
          section,
          email,
          password,
          confirm_password: confirmPassword,
          preferred_lang: lang,
        }),
      });
      if (res.recoveryProfile) {
        saveStudentAccount(res.recoveryProfile);
        setSavedStudents(getSavedStudentAccounts());
      }
      setMemoryAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
    } finally {
      setLoading(false);
    }
  };

  const isAdminClaimFlow = Boolean(
    adminStatus && !adminStatus.hasClaimedAdmin && !adminStatus.hasEnvPasscode && !savedAdmin
  );

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = isAdminClaimFlow ? '/api/auth/admin/claim' : '/api/auth/admin/login';
      const canRecoverAdmin =
        savedAdmin && savedAdmin.email.toLowerCase() === adminEmail.trim().toLowerCase();
      const res = await apiFetch<{
        user: UserSession;
        token: string;
        recoveryProfile?: Omit<SavedAdminAccount, 'saved_at'>;
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(
          isAdminClaimFlow
            ? { full_name: adminName, email: adminEmail, password: adminPassword }
            : {
                email: adminEmail,
                password: adminPassword,
                recoveryProfile: canRecoverAdmin ? savedAdmin : undefined,
              }
        ),
      });
      if (res.recoveryProfile) {
        saveAdminAccount(res.recoveryProfile);
        setSavedAdmin(getSavedAdminAccount());
      }
      setAdminStatus({ hasClaimedAdmin: true, hasEnvPasscode: false });
      setMemoryAuthToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.errorGeneric);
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
              {mode === 'signup'
                ? t.auth.studentSignupTitle
                : mode === 'admin-login'
                ? isAdminClaimFlow
                  ? t.auth.adminClaimTitle
                  : t.auth.adminLoginTitle
                : forgotMode
                ? t.auth.forgotTitle
                : t.auth.studentLoginTitle}
            </h1>
          </div>
        </div>

        {/* Visible Language Selector on Login and Signup */}
        {LanguageSelectorBar}

        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700">
            {error}
          </div>
        )}
        {successMsg && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-800">
            {successMsg}
          </div>
        )}

        {/* STUDENT LOGIN / FORGOT PASSWORD */}
        {mode === 'login' && !forgotMode && (
          <form onSubmit={handleStudentLogin} className="space-y-4">
            {savedStudents.length > 0 && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B1D3A]">
                  <UserCheck className="w-3.5 h-3.5 text-[#D98A16]" />
                  <span>Saved Student Account{savedStudents.length > 1 ? 's' : ''}</span>
                </div>
                <div className="space-y-1.5">
                  {savedStudents.map((s) => {
                    const isSelected =
                      loginIdentifier.trim().toLowerCase() === s.email.toLowerCase() ||
                      loginIdentifier.trim().toUpperCase() === s.usn.toUpperCase();
                    const isConfirming = confirmEraseStudentKey === s.email;
                    return (
                      <div
                        key={s.email}
                        className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                          isSelected
                            ? 'bg-white border-[#0B1D3A]/40'
                            : 'bg-white/70 border-slate-200 hover:bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setLoginIdentifier(s.email);
                            setConfirmEraseStudentKey(null);
                          }}
                          className="text-left flex-1 min-w-0"
                        >
                          <p className="font-semibold text-[#0B1D3A] truncate">
                            {s.full_name} <span className="font-mono text-[11px] text-slate-500">({s.usn})</span>
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {s.department} · {s.email}
                          </p>
                        </button>
                        {isConfirming ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                removeSavedStudentAccount(s.email);
                                const next = getSavedStudentAccounts();
                                setSavedStudents(next);
                                setConfirmEraseStudentKey(null);
                                if (isSelected) {
                                  setLoginIdentifier(next[0]?.email || '');
                                  setLoginPassword('');
                                }
                              }}
                              className="px-2 py-1 text-[11px] font-semibold rounded bg-red-600 text-white hover:bg-red-700"
                            >
                              Erase
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmEraseStudentKey(null)}
                              className="px-2 py-1 text-[11px] font-semibold rounded border border-slate-300 text-slate-600 hover:bg-slate-100"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmEraseStudentKey(s.email)}
                            title="Erase saved student info from this device"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.auth.emailOrUsn}
              </label>
              <input
                type="text"
                required
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                placeholder="student@amcec.edu.in or 1AM24CS001"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1D3A]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.auth.password}
              </label>
              <div className="relative">
                <input
                  type={showLoginPassword ? 'text' : 'password'}
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full h-10 pl-3 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1D3A]"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  aria-label={showLoginPassword ? 'Hide password' : 'View password'}
                  title={showLoginPassword ? 'Hide password' : 'View password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0B1D3A]"
                >
                  {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setForgotMode(true)}
                className="font-semibold text-[#B4690E] hover:underline"
              >
                {t.auth.forgotPassword}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin-login')}
                className="font-semibold text-slate-600 hover:text-[#0B1D3A]"
              >
                {t.auth.switchToAdmin}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54] transition-colors"
            >
              {loading ? t.common.loading : t.auth.loginBtn}
            </button>

            <p className="text-center text-xs text-slate-600 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('signup')}
                className="font-semibold text-[#0B1D3A] hover:underline"
              >
                {t.auth.createAccount}
              </button>
            </p>
          </form>
        )}

        {mode === 'login' && forgotMode && (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">{t.auth.forgotDesc}</p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">{t.auth.email}</label>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">{t.auth.usn}</label>
              <input
                type="text"
                required
                value={forgotUsn}
                onChange={(e) => setForgotUsn(e.target.value.toUpperCase())}
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54]"
            >
              {loading ? t.common.loading : t.auth.submitReset}
            </button>
            <button
              type="button"
              onClick={() => setForgotMode(false)}
              className="w-full text-xs font-semibold text-slate-600 hover:underline"
            >
              {t.auth.backToLogin}
            </button>
          </form>
        )}

        {/* STUDENT SIGNUP */}
        {mode === 'signup' && (
          <form onSubmit={handleStudentSignup} className="space-y-4">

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

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">{t.auth.email}</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.auth.password}</label>
                <div className="relative">
                  <input
                    type={showSignupPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-10 pl-3 pr-10 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignupPassword((prev) => !prev)}
                    aria-label={showSignupPassword ? 'Hide password' : 'View password'}
                    title={showSignupPassword ? 'Hide password' : 'View password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0B1D3A]"
                  >
                    {showSignupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.auth.confirmPassword}
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full h-10 pl-3 pr-10 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'View confirm password'}
                    title={showConfirmPassword ? 'Hide confirm password' : 'View confirm password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0B1D3A]"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54] transition-colors"
            >
              {loading ? t.common.loading : t.auth.signupBtn}
            </button>

            <p className="text-center text-xs text-slate-600">
              {t.auth.alreadyHaveAccount}{' '}
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="font-semibold text-[#0B1D3A] hover:underline"
              >
                {t.auth.loginBtn}
              </button>
            </p>
          </form>
        )}

        {/* ADMIN LOGIN / FIRST-RUN CLAIM */}
        {mode === 'admin-login' && (
          adminStatus === null ? (
            <div className="py-8 text-center text-xs text-slate-500">{t.common.loading}</div>
          ) : (
            <form onSubmit={handleAdminAuth} className="space-y-4">
              {savedAdmin && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-[#D98A16] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#0B1D3A] truncate">
                        Saved Admin: {savedAdmin.full_name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{savedAdmin.email}</p>
                    </div>
                  </div>
                  {confirmEraseAdmin ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          clearSavedAdminAccount();
                          setSavedAdmin(null);
                          setAdminEmail('');
                          setAdminPassword('');
                          setConfirmEraseAdmin(false);
                        }}
                        className="px-2 py-1 text-[11px] font-semibold rounded bg-red-600 text-white hover:bg-red-700"
                      >
                        Erase
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmEraseAdmin(false)}
                        className="px-2 py-1 text-[11px] font-semibold rounded border border-slate-300 text-slate-600 hover:bg-slate-100"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmEraseAdmin(true)}
                      title="Erase saved admin info from this device"
                      className="px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 rounded inline-flex items-center gap-1 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Erase
                    </button>
                  )}
                </div>
              )}

              {isAdminClaimFlow && (
                <>
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    {t.auth.adminClaimDesc}
                  </p>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">{t.auth.fullName}</label>
                    <input
                      type="text"
                      required
                      value={adminName}
                      onChange={(e) => setAdminName(e.target.value)}
                      placeholder="Dr. Event Coordinator"
                      className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.auth.email}</label>
                <input
                  type="email"
                  required={!adminStatus.hasEnvPasscode}
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@amcec.edu.in"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">{t.auth.password}</label>
                <div className="relative">
                  <input
                    type={showAdminPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    placeholder={isAdminClaimFlow ? 'Minimum 6 characters' : ''}
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    className="w-full h-10 pl-3 pr-10 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword((prev) => !prev)}
                    aria-label={showAdminPassword ? 'Hide password' : 'View password'}
                    title={showAdminPassword ? 'Hide password' : 'View password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0B1D3A]"
                  >
                    {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54]"
              >
                {loading
                  ? t.common.loading
                  : isAdminClaimFlow
                  ? t.auth.adminClaimTitle
                  : t.auth.loginBtn}
              </button>

              <p className="text-center text-xs">
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="font-semibold text-slate-600 hover:underline"
                >
                  {t.auth.switchToStudent}
                </button>
              </p>
            </form>
          )
        )}
      </div>
    </div>
  );
};
