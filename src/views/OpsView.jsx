import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertOctagon, Users, RefreshCw, ExternalLink } from 'lucide-react';
import { api } from '../api/client.js';
import { useSession } from '../context/SessionContext.jsx';
import { LiveMap } from '../components/LiveMap.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';
import { shortId } from '../utils/format.js';

export function OpsView() {
  const { admin, apiUrl } = useSession();
  const [riders, setRiders] = useState([]);
  const [orders, setOrders] = useState([]);
  const [delays, setDelays] = useState(null);
  const [restaurants, setRestaurants] = useState([]);

  const token = admin?.token;

  const loadAll = useCallback(async () => {
    if (!token) return;
    try {
      const [rList, oList, dSummary, restList] = await Promise.all([
        api.listAllRiders(token),
        api.listOrders(token),
        api.getOpsDelays(token),
        api.listRestaurants(token),
      ]);
      setRiders(rList || []);
      setOrders(oList || []);
      setDelays(dSummary || null);
      setRestaurants(restList || []);
    } catch {
      // silent during polling
    }
  }, [token]);

  useEffect(() => {
    loadAll();
    const timer = setInterval(loadAll, 3000);
    return () => clearInterval(timer);
  }, [loadAll]);

  if (!admin) {
    return (
      <div className="card">
        <div className="empty-state">
          <strong>Admin access required for Ops Console</strong>
          Launch the Quick Sandbox (auto-creates an Admin token) or log in as an ADMIN account.
        </div>
      </div>
    );
  }

  const onlineRiders = riders.filter((r) => r.online);
  const totalCapacity = onlineRiders.reduce((sum, r) => sum + r.capacity, 0);
  const usedCapacity = onlineRiders.reduce((sum, r) => sum + r.active_load, 0);

  const markers = useMemo(() => {
    const out = [];
    for (const rest of restaurants) {
      out.push({
        id: `rest-${rest.id}`,
        lat: rest.lat,
        lng: rest.lng,
        kind: 'restaurant',
        popup: `<b>${rest.name}</b><br/>${shortId(rest.id)}`,
      });
    }
    for (const r of riders) {
      if (r.lat == null || r.lng == null) continue;
      const kind = !r.online ? 'rider-offline' : r.active_load > 0 ? 'rider-busy' : 'rider';
      out.push({
        id: `r-${r.id}`,
        lat: r.lat,
        lng: r.lng,
        kind,
        popup: `<b>Rider ${shortId(r.id)}</b><br/>Status: ${r.online ? 'Online' : 'Offline'}<br/>Load: ${r.active_load}/${r.capacity}`,
      });
    }
    return out;
  }, [riders, restaurants]);

  const reasonEntries = Object.entries(delays?.counts_by_reason || {});
  const maxReason = Math.max(1, ...reasonEntries.map(([, c]) => c));
  const docsUrl = apiUrl ? `${apiUrl}/docs` : '/docs';

  return (
    <div className="stack">
      <div className="actor-bar">
        <div className="row">
          <span className="badge badge-picked_up">ADMIN OPS</span>
          <span className="muted mono">{admin.email || shortId(admin.id)}</span>
        </div>
        <div className="row">
          <a href={docsUrl} target="_blank" rel="noreferrer" className="btn btn-sm">
            <ExternalLink size={12} /> OpenAPI /docs
          </a>
          <button className="btn btn-sm" onClick={loadAll}><RefreshCw size={12} /> Refresh</button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">Active Orders <Activity size={14} color="#2563eb" /></div>
          <div className="kpi-value">{delays?.total_active_orders ?? 0}</div>
          <div className="kpi-sub">{orders.length} total recorded</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Delayed Orders <AlertOctagon size={14} color="#e23744" /></div>
          <div className="kpi-value" style={{ color: (delays?.total_delayed_orders ?? 0) > 0 ? 'var(--brand)' : 'var(--emerald)' }}>
            {delays?.total_delayed_orders ?? 0}
          </div>
          <div className="kpi-sub">Classified by AI DelayClassifier</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Online Riders <Users size={14} color="#059669" /></div>
          <div className="kpi-value" style={{ color: 'var(--emerald)' }}>
            {onlineRiders.length} <span style={{ fontSize: 14, color: 'var(--subtle)', fontWeight: 600 }}>/ {riders.length}</span>
          </div>
          <div className="kpi-sub">60s silent heartbeat rule</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Fleet Load</div>
          <div className="kpi-value">{usedCapacity} <span style={{ fontSize: 14, color: 'var(--subtle)', fontWeight: 600 }}>/ {totalCapacity}</span></div>
          <div className="kpi-sub">Active slots vs total capacity</div>
        </div>
      </div>

      <div className="grid-ops">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Live City Fleet Map</h3>
            <span className="subtle">🟢 Free · 🟣 Carrying · ⚪ Offline · 🟠 Kitchen</span>
          </div>
          <div className="card-body">
            <LiveMap tall markers={markers} hideLeafletAttribution />
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Delay Reason Breakdown</h3>
              <span className="subtle">/api/ops/delays</span>
            </div>
            <div className="card-body stack" style={{ gap: 10 }}>
              {reasonEntries.length === 0 ? (
                <div className="subtle">Zero active delays detected right now.</div>
              ) : (
                reasonEntries.map(([reason, count]) => (
                  <div key={reason} className="stack" style={{ gap: 4 }}>
                    <div className="row-between">
                      <span className="mono" style={{ fontSize: 11.5, fontWeight: 700 }}>{reason}</span>
                      <strong>{count}</strong>
                    </div>
                    <div className="delay-bar-track">
                      <div className="delay-bar-fill" style={{ width: `${(count / maxReason) * 100}%` }} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Delayed Order Alerts</h3>
              <span className="badge badge-cancelled">{delays?.orders?.length ?? 0}</span>
            </div>
            <div className="card-body stack" style={{ gap: 8, maxHeight: 290, overflowY: 'auto' }}>
              {!delays?.orders?.length ? (
                <div className="subtle">All active orders are on track.</div>
              ) : (
                delays.orders.map((d) => (
                  <div key={d.order_id} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: 10 }} className="stack">
                    <div className="row-between">
                      <span className="mono" style={{ fontWeight: 700, fontSize: 12 }}>{shortId(d.order_id)}</span>
                      <div className="row">
                        <StatusBadge status={d.status} />
                        <span className="badge badge-cancelled">{d.delay_reason}</span>
                      </div>
                    </div>
                    <div className="muted" style={{ fontSize: 12 }}>{d.explanation}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
