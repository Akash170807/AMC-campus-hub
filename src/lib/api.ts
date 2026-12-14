import type { LanguageCode } from '../i18n/index.ts';
import type {
  Announcement,
  AttendanceRecord,
  CampusEvent,
  CertificateItem,
  EventCategory,
  FeedbackItem,
  NotificationItem,
  StudentAccountRecord,
  StudentRegistration,
  UserSession,
  Venue,
  WaitingListItem,
} from '../types.ts';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryAuthToken = token;
}

export function formatReadableError(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === 'string' && err.trim()) {
    return err;
  }
  return fallback;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'AMC-Campus-Hub');
  if (inMemoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }

  if (
    !API_BASE &&
    !url.startsWith('http://') &&
    !url.startsWith('https://') &&
    typeof window !== 'undefined' &&
    window.location.hostname.endsWith('github.io')
  ) {
    throw new Error(
      'Backend API URL is not configured for GitHub Pages. Set VITE_API_BASE_URL in GitHub Repository Variables to your deployed Node.js backend URL and redeploy Pages.'
    );
  }

  const targetUrl = url.startsWith('http://') || url.startsWith('https://') ? url : `${API_BASE}${url}`;
  const res = await fetch(targetUrl, {
    ...options,
    headers,
    credentials: 'include',
  });

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }

  if (!res.ok) {
    const msg = typeof parsed.error === 'string' && parsed.error ? parsed.error : `Request failed (${res.status})`;
    throw new Error(msg);
  }

  return parsed as T;
}

export async function compressImageFile(file: File, maxDim = 960, maxDataUrlBytes = 1_500_000): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid PNG, JPEG, or WebP image file.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.readAsDataURL(file);
  });

  if (rawDataUrl.length <= maxDataUrlBytes && /data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(rawDataUrl)) {
    return rawDataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Unable to decode the selected image.'));
    el.src = rawDataUrl;
  });

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image processing is not supported in this browser.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  let quality = 0.86;
  let result = canvas.toDataURL('image/webp', quality);
  if (!result.startsWith('data:image/webp')) {
    result = canvas.toDataURL('image/jpeg', quality);
  }
  while (result.length > maxDataUrlBytes && quality > 0.4) {
    quality -= 0.12;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  return result;
}

// ==========================================
// PUBLIC BOOTSTRAP & VERIFICATION
// ==========================================
export interface PublicBootstrapPayload {
  settings: Record<string, string>;
  categories: EventCategory[];
  venues: Venue[];
  announcements: Announcement[];
  events: CampusEvent[];
  hasClaimedAdmin: boolean;
}

export function fetchPublicBootstrap(): Promise<PublicBootstrapPayload> {
  return apiFetch<PublicBootstrapPayload>('/api/public/bootstrap');
}

export async function verifyCertificateByCode(code: string): Promise<CertificateItem> {
  const cleanCode = encodeURIComponent(code.trim().toUpperCase());
  const data = await apiFetch<{ valid: boolean; certificate: CertificateItem }>(
    `/api/public/certificates/verify/${cleanCode}`
  );
  return data.certificate;
}

// ==========================================
// AUTHENTICATION & SESSIONS
// ==========================================
export async function fetchCurrentUser(): Promise<UserSession | null> {
  const data = await apiFetch<{ user: UserSession | null }>('/api/auth/me');
  return data.user;
}

