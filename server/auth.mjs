import crypto from 'node:crypto';

const SESSION_COOKIE = 'blendsy_admin_sid';
const USER_SESSION_COOKIE = 'blendsy_user_sid';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const USER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// In-memory login rate limiter (max 8 failed attempts / 15 min per key)
const loginAttempts = new Map();
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export function checkLoginRateLimit(key) {
  const now = Date.now();
  const rec = loginAttempts.get(key);
  if (!rec || now - rec.firstAt > RATE_WINDOW_MS) return { allowed: true };
  if (rec.count >= MAX_ATTEMPTS) {
    const retryAfterSec = Math.ceil((RATE_WINDOW_MS - (now - rec.firstAt)) / 1000);
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true };
}

export function recordFailedLogin(key) {
  const now = Date.now();
  const rec = loginAttempts.get(key);
  if (!rec || now - rec.firstAt > RATE_WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAt: now });
  } else {
    rec.count += 1;
  }
}

export function clearFailedLogins(key) {
  loginAttempts.delete(key);
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const [, salt, hex] = storedHash.split(':');
  if (!salt || !hex) return false;
  const derived = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

export function createAdminSession(db, adminId, req) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  const ip = req.socket?.remoteAddress || '';
  const ua = String(req.headers['user-agent'] || '').slice(0, 240);
  db.prepare(
    'INSERT INTO admin_sessions (token, admin_id, expires_at, ip, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(token, adminId, expiresAt, ip, ua, now.toISOString());
  db.prepare('UPDATE admin_users SET last_login_at = ? WHERE id = ?').run(now.toISOString(), adminId);
  return { token, expiresAt };
}

export function setSessionCookie(res, token) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const isProd = process.env.NODE_ENV === 'production';
  const cookie = `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${isProd ? '; Secure' : ''}`;
  res.setHeader('Set-Cookie', cookie);
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

export function getAuthenticatedAdmin(db, req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT s.token, s.expires_at, a.id, a.name, a.email, a.role, a.active, a.last_login_at,
              a.employee_id, a.phone, a.avatar, a.department, a.designation, a.joining_date,
              a.role_id, a.permissions_json, a.is_staff, r.name as custom_role_name, r.permissions_json as role_permissions_json
       FROM admin_sessions s
       JOIN admin_users a ON a.id = s.admin_id
       LEFT JOIN staff_roles r ON r.id = a.role_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!row) return null;
  if (!row.active || new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(token);
    return null;
  }
  const isSuperAdmin = row.role === 'super_admin' && !row.is_staff;
  let permissions = {};
  try {
    const rolePerms = JSON.parse(row.role_permissions_json || '{}');
    const userPerms = JSON.parse(row.permissions_json || '{}');
    // Merge role permissions + per-employee overrides
    const mods = new Set([...Object.keys(rolePerms), ...Object.keys(userPerms)]);
    for (const m of mods) {
      permissions[m] = { ...(rolePerms[m] || {}), ...(userPerms[m] || {}) };
    }
  } catch {
    permissions = {};
  }
  return {
    token: row.token,
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    isStaff: Boolean(row.is_staff),
    isSuperAdmin,
    employeeId: row.employee_id || '',
    phone: row.phone || '',
    avatar: row.avatar || '',
    department: row.department || 'Operations',
    designation: row.designation || 'Staff',
    joiningDate: row.joining_date || '',
    roleId: row.role_id || null,
    roleName: isSuperAdmin ? 'Super Admin' : (row.custom_role_name || row.role || 'Staff'),
    permissions,
    lastLoginAt: row.last_login_at,
  };
}

export function revokeAdminSession(db, req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (token) {
    db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(token);
  }
}

/* ---------------- CUSTOMER & B2B USER SESSIONS ---------------- */
export function createUserSession(db, userId, req) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + USER_SESSION_TTL_MS).toISOString();
  const ip = req.socket?.remoteAddress || '';
  const ua = String(req.headers['user-agent'] || '').slice(0, 240);
  db.prepare(
    'INSERT INTO user_sessions (token, user_id, expires_at, ip, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(token, userId, expiresAt, ip, ua, now.toISOString());
  db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(now.toISOString(), now.toISOString(), userId);
  return { token, expiresAt };
}

export function setUserSessionCookie(res, token) {
  const maxAge = Math.floor(USER_SESSION_TTL_MS / 1000);
  const isProd = process.env.NODE_ENV === 'production';
  const cookie = `${USER_SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${isProd ? '; Secure' : ''}`;
  res.setHeader('Set-Cookie', cookie);
}

export function clearUserSessionCookie(res) {
  res.setHeader('Set-Cookie', `${USER_SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

export function resolveVerifiedCreatorForUser(db, userId) {
  if (!userId) return null;
  const c = db
    .prepare(
      `SELECT id, name, handle, email, avatar, speciality, location, bio, social_links,
              approval_status, verified_email, invitation_status, account_status, last_login_at
       FROM creators
       WHERE user_id = ? AND approval_status = 'approved' AND account_status = 'active' AND verified_email = 1
       LIMIT 1`
    )
    .get(userId);
  return c || null;
}

export function getAuthenticatedUser(db, req) {
  const cookies = parseCookies(req);
  const token = cookies[USER_SESSION_COOKIE];
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT s.token, s.expires_at, u.id, u.role, u.name, u.email, u.phone, u.address, u.city, u.pin, u.business_id, u.active, u.last_login_at
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!row) return null;
  if (!row.active || new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM user_sessions WHERE token = ?').run(token);
    return null;
  }
  let business = null;
  if (row.business_id) {
    business = db.prepare('SELECT id, company_name, business_type, gstin, fssai, kyc_status, pricing_tier, account_status FROM b2b_businesses WHERE id = ?').get(row.business_id) || null;
  }
  const creatorProfile = resolveVerifiedCreatorForUser(db, row.id);
  return {
    token: row.token,
    id: row.id,
    role: row.role,
    name: row.name,
    email: row.email,
    phone: row.phone,
    address: row.address,
    city: row.city,
    pin: row.pin,
    businessId: row.business_id,
    business,
    isVerifiedCreator: Boolean(creatorProfile),
    creatorProfile,
    lastLoginAt: row.last_login_at,
  };
}

export function revokeUserSession(db, req) {
  const cookies = parseCookies(req);
  const token = cookies[USER_SESSION_COOKIE];
  if (token) {
    db.prepare('DELETE FROM user_sessions WHERE token = ?').run(token);
  }
}

export function recordAuditLog(db, admin, action, entityType, entityId, details = {}) {
  try {
    db.prepare(
      'INSERT INTO admin_audit_logs (admin_id, admin_email, action, entity_type, entity_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      admin?.id || null,
      admin?.email || 'system',
      action,
      entityType,
      String(entityId ?? ''),
      JSON.stringify(details),
      new Date().toISOString()
    );
  } catch {
    // Do not crash request on audit write error
  }
}
