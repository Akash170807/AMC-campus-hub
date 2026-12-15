import type { LanguageCode } from '../i18n/index.ts';

export interface SavedAdminAccount {
  full_name: string;
  email: string;
  admin_role: string;
  password_hash: string;
  saved_at: string;
}

export interface SavedStudentAccount {
  full_name: string;
  usn: string;
  department: string;
  year: number;
  section: string;
  email: string;
  preferred_lang: LanguageCode;
  password_hash: string;
  saved_at: string;
}

const ADMIN_KEY = 'amc_saved_admin_account';
const STUDENTS_KEY = 'amc_saved_student_accounts';

export function getSavedAdminAccount(): SavedAdminAccount | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(ADMIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedAdminAccount;
    if (!parsed || !parsed.email || !parsed.password_hash) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveAdminAccount(profile: Omit<SavedAdminAccount, 'saved_at'>): void {
  try {
    if (typeof window === 'undefined') return;
    if (!profile.email || !profile.password_hash) return;
    const record: SavedAdminAccount = {
      ...profile,
      email: profile.email.trim().toLowerCase(),
      saved_at: new Date().toISOString(),
    };
    window.localStorage.setItem(ADMIN_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSavedAdminAccount(): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(ADMIN_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function getSavedStudentAccounts(): SavedStudentAccount[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(STUDENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedStudentAccount =>
        Boolean(item && typeof item.email === 'string' && typeof item.usn === 'string' && typeof item.password_hash === 'string')
    );
  } catch {
    return [];
  }
}

export function saveStudentAccount(profile: Omit<SavedStudentAccount, 'saved_at'>): void {
  try {
    if (typeof window === 'undefined') return;
    if (!profile.email || !profile.usn || !profile.password_hash) return;
    const cleanEmail = profile.email.trim().toLowerCase();
    const cleanUsn = profile.usn.trim().toUpperCase();
    const record: SavedStudentAccount = {
      ...profile,
      email: cleanEmail,
      usn: cleanUsn,
      saved_at: new Date().toISOString(),
    };
    const existing = getSavedStudentAccounts().filter(
      (s) => s.email.toLowerCase() !== cleanEmail && s.usn.toUpperCase() !== cleanUsn
    );
    window.localStorage.setItem(STUDENTS_KEY, JSON.stringify([record, ...existing]));
  } catch {
    // Ignore storage quota errors
  }
}

export function removeSavedStudentAccount(identifier: string): void {
  try {
    if (typeof window === 'undefined') return;
    const target = identifier.trim().toLowerCase();
    const remaining = getSavedStudentAccounts().filter(
      (s) => s.email.toLowerCase() !== target && s.usn.toLowerCase() !== target
    );
    if (remaining.length === 0) {
      window.localStorage.removeItem(STUDENTS_KEY);
    } else {
      window.localStorage.setItem(STUDENTS_KEY, JSON.stringify(remaining));
    }
  } catch {
    // Ignore storage errors
  }
}

export function findSavedStudentAccount(identifier: string): SavedStudentAccount | null {
  const target = identifier.trim().toLowerCase();
  if (!target) return null;
  return (
    getSavedStudentAccounts().find(
      (s) => s.email.toLowerCase() === target || s.usn.toLowerCase() === target
    ) || null
  );
}
