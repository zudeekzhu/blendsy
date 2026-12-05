import crypto from 'node:crypto';
import { initDatabase } from '../server/db.mjs';
import { hashPassword } from '../server/auth.mjs';

const EMAIL = 'creator@blendsy.in';
const PASSWORD = 'BlendsyCreator@2026';
const NAME = 'Demo Creator';

const db = initDatabase();
const now = new Date().toISOString();

let user = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(EMAIL);
if (!user) {
  const id = `usr-${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(
    `INSERT INTO users (id, role, name, email, password_hash, phone, address, city, pin, active, created_at, updated_at)
     VALUES (?, 'customer', ?, ?, ?, '', '', 'Bengaluru', '', 1, ?, ?)`
  ).run(id, NAME, EMAIL, hashPassword(PASSWORD), now, now);
  db.prepare(
    "INSERT OR IGNORE INTO customers (id, name, email, phone, city, status, created_at) VALUES (?, ?, ?, '', 'Bengaluru', 'active', ?)"
  ).run(id, NAME, EMAIL, now);
  db.prepare(
    "INSERT OR IGNORE INTO user_state (user_id, cart_json, wishlist_json, pantry_json, blends_json, updated_at) VALUES (?, '[]', '[]', '[]', '[]', ?)"
  ).run(id, now);
  user = { id };
} else {
  db.prepare('UPDATE users SET password_hash = ?, active = 1, updated_at = ? WHERE id = ?').run(
    hashPassword(PASSWORD),
    now,
    user.id
  );
}

const existing = db.prepare('SELECT id FROM creators WHERE lower(email) = ?').get(EMAIL);
if (existing) {
  db.prepare(
    `UPDATE creators SET user_id = ?, verified_email = 1, invitation_status = 'accepted',
       approval_status = 'approved', account_status = 'active' WHERE id = ?`
  ).run(user.id, existing.id);
} else {
  db.prepare(
    `INSERT INTO creators (id, name, handle, email, avatar, speciality, location, bio, social_links,
       approval_status, user_id, verified_email, invitation_status, account_status, created_at)
     VALUES (?, ?, '@demo.creator', ?, '/products/image-10.jpg', 'Regional Indian Masalas', 'Bengaluru',
       'Demo verified creator account for testing the Blendsy Creator Workspace.', '',
       'approved', ?, 1, 'accepted', 'active', ?)`
  ).run(`creator-demo-${crypto.randomBytes(2).toString('hex')}`, NAME, EMAIL, user.id, now);
}

console.log('Verified creator ready:', EMAIL);
process.exit(0);
