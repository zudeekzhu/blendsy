import crypto from 'node:crypto';
import { initDatabase } from '../server/db.mjs';
import { hashPassword } from '../server/auth.mjs';

const db = initDatabase();
const now = new Date().toISOString();
const email = 'customer@blendsy.in';
const pass = 'BlendsyCustomer@2026';

const existing = db.prepare('SELECT id FROM users WHERE lower(email) = ?').get(email);
if (!existing) {
  const id = `usr-${crypto.randomBytes(6).toString('hex')}`;
  db.prepare(
    `INSERT INTO users (id, role, name, email, password_hash, phone, address, city, pin, active, created_at, updated_at)
     VALUES (?, 'customer', 'Priya Sharma', ?, ?, '9876543210', '42 Indiranagar', 'Bengaluru', '560038', 1, ?, ?)`
  ).run(id, email, hashPassword(pass), now, now);
  db.prepare(
    "INSERT OR IGNORE INTO customers (id, name, email, phone, address, city, pin, status, created_at) VALUES (?, 'Priya Sharma', ?, '9876543210', '42 Indiranagar', 'Bengaluru', '560038', 'active', ?)"
  ).run(id, email, now);
  db.prepare(
    "INSERT OR IGNORE INTO user_state (user_id, cart_json, wishlist_json, pantry_json, blends_json, updated_at) VALUES (?, '[]', '[]', '[]', '[]', ?)"
  ).run(id, now);
} else {
  db.prepare('UPDATE users SET password_hash = ?, active = 1, updated_at = ? WHERE id = ?').run(hashPassword(pass), now, existing.id);
}

console.log('Customer account ready:', email);
process.exit(0);
