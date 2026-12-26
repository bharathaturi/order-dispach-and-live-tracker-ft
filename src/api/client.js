import { signWebhookPayload } from '../utils/hmac.js';

export class ApiClientError extends Error {
  constructor(message, { status, code, details, path } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status ?? 0;
    this.code = code ?? 'NETWORK_ERROR';
    this.details = details ?? [];
    this.path = path ?? '';
  }
}

export function getApiBaseUrl() {
  const saved = localStorage.getItem('tomato_api_base_url');
  if (saved !== null) return saved.trim().replace(/\/+$/, '');
  return (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
}

export function setApiBaseUrl(url) {
  const clean = (url || '').trim().replace(/\/+$/, '');
  localStorage.setItem('tomato_api_base_url', clean);
}

export function getWebhookSecret() {
  return localStorage.getItem('tomato_webhook_secret')
    || import.meta.env.VITE_DEFAULT_WEBHOOK_SECRET
    || 'whsec_aiopen_r2_test';
}

export function setWebhookSecret(secret) {
  localStorage.setItem('tomato_webhook_secret', secret);
}

function buildUrl(path) {
  const base = getApiBaseUrl();
  return `${base}${path}`;
}

async function request(path, { method = 'GET', token, body, headers = {}, rawBody } = {}) {
  const finalHeaders = { ...headers };
  if (token) {
    finalHeaders.Authorization = `Bearer ${token}`;
  }
  let payload;
  if (rawBody !== undefined) {
    payload = rawBody;
    if (!finalHeaders['Content-Type']) {
      finalHeaders['Content-Type'] = 'application/json';
    }
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    finalHeaders['Content-Type'] = 'application/json';
  }

  let res;
  try {
    res = await fetch(buildUrl(path), { method, headers: finalHeaders, body: payload });
  } catch (err) {
    throw new ApiClientError(`Cannot reach backend at ${getApiBaseUrl() || 'localhost:8080 (via Vite proxy)'}`, {
      code: 'NETWORK_ERROR',
      status: 0,
    });
  }

  const text = await res.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
  }

  if (!res.ok) {
    const errObj = json?.error;
    throw new ApiClientError(errObj?.message || `HTTP ${res.status}`, {
      status: errObj?.status ?? res.status,
      code: errObj?.code ?? `HTTP_${res.status}`,
      details: errObj?.details ?? [],
      path: errObj?.path ?? path,
    });
  }

  return {
    data: json,
    status: res.status,
    headers: res.headers,
  };
}

export const api = {
  buildUrl,

  async health() {
    const { data } = await request('/actuator/health');
    return data;
  },

  async register(payload) {
    const { data } = await request('/api/auth/register', { method: 'POST', body: payload });
    return data;
  },

  async login(email, password) {
    const { data } = await request('/api/auth/login', { method: 'POST', body: { email, password } });
    return data;
  },

  async me(token) {
    const { data } = await request('/api/auth/me', { token });
    return data;
  },

  async createEvalActors({ riders = 5, restaurants = 2, customers = 1, near = { lat: 12.9716, lng: 77.5946 }, riderCapacity = 2 }) {
    const { data } = await request('/api/eval/actors', {
      method: 'POST',
      body: {
        riders,
        restaurants,
        customers,
        near,
        rider_capacity: riderCapacity,
      },
    });
    return data;
  },

  async listRestaurants(token) {
    const { data } = await request('/api/restaurants', { token });
    return data;
  },

  async listOrders(token) {
    const { data } = await request('/api/orders', { token });
    return data;
  },

  async getOrder(token, orderId) {
    const { data } = await request(`/api/orders/${orderId}`, { token });
    return data;
  },

  async createOrder(token, payload, idempotencyKey) {
    return request('/api/orders', {
      method: 'POST',
      token,
      body: payload,
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  },

  async updateOrderStatus(token, orderId, status, reason) {
    const { data } = await request(`/api/orders/${orderId}/status`, {
      method: 'POST',
      token,
      body: reason ? { status, reason } : { status },
    });
    return data;
  },

  async sendPaymentWebhook({ eventId, orderId, amount, type = 'payment.succeeded', secret }) {
    const effectiveSecret = secret || getWebhookSecret();
    const rawBody = JSON.stringify({
      id: eventId,
      type,
      data: { order_id: orderId, amount: Number(amount) },
    });
    const signature = await signWebhookPayload(effectiveSecret, rawBody);
    const { data } = await request('/api/payments/webhook', {
      method: 'POST',
      rawBody,
      headers: { 'X-Signature': signature },
    });
    return { response: data, signature, eventId };
  },

  async listAllRiders(token) {
    const { data } = await request('/api/riders', { token });
    return data;
  },

  async getRider(token, riderId) {
    const { data } = await request(`/api/riders/${riderId}`, { token });
    return data;
  },

  async updateRiderLocation(token, riderId, { lat, lng, heading, speedMps }) {
    const { data } = await request(`/api/riders/${riderId}/location`, {
      method: 'POST',
      token,
      body: { lat, lng, heading, speed_mps: speedMps },
    });
    return data;
  },

  async getRiderOffers(token, riderId) {
    const { data } = await request(`/api/riders/${riderId}/offers`, { token });
    return data;
  },

  async acceptOffer(token, riderId, offerId) {
    const { data } = await request(`/api/riders/${riderId}/offers/${offerId}/accept`, {
      method: 'POST',
      token,
    });
    return data;
  },

  async declineOffer(token, riderId, offerId) {
    const { data } = await request(`/api/riders/${riderId}/offers/${offerId}/decline`, {
      method: 'POST',
      token,
    });
    return data;
  },

  async askSupport(token, orderId, question) {
    const { data } = await request('/api/support/ask', {
      method: 'POST',
      token,
      body: { order_id: orderId, question },
    });
    return data;
  },

  async getSupportHistory(token, orderId) {
    const { data } = await request(`/api/support/orders/${orderId}/history`, { token });
    return data;
  },

  async getOpsDelays(token) {
    const { data } = await request('/api/ops/delays', { token });
    return data;
  },

  trackingUrl(orderId, token) {
    const base = getApiBaseUrl();
    return `${base}/api/orders/${orderId}/track?token=${encodeURIComponent(token)}`;
  },
};
