import React, { useEffect, useState } from 'react';
import { X, Server, KeyRound, RefreshCw } from 'lucide-react';
import { useSession } from '../context/SessionContext.jsx';

export function SettingsModal({ open, onClose }) {
  const { apiUrl, webhookSecret, updateSettings, clearSession, backendStatus, checkHealth } = useSession();
  const [urlInput, setUrlInput] = useState(apiUrl);
  const [secretInput, setSecretInput] = useState(webhookSecret);

  useEffect(() => {
    setUrlInput(apiUrl);
    setSecretInput(webhookSecret);
  }, [apiUrl, webhookSecret, open]);

  if (!open) return null;

  const handleSave = (e) => {
    e.preventDefault();
    updateSettings(urlInput, secretInput);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="card-header">
          <h3 className="card-title"><Server size={16} /> Backend Connection</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><X size={16} /></button>
        </div>
        <form className="card-body stack" onSubmit={handleSave}>
          <div className="row-between">
            <span className="muted">Current status</span>
            <div className="row">
              <span className={`status-pill ${backendStatus.state}`}>
                <span className="dot" /> {backendStatus.label}
              </span>
              <button type="button" className="btn btn-sm" onClick={checkHealth}>
                <RefreshCw size={12} /> Ping
              </button>
            </div>
          </div>

          <div className="field">
            <label>API Base URL</label>
            <input
              className="input mono"
              placeholder="Leave empty for Vite proxy → http://localhost:8080"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
            />
            <span className="subtle">
              Example: <code className="mono">https://tomato-dispatch-backend.onrender.com</code> or empty for local proxy.
            </span>
          </div>

          <div className="field">
            <label><KeyRound size={12} style={{ verticalAlign: -1 }} /> Payment Webhook Secret</label>
            <input
              className="input mono"
              value={secretInput}
              onChange={(e) => setSecretInput(e.target.value)}
              placeholder="whsec_aiopen_r2_test"
            />
            <span className="subtle">
              Used client-side via Web Crypto API to sign mock <code className="mono">X-Signature</code> webhooks.
            </span>
          </div>

          <div className="divider" />
          <div className="row-between">
            <button type="button" className="btn btn-danger-outline btn-sm" onClick={() => { clearSession(); onClose(); }}>
              Reset Sandbox Session
            </button>
            <div className="row">
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save Settings</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
