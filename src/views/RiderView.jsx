import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bike, Navigation, Check, X, PackageCheck, Home, Play, Square, RefreshCw } from 'lucide-react';
import { api } from '../api/client.js';
import { useSession } from '../context/SessionContext.jsx';
import { LiveMap } from '../components/LiveMap.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { formatCurrency, formatDistance, shortId } from '../utils/format.js';

export function RiderView() {
  const { sandbox, activeRider, activeRiderIdx, setActiveRiderIdx, toast } = useSession();
  const [profile, setProfile] = useState(null);
  const [offers, setOffers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [autoDrive, setAutoDrive] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const posRef = useRef({ lat: 12.9716, lng: 77.5946 });

  const riderId = activeRider?.id;
  const token = activeRider?.token;

  const refreshAll = useCallback(async () => {
    if (!riderId || !token) return;
    try {
      const [prof, offersRes, myOrders] = await Promise.all([
        api.getRider(token, riderId),
        api.getRiderOffers(token, riderId),
        api.listOrders(token),
      ]);
      setProfile(prof);
      if (prof.lat != null && prof.lng != null) {
        posRef.current = { lat: prof.lat, lng: prof.lng };
      }
      setOffers(offersRes.offers || []);
      setOrders(myOrders || []);
    } catch {
      // ignore transient poll errors
    }
  }, [riderId, token]);

  useEffect(() => {
    refreshAll();
    const timer = setInterval(refreshAll, 2000);
    const clock = setInterval(() => setNowMs(Date.now()), 500);
    return () => {
      clearInterval(timer);
      clearInterval(clock);
    };
  }, [refreshAll]);

  // Smooth auto-drive + 5s/2.5s GPS ping simulation toward active pickup/dropoff
  useEffect(() => {
    if (!autoDrive || !riderId || !token) return;
    const interval = setInterval(async () => {
      const activeOrder = orders.find((o) => o.status === 'READY' || o.status === 'PICKED_UP');
      let { lat, lng } = posRef.current;

      if (activeOrder) {
        const target = activeOrder.status === 'READY' ? activeOrder.pickup : activeOrder.dropoff;
        if (target) {
          const dLat = target.lat - lat;
          const dLng = target.lng - lng;
          const dist = Math.hypot(dLat, dLng);
          if (dist > 0.0004) {
            const step = Math.min(dist, 0.0022);
            lat += (dLat / dist) * step;
            lng += (dLng / dist) * step;
          }
        }
      } else {
        lat += (Math.random() - 0.5) * 0.0008;
        lng += (Math.random() - 0.5) * 0.0008;
      }

      posRef.current = { lat, lng };
      try {
        await api.updateRiderLocation(token, riderId, { lat, lng, speedMps: 7.2 });
        refreshAll();
      } catch {
        // ignore
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [autoDrive, riderId, token, orders, refreshAll]);

  if (!activeRider) {
    return (
      <div className="card">
        <div className="empty-state">
          <strong>No Rider account active</strong>
          Use the Quick Sandbox or register a RIDER account to accept offers and send GPS pings.
        </div>
      </div>
    );
  }

  const sendPingAt = async (lat, lng) => {
    try {
      await api.updateRiderLocation(token, riderId, { lat, lng });
      posRef.current = { lat, lng };
      toast(`GPS ping sent (${lat.toFixed(4)}, ${lng.toFixed(4)})`, 'success');
      refreshAll();
    } catch (err) {
      toast(err.message, 'error', err.code);
    }
  };

  const handleOfferAction = async (offerId, action) => {
    setBusyId(offerId);
    try {
      if (action === 'accept') {
        const resp = await api.acceptOffer(token, riderId, offerId);
        toast(`Offer accepted! Active load: ${resp.rider_active_load}/${resp.rider_capacity}`, 'success');
      } else {
        await api.declineOffer(token, riderId, offerId);
        toast('Offer declined — backend re-queued next nearest rider', 'info');
      }
      refreshAll();
    } catch (err) {
      toast(err.message, 'error', err.code);
    } finally {
      setBusyId(null);
    }
  };

  const handleStatus = async (orderId, targetStatus) => {
    setBusyId(orderId);
    try {
      await api.updateOrderStatus(token, orderId, targetStatus);
      toast(`Order ${shortId(orderId)} marked ${targetStatus}`, 'success');
      refreshAll();
    } catch (err) {
      toast(err.message, 'error', err.code);
    } finally {
      setBusyId(null);
    }
  };

  const activeOrders = orders.filter((o) => o.status === 'READY' || o.status === 'PICKED_UP');
  const capPct = profile ? Math.min(100, (profile.active_load / Math.max(1, profile.capacity)) * 100) : 0;

  const markers = useMemo(() => {
    const out = [];
    if (profile?.lat != null && profile?.lng != null) {
      out.push({
        id: `me-${riderId}`,
        lat: profile.lat,
        lng: profile.lng,
        kind: profile.online ? 'rider' : 'rider-offline',
        popup: `<b>You (${shortId(riderId)})</b><br/>Load: ${profile.active_load}/${profile.capacity}`,
      });
    }
    for (const o of activeOrders) {
      if (o.pickup) {
        out.push({ id: `p-${o.id}`, lat: o.pickup.lat, lng: o.pickup.lng, kind: 'restaurant', popup: `Pickup ${shortId(o.id)}` });
      }
      if (o.dropoff) {
        out.push({ id: `d-${o.id}`, lat: o.dropoff.lat, lng: o.dropoff.lng, kind: 'dropoff', popup: `Dropoff ${shortId(o.id)}` });
      }
    }
    for (const off of offers) {
      if (off.pickup) {
        out.push({ id: `op-${off.offer_id}`, lat: off.pickup.lat, lng: off.pickup.lng, kind: 'restaurant', popup: `Offer Pickup ${shortId(off.order_id)}` });
      }
    }
    return out;
  }, [profile, riderId, activeOrders, offers]);

  const polylines = useMemo(() => {
    const lines = [];
    if (profile?.lat != null && profile?.lng != null) {
      for (const o of activeOrders) {
        const target = o.status === 'READY' ? o.pickup : o.dropoff;
        if (target) {
          lines.push({
            id: `route-${o.id}`,
            positions: [[profile.lat, profile.lng], [target.lat, target.lng]],
            color: o.status === 'READY' ? '#f59e0b' : '#e23744',
          });
        }
      }
    }
    return lines;
  }, [profile, activeOrders]);

  return (
    <div className="stack">
      <div className="actor-bar">
        <div className="row">
          <span className="badge badge-delivered">RIDER</span>
          {sandbox?.riders?.length > 1 ? (
            <select
              className="select"
              style={{ width: 'auto', padding: '4px 8px' }}
              value={activeRiderIdx}
              onChange={(e) => {
                setAutoDrive(false);
                setActiveRiderIdx(Number(e.target.value));
              }}
            >
              {sandbox.riders.map((r, idx) => (
                <option key={r.id} value={idx}>Rider #{idx + 1} · cap {r.capacity} ({shortId(r.id)})</option>
              ))}
            </select>
          ) : (
            <span className="mono muted">{shortId(riderId)}</span>
          )}
          <span className={`status-pill ${profile?.online ? 'up' : 'down'}`}>
            <span className="dot" /> {profile?.online ? 'Online' : 'Offline (>60s silent)'}
          </span>
        </div>

        <div className="row">
          <button
            className={`btn btn-sm ${autoDrive ? 'btn-danger-outline' : 'btn-primary'}`}
            onClick={() => setAutoDrive((v) => !v)}
          >
            {autoDrive ? <><Square size={12} /> Stop Auto-Drive</> : <><Play size={12} /> Auto-Drive &amp; Ping</>}
          </button>
          <button
            className="btn btn-sm"
            onClick={() => sendPingAt(posRef.current.lat, posRef.current.lng)}
          >
            <Navigation size={12} /> Ping GPS
          </button>
          <button className="btn btn-sm" onClick={refreshAll}><RefreshCw size={12} /></button>
        </div>
      </div>

      <div className="grid-2col">
        <div className="stack">
          {/* Capacity Card */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title"><Bike size={16} color="#10b981" /> Rider Capacity &amp; Status</h3>
              <strong className="mono">{profile ? `${profile.active_load} / ${profile.capacity}` : '—'}</strong>
            </div>
            <div className="card-body stack" style={{ gap: 10 }}>
              <div className="cap-bar">
                <div className={`cap-fill ${capPct >= 100 ? 'full' : ''}`} style={{ width: `${capPct}%` }} />
              </div>
              <div className="row-between subtle">
                <span>Coords: <code className="mono">{profile?.lat != null ? `${profile.lat.toFixed(5)}, ${profile.lng.toFixed(5)}` : 'No ping yet'}</code></span>
                <span>{capPct >= 100 ? 'At full capacity' : 'Available for dispatch'}</span>
              </div>
            </div>
          </div>

          {/* Pending Offers */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Incoming Dispatch Offers</h3>
              <span className="badge badge-ready">{offers.length} pending</span>
            </div>
            <div className="card-body stack" style={{ gap: 10 }}>
              {offers.length === 0 ? (
                <div className="subtle">
                  No active offers for this rider right now. Try switching riders if another rider was nearer to the restaurant!
                </div>
              ) : (
                offers.map((off) => {
                  const remainSec = Math.max(0, Math.round((new Date(off.expires_at).getTime() - nowMs) / 1000));
                  return (
                    <div className="offer-card" key={off.offer_id}>
                      <div className="row-between">
                        <strong className="mono">Order {shortId(off.order_id)}</strong>
                        <span className="badge badge-cancelled">{remainSec}s left</span>
                      </div>
                      <div className="muted">
                        Distance to pickup: <strong>{formatDistance(off.distance_meters)}</strong>
                      </div>
                      <div className="row">
                        <button
                          className="btn btn-success btn-sm"
                          style={{ flex: 1 }}
                          disabled={busyId === off.offer_id}
                          onClick={() => handleOfferAction(off.offer_id, 'accept')}
                        >
                          <Check size={14} /> Accept Offer
                        </button>
                        <button
                          className="btn btn-danger-outline btn-sm"
                          disabled={busyId === off.offer_id}
                          onClick={() => handleOfferAction(off.offer_id, 'decline')}
                        >
                          <X size={14} /> Decline
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Assigned Orders */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">My Assigned Deliveries</h3>
              <span className="subtle">{orders.length} total</span>
            </div>
            <div className="card-body stack" style={{ gap: 10 }}>
              {orders.length === 0 ? (
                <div className="subtle">No deliveries assigned yet.</div>
              ) : (
                orders.map((o) => (
                  <div key={o.id} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 11 }} className="stack">
                    <div className="row-between">
                      <span className="mono" style={{ fontWeight: 700 }}>{shortId(o.id)}</span>
                      <StatusBadge status={o.status} />
                    </div>
                    <div className="muted">Total {formatCurrency(o.total)}</div>
                    <div className="row">
                      {o.status === 'READY' && (
                        <button
                          className="btn btn-primary btn-sm"
                          disabled={busyId === o.id}
                          onClick={() => handleStatus(o.id, 'PICKED_UP')}
                        >
                          <PackageCheck size={13} /> Mark Picked Up
                        </button>
                      )}
                      {o.status === 'PICKED_UP' && (
                        <button
                          className="btn btn-success btn-sm"
                          disabled={busyId === o.id}
                          onClick={() => handleStatus(o.id, 'DELIVERED')}
                        >
                          <Home size={13} /> Mark Delivered
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Interactive GPS Move Map */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><Navigation size={15} color="#10b981" /> Rider GPS Map</h3>
            <span className="subtle">Click anywhere on the map to send a live location ping!</span>
          </div>
          <div className="card-body stack">
            <LiveMap
              tall
              center={posRef.current}
              markers={markers}
              polylines={polylines}
              onClick={({ lat, lng }) => sendPingAt(lat, lng)}
            />
            <div className="row subtle">
              <span>🟢 Green pin = Rider</span>
              <span>🟠 Orange pin = Pickup</span>
              <span>🔴 Red pin = Dropoff</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
