// src/pages/Dashboard.jsx
// Main user dashboard showing:
//   - Pending access requests (with Approve / Deny modal)
//   - Active permissions with live expiry countdown and Revoke button
//   - Summary stats

import React, { useState, useEffect, useCallback } from 'react';
import api from '../utils/api';
import PermissionCard from '../components/PermissionCard';
import RequestModal from '../components/RequestModal';
import { signRevokePermission, isMetaMaskInstalled } from '../utils/metamask';

export default function Dashboard({ user, setUser }) {
  const [pendingRequests, setPendingRequests] = useState([]);
  const [activePermissions, setActivePermissions] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error,   setError]     = useState('');
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [revokeMsg, setRevokeMsg] = useState('');

  // ── Fetch data ─────────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    try {
      const [pendingRes, activeRes] = await Promise.all([
        api.get('/api/permissions/pending'),
        api.get('/api/permissions/active'),
      ]);
      setPendingRequests(pendingRes.data.requests || []);
      setActivePermissions(activeRes.data.permissions || []);
    } catch (err) {
      setError('Failed to load dashboard data. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // ── Revoke permission ──────────────────────────────────────────────────
  const handleRevoke = async (requestId, appAddress) => {
    setRevokeMsg('');
    try {
      // Call backend to revoke on-chain (backend wallet signs)
      await api.post('/api/permissions/revoke', { requestId });

      // Also revoke via MetaMask for dual confirmation
      if (isMetaMaskInstalled()) {
        try {
          await signRevokePermission(appAddress);
        } catch (mmErr) {
          console.warn('MetaMask revoke signing skipped:', mmErr.message);
        }
      }

      setRevokeMsg('✅ Permission revoked successfully.');
      fetchData(); // Refresh the list
    } catch (err) {
      setRevokeMsg(`❌ ${err.response?.data?.error || 'Failed to revoke permission.'}`);
    }
  };

  // ── Stats ──────────────────────────────────────────────────────────────
  const stats = [
    {
      label: 'Pending Requests',
      value: pendingRequests.length,
      icon: '🔔',
      color: 'var(--color-warning)',
      bg: 'rgba(245,158,11,0.08)',
      border: 'rgba(245,158,11,0.2)',
    },
    {
      label: 'Active Permissions',
      value: activePermissions.filter(
        (p) => !p.expiresAt || new Date(p.expiresAt).getTime() > Date.now()
      ).length,
      icon: '✅',
      color: 'var(--color-success)',
      bg: 'rgba(16,185,129,0.08)',
      border: 'rgba(16,185,129,0.2)',
    },
    {
      label: 'Expiring Soon',
      value: activePermissions.filter((p) => {
        if (!p.expiresAt) return false;
        const diff = new Date(p.expiresAt).getTime() - Date.now();
        return diff > 0 && diff < 24 * 3600 * 1000; // Within 24h
      }).length,
      icon: '⏳',
      color: 'var(--color-info)',
      bg: 'rgba(59,130,246,0.08)',
      border: 'rgba(59,130,246,0.2)',
    },
  ];

  if (loading) {
    return (
      <div className="page-content" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '80vh' }}>
        <div style={{ textAlign: 'center' }}>
          <span className="spinner" style={{ width: 32, height: 32, borderTopColor: 'var(--color-primary)' }} />
          <p style={{ color: 'var(--color-text-muted)', marginTop: '1rem' }}>Loading your dashboard…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-content">
      <div className="page-container" style={{ paddingTop: '2rem', paddingBottom: '3rem' }}>

        {/* Page header */}
        <div className="fade-in" style={{ marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '1.875rem', fontWeight: 800 }}>
            Welcome back,{' '}
            <span className="text-gradient">{user?.username || 'User'}</span> 👋
          </h1>
          <p style={{ color: 'var(--color-text-muted)', marginTop: '0.375rem' }}>
            Manage who has access to your data — all verified on the blockchain.
          </p>
          {user?.walletAddress && (
            <div style={{ marginTop: '0.75rem' }}>
              <span className="address">{user.walletAddress}</span>
            </div>
          )}
        </div>

        {/* Error banner */}
        {error && (
          <div className="alert alert-error" style={{ marginBottom: '1.5rem' }}>
            <span>⚠️</span><span>{error}</span>
          </div>
        )}

        {/* Revoke message */}
        {revokeMsg && (
          <div className={`alert ${revokeMsg.startsWith('✅') ? 'alert-success' : 'alert-error'}`} style={{ marginBottom: '1.5rem' }}>
            <span>{revokeMsg}</span>
          </div>
        )}

        {/* Stats row */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="fade-in"
              style={{
                background: stat.bg,
                border: `1px solid ${stat.border}`,
                borderRadius: 'var(--radius-lg)',
                padding: '1.25rem',
                display: 'flex',
                alignItems: 'center',
                gap: '1rem',
              }}
            >
              <div style={{ fontSize: '2rem' }}>{stat.icon}</div>
              <div>
                <div style={{ fontSize: '2rem', fontWeight: 800, color: stat.color, lineHeight: 1 }}>
                  {stat.value}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: '0.25rem' }}>
                  {stat.label}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Pending Requests */}
        <section style={{ marginBottom: '2.5rem' }}>
          <div className="section-header">
            <div>
              <h2 className="section-title">
                🔔 Pending Access Requests
                {pendingRequests.length > 0 && (
                  <span className="badge badge-pending" style={{ marginLeft: '0.625rem' }}>
                    {pendingRequests.length}
                  </span>
                )}
              </h2>
              <p className="section-subtitle">Third-party apps waiting for your approval</p>
            </div>
            <button className="btn btn-secondary btn-sm" onClick={fetchData} id="btn-refresh">
              ↻ Refresh
            </button>
          </div>

          {pendingRequests.length === 0 ? (
            <div className="card empty-state">
              <div className="icon">🎉</div>
              <p>No pending requests — you're all caught up!</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              {pendingRequests.map((req) => (
                <div
                  key={req._id}
                  className="card fade-in"
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem', minWidth: 0 }}>
                    <div style={{
                      width: 44, height: 44,
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--gradient-brand)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '1.2rem', fontWeight: 700, color: 'white', flexShrink: 0,
                    }}>
                      {req.appName?.[0]?.toUpperCase() || '?'}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>{req.appName}</div>
                      <div className="address" style={{ fontSize: '0.7rem', marginTop: 2 }}>{req.appAddress}</div>
                      <div style={{ marginTop: '0.4rem' }}>
                        <div className="scope-tags">
                          {req.requestedScope?.split(',').map((s) => (
                            <span key={s} className="scope-tag">{s.trim()}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
                    <span className="badge badge-pending">Pending</span>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => setSelectedRequest(req)}
                      id={`btn-review-${req._id}`}
                    >
                      Review
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Active Permissions */}
        <section>
          <div className="section-header">
            <div>
              <h2 className="section-title">🔑 Active Permissions</h2>
              <p className="section-subtitle">Apps currently authorized to access your data</p>
            </div>
          </div>

          {activePermissions.length === 0 ? (
            <div className="card empty-state">
              <div className="icon">🔒</div>
              <p>No active permissions. Approve a request to get started.</p>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
              {activePermissions.map((perm) => (
                <PermissionCard
                  key={perm._id}
                  permission={perm}
                  onRevoke={handleRevoke}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Request approval modal */}
      {selectedRequest && (
        <RequestModal
          request={selectedRequest}
          onClose={() => setSelectedRequest(null)}
          onActionComplete={fetchData}
        />
      )}
    </div>
  );
}
