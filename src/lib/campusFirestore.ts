import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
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
  TeamMember,
  UserSession,
  Venue,
  WaitingListItem,
} from '../types.ts';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from './firebase.ts';

export const DEFAULT_CATEGORIES: Array<Omit<EventCategory, 'id'>> = [
  { slug: 'technical', name_en: 'Technical Symposium', name_kn: 'ತಾಂತ್ರಿಕ ಸಮ್ಮೇಳನ', name_hi: 'तकनीकी संगोष्ठी' },
  { slug: 'cultural', name_en: 'Cultural & Arts', name_kn: 'ಸಾಂಸ್ಕೃತಿಕ ಮತ್ತು ಕಲೆ', name_hi: 'सांस्कृतिक एवं कला' },
  { slug: 'sports', name_en: 'Sports & Athletics', name_kn: 'ಕ್ರೀಡೆ ಮತ್ತು ಅಥ್ಲೆಟಿಕ್ಸ್', name_hi: 'खेल एवं एथलेटिक्स' },
  { slug: 'workshop', name_en: 'Hands-on Workshop', name_kn: 'ಪ್ರಾಯೋಗಿಕ ಕಾರ್ಯಾಗಾರ', name_hi: 'प्रायोगिक कार्यशाला' },
  { slug: 'seminar', name_en: 'Expert Seminar', name_kn: 'ತಜ್ಞರ ಸೆಮಿನಾರ್', name_hi: 'विशेषज्ञ सेमिनार' },
  { slug: 'hackathon', name_en: 'Hackathon', name_kn: 'ಹ್ಯಾಕಥಾನ್', name_hi: 'हैकाथॉन' },
  { slug: 'coding', name_en: 'Competitive Coding', name_kn: 'ಸ್ಪರ್ಧಾತ್ಮಕ ಕೋಡಿಂಗ್', name_hi: 'कोडिंग प्रतियोगिता' },
  { slug: 'robotics', name_en: 'Robotics & IoT', name_kn: 'ರೋಬೋಟಿಕ್ಸ್ ಮತ್ತು ಐಒಟಿ', name_hi: 'रोबोटिक्स एवं आईओटी' },
  { slug: 'photography', name_en: 'Photography & Media', name_kn: 'ಛಾಯಾಗ್ರಹಣ', name_hi: 'फोटोग्राफी एवं मीडिया' },
  { slug: 'exhibition', name_en: 'Project Expo', name_kn: 'ಪ್ರಾಜೆಕ್ಟ್ ಪ್ರದರ್ಶನ', name_hi: 'प्रोजेक्ट प्रदर्शनी' },
];

export const DEFAULT_SITE_SETTINGS: Record<string, string> = {
  college_name: 'AMC Engineering College, Bengaluru',
  college_website: 'https://www.amcec.edu.in/',
  waitlist_claim_hours: '12',
  college_logo_data_url: '',
  campus_map_image_data_url: '',
};

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function tsToIso(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (val instanceof Date) return val.toISOString();
  return '';
}

export async function compressImageForFirestore(file: File, maxBytesChars = 400_000): Promise<string> {
  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });

  if (raw.length <= maxBytesChars && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(raw)) {
    return raw;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const dims = [1024, 720, 512, 360];
      const qualities = [0.85, 0.72, 0.56, 0.42];
      for (const maxDim of dims) {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((img.width || 600) * scale));
        canvas.height = Math.max(1, Math.round((img.height || 400) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngAttempt = canvas.toDataURL('image/png');
        if (pngAttempt.length <= maxBytesChars) {
          resolve(pngAttempt);
          return;
        }
        for (const q of qualities) {
          const jpgAttempt = canvas.toDataURL('image/jpeg', q);
          if (jpgAttempt.length <= maxBytesChars) {
            resolve(jpgAttempt);
            return;
          }
        }
      }
      resolve(raw.slice(0, maxBytesChars));
    };
    img.onerror = () => resolve(raw.slice(0, maxBytesChars));
    img.src = raw;
  });
}

export function buildEnrichedEvents(
  rawEvents: Array<Record<string, unknown> & { id: string }>,
  categories: EventCategory[],
  venues: Venue[]
): CampusEvent[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const venueMap = new Map(venues.map((v) => [v.id, v]));
  const todayIso = new Date().toISOString().slice(0, 10);

  return rawEvents
    .map((ev) => {
      const cat = catMap.get(String(ev.category_id || ''));
      const venue = venueMap.get(String(ev.venue_id || ''));
      const maxSeats = Math.max(1, Number(ev.max_seats || 1));
      const registeredCount = Math.max(0, Math.min(maxSeats, Number(ev.registered_count || 0)));
      const availableSeats = Math.max(0, maxSeats - registeredCount);
      const deadline = String(ev.registration_deadline || ev.event_date || todayIso);
      const status = (ev.status as CampusEvent['status']) || 'upcoming';

      return {
        id: ev.id,
        category_id: String(ev.category_id || ''),
        venue_id: String(ev.venue_id || ''),
        category_slug: cat?.slug || 'technical',
        category_name_en: cat?.name_en || 'Campus Event',
        category_name_kn: cat?.name_kn || cat?.name_en || 'ಕ್ಯಾಂಪಸ್ ಕಾರ್ಯಕ್ರಮ',
        category_name_hi: cat?.name_hi || cat?.name_en || 'कैंपस कार्यक्रम',
        venue_name_en: venue?.name_en || 'AMC Campus Venue',
        venue_name_kn: venue?.name_kn || venue?.name_en || 'ಎಎಂಸಿ ಕ್ಯಾಂಪಸ್',
        venue_name_hi: venue?.name_hi || venue?.name_en || 'एएमसी कैंपस',
        building_name: venue?.building_name || 'Main Block',
        floor_number: venue?.floor_number || 'Ground Floor',
        room_number: venue?.room_number || '',
        venue_type: venue?.venue_type || 'Seminar Hall',
        title_en: String(ev.title_en || ''),
        title_kn: String(ev.title_kn || ev.title_en || ''),
        title_hi: String(ev.title_hi || ev.title_en || ''),
        description_en: String(ev.description_en || ''),
        description_kn: String(ev.description_kn || ev.description_en || ''),
        description_hi: String(ev.description_hi || ev.description_en || ''),
        event_date: String(ev.event_date || todayIso),
        start_time: String(ev.start_time || '10:00'),
        end_time: String(ev.end_time || '13:00'),
        registration_deadline: deadline,
        department: String(ev.department || 'All Departments'),
        max_seats: maxSeats,
        registered_count: registeredCount,
        available_seats: availableSeats,
        is_full: availableSeats <= 0,
        is_deadline_passed: deadline < todayIso || status !== 'upcoming',
        is_team_event: Boolean(ev.is_team_event),
        min_team_size: Math.max(1, Number(ev.min_team_size || 1)),
        max_team_size: Math.max(1, Number(ev.max_team_size || 4)),
        is_featured: Boolean(ev.is_featured),
        status,
        image_url: String(ev.image_url || ''),
        visual_theme: String(ev.visual_theme || 'campus'),
        created_at: tsToIso(ev.created_at),
        updated_at: tsToIso(ev.updated_at),
      };
    })
    .sort((a, b) => a.event_date.localeCompare(b.event_date));
}

