import { DatabaseSync } from 'node:sqlite';

const db = new DatabaseSync('server/data/blendsy.db');
const rows = db
  .prepare(
    `SELECT c.name, c.email, c.approval_status, c.account_status, c.verified_email,
            c.invitation_status, CASE WHEN u.id IS NULL THEN 'no login' ELSE 'has login' END AS login
     FROM creators c LEFT JOIN users u ON u.id = c.user_id
     ORDER BY c.created_at DESC LIMIT 15`
  )
  .all();
console.table(rows.map((r) => ({ ...r })));
