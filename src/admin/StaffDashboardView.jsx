import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bell,
  Briefcase,
  CheckCircle2,
  Clock,
  ShieldCheck,
  User,
} from 'lucide-react';
import { adminFetch, fmtDate } from './adminApi';

const MODULE_PATH_MAP = {
  dashboard: '/admin/dashboard',
  orders: '/admin/orders',
  products: '/admin/products',
  blend_lab: '/admin/blends',
  inventory: '/admin/inventory',
  raw_materials: '/admin/ingredients',
  customers: '/admin/customers',
  sales: '/admin/revenue',
  analytics: '/admin/analytics',
  reports: '/admin/reports',
  recipes: '/admin/creators',
  production: '/admin/quality',
  notifications: '/admin/support',
  settings: '/admin/settings',
  staff_management: '/admin/staff',
};

export function StaffDashboardView({ navigate, toast }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/staff/me/dashboard');
      setData(res);
    } catch (e) {
      toast?.(e.message || 'Failed to load staff dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateTaskStatus = async (taskId, status) => {
    setUpdatingId(taskId);
    try {
      await adminFetch(`/api/admin/staff/me/tasks/${taskId}`, {
        method: 'PATCH',
        body: { status },
      });
      toast?.(`Task marked as ${status}.`);
      await load();
    } catch (e) {
      toast?.(e.message || 'Could not update task.');
    } finally {
      setUpdatingId(null);
    }
  };

  if (loading && !data) {
    return <div className="admin-card" style={{ padding: 32, textAlign: 'center', color: 'var(--admin-muted)' }}>Loading your workspace...</div>;
  }

  const profile = data?.profile || {};
  const summary = data?.summary || {};
  const tasks = data?.tasks || [];
  const modules = data?.authorizedModules || [];
  const notifications = data?.notifications || [];
  const activity = data?.recentActivity || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Personalized Welcome Banner */}
      <div
        className="admin-card"
        style={{
          padding: 24,
          background: 'linear-gradient(135deg, #fffaf4 0%, #f8efe4 100%)',
          border: '1px solid #eadbcc',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {profile.avatar ? (
            <img src={profile.avatar} alt={profile.name} style={{ width: 60, height: 60, borderRadius: '50%', objectFit: 'cover', border: '2px solid #d9b89c' }} />
          ) : (
            <div style={{ width: 60, height: 60, borderRadius: '50%', background: '#9e331f', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 20 }}>
              {(profile.name || 'E').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <span className="admin-eyebrow" style={{ color: '#9e331f' }}>EMPLOYEE WORKSPACE · {profile.department || 'Operations'}</span>
            <h1 style={{ margin: '4px 0 4px', fontSize: 24, color: '#2b1d14' }}>Welcome back, {profile.name}</h1>
            <div style={{ fontSize: 13, color: '#6b5344' }}>
              {profile.designation || 'Staff'} · Role: <strong>{profile.roleName}</strong> · ID: <code>{profile.employeeId || 'STAFF'}</code>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <span className="admin-badge success" style={{ padding: '6px 12px', fontSize: 12 }}>
            <ShieldCheck size={14} style={{ marginRight: 5 }} /> {summary.authorizedModuleCount || 0} Authorized Modules
          </span>
        </div>
      </div>

      {/* Staff KPI Row */}
      <div className="admin-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        <div className="admin-kpi">
          <div className="admin-kpi-label"><Clock size={14} /> Pending Work</div>
          <div className="admin-kpi-val" style={{ color: '#b45309' }}>{(summary.pendingTasks || 0) + (summary.inProgressTasks || 0)}</div>
          <div className="admin-kpi-sub">{summary.inProgressTasks || 0} in progress</div>
        </div>
        <div className="admin-kpi">
          <div className="admin-kpi-label"><CheckCircle2 size={14} /> Completed Tasks</div>
          <div className="admin-kpi-val" style={{ color: '#1f6f4a' }}>{summary.completedTasks || 0}</div>
          <div className="admin-kpi-sub">Of {summary.totalTasks || 0} assigned</div>
        </div>
        <div className="admin-kpi">
          <div className="admin-kpi-label"><Briefcase size={14} /> Department</div>
          <div className="admin-kpi-val" style={{ fontSize: 19 }}>{profile.department || 'Operations'}</div>
          <div className="admin-kpi-sub">{summary.departmentHeadcount || 1} active team member(s)</div>
        </div>
        <div className="admin-kpi">
          <div className="admin-kpi-label"><ShieldCheck size={14} /> Access Scope</div>
          <div className="admin-kpi-val">{summary.authorizedModuleCount || 0}</div>
          <div className="admin-kpi-sub">Server-verified modules</div>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 20 }}>
        {/* Assigned Tasks */}
        <div className="admin-card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>My Assigned Tasks</h3>
            <span className="admin-badge">{tasks.length} total</span>
          </div>
          {tasks.length === 0 ? (
            <div style={{ padding: 22, textAlign: 'center', color: 'var(--admin-muted)', background: '#faf7f2', borderRadius: 10, fontSize: 13 }}>
              No tasks currently assigned to your queue.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {tasks.map((t) => (
                <div key={t.id} style={{ padding: 12, borderRadius: 10, border: '1px solid #ece3d6', background: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13.5, color: '#2b1d14' }}>{t.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--admin-muted)', marginTop: 2 }}>
                      Priority: <strong>{t.priority}</strong> {t.due_date ? `· Due ${t.due_date}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span className={`admin-badge ${t.status === 'Completed' ? 'success' : t.status === 'In Progress' ? 'warning' : ''}`}>{t.status}</span>
                    {t.status !== 'In Progress' && t.status !== 'Completed' && (
                      <button type="button" className="admin-btn sm" disabled={updatingId === t.id} onClick={() => updateTaskStatus(t.id, 'In Progress')}>
                        Start
                      </button>
                    )}
                    {t.status !== 'Completed' && (
                      <button type="button" className="admin-btn primary sm" disabled={updatingId === t.id} onClick={() => updateTaskStatus(t.id, 'Completed')}>
                        Complete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Notifications & Authorized Modules */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="admin-card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 7 }}>
              <Bell size={16} /> Relevant Notifications
            </h3>
            {notifications.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--admin-muted)' }}>You are all caught up — no pending alerts.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {notifications.map((n) => (
                  <div key={n.id} style={{ padding: '10px 12px', borderRadius: 8, background: '#faf6f0', border: '1px solid #eadfd1' }}>
                    <div style={{ fontWeight: 600, fontSize: 13, color: '#2b1d14' }}>{n.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--admin-muted)', marginTop: 2 }}>{n.detail}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admin-card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Your Authorized Modules</h3>
            {modules.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--admin-muted)' }}>No operational modules assigned yet. Contact your administrator.</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 10 }}>
                {modules.map((m) => {
                  const dest = MODULE_PATH_MAP[m.key];
                  const activeActs = Object.entries(m.actions || {}).filter(([, v]) => v).map(([k]) => k);
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => dest && navigate(dest)}
                      style={{
                        textAlign: 'left',
                        padding: 12,
                        borderRadius: 10,
                        border: '1px solid #e7dcd0',
                        background: '#fffaf4',
                        cursor: dest ? 'pointer' : 'default',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 700, fontSize: 13, color: '#2b1d14' }}>
                        <span>{m.label}</span>
                        {dest && <ArrowRight size={13} color="#9e331f" />}
                      </div>
                      <div style={{ fontSize: 11, color: '#7a5f4d', textTransform: 'capitalize' }}>
                        {activeActs.join(' · ')}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Profile & Recent Activity */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 20 }}>
        <div className="admin-card" style={{ padding: 20 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 7 }}>
            <User size={16} /> My Employee Profile
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13 }}>
            <div><span style={{ color: 'var(--admin-muted)' }}>Employee ID:</span> <strong>{profile.employeeId || '—'}</strong></div>
            <div><span style={{ color: 'var(--admin-muted)' }}>Role:</span> <strong>{profile.roleName}</strong></div>
            <div><span style={{ color: 'var(--admin-muted)' }}>Department:</span> <strong>{profile.department}</strong></div>
            <div><span style={{ color: 'var(--admin-muted)' }}>Designation:</span> <strong>{profile.designation}</strong></div>
            <div><span style={{ color: 'var(--admin-muted)' }}>Email:</span> <strong>{profile.email}</strong></div>
            <div><span style={{ color: 'var(--admin-muted)' }}>Phone:</span> <strong>{profile.phone || '—'}</strong></div>
            <div><span style={{ color: 'var(--admin-muted)' }}>Joined:</span> <strong>{profile.joiningDate || '—'}</strong></div>
            <div><span style={{ color: 'var(--admin-muted)' }}>Last Login:</span> <strong>{profile.lastLoginAt ? fmtDate(profile.lastLoginAt) : 'Active now'}</strong></div>
          </div>
        </div>

        <div className="admin-card" style={{ padding: 20 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Activity size={16} /> My Recent Activity
          </h3>
          {activity.length === 0 ? (
            <div style={{ fontSize: 13, color: 'var(--admin-muted)' }}>No recent actions logged yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activity.slice(0, 7).map((a) => (
                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, borderBottom: '1px solid #f2ebe1', paddingBottom: 6 }}>
                  <div>
                    <code style={{ background: '#faf6f0', padding: '2px 6px', borderRadius: 4, fontSize: 11.5 }}>{a.action}</code>
                    <span style={{ marginLeft: 6, color: 'var(--admin-muted)' }}>{a.entity_type}</span>
                  </div>
                  <span style={{ color: 'var(--admin-muted)', fontSize: 11.5 }}>{fmtDate(a.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