export async function ensureAdminSeedDefaults(): Promise<void> {
  try {
    const catSnap = await getDocs(query(collection(db, 'event_categories'), limit(1)));
    if (catSnap.empty) {
      const batch = writeBatch(db);
      for (const cat of DEFAULT_CATEGORIES) {
        const ref = doc(db, 'event_categories', `cat_${cat.slug}`);
        batch.set(ref, {
          slug: cat.slug,
          name_en: cat.name_en,
          name_kn: cat.name_kn,
          name_hi: cat.name_hi,
          created_at: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    const settingsRef = doc(db, 'site_settings', 'campus');
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      await setDoc(settingsRef, {
        college_name: DEFAULT_SITE_SETTINGS.college_name,
        college_website: DEFAULT_SITE_SETTINGS.college_website,
        waitlist_claim_hours: 12,
        college_logo_data_url: '',
        campus_map_image_data_url: '',
        updated_at: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'event_categories/site_settings');
  }
}

export interface PublicCatalogData {
  settings: Record<string, string>;
  categories: EventCategory[];
  venues: Venue[];
  announcements: Announcement[];
  events: CampusEvent[];
}

export async function fetchPublicCatalog(): Promise<PublicCatalogData> {
  try {
    const [settingsSnap, catSnap, venueSnap, eventSnap, annSnap] = await Promise.all([
      getDoc(doc(db, 'site_settings', 'campus')),
      getDocs(query(collection(db, 'event_categories'), limit(50))),
      getDocs(query(collection(db, 'venues'), limit(200))),
      getDocs(query(collection(db, 'events'), limit(200))),
      getDocs(query(collection(db, 'announcements'), limit(50))),
    ]);

    const rawSettings = settingsSnap.exists() ? settingsSnap.data() : {};
    const settings: Record<string, string> = {
      college_name: String(rawSettings.college_name || DEFAULT_SITE_SETTINGS.college_name),
      college_website: String(rawSettings.college_website || DEFAULT_SITE_SETTINGS.college_website),
      waitlist_claim_hours: String(rawSettings.waitlist_claim_hours ?? DEFAULT_SITE_SETTINGS.waitlist_claim_hours),
      college_logo_data_url: String(rawSettings.college_logo_data_url || ''),
      campus_map_image_data_url: String(rawSettings.campus_map_image_data_url || ''),
    };

    const categories: EventCategory[] = catSnap.docs.map((d) => ({
      id: d.id,
      slug: String(d.data().slug || d.id),
      name_en: String(d.data().name_en || ''),
      name_kn: String(d.data().name_kn || d.data().name_en || ''),
      name_hi: String(d.data().name_hi || d.data().name_en || ''),
    }));

    const venues: Venue[] = venueSnap.docs
      .map((d) => ({
        id: d.id,
        name_en: String(d.data().name_en || ''),
        name_kn: String(d.data().name_kn || d.data().name_en || ''),
        name_hi: String(d.data().name_hi || d.data().name_en || ''),
        building_name: String(d.data().building_name || ''),
        floor_number: String(d.data().floor_number || 'Ground Floor'),
        room_number: String(d.data().room_number || ''),
        venue_type: String(d.data().venue_type || 'Seminar Hall'),
        capacity: Number(d.data().capacity || 100),
        map_x: Number(d.data().map_x ?? 50),
        map_y: Number(d.data().map_y ?? 50),
        lat: Number(d.data().lat ?? 12.82848),
        lng: Number(d.data().lng ?? 77.58892),
        notes: String(d.data().notes || ''),
        created_at: tsToIso(d.data().created_at),
        updated_at: tsToIso(d.data().updated_at),
      }))
      .sort((a, b) => a.name_en.localeCompare(b.name_en));

    const announcements: Announcement[] = annSnap.docs
      .map((d) => ({
        id: d.id,
        title_en: String(d.data().title_en || ''),
        title_kn: String(d.data().title_kn || d.data().title_en || ''),
        title_hi: String(d.data().title_hi || d.data().title_en || ''),
        body_en: String(d.data().body_en || ''),
        body_kn: String(d.data().body_kn || d.data().body_en || ''),
        body_hi: String(d.data().body_hi || d.data().body_en || ''),
        published_at: tsToIso(d.data().published_at) || new Date().toISOString(),
        is_pinned: Boolean(d.data().is_pinned),
      }))
      .sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
        return b.published_at.localeCompare(a.published_at);
      });

    const rawEvents = eventSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const events = buildEnrichedEvents(rawEvents, categories, venues);

    return { settings, categories, venues, announcements, events };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'public_catalog');
  }
}

export function subscribePublicCatalog(
  onUpdate: (data: PublicCatalogData) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  let latestSettings = { ...DEFAULT_SITE_SETTINGS };
  let latestCategories: EventCategory[] = [];
  let latestVenues: Venue[] = [];
  let latestAnnouncements: Announcement[] = [];
  let latestRawEvents: Array<Record<string, unknown> & { id: string }> = [];

  const emit = () => {
    onUpdate({
      settings: latestSettings,
      categories: latestCategories,
      venues: latestVenues,
      announcements: latestAnnouncements,
      events: buildEnrichedEvents(latestRawEvents, latestCategories, latestVenues),
    });
  };

  const unsubSettings = onSnapshot(
    doc(db, 'site_settings', 'campus'),
    (snap) => {
      const raw = snap.exists() ? snap.data() : {};
      latestSettings = {
        college_name: String(raw.college_name || DEFAULT_SITE_SETTINGS.college_name),
        college_website: String(raw.college_website || DEFAULT_SITE_SETTINGS.college_website),
        waitlist_claim_hours: String(raw.waitlist_claim_hours ?? DEFAULT_SITE_SETTINGS.waitlist_claim_hours),
        college_logo_data_url: String(raw.college_logo_data_url || ''),
        campus_map_image_data_url: String(raw.campus_map_image_data_url || ''),
      };
      emit();
    },
    (err) => onError(err)
  );

  const unsubCats = onSnapshot(
    query(collection(db, 'event_categories'), limit(50)),
    (snap) => {
      latestCategories = snap.docs.map((d) => ({
        id: d.id,
        slug: String(d.data().slug || d.id),
        name_en: String(d.data().name_en || ''),
        name_kn: String(d.data().name_kn || d.data().name_en || ''),
        name_hi: String(d.data().name_hi || d.data().name_en || ''),
      }));
      emit();
    },
    (err) => onError(err)
  );

  const unsubVenues = onSnapshot(
    query(collection(db, 'venues'), limit(200)),
    (snap) => {
      latestVenues = snap.docs
        .map((d) => ({
          id: d.id,
          name_en: String(d.data().name_en || ''),
          name_kn: String(d.data().name_kn || d.data().name_en || ''),
          name_hi: String(d.data().name_hi || d.data().name_en || ''),
          building_name: String(d.data().building_name || ''),
          floor_number: String(d.data().floor_number || 'Ground Floor'),
          room_number: String(d.data().room_number || ''),
          venue_type: String(d.data().venue_type || 'Seminar Hall'),
          capacity: Number(d.data().capacity || 100),
          map_x: Number(d.data().map_x ?? 50),
          map_y: Number(d.data().map_y ?? 50),
          lat: Number(d.data().lat ?? 12.82848),
          lng: Number(d.data().lng ?? 77.58892),
          notes: String(d.data().notes || ''),
          created_at: tsToIso(d.data().created_at),
          updated_at: tsToIso(d.data().updated_at),
        }))
        .sort((a, b) => a.name_en.localeCompare(b.name_en));
      emit();
    },
    (err) => onError(err)
  );

  const unsubEvents = onSnapshot(
    query(collection(db, 'events'), limit(200)),
    (snap) => {
      latestRawEvents = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      emit();
    },
    (err) => onError(err)
  );

  const unsubAnns = onSnapshot(
    query(collection(db, 'announcements'), limit(50)),
    (snap) => {
      latestAnnouncements = snap.docs
        .map((d) => ({
          id: d.id,
          title_en: String(d.data().title_en || ''),
          title_kn: String(d.data().title_kn || d.data().title_en || ''),
          title_hi: String(d.data().title_hi || d.data().title_en || ''),
          body_en: String(d.data().body_en || ''),
          body_kn: String(d.data().body_kn || d.data().body_en || ''),
          body_hi: String(d.data().body_hi || d.data().body_en || ''),
          published_at: tsToIso(d.data().published_at) || new Date().toISOString(),
          is_pinned: Boolean(d.data().is_pinned),
        }))
        .sort((a, b) => {
          if (a.is_pinned !== b.is_pinned) return a.is_pinned ? -1 : 1;
          return b.published_at.localeCompare(a.published_at);
        });
      emit();
    },
    (err) => onError(err)
  );

  return () => {
    unsubSettings();
    unsubCats();
    unsubVenues();
    unsubEvents();
    unsubAnns();
  };
}

// =========================================================
// AUTHENTICATION & USER PROFILE PERSISTENCE
// =========================================================

export async function resolveAdminSession(firebaseUser: User): Promise<UserSession | null> {
  const email = (firebaseUser.email || '').toLowerCase();
  const isBootstrap = email === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified;
  const adminRef = doc(db, 'admins', firebaseUser.uid);

  try {
    const snap = await getDoc(adminRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        id: firebaseUser.uid,
        uid: firebaseUser.uid,
        full_name: String(data.full_name || firebaseUser.displayName || 'Campus Administrator'),
        email: String(data.email || email),
        role: 'admin',
        admin_role: String(data.role || 'super_admin'),
      };
    }
    if (isBootstrap) {
      const displayName = (firebaseUser.displayName || 'AMC Campus Administrator').slice(0, 160);
      await setDoc(adminRef, {
        uid: firebaseUser.uid,
        full_name: displayName,
        email,
        role: 'super_admin',
        created_at: serverTimestamp(),
      });
      return {
        id: firebaseUser.uid,
        uid: firebaseUser.uid,
        full_name: displayName,
        email,
        role: 'admin',
        admin_role: 'super_admin',
      };
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `admins/${firebaseUser.uid}`);
  }
}

export async function getStudentSession(firebaseUser: User): Promise<UserSession | null> {
  const userRef = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: firebaseUser.uid,
      uid: firebaseUser.uid,
      full_name: String(d.full_name || firebaseUser.displayName || 'Student'),
      email: String(d.email || firebaseUser.email || ''),
      role: 'student',
      usn: String(d.usn || ''),
      department: String(d.department || 'CSE'),
      year: Number(d.year || 1),
      section: String(d.section || 'A'),
      preferred_lang: (d.preferred_lang as LanguageCode) || 'en',
      is_active: d.is_active !== false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
  }
}

