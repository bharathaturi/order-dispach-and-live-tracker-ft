import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getApiBaseUrl, getWebhookSecret, setApiBaseUrl, setWebhookSecret } from '../api/client.js';

const STORAGE_KEY = 'tomato_sandbox_session_v1';
const SessionContext = createContext(null);

function readStoredSession() {
  try {
    const session = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (session?.mode !== 'manual') return null;
    if (session.role) return session;

    const role = session.admin
      ? 'ADMIN'
      : session.customers?.length
        ? 'CUSTOMER'
        : session.restaurants?.length
          ? 'RESTAURANT'
          : session.riders?.length
            ? 'RIDER'
            : null;
    return role ? { ...session, role } : session;
  } catch {
    return null;
  }
}

export function SessionProvider({ children }) {
  const [sandbox, setSandbox] = useState(readStoredSession);
  const [activeTab, setActiveTab] = useState(() => {
    const role = readStoredSession()?.role?.toLowerCase();
    return role === 'admin' ? 'ops' : role || 'customer';
  });
  const [activeCustomerIdx, setActiveCustomerIdx] = useState(0);
  const [activeRestaurantIdx, setActiveRestaurantIdx] = useState(0);
  const [activeRiderIdx, setActiveRiderIdx] = useState(0);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [backendStatus, setBackendStatus] = useState({ state: 'checking', label: 'Checking…' });
  const [apiUrl, setApiUrlState] = useState(getApiBaseUrl());
  const [webhookSecret, setWebhookSecretState] = useState(getWebhookSecret());
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((message, type = 'info', code = null) => {
    const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setToasts((prev) => [...prev.slice(-4), { id, message, type, code }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, type === 'error' ? 6000 : 3800);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const persistSandbox = useCallback((data) => {
    setSandbox(data);
    if (data) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  }, []);

  const checkHealth = useCallback(async () => {
    try {
      const h = await api.health();
      if (h?.status === 'UP') {
        setBackendStatus({ state: 'up', label: 'Backend Online' });
      } else {
        setBackendStatus({ state: 'warn', label: h?.status || 'Degraded' });
      }
    } catch {
      setBackendStatus({ state: 'down', label: 'Backend Offline' });
    }
  }, []);

  useEffect(() => {
    checkHealth();
    const timer = setInterval(checkHealth, 12000);
    return () => clearInterval(timer);
  }, [checkHealth, apiUrl]);

  const updateSettings = useCallback((newUrl, newSecret) => {
    setApiBaseUrl(newUrl);
    setWebhookSecret(newSecret);
    setApiUrlState(newUrl.trim().replace(/\/+$/, ''));
    setWebhookSecretState(newSecret);
    toast('Connection settings saved', 'success');
    checkHealth();
  }, [checkHealth, toast]);

  const attachAuthAccount = useCallback((authResp) => {
    const base = {
      mode: 'manual',
      role: authResp.role,
      center: { lat: 12.9716, lng: 77.5946 },
      riders: [],
      restaurants: [],
      customers: [],
      admin: null,
    };
    const next = base;
    if (authResp.role === 'CUSTOMER') {
      next.customers = [{ id: authResp.actor_id, token: authResp.token, email: authResp.email, name: authResp.full_name }];
      setActiveCustomerIdx(0);
      setActiveTab('customer');
    } else if (authResp.role === 'RESTAURANT') {
      next.restaurants = [{ id: authResp.actor_id, token: authResp.token, email: authResp.email, name: authResp.full_name }];
      setActiveRestaurantIdx(0);
      setActiveTab('restaurant');
    } else if (authResp.role === 'RIDER') {
      next.riders = [{ id: authResp.actor_id, token: authResp.token, email: authResp.email, name: authResp.full_name, capacity: 2 }];
      setActiveRiderIdx(0);
      setActiveTab('rider');
    } else if (authResp.role === 'ADMIN') {
      next.admin = { id: authResp.actor_id, token: authResp.token, email: authResp.email };
      setActiveTab('ops');
    } else {
      toast('The account has an unsupported role', 'error');
      return;
    }
    persistSandbox(next);
    toast(`Signed in as ${authResp.role} (${authResp.email})`, 'success');
  }, [persistSandbox, toast]);

  const clearSession = useCallback(() => {
    persistSandbox(null);
    setActiveTab('customer');
    setSelectedOrderId(null);
    toast('Logged out', 'info');
  }, [persistSandbox, toast]);

  const value = {
    sandbox,
    activeTab,
    setActiveTab,
    activeCustomer: sandbox?.customers?.[activeCustomerIdx] || null,
    activeCustomerIdx,
    setActiveCustomerIdx,
    activeRestaurant: sandbox?.restaurants?.[activeRestaurantIdx] || null,
    activeRestaurantIdx,
    setActiveRestaurantIdx,
    activeRider: sandbox?.riders?.[activeRiderIdx] || null,
    activeRiderIdx,
    setActiveRiderIdx,
    admin: sandbox?.admin || null,
    selectedOrderId,
    setSelectedOrderId,
    backendStatus,
    checkHealth,
    apiUrl,
    webhookSecret,
    updateSettings,
    attachAuthAccount,
    clearSession,
    toast,
    toasts,
    dismissToast,
  };

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
