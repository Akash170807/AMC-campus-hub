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
  studentResetPassword,
  studentSignup,
} from '../lib/api.ts';
import { getDict, LANGUAGES, type LanguageCode } from '../i18n/index.ts';
import type { AppView, UserSession } from '../types.ts';

interface AuthPagesProps {
  mode: 'login' | 'signup' | 'admin-login';
  lang: LanguageCode;
  logoUrl?: string;
  hasClaimedAdmin: boolean;
  initialResetToken?: string;
  authNotice?: { usn?: string; message: string } | null;
  onClearAuthNotice?: () => void;
  onSignupSuccess?: (usn: string, message: string) => void;
  onChangeLang: (lang: LanguageCode) => void;
  onNavigate: (view: AppView) => void;
  onAuthenticated: (user: UserSession) => void | Promise<void>;
  onAdminClaimed?: () => void;
}

const DEPARTMENTS = ['CSE', 'ISE', 'AI & ML', 'ECE', 'EEE', 'ME', 'Civil'];

function validateStrongPasswordClient(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.';
  }
  return null;
}

export const AuthPages: React.FC<AuthPagesProps> = ({
  mode,
  lang,
  logoUrl,
  hasClaimedAdmin: initialHasClaimedAdmin,
  initialResetToken = '',
  authNotice = null,
  onClearAuthNotice,
  onSignupSuccess,
  onChangeLang,
  onNavigate,
  onAuthenticated,
  onAdminClaimed,
}) => {
  const t = getDict(lang);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(Boolean(initialResetToken));
  const [resetTokenMode, setResetTokenMode] = useState(Boolean(initialResetToken));

  // Student Login state
  const [loginUsn, setLoginUsn] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Forgot & Reset Password state
  const [resetUsn, setResetUsn] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetPass, setShowResetPass] = useState(false);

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
    if (initialResetToken) {
      setForgotMode(true);
      setResetTokenMode(true);
      setResetToken(initialResetToken);
    }
  }, [initialResetToken]);

  useEffect(() => {
    if (mode === 'login' && authNotice?.message) {
      setSuccessMsg(authNotice.message);
      if (authNotice.usn) {
        setLoginUsn(authNotice.usn);
      }
      onClearAuthNotice?.();
    }
  }, [mode, authNotice, onClearAuthNotice]);

  useEffect(() => {
    setError('');
    if (mode !== 'login') {
      setSuccessMsg('');
      setForgotMode(false);
      setResetTokenMode(false);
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
        remember_me: rememberMe,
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
      const res = await studentForgotPassword({
        usn: resetUsn.trim().toUpperCase(),
        email: resetEmail.trim().toLowerCase(),
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setError(formatReadableError(err, t.common.errorGeneric));
    } finally {
      setLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    const passError = validateStrongPasswordClient(resetNewPassword);
    if (passError) {
      setError(passError);
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const message = await studentResetPassword({
        token: resetToken.trim(),
        new_password: resetNewPassword,
        confirm_password: resetConfirmPassword,
      });
      setResetToken('');
      setResetNewPassword('');
      setResetConfirmPassword('');
      setResetTokenMode(false);
      setForgotMode(false);
      setSuccessMsg(message);
      if (typeof window !== 'undefined' && window.location.search.includes('reset_token=')) {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete('reset_token');
        window.history.replaceState({}, '', nextUrl.toString());
      }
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

    const cleanName = fullName.trim();
    const cleanUsn = usn.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[A-Z0-9]{6,15}$/.test(cleanUsn)) {
      setError('Enter a valid alphanumeric USN (6 to 15 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    const passError = validateStrongPasswordClient(password);
    if (passError) {
      setError(passError);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await studentSignup({
        full_name: cleanName,
        usn: cleanUsn,
        department,
        year,
        section,
        email: cleanEmail,
        password,
        confirm_password: confirmPassword,
        preferred_lang: lang,
      });
      setPassword('');
      setConfirmPassword('');
      if (onSignupSuccess) {
        onSignupSuccess(res.usn, res.message);
      } else {
        setLoginUsn(res.usn);
        setSuccessMsg(res.message);
        onNavigate('login');
      }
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
      const passError = validateStrongPasswordClient(adminPassword);
      if (passError) {
        setError(passError);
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
      ? resetTokenMode
        ? t.auth.resetPasswordTitle
        : t.auth.forgotTitle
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

        {/* STUDENT LOGIN (USN + PASSWORD + REMEMBER ME) */}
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
                    setResetTokenMode(false);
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

            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                id="student-remember-me"
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#0B1D3A] focus:ring-[#0B1D3A]"
              />
              <span>{t.auth.rememberMe}</span>
            </label>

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
        {mode === 'login' && forgotMode && !resetTokenMode && (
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

            <div className="flex flex-col items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setSuccessMsg('');
                  setResetTokenMode(true);
                }}
                className="text-xs font-semibold text-[#B4690E] hover:underline"
              >
                {t.auth.haveResetToken}
              </button>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setSuccessMsg('');
                  setForgotMode(false);
                }}
                className="w-full py-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B1D3A] inline-flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {t.auth.backToLogin}
              </button>
            </div>
          </form>
        )}

        {/* STUDENT RESET PASSWORD VIA TIME-LIMITED TOKEN */}
        {mode === 'login' && forgotMode && resetTokenMode && (
          <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-600 leading-relaxed flex items-start gap-2.5">
              <KeyRound className="w-4 h-4 text-[#D98A16] shrink-0 mt-0.5" />
              <span>{t.auth.resetPasswordDesc}</span>
            </div>

            <div>
              <label htmlFor="reset-token-input" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.auth.resetTokenLabel}
              </label>
              <input
                id="reset-token-input"
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Paste verification token"
                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1D3A]"
              />
            </div>

            <div>
              <label htmlFor="reset-new-password" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.auth.newPassword}
              </label>
              <div className="relative">
                <input
                  id="reset-new-password"
                  type={showResetPass ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={resetNewPassword}
                  onChange={(e) => setResetNewPassword(e.target.value)}
                  className="w-full h-10 pl-3 pr-9 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPass((v) => !v)}
                  aria-label={showResetPass ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0B1D3A]"
                >
                  {showResetPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">{t.auth.strongPasswordHint}</p>
            </div>

            <div>
              <label htmlFor="reset-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1">
                {t.auth.confirmPassword}
              </label>
              <input
                id="reset-confirm-password"
                type={showResetPass ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={resetConfirmPassword}
                onChange={(e) => setResetConfirmPassword(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg bg-[#0B1D3A] text-white text-sm font-semibold hover:bg-[#162E54] transition-colors disabled:opacity-60"
            >
              {loading ? t.common.loading : t.auth.resetPasswordBtn}
            </button>

            <button
              type="button"
              onClick={() => {
                setError('');
                setSuccessMsg('');
                setResetTokenMode(false);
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
                    minLength={8}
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
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 -mt-2">{t.auth.strongPasswordHint}</p>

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
                  minLength={hasClaimedAdmin ? 6 : 8}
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
              {!hasClaimedAdmin && <p className="text-[11px] text-slate-500 mt-1">{t.auth.strongPasswordHint}</p>}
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
                  minLength={8}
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
