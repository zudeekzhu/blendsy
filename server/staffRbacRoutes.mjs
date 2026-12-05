import {
  checkLoginRateLimit,
  clearFailedLogins,
  createAdminSession,
  hashPassword,
  recordAuditLog,
  recordFailedLogin,
  revokeAdminSession,
  setSessionCookie,
  verifyPassword,
} from './auth.mjs';

export const STAFF_MODULES = [
  { key: 'dashboard', label: 'Dashboard', group: 'Overview' },
  { key: 'orders', label: 'Orders', group: 'Sales' },
  { key: 'products', label: 'Products', group: 'Catalog' },
  { key: 'blend_lab', label: 'Blend Lab', group: 'Catalog' },
  { key: 'inventory', label: 'Inventory', group: 'Catalog' },
  { key: 'raw_materials', label: 'Raw Materials', group: 'Catalog' },
  { key: 'customers', label: 'Customers & B2B', group: 'Customers' },
  { key: 'sales', label: 'Sales & Payments', group: 'Sales' },
  { key: 'analytics', label: 'Analytics', group: 'Insights' },
  { key: 'reports', label: 'Reports', group: 'Insights' },
  { key: 'recipes', label: 'Recipes & Creators', group: 'Catalog' },
  { key: 'production', label: 'Production & Quality', group: 'Catalog' },
  { key: 'notifications', label: 'Notifications & Support', group: 'System' },
  { key: 'settings', label: 'Settings & Content', group: 'System' },
  { key: 'staff_management', label: 'Staff Management', group: 'System' },
];

export const STAFF_ACTIONS = ['view', 'create', 'edit', 'delete', 'export'];

export const DEPARTMENTS = [
  'Operations',
  'Order Fulfilment',
  'Inventory & Sourcing',
  'Blend Lab & Production',
  'Quality Assurance',
  'Customer Care',
  'Sales & B2B',
  'Finance & Analytics',
  'Marketing & Content',
];

function makePerms(spec) {
  const out = {};
  for (const mod of STAFF_MODULES) {
    const allowed = spec[mod.key] || [];
    out[mod.key] = {
      view: allowed.includes('view'),
      create: allowed.includes('create'),
      edit: allowed.includes('edit'),
      delete: allowed.includes('delete'),
      export: allowed.includes('export'),
    };
  }
  return out;
}

export function sanitizePermissions(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const mod of STAFF_MODULES) {
    if (raw[mod.key] && typeof raw[mod.key] === 'object') {
      out[mod.key] = {};
      for (const act of STAFF_ACTIONS) {
        if (typeof raw[mod.key][act] === 'boolean') {
          out[mod.key][act] = raw[mod.key][act];
        }
      }
    }
  }
  return out;
}

export function seedDefaultStaffRoles(db) {
  const count = db.prepare('SELECT COUNT(*) as c FROM staff_roles').get().c;
  if (count > 0) return;
  const now = new Date().toISOString();
  const defaults = [
    {
      name: 'Operations Manager',
      description: 'Manages daily orders, fulfilment, inventory, production and reports without staff/settings admin access.',
      permissions: makePerms({
        dashboard: ['view'],
        orders: ['view', 'create', 'edit', 'export'],
        products: ['view', 'create', 'edit'],
        blend_lab: ['view', 'edit'],
        inventory: ['view', 'edit'],
        raw_materials: ['view', 'create', 'edit'],
        customers: ['view'],
        sales: ['view', 'export'],
        analytics: ['view'],
        reports: ['view', 'export'],
        production: ['view', 'create', 'edit'],
        notifications: ['view', 'edit'],
      }),
    },
    {
      name: 'Order Fulfilment Executive',
      description: 'Processes D2C & B2B orders, updates shipping statuses, and views customer delivery details.',
      permissions: makePerms({
        orders: ['view', 'edit'],
        customers: ['view'],
        notifications: ['view'],
      }),
    },
    {
      name: 'Inventory & Raw Materials Specialist',
      description: 'Monitors spice stock levels, raw material batches, and quality certificates.',
      permissions: makePerms({
        products: ['view', 'edit'],
        inventory: ['view', 'create', 'edit'],
        raw_materials: ['view', 'create', 'edit'],
        production: ['view', 'edit'],
      }),
    },
    {
      name: 'Blend Lab & Production Specialist',
      description: 'Reviews custom blends, manages recipes, and updates production & COA batches.',
      permissions: makePerms({
        blend_lab: ['view', 'edit'],
        recipes: ['view', 'create', 'edit'],
        production: ['view', 'create', 'edit'],
        raw_materials: ['view'],
      }),
    },
    {
      name: 'Customer Care & Support',
      description: 'Handles support tickets, customer inquiries, and order status lookups.',
      permissions: makePerms({
        orders: ['view'],
        customers: ['view', 'edit'],
        notifications: ['view', 'create', 'edit'],
      }),
    },
  ];
  const stmt = db.prepare(
    'INSERT INTO staff_roles (name, description, permissions_json, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const r of defaults) {
    stmt.run(r.name, r.description, JSON.stringify(r.permissions), 'system', now, now);
  }
}