export async function upsertStudentProfile(
  firebaseUser: User,
  profile: {
    full_name: string;
    usn: string;
    department: string;
    year: number;
    section: string;
    preferred_lang: LanguageCode;
  }
): Promise<UserSession> {
  const userRef = doc(db, 'users', firebaseUser.uid);
  const fullName = profile.full_name.trim().slice(0, 160);
  const usn = profile.usn.trim().toUpperCase().slice(0, 40);
  const department = profile.department.trim().slice(0, 80);
  const year = Math.max(1, Math.min(6, Math.round(Number(profile.year) || 1)));
  const section = profile.section.trim().toUpperCase().slice(0, 10) || 'A';
  const email = (firebaseUser.email || '').trim().toLowerCase().slice(0, 254);

  if (fullName.length < 2) throw new Error('Full name must be at least 2 characters.');
  if (usn.length < 3) throw new Error('Please enter a valid USN (at least 3 characters).');
  if (!email) throw new Error('Verified Google email address is required.');

  try {
    const existing = await getDoc(userRef);
    if (existing.exists()) {
      await updateDoc(userRef, {
        full_name: fullName,
        usn,
        department,
        year,
        section,
        preferred_lang: profile.preferred_lang,
        updated_at: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: firebaseUser.uid,
        full_name: fullName,
        usn,
        department,
        year,
        section,
        email,
        preferred_lang: profile.preferred_lang,
        is_active: true,
        password_reset_requested: false,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
    return {
      id: firebaseUser.uid,
      uid: firebaseUser.uid,
      full_name: fullName,
      email,
      role: 'student',
      usn,
      department,
      year,
      section,
      preferred_lang: profile.preferred_lang,
      is_active: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
  }
}

export async function updateStudentLanguage(uid: string, preferred_lang: LanguageCode): Promise<void> {
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    await updateDoc(userRef, {
      preferred_lang,
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function eraseOwnAccountProfile(uid: string, role: 'student' | 'admin'): Promise<void> {
  const path = role === 'admin' ? `admins/${uid}` : `users/${uid}`;
  try {
    await deleteDoc(doc(db, role === 'admin' ? 'admins' : 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// =========================================================
// ADMIN: SETTINGS, VENUES, CATEGORIES, EVENTS, ANNOUNCEMENTS
// =========================================================

export async function saveSiteSettings(
  currentSettings: Record<string, string>,
  patch: Partial<{
    college_name: string;
    college_website: string;
    waitlist_claim_hours: number;
    college_logo_data_url: string;
    campus_map_image_data_url: string;
  }>
): Promise<void> {
  try {
    const nextLogo = (patch.college_logo_data_url ?? currentSettings.college_logo_data_url ?? '').slice(0, 500000);
    const nextMap = (patch.campus_map_image_data_url ?? currentSettings.campus_map_image_data_url ?? '').slice(0, 500000);
    const hours = Math.max(
      1,
      Math.min(168, Math.round(Number(patch.waitlist_claim_hours ?? currentSettings.waitlist_claim_hours ?? 12) || 12))
    );
    await setDoc(doc(db, 'site_settings', 'campus'), {
      college_name: (patch.college_name || currentSettings.college_name || DEFAULT_SITE_SETTINGS.college_name).slice(0, 200),
      college_website: (patch.college_website ?? currentSettings.college_website ?? DEFAULT_SITE_SETTINGS.college_website).slice(0, 500),
      waitlist_claim_hours: hours,
      college_logo_data_url: nextLogo,
      campus_map_image_data_url: nextMap,
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'site_settings/campus');
  }
}

export async function createCategory(input: {
  name_en: string;
  name_kn?: string;
  name_hi?: string;
}): Promise<string> {
  const nameEn = input.name_en.trim().slice(0, 160);
  if (!nameEn) throw new Error('Category name in English is required.');
  const slug =
    nameEn
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60) || makeSafeId('cat');
  const id = `cat_${slug}_${Math.random().toString(36).slice(2, 5)}`;

  try {
    await setDoc(doc(db, 'event_categories', id), {
      slug,
      name_en: nameEn,
      name_kn: (input.name_kn?.trim() || nameEn).slice(0, 160),
      name_hi: (input.name_hi?.trim() || nameEn).slice(0, 160),
      created_at: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `event_categories/${id}`);
  }
}

export interface VenueInput {
  name_en: string;
  name_kn?: string;
  name_hi?: string;
  building_name: string;
  floor_number?: string;
  room_number?: string;
  venue_type?: string;
  capacity?: number;
  map_x?: number;
  map_y?: number;
  lat?: number;
  lng?: number;
  notes?: string;
}

function sanitizeVenueFields(input: VenueInput) {
  const nameEn = input.name_en.trim().slice(0, 200);
  const buildingName = input.building_name.trim().slice(0, 200);
  if (!nameEn || !buildingName) {
    throw new Error('Venue name and building name are required.');
  }
  return {
    name_en: nameEn,
    name_kn: (input.name_kn?.trim() || nameEn).slice(0, 200),
    name_hi: (input.name_hi?.trim() || nameEn).slice(0, 200),
    building_name: buildingName,
    floor_number: (input.floor_number?.trim() || 'Ground Floor').slice(0, 100),
    room_number: (input.room_number?.trim() || '').slice(0, 100),
    venue_type: (input.venue_type?.trim() || 'Seminar Hall').slice(0, 100),
    capacity: Math.max(1, Math.min(50000, Math.round(Number(input.capacity) || 100))),
    map_x: Math.max(0, Math.min(100, Number(input.map_x ?? 50))),
    map_y: Math.max(0, Math.min(100, Number(input.map_y ?? 50))),
    lat: Math.max(-90, Math.min(90, Number(input.lat ?? 12.82848))),
    lng: Math.max(-180, Math.min(180, Number(input.lng ?? 77.58892))),
    notes: (input.notes?.trim() || '').slice(0, 1000),
  };
}

export async function createVenue(input: VenueInput): Promise<string> {
  const id = makeSafeId('venue');
  const fields = sanitizeVenueFields(input);
  try {
    await setDoc(doc(db, 'venues', id), {
      ...fields,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `venues/${id}`);
  }
}

export async function updateVenue(id: string, input: VenueInput): Promise<void> {
  const fields = sanitizeVenueFields(input);
  try {
    await updateDoc(doc(db, 'venues', id), {
      ...fields,
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `venues/${id}`);
  }
}

export async function deleteVenue(id: string, currentEvents: CampusEvent[]): Promise<void> {
  if (currentEvents.some((e) => e.venue_id === id)) {
    throw new Error('This venue is assigned to an existing event. Reassign or delete that event first.');
  }
  try {
    await deleteDoc(doc(db, 'venues', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `venues/${id}`);
  }
}

export interface EventInput {
  category_id: string;
  venue_id: string;
  title_en: string;
  title_kn?: string;
  title_hi?: string;
  description_en: string;
  description_kn?: string;
  description_hi?: string;
  event_date: string;
  start_time: string;
  end_time: string;
  registration_deadline: string;
  department: string;
  max_seats: number;
  is_team_event: boolean;
  min_team_size?: number;
  max_team_size?: number;
  is_featured: boolean;
  status: 'upcoming' | 'completed' | 'cancelled';
  image_url?: string;
  visual_theme?: string;
}

function sanitizeEventFields(input: EventInput) {
  const titleEn = input.title_en.trim().slice(0, 240);
  const descEn = input.description_en.trim().slice(0, 4000);
  if (!titleEn || !descEn) throw new Error('Event title and description (English) are required.');
  if (!input.category_id || !input.venue_id) throw new Error('Please select both a category and a campus venue.');
  const maxSeats = Math.max(1, Math.min(50000, Math.round(Number(input.max_seats) || 100)));
  const minTeam = Math.max(1, Math.min(20, Math.round(Number(input.min_team_size) || 2)));
  const maxTeam = Math.max(minTeam, Math.min(20, Math.round(Number(input.max_team_size) || 4)));

  return {
    category_id: input.category_id.trim(),
    venue_id: input.venue_id.trim(),
    title_en: titleEn,
    title_kn: (input.title_kn?.trim() || titleEn).slice(0, 240),
    title_hi: (input.title_hi?.trim() || titleEn).slice(0, 240),
    description_en: descEn,
    description_kn: (input.description_kn?.trim() || descEn).slice(0, 4000),
    description_hi: (input.description_hi?.trim() || descEn).slice(0, 4000),
    event_date: (input.event_date || new Date().toISOString().slice(0, 10)).slice(0, 20),
    start_time: (input.start_time || '10:00').slice(0, 20),
    end_time: (input.end_time || '13:00').slice(0, 20),
    registration_deadline: (input.registration_deadline || input.event_date || new Date().toISOString().slice(0, 10)).slice(0, 20),
    department: (input.department?.trim() || 'All Departments').slice(0, 120),
    max_seats: maxSeats,
    is_team_event: Boolean(input.is_team_event),
    min_team_size: minTeam,
    max_team_size: maxTeam,
    is_featured: Boolean(input.is_featured),
    status: input.status || 'upcoming',
    image_url: (input.image_url || '').slice(0, 500000),
    visual_theme: (input.visual_theme?.trim() || 'campus').slice(0, 40),
  };
}

export async function createEvent(input: EventInput): Promise<string> {
  const id = makeSafeId('evt');
  const fields = sanitizeEventFields(input);
  try {
    await setDoc(doc(db, 'events', id), {
      ...fields,
      registered_count: 0,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `events/${id}`);
  }
}

export async function updateEvent(id: string, input: EventInput, currentRegisteredCount: number): Promise<void> {
  const fields = sanitizeEventFields(input);
  const safeRegistered = Math.max(0, Math.min(fields.max_seats, Math.round(currentRegisteredCount)));
  try {
    await updateDoc(doc(db, 'events', id), {
      ...fields,
      registered_count: safeRegistered,
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `events/${id}`);
  }
}

export async function deleteEvent(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'events', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `events/${id}`);
  }
}

export async function createAnnouncement(input: {
  title_en: string;
  title_kn?: string;
  title_hi?: string;
  body_en: string;
  body_kn?: string;
  body_hi?: string;
  is_pinned?: boolean;
}): Promise<string> {
  const titleEn = input.title_en.trim().slice(0, 240);
  const bodyEn = input.body_en.trim().slice(0, 4000);
  if (!titleEn || !bodyEn) throw new Error('Announcement title and message are required.');
  const id = makeSafeId('ann');
  try {
    await setDoc(doc(db, 'announcements', id), {
      title_en: titleEn,
      title_kn: (input.title_kn?.trim() || titleEn).slice(0, 240),
      title_hi: (input.title_hi?.trim() || titleEn).slice(0, 240),
      body_en: bodyEn,
      body_kn: (input.body_kn?.trim() || bodyEn).slice(0, 4000),
      body_hi: (input.body_hi?.trim() || bodyEn).slice(0, 4000),
      is_pinned: Boolean(input.is_pinned),
      published_at: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
  }
}

export async function deleteAnnouncement(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${id}`);
  }
}

// =========================================================
// STUDENT DASHBOARD & REGISTRATION WORKFLOWS
// =========================================================

export interface StudentDashboardData {
  registrations: StudentRegistration[];
  waitingList: WaitingListItem[];
  notifications: NotificationItem[];
  certificates: CertificateItem[];
}

export async function fetchStudentDashboard(
  uid: string,
  events: CampusEvent[]
): Promise<StudentDashboardData> {
  const eventMap = new Map(events.map((e) => [e.id, e]));

  try {
    const [regSnap, waitSnap, certSnap, userNotifSnap, globalNotifSnap] = await Promise.all([
      getDocs(query(collection(db, 'registrations'), where('student_uid', '==', uid), limit(100))),
      getDocs(query(collection(db, 'waiting_list'), where('student_uid', '==', uid), limit(50))),
      getDocs(query(collection(db, 'certificates'), where('student_uid', '==', uid), limit(100))),
      getDocs(query(collection(db, 'notifications'), where('student_uid', '==', uid), limit(50))),
      getDocs(query(collection(db, 'notifications'), where('student_uid', '==', null), limit(50))),
    ]);

    const registrations: StudentRegistration[] = regSnap.docs
      .map((d) => {
        const raw = d.data();
        const ev = eventMap.get(String(raw.event_id || ''));
        return {
          id: d.id,
          registration_code: String(raw.registration_code || d.id),
          event_id: String(raw.event_id || ''),
          student_uid: String(raw.student_uid || uid),
          student_name: String(raw.student_name || ''),
          student_usn: String(raw.student_usn || ''),
          student_department: String(raw.student_department || ''),
          team_name: raw.team_name ? String(raw.team_name) : null,
          team_members: Array.isArray(raw.team_members) ? (raw.team_members as TeamMember[]) : [],
          qr_payload: String(raw.qr_payload || raw.registration_code || ''),
          status: (raw.status as 'confirmed' | 'cancelled') || 'confirmed',
          registered_at: tsToIso(raw.registered_at) || new Date().toISOString(),
          title_en: ev?.title_en || 'Campus Event',
          title_kn: ev?.title_kn || ev?.title_en || 'ಕ್ಯಾಂಪಸ್ ಕಾರ್ಯಕ್ರಮ',
          title_hi: ev?.title_hi || ev?.title_en || 'कैंपस कार्यक्रम',
          event_date: ev?.event_date || '',
          start_time: ev?.start_time || '',
          end_time: ev?.end_time || '',
          event_status: ev?.status || 'upcoming',
          is_team_event: ev?.is_team_event || false,
          category_name_en: ev?.category_name_en || '',
          category_name_kn: ev?.category_name_kn || '',
          category_name_hi: ev?.category_name_hi || '',
          venue_name_en: ev?.venue_name_en || 'AMC Campus',
          venue_name_kn: ev?.venue_name_kn || 'ಎಎಂಸಿ ಕ್ಯಾಂಪಸ್',
          venue_name_hi: ev?.venue_name_hi || 'एएमसी कैंपस',
          building_name: ev?.building_name || '',
          floor_number: ev?.floor_number || '',
          room_number: ev?.room_number || '',
          attendance_marked_at: raw.attendance_marked_at ? String(raw.attendance_marked_at) : null,
          certificate_code: raw.certificate_code ? String(raw.certificate_code) : null,
          certificate_issued_at: raw.certificate_issued_at ? String(raw.certificate_issued_at) : null,
        };
      })
      .sort((a, b) => b.registered_at.localeCompare(a.registered_at));

    const waitingList: WaitingListItem[] = waitSnap.docs
      .map((d) => {
        const raw = d.data();
        const ev = eventMap.get(String(raw.event_id || ''));
        return {
          id: d.id,
          event_id: String(raw.event_id || ''),
          student_uid: String(raw.student_uid || uid),
          student_name: String(raw.student_name || ''),
          student_usn: String(raw.student_usn || ''),
          position: Number(raw.position || 1),
          status: (raw.status as WaitingListItem['status']) || 'waiting',
          offer_expires_at: raw.offer_expires_at ? String(raw.offer_expires_at) : null,
          created_at: tsToIso(raw.created_at),
          title_en: ev?.title_en || 'Campus Event',
          title_kn: ev?.title_kn || ev?.title_en || '',
          title_hi: ev?.title_hi || ev?.title_en || '',
          event_date: ev?.event_date || '',
          start_time: ev?.start_time || '',
          end_time: ev?.end_time || '',
        };
      })
      .filter((w) => w.status === 'waiting' || w.status === 'offered');

    const certificates: CertificateItem[] = certSnap.docs
      .map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          certificate_code: String(raw.certificate_code || d.id),
          registration_id: String(raw.registration_id || ''),
          event_id: String(raw.event_id || ''),
          student_uid: String(raw.student_uid || uid),
          issued_at: tsToIso(raw.issued_at) || new Date().toISOString(),
          title_en: String(raw.title_en || 'Campus Event'),
          title_kn: String(raw.title_kn || raw.title_en || ''),
          title_hi: String(raw.title_hi || raw.title_en || ''),
          event_date: String(raw.event_date || ''),
          student_name: String(raw.student_name || ''),
          usn: String(raw.usn || ''),
          department: String(raw.department || ''),
        };
      })
      .sort((a, b) => b.issued_at.localeCompare(a.issued_at));

    const seenNotifs = new Map<string, NotificationItem>();
    for (const d of [...userNotifSnap.docs, ...globalNotifSnap.docs]) {
      const raw = d.data();
      seenNotifs.set(d.id, {
        id: d.id,
        student_uid: raw.student_uid ? String(raw.student_uid) : null,
        title_en: String(raw.title_en || ''),
        title_kn: String(raw.title_kn || raw.title_en || ''),
        title_hi: String(raw.title_hi || raw.title_en || ''),
        message_en: String(raw.message_en || ''),
        message_kn: String(raw.message_kn || raw.message_en || ''),
        message_hi: String(raw.message_hi || raw.message_en || ''),
        notif_type: String(raw.notif_type || 'general'),
        is_read: Boolean(raw.is_read),
        created_at: tsToIso(raw.created_at) || new Date().toISOString(),
      });
    }
    const notifications = Array.from(seenNotifs.values()).sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );

    return { registrations, waitingList, notifications, certificates };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'student_dashboard');
  }
}

export async function registerForEvent(
  event: CampusEvent,
  student: UserSession,
  teamInput?: { team_name?: string; members?: TeamMember[] }
): Promise<StudentRegistration> {
  if (!student.uid) throw new Error('Please log in to register.');
  const existingQ = query(
    collection(db, 'registrations'),
    where('student_uid', '==', student.uid),
    limit(100)
  );
  const existingSnap = await getDocs(existingQ);
  const alreadyConfirmed = existingSnap.docs.some(
    (d) => d.data().event_id === event.id && d.data().status === 'confirmed'
  );
  if (alreadyConfirmed) {
    throw new Error('You are already registered for this event.');
  }

  const regId = makeSafeId('reg');
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  const registrationCode = `AMC-REG-${new Date().getFullYear()}-${suffix}`;
  const qrPayload = `AMC-PASS|${registrationCode}|${event.id}|${student.usn || student.uid}`;
  const cleanMembers = (teamInput?.members || []).slice(0, 20).map((m) => ({
    member_name: m.member_name.trim(),
    member_usn: m.member_usn.trim().toUpperCase(),
    is_leader: Boolean(m.is_leader),
  }));
  const cleanTeamName = event.is_team_event
    ? (teamInput?.team_name?.trim() || `${student.full_name} Team`).slice(0, 120)
    : null;

  try {
    await runTransaction(db, async (tx) => {
      const evRef = doc(db, 'events', event.id);
      const evSnap = await tx.get(evRef);
      if (!evSnap.exists()) throw new Error('Event no longer exists.');
      const evData = evSnap.data();
      if (evData.status !== 'upcoming') throw new Error('Registration is closed for this event.');
      const currentCount = Number(evData.registered_count || 0);
      const maxSeats = Number(evData.max_seats || 0);
      if (currentCount >= maxSeats) throw new Error('All seats for this event are currently full.');

      tx.update(evRef, {
        registered_count: currentCount + 1,
        updated_at: serverTimestamp(),
      });

      tx.set(doc(db, 'registrations', regId), {
        registration_code: registrationCode,
        event_id: event.id,
        student_uid: student.uid,
        student_name: student.full_name.slice(0, 160),
        student_usn: (student.usn || 'AMCEC').slice(0, 40),
        student_department: (student.department || 'Engineering').slice(0, 80),
        team_name: cleanTeamName,
        team_members: cleanMembers,
        qr_payload: qrPayload.slice(0, 512),
        status: 'confirmed',
        attendance_marked_at: null,
        certificate_code: null,
        certificate_issued_at: null,
        registered_at: serverTimestamp(),
      });
    });

    return {
      id: regId,
      registration_code: registrationCode,
      event_id: event.id,
      student_uid: student.uid,
      student_name: student.full_name,
      student_usn: student.usn || '',
      student_department: student.department || '',
      team_name: cleanTeamName,
      team_members: cleanMembers,
      qr_payload: qrPayload,
      status: 'confirmed',
      registered_at: new Date().toISOString(),
      title_en: event.title_en,
      title_kn: event.title_kn,
      title_hi: event.title_hi,
      event_date: event.event_date,
      start_time: event.start_time,
      end_time: event.end_time,
      event_status: event.status,
      is_team_event: event.is_team_event,
      category_name_en: event.category_name_en,
      category_name_kn: event.category_name_kn,
      category_name_hi: event.category_name_hi,
      venue_name_en: event.venue_name_en,
      venue_name_kn: event.venue_name_kn,
      venue_name_hi: event.venue_name_hi,
      building_name: event.building_name,
      floor_number: event.floor_number,
      room_number: event.room_number,
      attendance_marked_at: null,
      certificate_code: null,
      certificate_issued_at: null,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `registrations/${regId}`);
  }
}

export async function cancelRegistration(reg: StudentRegistration): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const regRef = doc(db, 'registrations', reg.id);
      const evRef = doc(db, 'events', reg.event_id);
      const [regSnap, evSnap] = await Promise.all([tx.get(regRef), tx.get(evRef)]);
      if (!regSnap.exists()) throw new Error('Registration record not found.');
      if (regSnap.data().status === 'cancelled') return;

      tx.update(regRef, { status: 'cancelled' });
      if (evSnap.exists()) {
        const count = Number(evSnap.data().registered_count || 0);
        if (count > 0) {
          tx.update(evRef, {
            registered_count: count - 1,
            updated_at: serverTimestamp(),
          });
        }
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `registrations/${reg.id}`);
  }
}

export async function joinWaitingList(event: CampusEvent, student: UserSession): Promise<{ position: number }> {
  const existingSnap = await getDocs(
    query(collection(db, 'waiting_list'), where('student_uid', '==', student.uid), limit(50))
  );
  const activeEntry = existingSnap.docs.find(
    (d) => d.data().event_id === event.id && ['waiting', 'offered'].includes(String(d.data().status))
  );
  if (activeEntry) {
    return { position: Number(activeEntry.data().position || 1) };
  }

  const waitId = makeSafeId('wait');
  const pos = existingSnap.docs.filter((d) => d.data().event_id === event.id).length + 1;

  try {
    await setDoc(doc(db, 'waiting_list', waitId), {
      event_id: event.id,
      student_uid: student.uid,
      student_name: student.full_name.slice(0, 160),
      student_usn: (student.usn || 'AMCEC').slice(0, 40),
      position: pos,
      status: 'waiting',
      offer_expires_at: null,
      created_at: serverTimestamp(),
    });
    return { position: pos };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `waiting_list/${waitId}`);
  }
}

export async function confirmWaitlistSeat(
  waitItem: WaitingListItem,
  event: CampusEvent,
  student: UserSession
): Promise<void> {
  const regId = makeSafeId('reg');
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  const registrationCode = `AMC-REG-${new Date().getFullYear()}-${suffix}`;
  const qrPayload = `AMC-PASS|${registrationCode}|${event.id}|${student.usn || student.uid}`;

  try {
    await runTransaction(db, async (tx) => {
      const waitRef = doc(db, 'waiting_list', waitItem.id);
      const evRef = doc(db, 'events', event.id);
      const evSnap = await tx.get(evRef);
      if (!evSnap.exists()) throw new Error('Event not found.');
      const currentCount = Number(evSnap.data().registered_count || 0);
      const maxSeats = Number(evSnap.data().max_seats || 0);
      if (currentCount >= maxSeats) throw new Error('Seat is no longer available.');

      tx.update(waitRef, { status: 'confirmed' });
      tx.update(evRef, {
        registered_count: currentCount + 1,
        updated_at: serverTimestamp(),
      });
      tx.set(doc(db, 'registrations', regId), {
        registration_code: registrationCode,
        event_id: event.id,
        student_uid: student.uid,
        student_name: student.full_name.slice(0, 160),
        student_usn: (student.usn || 'AMCEC').slice(0, 40),
        student_department: (student.department || 'Engineering').slice(0, 80),
        team_name: null,
        team_members: [],
        qr_payload: qrPayload.slice(0, 512),
        status: 'confirmed',
        attendance_marked_at: null,
        certificate_code: null,
        certificate_issued_at: null,
        registered_at: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `waiting_list/${waitItem.id}`);
  }
}

export async function submitEventFeedback(
  event: CampusEvent,
  student: UserSession,
  payload: {
    rating: number;
    overall_experience: string;
    comments: string;
    suggestions: string;
  }
): Promise<void> {
  const fbId = makeSafeId('fb');
  try {
    await setDoc(doc(db, 'feedback', fbId), {
      event_id: event.id,
      event_title: event.title_en.slice(0, 240),
      student_uid: student.uid,
      student_name: student.full_name.slice(0, 160),
      usn: (student.usn || 'AMCEC').slice(0, 40),
      rating: Math.max(1, Math.min(5, Math.round(Number(payload.rating) || 5))),
      overall_experience: (payload.overall_experience || 'Excellent').slice(0, 60),
      comments: payload.comments.trim().slice(0, 2000),
      suggestions: (payload.suggestions || '').trim().slice(0, 2000),
      created_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `feedback/${fbId}`);
  }
}

export async function markStudentNotificationsRead(
  uid: string,
  notifications: NotificationItem[]
): Promise<void> {
  const unreadPersonal = notifications.filter((n) => !n.is_read && n.student_uid === uid);
  if (unreadPersonal.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const n of unreadPersonal) {
      batch.update(doc(db, 'notifications', n.id), { is_read: true });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'notifications');
  }
}

export async function verifyCertificateByCode(code: string): Promise<CertificateItem> {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode || !/^[a-zA-Z0-9_-]+$/.test(cleanCode)) {
    throw new Error('Please enter a valid Certificate ID (e.g., AMCEC-CERT-2026-XXXXXX).');
  }
  try {
    const snap = await getDoc(doc(db, 'certificates', cleanCode));
    if (!snap.exists()) {
      throw new Error('Certificate ID not found or invalid.');
    }
    const raw = snap.data();
    return {
      id: snap.id,
      certificate_code: String(raw.certificate_code || snap.id),
      registration_id: String(raw.registration_id || ''),
      event_id: String(raw.event_id || ''),
      student_uid: String(raw.student_uid || ''),
      issued_at: tsToIso(raw.issued_at) || new Date().toISOString(),
      title_en: String(raw.title_en || ''),
      title_kn: String(raw.title_kn || raw.title_en || ''),
      title_hi: String(raw.title_hi || raw.title_en || ''),
      event_date: String(raw.event_date || ''),
      student_name: String(raw.student_name || ''),
      usn: String(raw.usn || ''),
      department: String(raw.department || ''),
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('not found')) throw err;
    handleFirestoreError(err, OperationType.GET, `certificates/${cleanCode}`);
  }
}

// =========================================================
// ADMIN OVERVIEW, QR ATTENDANCE, CERTIFICATES & BROADCAST
// =========================================================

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
    id: string;
    registration_code: string;
    event_id: string;
    student_uid: string;
    student_name: string;
    usn: string;
    department: string;
    event_title: string;
    event_date: string;
    team_name: string | null;
    status: string;
    attendance_marked_at: string | null;
    certificate_code: string | null;
  }>;
  waitingLists: Array<{
    id: string;
    event_id: string;
    event_title: string;
    student_name: string;
    usn: string;
    position: number;
    status: string;
    offer_expires_at: string | null;
  }>;
  attendanceList: AttendanceRecord[];
  certificates: CertificateItem[];
  feedbacks: FeedbackItem[];
  analytics: {
    eventStats: Array<{
      id: string;
      title_en: string;
      max_seats: number;
      registered_count: number;
      status: string;
      category_name: string;
      attendance_count: number;
      live_registrations: number;
    }>;
    deptStats: Array<{ department: string; count: number }>;
  };
}

export async function fetchAdminOverviewData(events: CampusEvent[]): Promise<AdminOverviewData> {
  const eventMap = new Map(events.map((e) => [e.id, e]));

  try {
    const [usersSnap, regsSnap, waitSnap, attSnap, certSnap, fbSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(250))),
      getDocs(query(collection(db, 'registrations'), limit(400))),
      getDocs(query(collection(db, 'waiting_list'), limit(200))),
      getDocs(query(collection(db, 'attendance'), limit(400))),
      getDocs(query(collection(db, 'certificates'), limit(400))),
      getDocs(query(collection(db, 'feedback'), limit(200))),
    ]);

    const students: StudentAccountRecord[] = usersSnap.docs.map((d) => {
      const r = d.data();
      return {
        id: d.id,
        uid: String(r.uid || d.id),
        full_name: String(r.full_name || ''),
        usn: String(r.usn || ''),
        department: String(r.department || 'CSE'),
        year: Number(r.year || 1),
        section: String(r.section || 'A'),
        email: String(r.email || ''),
        preferred_lang: (r.preferred_lang as LanguageCode) || 'en',
        is_active: r.is_active !== false,
        password_reset_requested: Boolean(r.password_reset_requested),
        created_at: tsToIso(r.created_at),
        updated_at: tsToIso(r.updated_at),
      };
    });

    const registrations = regsSnap.docs
      .map((d) => {
        const r = d.data();
        const ev = eventMap.get(String(r.event_id || ''));
        return {
          id: d.id,
          registration_code: String(r.registration_code || d.id),
          event_id: String(r.event_id || ''),
          student_uid: String(r.student_uid || ''),
          student_name: String(r.student_name || ''),
          usn: String(r.student_usn || ''),
          department: String(r.student_department || ''),
          event_title: ev?.title_en || 'Campus Event',
          event_date: ev?.event_date || '',
          team_name: r.team_name ? String(r.team_name) : null,
          status: String(r.status || 'confirmed'),
          attendance_marked_at: r.attendance_marked_at ? String(r.attendance_marked_at) : null,
          certificate_code: r.certificate_code ? String(r.certificate_code) : null,
          registered_at: tsToIso(r.registered_at),
        };
      })
      .sort((a, b) => b.registered_at.localeCompare(a.registered_at));

    const waitingLists = waitSnap.docs.map((d) => {
      const r = d.data();
      const ev = eventMap.get(String(r.event_id || ''));
      return {
        id: d.id,
        event_id: String(r.event_id || ''),
        event_title: ev?.title_en || 'Campus Event',
        student_name: String(r.student_name || ''),
        usn: String(r.student_usn || ''),
        position: Number(r.position || 1),
        status: String(r.status || 'waiting'),
        offer_expires_at: r.offer_expires_at ? String(r.offer_expires_at) : null,
      };
    });

    const attendanceList: AttendanceRecord[] = attSnap.docs
      .map((d) => {
        const r = d.data();
        return {
          id: d.id,
          registration_id: String(r.registration_id || ''),
          registration_code: String(r.registration_code || ''),
          event_id: String(r.event_id || ''),
          event_title: String(r.event_title || ''),
          student_uid: String(r.student_uid || ''),
          student_name: String(r.student_name || ''),
          usn: String(r.usn || ''),
          department: String(r.department || ''),
          marked_by_uid: String(r.marked_by_uid || ''),
          marked_at: tsToIso(r.marked_at),
        };
      })
      .sort((a, b) => b.marked_at.localeCompare(a.marked_at));

    const certificates: CertificateItem[] = certSnap.docs
      .map((d) => {
        const r = d.data();
        return {
          id: d.id,
          certificate_code: String(r.certificate_code || d.id),
          registration_id: String(r.registration_id || ''),
          event_id: String(r.event_id || ''),
          student_uid: String(r.student_uid || ''),
          issued_at: tsToIso(r.issued_at) || new Date().toISOString(),
          title_en: String(r.title_en || ''),
          title_kn: String(r.title_kn || r.title_en || ''),
          title_hi: String(r.title_hi || r.title_en || ''),
          event_date: String(r.event_date || ''),
          student_name: String(r.student_name || ''),
          usn: String(r.usn || ''),
          department: String(r.department || ''),
        };
      })
      .sort((a, b) => b.issued_at.localeCompare(a.issued_at));

    const feedbacks: FeedbackItem[] = fbSnap.docs
      .map((d) => {
        const r = d.data();
        return {
          id: d.id,
          event_id: String(r.event_id || ''),
          event_title: String(r.event_title || ''),
          student_uid: String(r.student_uid || ''),
          student_name: String(r.student_name || ''),
          usn: String(r.usn || ''),
          rating: Number(r.rating || 5),
          overall_experience: String(r.overall_experience || ''),
          comments: String(r.comments || ''),
          suggestions: String(r.suggestions || ''),
          created_at: tsToIso(r.created_at),
        };
      })
      .sort((a, b) => b.created_at.localeCompare(a.created_at));

    const deptCounts = new Map<string, number>();
    for (const s of students) {
      const dept = s.department || 'Engineering';
      deptCounts.set(dept, (deptCounts.get(dept) || 0) + 1);
    }

    const eventStats = events.map((ev) => {
      const liveRegs = registrations.filter((r) => r.event_id === ev.id && r.status === 'confirmed').length;
      const attCount = attendanceList.filter((a) => a.event_id === ev.id).length;
      return {
        id: ev.id,
        title_en: ev.title_en,
        max_seats: ev.max_seats,
        registered_count: ev.registered_count,
        status: ev.status,
        category_name: ev.category_name_en,
        attendance_count: attCount,
        live_registrations: liveRegs,
      };
    });

    const confirmedLiveCount = registrations.filter((r) => r.status === 'confirmed').length;
    const totalSeatOccupancy = events.reduce((acc, e) => acc + e.registered_count, 0);

    return {
      kpis: {
        totalStudents: students.length,
        totalEvents: events.length,
        totalRegistrations: confirmedLiveCount,
        liveStudentRegistrations: confirmedLiveCount,
        totalSeatOccupancy,
        totalAttendance: attendanceList.length,
        upcomingEvents: events.filter((e) => e.status === 'upcoming').length,
        completedEvents: events.filter((e) => e.status === 'completed').length,
        fullyBookedEvents: events.filter((e) => e.is_full && e.status === 'upcoming').length,
        totalCertificates: certificates.length,
      },
      students,
      registrations,
      waitingLists,
      attendanceList,
      certificates,
      feedbacks,
      analytics: {
        eventStats,
        deptStats: Array.from(deptCounts.entries()).map(([department, count]) => ({ department, count })),
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_overview');
  }
}

export async function toggleStudentActiveStatus(uid: string, nextActive: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      is_active: nextActive,
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function offerWaitlistSeat(waitId: string, claimHours = 12): Promise<void> {
  const expiresAt = new Date(Date.now() + Math.max(1, claimHours) * 3600_000).toISOString();
  try {
    await updateDoc(doc(db, 'waiting_list', waitId), {
      status: 'offered',
      offer_expires_at: expiresAt,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `waiting_list/${waitId}`);
  }
}

export async function scanQrAndMarkAttendance(
  rawQr: string,
  lockedEventId: string | null,
  adminUid: string,
  events: CampusEvent[]
): Promise<{
  certificate_code: string;
  registration: {
    student_name: string;
    usn: string;
    title_en: string;
    registration_code: string;
  };
}> {
  const trimmed = rawQr.trim();
  if (!trimmed) throw new Error('Please paste or scan a valid QR ticket or Registration ID.');

  let regCode = trimmed;
  if (trimmed.startsWith('AMC-PASS|')) {
    const parts = trimmed.split('|');
    regCode = (parts[1] || '').trim();
  }

  const regsSnap = await getDocs(
    query(collection(db, 'registrations'), where('registration_code', '==', regCode), limit(5))
  );
  if (regsSnap.empty) {
    throw new Error(`No registration found matching "${regCode}".`);
  }

  const regDoc = regsSnap.docs[0];
  const regData = regDoc.data();
  if (regData.status !== 'confirmed') {
    throw new Error('This registration was cancelled.');
  }
  if (lockedEventId && regData.event_id !== lockedEventId) {
    throw new Error('This QR ticket belongs to a different event than the one selected.');
  }

  const ev = events.find((e) => e.id === regData.event_id);
  const titleEn = ev?.title_en || 'Campus Event';
  const titleKn = ev?.title_kn || titleEn;
  const titleHi = ev?.title_hi || titleEn;
  const eventDate = ev?.event_date || new Date().toISOString().slice(0, 10);

  if (regData.attendance_marked_at) {
    throw new Error(`Attendance already verified for ${regData.student_name} (${regData.student_usn}).`);
  }

  const certCode =
    (regData.certificate_code ? String(regData.certificate_code) : '') ||
    `AMCEC-CERT-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const attId = makeSafeId('att');
  const nowIso = new Date().toISOString();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'attendance', attId), {
      registration_id: regDoc.id,
      registration_code: String(regData.registration_code),
      event_id: String(regData.event_id),
      event_title: titleEn.slice(0, 240),
      student_uid: String(regData.student_uid),
      student_name: String(regData.student_name).slice(0, 160),
      usn: String(regData.student_usn).slice(0, 40),
      department: String(regData.student_department || 'Engineering').slice(0, 80),
      marked_by_uid: adminUid,
      marked_at: serverTimestamp(),
    });

    batch.set(doc(db, 'certificates', certCode), {
      certificate_code: certCode,
      registration_id: regDoc.id,
      event_id: String(regData.event_id),
      student_uid: String(regData.student_uid),
      title_en: titleEn.slice(0, 240),
      title_kn: titleKn.slice(0, 240),
      title_hi: titleHi.slice(0, 240),
      event_date: eventDate.slice(0, 20),
      student_name: String(regData.student_name).slice(0, 160),
      usn: String(regData.student_usn).slice(0, 40),
      department: String(regData.student_department || 'Engineering').slice(0, 80),
      issued_at: serverTimestamp(),
    });

    batch.update(doc(db, 'registrations', regDoc.id), {
      attendance_marked_at: nowIso,
      certificate_code: certCode,
      certificate_issued_at: nowIso,
      status: 'confirmed',
    });

    await batch.commit();

    return {
      certificate_code: certCode,
      registration: {
        student_name: String(regData.student_name),
        usn: String(regData.student_usn),
        title_en: titleEn,
        registration_code: String(regData.registration_code),
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'attendance/certificates');
  }
}

export async function generateMissingCertificates(events: CampusEvent[]): Promise<number> {
  const eventMap = new Map(events.map((e) => [e.id, e]));
  try {
    const regsSnap = await getDocs(query(collection(db, 'registrations'), limit(400)));
    const pending = regsSnap.docs.filter((d) => {
      const r = d.data();
      return r.status === 'confirmed' && Boolean(r.attendance_marked_at) && !r.certificate_code;
    });
    if (pending.length === 0) return 0;

    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();
    for (const d of pending) {
      const r = d.data();
      const ev = eventMap.get(String(r.event_id || ''));
      const certCode = `AMCEC-CERT-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const titleEn = ev?.title_en || 'Campus Event';
      batch.set(doc(db, 'certificates', certCode), {
        certificate_code: certCode,
        registration_id: d.id,
        event_id: String(r.event_id),
        student_uid: String(r.student_uid),
        title_en: titleEn.slice(0, 240),
        title_kn: (ev?.title_kn || titleEn).slice(0, 240),
        title_hi: (ev?.title_hi || titleEn).slice(0, 240),
        event_date: (ev?.event_date || nowIso.slice(0, 10)).slice(0, 20),
        student_name: String(r.student_name).slice(0, 160),
        usn: String(r.student_usn).slice(0, 40),
        department: String(r.student_department || 'Engineering').slice(0, 80),
        issued_at: serverTimestamp(),
      });
      batch.update(doc(db, 'registrations', d.id), {
        certificate_code: certCode,
        certificate_issued_at: nowIso,
      });
    }
    await batch.commit();
    return pending.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'certificates');
  }
}

export async function broadcastNotification(input: {
  event_id: string;
  title_en: string;
  title_kn?: string;
  title_hi?: string;
  message_en: string;
  message_kn?: string;
  message_hi?: string;
}): Promise<number> {
  const titleEn = input.title_en.trim().slice(0, 240);
  const msgEn = input.message_en.trim().slice(0, 2000);
  if (!titleEn || !msgEn) throw new Error('Notification title and message are required.');

  try {
    if (!input.event_id) {
      const notifId = makeSafeId('notif');
      await setDoc(doc(db, 'notifications', notifId), {
        student_uid: null,
        title_en: titleEn,
        title_kn: (input.title_kn?.trim() || titleEn).slice(0, 240),
        title_hi: (input.title_hi?.trim() || titleEn).slice(0, 240),
        message_en: msgEn,
        message_kn: (input.message_kn?.trim() || msgEn).slice(0, 2000),
        message_hi: (input.message_hi?.trim() || msgEn).slice(0, 2000),
        notif_type: 'campus_broadcast',
        is_read: false,
        created_at: serverTimestamp(),
      });
      return 1;
    }

    const regsSnap = await getDocs(
      query(collection(db, 'registrations'), where('event_id', '==', input.event_id), limit(300))
    );
    const uniqueUids = Array.from(
      new Set(
        regsSnap.docs
          .filter((d) => d.data().status === 'confirmed')
          .map((d) => String(d.data().student_uid))
      )
    );
    if (uniqueUids.length === 0) return 0;

    const batch = writeBatch(db);
    for (const uid of uniqueUids) {
      const notifId = makeSafeId('notif');
      batch.set(doc(db, 'notifications', notifId), {
        student_uid: uid,
        title_en: titleEn,
        title_kn: (input.title_kn?.trim() || titleEn).slice(0, 240),
        title_hi: (input.title_hi?.trim() || titleEn).slice(0, 240),
        message_en: msgEn,
        message_kn: (input.message_kn?.trim() || msgEn).slice(0, 2000),
        message_hi: (input.message_hi?.trim() || msgEn).slice(0, 2000),
        notif_type: 'event_update',
        is_read: false,
        created_at: serverTimestamp(),
      });
    }
    await batch.commit();
    return uniqueUids.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'notifications');
  }
}
