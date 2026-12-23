import React, { useEffect, useState } from 'react';
import {
  fetchSemesterPromotionStatus,
  changeAdminPassword,
  fetchSessions,
  apiUrl,
} from '../../api/api.js';
import CredentialManagement from './CredentialManagement.jsx';

export default function SystemConfig() {
  const [activeTab, setActiveTab] = useState('general');
  const [promoStatus, setPromoStatus] = useState(null);
  const [promoError, setPromoError] = useState('');
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState('');
  const [currentSessionId, setCurrentSessionId] = useState('');
  const [currentClassCount, setCurrentClassCount] = useState(0);
  const [sessionOptions, setSessionOptions] = useState([]);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwFeedback, setPwFeedback] = useState({ type: '', text: '' });

  const loadSystemData = async (isMounted = () => true) => {
    try {
      setLoading(true);
      setPromoError('');
      const [promoRes, sessionsRes] = await Promise.all([
        fetchSemesterPromotionStatus().catch((err) => {
          if (isMounted()) setPromoError(err.message || 'Could not load promotion schedule');
          return null;
        }),
        fetchSessions().catch(() => null),
      ]);
      if (!isMounted()) return;
      if (promoRes) setPromoStatus(promoRes);
      if (sessionsRes) {
        const curr = sessionsRes.currentSession || '2026-27';
        setCurrentSessionId(curr);
        setCurrentClassCount(Number(sessionsRes.currentClassCount || 0));
        setSessionOptions(Array.isArray(sessionsRes.sessions) ? sessionsRes.sessions : []);
        setSession((prev) => prev || curr);
      } else {
        setSession((prev) => prev || '2026-27');
      }
    } finally {
      if (isMounted()) setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    loadSystemData(() => active);
    return () => {
      active = false;
    };
  }, []);

  const handleChangeAdminPassword = async (e) => {
    e.preventDefault();
    setPwFeedback({ type: '', text: '' });

    if (!currentPassword || !newPassword) {
      setPwFeedback({ type: 'error', text: 'Current and new passwords are required.' });
      return;
    }
    if (newPassword.length < 6) {
      setPwFeedback({ type: 'error', text: 'New password must be at least 6 characters long.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }

    setPwSaving(true);
    try {
      const res = await changeAdminPassword(currentPassword, newPassword);
      setPwFeedback({ type: 'success', text: res.message || 'Admin password updated successfully.' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwFeedback({ type: 'error', text: err.message || 'Failed to update admin password.' });
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="system-config">
      <div className="page-header-row">
        <h2>System Configuration</h2>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        <button
          type="button"
          className={`btn ${activeTab === 'general' ? 'primary' : 'secondary'}`}
          onClick={() => setActiveTab('general')}
        >
          ⚙️ General &amp; Security
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'credentials' ? 'primary' : 'secondary'}`}
          onClick={() => setActiveTab('credentials')}
        >
          🔑 Credentials
        </button>
      </div>

      {activeTab === 'credentials' ? (
        <CredentialManagement embedded />
      ) : (
        <>
          <div
            className="card"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
              marginBottom: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 700, color: '#14243b', fontSize: '0.95rem' }}>Academic Session:</span>
              <select
                value={session}
                onChange={(e) => setSession(e.target.value)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: '1.5px solid #143f6b',
                  fontWeight: 600,
                  color: '#143f6b',
                  backgroundColor: '#f0f6fb',
                  cursor: 'pointer',
                }}
              >
                {(sessionOptions.length > 0 ? sessionOptions : [
                  { id: currentSessionId || session || '2026-27', label: `Session ${currentSessionId || session || '2026-27'} (Current)`, isCurrent: true },
                  { id: '2025-26', label: 'Session 2025-26 (38 Classes Archive)', isCurrent: false },
                ]).map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <span
                style={{
                  fontSize: '0.8rem',
                  padding: '3px 8px',
                  borderRadius: 12,
                  backgroundColor: session === (currentSessionId || session) ? '#dcfce7' : '#fef3c7',
                  color: session === (currentSessionId || session) ? '#166534' : '#92400e',
                  fontWeight: 600,
                }}
              >
                {session === (currentSessionId || session)
                  ? `● Current Active Session (${currentClassCount} Classes)`
                  : '📂 Historical Archive (38 Classes)'}
              </span>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn small secondary"
                onClick={() => loadSystemData()}
                disabled={loading}
              >
                ↻ Refresh
              </button>
              <a
                href={apiUrl('/api/admin/download-archive-2025-26')}
                className="btn small"
                style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                download
              >
                📥 Download 2025-26 Excel Archive
              </a>
            </div>
          </div>

          <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Automatic Cadet Semester &amp; NCC Year Promotion</h3>
        <p style={{ marginTop: 0, color: '#475569', fontSize: '0.92rem' }}>
          <strong>Semester:</strong> Cadets with numeric semesters (<code>1st</code>–<code>9th</code>) advance by one semester once per cycle on <strong>January 1</strong> (H1) and <strong>July 1</strong> (H2) IST; non-numeric entries like <code>NA</code> remain unchanged.
          <br />
          <strong>NCC Year (<code>year_in_ncc</code>):</strong> On <strong>July 1</strong> (H2) IST each year, cadets promote <code>1st → 2nd</code>, <code>2nd → 3rd</code>, and <code>3rd → Passed Out</code>.
          <br />
          <strong>Continuing Attendance History:</strong> Before each July promotion, attendance percentages are retained only for continuing cadets (<code>1st → 2nd</code> as 1st Yr Att, <code>2nd → 3rd</code> as 2nd Yr Att); passed-out 3rd years are excluded and new 1st-year enrollments stay blank.
        </p>

        {loading && <div className="text-muted">Checking promotion schedule...</div>}
        {promoError && <div className="error">{promoError}</div>}

        {!loading && promoStatus && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 12, marginBottom: 14 }}>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 14px' }}>
                <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Current Term (IST)</div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>{promoStatus.currentTermKey}</div>
              </div>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 14px' }}>
                <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Next Semester Auto-Update</div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1f5eff' }}>{promoStatus.nextPromotionDate}</div>
              </div>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 14px' }}>
                <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Next NCC Year Auto-Update</div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f766e' }}>{promoStatus.nextYearPromotionDate}</div>
              </div>
              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '10px 14px' }}>
                <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>Baseline Term</div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>{promoStatus.baselineTermKey}</div>
              </div>
            </div>

            {promoStatus.history && promoStatus.history.length > 0 ? (
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                  Completed Auto-Promotions
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, color: '#475569', fontSize: '0.86rem' }}>
                  {promoStatus.history.map((item) => (
                    <li key={item.id} style={{ marginBottom: 4 }}>
                      <strong>{item.target_reg_no}</strong> ({item.action === 'auto_year_promotion' ? 'NCC Year' : item.action === 'continuing_attendance_snapshot' ? 'Attendance Snapshot' : 'Semester'}): {item.details}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div style={{ fontSize: '0.86rem', color: '#64748b' }}>
                No auto-promotions executed yet since baseline ({promoStatus.baselineTermKey}). First semester update: <strong>{promoStatus.nextPromotionDate}</strong>; first NCC year update: <strong>{promoStatus.nextYearPromotionDate}</strong>.
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>System Health &amp; Environment Diagnostics</h3>
        {loading && <div className="text-muted">Checking server health...</div>}
        {!loading && promoStatus?.health && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
            {[
              {
                label: 'Database Connection',
                ok: promoStatus.health.databaseConnected,
                yes: 'Connected',
                no: 'Disconnected',
              },
              {
                label: 'Email Service (SMTP)',
                ok: promoStatus.health.smtpConfigured,
                yes: promoStatus.health.smtpUser ? `Ready (${promoStatus.health.smtpUser})` : 'Configured',
                no: 'Missing SMTP_USER / SMTP_PASS',
              },
              {
                label: 'Credential Delete Access',
                ok: promoStatus.health.serviceRoleConfigured,
                yes: 'Service Role Active',
                no: 'Anon Key (Check RLS Policy)',
              },
              {
                label: 'Active Academic Session',
                ok: true,
                yes: promoStatus.health.currentSession,
                no: '-',
              },
            ].map(item => (
              <div
                key={item.label}
                style={{
                  background: item.ok ? '#f0fdf4' : '#fef2f2',
                  border: `1px solid ${item.ok ? '#bbf7d0' : '#fecaca'}`,
                  borderRadius: 10,
                  padding: '10px 14px',
                }}
              >
                <div style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>{item.label}</div>
                <div style={{ fontSize: '0.94rem', fontWeight: 700, color: item.ok ? '#15803d' : '#b91c1c', marginTop: 3 }}>
                  {item.ok ? `● ${item.yes}` : `● ${item.no}`}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card" style={{ marginBottom: 16, maxWidth: 540 }}>
        <h3 style={{ marginTop: 0 }}>Admin Handover &amp; Password Rotation</h3>
        <p style={{ marginTop: 0, color: '#475569', fontSize: '0.9rem' }}>
          Change the <code>admin</code> login password directly for handover to the next SUO / ANO without editing server code.
        </p>

        {pwFeedback.text && (
          <div
            className={pwFeedback.type === 'error' ? 'error-message' : 'success-message'}
            style={{
              marginBottom: 12,
              padding: '10px 12px',
              borderRadius: 8,
              background: pwFeedback.type === 'error' ? '#fef2f2' : '#f0fdf4',
              border: `1px solid ${pwFeedback.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
              color: pwFeedback.type === 'error' ? '#b91c1c' : '#166534',
              fontSize: '0.88rem',
              fontWeight: 600,
            }}
          >
            {pwFeedback.text}
          </div>
        )}

        <form onSubmit={handleChangeAdminPassword}>
          <div className="form-group">
            <label>Current Admin Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current admin password"
              required
            />
          </div>
          <div className="form-group">
            <label>New Admin Password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              minLength={6}
              required
            />
          </div>
          <div className="form-group">
            <label>Confirm New Admin Password</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new admin password"
              minLength={6}
              required
            />
          </div>
          <button type="submit" className="btn primary" disabled={pwSaving}>
            {pwSaving ? 'Updating...' : 'Update Admin Password'}
          </button>
        </form>
      </div>

      <div className="danger-zone">
        <h3>Danger Zone</h3>
        <p className="warning-text" style={{ margin: 0 }}>
          Dangerous actions are intentionally disabled here until dedicated backend safeguards are implemented.
        </p>
      </div>
        </>
      )}
    </div>
  );
}
