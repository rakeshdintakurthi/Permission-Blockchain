// src/pages/Login.jsx

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { connectWallet, isMetaMaskInstalled } from '../utils/metamask';

export default function Login({ onLogin }) {
  const navigate = useNavigate();

  const [form,    setForm]    = useState({ email: '', password: '' });
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Basic client-side validation
    if (!form.email || !form.password) {
      setError('Please enter your email and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/api/auth/login', {
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });

      const { token, user } = res.data;

      // Persist auth state
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));

      // Lift state up to App.js
      onLogin(user);

      // Attempt MetaMask connection after login (non-blocking)
      if (isMetaMaskInstalled()) {
        try {
          const { address } = await connectWallet();
          // Sync wallet to backend
          await api.patch('/api/auth/wallet', { walletAddress: address });
        } catch {
          // Non-fatal — user can connect later
        }
      }

      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        {/* Logo */}
        <div className="auth-logo">
          <div style={{ fontSize: '3rem', marginBottom: '0.5rem' }}>⛓️</div>
          <h1 className="text-gradient">ConsentChain</h1>
          <p>Decentralized Data Consent Platform</p>
        </div>

        {/* Form */}
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '0.25rem' }}>
            Welcome back
          </h2>
          <p style={{ fontSize: '0.875rem', color: 'var(--color-text-muted)', marginBottom: '0.5rem' }}>
            Sign in to manage your data consent
          </p>

          {error && (
            <div className="alert alert-error">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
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
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              className="form-control"
              value={form.password}
              onChange={handleChange}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={loading}
            id="btn-login-submit"
            style={{ width: '100%', marginTop: '0.5rem' }}
          >
            {loading ? (
              <><span className="spinner" style={{ borderTopColor: '#fff' }} /> Signing in…</>
            ) : (
              'Sign In'
            )}
          </button>

          {/* MetaMask notice */}
          {!isMetaMaskInstalled() && (
            <div className="alert alert-warning">
              <span>🦊</span>
              <span>
                MetaMask is not detected.{' '}
                <a
                  href="https://metamask.io"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--color-warning)', textDecoration: 'underline' }}
                >
                  Install it
                </a>{' '}
                to interact with the blockchain.
              </span>
            </div>
          )}
        </form>

        <div className="auth-footer">
          Don't have an account?{' '}
          <Link to="/register">Create one free</Link>
        </div>
      </div>
    </div>
  );
}
