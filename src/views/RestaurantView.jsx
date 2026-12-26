import React, { useCallback, useEffect, useState } from 'react';
import { UtensilsCrossed, CheckCircle2, Flame, Ban, RefreshCw, AlertTriangle } from 'lucide-react';
import { api } from '../api/client.js';
import { useSession } from '../context/SessionContext.jsx';
import { StatusBadge, PaymentBadge } from '../components/StatusBadge.jsx';
import { formatCurrency, formatTime, shortId } from '../utils/format.js';

export function RestaurantView() {
  const { sandbox, activeRestaurant, activeRestaurantIdx, setActiveRestaurantIdx, toast } = useSession();
  const [orders, setOrders] = useState([]);
  const [actingId, setActingId] = useState(null);
  const token = activeRestaurant?.token;

  const loadOrders = useCallback(async () => {
    if (!token) return;
    try {
      const list = await api.listOrders(token);
      setOrders(list);
    } catch (err) {
      // silent during auto-poll
    }
  }, [token]);

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 2500);
    return () => clearInterval(timer);
  }, [loadOrders]);

  if (!activeRestaurant) {
    return (
      <div className="card">
        <div className="empty-state">
          <strong>No Restaurant account active</strong>
          Use the Quick Sandbox or register a RESTAURANT account to manage kitchen orders.
        </div>
      </div>
    );
  }

  const transition = async (orderId, targetStatus, reason) => {
    setActingId(orderId);
    try {
      await api.updateOrderStatus(token, orderId, targetStatus, reason);
      toast(
        targetStatus === 'READY'
          ? `Order ${shortId(orderId)} marked READY — async dispatch worker notified!`
          : `Order ${shortId(orderId)} moved to ${targetStatus}`,
        'success'
      );
      loadOrders();
    } catch (err) {
      toast(err.message, 'error', err.code);
    } finally {
      setActingId(null);
    }
  };

  const pendingCount = orders.filter((o) => o.status === 'PLACED').length;
  const prepCount = orders.filter((o) => o.status === 'ACCEPTED').length;
  const readyCount = orders.filter((o) => o.status === 'READY').length;

  return (
    <div className="stack">
      <div className="actor-bar">
        <div className="row">
          <span className="badge badge-ready">RESTAURANT</span>
          {sandbox?.restaurants?.length > 1 ? (
            <select
              className="select"
              style={{ width: 'auto', padding: '4px 8px' }}
              value={activeRestaurantIdx}
              onChange={(e) => setActiveRestaurantIdx(Number(e.target.value))}
            >
              {sandbox.restaurants.map((r, idx) => (
                <option key={r.id} value={idx}>{r.name || `Kitchen #${idx + 1}`} ({shortId(r.id)})</option>
              ))}
            </select>
          ) : (
            <span className="mono muted">{activeRestaurant.name || shortId(activeRestaurant.id)}</span>
          )}
        </div>
        <div className="row">
          <span className="subtle">Auto-polling every 2.5s</span>
          <button className="btn btn-sm" onClick={loadOrders}><RefreshCw size={12} /> Refresh</button>
        </div>
      </div>

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        <div className="kpi-card">
          <div className="kpi-label">Awaiting Accept</div>
          <div className="kpi-value">{pendingCount}</div>
          <div className="kpi-sub">Payment must succeed first</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Preparing</div>
          <div className="kpi-value" style={{ color: 'var(--blue)' }}>{prepCount}</div>
          <div className="kpi-sub">In kitchen queue</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Ready / Awaiting Pickup</div>
          <div className="kpi-value" style={{ color: 'var(--amber)' }}>{readyCount}</div>
          <div className="kpi-sub">Dispatched via async outbox</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title"><UtensilsCrossed size={16} color="#e23744" /> Kitchen Order Board</h3>
          <span className="subtle">{orders.length} order(s)</span>
        </div>
        <div className="card-body">
          {orders.length === 0 ? (
            <div className="empty-state">
              <strong>No kitchen orders yet</strong>
              Switch to the Customer tab and place an order for this restaurant.
            </div>
          ) : (
            <div className="stack" style={{ gap: 12 }}>
              {orders.map((o) => (
                <div
                  key={o.id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 14,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 14,
                    flexWrap: 'wrap',
                  }}
                >
                  <div className="stack" style={{ gap: 6 }}>
                    <div className="row">
                      <strong className="mono">{shortId(o.id)}</strong>
                      <StatusBadge status={o.status} />
                      <PaymentBadge status={o.payment_status} />
                      <strong style={{ marginLeft: 4 }}>{formatCurrency(o.total)}</strong>
                    </div>
                    <div className="muted">
                      {o.items?.length
                        ? o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')
                        : 'Order items not itemized'}
                    </div>
                    <div className="subtle">
                      Placed {formatTime(o.created_at)}
                      {o.assigned_rider_id && ` · Rider assigned: ${shortId(o.assigned_rider_id)}`}
                    </div>
                    {o.status === 'PLACED' && o.payment_status !== 'SUCCEEDED' && (
                      <div className="row" style={{ color: 'var(--amber)', fontSize: 12 }}>
                        <AlertTriangle size={13} /> Payment pending — clicking Accept tests backend 409 PAYMENT_REQUIRED guard.
                      </div>
                    )}
                  </div>

                  <div className="row">
                    {o.status === 'PLACED' && (
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={actingId === o.id}
                        onClick={() => transition(o.id, 'ACCEPTED')}
                      >
                        <CheckCircle2 size={14} /> Accept Order
                      </button>
                    )}
                    {o.status === 'ACCEPTED' && (
                      <button
                        className="btn btn-success btn-sm"
                        disabled={actingId === o.id}
                        onClick={() => transition(o.id, 'READY')}
                      >
                        <Flame size={14} /> Mark READY &amp; Dispatch
                      </button>
                    )}
                    {['PLACED', 'ACCEPTED', 'READY'].includes(o.status) && (
                      <button
                        className="btn btn-danger-outline btn-sm"
                        disabled={actingId === o.id}
                        onClick={() => transition(o.id, 'CANCELLED', 'Cancelled by restaurant')}
                      >
                        <Ban size={13} /> Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
