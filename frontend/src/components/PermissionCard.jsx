// src/components/PermissionCard.jsx
// Displays a single active permission with scope tags, expiry countdown, and revoke button.

import React, { useState, useEffect } from 'react';

// ─────────────────────────────────────────────────────────────────────────────
//  Expiry countdown hook
//  Returns a human-readable string like "2d 3h 15m" or "Expired" or "Never"
// ─────────────────────────────────────────────────────────────────────────────
const useCountdown = (expiresAt) => {
  const getLabel = () => {
    if (!expiresAt) return 'Never expires';
    const now = Date.now();
    const target = new Date(expiresAt).getTime();
    const diff = target - now;

    if (diff <= 0) return '⚠️ Expired';

    const days    = Math.floor(diff / 86400000);
    const hours   = Math.floor((diff % 86400000) / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);

    if (days > 0)  return `${days}d ${hours}h ${minutes}m remaining`;
    if (hours > 0) return `${hours}h ${minutes}m ${seconds}s remaining`;
    if (minutes > 0) return `${minutes}m ${seconds}s remaining`;
    return `${seconds}s remaining`;
  };

  const [label, setLabel] = useState(getLabel);

  useEffect(() => {
    if (!expiresAt) return; // Never-expiring permissions don't need an interval
    const id = setInterval(() => setLabel(getLabel()), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  return label;
};

// ─────────────────────────────────────────────────────────────────────────────
//  PermissionCard
// ─────────────────────────────────────────────────────────────────────────────
export default function PermissionCard({ permission, onRevoke }) {
  const countdown = useCountdown(permission.expiresAt);
  const [revoking, setRevoking] = useState(false);

  const isExpired =
    permission.expiresAt && new Date(permission.expiresAt).getTime() < Date.now();

  const scopeTags = permission.requestedScope
    ? permission.requestedScope.split(',').map((s) => s.trim())
    : [];

  const handleRevoke = async () => {
    if (!window.confirm(`Revoke access for ${permission.appName}? This action is permanent.`)) return;
    setRevoking(true);
    try {
      await onRevoke(permission._id, permission.appAddress);
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className={`perm-card ${isExpired ? 'perm-card--expired' : ''} fade-in`}>
      {/* Header */}
      <div className="perm-card-header">
        <div className="perm-app-info">
          <div className="perm-app-avatar">
            {permission.appName?.[0]?.toUpperCase() || '?'}
          </div>
          <div>
            <div className="perm-app-name">{permission.appName}</div>
            <div className="address" style={{ fontSize: '0.72rem', marginTop: 2 }}>
              {permission.appAddress}
            </div>
          </div>
        </div>

        <span className={`badge ${isExpired ? 'badge-revoked' : 'badge-approved'}`}>
          {isExpired ? 'Expired' : 'Active'}
        </span>
      </div>

      {/* Scope tags */}
      {scopeTags.length > 0 && (
        <div style={{ marginTop: '0.875rem' }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', marginBottom: '0.4rem' }}>
            Data Access
          </div>
          <div className="scope-tags">
            {scopeTags.map((tag) => (
              <span key={tag} className="scope-tag">{tag}</span>
            ))}
          </div>
        </div>
      )}

      {/* Expiry countdown */}
      <div className={`perm-countdown ${isExpired ? 'perm-countdown--expired' : ''}`}>
        <span style={{ marginRight: '0.375rem' }}>🕐</span>
        {countdown}
      </div>

      {/* Granted at */}
      {permission.grantedAt && (
        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-faint)', marginTop: '0.5rem' }}>
          Granted: {new Date(permission.grantedAt).toLocaleString()}
        </div>
      )}

      {/* Revoke button */}
      {!isExpired && (
        <button
          className="btn btn-danger btn-sm"
          style={{ marginTop: '1rem', width: '100%' }}
          onClick={handleRevoke}
          disabled={revoking}
          id={`btn-revoke-${permission._id}`}
        >
          {revoking ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Revoking…</> : '🚫 Revoke Access'}
        </button>
      )}

      <style>{`
        .perm-card {
          background: var(--gradient-card);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          padding: 1.25rem;
          transition: border-color var(--transition-normal), box-shadow var(--transition-normal);
        }
        .perm-card:hover { border-color: var(--color-border-hover); box-shadow: var(--shadow-md); }
        .perm-card--expired { opacity: 0.65; }

        .perm-card-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 0.75rem;
        }
        .perm-app-info { display: flex; align-items: center; gap: 0.75rem; min-width: 0; }
        .perm-app-avatar {
          width: 40px; height: 40px;
          border-radius: var(--radius-md);
          background: var(--gradient-brand);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.1rem;
          font-weight: 700;
          color: white;
          flex-shrink: 0;
        }
        .perm-app-name { font-weight: 600; font-size: 0.95rem; }

        .perm-countdown {
          margin-top: 0.875rem;
          padding: 0.5rem 0.75rem;
          background: rgba(16,185,129,0.08);
          border: 1px solid rgba(16,185,129,0.15);
          border-radius: var(--radius-sm);
          font-size: 0.8rem;
          color: var(--color-success);
          font-weight: 500;
        }
        .perm-countdown--expired {
          background: rgba(239,68,68,0.08);
          border-color: rgba(239,68,68,0.15);
          color: var(--color-danger);
        }
      `}</style>
    </div>
  );
}