export function hasPermission(admin, moduleKey, action = 'view') {
  if (!admin) return false;
  if (admin.isSuperAdmin) return true;
  return Boolean(admin.permissions?.[moduleKey]?.[action]);
}

function methodToAction(method) {
  if (method === 'GET' || method === 'HEAD') return 'view';
  if (method === 'POST') return 'create';
  if (method === 'PATCH' || method === 'PUT') return 'edit';
  if (method === 'DELETE') return 'delete';
  return 'edit';
}

/**
 * Returns:
 * - null: self-service / allowed for any authenticated admin or staff
 * - Array<{module, action}>: user must satisfy AT LEAST ONE of the requirements
 * - 'SUPER_ADMIN_ONLY': strictly super_admin
 */
export function resolveAdminRouteRequirements(pathname, method) {
  const act = methodToAction(method);

  // Self-service routes (strictly scoped to caller's own session/id)
  if (
    pathname === '/api/admin/auth/me' ||
    pathname === '/api/admin/auth/change-password' ||
    pathname === '/api/admin/staff/me/dashboard' ||
    pathname.startsWith('/api/admin/staff/me/') ||
    pathname === '/api/admin/search' ||
    pathname === '/api/admin/upload'
  ) {
    return null;
  }

  // Staff Management & Roles
  if (pathname.startsWith('/api/admin/staff')) {
    if (pathname.endsWith('/reset-password') || pathname.endsWith('/tasks')) {
      return [{ module: 'staff_management', action: 'edit' }];
    }
    return [{ module: 'staff_management', action: act }];
  }
  if (pathname === '/api/admin/users' || pathname.startsWith('/api/admin/users/')) {
    return [{ module: 'staff_management', action: act }];
  }

  // Dashboard & BI
  if (pathname === '/api/admin/dashboard') {
    return [{ module: 'dashboard', action: 'view' }];
  }
  if (pathname === '/api/admin/bi') {
    return [
      { module: 'dashboard', action: 'view' },
      { module: 'analytics', action: 'view' },
      { module: 'sales', action: 'view' },
    ];
  }

  // Orders
  if (pathname === '/api/admin/orders' || pathname.startsWith('/api/admin/orders/')) {
    return [{ module: 'orders', action: act }];
  }

  // Products
  if (pathname === '/api/admin/products' || pathname.startsWith('/api/admin/products/')) {
    return [{ module: 'products', action: act }];
  }

  // Raw Materials (Ingredients)
  if (pathname === '/api/admin/ingredients' || pathname.startsWith('/api/admin/ingredients/')) {
    return [
      { module: 'raw_materials', action: act },
      { module: 'inventory', action: act },
    ];
  }

  // Inventory
  if (pathname === '/api/admin/inventory' || pathname.startsWith('/api/admin/inventory/')) {
    return [{ module: 'inventory', action: act }];
  }

  // Blend Lab
  if (pathname === '/api/admin/blends' || pathname.startsWith('/api/admin/blends/')) {
    return [{ module: 'blend_lab', action: act }];
  }

  // Production & Quality / Batches / COA
  if (
    pathname === '/api/admin/quality' ||
    pathname.startsWith('/api/admin/quality/') ||
    pathname === '/api/admin/batches' ||
    pathname.startsWith('/api/admin/batches/')
  ) {
    return [{ module: 'production', action: act }];
  }

  // Customers, B2B, RFQs, Reviews
  if (
    pathname === '/api/admin/customers' ||
    pathname.startsWith('/api/admin/customers/') ||
    pathname === '/api/admin/b2b' ||
    pathname.startsWith('/api/admin/b2b/') ||
    pathname === '/api/admin/rfqs' ||
    pathname.startsWith('/api/admin/rfqs/') ||
    pathname === '/api/admin/reviews' ||
    pathname.startsWith('/api/admin/reviews/')
  ) {
    return [{ module: 'customers', action: act }];
  }

  // Recipes & Creators
  if (
    pathname === '/api/admin/creators' ||
    pathname.startsWith('/api/admin/creators/') ||
    pathname === '/api/admin/recipes' ||
    pathname.startsWith('/api/admin/recipes/')
  ) {
    return [{ module: 'recipes', action: act }];
  }

  // Sales, Payments, Refunds, Offers, Subscriptions
  if (
    pathname === '/api/admin/payments' ||
    pathname.startsWith('/api/admin/payments/') ||
    pathname === '/api/admin/refunds' ||
    pathname.startsWith('/api/admin/refunds/') ||
    pathname === '/api/admin/offers' ||
    pathname.startsWith('/api/admin/offers/') ||
    pathname === '/api/admin/subscriptions' ||
    pathname.startsWith('/api/admin/subscriptions/')
  ) {
    return [{ module: 'sales', action: act }];
  }

  // Analytics
  if (pathname === '/api/admin/analytics' || pathname.startsWith('/api/admin/analytics/')) {
    return [{ module: 'analytics', action: 'view' }];
  }

  // Reports & Exports
  if (pathname === '/api/admin/reports' || pathname.startsWith('/api/admin/reports/')) {
    if (pathname.includes('export') || pathname.endsWith('.csv')) {
      return [{ module: 'reports', action: 'export' }];
    }
    return [{ module: 'reports', action: 'view' }];
  }

  // Support & Notifications
  if (
    pathname === '/api/admin/support' ||
    pathname.startsWith('/api/admin/support/') ||
    pathname === '/api/admin/notifications' ||
    pathname.startsWith('/api/admin/notifications/')
  ) {
    return [{ module: 'notifications', action: act }];
  }

  // Settings, Content Studio & Editorial Lookbook CMS
  if (
    pathname === '/api/admin/settings' ||
    pathname.startsWith('/api/admin/settings/') ||
    pathname === '/api/admin/content' ||
    pathname.startsWith('/api/admin/content/') ||
    pathname === '/api/admin/editorial' ||
    pathname.startsWith('/api/admin/editorial/')
  ) {
    return [{ module: 'settings', action: act }];
  }

  return 'SUPER_ADMIN_ONLY';
}

