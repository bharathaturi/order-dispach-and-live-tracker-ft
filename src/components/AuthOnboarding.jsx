import React, { useState } from 'react';
import { LogIn, UserPlus } from 'lucide-react';
import { api } from '../api/client.js';
import { useSession } from '../context/SessionContext.jsx';

export function AuthOnboarding() {
  const { attachAuthAccount, toast } = useSession();
  const [authMode, setAuthMode] = useState('login');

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
          <h2 style={{ margin: '0 0 4px', fontSize: 20, fontWeight: 800 }}>Welcome to Tomato</h2>
          <p className="muted" style={{ margin: 0 }}>
            Register for your role or log in to open your role-specific workspace.
          </p>
        </div>

        <div className="nav-tabs" style={{ width: '100%' }}>
          <button
            className={`nav-tab ${authMode === 'register' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setAuthMode('register')}
          >
            <UserPlus size={14} /> Register
          </button>
          <button
            className={`nav-tab ${authMode === 'login' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => setAuthMode('login')}
          >
            <LogIn size={14} /> Login
          </button>
        </div>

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
      </section>
    </div>
  );
}
