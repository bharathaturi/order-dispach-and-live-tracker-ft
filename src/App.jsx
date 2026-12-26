import React, { useState } from 'react';
import { Flame, ShoppingBag, UtensilsCrossed, Bike, LayoutDashboard, Settings, Sun, Moon, X } from 'lucide-react';
import landingBackground from './assets/bgimg.png';
import { SessionProvider, useSession } from './context/SessionContext.jsx';
import { AuthOnboarding } from './components/AuthOnboarding.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';
import { CustomerView } from './views/CustomerView.jsx';
import { RestaurantView } from './views/RestaurantView.jsx';
import { RiderView } from './views/RiderView.jsx';
import { OpsView } from './views/OpsView.jsx';

function Shell() {
  const { sandbox, activeTab, setActiveTab, backendStatus, toasts, dismissToast } = useSession();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return window.localStorage.getItem('tomato-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const chooseTheme = (nextTheme) => {
    setTheme(nextTheme);
    try {
      window.localStorage.setItem('tomato-theme', nextTheme);
    } catch {
      // The selected theme still applies for this session if storage is unavailable.
    }
  };

  return (
    <div
      className={`app-shell ${sandbox ? '' : 'app-shell-auth'} ${theme === 'dark' ? 'theme-dark' : ''}`}
      style={!sandbox ? { '--landing-background': `url("${landingBackground}")` } : undefined}
    >
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark"><Flame size={19} /></div>
          <div>
            Tomato
            <span className="brand-sub">Dispatch &amp; Live Tracking</span>
          </div>
        </div>

        {sandbox && (
          <nav className="nav-tabs" aria-label="Workspace roles">
            <button className={`nav-tab ${activeTab === 'customer' ? 'active' : ''}`} onClick={() => setActiveTab('customer')}>
              <ShoppingBag size={15} /> Customer
            </button>
            <button className={`nav-tab ${activeTab === 'restaurant' ? 'active' : ''}`} onClick={() => setActiveTab('restaurant')}>
              <UtensilsCrossed size={15} /> Kitchen
            </button>
            <button className={`nav-tab ${activeTab === 'rider' ? 'active' : ''}`} onClick={() => setActiveTab('rider')}>
              <Bike size={15} /> Rider
            </button>
            <button className={`nav-tab ${activeTab === 'ops' ? 'active' : ''}`} onClick={() => setActiveTab('ops')}>
              <LayoutDashboard size={15} /> Ops Map
            </button>
          </nav>
        )}

        <div className="topbar-right">
          <div className="theme-options" role="group" aria-label="Color theme">
            <button
              className={`theme-option ${theme === 'light' ? 'active' : ''}`}
              type="button"
              aria-label="Light mode"
              aria-pressed={theme === 'light'}
              onClick={() => chooseTheme('light')}
            >
              <Sun size={15} />
            </button>
            <button
              className={`theme-option ${theme === 'dark' ? 'active' : ''}`}
              type="button"
              aria-label="Dark mode"
              aria-pressed={theme === 'dark'}
              onClick={() => chooseTheme('dark')}
            >
              <Moon size={15} />
            </button>
          </div>
          <button
            className={`status-pill ${backendStatus.state}`}
            style={{ cursor: 'pointer' }}
            onClick={() => setSettingsOpen(true)}
            title="Configure backend URL & webhook secret"
          >
            <span className="dot" /> {backendStatus.label}
          </button>
          <button className="btn btn-sm" onClick={() => setSettingsOpen(true)} aria-label="Settings">
            <Settings size={14} />
          </button>
        </div>
      </header>

      <main className="main-content">
        {!sandbox ? (
          <AuthOnboarding />
        ) : (
          <>
            {activeTab === 'customer' && <CustomerView />}
            {activeTab === 'restaurant' && <RestaurantView />}
            {activeTab === 'rider' && <RiderView />}
            {activeTab === 'ops' && <OpsView />}
          </>
        )}
      </main>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            <div>
              {t.code && <span className="toast-code">{t.code}</span>}
              {t.message}
            </div>
            <button
              className="btn btn-ghost btn-sm"
              style={{ color: '#fff', padding: 2 }}
              onClick={() => dismissToast(t.id)}
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <Shell />
    </SessionProvider>
  );
}
