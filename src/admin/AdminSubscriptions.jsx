import React, { useEffect, useState } from 'react';
import { Calendar, Edit3, RefreshCw, Save, X } from 'lucide-react';
import { adminFetch, inr } from './adminApi';

export function AdminSubscriptions({ setToast }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editPlan, setEditPlan] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await adminFetch('/api/admin/subscriptions');
      setData(res);
    } catch (e) {
      setToast?.(e.message || 'Failed to load subscriptions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const savePlan = async (e) => {
    e.preventDefault();
    if (!editPlan) return;
    try {
      await adminFetch(`/api/admin/subscriptions/plans/${editPlan.id}`, {
        method: 'PATCH',
        body: {
          name: editPlan.name,
          durationMonths: Number(editPlan.duration_months),
          discountPercent: Number(editPlan.discount_percent),
          defaultFrequency: editPlan.default_frequency,
          description: editPlan.description,
          active: Boolean(editPlan.active),
        },
      });
      setToast?.(`Updated subscription plan "${editPlan.name}".`);
      setEditPlan(null);
      await load();
    } catch (err) {
      setToast?.(err.message);
    }
  };

  const updateSubStatus = async (subId, status) => {
    try {
      await adminFetch(`/api/admin/subscriptions/${encodeURIComponent(subId)}`, {
        method: 'PATCH',
        body: { status },
      });
      setToast?.(`Subscription ${subId} marked ${status}.`);
      await load();
    } catch (err) {
      setToast?.(err.message);
    }
  };

  if (loading && !data) {
    return <div className="admin-card" style={{ padding: 28 }}>Loading Subscriptions Management...</div>;
  }

  const summary = data?.summary || {};
  const plans = data?.plans || [];
  const subs = data?.subscriptions || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div className="admin-page-head">
        <span className="admin-eyebrow">RECURRING REVENUE</span>
        <h1 className="admin-page-title">Pantry Subscriptions & Plans</h1>
        <p className="admin-page-sub">Manage subscription durations, discounts, customer subscriptions, and recurring replenishment orders.</p>
      </div>

      <div className="admin-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        <div className="admin-kpi">
          <div className="admin-kpi-label"><RefreshCw size={14} /> Active Subscriptions</div>
          <div className="admin-kpi-val" style={{ color: '#1f6f4a' }}>{summary.activeCount || 0}</div>
          <div className="admin-kpi-sub">{summary.totalSubscriptions || 0} total enrolled</div>
        </div>
        <div className="admin-kpi">
          <div className="admin-kpi-label"><Calendar size={14} /> Paused</div>
          <div className="admin-kpi-val">{summary.pausedCount || 0}</div>
          <div className="admin-kpi-sub">Temporarily on hold</div>
        </div>
        <div className="admin-kpi">
          <div className="admin-kpi-label">Cancelled</div>
          <div className="admin-kpi-val">{summary.cancelledCount || 0}</div>
          <div className="admin-kpi-sub">Ended plans</div>
        </div>
        <div className="admin-kpi">
          <div className="admin-kpi-label">Active Cycle Run-Rate</div>
          <div className="admin-kpi-val">{inr(summary.recurringRunRate || 0)}</div>
          <div className="admin-kpi-sub">Per billing cycle</div>
        </div>
      </div>

      {/* Plans Configuration */}
      <div className="admin-card" style={{ padding: 20 }}>
        <h3 style={{ margin: '0 0 12px' }}>Subscription Plans & Discounts</h3>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Plan Name</th>
                <th>Duration</th>
                <th>Discount %</th>
                <th>Default Frequency</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id}>
                  <td><strong>{p.name}</strong><div style={{ fontSize: 12, color: 'var(--admin-muted)' }}>{p.description}</div></td>
                  <td>{p.duration_months} month(s)</td>
                  <td><strong>{p.discount_percent}%</strong></td>
                  <td>{p.default_frequency}</td>
                  <td><span className={`admin-badge ${p.active ? 'success' : 'danger'}`}>{p.active ? 'Active' : 'Inactive'}</span></td>
                  <td style={{ textAlign: 'right' }}>
                    <button type="button" className="admin-btn sm" onClick={() => setEditPlan({ ...p })}>
                      <Edit3 size={13} /> Edit Plan
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Subscriptions Table */}
      <div className="admin-card" style={{ padding: 20 }}>
        <h3 style={{ margin: '0 0 12px' }}>Customer Subscriptions ({subs.length})</h3>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Sub ID</th>
                <th>Customer</th>
                <th>Product & Plan</th>
                <th>Cycle Total</th>
                <th>Next Delivery</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id}>
                  <td><code>{s.id}</code></td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{s.customer_name || s.customer_email}</div>
                    <div style={{ fontSize: 12, color: 'var(--admin-muted)' }}>{s.customer_email}</div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{s.product_name} × {s.quantity}</div>
                    <div style={{ fontSize: 12, color: 'var(--admin-muted)' }}>{s.plan_name} · {s.frequency} ({s.discount_percent}% off)</div>
                  </td>
                  <td><strong>{inr(s.cycle_total)}</strong></td>
                  <td>{s.next_delivery_date}</td>
                  <td>
                    <span className={`admin-badge ${s.status === 'Active' ? 'success' : s.status === 'Paused' ? 'warning' : 'danger'}`}>
                      {s.status}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <select
                      className="admin-input"
                      value={s.status}
                      onChange={(e) => updateSubStatus(s.id, e.target.value)}
                      style={{ fontSize: 12, padding: '4px 8px' }}
                    >
                      <option value="Active">Active</option>
                      <option value="Paused">Paused</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                  </td>
                </tr>
              ))}
              {subs.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: 24, color: 'var(--admin-muted)' }}>No customer subscriptions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editPlan && (
        <div className="admin-modal-backdrop" onClick={() => setEditPlan(null)}>
          <div className="admin-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>Edit Plan — {editPlan.name}</h3>
              <button type="button" className="admin-icon-btn" onClick={() => setEditPlan(null)}><X size={16} /></button>
            </div>
            <form onSubmit={savePlan} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="admin-field">
                <label>Plan Name</label>
                <input value={editPlan.name} onChange={(e) => setEditPlan({ ...editPlan, name: e.target.value })} required />
              </div>
              <div className="admin-field">
                <label>Duration (Months)</label>
                <input type="number" min={1} value={editPlan.duration_months} onChange={(e) => setEditPlan({ ...editPlan, duration_months: e.target.value })} required />
              </div>
              <div className="admin-field">
                <label>Discount Percent (%)</label>
                <input type="number" min={0} max={60} step="0.5" value={editPlan.discount_percent} onChange={(e) => setEditPlan({ ...editPlan, discount_percent: e.target.value })} required />
              </div>
              <div className="admin-field">
                <label>Description</label>
                <input value={editPlan.description} onChange={(e) => setEditPlan({ ...editPlan, description: e.target.value })} />
              </div>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                <input type="checkbox" checked={Boolean(editPlan.active)} onChange={(e) => setEditPlan({ ...editPlan, active: e.target.checked })} />
                Active plan
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="admin-btn" onClick={() => setEditPlan(null)}>Cancel</button>
                <button type="submit" className="admin-btn primary"><Save size={14} /> Save Plan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
