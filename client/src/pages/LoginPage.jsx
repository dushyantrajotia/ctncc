import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  cadetLogin,
  adminLogin,
  coordinatorLogin,
  verifyCadetIdentityForReset,
  resetCadetPassword
} from '../api/api.js';
import { ROLES } from '../constants/roles.js';
import NccLoader from '../components/NccLoader.jsx';

export default function LoginPage() {
  const navigate = useNavigate();
  const { loginCadet, loginAdmin, loginCoordinator } = useAuth();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    username: '',
    password: ''
  });
  const [showPassword, setShowPassword] = useState(false);

  // Forgot password modal state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState('verify'); // 'verify' | 'create' | 'success'
  const [forgotRegNo, setForgotRegNo] = useState('');
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotDob, setForgotDob] = useState('');
  const [forgotResetToken, setForgotResetToken] = useState('');
  const [forgotVerifiedName, setForgotVerifiedName] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotPw, setShowForgotPw] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState('');

  const openForgotModal = () => {
    setForgotRegNo(form.username.trim());
    setForgotStep('verify');
    setForgotEmail('');
    setForgotDob('');
    setForgotResetToken('');
    setForgotVerifiedName('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setShowForgotPw(false);
    setForgotError('');
    setShowForgotModal(true);
  };

  const handleVerifyIdentity = async (e) => {
    e.preventDefault();
    setForgotError('');
    const cleanReg = forgotRegNo.trim();
    const cleanEmail = forgotEmail.trim();
    const cleanDob = forgotDob.trim();

    if (!cleanReg) {
      setForgotError('Please enter your cadet registration number.');
      return;
    }
    if (!cleanEmail) {
      setForgotError('Please enter your registered email address.');
      return;
    }
    if (!cleanDob) {
      setForgotError('Please enter your date of birth.');
      return;
    }

    setForgotLoading(true);
    try {
      const res = await verifyCadetIdentityForReset(cleanReg, cleanEmail, cleanDob);
      setForgotResetToken(res.resetToken || '');
      setForgotVerifiedName(res.cadetName || '');
      setForgotStep('create');
    } catch (err) {
      setForgotError(err.message || 'Verification failed. Please check your details.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setForgotError('');

    const cleanReg = forgotRegNo.trim();

    if (!forgotNewPassword) {
      setForgotError('Please enter your new password.');
      return;
    }
    if (forgotNewPassword.length < 6) {
      setForgotError('New password must be at least 6 characters long.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError('The confirmation password does not match.');
      return;
    }

    setForgotLoading(true);
    try {
      await resetCadetPassword(cleanReg, forgotResetToken, forgotNewPassword);
      setForgotStep('success');
    } catch (err) {
      setForgotError(err.message || 'Failed to reset password.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleProceedToLogin = () => {
    setShowForgotModal(false);
    setForm({
      username: forgotRegNo,
      password: ''
    });
    setError('');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const username = form.username.trim();
      const password = form.password;

      if (!username || !password) {
        setError('Please enter username and password');
        return;
      }

      if (username.toLowerCase() === 'admin') {
        await adminLogin(username, password);
        loginAdmin();
        navigate('/admin');
        return;
      }

      // Check if username indicates a coordinator account
      const lower = username.toLowerCase();
      const isCoord = lower.startsWith('coord') ||
        ['soet', 'sms', 'sossla', 'collegiate', 'sops', 'sol', 'sahs', 'sohmat', 'sodi', 'law', 'engineering'].includes(lower);

      if (isCoord) {
        const coordData = await coordinatorLogin(username, password);
        if (coordData.success) {
          loginCoordinator(coordData.coordinator);
          navigate('/coordinator');
          return;
        }
      }

      // Try cadet login
      try {
        const data = await cadetLogin(username, password);
        if (!data.success) {
          throw new Error('Login failed');
        }

        loginCadet(data.cadet, data.qrDataUrl);
        navigate(`/${ROLES.CADET}/dashboard`);
        return;
      } catch (cadetErr) {
        // Fallback: in case coordinator username didn't match prefix
        try {
          const coordData = await coordinatorLogin(username, password);
          if (coordData.success) {
            loginCoordinator(coordData.coordinator);
            navigate('/coordinator');
            return;
          }
        } catch (_) {}
        throw cadetErr;
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ncc-login-page">
      {loading && <NccLoader fullScreen showRipples size="lg" label="Signing in" />}
      <header className="ncc-topbar">
        <div className="ncc-stripe" aria-hidden="true">
          <span className="ncc-stripe-red" />
          <span className="ncc-stripe-blue" />
          <span className="ncc-stripe-cyan" />
        </div>
        <div className="ncc-topbar-inner">
          <div className="ncc-topbar-left">
            <img
              src="/ncc_emblem_portal.png"
              alt="NCC Logo"
              className="ncc-topbar-logo"
            />
            <span className="ncc-topbar-divider" aria-hidden="true" />
            <div className="ncc-topbar-brand">
              <div className="ncc-brand-hi">
                <span className="ncc-c-red">राष्ट्रीय</span>{' '}
                <span className="ncc-c-cyan">कैडेट</span>{' '}
                <span className="ncc-c-blue">कोर</span>
              </div>
              <div className="ncc-brand-en">
                <span className="ncc-c-red">NATIONAL</span>{' '}
                <span className="ncc-c-cyan">CADET</span>{' '}
                <span className="ncc-c-blue">CORPS</span>
              </div>
            </div>
          </div>

          <div className="ncc-topbar-center">
            <h1 className="ncc-topbar-title">NCC - CT UNIVERSITY</h1>
            <div className="ncc-topbar-subtitle">एकता और अनुशासन</div>
          </div>

          <div className="ncc-topbar-right">
            <img
              src="/ncc_cadets_diversity.png"
              alt="NCC Cadets Diversity"
              className="ncc-diversity-logo"
            />
          </div>
        </div>
      </header>

      <main className="ncc-login-hero">
        <div className="ncc-login-stage">
          <div className="ncc-hero-glass-wrap">
            <div className="ncc-hero-glass">
              <img
                src="/ncc_emblem_portal.png"
                alt="NCC Emblem"
                className="ncc-hero-emblem"
              />
              <h2 className="ncc-hero-hi">राष्ट्रीय कैडेट कोर</h2>
              <div className="ncc-hero-en">NATIONAL CADET CORPS</div>
            </div>
          </div>

          <div className="ncc-login-card">
            <div className="ncc-card-accent" aria-hidden="true" />
            <h2 className="ncc-card-title">LOGIN</h2>
            <p className="ncc-card-subtitle">Access the CT University NCC Portal</p>

            {error && <div className="error-message ncc-login-error">{error}</div>}

            <form onSubmit={handleLogin} className="ncc-login-form">
              <div className="ncc-input-group">
                <label htmlFor="login-username" className="ncc-floating-label">
                  Registration Number
                </label>
                <div className="ncc-input-box">
                  <span className="ncc-input-icon" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
                      <circle cx="12" cy="7" r="4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </span>
                  <input
                    id="login-username"
                    type="text"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="Enter Registration Number"
                    required
                  />
                </div>
              </div>

              <div className="ncc-input-group">
                <label htmlFor="login-password" className="ncc-floating-label">
                  Password
                </label>
                <div className="ncc-input-box">
                  <span className="ncc-input-icon" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M7 11V7a5 5 0 0 1 10 0v4" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Enter Password"
                    required
                  />
                  <button
                    type="button"
                    className="ncc-eye-btn"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                        <path d="M3 3l18 18" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M9.88 9.88a3 3 0 0 0 4.24 4.24" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M10.73 5.08C12.06 4.78 13.5 4.78 14.83 5.08c4.25.97 7.03 4.6 7.03 4.6s-2.78 3.63-7.03 4.6c-1.33.3-2.77.3-4.1 0-4.25-.97-7.03-4.6-7.03-4.6s2.78-3.63 7.03-4.6z" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    ) : (
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                        <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
                        <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <button type="submit" className="ncc-submit-btn" disabled={loading}>
                {loading ? 'SIGNING IN...' : 'SECURE SIGN IN'}
              </button>

              <div className="ncc-card-links">
                <span className="ncc-enroll-hint">
                  New enrollment? Contact NCC Office (B Block, Ground Floor)
                </span>
                <button
                  type="button"
                  className="ncc-forgot-btn"
                  onClick={openForgotModal}
                >
                  Forgot Password?
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>

      {/* Cadet Forgot Password Modal */}
      {showForgotModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal" style={{ maxWidth: '480px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, color: '#1e3a8a', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>🔐</span> Reset Cadet Password
              </h3>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                style={{ background: 'none', border: 'none', fontSize: '1.4rem', cursor: 'pointer', color: '#64748b', padding: '0 4px' }}
                title="Close"
              >
                ✕
              </button>
            </div>

            {forgotError && (
              <div className="error-message" style={{ marginBottom: 14 }}>
                {forgotError}
              </div>
            )}

            {forgotStep === 'verify' && (
              <form onSubmit={handleVerifyIdentity}>
                <p className="modal-subtitle" style={{ fontSize: '0.88rem', marginBottom: 16 }}>
                  Enter your <strong>Registration Number</strong>, <strong>Registered Email</strong>, and <strong>Date of Birth</strong>. If all three match our records, you can set a new password right away.
                </p>

                <div className="form-group" style={{ marginBottom: 14 }}>
                  <label htmlFor="forgot-reg-no">Registration Number</label>
                  <input
                    id="forgot-reg-no"
                    type="text"
                    value={forgotRegNo}
                    onChange={(e) => setForgotRegNo(e.target.value)}
                    placeholder="e.g. 72412209"
                    required
                    autoFocus={!forgotRegNo}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 14 }}>
                  <label htmlFor="forgot-email">Registered Email Address</label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="e.g. cadet@example.com"
                    required
                    autoFocus={Boolean(forgotRegNo)}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 18 }}>
                  <label htmlFor="forgot-dob">Date of Birth</label>
                  <input
                    id="forgot-dob"
                    type="date"
                    value={forgotDob}
                    onChange={(e) => setForgotDob(e.target.value)}
                    max={new Date().toISOString().slice(0, 10)}
                    required
                  />
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setShowForgotModal(false)}
                    disabled={forgotLoading}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn primary"
                    disabled={forgotLoading || !forgotRegNo.trim() || !forgotEmail.trim() || !forgotDob}
                  >
                    {forgotLoading ? 'Verifying...' : 'Verify Details'}
                  </button>
                </div>
              </form>
            )}

            {forgotStep === 'create' && (
              <form onSubmit={handleResetPassword}>
                <div className="forgot-verified-badge">
                  <span>
                    ✓ Verified: <strong>{forgotVerifiedName ? `Cadet ${forgotVerifiedName}` : forgotRegNo.trim()}</strong> ({forgotRegNo.trim()})
                  </span>
                  <button
                    type="button"
                    onClick={() => { setForgotStep('verify'); setForgotResetToken(''); setForgotError(''); }}
                    style={{ background: 'none', border: 'none', color: '#15803d', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600, padding: 0 }}
                  >
                    Change Details
                  </button>
                </div>

                <div className="form-group" style={{ marginBottom: 14 }}>
                  <label htmlFor="forgot-new-pw">New Password</label>
                  <div className="password-field">
                    <input
                      id="forgot-new-pw"
                      type={showForgotPw ? 'text' : 'password'}
                      value={forgotNewPassword}
                      onChange={(e) => setForgotNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      minLength={6}
                      required
                      autoFocus
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowForgotPw((s) => !s)}
                      aria-label={showForgotPw ? 'Hide password' : 'Show password'}
                    >
                      {showForgotPw ? (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M3 3l18 18" stroke="#344054" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="M9.88 9.88a3 3 0 0 0 4.24 4.24" stroke="#344054" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                          <path d="M10.73 5.08C12.06 4.78 13.5 4.78 14.83 5.08c4.25.97 7.03 4.6 7.03 4.6s-2.78 3.63-7.03 4.6c-1.33.3-2.77.3-4.1 0-4.25-.97-7.03-4.6-7.03-4.6s2.78-3.63 7.03-4.6z" stroke="#344054" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      ) : (
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" stroke="#344054" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                          <circle cx="12" cy="12" r="3" stroke="#344054" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 18 }}>
                  <label htmlFor="forgot-confirm-pw">Confirm New Password</label>
                  <input
                    id="forgot-confirm-pw"
                    type={showForgotPw ? 'text' : 'password'}
                    value={forgotConfirmPassword}
                    onChange={(e) => setForgotConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    minLength={6}
                    required
                  />
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn"
                    onClick={() => { setForgotStep('verify'); setForgotResetToken(''); setForgotError(''); }}
                    disabled={forgotLoading}
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="btn primary"
                    disabled={forgotLoading || !forgotNewPassword || !forgotConfirmPassword}
                  >
                    {forgotLoading ? 'Updating Password...' : 'Save New Password'}
                  </button>
                </div>
              </form>
            )}

            {forgotStep === 'success' && (
              <div className="forgot-success-box">
                <div className="forgot-success-icon">✓</div>
                <h3 style={{ margin: '0 0 8px', color: '#0f172a' }}>Password Reset Successful!</h3>
                <p style={{ margin: '0 0 20px', color: '#475569', fontSize: '0.92rem' }}>
                  Your password has been securely updated. You can now log into your cadet portal using your registration number and new password.
                </p>
                <button
                  type="button"
                  className="btn primary"
                  onClick={handleProceedToLogin}
                  style={{ width: '100%', padding: '10px 18px' }}
                >
                  Proceed to Sign In
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
