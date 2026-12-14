import type { LanguageCode } from './i18n/index.ts';

export interface UserSession {
  id: string;
  uid: string;
  full_name: string;
  email: string;
  role: 'student' | 'admin';
  usn?: string;
  department?: string;
  year?: number;
  section?: string;
  preferred_lang?: LanguageCode;
  admin_role?: string;
  is_active?: boolean;
}

export interface EventCategory {
  id: string;
  slug: string;
  name_en: string;
  name_kn: string;
  name_hi: string;
}

export interface Venue {
  id: string;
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
  created_at?: string;
  updated_at?: string;
}

export interface CampusEvent {
  id: string;
  category_id: string;
  venue_id: string;
  category_slug: string;
  category_name_en: string;
  category_name_kn: string;
  category_name_hi: string;
  venue_name_en: string;
  venue_name_kn: string;
  venue_name_hi: string;
  building_name: string;
  floor_number: string;
  room_number: string;
  venue_type: string;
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
  registered_count: number;
  available_seats: number;
  is_full: boolean;
  is_deadline_passed: boolean;
  is_team_event: boolean;
  min_team_size: number;
  max_team_size: number;
  is_featured: boolean;
  status: 'upcoming' | 'completed' | 'cancelled';
  image_url: string;
  visual_theme: string;
  created_at?: string;
  updated_at?: string;
}

export interface Announcement {
  id: string;
  title_en: string;
  title_kn: string;
  title_hi: string;
  body_en: string;
  body_kn: string;
  body_hi: string;
  published_at: string;
  is_pinned: boolean;
}

export interface TeamMember {
  member_name: string;
  member_usn: string;
  is_leader: boolean;
}

export interface StudentRegistration {
  id: string;
  registration_code: string;
  event_id: string;
  student_uid: string;
  student_name: string;
  student_usn: string;
  student_department: string;
  team_name: string | null;
  team_members: TeamMember[];
  qr_payload: string;
  status: 'confirmed' | 'cancelled';
  registered_at: string;
  title_en: string;
  title_kn: string;
  title_hi: string;
  event_date: string;
  start_time: string;
  end_time: string;
  event_status: string;
  is_team_event: boolean;
  category_name_en: string;
  category_name_kn: string;
  category_name_hi: string;
  venue_name_en: string;
  venue_name_kn: string;
  venue_name_hi: string;
  building_name: string;
  floor_number: string;
  room_number: string;
  attendance_marked_at: string | null;
  certificate_code: string | null;
  certificate_issued_at: string | null;
}

export interface WaitingListItem {
  id: string;
  event_id: string;
  student_uid: string;
  student_name: string;
  student_usn: string;
  position: number;
  status: 'waiting' | 'offered' | 'confirmed' | 'expired' | 'cancelled';
  offer_expires_at: string | null;
  created_at: string;
  title_en: string;
  title_kn: string;
  title_hi: string;
  event_date: string;
  start_time: string;
  end_time: string;
}

export interface NotificationItem {
  id: string;
  student_uid: string | null;
  title_en: string;
  title_kn: string;
  title_hi: string;
  message_en: string;
  message_kn: string;
  message_hi: string;
  notif_type: string;
  is_read: boolean;
  created_at: string;
}

export interface CertificateItem {
  id: string;
  certificate_code: string;
  registration_id: string;
  event_id: string;
  student_uid: string;
  issued_at: string;
  title_en: string;
  title_kn: string;
  title_hi: string;
  event_date: string;
  student_name: string;
  usn: string;
  department: string;
}

export interface FeedbackItem {
  id: string;
  event_id: string;
  event_title: string;
  student_uid: string;
  student_name: string;
  usn: string;
  rating: number;
  overall_experience: string;
  comments: string;
  suggestions: string;
  created_at: string;
}

export interface StudentAccountRecord {
  id: string;
  uid: string;
  full_name: string;
  usn: string;
  department: string;
  year: number;
  section: string;
  email: string;
  preferred_lang: LanguageCode;
  is_active: boolean;
  password_reset_requested: boolean;
  created_at: string;
  updated_at: string;
}

export interface AttendanceRecord {
  id: string;
  registration_id: string;
  registration_code: string;
  event_id: string;
  event_title: string;
  student_uid: string;
  student_name: string;
  usn: string;
  department: string;
  marked_by_uid: string;
  marked_at: string;
}

export type AppView =
  | 'home'
  | 'explore'
  | 'calendar'
  | 'campus-map'
  | 'about'
  | 'login'
  | 'signup'
  | 'admin-login'
  | 'student-dashboard'
  | 'admin-dashboard'
  | 'verify-certificate'
  | 'java-blueprint';
