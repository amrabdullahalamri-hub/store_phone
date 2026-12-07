import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

export type UserRole = 'OWNER' | 'MANAGER' | 'EMPLOYEE' | 'CUSTOMER';

export const ALL_PERMISSIONS = [
  'manage_catalog',
  'manage_imei',
  'manage_orders',
  'manage_sales',
  'manage_debts',
  'manage_repairs',
  'view_reports',
  'manage_settings',
  'view_audit',
  'manage_users',
] as const;

export type Permission = (typeof ALL_PERMISSIONS)[number];

export const DEFAULT_ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  OWNER: [...ALL_PERMISSIONS],
  MANAGER: [
    'manage_catalog',
    'manage_imei',
    'manage_orders',
    'manage_sales',
    'manage_debts',
    'manage_repairs',
    'view_reports',
    'manage_settings',
  ],
  EMPLOYEE: ['manage_orders', 'manage_sales', 'manage_repairs'],
  CUSTOMER: [],
};

export interface AuthUser {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  permissions: Permission[];
  csrf_token: string;
  token_hash: string;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: number, ip: string, userAgent: string) {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, csrf_token, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(tokenHash, userId, csrfToken, ip, userAgent.slice(0, 250), expiresAt);

  return { token, csrfToken, expiresAt };
}

export function parsePermissions(role: UserRole, permissionsJson: string): Permission[] {
  if (role === 'OWNER') return [...ALL_PERMISSIONS];
  if (role === 'CUSTOMER') return [];
  try {
    const parsed = JSON.parse(permissionsJson);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p): p is Permission =>
      (ALL_PERMISSIONS as readonly string[]).includes(p) && p !== 'manage_users'
    );
  } catch {
    return [];
  }
}

