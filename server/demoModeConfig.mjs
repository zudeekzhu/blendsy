import crypto from 'node:crypto';
import { hashPassword } from './auth.mjs';

/**
 * BLENDSY — TEMPORARY CLIENT PRESENTATION DEMO MODE CONFIG
 *
 * Single reversible feature flag:
 *   - Default: enabled ('true') for the client presentation.
 *   - To revert to Original Login Workflow:
 *       Set `DEFAULT_DEMO_MODE = false` below (or set env `BLENDSY_DEMO_MODE=false`).
 *
 * All demo accounts are strictly isolated from production credentials.
 */
export const DEFAULT_DEMO_MODE = true;

export function isDemoModeEnabled() {
  const envVal = process.env.BLENDSY_DEMO_MODE;
  if (typeof envVal === 'string') {
    const low = envVal.trim().toLowerCase();
    if (low === 'false' || low === '0' || low === 'off' || low === 'no') return false;
    if (low === 'true' || low === '1' || low === 'on' || low === 'yes') return true;
  }
  return DEFAULT_DEMO_MODE;
}

export const DEMO_ACCOUNTS = {
  admin: {
    id: 'adm-client-demo-01',
    name: 'Blendsy Demo Admin',
    email: 'demo.admin@blendsy.in',
    role: 'Client Demo Admin',
    employeeId: 'EMP-DEMO-001',
    department: 'Executive Preview',
    designation: 'Demo Reviewer',
    // Full read/explore access across Admin Portal, destructive deletes restricted
    permissions: {
      dashboard: { view: true, create: false, edit: false, delete: false, export: true },
      orders: { view: true, create: false, edit: false, delete: false, export: true },
      sales: { view: true, create: false, edit: false, delete: false, export: true },
      products: { view: true, create: true, edit: true, delete: false, export: true },
      inventory: { view: true, create: false, edit: false, delete: false, export: true },
      raw_materials: { view: true, create: false, edit: false, delete: false, export: false },
      blend_lab: { view: true, create: false, edit: false, delete: false, export: false },
      production: { view: true, create: false, edit: false, delete: false, export: false },
      customers: { view: true, create: false, edit: false, delete: false, export: true },
      recipes: { view: true, create: false, edit: true, delete: false, export: true },
      analytics: { view: true, create: false, edit: false, delete: false, export: true },
      reports: { view: true, create: false, edit: false, delete: false, export: true },
      staff_management: { view: true, create: false, edit: false, delete: false, export: false },
      settings: { view: true, create: false, edit: false, delete: false, export: false },
      audit_logs: { view: true, create: false, edit: false, delete: false, export: false },
    },
  },
  creator: {
    userId: 'usr-client-demo-creator',
    creatorId: 'creator-client-demo-01',
    name: 'Aarav Rao (Demo Creator)',
    email: 'demo.creator@blendsy.in',
    handle: '@aarav.demo',
    phone: '9800000102',
    speciality: 'Malabar & Heirloom Roasts',
    location: 'Kochi, Kerala',
    avatar: '/products/image-10.jpg',
    bio: 'Demo creator profile showcasing Blendsy Creator Studio analytics, submissions, and collections.',
  },
  user: {
    userId: 'usr-client-demo-customer',
    name: 'Ananya (Demo Customer)',
    email: 'demo.user@blendsy.in',
    phone: '9800000103',
  },
};

export function ensureDemoAccounts(db) {
  if (!isDemoModeEnabled()) return;
  const now = new Date().toISOString();

  // 1. Dedicated Demo Admin (non-super-admin, restricted destructive permissions)
  const existingAdm = db.prepare('SELECT id FROM admin_users WHERE lower(email) = ?').get(DEMO_ACCOUNTS.admin.email);
  if (!existingAdm) {
    const demoAdmPassHash = hashPassword(`DemoAdm!${crypto.randomBytes(8).toString('hex')}`);
    db.prepare(`
      INSERT INTO admin_users (
        name, email, password_hash, role, active, created_at,
        employee_id, department, designation, permissions_json, is_staff
      ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 1)
    `).run(
      DEMO_ACCOUNTS.admin.name,
      DEMO_ACCOUNTS.admin.email,
      demoAdmPassHash,
      DEMO_ACCOUNTS.admin.role,
      now,
      DEMO_ACCOUNTS.admin.employeeId,
      DEMO_ACCOUNTS.admin.department,
      DEMO_ACCOUNTS.admin.designation,
      JSON.stringify(DEMO_ACCOUNTS.admin.permissions)
    );
  }

  // 2. Dedicated Demo Creator (user + verified approved creator record)
  let creatorUser = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(DEMO_ACCOUNTS.creator.email);
  if (!creatorUser) {
    const hash = hashPassword(`DemoCrt!${crypto.randomBytes(8).toString('hex')}`);
    db.prepare(`
      INSERT INTO users (id, role, name, email, phone, password_hash, active, created_at, updated_at)
      VALUES (?, 'customer', ?, ?, ?, ?, 1, ?, ?)
    `).run(
      DEMO_ACCOUNTS.creator.userId,
      DEMO_ACCOUNTS.creator.name,
      DEMO_ACCOUNTS.creator.email,
      DEMO_ACCOUNTS.creator.phone,
      hash,
      now,
      now
    );
    creatorUser = { id: DEMO_ACCOUNTS.creator.userId };
  }
  const existingCreator = db.prepare('SELECT id FROM creators WHERE lower(email) = ?').get(DEMO_ACCOUNTS.creator.email);
  if (!existingCreator) {
    db.prepare(`
      INSERT INTO creators (
        id, name, handle, email, avatar, speciality, location, bio,
        approval_status, account_status, user_id, verified_email, invitation_status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'approved', 'active', ?, 1, 'accepted', ?)
    `).run(
      DEMO_ACCOUNTS.creator.creatorId,
      DEMO_ACCOUNTS.creator.name,
      DEMO_ACCOUNTS.creator.handle,
      DEMO_ACCOUNTS.creator.email,
      DEMO_ACCOUNTS.creator.avatar,
      DEMO_ACCOUNTS.creator.speciality,
      DEMO_ACCOUNTS.creator.location,
      DEMO_ACCOUNTS.creator.bio,
      creatorUser.id,
      now
    );
  } else {
    db.prepare(`
      UPDATE creators
      SET approval_status = 'approved', account_status = 'active', verified_email = 1, invitation_status = 'accepted', user_id = ?
      WHERE id = ?
    `).run(creatorUser.id, existingCreator.id);
  }

  // 3. Dedicated Demo Customer (normal D2C user, zero admin or creator privileges)
  const existingUser = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(DEMO_ACCOUNTS.user.email);
  if (!existingUser) {
    const hash = hashPassword(`DemoUsr!${crypto.randomBytes(8).toString('hex')}`);
    db.prepare(`
      INSERT INTO users (id, role, name, email, phone, password_hash, active, created_at, updated_at)
      VALUES (?, 'customer', ?, ?, ?, ?, 1, ?, ?)
    `).run(
      DEMO_ACCOUNTS.user.userId,
      DEMO_ACCOUNTS.user.name,
      DEMO_ACCOUNTS.user.email,
      DEMO_ACCOUNTS.user.phone,
      hash,
      now,
      now
    );
  }
}
