import React, { useCallback, useEffect, useState } from 'react';
import { ShoppingBag, Plus, Trash2, MapPin, Repeat, RefreshCw } from 'lucide-react';
import { api } from '../api/client.js';
import { useSession } from '../context/SessionContext.jsx';
import { OrderTracker } from '../components/OrderTracker.jsx';
import { SupportDrawer } from '../components/SupportDrawer.jsx';
import { StatusBadge, PaymentBadge } from '../components/StatusBadge.jsx';
import { formatCurrency, randomIdempotencyKey, shortId } from '../utils/format.js';

const PRESET_MENU = [
  { name: 'Margherita Pizza', unit_price: 299 },
  { name: 'Hyderabadi Biryani', unit_price: 349 },
  { name: 'Paneer Tikka Roll', unit_price: 189 },
  { name: 'Garlic Breadsticks', unit_price: 129 },
  { name: 'Cold Coffee', unit_price: 119 },
  { name: 'Gulab Jamun (2pc)', unit_price: 99 },
];

export function CustomerView() {
  const {
    sandbox,
    activeCustomer,
    activeCustomerIdx,
    setActiveCustomerIdx,
    selectedOrderId,
    setSelectedOrderId,
    toast,
  } = useSession();

  const [restaurants, setRestaurants] = useState([]);
  const [restaurantId, setRestaurantId] = useState('');
  const [cart, setCart] = useState([{ name: 'Margherita Pizza', quantity: 1, unit_price: 299 }]);
  const [dropoffLat, setDropoffLat] = useState(12.9825);
  const [dropoffLng, setDropoffLng] = useState(77.6062);
  const [lastIdemKey, setLastIdemKey] = useState(null);
  const [lastOrderPayload, setLastOrderPayload] = useState(null);
  const [placing, setPlacing] = useState(false);

  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);

  const token = activeCustomer?.token;

  const loadRestaurants = useCallback(async () => {
    if (!token) return;
    try {
      const list = await api.listRestaurants(token);
      setRestaurants(list);
      if (list.length > 0 && !restaurantId) {
        setRestaurantId(list[0].id);
        setDropoffLat(Number((list[0].lat + 0.011).toFixed(5)));
        setDropoffLng(Number((list[0].lng + 0.011).toFixed(5)));
      }
    } catch (err) {
      toast(err.message, 'error', err.code);
    }
  }, [token, restaurantId, toast]);

  const loadOrders = useCallback(async () => {
    if (!token) return;
    try {
      const list = await api.listOrders(token);
      setOrders(list);
      if (!selectedOrderId && list.length > 0) {
        setSelectedOrderId(list[0].id);
      }
      const targetId = selectedOrderId || list[0]?.id;
      if (targetId) {
        const match = list.find((o) => o.id === targetId);
        if (match) {
          setSelectedOrder(match);
        } else {
          const single = await api.getOrder(token, targetId);
          setSelectedOrder(single);
        }
      } else {
        setSelectedOrder(null);
      }
    } catch (err) {
      // ignore noisy poll error
    }
  }, [token, selectedOrderId, setSelectedOrderId]);

  useEffect(() => {
    loadRestaurants();
  }, [loadRestaurants]);

  useEffect(() => {
    loadOrders();
    const timer = setInterval(loadOrders, 4000);
    return () => clearInterval(timer);
  }, [loadOrders]);

  if (!activeCustomer) {
    return (
      <div className="card">
        <div className="empty-state">
          <strong>No Customer account active</strong>
          Use the Quick Sandbox or register a CUSTOMER account to place and track orders.
        </div>
      </div>
    );
  }

  const cartTotal = cart.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);

  const addItem = (preset) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.name === preset.name);
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? { ...item, quantity: item.quantity + 1 } : item));
      }
      return [...prev, { ...preset, quantity: 1 }];
    });
  };

  const removeItem = (name) => {
    setCart((prev) => prev.filter((i) => i.name !== name));
  };

  const placeOrder = async (reuseLast = false) => {
    if (!restaurantId) {
      toast('Select a restaurant first', 'error');
      return;
    }
    if (!reuseLast && cart.length === 0) {
      toast('Add at least one item to your cart', 'error');
      return;
    }
    const key = reuseLast && lastIdemKey ? lastIdemKey : randomIdempotencyKey('cust');
    const payload = reuseLast && lastOrderPayload ? lastOrderPayload : {
      restaurant_id: restaurantId,
      items: cart.map((i) => ({ name: i.name, quantity: i.quantity, unit_price: i.unit_price })),
      total: Number(cartTotal.toFixed(2)),
      dropoff_lat: Number(dropoffLat),
      dropoff_lng: Number(dropoffLng),
    };

    setPlacing(true);
    try {
      const { data, status, headers } = await api.createOrder(token, payload, key);
      setLastIdemKey(key);
      setLastOrderPayload(payload);
      const replayed = headers.get('Idempotent-Replayed') === 'true' || status === 200;
      if (replayed) {
        toast(`Idempotent replay confirmed (${status}) — returned same Order ${shortId(data.id)}`, 'info');
      } else {
        toast(`Order ${shortId(data.id)} placed (${formatCurrency(data.total)})`, 'success');
      }
      setSelectedOrderId(data.id);
      setSelectedOrder(data);
      loadOrders();
    } catch (err) {
      toast(err.message, 'error', err.code);
    } finally {
      setPlacing(false);
    }
  };

  return (
    <div className="stack">
      <div className="actor-bar">
        <div className="row">
          <span className="badge badge-placed">CUSTOMER</span>
          <span className="mono muted">ID: {shortId(activeCustomer.id)}</span>
          {sandbox?.customers?.length > 1 && (
            <select
              className="select"
              style={{ width: 'auto', padding: '4px 8px' }}
              value={activeCustomerIdx}
              onChange={(e) => setActiveCustomerIdx(Number(e.target.value))}
            >
              {sandbox.customers.map((c, idx) => (
                <option key={c.id} value={idx}>Customer #{idx + 1} ({shortId(c.id)})</option>
              ))}
            </select>
          )}
        </div>
        <span className="subtle">Tip: Place an order → Pay via signed webhook → Switch to Restaurant tab → Rider tab!</span>
      </div>

      <div className="grid-2col">
        {/* Left Column: Place Order + Order List */}
        <div className="stack">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title"><ShoppingBag size={16} color="#e23744" /> Place New Order</h3>
              <button className="btn btn-sm" onClick={loadRestaurants}><RefreshCw size={12} /></button>
            </div>
            <div className="card-body stack">
              <div className="field">
                <label>Restaurant</label>
                <select className="select" value={restaurantId} onChange={(e) => setRestaurantId(e.target.value)}>
                  {restaurants.length === 0 && <option value="">No restaurants found</option>}
                  {restaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.lat.toFixed(4)}, {r.lng.toFixed(4)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Quick Add Items</label>
                <div className="menu-grid">
                  {PRESET_MENU.map((m) => (
                    <button key={m.name} type="button" className="menu-chip" onClick={() => addItem(m)}>
                      <div>
                        <div style={{ fontSize: 12, fontWeight: 600 }}>{m.name}</div>
                        <div className="subtle">{formatCurrency(m.unit_price)}</div>
                      </div>
                      <Plus size={14} color="#e23744" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="stack" style={{ gap: 6 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>Cart</label>
                {cart.length === 0 ? (
                  <div className="subtle">Cart is empty — click an item above.</div>
                ) : (
                  cart.map((item) => (
                    <div key={item.name} className="row-between" style={{ background: 'var(--surface-alt)', padding: '6px 10px', borderRadius: 8 }}>
                      <span style={{ fontSize: 12.5 }}>{item.quantity}× {item.name}</span>
                      <div className="row">
                        <strong style={{ fontSize: 12.5 }}>{formatCurrency(item.quantity * item.unit_price)}</strong>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeItem(item.name)}>
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label><MapPin size={11} /> Dropoff Lat</label>
                  <input className="input mono" type="number" step="0.0001" value={dropoffLat} onChange={(e) => setDropoffLat(e.target.value)} />
                </div>
                <div className="field">
                  <label><MapPin size={11} /> Dropoff Lng</label>
                  <input className="input mono" type="number" step="0.0001" value={dropoffLng} onChange={(e) => setDropoffLng(e.target.value)} />
                </div>
              </div>

              <div className="divider" />
              <div className="row-between">
                <span className="muted">Total</span>
                <strong style={{ fontSize: 18 }}>{formatCurrency(cartTotal)}</strong>
              </div>

              <button className="btn btn-primary btn-lg" disabled={placing || !restaurantId} onClick={() => placeOrder(false)}>
                {placing ? 'Placing order…' : `Place Order · ${formatCurrency(cartTotal)}`}
              </button>

              {lastIdemKey && (
                <button className="btn btn-sm" disabled={placing} onClick={() => placeOrder(true)}>
                  <Repeat size={13} /> Test Idempotent Retry ({shortId(lastIdemKey)})
                </button>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h4 className="card-title">Your Orders</h4>
              <span className="subtle">{orders.length} total</span>
            </div>
            <div className="card-body stack" style={{ gap: 8, maxHeight: 340, overflowY: 'auto' }}>
              {orders.length === 0 ? (
                <div className="subtle">No orders yet.</div>
              ) : (
                orders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`order-list-item ${selectedOrder?.id === o.id ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedOrderId(o.id);
                      setSelectedOrder(o);
                    }}
                  >
                    <div className="row-between">
                      <span className="mono" style={{ fontWeight: 700, fontSize: 12.5 }}>{shortId(o.id)}</span>
                      <StatusBadge status={o.status} />
                    </div>
                    <div className="row-between">
                      <span className="muted">{formatCurrency(o.total)}</span>
                      <PaymentBadge status={o.payment_status} />
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Live Tracker + AI Support */}
        <div className="stack">
          <OrderTracker order={selectedOrder} token={token} onOrderMutated={loadOrders} />
          <SupportDrawer orderId={selectedOrder?.id} token={token} />
        </div>
      </div>
    </div>
  );
}
