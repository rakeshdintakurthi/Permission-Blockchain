// src/components/NavBar.jsx

import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  connectWallet,
  isMetaMaskInstalled,
  getConnectedAddress,
  subscribeToAccountChanges,
} from '../utils/metamask';
import api from '../utils/api';

// Shorten Ethereum address for display: 0x1234...abcd
const shortAddress = (addr) =>
  addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : '';

export default function NavBar({ user, onLogout }) {
  const location = useLocation();
  const navigate  = useNavigate();

  const [walletAddress, setWalletAddress] = useState(null);
  const [walletStatus, setWalletStatus]   = useState('idle'); // idle | connecting | connected | error
  const [mmInstalled, setMmInstalled]     = useState(true);

  // Check MetaMask on mount
  useEffect(() => {
    setMmInstalled(isMetaMaskInstalled());

    // Restore previously connected address (without reprompting)
    getConnectedAddress().then((addr) => {
      if (addr) setWalletAddress(addr);
    });

    // Listen for account switches in MetaMask
    const unsub = subscribeToAccountChanges((addr) => {
      setWalletAddress(addr);
    });

    return unsub;
  }, []);

  const handleConnectWallet = async () => {
    setWalletStatus('connecting');
    try {
      const { address } = await connectWallet();
      setWalletAddress(address.toLowerCase());
      setWalletStatus('connected');

      // Sync the wallet address to the backend user profile
      if (user) {
        await api.patch('/api/auth/wallet', { walletAddress: address });
      }
    } catch (err) {
      console.error('Wallet connect error:', err);
      setWalletStatus('error');
    }
  };

  const handleLogout = () => {
    onLogout();
    navigate('/login');
  };

  const isActive = (path) => location.pathname === path;

  // Hide nav on auth pages
  if (['/login', '/register'].includes(location.pathname)) return null;

  return (
    <nav className="navbar">
      <div className="navbar-inner page-container">
        {/* Logo */}
        <Link to="/dashboard" className="navbar-brand">
          <span className="brand-icon">⛓️</span>
          <span className="text-gradient">ConsentChain</span>
        </Link>

        {/* Navigation links */}
        <div className="navbar-links">
          <Link
            to="/dashboard"
            className={`nav-link ${isActive('/dashboard') ? 'nav-link--active' : ''}`}
          >
            Dashboard
          </Link>
          <Link
            to="/audit-log"
            className={`nav-link ${isActive('/audit-log') ? 'nav-link--active' : ''}`}
          >
            Audit Log
          </Link>
        </div>

        {/* Right side: wallet + logout */}
        <div className="navbar-actions">
          {/* Wallet connection */}
          {!mmInstalled ? (
            <a
              href="https://metamask.io"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary btn-sm"
            >
              Install MetaMask
            </a>
          ) : walletAddress ? (
            <div className="wallet-pill">
              <span className="wallet-dot" />
              <span className="address">{shortAddress(walletAddress)}</span>
            </div>
          ) : (
            <button
              className="btn btn-secondary btn-sm"
              onClick={handleConnectWallet}
              disabled={walletStatus === 'connecting'}
              id="btn-connect-wallet"
            >
              {walletStatus === 'connecting' ? (
                <><span className="spinner" style={{ width: 14, height: 14 }} /> Connecting…</>
              ) : (
                '🦊 Connect Wallet'
              )}
            </button>
          )}

          {/* User info & logout */}
          {user && (
            <>
              <span className="navbar-username">{user.username}</span>
              <button
                className="btn btn-secondary btn-sm"
                onClick={handleLogout}
                id="btn-logout"
              >
                Sign Out
              </button>
            </>
          )}
        </div>
      </div>

      <style>{`
        .navbar {
          position: fixed;
          top: 0; left: 0; right: 0;
          z-index: 100;
          background: rgba(10,15,30,0.85);
          backdrop-filter: blur(16px);
          border-bottom: 1px solid var(--color-border);
        }
        .navbar-inner {
          display: flex;
          align-items: center;
          gap: 1.5rem;
          height: 64px;
        }
        .navbar-brand {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          font-size: 1.2rem;
          font-weight: 800;
          letter-spacing: -0.02em;
          flex-shrink: 0;
        }
        .brand-icon { font-size: 1.4rem; }
        .navbar-links {
          display: flex;
          align-items: center;
          gap: 0.25rem;
          flex: 1;
        }
        .nav-link {
          padding: 0.45rem 0.9rem;
          border-radius: var(--radius-md);
          font-size: 0.875rem;
          font-weight: 500;
          color: var(--color-text-muted);
          transition: all var(--transition-fast);
        }
        .nav-link:hover { color: var(--color-text); background: var(--color-surface-2); }
        .nav-link--active { color: var(--color-text); background: var(--color-surface-2); }
        .navbar-actions {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          flex-shrink: 0;
        }
        .wallet-pill {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.35rem 0.75rem;
          background: rgba(16,185,129,0.1);
          border: 1px solid rgba(16,185,129,0.25);
          border-radius: var(--radius-full);
        }
        .wallet-dot {
          width: 8px; height: 8px;
          border-radius: 50%;
          background: var(--color-success);
          box-shadow: 0 0 6px var(--color-success);
          animation: pulse 2s infinite;
        }
        .navbar-username {
          font-size: 0.875rem;
          color: var(--color-text-muted);
          font-weight: 500;
        }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.5} }
      `}</style>
    </nav>
  );
}