export function enforceAdminPermission(admin, pathname, method) {
  if (!admin) return { allowed: false, reason: 'Authentication required.' };
  if (admin.isSuperAdmin) return { allowed: true };

  const reqs = resolveAdminRouteRequirements(pathname, method);
  if (reqs === null) return { allowed: true };
  if (reqs === 'SUPER_ADMIN_ONLY') {
    return { allowed: false, reason: 'This action requires Super Administrator privileges.' };
  }
  const ok = reqs.some((r) => hasPermission(admin, r.module, r.action));
  if (!ok) {
    const needed = reqs.map((r) => `${r.module}:${r.action}`).join(' or ');
    return { allowed: false, reason: `Access denied. Missing required permission (${needed}).` };
  }
  return { allowed: true };
}

export function generateEmployeeId(db) {
  const year = new Date().getFullYear();
  const rows = db
    .prepare("SELECT employee_id FROM admin_users WHERE employee_id LIKE ? ORDER BY employee_id DESC")
    .all(`EMP-${year}-%`);
  let maxNum = 0;
  for (const r of rows) {
    const m = String(r.employee_id || '').match(/EMP-\d{4}-(\d+)/);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `EMP-${year}-${String(maxNum + 1).padStart(3, '0')}`;
}

export function logStaffLoginAttempt(db, { adminId = null, email = '', employeeId = '', req, status = 'success' }) {
  try {
    const ip = req?.socket?.remoteAddress || '';
    const ua = String(req?.headers?.['user-agent'] || '').slice(0, 240);
    db.prepare(
      'INSERT INTO staff_login_history (admin_id, email, employee_id, ip, user_agent, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(adminId, email, employeeId, ip, ua, status, new Date().toISOString());
  } catch {
    // Non-blocking
  }
}

export function buildAdminClientPayload(db, adminRow) {
  const isSuperAdmin = adminRow.role === 'super_admin' && !adminRow.is_staff;
  let roleRow = null;
  if (adminRow.role_id) {
    roleRow = db.prepare('SELECT id, name, permissions_json FROM staff_roles WHERE id = ?').get(adminRow.role_id);
  }
  let permissions = {};
  try {
    const rolePerms = JSON.parse(roleRow?.permissions_json || '{}');
    const userPerms = JSON.parse(adminRow.permissions_json || '{}');
    const mods = new Set([...Object.keys(rolePerms), ...Object.keys(userPerms)]);
    for (const m of mods) {
      permissions[m] = { ...(rolePerms[m] || {}), ...(userPerms[m] || {}) };
    }
  } catch {
    permissions = {};
  }
  return {
    id: adminRow.id,
    name: adminRow.name,
    email: adminRow.email,
    role: adminRow.role,
    isStaff: Boolean(adminRow.is_staff),
    isSuperAdmin,
    employeeId: adminRow.employee_id || '',
    phone: adminRow.phone || '',
    avatar: adminRow.avatar || '',
    department: adminRow.department || 'Operations',
    designation: adminRow.designation || (isSuperAdmin ? 'Super Administrator' : 'Staff'),
    joiningDate: adminRow.joining_date || '',
    roleId: adminRow.role_id || null,
    roleName: isSuperAdmin ? 'Super Admin' : (roleRow?.name || adminRow.role || 'Staff'),
    permissions,
    lastLoginAt: adminRow.last_login_at || null,
  };
}

export async function handleStaffLogin(req, res, db, readBody, sendJson) {
  const body = await readBody(req);
  const identifier = String(body.identifier || body.email || '').trim();
  const password = String(body.password || '');
  if (!identifier || !password) {
    return sendJson(res, 400, { error: 'Employee ID or email and password are required.' });
  }

  const rateKey = `staff:${req.socket?.remoteAddress || 'local'}:${identifier.toLowerCase()}`;
  const rl = checkLoginRateLimit(rateKey);
  if (!rl.allowed) {
    return sendJson(res, 429, { error: `Too many failed attempts. Retry in ${rl.retryAfterSec}s.` });
  }

  const row = db
    .prepare('SELECT * FROM admin_users WHERE lower(email) = ? OR upper(employee_id) = ?')
    .get(identifier.toLowerCase(), identifier.toUpperCase());

  if (!row) {
    recordFailedLogin(rateKey);
    logStaffLoginAttempt(db, { email: identifier, status: 'failed_not_found', req });
    return sendJson(res, 401, { error: 'Invalid employee credentials.' });
  }

  if (!row.active) {
    logStaffLoginAttempt(db, {
      adminId: row.id,
      email: row.email,
      employeeId: row.employee_id || '',
      status: 'blocked_inactive',
      req,
    });
    return sendJson(res, 401, { error: 'Your staff account has been deactivated. Contact your administrator.' });
  }

  if (!verifyPassword(password, row.password_hash)) {
    recordFailedLogin(rateKey);
    logStaffLoginAttempt(db, {
      adminId: row.id,
      email: row.email,
      employeeId: row.employee_id || '',
      status: 'failed_password',
      req,
    });
    return sendJson(res, 401, { error: 'Invalid employee credentials.' });
  }

  clearFailedLogins(rateKey);
  revokeAdminSession(db, req);
  const session = createAdminSession(db, row.id, req);
  setSessionCookie(res, session.token);

  logStaffLoginAttempt(db, {
    adminId: row.id,
    email: row.email,
    employeeId: row.employee_id || '',
    status: 'success',
    req,
  });
  recordAuditLog(db, row, 'STAFF_LOGIN', 'staff_user', row.id, {
    employeeId: row.employee_id || '',
    ip: req.socket?.remoteAddress || '',
  });

  const payload = buildAdminClientPayload(db, row);
  return sendJson(res, 200, {
    admin: payload,
    expiresAt: session.expiresAt,
  });
}

export async function handleStaffRbacRoutes(req, res, pathname, method, searchParams, db, admin, readBody, sendJson) {
  if (!pathname.startsWith('/api/admin/staff')) return null;

  // =========================================================================
  // SELF-SERVICE STAFF DASHBOARD & TASKS (STRICTLY SCOPED TO CALLER)
  // =========================================================================
  if (pathname === '/api/admin/staff/me/dashboard' && method === 'GET') {
    const tasks = db
      .prepare('SELECT * FROM staff_tasks WHERE assigned_to_id = ? ORDER BY CASE status WHEN \'Completed\' THEN 2 WHEN \'In Progress\' THEN 0 ELSE 1 END, id DESC')
      .all(admin.id);
    const loginHistory = db
      .prepare('SELECT id, ip, user_agent, status, created_at FROM staff_login_history WHERE admin_id = ? ORDER BY id DESC LIMIT 12')
      .all(admin.id);
    const recentActivity = db
      .prepare('SELECT id, action, entity_type, entity_id, details_json, created_at FROM admin_audit_logs WHERE admin_id = ? ORDER BY id DESC LIMIT 15')
      .all(admin.id);

    const deptCount = db
      .prepare('SELECT COUNT(*) as c FROM admin_users WHERE department = ? AND active = 1')
      .get(admin.department || 'Operations').c;

    const pendingCount = tasks.filter((t) => t.status === 'Pending').length;
    const inProgressCount = tasks.filter((t) => t.status === 'In Progress').length;
    const completedCount = tasks.filter((t) => t.status === 'Completed').length;

    const notifications = [];
    if (pendingCount > 0) {
      notifications.push({
        id: 'notif-pending-tasks',
        title: `${pendingCount} pending task${pendingCount > 1 ? 's' : ''} assigned to you`,
        detail: `Check your task queue in ${admin.department || 'Operations'}.`,
        severity: 'warning',
        createdAt: new Date().toISOString(),
      });
    }
    if (hasPermission(admin, 'orders', 'view')) {
      const pendingOrders = db.prepare("SELECT COUNT(*) as c FROM orders WHERE fulfilment_status IN ('New','Processing')").get().c;
      if (pendingOrders > 0) {
        notifications.push({
          id: 'notif-orders',
          title: `${pendingOrders} active orders awaiting fulfilment`,
          detail: 'Authorized for Orders module.',
          severity: 'info',
          createdAt: new Date().toISOString(),
        });
      }
    }
    if (hasPermission(admin, 'inventory', 'view') || hasPermission(admin, 'raw_materials', 'view')) {
      const lowIng = db.prepare('SELECT COUNT(*) as c FROM ingredients WHERE stock_kg <= low_stock_kg').get().c;
      if (lowIng > 0) {
        notifications.push({
          id: 'notif-low-ing',
          title: `${lowIng} raw materials below low-stock threshold`,
          detail: 'Review stock levels in Inventory / Raw Materials.',
          severity: 'danger',
          createdAt: new Date().toISOString(),
        });
      }
    }

    const authorizedModules = STAFF_MODULES.filter((m) => hasPermission(admin, m.key, 'view')).map((m) => ({
      ...m,
      actions: admin.isSuperAdmin
        ? { view: true, create: true, edit: true, delete: true, export: true }
        : (admin.permissions?.[m.key] || {}),
    }));

    return sendJson(res, 200, {
      profile: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        employeeId: admin.employeeId,
        phone: admin.phone,
        avatar: admin.avatar,
        department: admin.department,
        designation: admin.designation,
        joiningDate: admin.joiningDate,
        roleName: admin.roleName,
        isStaff: admin.isStaff,
        isSuperAdmin: admin.isSuperAdmin,
        lastLoginAt: admin.lastLoginAt,
      },
      summary: {
        totalTasks: tasks.length,
        pendingTasks: pendingCount,
        inProgressTasks: inProgressCount,
        completedTasks: completedCount,
        departmentHeadcount: deptCount,
        authorizedModuleCount: authorizedModules.length,
      },
      tasks,
      authorizedModules,
      notifications,
      loginHistory,
      recentActivity,
    });
  }

  const selfTaskMatch = pathname.match(/^\/api\/admin\/staff\/me\/tasks\/(\d+)$/);
  if (selfTaskMatch && method === 'PATCH') {
    const taskId = Number(selfTaskMatch[1]);
    const task = db.prepare('SELECT * FROM staff_tasks WHERE id = ?').get(taskId);
    if (!task) return sendJson(res, 404, { error: 'Task not found.' });
    if (task.assigned_to_id !== admin.id && !admin.isSuperAdmin) {
      return sendJson(res, 403, { error: 'You can only update your own assigned tasks.' });
    }
    const b = await readBody(req);
    const allowedStatuses = ['Pending', 'In Progress', 'Completed'];
    const nextStatus = allowedStatuses.includes(b.status) ? b.status : task.status;
    const nextNotes = b.notes !== undefined ? String(b.notes) : task.notes;
    db.prepare('UPDATE staff_tasks SET status = ?, notes = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      nextNotes,
      new Date().toISOString(),
      taskId
    );
    recordAuditLog(db, admin, 'STAFF_UPDATE_TASK', 'staff_task', taskId, {
      title: task.title,
      status: nextStatus,
    });
    return sendJson(res, 200, { ok: true, id: taskId, status: nextStatus });
  }

  // =========================================================================
  // CUSTOM ROLES CRUD
  // =========================================================================
  if (pathname === '/api/admin/staff/roles' && method === 'GET') {
    const roles = db.prepare('SELECT * FROM staff_roles ORDER BY id ASC').all().map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      permissions: JSON.parse(r.permissions_json || '{}'),
      createdBy: r.created_by,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      staffCount: db.prepare('SELECT COUNT(*) as c FROM admin_users WHERE role_id = ?').get(r.id).c,
    }));
    return sendJson(res, 200, { roles, modules: STAFF_MODULES, actions: STAFF_ACTIONS });
  }

  if (pathname === '/api/admin/staff/roles' && method === 'POST') {
    const b = await readBody(req);
    const name = String(b.name || '').trim();
    if (!name) return sendJson(res, 400, { error: 'Role name is required.' });
    const exists = db.prepare('SELECT id FROM staff_roles WHERE lower(name) = ?').get(name.toLowerCase());
    if (exists) return sendJson(res, 409, { error: 'A role with this name already exists.' });
    const perms = sanitizePermissions(b.permissions || {});
    const now = new Date().toISOString();
    const r = db
      .prepare('INSERT INTO staff_roles (name, description, permissions_json, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(name, String(b.description || ''), JSON.stringify(perms), admin.email, now, now);
    recordAuditLog(db, admin, 'CREATE_STAFF_ROLE', 'staff_role', r.lastInsertRowid, { name });
    return sendJson(res, 201, { id: r.lastInsertRowid, name, permissions: perms });
  }

  const roleMatch = pathname.match(/^\/api\/admin\/staff\/roles\/(\d+)$/);
  if (roleMatch && method === 'PATCH') {
    const roleId = Number(roleMatch[1]);
    const existing = db.prepare('SELECT * FROM staff_roles WHERE id = ?').get(roleId);
    if (!existing) return sendJson(res, 404, { error: 'Role not found.' });
    if (admin.roleId === roleId && !admin.isSuperAdmin) {
      return sendJson(res, 403, { error: 'You cannot modify your own assigned role.' });
    }
    const b = await readBody(req);
    const name = b.name !== undefined ? String(b.name).trim() : existing.name;
    const description = b.description !== undefined ? String(b.description) : existing.description;
    const perms = b.permissions !== undefined ? sanitizePermissions(b.permissions) : JSON.parse(existing.permissions_json || '{}');
    db.prepare('UPDATE staff_roles SET name = ?, description = ?, permissions_json = ?, updated_at = ? WHERE id = ?').run(
      name,
      description,
      JSON.stringify(perms),
      new Date().toISOString(),
      roleId
    );
    recordAuditLog(db, admin, 'UPDATE_STAFF_ROLE', 'staff_role', roleId, { name });
    return sendJson(res, 200, { ok: true, id: roleId, name, permissions: perms });
  }

  if (roleMatch && method === 'DELETE') {
    const roleId = Number(roleMatch[1]);
    const assigned = db.prepare('SELECT COUNT(*) as c FROM admin_users WHERE role_id = ?').get(roleId).c;
    if (assigned > 0) {
      return sendJson(res, 400, { error: `Cannot delete role while ${assigned} staff member(s) are assigned to it.` });
    }
    db.prepare('DELETE FROM staff_roles WHERE id = ?').run(roleId);
    recordAuditLog(db, admin, 'DELETE_STAFF_ROLE', 'staff_role', roleId, {});
    return sendJson(res, 200, { ok: true });
  }

  // =========================================================================
  // ADMIN STAFF OVERVIEW & DIRECTORY
  // =========================================================================
  if (pathname === '/api/admin/staff/overview' && method === 'GET') {
    const rows = db
      .prepare(
        `SELECT a.id, a.name, a.email, a.role, a.active, a.last_login_at, a.created_at,
                a.employee_id, a.phone, a.avatar, a.department, a.designation, a.joining_date,
                a.role_id, a.permissions_json, a.is_staff, r.name as role_name, r.permissions_json as role_permissions_json
         FROM admin_users a
         LEFT JOIN staff_roles r ON r.id = a.role_id
         ORDER BY a.is_staff ASC, a.id DESC`
      )
      .all();

    const staff = rows.map((r) => {
      const isSuperAdmin = r.role === 'super_admin' && !r.is_staff;
      let effectivePermissions = {};
      let overridePermissions = {};
      try {
        const rp = JSON.parse(r.role_permissions_json || '{}');
        overridePermissions = JSON.parse(r.permissions_json || '{}');
        const mods = new Set([...Object.keys(rp), ...Object.keys(overridePermissions)]);
        for (const m of mods) {
          effectivePermissions[m] = { ...(rp[m] || {}), ...(overridePermissions[m] || {}) };
        }
      } catch {
        effectivePermissions = {};
      }
      const taskStats = db
        .prepare(
          `SELECT COUNT(*) as total,
                  SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) as completed,
                  SUM(CASE WHEN status != 'Completed' THEN 1 ELSE 0 END) as pending
           FROM staff_tasks WHERE assigned_to_id = ?`
        )
        .get(r.id);

      return {
        id: r.id,
        name: r.name,
        email: r.email,
        role: r.role,
        isStaff: Boolean(r.is_staff),
        isSuperAdmin,
        active: Boolean(r.active),
        employeeId: r.employee_id || (isSuperAdmin ? 'ADMIN-001' : ''),
        phone: r.phone || '',
        avatar: r.avatar || '',
        department: r.department || (isSuperAdmin ? 'Executive' : 'Operations'),
        designation: r.designation || (isSuperAdmin ? 'Super Administrator' : 'Staff'),
        joiningDate: r.joining_date || (r.created_at ? r.created_at.slice(0, 10) : ''),
        roleId: r.role_id || null,
        roleName: isSuperAdmin ? 'Super Admin' : (r.role_name || r.role || 'Custom'),
        permissions: effectivePermissions,
        overridePermissions,
        lastLoginAt: r.last_login_at,
        createdAt: r.created_at,
        taskStats: {
          total: taskStats?.total || 0,
          completed: taskStats?.completed || 0,
          pending: taskStats?.pending || 0,
        },
      };
    });

    const staffOnly = staff.filter((s) => s.isStaff);
    const byDepartment = {};
    for (const s of staffOnly) {
      byDepartment[s.department] = (byDepartment[s.department] || 0) + 1;
    }

    const roles = db.prepare('SELECT * FROM staff_roles ORDER BY id ASC').all().map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      permissions: JSON.parse(r.permissions_json || '{}'),
      staffCount: staffOnly.filter((s) => s.roleId === r.id).length,
    }));

    const recentLogins = db
      .prepare(
        `SELECT h.*, a.name as staff_name, a.department
         FROM staff_login_history h
         LEFT JOIN admin_users a ON a.id = h.admin_id
         ORDER BY h.id DESC LIMIT 30`
      )
      .all();

    const recentActivity = db
      .prepare('SELECT * FROM admin_audit_logs ORDER BY id DESC LIMIT 40')
      .all();

    return sendJson(res, 200, {
      stats: {
        totalStaff: staffOnly.length,
        activeStaff: staffOnly.filter((s) => s.active).length,
        inactiveStaff: staffOnly.filter((s) => !s.active).length,
        totalAdmins: staff.filter((s) => !s.isStaff).length,
        departmentsCount: Object.keys(byDepartment).length,
        byDepartment,
      },
      staff,
      roles,
      recentLogins,
      recentActivity,
      nextEmployeeId: generateEmployeeId(db),
      modules: STAFF_MODULES,
      actions: STAFF_ACTIONS,
      departments: DEPARTMENTS,
    });
  }

  // =========================================================================
  // CREATE STAFF ACCOUNT
  // =========================================================================
  if (pathname === '/api/admin/staff' && method === 'POST') {
    const b = await readBody(req);
    const name = String(b.name || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!name || !email.includes('@') || password.length < 8) {
      return sendJson(res, 400, { error: 'Full name, valid email, and password (8+ chars) are required.' });
    }
    const dup = db.prepare('SELECT id FROM admin_users WHERE lower(email) = ?').get(email);
    if (dup) return sendJson(res, 409, { error: 'An account with this email already exists.' });

    const employeeId = String(b.employeeId || '').trim().toUpperCase() || generateEmployeeId(db);
    const dupEmp = db.prepare('SELECT id FROM admin_users WHERE upper(employee_id) = ?').get(employeeId);
    if (dupEmp) return sendJson(res, 409, { error: `Employee ID ${employeeId} is already assigned.` });

    const roleId = b.roleId ? Number(b.roleId) : null;
    const perms = sanitizePermissions(b.permissions || {});
    const now = new Date().toISOString();
    const joiningDate = String(b.joiningDate || now.slice(0, 10));

    const r = db
      .prepare(
        `INSERT INTO admin_users
         (name, email, password_hash, role, active, employee_id, phone, avatar, department, designation, joining_date, role_id, permissions_json, is_staff, created_at)
         VALUES (?, ?, ?, 'staff', 1, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
      )
      .run(
        name,
        email,
        hashPassword(password),
        employeeId,
        String(b.phone || '').trim(),
        String(b.avatar || '').trim(),
        String(b.department || 'Operations').trim(),
        String(b.designation || 'Executive').trim(),
        joiningDate,
        roleId,
        JSON.stringify(perms),
        now
      );

    const newId = Number(r.lastInsertRowid);
    recordAuditLog(db, admin, 'CREATE_STAFF', 'staff_user', newId, {
      employeeId,
      email,
      department: b.department || 'Operations',
      roleId,
    });

    const created = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(newId);
    return sendJson(res, 201, { id: newId, employeeId, staff: buildAdminClientPayload(db, created) });
  }

  // =========================================================================
  // STAFF DETAIL, UPDATE, PASSWORD RESET, TASK ASSIGN, DELETE
  // =========================================================================
  const staffResetMatch = pathname.match(/^\/api\/admin\/staff\/(\d+)\/reset-password$/);
  if (staffResetMatch && method === 'POST') {
    const id = Number(staffResetMatch[1]);
    const target = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(id);
    if (!target) return sendJson(res, 404, { error: 'Staff member not found.' });
    if (target.role === 'super_admin' && !target.is_staff && !admin.isSuperAdmin) {
      return sendJson(res, 403, { error: 'Cannot reset password of a Super Administrator.' });
    }
    const b = await readBody(req);
    const next = String(b.newPassword || '');
    if (next.length < 8) return sendJson(res, 400, { error: 'New password must be at least 8 characters.' });
    db.prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?').run(hashPassword(next), id);
    // Revoke all active sessions so old credentials/sessions cannot persist
    db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(id);
    recordAuditLog(db, admin, 'RESET_STAFF_PASSWORD', 'staff_user', id, { employeeId: target.employee_id, email: target.email });
    return sendJson(res, 200, { ok: true });
  }

  const staffTaskAssignMatch = pathname.match(/^\/api\/admin\/staff\/(\d+)\/tasks$/);
  if (staffTaskAssignMatch && method === 'POST') {
    const id = Number(staffTaskAssignMatch[1]);
    const target = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(id);
    if (!target) return sendJson(res, 404, { error: 'Staff member not found.' });
    const b = await readBody(req);
    const title = String(b.title || '').trim();
    if (!title) return sendJson(res, 400, { error: 'Task title is required.' });
    const now = new Date().toISOString();
    const r = db
      .prepare(
        'INSERT INTO staff_tasks (assigned_to_id, title, department, priority, status, due_date, notes, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        id,
        title,
        String(b.department || target.department || 'Operations'),
        String(b.priority || 'Medium'),
        'Pending',
        String(b.dueDate || ''),
        String(b.notes || ''),
        admin.email,
        now,
        now
      );
    recordAuditLog(db, admin, 'ASSIGN_STAFF_TASK', 'staff_task', r.lastInsertRowid, {
      assignedTo: target.employee_id || target.email,
      title,
    });
    return sendJson(res, 201, { id: Number(r.lastInsertRowid), title, status: 'Pending' });
  }

  const staffIdMatch = pathname.match(/^\/api\/admin\/staff\/(\d+)$/);
  if (staffIdMatch && method === 'GET') {
    const id = Number(staffIdMatch[1]);
    const row = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(id);
    if (!row) return sendJson(res, 404, { error: 'Staff member not found.' });
    const profile = buildAdminClientPayload(db, row);
    profile.active = Boolean(row.active);
    profile.overridePermissions = JSON.parse(row.permissions_json || '{}');
    const loginHistory = db
      .prepare('SELECT * FROM staff_login_history WHERE admin_id = ? ORDER BY id DESC LIMIT 25')
      .all(id);
    const activity = db
      .prepare('SELECT * FROM admin_audit_logs WHERE admin_id = ? ORDER BY id DESC LIMIT 30')
      .all(id);
    const tasks = db
      .prepare('SELECT * FROM staff_tasks WHERE assigned_to_id = ? ORDER BY id DESC')
      .all(id);
    return sendJson(res, 200, { profile, loginHistory, activity, tasks });
  }

  if (staffIdMatch && method === 'PATCH') {
    const id = Number(staffIdMatch[1]);
    const target = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(id);
    if (!target) return sendJson(res, 404, { error: 'Staff member not found.' });

    const targetIsSuper = target.role === 'super_admin' && !target.is_staff;
    if (targetIsSuper && !admin.isSuperAdmin) {
      return sendJson(res, 403, { error: 'Cannot modify a Super Administrator account.' });
    }

    const b = await readBody(req);

    // Critical security rule: Staff CANNOT modify their own role or permissions
    if (id === admin.id && !admin.isSuperAdmin && (b.roleId !== undefined || b.permissions !== undefined || b.active !== undefined)) {
      return sendJson(res, 403, { error: 'You cannot modify your own role, permissions, or account status.' });
    }

    const nextName = b.name !== undefined ? String(b.name).trim() : target.name;
    const nextEmail = b.email !== undefined ? String(b.email).trim().toLowerCase() : target.email;
    if (nextEmail !== target.email) {
      const dup = db.prepare('SELECT id FROM admin_users WHERE lower(email) = ? AND id != ?').get(nextEmail, id);
      if (dup) return sendJson(res, 409, { error: 'Another account already uses this email.' });
    }
    const nextEmpId = b.employeeId !== undefined ? String(b.employeeId).trim().toUpperCase() : target.employee_id;
    const nextPhone = b.phone !== undefined ? String(b.phone).trim() : target.phone;
    const nextAvatar = b.avatar !== undefined ? String(b.avatar).trim() : target.avatar;
    const nextDept = b.department !== undefined ? String(b.department).trim() : target.department;
    const nextDesig = b.designation !== undefined ? String(b.designation).trim() : target.designation;
    const nextJoin = b.joiningDate !== undefined ? String(b.joiningDate).trim() : target.joining_date;
    const nextRoleId = b.roleId !== undefined ? (b.roleId ? Number(b.roleId) : null) : target.role_id;
    const nextPermsJson =
      b.permissions !== undefined
        ? JSON.stringify(sanitizePermissions(b.permissions))
        : target.permissions_json;
    const nextActive = b.active !== undefined ? (b.active ? 1 : 0) : target.active;

    db.prepare(
      `UPDATE admin_users
       SET name = ?, email = ?, employee_id = ?, phone = ?, avatar = ?, department = ?, designation = ?,
           joining_date = ?, role_id = ?, permissions_json = ?, active = ?
       WHERE id = ?`
    ).run(
      nextName,
      nextEmail,
      nextEmpId,
      nextPhone,
      nextAvatar,
      nextDept,
      nextDesig,
      nextJoin,
      nextRoleId,
      nextPermsJson,
      nextActive,
      id
    );

    // Immediate revocation when deactivated!
    if (nextActive === 0) {
      db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(id);
      recordAuditLog(db, admin, 'DEACTIVATE_STAFF', 'staff_user', id, { employeeId: nextEmpId, email: nextEmail });
    } else if (b.permissions !== undefined || b.roleId !== undefined) {
      recordAuditLog(db, admin, 'UPDATE_STAFF_PERMISSIONS', 'staff_user', id, {
        employeeId: nextEmpId,
        roleId: nextRoleId,
      });
    } else {
      recordAuditLog(db, admin, 'UPDATE_STAFF', 'staff_user', id, { employeeId: nextEmpId, department: nextDept });
    }

    const updated = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(id);
    return sendJson(res, 200, { ok: true, staff: { ...buildAdminClientPayload(db, updated), active: Boolean(updated.active) } });
  }

  if (staffIdMatch && method === 'DELETE') {
    const id = Number(staffIdMatch[1]);
    const target = db.prepare('SELECT * FROM admin_users WHERE id = ?').get(id);
    if (!target) return sendJson(res, 404, { error: 'Staff member not found.' });
    if ((target.role === 'super_admin' && !target.is_staff) || id === admin.id) {
      return sendJson(res, 403, { error: 'Cannot delete a Super Administrator or your own active account.' });
    }
    db.prepare('DELETE FROM admin_sessions WHERE admin_id = ?').run(id);
    db.prepare('DELETE FROM staff_tasks WHERE assigned_to_id = ?').run(id);
    db.prepare('DELETE FROM admin_users WHERE id = ?').run(id);
    recordAuditLog(db, admin, 'DELETE_STAFF', 'staff_user', id, {
      employeeId: target.employee_id,
      email: target.email,
      name: target.name,
    });
    return sendJson(res, 200, { ok: true });
  }

  return null;
}
