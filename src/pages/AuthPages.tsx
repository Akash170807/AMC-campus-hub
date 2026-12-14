import React, { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { BrandMark } from '../components/BrandMark.tsx';
import {
  adminClaim,
  adminLogin,
  fetchAdminStatus,
  formatReadableError,
  studentForgotPassword,
  studentLogin,
  studentSignup,
} from '../lib/api.ts';
import { getDict, LANGUAGES, type LanguageCode } from '../i18n/index.ts';
import type { AppView, UserSession } from '../types.ts';

interface AuthPagesProps {
  mode: 'login' | 'signup' | 'admin-login';
  lang: LanguageCode;
  logoUrl?: string;
  hasClaimedAdmin: boolean;
  onChangeLang: (lang: LanguageCode) => void;
  onNavigate: (view: AppView) => void;
  onAuthenticated: (user: UserSession) => void | Promise<void>;
  onAdminClaimed?: () => void;
}

const DEPARTMENTS = ['CSE', 'ISE', 'AI & ML', 'ECE', 'EEE', 'ME', 'Civil'];

export const AuthPages: React.FC<AuthPagesProps> = ({
  mode,
  lang,
  logoUrl,
  hasClaimedAdmin: initialHasClaimedAdmin,
  onChangeLang,
  onNavigate,
  onAuthenticated,
  onAdminClaimed,
}) => {
  const t = getDict(lang);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

  // Student Login state
  const [loginUsn, setLoginUsn] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Forgot Password state
  const [resetUsn, setResetUsn] = useState('');
  const [resetEmail, setResetEmail] = useState('');

  // Student Signup state
  const [fullName, setFullName] = useState('');
  const [usn, setUsn] = useState('');
  const [department, setDepartment] = useState('CSE');
  const [year, setYear] = useState(3);
  const [section, setSection] = useState('A');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);

  // Admin Login / First-time Claim state
  const [hasClaimedAdmin, setHasClaimedAdmin] = useState(initialHasClaimedAdmin);
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);

  useEffect(() => {
    setHasClaimedAdmin(initialHasClaimedAdmin);
  }, [initialHasClaimedAdmin]);

  useEffect(() => {
    setError('');
    setSuccessMsg('');
    if (mode !== 'login') {
      setForgotMode(false);
    }
    if (mode === 'admin-login') {
      void fetchAdminStatus()
        .then((res) => setHasClaimedAdmin(res.hasClaimedAdmin))
        .catch(() => {});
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

  const handleStudentLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const session = await studentLogin({
        usn: loginUsn.trim().toUpperCase(),
        password: loginPassword,
        preferred_lang: lang,
      });
      await onAuthenticated(session);
    } catch (err) {
      setError(formatReadableError(err, t.common.errorGeneric));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const message = await studentForgotPassword({
        usn: resetUsn.trim().toUpperCase(),
        email: resetEmail.trim().toLowerCase(),
      });
      setSuccessMsg(message);
    } catch (err) {
      setError(formatReadableError(err, t.common.errorGeneric));
    } finally {
      setLoading(false);
    }
  };

  const handleStudentSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const session = await studentSignup({
        full_name: fullName.trim(),
        usn: usn.trim().toUpperCase(),
        department,
        year,
        section,
        email: email.trim().toLowerCase(),
        password,
        confirm_password: confirmPassword,
        preferred_lang: lang,
      });
      await onAuthenticated(session);
    } catch (err) {
      setError(formatReadableError(err, t.common.errorGeneric));
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!hasClaimedAdmin) {
      if (adminPassword.length < 6) {
        setError('Administrator password must be at least 6 characters.');
        return;
      }
      if (adminPassword !== adminConfirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }
    setLoading(true);
    try {
      if (!hasClaimedAdmin) {
        const session = await adminClaim({
          full_name: adminFullName.trim(),
          email: adminEmail.trim().toLowerCase(),
          password: adminPassword,
          confirm_password: adminConfirmPassword,
        });
        setHasClaimedAdmin(true);
        onAdminClaimed?.();
        await onAuthenticated(session);
      } else {
        const session = await adminLogin({
          email: adminEmail.trim().toLowerCase(),
          password: adminPassword,
        });
        await onAuthenticated(session);
      }
    } catch (err) {
      setError(formatReadableError(err, t.common.errorGeneric));
    } finally {
      setLoading(false);
    }
  };

  const headerTitle =
    mode === 'admin-login'
      ? hasClaimedAdmin
        ? t.auth.adminLoginTitle
        : t.auth.adminClaimTitle
      : mode === 'signup'
      ? t.auth.studentSignupTitle
      : forgotMode
      ? t.auth.forgotTitle
      : t.auth.studentLoginTitle;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F6F8FB] py-10 px-4 flex items-center justify-center">
      <div className="w-full max-w-lg bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        {/* College Brand Header */}
        <div className="flex items-center gap-3.5 pb-4 border-b border-slate-100">
          <BrandMark logoUrl={logoUrl} size="lg" />
          <div>
            <p className="text-xs font-semibold text-[#B4690E]">{t.collegeName}</p>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0B1D3A]">{headerTitle}</h1>
          </div>
        </div>

        {/* Visible Language Selector */}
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

        {/* STUDENT LOGIN (USN + PASSWORD) */}
        {mode === 'login' && !forgotMode && (
          <form onSubmit={handleStudentLoginSubmit} className="space-y-4">
            <div>
              <label htmlFor="student-login-usn" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.auth.usn}
              </label>
              <input
                id="student-login-usn"
                type="text"
                required
                autoComplete="username"
                value={loginUsn}
                onChange={(e) => setLoginUsn(e.target.value.toUpperCase())}
                placeholder="1AM24CS045"
                className="w-full h-11 px-3.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1D3A]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="student-login-password" className="block text-xs font-semibold text-slate-700">
                  {t.auth.password}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setSuccessMsg('');
                    setResetUsn(loginUsn);
                    setForgotMode(true);
                  }}
                  className="text-xs font-semibold text-[#B4690E] hover:underline"
                >
                  {t.auth.forgotPassword}
                </button>
              </div>
              <div className="relative">
                <input
                  id="student-login-password"
                  type={showLoginPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full h-11 pl-3.5 pr-10 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1D3A]"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPass((v) => !v)}
                  aria-label={showLoginPass ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0B1D3A]"
                >
                  {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <LogIn className="w-4 h-4 text-[#F5C469]" />
              {loading ? t.common.loading : t.auth.loginBtn}
            </button>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onNavigate('signup')}
                className="font-semibold text-[#0B1D3A] hover:underline"
              >
                {t.auth.createAccount}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin-login')}
                className="font-semibold text-slate-600 hover:text-[#0B1D3A]"
              >
                {t.auth.switchToAdmin}
              </button>
            </div>
          </form>
        )}

        {/* STUDENT FORGOT PASSWORD REQUEST */}
        {mode === 'login' && forgotMode && (
          <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-600 leading-relaxed flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 text-[#D98A16] shrink-0 mt-0.5" />
              <span>{t.auth.forgotDesc}</span>
            </div>

            <div>
              <label htmlFor="reset-usn" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.auth.usn}
              </label>
              <input
                id="reset-usn"
                type="text"
                required
                value={resetUsn}
                onChange={(e) => setResetUsn(e.target.value.toUpperCase())}
                placeholder="1AM24CS045"
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1D3A]"
              />
            </div>

            <div>
              <label htmlFor="reset-email" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.auth.email}
              </label>
              <input
                id="reset-email"
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="student@amceducation.in"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1D3A]"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54] transition-colors disabled:opacity-60"
            >
              {loading ? t.common.loading : t.auth.submitReset}
            </button>

            <button
              type="button"
              onClick={() => {
                setError('');
                setSuccessMsg('');
                setForgotMode(false);
              }}
              className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-[#0B1D3A] inline-flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t.auth.backToLogin}
            </button>
          </form>
        )}

        {/* STUDENT REGISTRATION */}
        {mode === 'signup' && (
          <form onSubmit={handleStudentSignupSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="signup-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.auth.fullName}
                </label>
                <input
                  id="signup-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="signup-usn" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.auth.usn}
                </label>
                <input
                  id="signup-usn"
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
                <label htmlFor="signup-dept" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.auth.department}
                </label>
                <select
                  id="signup-dept"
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
                <label htmlFor="signup-year" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.auth.year}
                </label>
                <select
                  id="signup-year"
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
                <label htmlFor="signup-section" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.auth.section}
                </label>
                <select
                  id="signup-section"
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
              <label htmlFor="signup-email" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.auth.email}
              </label>
              <input
                id="signup-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@amceducation.in"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="signup-password" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.auth.password}
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    type={showSignupPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-10 pl-3 pr-9 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignupPass((v) => !v)}
                    aria-label={showSignupPass ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0B1D3A]"
                  >
                    {showSignupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="signup-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.auth.confirmPassword}
                </label>
                <input
                  id="signup-confirm-password"
                  type={showSignupPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <UserPlus className="w-4 h-4 text-[#F5C469]" />
              {loading ? t.common.loading : t.auth.signupBtn}
            </button>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="font-semibold text-[#0B1D3A] hover:underline"
              >
                {t.auth.alreadyHaveAccount}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin-login')}
                className="font-semibold text-slate-600 hover:text-[#0B1D3A]"
              >
                {t.auth.switchToAdmin}
              </button>
            </div>
          </form>
        )}

        {/* ADMINISTRATOR LOGIN OR FIRST-TIME ADMIN CLAIM */}
        {mode === 'admin-login' && (
          <form onSubmit={handleAdminSubmit} className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-1.5 text-xs text-slate-600">
              <div className="flex items-center gap-2 font-semibold text-[#0B1D3A]">
                <ShieldCheck className="w-4 h-4 text-[#D98A16]" />
                <span>
                  {hasClaimedAdmin ? 'Authorized Campus Administrator Access' : t.auth.adminClaimTitle}
                </span>
              </div>
              <p className="leading-relaxed">
                {hasClaimedAdmin
                  ? 'Sign in with your administrator email and password to manage events, student accounts, QR attendance, venues, and certificates.'
                  : t.auth.adminClaimDesc}
              </p>
            </div>

            {!hasClaimedAdmin && (
              <div>
                <label htmlFor="admin-claim-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.auth.fullName}
                </label>
                <input
                  id="admin-claim-name"
                  type="text"
                  required
                  value={adminFullName}
                  onChange={(e) => setAdminFullName(e.target.value)}
                  placeholder="Campus Event Coordinator"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.auth.email}
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                placeholder="admin@amceducation.in"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.auth.password}
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showAdminPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={hasClaimedAdmin ? 'current-password' : 'new-password'}
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="w-full h-10 pl-3 pr-10 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setShowAdminPass((v) => !v)}
                  aria-label={showAdminPass ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0B1D3A]"
                >
                  {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {!hasClaimedAdmin && (
              <div>
                <label htmlFor="admin-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.auth.confirmPassword}
                </label>
                <input
                  id="admin-confirm-password"
                  type={showAdminPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={adminConfirmPassword}
                  onChange={(e) => setAdminConfirmPassword(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4 text-[#F5C469]" />
              {loading
                ? t.common.loading
                : hasClaimedAdmin
                ? t.auth.loginBtn
                : t.auth.adminClaimTitle}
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
          </form>
        )}
      </div>
    </div>
  );
};
