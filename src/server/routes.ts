import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { db } from './db.ts';
import {
  clearSessionCookie,
  createServerSession,
  extractSession,
  getSigningSecret,
  hashPassword,
  isOriginAllowed,
  requireAdmin,
  requireAuth,
  requireStudent,
  revokeAllUserSessions,
  revokeSessionFromRequest,
  safeEqualStrings,
  setSessionCookie,
  validateStrongPassword,
  verifyCsrfForCookieMutations,
  verifyPassword,
  type AuthRequest,
} from './auth.ts';
import { isMailerConfigured, sendPasswordResetEmail } from './mailer.ts';

const QR_HMAC_KEY = getSigningSecret();

function signQrPayload(regCode: string, eventId: number, studentId: number, usn: string): string {
  const base = `${regCode}|${eventId}|${studentId}|${usn}`;
  const sig = crypto.createHmac('sha256', QR_HMAC_KEY).update(base).digest('hex').slice(0, 16);
  return JSON.stringify({ regCode, eventId, studentId, usn, sig });
}

function verifyQrPayload(raw: string): { regCode: string; validSig: boolean } {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        regCode?: string;
        eventId?: number;
        studentId?: number;
        usn?: string;
        sig?: string;
      };
      if (parsed.regCode && parsed.eventId && parsed.studentId && parsed.usn && parsed.sig) {
        const expected = crypto
          .createHmac('sha256', QR_HMAC_KEY)
          .update(`${parsed.regCode}|${parsed.eventId}|${parsed.studentId}|${parsed.usn}`)
          .digest('hex')
          .slice(0, 16);
        return { regCode: parsed.regCode, validSig: safeEqualStrings(parsed.sig, expected) };
      }
    } catch {
      return { regCode: trimmed, validSig: false };
    }
  }
  return { regCode: trimmed, validSig: true };
}