export function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim().length > 0) {
    return xff.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

export function checkLoginRateLimit(email: string, ip: string): { allowed: boolean; retryAfterSec: number } {
  const windowMs = 15 * 60 * 1000;
  const cutoff = Date.now() - windowMs;
  const row = db
    .prepare(
      `SELECT COUNT(*) AS fail_count, MIN(attempted_at) AS oldest_attempt
       FROM login_attempts
       WHERE success = 0 AND attempted_at > ? AND (email = ? OR ip_address = ?)`
    )
    .get(cutoff, email.toLowerCase(), ip) as { fail_count: number; oldest_attempt: number | null } | undefined;

  const failCount = row?.fail_count ?? 0;
  if (failCount >= 5 && row?.oldest_attempt) {
    const retryAfterSec = Math.max(1, Math.ceil((row.oldest_attempt + windowMs - Date.now()) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginAttempt(email: string, ip: string, success: boolean): void {
  db.prepare(
    `INSERT INTO login_attempts (email, ip_address, success, attempted_at) VALUES (?, ?, ?, ?)`
  ).run(email.toLowerCase(), ip, success ? 1 : 0, Date.now());

  if (success) {
    db.prepare(`DELETE FROM login_attempts WHERE email = ? AND ip_address = ? AND success = 0`).run(
      email.toLowerCase(),
      ip
    );
  }
}

const publicWindow = new Map<string, number[]>();

export function publicRateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = getClientIp(req);
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const recent = (publicWindow.get(key) || []).filter((ts) => ts > now - windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'تم تجاوز الحد المسموح من الطلبات. يرجى المحاولة لاحقاً.' });
      return;
    }
    recent.push(now);
    publicWindow.set(key, recent);
    next();
  };
}

export function authenticateOptional(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || token.length < 32) {
    next();
    return;
  }

  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare(
      `SELECT s.token_hash, s.csrf_token, s.expires_at,
              u.id, u.full_name, u.email, u.phone, u.role, u.permissions_json, u.is_active
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(tokenHash) as
    | {
        token_hash: string;
        csrf_token: string;
        expires_at: string;
        id: number;
        full_name: string;
        email: string;
        phone: string;
        role: UserRole;
        permissions_json: string;
        is_active: number;
      }
    | undefined;

  if (!row || !row.is_active || new Date(row.expires_at).getTime() <= Date.now()) {
    if (row) {
      db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    }
    next();
    return;
  }

  req.user = {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    permissions: parsePermissions(row.role, row.permissions_json),
    csrf_token: row.csrf_token,
    token_hash: row.token_hash,
  };
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'يجب تسجيل الدخول للوصول إلى هذا المورد.' });
    return;
  }

  // Enforce CSRF token verification on state-changing authenticated requests
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
    const headerCsrf = req.headers['x-csrf-token'];
    if (typeof headerCsrf !== 'string' || headerCsrf.length !== req.user.csrf_token.length) {
      res.status(403).json({ error: 'فشل التحقق من رمز الحماية (CSRF).' });
      return;
    }
    const validCsrf = crypto.timingSafeEqual(
      Buffer.from(headerCsrf, 'utf8'),
      Buffer.from(req.user.csrf_token, 'utf8')
    );
    if (!validCsrf) {
      res.status(403).json({ error: 'فشل التحقق من رمز الحماية (CSRF).' });
      return;
    }
  }

  next();
}

export function requirePermission(permission: Permission) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    requireAuth(req, res, () => {
      if (!req.user) return;
      if (req.user.role === 'OWNER' || req.user.permissions.includes(permission)) {
        next();
        return;
      }
      res.status(403).json({ error: 'ليس لديك صلاحية لتنفيذ هذا الإجراء.' });
    });
  };
}

export function requireStaff(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.user) return;
    if (['OWNER', 'MANAGER', 'EMPLOYEE'].includes(req.user.role)) {
      next();
      return;
    }
    res.status(403).json({ error: 'الوصول مقتصر على فريق الإدارة.' });
  });
}

export function writeAuditLog(params: {
  userId?: number | null;
  userEmail?: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details?: Record<string, unknown>;
  ipAddress?: string;
}): void {
  db.prepare(
    `INSERT INTO audit_logs (user_id, user_email, action, entity_type, entity_id, details_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.userId ?? null,
    params.userEmail ?? '',
    params.action,
    params.entityType,
    params.entityId !== undefined ? String(params.entityId) : '',
    JSON.stringify(params.details ?? {}),
    params.ipAddress ?? ''
  );
}

const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads');
export const RECEIPTS_DIR = path.join(UPLOADS_ROOT, 'receipts');
export const PRODUCTS_UPLOAD_DIR = path.join(UPLOADS_ROOT, 'products');
fs.mkdirSync(RECEIPTS_DIR, { recursive: true });
fs.mkdirSync(PRODUCTS_UPLOAD_DIR, { recursive: true });

export function detectImageExtension(buffer: Buffer): '.jpg' | '.png' | '.webp' | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return '.jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return '.png';
  }
  // WebP: RIFF .... WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  return null;
}

export function saveValidatedUpload(buffer: Buffer, folder: 'receipts' | 'products'): string | null {
  const ext = detectImageExtension(buffer);
  if (!ext) return null;
  const baseDir = folder === 'receipts' ? RECEIPTS_DIR : PRODUCTS_UPLOAD_DIR;
  const filename = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(baseDir, filename);
  if (!targetPath.startsWith(baseDir + path.sep)) {
    return null;
  }
  fs.writeFileSync(targetPath, buffer);
  return `/api/uploads/${folder}/${filename}`;
}

export function resolveSafeUploadPath(folder: 'receipts' | 'products', filename: string): string | null {
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(filename)) return null;
  const baseDir = folder === 'receipts' ? RECEIPTS_DIR : PRODUCTS_UPLOAD_DIR;
  const resolved = path.resolve(baseDir, filename);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return resolved;
}

export function isValidImei(imei: string): boolean {
  return /^\d{15}$/.test(imei.trim());
}

export function isValidHttpOrUploadUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/api/uploads/') || url.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
