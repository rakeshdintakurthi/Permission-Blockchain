// src/components/RequestModal.jsx
// Modal shown for a pending access request with Approve and Deny buttons.

import React, { useState } from 'react';
import api from '../utils/api';
import { signGrantPermission } from '../utils/metamask';

export default function RequestModal({ request, onClose, onActionComplete }) {
  const [status,   setStatus]   = useState('idle'); // idle | approving | denying | success | error
  const [message,  setMessage]  = useState('');
  const [txHash,   setTxHash]   = useState('');

  const scopeTags = request.requestedScope
    ? request.requestedScope.split(',').map((s) => s.trim())
    : [];

  // ── Handle Approve ──────────────────────────────────────────────────────
  const handleApprove = async () => {
    setStatus('approving');
    setMessage('');

    try {
      // Step 1: Notify backend to call grantPermission on contract
      const backendRes = await api.post('/api/permissions/grant', {
        requestId: request._id,
      });

      let metaMaskTx = null;

      // Step 2: Also have the USER sign via MetaMask for dual confirmation
      try {
        metaMaskTx = await signGrantPermission(
          request.appAddress,
          request.requestedScope,
          request.requestedDuration || 86400
        );
        setTxHash(metaMaskTx);
      } catch (mmErr) {
        // MetaMask signing is best-effort; the backend already sent the tx
        console.warn('MetaMask signing skipped:', mmErr.message);
      }

      setStatus('success');
      setMessage(`Permission granted! ${backendRes.data.txHash ? `Tx: ${backendRes.data.txHash.slice(0, 10)}…` : ''}`);

      setTimeout(() => {
        onClose();
        onActionComplete();
      }, 2000);
    } catch (err) {
      setStatus('error');
      setMessage(err.response?.data?.error || err.message || 'Failed to grant permission.');
    }
  };

  // ── Handle Deny ─────────────────────────────────────────────────────────
  const handleDeny = async () => {
    setStatus('denying');
    setMessage('');

    try {
      await api.post('/api/permissions/deny', { requestId: request._id });
      setStatus('success');
      setMessage('Access request denied.');

      setTimeout(() => {
        onClose();
        onActionComplete();
      }, 1500);
    } catch (err) {
      setStatus('error');
      setMessage(err.response?.data?.error || 'Failed to deny request.');
    }
  };

  const isLoading = status === 'approving' || status === 'denying';

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal fade-in" role="dialog" aria-modal="true">
        {/* Header */}
        <div className="modal-header">
          <h2 className="modal-title">Access Request</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        {/* App info */}
        <div className="modal-body">
          <div className="req-app-row">
            <div className="req-app-avatar">{request.appName?.[0]?.toUpperCase() || '?'}</div>
            <div>
              <div className="req-app-name">{request.appName}</div>
              <div className="address" style={{ fontSize: '0.72rem', marginTop: 2 }}>
                {request.appAddress}
              </div>
            </div>
          </div>

          {/* Requested scope */}
          <div className="modal-section">
            <div className="modal-label">Requesting access to:</div>
            <div className="scope-tags" style={{ marginTop: '0.5rem' }}>
              {scopeTags.map((tag) => (
                <span key={tag} className="scope-tag">{tag}</span>
              ))}
            </div>
          </div>

          {/* Duration */}
          <div className="modal-section">
            <div className="modal-label">Duration:</div>
            <div className="modal-value">
              {request.requestedDuration
                ? request.requestedDuration >= 86400
                  ? `${Math.floor(request.requestedDuration / 86400)} day(s)`
                  : `${Math.floor(request.requestedDuration / 3600)} hour(s)`
                : 'Permanent'}
            </div>
          </div>

          {/* Reason */}
          {request.reason && (
            <div className="modal-section">
              <div className="modal-label">Reason:</div>
              <div className="modal-reason">"{request.reason}"</div>
            </div>
          )}

          {/* Info notice */}
          <div className="alert alert-info" style={{ marginTop: '1rem' }}>
            <span>🔐</span>
            <span>
              Approving will record this permission on the blockchain and trigger a MetaMask
              signing request. You can revoke access at any time.
            </span>
          </div>

          {/* Status message */}
          {message && (
            <div className={`alert ${status === 'error' ? 'alert-error' : 'alert-success'}`} style={{ marginTop: '0.75rem' }}>
              <span>{status === 'error' ? '❌' : '✅'}</span>
              <span>{message}</span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="modal-footer">
          <button
            className="btn btn-secondary"
            onClick={onClose}
            disabled={isLoading}
            id="btn-modal-cancel"
          >
            Cancel
          </button>
          <button
            className="btn btn-danger"
            onClick={handleDeny}
            disabled={isLoading}
            id="btn-modal-deny"
          >
            {status === 'denying' ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Denying…</> : '✕ Deny'}
          </button>
          <button
            className="btn btn-primary"
            onClick={handleApprove}
            disabled={isLoading}
            id="btn-modal-approve"
          >
            {status === 'approving' ? <><span className="spinner" style={{ width: 14, height: 14 }} /> Approving…</> : '✓ Approve'}
          </button>
        </div>
      </div>

      <style>{`
        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0,0,0,0.7);
          backdrop-filter: blur(4px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 200;
          padding: 1rem;
        }
        .modal {
          background: var(--color-surface);
          border: 1px solid var(--color-border-hover);
          border-radius: var(--radius-xl);
          width: 100%;
          max-width: 500px;
          box-shadow: var(--shadow-lg), var(--shadow-glow);
          overflow: hidden;
        }
        .modal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 1.5rem 1.5rem 0;
        }
        .modal-title { font-size: 1.25rem; font-weight: 700; }
        .modal-close {
          background: none;
          border: none;
          color: var(--color-text-muted);
          font-size: 1.1rem;
          padding: 0.25rem;
          border-radius: var(--radius-sm);
          transition: color var(--transition-fast);
        }
        .modal-close:hover { color: var(--color-text); }

        .modal-body { padding: 1.25rem 1.5rem; }
        .req-app-row { display: flex; align-items: center; gap: 0.875rem; margin-bottom: 1.25rem; }
        .req-app-avatar {
          width: 52px; height: 52px;
          border-radius: var(--radius-md);
          background: var(--gradient-brand);
          display: flex; align-items: center; justify-content: center;
          font-size: 1.4rem; font-weight: 700; color: white; flex-shrink: 0;
        }
        .req-app-name { font-size: 1.1rem; font-weight: 700; }

        .modal-section { margin-top: 1rem; }
        .modal-label { font-size: 0.8rem; color: var(--color-text-muted); font-weight: 500; text-transform: uppercase; letter-spacing: 0.05em; }
        .modal-value { font-size: 0.9rem; color: var(--color-text); margin-top: 0.25rem; font-weight: 500; }
        .modal-reason {
          font-size: 0.875rem;
          color: var(--color-text-muted);
          margin-top: 0.25rem;
          font-style: italic;
          padding: 0.625rem;
          background: var(--color-surface-2);
          border-radius: var(--radius-sm);
          border-left: 3px solid var(--color-primary);
        }

        .modal-footer {
          padding: 1rem 1.5rem 1.5rem;
          display: flex;
          gap: 0.75rem;
          justify-content: flex-end;
          border-top: 1px solid var(--color-border);
        }
      `}</style>
    </div>
  );
}
