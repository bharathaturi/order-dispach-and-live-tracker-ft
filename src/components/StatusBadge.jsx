import React from 'react';
import { STATUS_LABELS } from '../utils/format.js';

export function StatusBadge({ status }) {
  if (!status) return null;
  const cls = `badge badge-${String(status).toLowerCase()}`;
  return <span className={cls}>{STATUS_LABELS[status] || status}</span>;
}

export function PaymentBadge({ status }) {
  if (!status) return null;
  const key = status === 'SUCCEEDED' ? 'paid' : status === 'FAILED' ? 'failed' : 'unpaid';
  const label = status === 'SUCCEEDED' ? 'Paid' : status === 'FAILED' ? 'Pay Failed' : 'Unpaid';
  return <span className={`badge badge-${key}`}>{label}</span>;
}
