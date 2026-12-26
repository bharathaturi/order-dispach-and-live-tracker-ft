import React, { useState } from 'react';
import { Rocket, LogIn, UserPlus } from 'lucide-react';
import { api } from '../api/client.js';
import { useSession } from '../context/SessionContext.jsx';

export function AuthOnboarding() {
  const { launchDemoSandbox, attachAuthAccount, busy, toast } = useSession();
  const [authMode, setAuthMode] = useState('sandbox'); // sandbox | login | register
  const [ridersCount, setRidersCount] = useState(5);
  const [capacity, setCapacity] = useState(2);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('CUSTOMER');
  const [submitting, setSubmitting] = useState(false);

  const handleManualAuth = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const resp = authMode === 'login'
        ? await api.login(email, password)
        : await api.register({
            email,
            password,
            full_name: fullName,
            role,
            capacity: role === 'RIDER' ? 2 : undefined,
            lat: 12.9716,
            lng: 77.5946,
          });
      attachAuthAccount(resp);
    } catch (err) {
      toast(err.message || 'Authentication failed', 'error', err.code);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="hero-shell">
      <div className="hero-art-card" aria-hidden="true" />

      <section className="auth-card">
        <div>
          <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800 }}>Connect to Tomato</h2>
          <p className="muted" style={{ margin: 0 }}>
            Launch a full multi-role sandbox in one click, or sign in with JWT credentials.
          </p>
        </div>

        <div className="nav-tabs" style={{ width: '100%' }}>
          <button
            className={`nav-tab ${authMode === 'sandbox' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setAuthMode('sandbox')}
          >
            <Rocket size={14} /> Quick Sandbox
          </button>
          <button
            className={`nav-tab ${authMode === 'login' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setAuthMode('login')}
          >
            <LogIn size={14} /> Login
          </button>
          <button
            className={`nav-tab ${authMode === 'register' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setAuthMode('register')}
          >
            <UserPlus size={14} /> Register
          </button>
        </div>

        {authMode === 'sandbox' && (
          <div className="stack">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="field">
                <label>Riders to spawn</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  className="input"
                  value={ridersCount}
                  onChange={(e) => setRidersCount(Number(e.target.value) || 1)}
                />
              </div>
              <div className="field">
                <label>Rider capacity</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  className="input"
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value) || 1)}
                />
              </div>
            </div>

            <div style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: 12, padding: 12, fontSize: 12.5 }}>
              <strong>What gets provisioned via <code className="mono">/api/eval/actors</code>:</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18, color: 'var(--muted)' }}>
                <li>1 Customer account with live JWT</li>
                <li>2 Restaurants near Bengaluru center</li>
                <li>{ridersCount} online Riders (capacity {capacity}) ready for dispatch</li>
                <li>1 Ops Admin account for the live fleet map &amp; delay dashboard</li>
              </ul>
            </div>

            <button
              className="btn btn-primary btn-lg"
              disabled={busy}
              onClick={() => launchDemoSandbox({ riders: ridersCount, restaurants: 2, customers: 1, capacity })}
            >
              <Rocket size={16} /> {busy ? 'Provisioning actors…' : 'Launch Live Sandbox'}
            </button>
          </div>
        )}

        {(authMode === 'login' || authMode === 'register') && (
          <form className="stack" onSubmit={handleManualAuth}>
            {authMode === 'register' && (
              <>
                <div className="field">
                  <label>Full Name / Kitchen Name</label>
                  <input className="input" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Aarav Sharma" />
                </div>
                <div className="field">
                  <label>Role</label>
                  <select className="select" value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="CUSTOMER">CUSTOMER</option>
                    <option value="RESTAURANT">RESTAURANT</option>
                    <option value="RIDER">RIDER</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
              </>
            )}
            <div className="field">
              <label>Email</label>
              <input type="email" className="input" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@tomato.local" />
            </div>
            <div className="field">
              <label>Password</label>
              <input type="password" className="input" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 6 characters" />
            </div>
            <button type="submit" className="btn btn-primary btn-lg" disabled={submitting}>
              {submitting ? 'Please wait…' : authMode === 'login' ? 'Sign In with JWT' : 'Create Account'}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