export async function studentSignup(payload: {
  full_name: string;
  usn: string;
  department: string;
  year: number;
  section: string;
  email: string;
  password: string;
  confirm_password: string;
  preferred_lang: LanguageCode;
}): Promise<{ ok: boolean; usn: string; message: string }> {
  return apiFetch<{ ok: boolean; usn: string; message: string }>('/api/auth/student/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function studentLogin(payload: {
  usn: string;
  password: string;
  remember_me: boolean;
  preferred_lang: LanguageCode;
}): Promise<UserSession> {
  const data = await apiFetch<{ token: string; user: UserSession }>('/api/auth/student/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthToken(data.token);
  return data.user;
}

export async function studentForgotPassword(payload: {
  usn: string;
  email: string;
}): Promise<{ ok: boolean; emailSent: boolean; message: string }> {
  return apiFetch<{ ok: boolean; emailSent: boolean; message: string }>('/api/auth/student/forgot-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function studentResetPassword(payload: {
  token: string;
  new_password: string;
  confirm_password: string;
}): Promise<string> {
  const data = await apiFetch<{ ok: boolean; message: string }>('/api/auth/student/reset-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.message;
}

export async function fetchAdminStatus(): Promise<{ hasClaimedAdmin: boolean }> {
  return apiFetch<{ hasClaimedAdmin: boolean }>('/api/auth/admin/status');
}

export async function adminClaim(payload: {
  full_name: string;
  email: string;
  password: string;
  confirm_password: string;
}): Promise<UserSession> {
  const data = await apiFetch<{ token: string; user: UserSession }>('/api/auth/admin/claim', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthToken(data.token);
  return data.user;
}

export async function adminLogin(payload: { email: string; password: string }): Promise<UserSession> {
  const data = await apiFetch<{ token: string; user: UserSession }>('/api/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthToken(data.token);
  return data.user;
}

export async function logoutSession(): Promise<void> {
  try {
    await apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  } finally {
    setAuthToken(null);
  }
}

export async function eraseOwnAccount(password: string): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/auth/account', {
    method: 'DELETE',
    body: JSON.stringify({ password }),
  });
  setAuthToken(null);
}

export async function updateUserLanguage(preferred_lang: LanguageCode): Promise<void> {
  await apiFetch<{ ok: boolean }>('/api/auth/language', {
    method: 'PATCH',
    body: JSON.stringify({ preferred_lang }),
  });
}

// ==========================================
// STUDENT ACTIONS
// ==========================================
export async function updateStudentProfile(payload: {
  full_name: string;
  usn: string;
  department: string;
  year: number;
  section: string;
  preferred_lang: LanguageCode;
}): Promise<UserSession> {
  const data = await apiFetch<{ user: UserSession }>('/api/student/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.user;
}

export interface StudentDashboardPayload {
  registrations: StudentRegistration[];
  waitingList: WaitingListItem[];
  notifications: NotificationItem[];
  certificates: CertificateItem[];
  feedbacks: Array<{
    event_id: number;
    rating: number;
    overall_experience: string;
    comments: string;
    suggestions: string;
    created_at: string;
  }>;
}

export function fetchStudentDashboard(): Promise<StudentDashboardPayload> {
  return apiFetch<StudentDashboardPayload>('/api/student/dashboard');
}

export async function registerForEvent(
  eventId: number,
  teamPayload?: {
    team_name: string;
    members: Array<{ member_name: string; member_usn: string; is_leader: boolean }>;
  }
): Promise<StudentRegistration> {
  const data = await apiFetch<{ registration: StudentRegistration }>(
    `/api/student/events/${eventId}/register`,
    {
      method: 'POST',
      body: JSON.stringify(teamPayload || {}),
    }
  );
  return data.registration;
}

export function joinWaitingList(eventId: number): Promise<{ position: number }> {
  return apiFetch<{ position: number }>(`/api/student/events/${eventId}/waitlist`, {
    method: 'POST',
  });
}

export function confirmWaitlistSeat(waitId: number): Promise<{ ok: boolean; registration_code: string }> {
  return apiFetch<{ ok: boolean; registration_code: string }>(`/api/student/waitlist/${waitId}/confirm`, {
    method: 'POST',
  });
}

export function cancelRegistration(regId: number): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/student/registrations/${regId}`, {
    method: 'DELETE',
  });
}

export function markNotificationsRead(id?: number): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/api/student/notifications/read', {
    method: 'POST',
    body: JSON.stringify(id ? { id } : {}),
  });
}

export function submitEventFeedback(
  eventId: number,
  payload: {
    rating: number;
    overall_experience: string;
    comments: string;
    suggestions: string;
  }
): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/student/events/${eventId}/feedback`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// ==========================================
// ADMIN OPERATIONS
// ==========================================
export interface AdminOverviewData {
  kpis: {
    totalStudents: number;
    totalEvents: number;
    totalRegistrations: number;
    liveStudentRegistrations: number;
    totalSeatOccupancy: number;
    totalAttendance: number;
    upcomingEvents: number;
    completedEvents: number;
    fullyBookedEvents: number;
    totalCertificates: number;
  };
  students: StudentAccountRecord[];
  registrations: Array<{
    id: number;
    registration_code: string;
    event_id: number;
    student_id: number;
    status: string;
    registered_at: string;
    qr_payload: string;
    student_name: string;
    usn: string;
    department: string;
    year: number;
    section: string;
    email: string;
    event_title: string;
    event_date: string;
    team_name: string | null;
    attendance_marked_at: string | null;
    certificate_code: string | null;
  }>;
  waitingLists: Array<
    WaitingListItem & {
      student_name: string;
      usn: string;
      department: string;
      email: string;
      event_title: string;
    }
  >;
  attendanceList: AttendanceRecord[];
  certificates: CertificateItem[];
  feedbacks: FeedbackItem[];
  analytics: {
    eventStats: Array<{
      id: number;
      title_en: string;
      max_seats: number;
      registered_count: number;
      status: string;
      event_date: string;
      category_name: string;
      attendance_count: number;
      live_registrations: number;
    }>;
    deptStats: Array<{ department: string; count: number }>;
  };
}

export function fetchAdminOverviewData(): Promise<AdminOverviewData> {
  return apiFetch<AdminOverviewData>('/api/admin/overview');
}

export interface EventMutationInput {
  category_id: number;
  venue_id: number;
  title_en: string;
  title_kn: string;
  title_hi: string;
  description_en: string;
  description_kn: string;
  description_hi: string;
  event_date: string;
  start_time: string;
  end_time: string;
  registration_deadline: string;
  department: string;
  max_seats: number;
  is_team_event: boolean;
  min_team_size: number;
  max_team_size: number;
  is_featured: boolean;
  status: 'upcoming' | 'completed' | 'cancelled';
  image_url?: string;
}

export function createEvent(payload: EventMutationInput): Promise<{ id: number }> {
  return apiFetch<{ id: number }>('/api/admin/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateEvent(eventId: number, payload: EventMutationInput): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/admin/events/${eventId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteEvent(eventId: number): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/admin/events/${eventId}`, {
    method: 'DELETE',
  });
}

export function createCategory(payload: {
  name_en: string;
  name_kn?: string;
  name_hi?: string;
}): Promise<{ id: number }> {
  return apiFetch<{ id: number }>('/api/admin/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface VenueMutationInput {
  name_en: string;
  name_kn: string;
  name_hi: string;
  building_name: string;
  floor_number: string;
  room_number: string;
  venue_type: string;
  capacity: number;
  map_x: number;
  map_y: number;
  lat: number;
  lng: number;
  notes: string;
}

export async function createVenue(payload: VenueMutationInput): Promise<number> {
  const res = await apiFetch<{ id: number }>('/api/admin/venues', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.id;
}

export function updateVenue(venueId: number, payload: VenueMutationInput): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/admin/venues/${venueId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteVenue(venueId: number): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/admin/venues/${venueId}`, {
    method: 'DELETE',
  });
}

export function scanQrAndMarkAttendance(
  qr_input: string,
  event_id: number | null
): Promise<{
  verified: boolean;
  certificate_code: string;
  registration: {
    student_name: string;
    usn: string;
    title_en: string;
    registration_code: string;
  };
}> {
  return apiFetch('/api/admin/attendance/scan', {
    method: 'POST',
    body: JSON.stringify({ qr_input, event_id }),
  });
}

export async function generateMissingCertificates(eventId?: number): Promise<number> {
  const res = await apiFetch<{ issued: number }>('/api/admin/certificates/generate', {
    method: 'POST',
    body: JSON.stringify(eventId ? { event_id: eventId } : {}),
  });
  return res.issued;
}

export async function broadcastNotification(payload: {
  event_id?: string | number;
  title_en: string;
  title_kn?: string;
  title_hi?: string;
  message_en: string;
  message_kn?: string;
  message_hi?: string;
}): Promise<number | 'all'> {
  const res = await apiFetch<{ sentCount: number | 'all' }>('/api/admin/notifications/broadcast', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      event_id: payload.event_id ? Number(payload.event_id) : undefined,
    }),
  });
  return res.sentCount;
}

export function createAnnouncement(payload: {
  title_en: string;
  title_kn?: string;
  title_hi?: string;
  body_en: string;
  body_kn?: string;
  body_hi?: string;
  is_pinned: boolean;
}): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>('/api/admin/announcements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteAnnouncement(id: number): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/admin/announcements/${id}`, {
    method: 'DELETE',
  });
}

export function offerWaitlistSeat(waitId: number, hours?: number): Promise<{ ok: boolean; offer_expires_at: string }> {
  return apiFetch<{ ok: boolean; offer_expires_at: string }>(`/api/admin/waitlist/${waitId}/offer`, {
    method: 'POST',
    body: JSON.stringify(hours ? { hours } : {}),
  });
}

export function updateStudentAccount(
  studentId: number,
  payload: { is_active?: boolean; new_password?: string }
): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/admin/students/${studentId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function saveSiteSettings(payload: {
  college_logo_data_url?: string;
  campus_map_image_data_url?: string;
  waitlist_claim_hours?: number;
}): Promise<{ ok: boolean; settings: Record<string, string> }> {
  return apiFetch<{ ok: boolean; settings: Record<string, string> }>('/api/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
