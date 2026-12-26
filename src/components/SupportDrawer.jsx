import React, { useCallback, useEffect, useState } from 'react';
import { Bot, Send, Wrench, ChevronDown, ChevronUp, History } from 'lucide-react';
import { api } from '../api/client.js';
import { useSession } from '../context/SessionContext.jsx';
import { formatTime } from '../utils/format.js';

const QUICK_PROMPTS = [
  'Where is my order?',
  'Why is it late?',
  'Show order timeline and dispatch history',
];

export function SupportDrawer({ orderId, token }) {
  const { toast } = useSession();
  const [question, setQuestion] = useState('Where is my order?');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [showTools, setShowTools] = useState(true);

  const loadHistory = useCallback(async () => {
    if (!orderId || !token) return;
    try {
      const list = await api.getSupportHistory(token, orderId);
      setHistory(list || []);
    } catch {
      // ignore
    }
  }, [orderId, token]);

  useEffect(() => {
    setResult(null);
    loadHistory();
  }, [loadHistory]);

  const ask = async (q) => {
    const prompt = (q ?? question).trim();
    if (!orderId || !prompt) return;
    setQuestion(prompt);
    setLoading(true);
    try {
      const resp = await api.askSupport(token, orderId, prompt);
      setResult(resp);
      loadHistory();
    } catch (err) {
      toast(err.message, 'error', err.code);
    } finally {
      setLoading(false);
    }
  };

  if (!orderId) return null;

  return (
    <div className="card">
      <div className="card-header">
        <h4 className="card-title"><Bot size={16} color="#e23744" /> Grounded AI Support</h4>
        {result?.mode && (
          <span className="badge badge-picked_up">{result.mode}</span>
        )}
      </div>
      <div className="card-body stack">
        <div className="row">
          {QUICK_PROMPTS.map((p) => (
            <button key={p} type="button" className="btn btn-sm" disabled={loading} onClick={() => ask(p)}>
              {p}
            </button>
          ))}
        </div>

        <form
          className="row"
          style={{ flexWrap: 'nowrap' }}
          onSubmit={(e) => {
            e.preventDefault();
            ask();
          }}
        >
          <input
            className="input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about your order status, rider, or delay reason…"
          />
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Send size={14} /> {loading ? 'Calling tools…' : 'Ask'}
          </button>
        </form>

        {result && (
          <div className="stack" style={{ gap: 10 }}>
            <div style={{ background: 'var(--surface-alt)', border: '1px solid var(--border)', borderRadius: 12, padding: 13 }}>
              <div style={{ fontSize: 13.5, fontWeight: 500, lineHeight: 1.55 }}>{result.answer}</div>
              <div className="row" style={{ marginTop: 10 }}>
                <span className="badge badge-accepted">Status: {result.status}</span>
                <span className={`badge ${result.delay_reason === 'NONE' ? 'badge-delivered' : 'badge-ready'}`}>
                  Delay: {result.delay_reason}
                </span>
                {result.delay_severity && result.delay_severity !== 'NONE' && (
                  <span className="badge badge-cancelled">Severity: {result.delay_severity}</span>
                )}
              </div>
            </div>

            {result.tool_calls?.length > 0 && (
              <div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowTools((v) => !v)}
                >
                  <Wrench size={13} />
                  {result.tool_calls.length} live DB tool call(s)
                  {showTools ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
                {showTools && (
                  <div className="stack" style={{ gap: 6, marginTop: 6 }}>
                    {result.tool_calls.map((tc, i) => (
                      <div key={i}>
                        <div className="subtle mono" style={{ fontWeight: 600 }}>{tc.tool}({JSON.stringify(tc.arguments)})</div>
                        <pre className="trace-box mono">{JSON.stringify(tc.result, null, 2)}</pre>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {history.length > 0 && (
          <div className="stack" style={{ gap: 6 }}>
            <div className="subtle" style={{ fontWeight: 600 }}>
              <History size={12} style={{ verticalAlign: -1 }} /> Saved Audit Log ({history.length})
            </div>
            <div className="event-feed" style={{ maxHeight: 150 }}>
              {history.map((h) => (
                <div className="event-row" key={h.id}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 12 }}>{h.question}</div>
                    <div className="subtle">
                      Status: {h.status_snapshot} · Delay: {h.delay_reason}
                    </div>
                  </div>
                  <span className="subtle mono">{formatTime(h.created_at)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
