// src/pages/Register.jsx

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { connectWallet, isMetaMaskInstalled } from '../utils/metamask';

export default function Register({ onLogin }) {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    walletAddress: '',
  });
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(false);
  const [walletLoading, setWalletLoading] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  // Auto-fill wallet address by connecting MetaMask
  const handleAutoFillWallet = async () => {
    setWalletLoading(true);
    try {
      const { address } = await connectWallet();
      setForm((prev) => ({ ...prev, walletAddress: address }));
    } catch (err) {
      setError(err.message);
    } finally {
      setWalletLoading(false);
    }
  };

  const validate = () => {
    if (!form.username.trim()) return 'Username is required.';
    if (form.username.length < 3) return 'Username must be at least 3 characters.';
    if (!form.email.trim()) return 'Email is required.';
    if (!/\S+@\S+\.\S+/.test(form.email)) return 'Please enter a valid email.';
    if (!form.password) return 'Password is required.';
    if (form.password.length < 6) return 'Password must be at least 6 characters.';
    if (form.password !== form.confirmPassword) return 'Passwords do not match.';
    if (form.walletAddress && !/^0x[a-fA-F0-9]{40}$/.test(form.walletAddress)) {
      return 'Invalid Ethereum wallet address format.';
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationError = validate();
    if (validationError) { setError(validationError); return; }

    setLoading(true);
    try {
      const res = await api.post('/api/auth/register', {
        username: form.username.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        walletAddress: form.walletAddress || undefined,
      });

      const { token, user } = res.data;
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
      onLogin(user);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>⛓️</div>
          <h1 className="text-gradient">ConsentChain</h1>
          <p>Create your sovereign data account</p>
        </div>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.25rem' }}>
            Create account
          </h2>
          <p style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)', marginBottom: '0.5rem' }}>
            Own your data. Control who accesses it.
          </p>

          {error && (
            <div className="alert alert-error">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="reg-username">Username</label>
            <input
              id="reg-username"
              name="username"
              type="text"
              placeholder="satoshi"
              className="form-control"
              value={form.username}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="reg-email">Email address</label>
            <input
              id="reg-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="form-control"
              value={form.email}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="reg-password">Password</label>
            <input
              id="reg-password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 6 characters"
              className="form-control"
              value={form.password}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="reg-confirm-password">Confirm Password</label>
            <input
              id="reg-confirm-password"
              name="confirmPassword"
              type="password"
              placeholder="Repeat your password"
              className="form-control"
              value={form.confirmPassword}
              onChange={handleChange}
              required
            />
          </div>

          {/* Wallet address — optional with MetaMask auto-fill */}
          <div className="form-group">
            <label htmlFor="reg-wallet">
              Ethereum Wallet Address
              <span style={{ fontWeight: 400, color: 'var(--color-text-faint)', marginLeft: '0.375rem' }}>
                (optional — required for blockchain consent)
              </span>
            </label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                id="reg-wallet"
                name="walletAddress"
                type="text"
                placeholder="0x..."
                className="form-control"
                value={form.walletAddress}
                onChange={handleChange}
                style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
              />
              {isMetaMaskInstalled() && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleAutoFillWallet}
                  disabled={walletLoading}
                  title="Auto-fill from MetaMask"
                  style={{ flexShrink: 0 }}
                >
                  {walletLoading ? '…' : '🦊'}
                </button>
              )}
            </div>
            {!isMetaMaskInstalled() && (
              <p style={{ fontSize: '0.75rem', color: 'var(--color-text-faint)', marginTop: '0.25rem' }}>
                Install{' '}
                <a href="https://metamask.io" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-accent)' }}>
                  MetaMask
                </a>{' '}
                to auto-fill your wallet.
              </p>
            )}
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={loading}
            id="btn-register-submit"
            style={{ width: '100%', marginTop: '0.5rem' }}
          >
            {loading ? (
              <><span className="spinner" style={{ borderTopColor: '#fff' }} /> Creating account…</>
            ) : (
              'Create Account'
            )}
          </button>
        </form>

        <div className="auth-footer">
          Already have an account?{' '}
          <Link to="/login">Sign in</Link>
        </div>
      </div>
    </div>
  );
}
