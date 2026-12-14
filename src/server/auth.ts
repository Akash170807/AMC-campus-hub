import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';
import { db } from './db.ts';

const SESSION_SECRET: string =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const REMEMBER_ME_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const SHORT_SESSION_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours

export function getSigningSecret(): string {
  return SESSION_SECRET;
}

export interface SessionPayload {
  sid: string;
  id: number;
  role: 'student' | 'admin';
  email: string;
  usn?: string;
  rememberMe?: boolean;
  exp: number;
}

export interface AuthRequest extends Request {
  session?: SessionPayload;
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 12);
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored) return false;

  // Primary: bcrypt hashes ($2a$, $2b$, $2y$)
  if (/^\$2[aby]\$/.test(stored)) {
    try {
      return bcrypt.compareSync(password, stored);
    } catch {
      return false;
    }
  }

  // Backward-compatibility for existing scrypt salt:hex hashes in SQLite
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function validateStrongPassword(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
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

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function createServerSession(
  payload: Omit<SessionPayload, 'sid' | 'exp' | 'rememberMe'>,
  rememberMe = false
): string {
  const sid = crypto.randomBytes(24).toString('hex');
  const ttlMs = rememberMe ? REMEMBER_ME_TTL_MS : SHORT_SESSION_TTL_MS;
  const exp = Date.now() + ttlMs;

  // Periodically prune expired sessions
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  db.prepare(
    'INSERT INTO sessions (id, user_id, role, remember_me, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).run(sid, payload.id, payload.role, rememberMe ? 1 : 0, exp);

  const full: SessionPayload = {
    ...payload,
    sid,
    rememberMe,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function decodeSignedToken(token: string): SessionPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
    if (!safeEqualStrings(sig, expectedSig)) return null;
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!decoded || typeof decoded.exp !== 'number' || typeof decoded.sid !== 'string' || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function verifySessionToken(token: string): SessionPayload | null {
  const decoded = decodeSignedToken(token);
  if (!decoded) return null;

  const row = db
    .prepare('SELECT id, user_id, role, expires_at FROM sessions WHERE id = ?')
    .get(decoded.sid) as { id: string; user_id: number; role: string; expires_at: number } | undefined;

  if (!row || row.user_id !== decoded.id || row.role !== decoded.role || row.expires_at < Date.now()) {
    return null;
  }
  return decoded;
}

export function revokeSessionToken(token: string | null): void {
  if (!token) return;
  const decoded = decodeSignedToken(token);
  if (decoded?.sid) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(decoded.sid);
  }
}

export function revokeSessionFromRequest(req: Request): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    revokeSessionToken(authHeader.slice('Bearer '.length).trim());
  }
  const cookieToken = parseCookie(req.headers.cookie, 'amc_session');
  if (cookieToken) {
    revokeSessionToken(cookieToken);
  }
}

export function revokeAllUserSessions(userId: number, role: 'student' | 'admin'): void {
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND role = ?').run(userId, role);
}

export function parseCookie(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(';');
  for (const part of cookies) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function setSessionCookie(req: Request, res: Response, token: string, rememberMe = false): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const maxAgePart = rememberMe ? `; Max-Age=${Math.floor(REMEMBER_ME_TTL_MS / 1000)}` : '';
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `amc_session=${encodeURIComponent(token)}${maxAgePart}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `amc_session=${encodeURIComponent(token)}${maxAgePart}; Path=/; HttpOnly; SameSite=Lax`
    );
  }
}

export function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      'amc_session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=None; Partitioned'
    );
  } else {
    res.setHeader('Set-Cookie', 'amc_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax');
  }
}

export function extractSession(req: Request): SessionPayload | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    const verified = verifySessionToken(bearer);
    if (verified) return verified;
  }
  const cookieToken = parseCookie(req.headers.cookie, 'amc_session');
  if (cookieToken) {
    return verifySessionToken(cookieToken);
  }
  return null;
}

const DEFAULT_ALLOWED_ORIGINS = ['https://akash170807.github.io'];

export function getAllowedOrigins(): Set<string> {
  const allowed = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  const rawList = [
    process.env.ALLOWED_ORIGINS || '',
    process.env.FRONTEND_URL || '',
    process.env.APP_URL || '',
  ]
    .join(',')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const entry of rawList) {
    try {
      allowed.add(new URL(entry).origin);
    } catch {
      // Ignore malformed origin entries
    }
  }
  return allowed;
}

export function isOriginAllowed(req: Request, originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return false;
  }
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (host && parsedOrigin.host === host) {
    return true;
  }
  return getAllowedOrigins().has(parsedOrigin.origin);
}

export function corsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  if (origin && isOriginAllowed(req, origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  }

  if (req.method === 'OPTIONS') {
    if (origin && !isOriginAllowed(req, origin)) {
      res.status(403).json({ error: 'Origin not allowed by CORS policy.' });
      return;
    }
    res.status(204).end();
    return;
  }

  next();
}

export function verifyCsrfForCookieMutations(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const hasBearer = Boolean(req.headers.authorization?.startsWith('Bearer '));
  if (hasBearer) {
    next();
    return;
  }
  const origin = req.headers.origin;
  const customHeader = req.headers['x-requested-with'];
  if (origin && isOriginAllowed(req, origin)) {
    next();
    return;
  }
  if (!origin && customHeader === 'AMC-Campus-Hub') {
    next();
    return;
  }
  res.status(403).json({ error: 'Cross-origin request blocked.' });
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const session = extractSession(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  req.session = session;
  next();
}

export function requireStudent(req: AuthRequest, res: Response, next: NextFunction): void {
  const session = extractSession(req);
  if (!session || session.role !== 'student') {
    res.status(403).json({ error: 'Student authentication required.' });
    return;
  }
  req.session = session;
  next();
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  const session = extractSession(req);
  if (!session || session.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  req.session = session;
  next();
}
