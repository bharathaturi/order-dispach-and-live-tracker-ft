import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getApiBaseUrl, getWebhookSecret, setApiBaseUrl, setWebhookSecret } from '../api/client.js';

const STORAGE_KEY = 'tomato_sandbox_session_v1';
const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [sandbox, setSandbox] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState('customer');
  const [activeCustomerIdx, setActiveCustomerIdx] = useState(0);
  const [activeRestaurantIdx, setActiveRestaurantIdx] = useState(0);
  const [activeRiderIdx, setActiveRiderIdx] = useState(0);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [backendStatus, setBackendStatus] = useState({ state: 'checking', label: 'Checking…' });
  const [apiUrl, setApiUrlState] = useState(getApiBaseUrl());
  const [webhookSecret, setWebhookSecretState] = useState(getWebhookSecret());
  const [toasts, setToasts] = useState([]);
  const [busy, setBusy] = useState(false);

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

  const launchDemoSandbox = useCallback(async ({ riders = 5, restaurants = 2, customers = 1, lat = 12.9716, lng = 77.5946, capacity = 2 } = {}) => {
    setBusy(true);
    try {
      const actors = await api.createEvalActors({ riders, restaurants, customers, near: { lat, lng }, riderCapacity: capacity });
      let admin = null;
      const adminEmail = `ops-${Date.now().toString(36)}@tomato.local`;
      try {
        const reg = await api.register({
          email: adminEmail,
          password: 'demo-admin-password',
          full_name: 'Ops Admin',
          role: 'ADMIN',
        });
        admin = { id: reg.actor_id, token: reg.token, email: reg.email };
      } catch (err) {
        console.warn('Could not register demo admin:', err);
      }

      // Fetch restaurant names/coords from real backend endpoint
      let restaurantDetails = actors.restaurants;
      if (actors.customers[0]?.token) {
        try {
          const allRest = await api.listRestaurants(actors.customers[0].token);
          const byId = Object.fromEntries(allRest.map((r) => [r.id, r]));
          restaurantDetails = actors.restaurants.map((r, i) => ({
            ...r,
            name: byId[r.id]?.name || `Kitchen ${i + 1}`,
            lat: byId[r.id]?.lat ?? lat,
            lng: byId[r.id]?.lng ?? lng,
          }));
        } catch {
          // keep basic ids/tokens
        }
      }

      const next = {
        mode: 'sandbox',
        center: { lat, lng },
        riders: actors.riders,
        restaurants: restaurantDetails,
        customers: actors.customers,
        admin,
        createdAt: new Date().toISOString(),
      };
      persistSandbox(next);
      setActiveCustomerIdx(0);
      setActiveRestaurantIdx(0);
      setActiveRiderIdx(0);
      setSelectedOrderId(null);
      toast(`Provisioned ${actors.riders.length} riders, ${actors.restaurants.length} kitchens & ${actors.customers.length} customer`, 'success');
      return next;
    } catch (err) {
      toast(err.message || 'Failed to launch sandbox', 'error', err.code);
      throw err;
    } finally {
      setBusy(false);
    }
  }, [persistSandbox, toast]);

  const attachAuthAccount = useCallback((authResp) => {
    const base = sandbox || {
      mode: 'manual',
      center: { lat: 12.9716, lng: 77.5946 },
      riders: [],
      restaurants: [],
      customers: [],
      admin: null,
    };
    const next = { ...base };
    if (authResp.role === 'CUSTOMER') {
      next.customers = [{ id: authResp.actor_id, token: authResp.token, email: authResp.email, name: authResp.full_name }, ...base.customers];
      setActiveCustomerIdx(0);
      setActiveTab('customer');
    } else if (authResp.role === 'RESTAURANT') {
      next.restaurants = [{ id: authResp.actor_id, token: authResp.token, email: authResp.email, name: authResp.full_name }, ...base.restaurants];
      setActiveRestaurantIdx(0);
      setActiveTab('restaurant');
    } else if (authResp.role === 'RIDER') {
      next.riders = [{ id: authResp.actor_id, token: authResp.token, email: authResp.email, capacity: 2 }, ...base.riders];
      setActiveRiderIdx(0);
      setActiveTab('rider');
    } else if (authResp.role === 'ADMIN') {
      next.admin = { id: authResp.actor_id, token: authResp.token, email: authResp.email };
      setActiveTab('ops');
    }
    persistSandbox(next);
    toast(`Signed in as ${authResp.role} (${authResp.email})`, 'success');
  }, [sandbox, persistSandbox, toast]);

  const clearSession = useCallback(() => {
    persistSandbox(null);
    setSelectedOrderId(null);
    toast('Session cleared', 'info');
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
    launchDemoSandbox,
    attachAuthAccount,
    clearSession,
    busy,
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