function isValidImageInput(url: unknown): boolean {
  if (url === null || url === undefined || url === '') return true;
  if (typeof url !== 'string') return false;
  if (url.startsWith('/src/assets/images/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(url)) {
    return url.length <= 4_500_000;
  }
  return false;
}

function generateUniqueCode(prefix: string): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${rand}`;
}

function getSettingsMap(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM site_settings').all() as Array<{ key: string; value: string }>;
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  return map;
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function registerApiRoutes(app: Express): void {
  app.use('/api', verifyCsrfForCookieMutations);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'amc-campus-hub' });
  });

  // ==========================================
  // PUBLIC BOOTSTRAP & VERIFICATION
  // ==========================================
  app.get('/api/public/bootstrap', (_req: Request, res: Response) => {
    try {
      const settings = getSettingsMap();
      const categories = db.prepare('SELECT * FROM event_categories ORDER BY id ASC').all();
      const venues = db.prepare('SELECT * FROM venues ORDER BY id ASC').all();
      const announcementsRaw = db
        .prepare('SELECT * FROM announcements ORDER BY is_pinned DESC, published_at DESC')
        .all() as Array<Record<string, unknown>>;
      const announcements = announcementsRaw.map((a) => ({
        ...a,
        is_pinned: Boolean(a.is_pinned),
      }));

      const eventsRaw = db
        .prepare(`
          SELECT
            e.*,
            c.slug AS category_slug,
            c.name_en AS category_name_en,
            c.name_kn AS category_name_kn,
            c.name_hi AS category_name_hi,
            v.name_en AS venue_name_en,
            v.name_kn AS venue_name_kn,
            v.name_hi AS venue_name_hi,
            v.building_name,
            v.floor_number,
            v.room_number,
            v.venue_type
          FROM events e
          JOIN event_categories c ON e.category_id = c.id
          JOIN venues v ON e.venue_id = v.id
          ORDER BY e.is_featured DESC, e.event_date ASC
        `)
        .all() as Array<Record<string, unknown>>;

      const today = getTodayIsoDate();
      const events = eventsRaw.map((ev) => {
        const maxSeats = Number(ev.max_seats);
        const regCount = Number(ev.registered_count);
        const availableSeats = Math.max(0, maxSeats - regCount);
        const deadline = String(ev.registration_deadline);
        return {
          ...ev,
          is_team_event: Boolean(ev.is_team_event),
          is_featured: Boolean(ev.is_featured),
          available_seats: availableSeats,
          is_full: availableSeats <= 0,
          is_deadline_passed: deadline < today,
        };
      });

      const adminCount = (db.prepare('SELECT COUNT(*) AS c FROM admins').get() as { c: number }).c;

      res.json({
        settings,
        categories,
        venues,
        announcements,
        events,
        hasClaimedAdmin: adminCount > 0,
      });
    } catch (error) {
      console.error('Bootstrap error:', error);
      res.status(500).json({ error: 'Failed to load campus hub data.' });
    }
  });

  app.get('/api/public/certificates/verify/:code', (req: Request, res: Response) => {
    try {
      const code = String(req.params.code || '').trim().toUpperCase();
      if (!code) {
        res.status(400).json({ error: 'Certificate ID is required.' });
        return;
      }
      const row = db
        .prepare(`
          SELECT
            cert.certificate_code,
            cert.issued_at,
            s.full_name AS student_name,
            s.usn,
            s.department,
            e.title_en,
            e.title_kn,
            e.title_hi,
            e.event_date
          FROM certificates cert
          JOIN students s ON cert.student_id = s.id
          JOIN events e ON cert.event_id = e.id
          WHERE UPPER(cert.certificate_code) = ?
        `)
        .get(code) as Record<string, unknown> | undefined;

      if (!row) {
        res.status(404).json({ valid: false, error: 'Certificate ID not found.' });
        return;
      }
      res.json({ valid: true, certificate: row });
    } catch (error) {
      console.error('Certificate verification error:', error);
      res.status(500).json({ error: 'Unable to verify certificate.' });
    }
  });

  // ==========================================
  // AUTHENTICATION ROUTES
  // ==========================================
  app.get('/api/auth/me', (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    const session = extractSession(req);
    if (!session) {
      res.json({ user: null });
      return;
    }
    if (session.role === 'student') {
      const student = db
        .prepare(
          'SELECT id, full_name, usn, department, year, section, email, preferred_lang, is_active FROM students WHERE id = ?'
        )
        .get(session.id) as Record<string, unknown> | undefined;
      if (!student || Number(student.is_active) !== 1) {
        clearSessionCookie(req, res);
        res.json({ user: null });
        return;
      }
      res.json({ user: { ...student, is_active: true, role: 'student' } });
      return;
    }
    if (session.role === 'admin') {
      const admin = db
        .prepare('SELECT id, full_name, email, role AS admin_role FROM admins WHERE id = ?')
        .get(session.id) as Record<string, unknown> | undefined;
      if (!admin) {
        clearSessionCookie(req, res);
        res.json({ user: null });
        return;
      }
      res.json({ user: { ...admin, role: 'admin' } });
      return;
    }
    res.json({ user: null });
  });

  app.post('/api/auth/student/signup', (req: Request, res: Response) => {
    try {
      const {
        full_name,
        usn,
        department,
        year,
        section,
        email,
        password,
        confirm_password,
        preferred_lang,
      } = req.body as Record<string, unknown>;

      const cleanName = String(full_name || '').trim();
      const cleanUsn = String(usn || '').trim().toUpperCase();
      const cleanDept = String(department || '').trim();
      const numYear = Number(year);
      const cleanSection = String(section || '').trim().toUpperCase();
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanPassword = String(password || '');
      const cleanConfirm = String(confirm_password || '');
      const lang = ['en', 'kn', 'hi'].includes(String(preferred_lang)) ? String(preferred_lang) : 'en';

      if (!cleanName || cleanName.length < 2) {
        res.status(400).json({ error: 'Full name is required.' });
        return;
      }
      if (!/^[A-Z0-9]{6,15}$/.test(cleanUsn)) {
        res.status(400).json({ error: 'Enter a valid alphanumeric USN (6 to 15 characters).' });
        return;
      }
      if (!cleanDept || !cleanSection || ![1, 2, 3, 4].includes(numYear)) {
        res.status(400).json({ error: 'Valid department, year (1-4), and section are required.' });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Enter a valid email address.' });
        return;
      }
      const passwordError = validateStrongPassword(cleanPassword);
      if (passwordError) {
        res.status(400).json({ error: passwordError });
        return;
      }
      if (cleanPassword !== cleanConfirm) {
        res.status(400).json({ error: 'Passwords do not match.' });
        return;
      }

      const existing = db
        .prepare('SELECT id, usn, email FROM students WHERE UPPER(usn) = ? OR LOWER(email) = ?')
        .get(cleanUsn, cleanEmail) as { id: number; usn: string; email: string } | undefined;

      if (existing) {
        if (existing.usn.toUpperCase() === cleanUsn) {
          res.status(409).json({ error: 'An account with this USN is already registered.' });
          return;
        }
        res.status(409).json({ error: 'An account with this email address already exists.' });
        return;
      }

      const passwordHash = hashPassword(cleanPassword);
      const result = db
        .prepare(`
          INSERT INTO students (full_name, usn, department, year, section, email, password_hash, preferred_lang)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(cleanName, cleanUsn, cleanDept, numYear, cleanSection, cleanEmail, passwordHash, lang);

      const newId = Number(result.lastInsertRowid);
      db.prepare(`
        INSERT INTO notifications (student_id, title_en, title_kn, title_hi, message_en, message_kn, message_hi, notif_type)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'welcome')
      `).run(
        newId,
        'Welcome to AMC Campus Hub',
        'AMC ಕ್ಯಾಂಪಸ್ ಹಬ್‌ಗೆ ಸ್ವಾಗತ',
        'एएमसी कैंपस हब में आपका स्वागत है',
        `Account created for ${cleanName} (${cleanUsn}). Explore upcoming campus events and generate QR entry tickets.`,
        `${cleanName} (${cleanUsn}) ಅವರಿಗಾಗಿ ಖಾತೆ ರಚಿಸಲಾಗಿದೆ. ಮುಂಬರುವ ಕಾರ್ಯಕ್ರಮಗಳನ್ನು ಅನ್ವೇಷಿಸಿ.`,
        `${cleanName} (${cleanUsn}) के लिए खाता बनाया गया है। आगामी कार्यक्रमों की खोज करें।`
      );

      res.status(201).json({
        ok: true,
        usn: cleanUsn,
        message: 'Registration successful! Please sign in with your Student USN and password.',
      });
    } catch (error) {
      console.error('Student signup error:', error);
      res.status(500).json({ error: 'Failed to create student account.' });
    }
  });

  app.post('/api/auth/student/login', (req: Request, res: Response) => {
    try {
      const { usn, email, password, remember_me, preferred_lang } = req.body as Record<string, unknown>;
      const rawIdentifier = String(usn || email || '').trim();
      const rawPass = String(password || '');
      const rememberMe = Boolean(remember_me);

      if (!rawIdentifier || !rawPass) {
        res.status(400).json({ error: 'Student USN and password are required.' });
        return;
      }

      const student = db
        .prepare('SELECT * FROM students WHERE UPPER(usn) = ? OR LOWER(email) = ?')
        .get(rawIdentifier.toUpperCase(), rawIdentifier.toLowerCase()) as Record<string, unknown> | undefined;

      if (!student || !verifyPassword(rawPass, String(student.password_hash))) {
        res.status(401).json({ error: 'Invalid Student USN or password.' });
        return;
      }
      if (Number(student.is_active) !== 1) {
        res.status(403).json({ error: 'Your student account has been deactivated by the administrator.' });
        return;
      }

      const activeLang = ['en', 'kn', 'hi'].includes(String(preferred_lang))
        ? String(preferred_lang)
        : String(student.preferred_lang || 'en');

      if (['en', 'kn', 'hi'].includes(String(preferred_lang))) {
        db.prepare('UPDATE students SET preferred_lang = ? WHERE id = ?').run(String(preferred_lang), student.id as number);
      }

      const token = createServerSession(
        {
          id: Number(student.id),
          role: 'student',
          email: String(student.email),
          usn: String(student.usn),
        },
        rememberMe
      );
      setSessionCookie(req, res, token, rememberMe);

      res.json({
        token,
        user: {
          id: Number(student.id),
          full_name: student.full_name,
          usn: student.usn,
          department: student.department,
          year: student.year,
          section: student.section,
          email: student.email,
          preferred_lang: activeLang,
          is_active: true,
          role: 'student',
        },
      });
    } catch (error) {
      console.error('Student login error:', error);
      res.status(500).json({ error: 'Login failed.' });
    }
  });

  app.post('/api/auth/student/forgot-password', async (req: Request, res: Response) => {
    try {
      const { email, usn } = req.body as Record<string, unknown>;
      const cleanEmail = String(email || '').trim().toLowerCase();
      const cleanUsn = String(usn || '').trim().toUpperCase();
      if (!cleanUsn || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Registered USN and valid email address are required.' });
        return;
      }

      const student = db
        .prepare('SELECT id, full_name, usn, email, is_active FROM students WHERE UPPER(usn) = ? AND LOWER(email) = ?')
        .get(cleanUsn, cleanEmail) as
        | { id: number; full_name: string; usn: string; email: string; is_active: number }
        | undefined;

      let emailSent = false;
      if (student && Number(student.is_active) === 1) {
        const rawToken = crypto.randomBytes(24).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const expiresAt = Date.now() + 15 * 60 * 1000; // 15 minutes

        db.exec('BEGIN IMMEDIATE');
        try {
          db.prepare("UPDATE password_reset_tokens SET used_at = datetime('now') WHERE student_id = ? AND used_at IS NULL").run(
            student.id
          );
          db.prepare(
            'INSERT INTO password_reset_tokens (student_id, token_hash, expires_at) VALUES (?, ?, ?)'
          ).run(student.id, tokenHash, expiresAt);
          db.prepare('UPDATE students SET password_reset_requested = 1 WHERE id = ?').run(student.id);
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }

        const originHeader = req.headers.origin;
        const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
        const proto = req.secure || req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
        const fallbackBase = host ? `${proto}://${host}` : 'http://localhost:3000';
        const resetBaseUrl = (
          process.env.FRONTEND_URL ||
          (originHeader && isOriginAllowed(req, originHeader) ? originHeader : '') ||
          process.env.APP_URL ||
          fallbackBase
        ).replace(/\/+$/, '');
        const resetUrl = `${resetBaseUrl}/?reset_token=${encodeURIComponent(rawToken)}`;

        if (isMailerConfigured()) {
          try {
            const mailRes = await sendPasswordResetEmail({
              toEmail: student.email,
              studentName: student.full_name,
              usn: student.usn,
              resetToken: rawToken,
              resetUrl,
            });
            emailSent = mailRes.sent;
          } catch (mailError) {
            console.error('Password reset email dispatch error:', mailError);
          }
        }
      }

      res.json({
        ok: true,
        emailSent,
        message: emailSent
          ? 'If a matching student account exists, a 15-minute password reset link has been sent to your registered email address.'
          : 'If matching student records exist, your password reset request has been logged for email verification / AMC Campus Hub Administrator assistance.',
      });
    } catch (error) {
      console.error('Forgot password error:', error);
      res.status(500).json({ error: 'Failed to submit reset request.' });
    }
  });

  app.post('/api/auth/student/reset-password', (req: Request, res: Response) => {
    try {
      const { token, new_password, confirm_password } = req.body as Record<string, unknown>;
      const cleanToken = String(token || '').trim();
      const rawNewPass = String(new_password || '');
      const rawConfirm = String(confirm_password || '');

      if (!cleanToken || cleanToken.length < 16) {
        res.status(400).json({ error: 'A valid password reset token is required.' });
        return;
      }
      const passwordError = validateStrongPassword(rawNewPass);
      if (passwordError) {
        res.status(400).json({ error: passwordError });
        return;
      }
      if (rawNewPass !== rawConfirm) {
        res.status(400).json({ error: 'Passwords do not match.' });
        return;
      }

      const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');
      const tokenRow = db
        .prepare('SELECT id, student_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?')
        .get(tokenHash) as
        | { id: number; student_id: number; expires_at: number; used_at: string | null }
        | undefined;

      if (!tokenRow || tokenRow.used_at !== null) {
        res.status(400).json({ error: 'Invalid or already used password reset token.' });
        return;
      }
      if (Number(tokenRow.expires_at) < Date.now()) {
        res.status(410).json({ error: 'This password reset link has expired. Please request a new reset link.' });
        return;
      }

      const passwordHash = hashPassword(rawNewPass);
      db.exec('BEGIN IMMEDIATE');
      try {
        db.prepare('UPDATE students SET password_hash = ?, password_reset_requested = 0 WHERE id = ?').run(
          passwordHash,
          tokenRow.student_id
        );
        db.prepare("UPDATE password_reset_tokens SET used_at = datetime('now') WHERE id = ?").run(tokenRow.id);
        revokeAllUserSessions(tokenRow.student_id, 'student');
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }

      res.json({
        ok: true,
        message: 'Your password has been reset successfully. Please log in with your new password.',
      });
    } catch (error) {
      console.error('Reset password error:', error);
      res.status(500).json({ error: 'Failed to reset password.' });
    }
  });

  app.get('/api/auth/admin/status', (_req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    const count = (db.prepare('SELECT COUNT(*) AS c FROM admins').get() as { c: number }).c;
    res.json({ hasClaimedAdmin: count > 0 });
  });

  app.post('/api/auth/admin/claim', (req: Request, res: Response) => {
    try {
      const { full_name, email, password, confirm_password } = req.body as Record<string, unknown>;
      const cleanName = String(full_name || '').trim();
      const cleanEmail = String(email || '').trim().toLowerCase();
      const rawPass = String(password || '');

      if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        res.status(400).json({ error: 'Valid name and email address are required.' });
        return;
      }
      const passwordError = validateStrongPassword(rawPass);
      if (passwordError) {
        res.status(400).json({ error: passwordError });
        return;
      }
      if (confirm_password !== undefined && String(confirm_password) !== rawPass) {
        res.status(400).json({ error: 'Passwords do not match.' });
        return;
      }

      db.exec('BEGIN IMMEDIATE');
      try {
        const count = (db.prepare('SELECT COUNT(*) AS c FROM admins').get() as { c: number }).c;
        if (count > 0) {
          db.exec('ROLLBACK');
          res.status(409).json({ error: 'Administrator account already exists. Please sign in with email and password.' });
          return;
        }
        const hash = hashPassword(rawPass);
        const result = db
          .prepare('INSERT INTO admins (full_name, email, role, password_hash) VALUES (?, ?, ?, ?)')
          .run(cleanName, cleanEmail, 'super_admin', hash);
        const adminId = Number(result.lastInsertRowid);
        db.exec('COMMIT');

        const token = createServerSession({ id: adminId, role: 'admin', email: cleanEmail }, true);
        setSessionCookie(req, res, token, true);
        res.status(201).json({
          token,
          user: { id: adminId, full_name: cleanName, email: cleanEmail, role: 'admin', admin_role: 'super_admin' },
        });
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    } catch (error) {
      console.error('Admin claim error:', error);
      res.status(500).json({ error: 'Failed to initialize administrator account.' });
    }
  });

  app.post('/api/auth/admin/login', (req: Request, res: Response) => {
    try {
      const { email, password } = req.body as Record<string, unknown>;
      const cleanEmail = String(email || '').trim().toLowerCase();
      const rawPass = String(password || '');

      if (!cleanEmail || !rawPass) {
        res.status(400).json({ error: 'Administrator email and password are required.' });
        return;
      }

      const adminCount = (db.prepare('SELECT COUNT(*) AS c FROM admins').get() as { c: number }).c;
      if (adminCount === 0) {
        res.status(404).json({ error: 'No administrator account exists yet. Please create the administrator account first.' });
        return;
      }

      const admin = db
        .prepare('SELECT * FROM admins WHERE LOWER(email) = ?')
        .get(cleanEmail) as Record<string, unknown> | undefined;

      if (!admin || !verifyPassword(rawPass, String(admin.password_hash))) {
        res.status(401).json({ error: 'Invalid administrator credentials.' });
        return;
      }

      const token = createServerSession({ id: Number(admin.id), role: 'admin', email: String(admin.email) }, true);
      setSessionCookie(req, res, token, true);
      res.json({
        token,
        user: {
          id: Number(admin.id),
          full_name: admin.full_name,
          email: admin.email,
          role: 'admin',
          admin_role: admin.role,
        },
      });
    } catch (error) {
      console.error('Admin login error:', error);
      res.status(500).json({ error: 'Administrator login failed.' });
    }
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    revokeSessionFromRequest(req);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.delete('/api/auth/account', requireAuth, (req: AuthRequest, res: Response) => {
    try {
      const password = String((req.body as Record<string, unknown>)?.password || '');
      if (!password) {
        res.status(400).json({ error: 'Please enter your current password to erase your account.' });
        return;
      }

      const session = req.session!;
      if (session.role === 'student') {
        const student = db
          .prepare('SELECT id, password_hash FROM students WHERE id = ?')
          .get(session.id) as { id: number; password_hash: string } | undefined;
        if (!student || !verifyPassword(password, student.password_hash)) {
          res.status(401).json({ error: 'Incorrect password.' });
          return;
        }
        db.exec('BEGIN IMMEDIATE');
        try {
          db.prepare(`
            UPDATE events
            SET registered_count = MAX(0, registered_count - 1)
            WHERE id IN (SELECT event_id FROM registrations WHERE student_id = ? AND status = 'confirmed')
          `).run(student.id);
          db.prepare('DELETE FROM teams WHERE leader_student_id = ?').run(student.id);
          db.prepare('DELETE FROM students WHERE id = ?').run(student.id);
          revokeAllUserSessions(student.id, 'student');
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
        clearSessionCookie(req, res);
        res.json({ ok: true });
        return;
      }

      if (session.role === 'admin') {
        const admin = db
          .prepare('SELECT id, password_hash FROM admins WHERE id = ?')
          .get(session.id) as { id: number; password_hash: string } | undefined;
        if (!admin || !verifyPassword(password, admin.password_hash)) {
          res.status(401).json({ error: 'Incorrect password.' });
          return;
        }
        db.exec('BEGIN IMMEDIATE');
        try {
          db.prepare('UPDATE attendance SET marked_by_admin_id = NULL WHERE marked_by_admin_id = ?').run(admin.id);
          db.prepare('DELETE FROM admins WHERE id = ?').run(admin.id);
          revokeAllUserSessions(admin.id, 'admin');
          db.exec('COMMIT');
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
        clearSessionCookie(req, res);
        res.json({ ok: true });
        return;
      }

      res.status(403).json({ error: 'Unauthorized.' });
    } catch (error) {
      console.error('Erase account error:', error);
      res.status(500).json({ error: 'Failed to erase account.' });
    }
  });

  app.patch('/api/auth/language', requireAuth, (req: AuthRequest, res: Response) => {
    const lang = String(req.body?.preferred_lang || 'en');
    if (req.session?.role === 'student' && ['en', 'kn', 'hi'].includes(lang)) {
      db.prepare('UPDATE students SET preferred_lang = ? WHERE id = ?').run(lang, req.session.id);
    }
    res.json({ ok: true });
  });

  // ==========================================
  // STUDENT ROUTES
  // ==========================================
  app.put('/api/student/profile', requireStudent, (req: AuthRequest, res: Response) => {
    try {
      const studentId = req.session!.id;
      const { full_name, usn, department, year, section, preferred_lang } = req.body as Record<string, unknown>;
      const cleanName = String(full_name || '').trim();
      const cleanUsn = String(usn || '').trim().toUpperCase();
      const cleanDept = String(department || '').trim();
      const numYear = Number(year);
      const cleanSection = String(section || '').trim().toUpperCase();
      const lang = ['en', 'kn', 'hi'].includes(String(preferred_lang)) ? String(preferred_lang) : 'en';

      if (!cleanName || cleanName.length < 2) {
        res.status(400).json({ error: 'Full name is required.' });
        return;
      }
      if (!/^[A-Z0-9]{6,15}$/.test(cleanUsn)) {
        res.status(400).json({ error: 'Enter a valid alphanumeric USN (6 to 15 characters).' });
        return;
      }
      if (!cleanDept || !cleanSection || ![1, 2, 3, 4].includes(numYear)) {
        res.status(400).json({ error: 'Valid department, year (1-4), and section are required.' });
        return;
      }

      const duplicateUsn = db
        .prepare('SELECT id FROM students WHERE UPPER(usn) = ? AND id != ?')
        .get(cleanUsn, studentId);
      if (duplicateUsn) {
        res.status(409).json({ error: 'Another student account already uses this USN.' });
        return;
      }

      db.prepare(`
        UPDATE students
        SET full_name = ?, usn = ?, department = ?, year = ?, section = ?, preferred_lang = ?
        WHERE id = ?
      `).run(cleanName, cleanUsn, cleanDept, numYear, cleanSection, lang, studentId);

      const updated = db
        .prepare(
          'SELECT id, full_name, usn, department, year, section, email, preferred_lang, is_active FROM students WHERE id = ?'
        )
        .get(studentId) as Record<string, unknown>;

      res.json({ user: { ...updated, is_active: Boolean(updated.is_active), role: 'student' } });
    } catch (error) {
      console.error('Update student profile error:', error);
      res.status(500).json({ error: 'Failed to update student profile.' });
    }
  });

  app.get('/api/student/dashboard', requireStudent, (req: AuthRequest, res: Response) => {
    try {
      const studentId = req.session!.id;
      const registrations = db
        .prepare(`
          SELECT
            r.*,
            s.full_name AS student_name, s.usn AS student_usn, s.department AS student_department,
            e.title_en, e.title_kn, e.title_hi,
            e.event_date, e.start_time, e.end_time, e.status AS event_status, e.is_team_event,
            c.name_en AS category_name_en, c.name_kn AS category_name_kn, c.name_hi AS category_name_hi,
            v.name_en AS venue_name_en, v.name_kn AS venue_name_kn, v.name_hi AS venue_name_hi,
            v.building_name, v.floor_number, v.room_number,
            t.team_name,
            a.marked_at AS attendance_marked_at,
            cert.certificate_code, cert.issued_at AS certificate_issued_at
          FROM registrations r
          JOIN students s ON r.student_id = s.id
          JOIN events e ON r.event_id = e.id
          JOIN event_categories c ON e.category_id = c.id
          JOIN venues v ON e.venue_id = v.id
          LEFT JOIN teams t ON r.team_id = t.id
          LEFT JOIN attendance a ON a.registration_id = r.id
          LEFT JOIN certificates cert ON cert.registration_id = r.id
          WHERE r.student_id = ?
          ORDER BY r.registered_at DESC
        `)
        .all(studentId) as Array<Record<string, unknown>>;

      const teamMembersStmt = db.prepare('SELECT member_name, member_usn, is_leader FROM team_members WHERE team_id = ?');
      const enrichedRegistrations = registrations.map((r) => {
        const membersRaw = r.team_id ? (teamMembersStmt.all(Number(r.team_id)) as Array<Record<string, unknown>>) : [];
        return {
          ...r,
          is_team_event: Boolean(r.is_team_event),
          team_members: membersRaw.map((m) => ({
            member_name: String(m.member_name),
            member_usn: String(m.member_usn),
            is_leader: Boolean(m.is_leader),
          })),
        };
      });

      const waitingList = db
        .prepare(`
          SELECT
            w.*,
            e.title_en, e.title_kn, e.title_hi, e.event_date, e.start_time, e.end_time
          FROM waiting_list w
          JOIN events e ON w.event_id = e.id
          WHERE w.student_id = ? AND w.status IN ('waiting', 'offered')
          ORDER BY w.created_at DESC
        `)
        .all(studentId);

      const notificationsRaw = db
        .prepare(`
          SELECT * FROM notifications
          WHERE student_id = ? OR student_id IS NULL
          ORDER BY created_at DESC
          LIMIT 50
        `)
        .all(studentId) as Array<Record<string, unknown>>;
      const notifications = notificationsRaw.map((n) => ({
        ...n,
        is_read: Boolean(n.is_read),
      }));

      const certificates = db
        .prepare(`
          SELECT
            cert.*,
            e.title_en, e.title_kn, e.title_hi, e.event_date,
            s.full_name AS student_name, s.usn, s.department
          FROM certificates cert
          JOIN events e ON cert.event_id = e.id
          JOIN students s ON cert.student_id = s.id
          WHERE cert.student_id = ?
          ORDER BY cert.issued_at DESC
        `)
        .all(studentId);

      const feedbackRows = db
        .prepare('SELECT event_id, rating, overall_experience, comments, suggestions, created_at FROM feedback WHERE student_id = ?')
        .all(studentId);

      res.json({
        registrations: enrichedRegistrations,
        waitingList,
        notifications,
        certificates,
        feedbacks: feedbackRows,
      });
    } catch (error) {
      console.error('Student dashboard error:', error);
      res.status(500).json({ error: 'Failed to load student dashboard.' });
    }
  });

  app.post('/api/student/events/:eventId/register', requireStudent, (req: AuthRequest, res: Response) => {
    const studentId = req.session!.id;
    const eventId = Number(req.params.eventId);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      res.status(400).json({ error: 'Invalid event ID.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as Record<string, unknown> | undefined;
      if (!student) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Student account not found.' });
        return;
      }

      const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as Record<string, unknown> | undefined;
      if (!event) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Event not found.' });
        return;
      }
      if (event.status !== 'upcoming') {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Registration is only available for upcoming events.' });
        return;
      }
      if (String(event.registration_deadline) < getTodayIsoDate()) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Registration deadline has passed.' });
        return;
      }

      const existingReg = db
        .prepare("SELECT id FROM registrations WHERE event_id = ? AND student_id = ? AND status = 'confirmed'")
        .get(eventId, studentId);
      if (existingReg) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'You are already registered for this event.' });
        return;
      }

      const maxSeats = Number(event.max_seats);
      const regCount = Number(event.registered_count);
      if (regCount >= maxSeats) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'Registration is full. Please join the waiting list.' });
        return;
      }

      let teamId: number | null = null;
      if (Number(event.is_team_event) === 1) {
        const teamName = String(req.body?.team_name || '').trim();
        const members = Array.isArray(req.body?.members) ? (req.body.members as Array<Record<string, unknown>>) : [];
        const minSize = Number(event.min_team_size);
        const maxSize = Number(event.max_team_size);

        if (!teamName || teamName.length < 2) {
          db.exec('ROLLBACK');
          res.status(400).json({ error: 'Team name is required for this event.' });
          return;
        }
        if (members.length < minSize || members.length > maxSize) {
          db.exec('ROLLBACK');
          res.status(400).json({ error: `Team must have between ${minSize} and ${maxSize} members.` });
          return;
        }

        const dupTeam = db.prepare('SELECT id FROM teams WHERE event_id = ? AND LOWER(team_name) = ?').get(eventId, teamName.toLowerCase());
        if (dupTeam) {
          db.exec('ROLLBACK');
          res.status(409).json({ error: 'A team with this name is already registered for this event.' });
          return;
        }

        const seenUsns = new Set<string>();
        const cleanedMembers: Array<{ name: string; usn: string; isLeader: number }> = [];
        let leaderCount = 0;
        for (const m of members) {
          const mName = String(m.member_name || '').trim();
          const mUsn = String(m.member_usn || '').trim().toUpperCase();
          const isLeader = m.is_leader ? 1 : 0;
          if (!mName || !/^[A-Z0-9]{6,15}$/.test(mUsn)) {
            db.exec('ROLLBACK');
            res.status(400).json({ error: 'Every team member needs a valid name and USN.' });
            return;
          }
          if (seenUsns.has(mUsn)) {
            db.exec('ROLLBACK');
            res.status(400).json({ error: `Duplicate USN in team: ${mUsn}` });
            return;
          }
          seenUsns.add(mUsn);
          if (isLeader) leaderCount++;
          cleanedMembers.push({ name: mName, usn: mUsn, isLeader });
        }
        if (leaderCount !== 1) {
          db.exec('ROLLBACK');
          res.status(400).json({ error: 'Please designate exactly one team leader.' });
          return;
        }

        const teamRes = db
          .prepare('INSERT INTO teams (event_id, team_name, leader_student_id) VALUES (?, ?, ?)')
          .run(eventId, teamName, studentId);
        teamId = Number(teamRes.lastInsertRowid);
        const insMember = db.prepare(
          'INSERT INTO team_members (team_id, member_name, member_usn, is_leader) VALUES (?, ?, ?, ?)'
        );
        for (const cm of cleanedMembers) {
          insMember.run(teamId, cm.name, cm.usn, cm.isLeader);
        }
      }

      const regCode = generateUniqueCode('AMC');
      const qrPayload = signQrPayload(regCode, eventId, studentId, String(student.usn));

      const regRes = db
        .prepare(`
          INSERT INTO registrations (registration_code, event_id, student_id, team_id, qr_payload, status)
          VALUES (?, ?, ?, ?, ?, 'confirmed')
        `)
        .run(regCode, eventId, studentId, teamId, qrPayload);

      db.prepare('UPDATE events SET registered_count = registered_count + 1 WHERE id = ?').run(eventId);
      db.prepare("UPDATE waiting_list SET status = 'confirmed' WHERE event_id = ? AND student_id = ? AND status IN ('waiting', 'offered')").run(
        eventId,
        studentId
      );

      db.prepare(`
        INSERT INTO notifications (student_id, title_en, title_kn, title_hi, message_en, message_kn, message_hi, notif_type)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'registration')
      `).run(
        studentId,
        `Confirmed: ${event.title_en}`,
        `ದೃಢೀಕರಿಸಲಾಗಿದೆ: ${event.title_kn}`,
        `पुष्ट: ${event.title_hi}`,
        `Registration ${regCode} confirmed for ${event.title_en} on ${event.event_date}. Your QR ticket is ready.`,
        `${event.title_kn} (${event.event_date}) ಗಾಗಿ ನೋಂದಣಿ ${regCode} ದೃಢೀಕರಿಸಲಾಗಿದೆ.`,
        `${event.title_hi} (${event.event_date}) के लिए पंजीकरण ${regCode} की पुष्टि हो गई है।`
      );

      const newRegId = Number(regRes.lastInsertRowid);
      const joinedReg = db
        .prepare(`
          SELECT
            r.*,
            s.full_name AS student_name, s.usn AS student_usn, s.department AS student_department,
            e.title_en, e.title_kn, e.title_hi,
            e.event_date, e.start_time, e.end_time, e.status AS event_status, e.is_team_event,
            c.name_en AS category_name_en, c.name_kn AS category_name_kn, c.name_hi AS category_name_hi,
            v.name_en AS venue_name_en, v.name_kn AS venue_name_kn, v.name_hi AS venue_name_hi,
            v.building_name, v.floor_number, v.room_number,
            t.team_name,
            NULL AS attendance_marked_at,
            NULL AS certificate_code,
            NULL AS certificate_issued_at
          FROM registrations r
          JOIN students s ON r.student_id = s.id
          JOIN events e ON r.event_id = e.id
          JOIN event_categories c ON e.category_id = c.id
          JOIN venues v ON e.venue_id = v.id
          LEFT JOIN teams t ON r.team_id = t.id
          WHERE r.id = ?
        `)
        .get(newRegId) as Record<string, unknown>;

      const membersRaw = teamId
        ? (db.prepare('SELECT member_name, member_usn, is_leader FROM team_members WHERE team_id = ?').all(teamId) as Array<
            Record<string, unknown>
          >)
        : [];

      db.exec('COMMIT');
      res.status(201).json({
        registration: {
          ...joinedReg,
          is_team_event: Boolean(joinedReg.is_team_event),
          team_members: membersRaw.map((m) => ({
            member_name: String(m.member_name),
            member_usn: String(m.member_usn),
            is_leader: Boolean(m.is_leader),
          })),
        },
      });
    } catch (error) {
      db.exec('ROLLBACK');
      console.error('Event registration error:', error);
      res.status(500).json({ error: 'Registration transaction failed.' });
    }
  });

  app.post('/api/student/events/:eventId/waitlist', requireStudent, (req: AuthRequest, res: Response) => {
    const studentId = req.session!.id;
    const eventId = Number(req.params.eventId);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      res.status(400).json({ error: 'Invalid event ID.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as Record<string, unknown> | undefined;
      if (!event || event.status !== 'upcoming') {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Upcoming event not found.' });
        return;
      }
      if (Number(event.registered_count) < Number(event.max_seats)) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Seats are still available; please register directly.' });
        return;
      }
      const existingReg = db
        .prepare("SELECT id FROM registrations WHERE event_id = ? AND student_id = ? AND status = 'confirmed'")
        .get(eventId, studentId);
      if (existingReg) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'You are already registered for this event.' });
        return;
      }
      const existingWait = db
        .prepare("SELECT id FROM waiting_list WHERE event_id = ? AND student_id = ? AND status IN ('waiting', 'offered')")
        .get(eventId, studentId);
      if (existingWait) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'You are already on the waiting list for this event.' });
        return;
      }

      const maxPosRow = db
        .prepare('SELECT COALESCE(MAX(position), 0) AS max_pos FROM waiting_list WHERE event_id = ?')
        .get(eventId) as { max_pos: number };
      const nextPos = Number(maxPosRow.max_pos) + 1;

      db.prepare("INSERT INTO waiting_list (event_id, student_id, position, status) VALUES (?, ?, ?, 'waiting')").run(
        eventId,
        studentId,
        nextPos
      );

      db.prepare(`
        INSERT INTO notifications (student_id, title_en, title_kn, title_hi, message_en, message_kn, message_hi, notif_type)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'waitlist')
      `).run(
        studentId,
        `Waiting List #${nextPos}: ${event.title_en}`,
        `ನಿರೀಕ್ಷಣಾ ಪಟ್ಟಿ #${nextPos}: ${event.title_kn}`,
        `प्रतीक्षा सूची #${nextPos}: ${event.title_hi}`,
        `You are #${nextPos} on the waiting list for ${event.title_en}. We will notify you if a seat opens.`,
        `${event.title_kn} ನಿರೀಕ್ಷಣಾ ಪಟ್ಟಿಯಲ್ಲಿ ನೀವು #${nextPos} ನೇ ಸ್ಥಾನದಲ್ಲಿದ್ದೀರಿ.`,
        `${event.title_hi} की प्रतीक्षा सूची में आप #${nextPos} स्थान पर हैं।`
      );

      db.exec('COMMIT');
      res.status(201).json({ position: nextPos });
    } catch (error) {
      db.exec('ROLLBACK');
      console.error('Waitlist error:', error);
      res.status(500).json({ error: 'Failed to join waiting list.' });
    }
  });

  app.post('/api/student/waitlist/:id/confirm', requireStudent, (req: AuthRequest, res: Response) => {
    const studentId = req.session!.id;
    const waitId = Number(req.params.id);

    db.exec('BEGIN IMMEDIATE');
    try {
      const waitRow = db
        .prepare('SELECT * FROM waiting_list WHERE id = ? AND student_id = ?')
        .get(waitId, studentId) as Record<string, unknown> | undefined;

      if (!waitRow || waitRow.status !== 'offered') {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'No active seat offer found for this waiting list entry.' });
        return;
      }
      if (waitRow.offer_expires_at && new Date(String(waitRow.offer_expires_at)).getTime() < Date.now()) {
        db.prepare("UPDATE waiting_list SET status = 'expired' WHERE id = ?").run(waitId);
        db.exec('COMMIT');
        res.status(410).json({ error: 'Your waiting list seat offer has expired.' });
        return;
      }

      const eventId = Number(waitRow.event_id);
      const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as Record<string, unknown>;
      if (Number(event.registered_count) >= Number(event.max_seats)) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'Event capacity is currently full.' });
        return;
      }

      const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId) as Record<string, unknown>;
      const regCode = generateUniqueCode('AMC');
      const qrPayload = signQrPayload(regCode, eventId, studentId, String(student.usn));

      db.prepare(`
        INSERT INTO registrations (registration_code, event_id, student_id, qr_payload, status)
        VALUES (?, ?, ?, ?, 'confirmed')
      `).run(regCode, eventId, studentId, qrPayload);

      db.prepare('UPDATE events SET registered_count = registered_count + 1 WHERE id = ?').run(eventId);
      db.prepare("UPDATE waiting_list SET status = 'confirmed' WHERE id = ?").run(waitId);

      db.prepare(`
        INSERT INTO notifications (student_id, title_en, title_kn, title_hi, message_en, message_kn, message_hi, notif_type)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'registration')
      `).run(
        studentId,
        `Seat Claimed: ${event.title_en}`,
        `ಆಸನ ದೃಢೀಕರಿಸಲಾಗಿದೆ: ${event.title_kn}`,
        `सीट की पुष्टि: ${event.title_hi}`,
        `Your waiting list seat for ${event.title_en} is confirmed (${regCode}).`,
        `${event.title_kn} ಗಾಗಿ ನಿಮ್ಮ ನಿರೀಕ್ಷಣಾ ಪಟ್ಟಿ ಆಸನ ದೃಢೀಕರಿಸಲಾಗಿದೆ (${regCode}).`,
        `${event.title_hi} के लिए आपकी प्रतीक्षा सूची सीट की पुष्टि हो गई है (${regCode})।`
      );

      db.exec('COMMIT');
      res.json({ ok: true, registration_code: regCode });
    } catch (error) {
      db.exec('ROLLBACK');
      console.error('Waitlist confirm error:', error);
      res.status(500).json({ error: 'Could not claim waiting list seat.' });
    }
  });

  app.delete('/api/student/registrations/:id', requireStudent, (req: AuthRequest, res: Response) => {
    const studentId = req.session!.id;
    const regId = Number(req.params.id);

    db.exec('BEGIN IMMEDIATE');
    try {
      const reg = db
        .prepare("SELECT * FROM registrations WHERE id = ? AND student_id = ? AND status = 'confirmed'")
        .get(regId, studentId) as Record<string, unknown> | undefined;

      if (!reg) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Active registration not found.' });
        return;
      }

      const eventId = Number(reg.event_id);
      const event = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as Record<string, unknown>;

      db.prepare("UPDATE registrations SET status = 'cancelled' WHERE id = ?").run(regId);
      db.prepare('UPDATE events SET registered_count = MAX(0, registered_count - 1) WHERE id = ?').run(eventId);

      // Promote next waiting-list student
      const nextWait = db
        .prepare("SELECT * FROM waiting_list WHERE event_id = ? AND status = 'waiting' ORDER BY position ASC LIMIT 1")
        .get(eventId) as Record<string, unknown> | undefined;

      if (nextWait) {
        const settings = getSettingsMap();
        const hours = Math.max(1, Number(settings.waitlist_claim_hours || 12));
        const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();
        db.prepare("UPDATE waiting_list SET status = 'offered', offer_expires_at = ? WHERE id = ?").run(
          expiresAt,
          Number(nextWait.id)
        );
        db.prepare(`
          INSERT INTO notifications (student_id, title_en, title_kn, title_hi, message_en, message_kn, message_hi, notif_type)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'waitlist_offer')
        `).run(
          Number(nextWait.student_id),
          `Seat Available: ${event.title_en}`,
          `ಆಸನ ಲಭ್ಯವಿದೆ: ${event.title_kn}`,
          `सीट उपलब्ध है: ${event.title_hi}`,
          `A seat opened up for ${event.title_en}! Confirm within ${hours} hours from your Student Dashboard.`,
          `${event.title_kn} ಗಾಗಿ ಆಸನ ಲಭ್ಯವಿದೆ! ${hours} ಗಂಟೆಗಳಲ್ಲಿ ದೃಢೀಕರಿಸಿ.`,
          `${event.title_hi} के लिए एक सीट खाली हुई है! ${hours} घंटों के भीतर पुष्टि करें।`
        );
      }

      db.exec('COMMIT');
      res.json({ ok: true });
    } catch (error) {
      db.exec('ROLLBACK');
      console.error('Cancel registration error:', error);
      res.status(500).json({ error: 'Failed to cancel registration.' });
    }
  });

  app.post('/api/student/notifications/read', requireStudent, (req: AuthRequest, res: Response) => {
    const studentId = req.session!.id;
    const notifId = req.body?.id ? Number(req.body.id) : null;
    if (notifId) {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND student_id = ?').run(notifId, studentId);
    } else {
      db.prepare('UPDATE notifications SET is_read = 1 WHERE student_id = ?').run(studentId);
    }
    res.json({ ok: true });
  });

  app.post('/api/student/events/:eventId/feedback', requireStudent, (req: AuthRequest, res: Response) => {
    try {
      const studentId = req.session!.id;
      const eventId = Number(req.params.eventId);
      const rating = Number(req.body?.rating);
      const overallExperience = String(req.body?.overall_experience || '').trim();
      const comments = String(req.body?.comments || '').trim();
      const suggestions = String(req.body?.suggestions || '').trim();

      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        res.status(400).json({ error: 'Rating must be between 1 and 5.' });
        return;
      }
      if (!overallExperience || !comments) {
        res.status(400).json({ error: 'Overall experience and comments are required.' });
        return;
      }

      const event = db.prepare('SELECT status FROM events WHERE id = ?').get(eventId) as { status: string } | undefined;
      if (!event || event.status !== 'completed') {
        res.status(400).json({ error: 'Feedback can only be submitted after an event is completed.' });
        return;
      }

      db.prepare(`
        INSERT INTO feedback (event_id, student_id, rating, overall_experience, comments, suggestions)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(event_id, student_id) DO UPDATE SET
          rating = excluded.rating,
          overall_experience = excluded.overall_experience,
          comments = excluded.comments,
          suggestions = excluded.suggestions
      `).run(eventId, studentId, rating, overallExperience, comments, suggestions);

      res.status(201).json({ ok: true });
    } catch (error) {
      console.error('Feedback error:', error);
      res.status(500).json({ error: 'Failed to submit feedback.' });
    }
  });

  // ==========================================
  // ADMIN ROUTES
  // ==========================================
  app.get('/api/admin/overview', requireAdmin, (_req: AuthRequest, res: Response) => {
    try {
      const totalStudents = (db.prepare('SELECT COUNT(*) AS c FROM students').get() as { c: number }).c;
      const totalEvents = (db.prepare('SELECT COUNT(*) AS c FROM events').get() as { c: number }).c;
      const totalConfirmedRegs = (
        db.prepare("SELECT COUNT(*) AS c FROM registrations WHERE status = 'confirmed'").get() as { c: number }
      ).c;
      const totalEventSeatSum = (
        db.prepare('SELECT COALESCE(SUM(registered_count), 0) AS s FROM events').get() as { s: number }
      ).s;
      const totalAttendance = (db.prepare('SELECT COUNT(*) AS c FROM attendance').get() as { c: number }).c;
      const upcomingEvents = (
        db.prepare("SELECT COUNT(*) AS c FROM events WHERE status = 'upcoming'").get() as { c: number }
      ).c;
      const completedEvents = (
        db.prepare("SELECT COUNT(*) AS c FROM events WHERE status = 'completed'").get() as { c: number }
      ).c;
      const fullyBookedEvents = (
        db.prepare("SELECT COUNT(*) AS c FROM events WHERE registered_count >= max_seats AND status = 'upcoming'").get() as {
          c: number;
        }
      ).c;
      const totalCertificates = (db.prepare('SELECT COUNT(*) AS c FROM certificates').get() as { c: number }).c;

      const studentsRaw = db
        .prepare(
          'SELECT id, full_name, usn, department, year, section, email, preferred_lang, is_active, password_reset_requested, created_at FROM students ORDER BY password_reset_requested DESC, created_at DESC'
        )
        .all() as Array<Record<string, unknown>>;
      const students = studentsRaw.map((s) => ({
        ...s,
        is_active: Boolean(s.is_active),
        password_reset_requested: Boolean(s.password_reset_requested),
      }));

      const registrations = db
        .prepare(`
          SELECT
            r.id, r.registration_code, r.event_id, r.student_id, r.status, r.registered_at, r.qr_payload,
            s.full_name AS student_name, s.usn, s.department, s.year, s.section, s.email,
            e.title_en AS event_title, e.event_date,
            t.team_name,
            a.marked_at AS attendance_marked_at,
            cert.certificate_code
          FROM registrations r
          JOIN students s ON r.student_id = s.id
          JOIN events e ON r.event_id = e.id
          LEFT JOIN teams t ON r.team_id = t.id
          LEFT JOIN attendance a ON a.registration_id = r.id
          LEFT JOIN certificates cert ON cert.registration_id = r.id
          ORDER BY r.registered_at DESC
        `)
        .all();

      const waitingLists = db
        .prepare(`
          SELECT
            w.*,
            s.full_name AS student_name, s.usn, s.department, s.email,
            e.title_en AS event_title
          FROM waiting_list w
          JOIN students s ON w.student_id = s.id
          JOIN events e ON w.event_id = e.id
          ORDER BY w.event_id ASC, w.position ASC
        `)
        .all();

      const attendanceList = db
        .prepare(`
          SELECT
            a.*,
            r.registration_code,
            s.full_name AS student_name, s.usn, s.department,
            e.title_en AS event_title
          FROM attendance a
          JOIN registrations r ON a.registration_id = r.id
          JOIN students s ON a.student_id = s.id
          JOIN events e ON a.event_id = e.id
          ORDER BY a.marked_at DESC
        `)
        .all();

      const certificates = db
        .prepare(`
          SELECT
            cert.*,
            s.full_name AS student_name, s.usn, s.department,
            e.title_en, e.title_kn, e.title_hi, e.title_en AS event_title, e.event_date
          FROM certificates cert
          JOIN students s ON cert.student_id = s.id
          JOIN events e ON cert.event_id = e.id
          ORDER BY cert.issued_at DESC
        `)
        .all();

      const feedbacks = db
        .prepare(`
          SELECT
            f.*,
            s.full_name AS student_name, s.usn, s.department,
            e.title_en AS event_title
          FROM feedback f
          JOIN students s ON f.student_id = s.id
          JOIN events e ON f.event_id = e.id
          ORDER BY f.created_at DESC
        `)
        .all();

      // Analytics aggregations
      const eventStats = db
        .prepare(`
          SELECT
            e.id, e.title_en, e.max_seats, e.registered_count, e.status, e.event_date,
            c.name_en AS category_name,
            (SELECT COUNT(*) FROM attendance a WHERE a.event_id = e.id) AS attendance_count,
            (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.status = 'confirmed') AS live_registrations
          FROM events e
          JOIN event_categories c ON e.category_id = c.id
          ORDER BY e.registered_count DESC
        `)
        .all();

      const deptStats = db
        .prepare(`
          SELECT department, COUNT(*) AS count
          FROM students
          GROUP BY department
          ORDER BY count DESC
        `)
        .all();

      res.json({
        kpis: {
          totalStudents,
          totalEvents,
          totalRegistrations: totalConfirmedRegs,
          liveStudentRegistrations: totalConfirmedRegs,
          totalSeatOccupancy: totalEventSeatSum,
          totalAttendance,
          upcomingEvents,
          completedEvents,
          fullyBookedEvents,
          totalCertificates,
        },
        students,
        registrations,
        waitingLists,
        attendanceList,
        certificates,
        feedbacks,
        analytics: {
          eventStats,
          deptStats,
        },
      });
    } catch (error) {
      console.error('Admin overview error:', error);
      res.status(500).json({ error: 'Failed to load admin overview.' });
    }
  });

  app.post('/api/admin/events', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const b = req.body as Record<string, unknown>;
      if (!isValidImageInput(b.image_url)) {
        res.status(400).json({ error: 'Invalid event image format or size (max 2MB PNG/JPEG/WebP).' });
        return;
      }
      const maxSeats = Number(b.max_seats);
      if (!b.title_en || !b.event_date || !b.registration_deadline || !Number.isInteger(maxSeats) || maxSeats < 1) {
        res.status(400).json({ error: 'Title, event date, deadline, and valid capacity are required.' });
        return;
      }

      const result = db
        .prepare(`
          INSERT INTO events (
            category_id, venue_id, title_en, title_kn, title_hi,
            description_en, description_kn, description_hi,
            event_date, start_time, end_time, registration_deadline,
            department, max_seats, registered_count,
            is_team_event, min_team_size, max_team_size,
            is_featured, is_sample, status, image_url, visual_theme
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          Number(b.category_id),
          Number(b.venue_id),
          String(b.title_en).trim(),
          String(b.title_kn || b.title_en).trim(),
          String(b.title_hi || b.title_en).trim(),
          String(b.description_en || '').trim(),
          String(b.description_kn || b.description_en || '').trim(),
          String(b.description_hi || b.description_en || '').trim(),
          String(b.event_date),
          String(b.start_time || '10:00'),
          String(b.end_time || '13:00'),
          String(b.registration_deadline),
          String(b.department || 'All Departments'),
          maxSeats,
          b.is_team_event ? 1 : 0,
          Number(b.min_team_size || 1),
          Number(b.max_team_size || 1),
          b.is_featured ? 1 : 0,
          0,
          String(b.status || 'upcoming'),
          b.image_url ? String(b.image_url) : null,
          String(b.visual_theme || 'navy')
        );

      res.status(201).json({ id: Number(result.lastInsertRowid) });
    } catch (error) {
      console.error('Create event error:', error);
      res.status(500).json({ error: 'Failed to create event.' });
    }
  });

  app.put('/api/admin/events/:id', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const eventId = Number(req.params.id);
      const b = req.body as Record<string, unknown>;
      if (!isValidImageInput(b.image_url)) {
        res.status(400).json({ error: 'Invalid event image format or size.' });
        return;
      }
      const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId) as Record<string, unknown> | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Event not found.' });
        return;
      }

      const maxSeats = Number(b.max_seats ?? existing.max_seats);
      if (maxSeats < Number(existing.registered_count)) {
        res.status(400).json({ error: 'Maximum seats cannot be less than current registered count.' });
        return;
      }

      db.prepare(`
        UPDATE events SET
          category_id = ?, venue_id = ?,
          title_en = ?, title_kn = ?, title_hi = ?,
          description_en = ?, description_kn = ?, description_hi = ?,
          event_date = ?, start_time = ?, end_time = ?, registration_deadline = ?,
          department = ?, max_seats = ?,
          is_team_event = ?, min_team_size = ?, max_team_size = ?,
          is_featured = ?, is_sample = ?, status = ?, image_url = ?
        WHERE id = ?
      `).run(
        Number(b.category_id ?? existing.category_id),
        Number(b.venue_id ?? existing.venue_id),
        String(b.title_en ?? existing.title_en).trim(),
        String(b.title_kn ?? existing.title_kn).trim(),
        String(b.title_hi ?? existing.title_hi).trim(),
        String(b.description_en ?? existing.description_en).trim(),
        String(b.description_kn ?? existing.description_kn).trim(),
        String(b.description_hi ?? existing.description_hi).trim(),
        String(b.event_date ?? existing.event_date),
        String(b.start_time ?? existing.start_time),
        String(b.end_time ?? existing.end_time),
        String(b.registration_deadline ?? existing.registration_deadline),
        String(b.department ?? existing.department),
        maxSeats,
        b.is_team_event !== undefined ? (b.is_team_event ? 1 : 0) : Number(existing.is_team_event),
        Number(b.min_team_size ?? existing.min_team_size),
        Number(b.max_team_size ?? existing.max_team_size),
        b.is_featured !== undefined ? (b.is_featured ? 1 : 0) : Number(existing.is_featured),
        b.is_sample !== undefined ? (b.is_sample ? 1 : 0) : 0,
        String(b.status ?? existing.status),
        b.image_url !== undefined
          ? b.image_url
            ? String(b.image_url)
            : null
          : existing.image_url
          ? String(existing.image_url)
          : null,
        eventId
      );

      res.json({ ok: true });
    } catch (error) {
      console.error('Update event error:', error);
      res.status(500).json({ error: 'Failed to update event.' });
    }
  });

  app.delete('/api/admin/events/:id', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      db.prepare('DELETE FROM events WHERE id = ?').run(Number(req.params.id));
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete event error:', error);
      res.status(500).json({ error: 'Failed to delete event.' });
    }
  });

  app.post('/api/admin/categories', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { name_en, name_kn, name_hi } = req.body as Record<string, unknown>;
      const cleanEn = String(name_en || '').trim();
      if (!cleanEn) {
        res.status(400).json({ error: 'Category name is required.' });
        return;
      }
      const slug = cleanEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const result = db
        .prepare('INSERT INTO event_categories (slug, name_en, name_kn, name_hi) VALUES (?, ?, ?, ?)')
        .run(slug, cleanEn, String(name_kn || cleanEn).trim(), String(name_hi || cleanEn).trim());
      res.status(201).json({ id: Number(result.lastInsertRowid) });
    } catch (error) {
      console.error('Create category error:', error);
      res.status(500).json({ error: 'Failed to create category.' });
    }
  });

  app.post('/api/admin/venues', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const b = req.body as Record<string, unknown>;
      const nameEn = String(b.name_en || '').trim();
      const buildingName = String(b.building_name || '').trim();
      if (!nameEn || !buildingName) {
        res.status(400).json({ error: 'Venue name and building name are required.' });
        return;
      }
      const roomNumber = String(b.room_number || '').trim() || 'Main Hall';
      const floorNumber = String(b.floor_number || '').trim() || 'Ground Floor';
      const capacity = Math.max(1, Number(b.capacity) || 100);
      const mapX = Number.isFinite(Number(b.map_x)) ? Number(b.map_x) : 50;
      const mapY = Number.isFinite(Number(b.map_y)) ? Number(b.map_y) : 50;
      const lat =
        b.lat !== undefined && b.lat !== null && b.lat !== '' && Number.isFinite(Number(b.lat))
          ? Number(b.lat)
          : Number((12.82848 + (50 - mapY) * 0.000018).toFixed(6));
      const lng =
        b.lng !== undefined && b.lng !== null && b.lng !== '' && Number.isFinite(Number(b.lng))
          ? Number(b.lng)
          : Number((77.58892 + (mapX - 50) * 0.000022).toFixed(6));

      const result = db
        .prepare(`
          INSERT INTO venues (
            name_en, name_kn, name_hi, building_name, floor_number, room_number,
            venue_type, capacity, map_x, map_y, lat, lng, is_placeholder, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
        `)
        .run(
          nameEn,
          String(b.name_kn || nameEn).trim(),
          String(b.name_hi || nameEn).trim(),
          buildingName,
          floorNumber,
          roomNumber,
          String(b.venue_type || 'Seminar Hall').trim(),
          capacity,
          mapX,
          mapY,
          lat,
          lng,
          String(b.notes || '').trim()
        );
      res.status(201).json({ id: Number(result.lastInsertRowid) });
    } catch (error) {
      console.error('Create venue error:', error);
      res.status(500).json({ error: 'Failed to create venue.' });
    }
  });

  app.put('/api/admin/venues/:id', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const b = req.body as Record<string, unknown>;
      const nameEn = String(b.name_en || '').trim();
      const buildingName = String(b.building_name || '').trim();
      if (!nameEn || !buildingName) {
        res.status(400).json({ error: 'Venue name and building name are required.' });
        return;
      }
      const roomNumber = String(b.room_number || '').trim() || 'Main Hall';
      const floorNumber = String(b.floor_number || '').trim() || 'Ground Floor';
      const capacity = Math.max(1, Number(b.capacity) || 100);
      const mapX = Number.isFinite(Number(b.map_x)) ? Number(b.map_x) : 50;
      const mapY = Number.isFinite(Number(b.map_y)) ? Number(b.map_y) : 50;
      const lat =
        b.lat !== undefined && b.lat !== null && b.lat !== '' && Number.isFinite(Number(b.lat))
          ? Number(b.lat)
          : Number((12.82848 + (50 - mapY) * 0.000018).toFixed(6));
      const lng =
        b.lng !== undefined && b.lng !== null && b.lng !== '' && Number.isFinite(Number(b.lng))
          ? Number(b.lng)
          : Number((77.58892 + (mapX - 50) * 0.000022).toFixed(6));

      db.prepare(`
        UPDATE venues SET
          name_en = ?, name_kn = ?, name_hi = ?,
          building_name = ?, floor_number = ?, room_number = ?,
          venue_type = ?, capacity = ?, map_x = ?, map_y = ?,
          lat = ?, lng = ?,
          is_placeholder = 0, notes = ?
        WHERE id = ?
      `).run(
        nameEn,
        String(b.name_kn || nameEn).trim(),
        String(b.name_hi || nameEn).trim(),
        buildingName,
        floorNumber,
        roomNumber,
        String(b.venue_type || 'Auditorium').trim(),
        capacity,
        mapX,
        mapY,
        lat,
        lng,
        String(b.notes || '').trim(),
        id
      );
      res.json({ ok: true });
    } catch (error) {
      console.error('Update venue error:', error);
      res.status(500).json({ error: 'Failed to update venue.' });
    }
  });

  app.delete('/api/admin/venues/:id', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const usedCount = (
        db.prepare('SELECT COUNT(*) AS c FROM events WHERE venue_id = ?').get(id) as { c: number }
      ).c;
      if (usedCount > 0) {
        res.status(409).json({
          error: `Cannot delete venue because ${usedCount} event(s) are assigned to it. Reassign those events first.`,
        });
        return;
      }
      db.prepare('DELETE FROM venues WHERE id = ?').run(id);
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete venue error:', error);
      res.status(500).json({ error: 'Failed to delete venue.' });
    }
  });

  app.post('/api/admin/attendance/scan', requireAdmin, (req: AuthRequest, res: Response) => {
    const rawCode = String(req.body?.qr_input || '').trim();
    const expectedEventId = req.body?.event_id ? Number(req.body.event_id) : null;
    if (!rawCode) {
      res.status(400).json({ error: 'QR code payload or Registration ID is required.' });
      return;
    }

    const { regCode, validSig } = verifyQrPayload(rawCode);
    if (!validSig) {
      res.status(400).json({ error: 'Invalid or tampered QR ticket signature.' });
      return;
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const reg = db
        .prepare(`
          SELECT
            r.*,
            s.full_name AS student_name, s.usn, s.department, s.year, s.section,
            e.title_en, e.title_kn, e.title_hi, e.event_date
          FROM registrations r
          JOIN students s ON r.student_id = s.id
          JOIN events e ON r.event_id = e.id
          WHERE UPPER(r.registration_code) = ?
        `)
        .get(regCode.toUpperCase()) as Record<string, unknown> | undefined;

      if (!reg) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: `Registration ${regCode} not found.` });
        return;
      }
      if (reg.status !== 'confirmed') {
        db.exec('ROLLBACK');
        res.status(400).json({ error: `Registration ${regCode} has been cancelled.` });
        return;
      }
      if (expectedEventId && Number(reg.event_id) !== expectedEventId) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: `Ticket belongs to "${reg.title_en}", not the selected event.` });
        return;
      }

      const alreadyMarked = db
        .prepare('SELECT * FROM attendance WHERE registration_id = ?')
        .get(Number(reg.id)) as Record<string, unknown> | undefined;
      if (alreadyMarked) {
        db.exec('ROLLBACK');
        res.status(409).json({
          error: `Attendance already marked for ${reg.student_name} (${reg.usn}) at ${alreadyMarked.marked_at}.`,
          student: reg,
        });
        return;
      }

      const adminId = req.session!.id > 0 ? req.session!.id : null;
      db.prepare(`
        INSERT INTO attendance (registration_id, event_id, student_id, marked_by_admin_id)
        VALUES (?, ?, ?, ?)
      `).run(Number(reg.id), Number(reg.event_id), Number(reg.student_id), adminId);

      // Automatically issue participation certificate upon verified attendance
      const existingCert = db
        .prepare('SELECT certificate_code FROM certificates WHERE registration_id = ?')
        .get(Number(reg.id)) as { certificate_code: string } | undefined;

      const certCode = existingCert ? existingCert.certificate_code : generateUniqueCode('AMCEC-CERT');
      if (!existingCert) {
        db.prepare(`
          INSERT INTO certificates (certificate_code, registration_id, event_id, student_id)
          VALUES (?, ?, ?, ?)
        `).run(certCode, Number(reg.id), Number(reg.event_id), Number(reg.student_id));
      }

      db.prepare(`
        INSERT INTO notifications (student_id, title_en, title_kn, title_hi, message_en, message_kn, message_hi, notif_type)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'attendance')
      `).run(
        Number(reg.student_id),
        `Attendance & Certificate Ready: ${reg.title_en}`,
        `ಹಾಜರಾತಿ ಮತ್ತು ಪ್ರಮಾಣಪತ್ರ ಸಿದ್ಧ: ${reg.title_kn}`,
        `उपस्थिति और प्रमाणपत्र तैयार: ${reg.title_hi}`,
        `Your attendance for ${reg.title_en} is verified. Certificate ${certCode} is now available in My Certificates.`,
        `${eventLabel(reg.title_kn)} ಗಾಗಿ ನಿಮ್ಮ ಹಾಜರಾತಿ ದೃಢೀಕರಿಸಲಾಗಿದೆ. ಪ್ರಮಾಣಪತ್ರ ${certCode} ಸಿದ್ಧವಾಗಿದೆ.`,
        `${eventLabel(reg.title_hi)} के लिए आपकी उपस्थिति सत्यापित हो गई है। प्रमाणपत्र ${certCode} तैयार है।`
      );

      db.exec('COMMIT');
      res.json({
        verified: true,
        certificate_code: certCode,
        registration: reg,
      });
    } catch (error) {
      db.exec('ROLLBACK');
      console.error('QR scan error:', error);
      res.status(500).json({ error: 'Attendance verification failed.' });
    }
  });

  app.post('/api/admin/certificates/generate', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const eventId = req.body?.event_id ? Number(req.body.event_id) : null;
      const attendees = db
        .prepare(`
          SELECT a.registration_id, a.event_id, a.student_id, e.title_en, e.title_kn, e.title_hi
          FROM attendance a
          JOIN events e ON a.event_id = e.id
          LEFT JOIN certificates c ON c.registration_id = a.registration_id
          WHERE c.id IS NULL ${eventId ? 'AND a.event_id = ?' : ''}
        `)
        .all(...(eventId ? [eventId] : [])) as Array<Record<string, unknown>>;

      let issued = 0;
      const insCert = db.prepare(
        'INSERT INTO certificates (certificate_code, registration_id, event_id, student_id) VALUES (?, ?, ?, ?)'
      );
      for (const att of attendees) {
        insCert.run(
          generateUniqueCode('AMCEC-CERT'),
          Number(att.registration_id),
          Number(att.event_id),
          Number(att.student_id)
        );
        issued++;
      }
      res.json({ issued });
    } catch (error) {
      console.error('Certificate generation error:', error);
      res.status(500).json({ error: 'Failed to generate certificates.' });
    }
  });

  app.post('/api/admin/notifications/broadcast', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { title_en, title_kn, title_hi, message_en, message_kn, message_hi, event_id } = req.body as Record<
        string,
        unknown
      >;
      if (!title_en || !message_en) {
        res.status(400).json({ error: 'Notification title and message are required.' });
        return;
      }

      const targetEventId = event_id ? Number(event_id) : null;
      if (targetEventId) {
        const regs = db
          .prepare("SELECT student_id FROM registrations WHERE event_id = ? AND status = 'confirmed'")
          .all(targetEventId) as Array<{ student_id: number }>;
        const ins = db.prepare(`
          INSERT INTO notifications (student_id, title_en, title_kn, title_hi, message_en, message_kn, message_hi, notif_type)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'admin_notice')
        `);
        for (const r of regs) {
          ins.run(
            r.student_id,
            String(title_en),
            String(title_kn || title_en),
            String(title_hi || title_en),
            String(message_en),
            String(message_kn || message_en),
            String(message_hi || message_en)
          );
        }
        res.status(201).json({ sentCount: regs.length });
        return;
      }

      db.prepare(`
        INSERT INTO notifications (student_id, title_en, title_kn, title_hi, message_en, message_kn, message_hi, notif_type)
        VALUES (NULL, ?, ?, ?, ?, ?, ?, 'admin_notice')
      `).run(
        String(title_en),
        String(title_kn || title_en),
        String(title_hi || title_en),
        String(message_en),
        String(message_kn || message_en),
        String(message_hi || message_en)
      );
      res.status(201).json({ sentCount: 'all' });
    } catch (error) {
      console.error('Broadcast error:', error);
      res.status(500).json({ error: 'Failed to send notification.' });
    }
  });

  app.post('/api/admin/announcements', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { title_en, title_kn, title_hi, body_en, body_kn, body_hi, is_pinned } = req.body as Record<
        string,
        unknown
      >;
      if (!title_en || !body_en) {
        res.status(400).json({ error: 'Announcement title and body are required.' });
        return;
      }
      db.prepare(`
        INSERT INTO announcements (title_en, title_kn, title_hi, body_en, body_kn, body_hi, is_pinned)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        String(title_en),
        String(title_kn || title_en),
        String(title_hi || title_en),
        String(body_en),
        String(body_kn || body_en),
        String(body_hi || body_en),
        is_pinned ? 1 : 0
      );
      res.status(201).json({ ok: true });
    } catch (error) {
      console.error('Announcement error:', error);
      res.status(500).json({ error: 'Failed to publish announcement.' });
    }
  });

  app.delete('/api/admin/announcements/:id', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const annId = Number(req.params.id);
      if (!Number.isInteger(annId) || annId <= 0) {
        res.status(400).json({ error: 'Invalid announcement ID.' });
        return;
      }
      db.prepare('DELETE FROM announcements WHERE id = ?').run(annId);
      res.json({ ok: true });
    } catch (error) {
      console.error('Delete announcement error:', error);
      res.status(500).json({ error: 'Failed to delete announcement.' });
    }
  });

  app.post('/api/admin/waitlist/:id/offer', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const waitId = Number(req.params.id);
      if (!Number.isInteger(waitId) || waitId <= 0) {
        res.status(400).json({ error: 'Invalid waiting list entry.' });
        return;
      }
      const waitRow = db.prepare('SELECT * FROM waiting_list WHERE id = ?').get(waitId) as
        | Record<string, unknown>
        | undefined;
      if (!waitRow || waitRow.status !== 'waiting') {
        res.status(400).json({ error: 'Waiting list entry is not currently waiting.' });
        return;
      }
      const event = db.prepare('SELECT * FROM events WHERE id = ?').get(Number(waitRow.event_id)) as
        | Record<string, unknown>
        | undefined;
      if (!event) {
        res.status(404).json({ error: 'Associated event not found.' });
        return;
      }
      const settings = getSettingsMap();
      const hours = Math.max(1, Math.min(72, Number(req.body?.hours || settings.waitlist_claim_hours || 12)));
      const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();

      db.prepare("UPDATE waiting_list SET status = 'offered', offer_expires_at = ? WHERE id = ?").run(
        expiresAt,
        waitId
      );
      db.prepare(`
        INSERT INTO notifications (student_id, title_en, title_kn, title_hi, message_en, message_kn, message_hi, notif_type)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'waitlist_offer')
      `).run(
        Number(waitRow.student_id),
        `Seat Offered: ${event.title_en}`,
        `ಆಸನ ನೀಡಲಾಗಿದೆ: ${event.title_kn}`,
        `सीट की पेशकश: ${event.title_hi}`,
        `A seat has been offered to you for ${event.title_en}. Confirm within ${hours} hours from your Student Dashboard.`,
        `${event.title_kn} ಗಾಗಿ ನಿಮಗೆ ಆಸನ ನೀಡಲಾಗಿದೆ. ${hours} ಗಂಟೆಗಳಲ್ಲಿ ದೃಢೀಕರಿಸಿ.`,
        `${event.title_hi} के लिए आपको एक सीट की पेशकश की गई है। ${hours} घंटों के भीतर पुष्टि करें।`
      );
      res.json({ ok: true, offer_expires_at: expiresAt });
    } catch (error) {
      console.error('Waitlist offer error:', error);
      res.status(500).json({ error: 'Failed to offer waiting list seat.' });
    }
  });

  app.patch('/api/admin/students/:id', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const studentId = Number(req.params.id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        res.status(400).json({ error: 'Invalid student ID.' });
        return;
      }
      const { is_active, new_password } = req.body as Record<string, unknown>;
      if (new_password !== undefined) {
        const passwordError = validateStrongPassword(String(new_password));
        if (passwordError) {
          res.status(400).json({ error: passwordError });
          return;
        }
        const hash = hashPassword(String(new_password));
        db.prepare('UPDATE students SET password_hash = ?, password_reset_requested = 0 WHERE id = ?').run(
          hash,
          studentId
        );
        db.prepare("UPDATE password_reset_tokens SET used_at = datetime('now') WHERE student_id = ? AND used_at IS NULL").run(
          studentId
        );
        revokeAllUserSessions(studentId, 'student');
      }
      if (is_active !== undefined) {
        db.prepare('UPDATE students SET is_active = ? WHERE id = ?').run(is_active ? 1 : 0, studentId);
        if (!is_active) {
          revokeAllUserSessions(studentId, 'student');
        }
      }
      res.json({ ok: true });
    } catch (error) {
      console.error('Update student error:', error);
      res.status(500).json({ error: 'Failed to update student account.' });
    }
  });

  app.put('/api/admin/settings', requireAdmin, (req: AuthRequest, res: Response) => {
    try {
      const { college_logo_data_url, campus_map_image_data_url, waitlist_claim_hours } = req.body as Record<
        string,
        unknown
      >;
      if (college_logo_data_url !== undefined) {
        if (!isValidImageInput(college_logo_data_url)) {
          res.status(400).json({ error: 'Invalid logo image file (PNG/JPEG/WebP up to 2MB).' });
          return;
        }
        db.prepare('INSERT OR REPLACE INTO site_settings (key, value) VALUES (?, ?)').run(
          'college_logo_data_url',
          String(college_logo_data_url || '')
        );
      }
      if (campus_map_image_data_url !== undefined) {
        if (!isValidImageInput(campus_map_image_data_url)) {
          res.status(400).json({ error: 'Invalid campus map image file (PNG/JPEG/WebP up to 2MB).' });
          return;
        }
        db.prepare('INSERT OR REPLACE INTO site_settings (key, value) VALUES (?, ?)').run(
          'campus_map_image_data_url',
          String(campus_map_image_data_url || '')
        );
      }
      if (waitlist_claim_hours !== undefined) {
        const hrs = Math.max(1, Math.min(72, Number(waitlist_claim_hours)));
        db.prepare('INSERT OR REPLACE INTO site_settings (key, value) VALUES (?, ?)').run(
          'waitlist_claim_hours',
          String(hrs)
        );
      }
      res.json({ ok: true, settings: getSettingsMap() });
    } catch (error) {
      console.error('Update settings error:', error);
      res.status(500).json({ error: 'Failed to save settings.' });
    }
  });
}

function eventLabel(val: unknown): string {
  return String(val || 'Event');
}
