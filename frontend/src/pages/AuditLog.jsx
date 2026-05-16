// src/pages/AuditLog.jsx
// Reads on-chain PermissionGranted and PermissionRevoked events
// and displays them as a timestamped, searchable audit trail.

import React, { useState, useEffect, useCallback } from 'react';
import api from '../utils/api';

// Shorten Ethereum address for display
const shortAddr = (addr) => (addr ? `${addr.slice(0, 8)}…${addr.slice(-6)}` : '—');

// Format Unix timestamp (or BigInt) to locale string
const formatTimestamp = (ts) => {
  if (!ts) return '—';
  // Blockchain expiresAt is in seconds; JS Date expects milliseconds
  const ms = Number(ts) > 1e12 ? Number(ts) : Number(ts) * 1000;
  return new Date(ms).toLocaleString();
};

export default function AuditLog() {
  const [events,  setEvents]  = useState([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [search,  setSearch]  = useState('');
  const [filter,  setFilter]  = useState('all'); // all | granted | revoked

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/api/permissions/history?blockRange=50000');
      setEvents(res.data.events || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to fetch blockchain events. Ensure the backend is running and CONTRACT_ADDRESS is set.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  // ── Filtering and search ────────────────────────────────────────────────
  const filtered = events.filter((ev) => {
    const typeMatch =
      filter === 'all' ||
      (filter === 'granted' && ev.type === 'PermissionGranted') ||
      (filter === 'revoked' && ev.type === 'PermissionRevoked');

    const q = search.toLowerCase();
    const textMatch =
      !q ||
      ev.user?.toLowerCase().includes(q) ||
      ev.app?.toLowerCase().includes(q) ||
      ev.scope?.toLowerCase().includes(q) ||
      ev.txHash?.toLowerCase().includes(q);

    return typeMatch && textMatch;
  });

  return (
    <div className="page-content">
      <div className="page-container" style={{ paddingTop: '2rem', paddingBottom: '3rem' }}>

        {/* Page header */}
        <div className="fade-in" style={{ marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '1.875rem', fontWeight: 800 }}>
            📋 <span className="text-gradient">On-Chain Audit Log</span>
          </h1>
          <p style={{ color: 'var(--color-text-muted)', marginTop: '0.375rem' }}>
            Immutable history of every consent action recorded on the blockchain.
          </p>
        </div>

        {/* Controls */}
        <div
          className="card fade-in"
          style={{ marginBottom: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}
        >
          {/* Search */}
          <input
            type="text"
            placeholder="Search by address, scope, or tx hash…"
            className="form-control"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ flex: 1, minWidth: 220 }}
            id="audit-search"
          />

          {/* Type filter */}
          <div style={{ display: 'flex', gap: '0.375rem' }}>
            {['all', 'granted', 'revoked'].map((f) => (
              <button
                key={f}
                className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilter(f)}
                id={`btn-filter-${f}`}
              >
                {f === 'all' ? 'All' : f === 'granted' ? '✅ Granted' : '🚫 Revoked'}
              </button>
            ))}
          </div>

          {/* Refresh */}
          <button
            className="btn btn-secondary btn-sm"
            onClick={fetchEvents}
            disabled={loading}
            id="btn-audit-refresh"
          >
            {loading ? <span className="spinner" style={{ width: 14, height: 14 }} /> : '↻'} Refresh
          </button>
        </div>

        {/* Stats bar */}
        {!loading && events.length > 0 && (
          <div
            className="fade-in"
            style={{ marginBottom: '1.25rem', display: 'flex', gap: '1.5rem', flexWrap: 'wrap', fontSize: '0.875rem', color: 'var(--color-text-muted)' }}
          >
            <span>
              <strong style={{ color: 'var(--color-text)' }}>{events.length}</strong> total events
            </span>
            <span>
              <strong style={{ color: 'var(--color-success)' }}>
                {events.filter((e) => e.type === 'PermissionGranted').length}
              </strong>{' '}
              granted
            </span>
            <span>
              <strong style={{ color: 'var(--color-danger)' }}>
                {events.filter((e) => e.type === 'PermissionRevoked').length}
              </strong>{' '}
              revoked
            </span>
            <span>
              <strong style={{ color: 'var(--color-text)' }}>{filtered.length}</strong> showing
            </span>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="alert alert-error" style={{ marginBottom: '1.5rem' }}>
            <span>⚠️</span><span>{error}</span>
          </div>
        )}

        {/* Loading */}
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
            <span className="spinner" style={{ width: 32, height: 32, borderTopColor: 'var(--color-primary)' }} />
            <p style={{ color: 'var(--color-text-muted)', marginTop: '1rem' }}>
              Fetching events from the blockchain…
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="card empty-state">
            <div className="icon">🔍</div>
            <p>
              {events.length === 0
                ? 'No on-chain events found. Grant or revoke a permission to see it here.'
                : 'No events match your search / filter.'}
            </p>
          </div>
        ) : (
          /* Event list */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {filtered.map((ev, idx) => (
              <AuditEventRow key={`${ev.txHash}-${idx}`} event={ev} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  AuditEventRow — single event row
// ─────────────────────────────────────────────────────────────────────────────
function AuditEventRow({ event }) {
  const isGrant = event.type === 'PermissionGranted';
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className={`audit-row fade-in ${isGrant ? 'audit-row--grant' : 'audit-row--revoke'}`}
      onClick={() => setExpanded((v) => !v)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && setExpanded((v) => !v)}
    >
      {/* Row summary */}
      <div className="audit-row-main">
        {/* Event type icon */}
        <div className={`audit-icon ${isGrant ? 'audit-icon--grant' : 'audit-icon--revoke'}`}>
          {isGrant ? '✅' : '🚫'}
        </div>

        {/* Content */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>
              {isGrant ? 'Permission Granted' : 'Permission Revoked'}
            </span>
            {event.scope && (
              <div className="scope-tags">
                {event.scope.split(',').map((s) => (
                  <span key={s} className="scope-tag">{s.trim()}</span>
                ))}
              </div>
            )}
          </div>

          <div style={{ marginTop: '0.25rem', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
            <span>User: </span>
            <span className="address" style={{ fontSize: '0.75rem' }}>{shortAddr(event.user)}</span>
            <span style={{ margin: '0 0.5rem' }}>→</span>
            <span>App: </span>
            <span className="address" style={{ fontSize: '0.75rem' }}>{shortAddr(event.app)}</span>
          </div>
        </div>

        {/* Block & expand toggle */}
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
            Block #{event.blockNumber?.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--color-text-faint)', marginTop: '0.15rem' }}>
            {expanded ? '▲ Less' : '▼ More'}
          </div>
        </div>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="audit-row-details">
          <div className="audit-detail-grid">
            <div className="audit-detail-item">
              <div className="audit-detail-label">User Address</div>
              <div className="address" style={{ wordBreak: 'break-all', fontSize: '0.78rem' }}>{event.user}</div>
            </div>
            <div className="audit-detail-item">
              <div className="audit-detail-label">App Address</div>
              <div className="address" style={{ wordBreak: 'break-all', fontSize: '0.78rem' }}>{event.app}</div>
            </div>
            <div className="audit-detail-item">
              <div className="audit-detail-label">Transaction Hash</div>
              <a
                href={`https://mumbai.polygonscan.com/tx/${event.txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="address"
                style={{ wordBreak: 'break-all', fontSize: '0.78rem', color: 'var(--color-accent)' }}
                onClick={(e) => e.stopPropagation()}
              >
                {event.txHash}
              </a>
            </div>
            {isGrant && event.expiresAt && (
              <div className="audit-detail-item">
                <div className="audit-detail-label">Expires At</div>
                <div style={{ fontSize: '0.85rem', color: 'var(--color-text)' }}>
                  {Number(event.expiresAt) === 0
                    ? 'Never'
                    : formatTimestamp(event.expiresAt)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        .audit-row {
          border-radius: var(--radius-lg);
          border: 1px solid var(--color-border);
          padding: 1rem 1.25rem;
          cursor: pointer;
          transition: border-color var(--transition-fast), background var(--transition-fast);
          background: var(--gradient-card);
        }
        .audit-row:hover { border-color: var(--color-border-hover); }
        .audit-row--grant { border-left: 3px solid var(--color-success); }
        .audit-row--revoke { border-left: 3px solid var(--color-danger); }

        .audit-row-main { display: flex; align-items: flex-start; gap: 1rem; }
        .audit-icon {
          width: 36px; height: 36px;
          border-radius: var(--radius-md);
          display: flex; align-items: center; justify-content: center;
          font-size: 1.1rem; flex-shrink: 0;
        }
        .audit-icon--grant  { background: rgba(16,185,129,0.12); }
        .audit-icon--revoke { background: rgba(239,68,68,0.12); }

        .audit-row-details {
          margin-top: 1rem;
          padding-top: 1rem;
          border-top: 1px solid var(--color-border);
        }
        .audit-detail-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
          gap: 0.875rem;
        }
        .audit-detail-item {}
        .audit-detail-label {
          font-size: 0.72rem;
          color: var(--color-text-muted);
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: 0.2rem;
          font-weight: 600;
        }
      `}</style>
    </div>
  );
}
