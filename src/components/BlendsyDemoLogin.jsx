import React, { useEffect, useState } from 'react';
import { ArrowRight, ChefHat, ShieldCheck, ShoppingBag } from 'lucide-react';
import { Logo } from './SharedUI';

const DEMO_CARDS = [
  {
    role: 'admin',
    title: 'Admin Portal',
    desc: "Explore Blendsy's management and administration experience.",
    cta: 'Enter as Admin',
    Icon: ShieldCheck,
    tone: 'demo-card-admin',
    fallbackEmail: 'demo.admin@blendsy.in',
  },
  {
    role: 'creator',
    title: 'Creator Studio',
    desc: 'Explore the creator experience, content and creative workspace.',
    cta: 'Enter as Creator',
    Icon: ChefHat,
    tone: 'demo-card-creator',
    fallbackEmail: 'demo.creator@blendsy.in',
  },
  {
    role: 'user',
    title: 'Blendsy Experience',
    desc: 'Explore the regular customer-facing Blendsy application.',
    cta: 'Enter as User',
    Icon: ShoppingBag,
    tone: 'demo-card-user',
    fallbackEmail: 'demo.user@blendsy.in',
  },
];

export function BlendsyDemoLogin({ onAuthenticated, guestCart = [], guestWishlist = [] }) {
  const [roleEmails, setRoleEmails] = useState({
    admin: 'demo.admin@blendsy.in',
    creator: 'demo.creator@blendsy.in',
    user: 'demo.user@blendsy.in',
  });
  const [selectedRole, setSelectedRole] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loadingRole, setLoadingRole] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetch('/api/auth/demo-config', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data?.roles) return;
        setRoleEmails({
          admin: data.roles.admin?.email || 'demo.admin@blendsy.in',
          creator: data.roles.creator?.email || 'demo.creator@blendsy.in',
          user: data.roles.user?.email || 'demo.user@blendsy.in',
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const enterExperience = async (role) => {
    if (loadingRole) return;
    setError('');
    setSelectedRole(role);
    const assignedEmail = roleEmails[role] || `demo.${role}@blendsy.in`;
    // Automatically populate email & masked demo credential fields visibly
    setEmail(assignedEmail);
    setPassword('••••••••••••');
    setLoadingRole(role);

    const enterStaticDemo = () => {
      if (role === 'admin') {
        onAuthenticated({
          accountType: 'admin',
          staticPreview: true,
          redirectTo: '/admin/dashboard',
          admin: {
            id: 'adm-demo',
            name: 'Blendsy Demo Admin',
            email: assignedEmail,
            role: 'super_admin',
            isSuperAdmin: true,
            isStaff: false,
            staticPreview: true,
            permissions: { all: { view: true, edit: true } },
          },
        });
      } else if (role === 'creator') {
        onAuthenticated({
          id: 'usr-demo-creator',
          name: 'Chef Meera (Demo Creator)',
          email: assignedEmail,
          phone: '9800000102',
          role: 'creator',
          isVerifiedCreator: true,
          creatorHandle: '@chefmeera',
          accountType: 'creator',
          staticPreview: true,
          redirectTo: '/creator',
        });
      } else {
        onAuthenticated({
          id: 'usr-static-demo',
          name: 'Ananya (Demo Customer)',
          email: assignedEmail,
          phone: '9800000103',
          role: 'customer',
          accountType: 'customer',
          staticPreview: true,
          redirectTo: '/',
        });
      }
    };

    try {
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, guestCart, guestWishlist }),
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (res.status === 404 || res.status === 405 || !ct.includes('application/json')) {
        enterStaticDemo();
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not start demo session.');

      if (data.accountType === 'admin') {
        onAuthenticated({
          accountType: 'admin',
          redirectTo: data.redirectTo || '/admin/dashboard',
          admin: data.admin,
        });
      } else {
        onAuthenticated({
          ...(data.user || {}),
          accountType: data.accountType || (role === 'creator' ? 'creator' : 'customer'),
          redirectTo: data.redirectTo || (role === 'creator' ? '/creator' : '/'),
          syncedState: data.state,
        });
      }
    } catch (err) {
      if (err instanceof TypeError) {
        enterStaticDemo();
        return;
      }
      setError(err.message || 'Demo login failed.');
      setLoadingRole('');
    }
  };

  return (
    <div className="demo-login-shell" data-testid="blendsy-demo-login">
      <div className="demo-login-container">
        <header className="demo-login-header">
          <div className="demo-login-logo">
            <Logo />
          </div>
          <h1>Welcome to Blendsy</h1>
          <p>Explore the three experiences of Blendsy.</p>
        </header>

        {/* Auto-Populated Credential Preview Fields */}
        <section className="demo-cred-bar" aria-label="Automatic demo credentials">
          <div className="demo-cred-field">
            <label htmlFor="demo-email-field">Email</label>
            <input
              id="demo-email-field"
              type="email"
              readOnly
              value={email}
              placeholder="Auto-populated on selection"
              data-testid="demo-email-input"
            />
          </div>
          <div className="demo-cred-field">
            <label htmlFor="demo-password-field">Password</label>
            <input
              id="demo-password-field"
              type="password"
              readOnly
              value={password}
              placeholder="Automatically populated"
              data-testid="demo-password-input"
            />
          </div>
        </section>

        {error && (
          <div className="auth-error" style={{ maxWidth: 680, margin: '0 auto 16px' }}>
            {error}
          </div>
        )}

        {/* Three Experience Cards */}
        <section className="demo-cards-grid" aria-label="Choose a Blendsy experience">
          {DEMO_CARDS.map(({ role, title, desc, cta, Icon, tone }) => {
            const isLoading = loadingRole === role;
            const isSelected = selectedRole === role;
            return (
              <article
                key={role}
                className={`demo-exp-card ${tone} ${isSelected ? 'is-selected' : ''}`}
                data-testid={`demo-card-${role}`}
                onClick={() => enterExperience(role)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    enterExperience(role);
                  }
                }}
              >
                <div className="demo-exp-icon">
                  <Icon size={24} />
                </div>
                <h2>{title}</h2>
                <p>{desc}</p>
                <button
                  type="button"
                  className="btn primary full demo-exp-btn"
                  disabled={Boolean(loadingRole)}
                  data-testid={`demo-enter-${role}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    enterExperience(role);
                  }}
                >
                  {isLoading ? 'Opening...' : cta} <ArrowRight size={15} />
                </button>
              </article>
            );
          })}
        </section>

        <footer className="demo-login-foot">
          Demo Entry Gateway · Redirects directly into the live Blendsy application
        </footer>
      </div>
    </div>
  );
}
