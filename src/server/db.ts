import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'amc_campus_hub.sqlite');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
db.exec('PRAGMA journal_mode = DELETE;');
db.exec('PRAGMA synchronous = FULL;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      usn TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      year INTEGER NOT NULL,
      section TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      preferred_lang TEXT NOT NULL DEFAULT 'en',
      is_active INTEGER NOT NULL DEFAULT 1,
      password_reset_requested INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL DEFAULT 'super_admin',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS event_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name_en TEXT NOT NULL,
      name_kn TEXT NOT NULL,
      name_hi TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS venues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name_en TEXT NOT NULL,
      name_kn TEXT NOT NULL,
      name_hi TEXT NOT NULL,
      building_name TEXT NOT NULL,
      floor_number TEXT NOT NULL,
      room_number TEXT NOT NULL,
      venue_type TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 100,
      map_x REAL NOT NULL DEFAULT 50,
      map_y REAL NOT NULL DEFAULT 50,
      lat REAL,
      lng REAL,
      is_placeholder INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES event_categories(id),
      venue_id INTEGER NOT NULL REFERENCES venues(id),
      title_en TEXT NOT NULL,
      title_kn TEXT NOT NULL,
      title_hi TEXT NOT NULL,
      description_en TEXT NOT NULL,
      description_kn TEXT NOT NULL,
      description_hi TEXT NOT NULL,
      event_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      registration_deadline TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT 'All Departments',
      max_seats INTEGER NOT NULL,
      registered_count INTEGER NOT NULL DEFAULT 0,
      is_team_event INTEGER NOT NULL DEFAULT 0,
      min_team_size INTEGER NOT NULL DEFAULT 1,
      max_team_size INTEGER NOT NULL DEFAULT 1,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_sample INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'upcoming',
      image_url TEXT,
      visual_theme TEXT NOT NULL DEFAULT 'navy',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      team_name TEXT NOT NULL,
      leader_student_id INTEGER NOT NULL REFERENCES students(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(event_id, team_name)
    );

    CREATE TABLE IF NOT EXISTS team_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
      member_name TEXT NOT NULL,
      member_usn TEXT NOT NULL,
      is_leader INTEGER NOT NULL DEFAULT 0,
      UNIQUE(team_id, member_usn)
    );

    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_code TEXT NOT NULL UNIQUE,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      team_id INTEGER REFERENCES teams(id) ON DELETE SET NULL,
      qr_payload TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      registered_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_active_reg_student_event
      ON registrations(event_id, student_id)
      WHERE status = 'confirmed';

    CREATE TABLE IF NOT EXISTS waiting_list (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'waiting',
      offer_expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      registration_id INTEGER NOT NULL UNIQUE REFERENCES registrations(id) ON DELETE CASCADE,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      marked_by_admin_id INTEGER REFERENCES admins(id),
      marked_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(event_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER REFERENCES students(id) ON DELETE CASCADE,
      title_en TEXT NOT NULL,
      title_kn TEXT NOT NULL,
      title_hi TEXT NOT NULL,
      message_en TEXT NOT NULL,
      message_kn TEXT NOT NULL,
      message_hi TEXT NOT NULL,
      notif_type TEXT NOT NULL DEFAULT 'info',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS certificates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      certificate_code TEXT NOT NULL UNIQUE,
      registration_id INTEGER NOT NULL UNIQUE REFERENCES registrations(id) ON DELETE CASCADE,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      issued_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      overall_experience TEXT NOT NULL,
      comments TEXT NOT NULL,
      suggestions TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(event_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS announcements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title_en TEXT NOT NULL,
      title_kn TEXT NOT NULL,
      title_hi TEXT NOT NULL,
      body_en TEXT NOT NULL,
      body_kn TEXT NOT NULL,
      body_hi TEXT NOT NULL,
      published_at TEXT NOT NULL DEFAULT (datetime('now')),
      is_pinned INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student', 'admin')),
      remember_me INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_events_date ON events(event_date);
    CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
    CREATE INDEX IF NOT EXISTS idx_reg_student ON registrations(student_id);
    CREATE INDEX IF NOT EXISTS idx_waitlist_event ON waiting_list(event_id, status);
    CREATE INDEX IF NOT EXISTS idx_notif_student ON notifications(student_id, is_read);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, role);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    CREATE INDEX IF NOT EXISTS idx_prt_student ON password_reset_tokens(student_id);
  `);

  const venueCols = db.prepare('PRAGMA table_info(venues)').all() as Array<{ name: string }>;
  const colNames = new Set(venueCols.map((c) => c.name));
  if (!colNames.has('lat')) {
    db.exec('ALTER TABLE venues ADD COLUMN lat REAL;');
  }
  if (!colNames.has('lng')) {
    db.exec('ALTER TABLE venues ADD COLUMN lng REAL;');
  }

  seedInitialData();

  // Backfill exact geo coordinates around AMC Engineering College (12.82848° N, 77.58892° E)
  db.exec(`
    UPDATE venues
    SET
      lat = ROUND(12.82848 + (50.0 - COALESCE(map_y, 50.0)) * 0.000018, 6),
      lng = ROUND(77.58892 + (COALESCE(map_x, 50.0) - 50.0) * 0.000022, 6)
    WHERE lat IS NULL OR lng IS NULL;
  `);
}

function seedInitialData(): void {
  const catCount = (db.prepare('SELECT COUNT(*) AS c FROM event_categories').get() as { c: number }).c;
  if (catCount === 0) {
    const categories = [
      ['technical', 'Technical Events', 'ತಾಂತ್ರಿಕ ಕಾರ್ಯಕ್ರಮಗಳು', 'तकनीकी कार्यक्रम'],
      ['coding', 'Coding Competitions', 'ಕೋಡಿಂಗ್ ಸ್ಪರ್ಧೆಗಳು', 'कोडिंग प्रतियोगिताएं'],
      ['hackathon', 'Hackathons', 'ಹ್ಯಾಕಥಾನ್‌ಗಳು', 'हैकाथॉन'],
      ['exhibition', 'Project Exhibitions', 'ಪ್ರಾಜೆಕ್ಟ್ ಪ್ರದರ್ಶನಗಳು', 'प्रोजेक्ट प्रदर्शनी'],
      ['cultural', 'Cultural Events', 'ಸಾಂಸ್ಕೃತಿಕ ಕಾರ್ಯಕ್ರಮಗಳು', 'सांस्कृतिक कार्यक्रम'],
      ['dance', 'Dance Competitions', 'ನೃತ್ಯ ಸ್ಪರ್ಧೆಗಳು', 'नृत्य प्रतियोगिताएं'],
      ['singing', 'Singing Competitions', 'ಗಾಯನ ಸ್ಪರ್ಧೆಗಳು', 'गायन प्रतियोगिताएं'],
      ['sports', 'Sports Events', 'ಕ್ರೀಡಾ ಕಾರ್ಯಕ್ರಮಗಳು', 'खेल कार्यक्रम'],
      ['workshop', 'Workshops', 'ಕಾರ್ಯಾಗಾರಗಳು', 'कार्यशालाएं'],
      ['seminar', 'Seminars', 'ವಿಚಾರ ಸಂಕಿರಣಗಳು', 'सेमिनार'],
      ['photography', 'Photography Competitions', 'ಛಾಯಾಗ್ರಹಣ ಸ್ಪರ್ಧೆಗಳು', 'फोटोग्राफी प्रतियोगिताएं'],
      ['robotics', 'Robotics Events', 'ರೋಬೋಟಿಕ್ಸ್ ಕಾರ್ಯಕ್ರಮಗಳು', 'रोबोटिक्स कार्यक्रम'],
    ];
    const insertCat = db.prepare(
      'INSERT INTO event_categories (slug, name_en, name_kn, name_hi) VALUES (?, ?, ?, ?)'
    );
    for (const row of categories) {
      insertCat.run(...row);
    }
  }

  const settingsCount = (db.prepare('SELECT COUNT(*) AS c FROM site_settings').get() as { c: number }).c;
  if (settingsCount === 0) {
    const insertSetting = db.prepare('INSERT INTO site_settings (key, value) VALUES (?, ?)');
    insertSetting.run('college_name', 'AMC Engineering College, Bengaluru');
    insertSetting.run('college_website', 'https://www.amcec.edu.in/');
    insertSetting.run('waitlist_claim_hours', '12');
    insertSetting.run('college_logo_data_url', '');
    insertSetting.run('campus_map_image_data_url', '');
  }
}

