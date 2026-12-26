import React, { useEffect, useMemo, useState } from 'react';
import { Radio, Clock, Navigation, ShieldCheck, Ban, RefreshCw, Repeat } from 'lucide-react';
import { api } from '../api/client.js';
import { useSession } from '../context/SessionContext.jsx';
import { LiveMap } from './LiveMap.jsx';
import { StatusBadge, PaymentBadge } from './StatusBadge.jsx';
import { ORDER_STEPS, STATUS_LABELS, formatCurrency, formatDistance, formatEta, formatTime, shortId } from '../utils/format.js';

export function OrderTracker({ order, token, onOrderMutated }) {
  const { toast, webhookSecret } = useSession();
  const [live, setLive] = useState(null);
  const [events, setEvents] = useState([]);
  const [sseState, setSseState] = useState('disconnected');
  const [paying, setPaying] = useState(false);
  const [lastPaymentMeta, setLastPaymentMeta] = useState(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (!order?.id || !token) return;
    setLive(null);
    setEvents([]);
    setSseState('connecting');

    const url = api.trackingUrl(order.id, token);
    const es = new EventSource(url);

    const handleEvent = (type) => (ev) => {
      try {
        const data = JSON.parse(ev.data);
        setLive(data);
        setEvents((prev) => [{ id: `${Date.now()}-${Math.random()}`, type, data }, ...prev.slice(0, 24)]);
        if (['status', 'assignment'].includes(type)) {
          onOrderMutated?.();
        }
      } catch {
        // ignore malformed frame
      }
    };

    es.onopen = () => setSseState('connected');
    es.onerror = () => setSseState('reconnecting');
    es.addEventListener('snapshot', handleEvent('snapshot'));
    es.addEventListener('status', handleEvent('status'));
    es.addEventListener('assignment', handleEvent('assignment'));
    es.addEventListener('location', handleEvent('location'));

    return () => {
      es.close();
      setSseState('disconnected');
    };
  }, [order?.id, token]);

  const currentStatus = live?.status || order?.status;
  const currentPayment = live?.payment_status || order?.payment_status;
  const etaSeconds = live?.eta_seconds ?? order?.eta_seconds;
  const distanceMeters = live?.distance_meters ?? null;
  const riderLat = live?.rider_lat ?? order?.rider?.lat;
  const riderLng = live?.rider_lng ?? order?.rider?.lng;
  const riderOnline = live?.rider_online ?? order?.rider?.online;
  const pickup = live?.pickup || order?.pickup;
  const dropoff = live?.dropoff || order?.dropoff;

  const stepIndex = ORDER_STEPS.indexOf(currentStatus);

  const markers = useMemo(() => {
    const out = [];
    if (pickup) {
      out.push({
        id: `pickup-${order?.id}`,
        lat: pickup.lat,
        lng: pickup.lng,
        kind: 'restaurant',
        popup: `<b>Restaurant Pickup</b><br/>${pickup.lat.toFixed(5)}, ${pickup.lng.toFixed(5)}`,
      });
    }
    if (dropoff) {
      out.push({
        id: `dropoff-${order?.id}`,
        lat: dropoff.lat,
        lng: dropoff.lng,
        kind: 'dropoff',
        popup: `<b>Customer Dropoff</b><br/>${dropoff.lat.toFixed(5)}, ${dropoff.lng.toFixed(5)}`,
      });
    }
    if (riderLat != null && riderLng != null) {
      out.push({
        id: `rider-${order?.id}`,
        lat: riderLat,
        lng: riderLng,
        kind: riderOnline === false ? 'rider-offline' : 'rider',
        popup: `<b>Assigned Rider</b><br/>${shortId(live?.assigned_rider_id || order?.assigned_rider_id)}<br/>ETA: ${formatEta(etaSeconds)}`,
      });
    }
    return out;
  }, [order?.id, order?.assigned_rider_id, pickup, dropoff, riderLat, riderLng, riderOnline, etaSeconds, live?.assigned_rider_id]);

  const polylines = useMemo(() => {
    const lines = [];
    if (pickup && dropoff) {
      lines.push({ id: 'base', positions: [[pickup.lat, pickup.lng], [dropoff.lat, dropoff.lng]], color: '#94a3b8', dashed: true });
    }
    if (riderLat != null && riderLng != null && pickup && currentStatus === 'READY') {
      lines.push({ id: 'to-pickup', positions: [[riderLat, riderLng], [pickup.lat, pickup.lng]], color: '#f59e0b', dashed: false });
    }
    if (riderLat != null && riderLng != null && dropoff && currentStatus === 'PICKED_UP') {
      lines.push({ id: 'to-dropoff', positions: [[riderLat, riderLng], [dropoff.lat, dropoff.lng]], color: '#e23744', dashed: false });
    }
    return lines;
  }, [pickup, dropoff, riderLat, riderLng, currentStatus]);

  const handleSignedPay = async (reuseEventId = false) => {
    setPaying(true);
    try {
      const eventId = reuseEventId && lastPaymentMeta?.eventId
        ? lastPaymentMeta.eventId
        : `ui_evt_${crypto.randomUUID ? crypto.randomUUID() : Date.now()}`;
      const result = await api.sendPaymentWebhook({
        eventId,
        orderId: order.id,
        amount: order.total,
        secret: webhookSecret,
      });
      setLastPaymentMeta(result);
      if (result.response.duplicate) {
        toast(`Webhook replayed idempotently (duplicate=true) for event ${shortId(eventId)}`, 'info');
      } else {
        toast(`Signed payment webhook verified & succeeded (${formatCurrency(order.total)})`, 'success');
      }
      onOrderMutated?.();
    } catch (err) {
      toast(err.message, 'error', err.code);
    } finally {
      setPaying(false);
    }
  };

  const handleCancel = async () => {
    setCancelling(true);
    try {
      await api.updateOrderStatus(token, order.id, 'CANCELLED', 'Customer cancelled from UI');
      toast('Order cancelled', 'info');
      onOrderMutated?.();
    } catch (err) {
      toast(err.message, 'error', err.code);
    } finally {
      setCancelling(false);
    }
  };

  if (!order) {
    return (
      <div className="card">
        <div className="empty-state">
          <strong>No order selected</strong>
          Place a new order on the left or pick an existing order to stream live tracking and ETA.
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="card">
        <div className="card-header">
          <div className="row">
            <h3 className="card-title">Order <span className="mono">{shortId(order.id)}</span></h3>
            <StatusBadge status={currentStatus} />
            <PaymentBadge status={currentPayment} />
          </div>
          <div className="row">
            <span className={`status-pill ${sseState === 'connected' ? 'up' : sseState === 'disconnected' ? 'down' : ''}`}>
              <span className="dot" /> SSE {sseState}
            </span>
            <button className="btn btn-sm" onClick={onOrderMutated}><RefreshCw size={12} /> Refresh</button>
          </div>
        </div>

        <div className="card-body stack">
          {/* Progress Stepper */}
          {currentStatus !== 'CANCELLED' ? (
            <div className="stepper">
              {ORDER_STEPS.map((st, idx) => {
                const stateCls = idx < stepIndex ? 'done' : idx === stepIndex ? 'current' : '';
                return (
                  <div key={st} className={`step-item ${stateCls}`}>
                    <div className="step-circle">{idx < stepIndex ? '✓' : idx + 1}</div>
                    <span className="step-label">{STATUS_LABELS[st]}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ background: 'var(--red-soft)', color: 'var(--red)', padding: '10px 12px', borderRadius: 10, fontSize: 13 }}>
              This order was cancelled{order.cancellation_reason ? `: ${order.cancellation_reason}` : '.'}
            </div>
          )}

          {/* Live Metrics */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            <div style={{ background: 'var(--surface-alt)', borderRadius: 10, padding: '10px 12px' }}>
              <div className="subtle"><Clock size={12} style={{ verticalAlign: -1 }} /> Live ETA</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: currentStatus === 'DELIVERED' ? 'var(--emerald)' : 'var(--ink)' }}>
                {formatEta(etaSeconds)}
              </div>
            </div>
            <div style={{ background: 'var(--surface-alt)', borderRadius: 10, padding: '10px 12px' }}>
              <div className="subtle"><Navigation size={12} style={{ verticalAlign: -1 }} /> Distance</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{formatDistance(distanceMeters)}</div>
            </div>
            <div style={{ background: 'var(--surface-alt)', borderRadius: 10, padding: '10px 12px' }}>
              <div className="subtle">Order Total</div>
              <div style={{ fontSize: 20, fontWeight: 800 }}>{formatCurrency(order.total)}</div>
            </div>
          </div>

          {/* Payment Webhook Simulation Controls */}
          <div className="row-between" style={{ background: currentPayment === 'SUCCEEDED' ? 'var(--emerald-soft)' : 'var(--amber-soft)', padding: '10px 13px', borderRadius: 10, border: '1px solid var(--border)' }}>
            <div>
              <strong style={{ fontSize: 12.5 }}>
                {currentPayment === 'SUCCEEDED' ? 'Payment Verified (HMAC-SHA256)' : 'Awaiting Signed Payment Webhook'}
              </strong>
              <div className="subtle">
                {currentPayment === 'SUCCEEDED'
                  ? 'Restaurant can now accept this order.'
                  : 'Backend blocks ACCEPTED until payment.succeeded webhook is verified.'}
              </div>
            </div>
            <div className="row">
              {currentPayment !== 'SUCCEEDED' && currentStatus === 'PLACED' && (
                <button className="btn btn-success btn-sm" disabled={paying} onClick={() => handleSignedPay(false)}>
                  <ShieldCheck size={14} /> {paying ? 'Signing…' : 'Pay Now (Signed Webhook)'}
                </button>
              )}
              {lastPaymentMeta && (
                <button className="btn btn-sm" disabled={paying} onClick={() => handleSignedPay(true)} title="Re-send exact same event ID to prove webhook idempotency">
                  <Repeat size={12} /> Replay Webhook
                </button>
              )}
              {currentStatus === 'PLACED' && (
                <button className="btn btn-danger-outline btn-sm" disabled={cancelling} onClick={handleCancel}>
                  <Ban size={12} /> Cancel
                </button>
              )}
            </div>
          </div>

          {lastPaymentMeta && (
            <div className="subtle mono" style={{ wordBreak: 'break-all', background: 'var(--surface-alt)', padding: '7px 10px', borderRadius: 8 }}>
              X-Signature: {lastPaymentMeta.signature}
            </div>
          )}

          {/* Live Leaflet Tracking Map */}
          <LiveMap center={pickup || { lat: 12.9716, lng: 77.5946 }} markers={markers} polylines={polylines} />

          <div className="row-between subtle">
            <span>
              Rider: <code className="mono">{live?.assigned_rider_id || order.assigned_rider_id ? shortId(live?.assigned_rider_id || order.assigned_rider_id) : 'Unassigned'}</code>
              {riderLat != null && ` (${riderLat.toFixed(4)}, ${riderLng.toFixed(4)})`}
            </span>
            <span>Restaurant: <code className="mono">{shortId(order.restaurant_id)}</code></span>
          </div>
        </div>
      </div>

      {/* Persisted Order Status Transition Audit Trail */}
      {order.status_history?.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h4 className="card-title">Order State Machine History</h4>
            <span className="subtle">{order.status_history.length} transition(s)</span>
          </div>
          <div className="card-body">
            <div className="event-feed">
              {order.status_history.map((h, i) => (
                <div className="event-row" key={i}>
                  <div className="row">
                    <span className="mono muted">{h.from_status || 'NEW'}</span>
                    <span>→</span>
                    <StatusBadge status={h.to_status} />
                    {h.changed_by_role && <span className="subtle">by {h.changed_by_role}</span>}
                    {h.reason && <span className="muted">({h.reason})</span>}
                  </div>
                  <span className="subtle mono">{formatTime(h.created_at)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Live SSE Event Log */}
      <div className="card">
        <div className="card-header">
          <h4 className="card-title"><Radio size={15} color="#e23744" /> Live SSE Stream Events</h4>
          <span className="subtle">{events.length} received</span>
        </div>
        <div className="card-body">
          {events.length === 0 ? (
            <div className="subtle">Waiting for SSE events from <code className="mono">/api/orders/{shortId(order.id)}/track</code>…</div>
          ) : (
            <div className="event-feed">
              {events.map((ev) => (
                <div className="event-row" key={ev.id}>
                  <div className="row">
                    <span className="badge badge-accepted">{ev.type}</span>
                    <span>{ev.data.status}</span>
                    {ev.data.eta_seconds != null && <span className="muted">ETA {formatEta(ev.data.eta_seconds)}</span>}
                    {ev.data.distance_meters != null && <span className="subtle">({formatDistance(ev.data.distance_meters)})</span>}
                  </div>
                  <span className="subtle mono">{formatTime(ev.data.timestamp)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
