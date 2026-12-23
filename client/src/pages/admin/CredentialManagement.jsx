import React, { useState, useEffect } from 'react';
import {
  fetchCredentialEmailList,
  sendTestCredentialEmail,
  sendBatchCredentialEmails,
  updateCadetEmail,
  fetchCoordinatorAccounts,
  resetCoordinatorPassword
} from '../../api/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import NccLoader from '../../components/NccLoader.jsx';

export default function CredentialManagement({ embedded = false }) {
  const { toast, confirmDialog } = useToast();

  // Coordinator state
  const [coordinators, setCoordinators] = useState([]);
  const [loadingCoordinators, setLoadingCoordinators] = useState(true);
  const [error, setError] = useState('');
  const [showCoordResetModal, setShowCoordResetModal] = useState(false);
  const [selectedCoord, setSelectedCoord] = useState(null);
  const [coordNewPassword, setCoordNewPassword] = useState('');
  const [copiedKey, setCopiedKey] = useState(null);

  // Email Credentials Modal State
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailListLoading, setEmailListLoading] = useState(false);
  const [emailCadets, setEmailCadets] = useState([]);
  const [selectedEmailRegNos, setSelectedEmailRegNos] = useState(new Set());
  const [emailSearch, setEmailSearch] = useState('');
  const [emailActiveTab, setEmailActiveTab] = useState('recipients'); // 'recipients' | 'setup' | 'preview'
  const [showPlainPasswords, setShowPlainPasswords] = useState(false);
  const [editingEmailRegNo, setEditingEmailRegNo] = useState(null);
  const [tempEditEmail, setTempEditEmail] = useState('');

  // SMTP Configuration
  const [smtpConfig, setSmtpConfig] = useState({
    service: 'gmail',
    user: '',
    pass: '',
    from: '',
    host: '',
    port: '587',
  });
  const [smtpStatusInfo, setSmtpStatusInfo] = useState({ configured: false, user: '', service: 'gmail' });

  // Test Email
  const [testEmailAddress, setTestEmailAddress] = useState('');
  const [testEmailStatus, setTestEmailStatus] = useState({ state: 'idle', message: '' });

  // Batch Sending
  const [batchSendStatus, setBatchSendStatus] = useState({
    state: 'idle', // 'idle' | 'sending' | 'done' | 'error'
    total: 0,
    sent: 0,
    failed: 0,
    results: [],
    error: '',
  });

  const [customSubject, setCustomSubject] = useState('CT University NCC Portal - Your Login Credentials');
  const [customNote, setCustomNote] = useState('');

  const loadCoordinators = async () => {
    try {
      setLoadingCoordinators(true);
      setError('');
      const res = await fetchCoordinatorAccounts();
      setCoordinators(res?.coordinators || []);
    } catch (err) {
      console.error('Failed to load coordinators:', err);
      setError(err.message || 'Failed to load coordinator accounts');
    } finally {
      setLoadingCoordinators(false);
    }
  };

  useEffect(() => {
    loadCoordinators();
  }, []);

  const handleResetCoordPassword = async () => {
    if (!selectedCoord || !coordNewPassword.trim()) {
      toast.error('Please enter a new password');
      return;
    }
    try {
      await resetCoordinatorPassword(selectedCoord.username, coordNewPassword.trim());
      toast.success(`Password successfully updated for ${selectedCoord.username}`);
      setShowCoordResetModal(false);
      setCoordNewPassword('');
      loadCoordinators();
    } catch (err) {
      toast.error('Error updating password: ' + err.message);
    }
  };

  const copyToClipboard = (text, key) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const downloadCoordCSV = () => {
    const headers = ['School / Department', 'Short Code', 'Username', 'Initial Password', 'Cadets Count', 'Exact School Filter'];
    const rows = coordinators.map(c => [
      `"${(c.department || '').replace(/"/g, '""')}"`,
      c.shortCode,
      c.username,
      c.defaultPassword,
      c.cadetCount || 0,
      `"${(c.school || '').replace(/"/g, '""')}"`
    ]);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `coordinator_credentials_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Email Modal Handlers
  const openEmailModal = async () => {
    setShowEmailModal(true);
    setEmailListLoading(true);
    setBatchSendStatus({ state: 'idle', total: 0, sent: 0, failed: 0, results: [], error: '' });
    setTestEmailStatus({ state: 'idle', message: '' });

    try {
      const res = await fetchCredentialEmailList();
      if (res.success && Array.isArray(res.cadets)) {
        setEmailCadets(res.cadets);
        setSelectedEmailRegNos(new Set(res.cadets.map(c => c.reg_no)));

        if (res.smtpStatus) {
          setSmtpStatusInfo(res.smtpStatus);
          setSmtpConfig(prev => ({
            ...prev,
            service: res.smtpStatus.service || 'gmail',
            user: res.smtpStatus.user || prev.user || '',
            from: res.smtpStatus.from || prev.from || '',
          }));
          if (res.smtpStatus.user && !testEmailAddress) {
            setTestEmailAddress(res.smtpStatus.user);
          }
        }
      }
    } catch (err) {
      toast.error('Failed to load credential email list: ' + err.message);
    } finally {
      setEmailListLoading(false);
    }
  };

  const toggleSelectCadet = (regNo) => {
    setSelectedEmailRegNos(prev => {
      const next = new Set(prev);
      if (next.has(regNo)) {
        next.delete(regNo);
      } else {
        next.add(regNo);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedEmailRegNos(new Set(emailCadets.map(c => c.reg_no)));
  };

  const handleDeselectAll = () => {
    setSelectedEmailRegNos(new Set());
  };

  const startEditEmail = (cadet) => {
    setEditingEmailRegNo(cadet.reg_no);
    setTempEditEmail(cadet.email || '');
  };

  const saveEditedEmail = async (regNo) => {
    try {
      await updateCadetEmail(regNo, tempEditEmail);
      setEmailCadets(prev => prev.map(c => {
        if (c.reg_no === regNo) {
          const isValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tempEditEmail.trim());
          return { ...c, email: tempEditEmail.trim(), isValidEmail: isValid };
        }
        return c;
      }));
      setEditingEmailRegNo(null);
    } catch (err) {
      toast.error('Failed to update email: ' + err.message);
    }
  };

  const handleSendTestEmail = async () => {
    if (!testEmailAddress || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmailAddress.trim())) {
      setTestEmailStatus({ state: 'error', message: 'Please enter a valid test recipient email address.' });
      return;
    }

    setTestEmailStatus({ state: 'sending', message: 'Sending test email...' });
    try {
      const res = await sendTestCredentialEmail({
        testEmail: testEmailAddress.trim(),
        smtpConfig,
      });
      setTestEmailStatus({ state: 'success', message: res.message || 'Test email sent successfully!' });
    } catch (err) {
      setTestEmailStatus({ state: 'error', message: err.message || 'Failed to send test email.' });
    }
  };

  const handleSendBatchEmails = async () => {
    const recipientsToSend = emailCadets.filter(c => selectedEmailRegNos.has(c.reg_no));
    if (recipientsToSend.length === 0) {
      toast.error('Please select at least one cadet to email.');
      return;
    }

    const missingEmailCount = recipientsToSend.filter(c => !c.isValidEmail).length;
    if (missingEmailCount > 0) {
      const proceed = await confirmDialog({
        title: 'Skip Invalid Emails?',
        message: `${missingEmailCount} of the selected cadets have invalid or missing email addresses and will be skipped. Do you want to continue?`,
        confirmText: 'Continue',
      });
      if (!proceed) return;
    }

    const ready = await confirmDialog({
      title: 'Send Credential Emails',
      message: `Send login credential emails to ${recipientsToSend.length} cadets now?`,
      confirmText: 'Send Emails',
    });
    if (!ready) return;

    setBatchSendStatus({
      state: 'sending',
      total: recipientsToSend.length,
      sent: 0,
      failed: 0,
      results: [],
      error: '',
    });

    try {
      const res = await sendBatchCredentialEmails({
        recipients: recipientsToSend,
        smtpConfig,
        customSubject,
        customNote,
      });

      setBatchSendStatus({
        state: 'done',
        total: res.total,
        sent: res.sent,
        failed: res.failed,
        results: res.results || [],
        error: '',
      });
    } catch (err) {
      setBatchSendStatus(prev => ({
        ...prev,
        state: 'error',
        error: err.message || 'Failed to send batch emails.',
      }));
    }
  };

  const filteredEmailCadets = emailCadets.filter(c => {
    if (!emailSearch) return true;
    const q = emailSearch.toLowerCase();
    return (
      c.reg_no.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.course || '').toLowerCase().includes(q)
    );
  });

  const previewSampleCadet = emailCadets[0] || {
    name: 'Sample Cadet',
    reg_no: '72521052',
    password: 'SamplePassword#123',
  };

  return (
    <div className="credential-management">
      <div className="page-header-row">
        {embedded ? <h3>Credential Management</h3> : <h2>Credential Management</h2>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            className="btn primary"
            onClick={openEmailModal}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="4" width="20" height="16" rx="2"></rect>
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path>
            </svg>
            Send Credentials via Email
          </button>
          <button
            className="btn primary"
            onClick={downloadCoordCSV}
            disabled={loadingCoordinators || coordinators.length === 0}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: '#047857' }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Download Coordinator CSV
          </button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="card" style={{ padding: 20, borderRadius: 12 }}>
        <div
          style={{
            padding: '12px 16px',
            background: '#eff6ff',
            border: '1px solid #bfdbfe',
            borderRadius: 8,
            marginBottom: 16,
            color: '#1e3a8a',
            fontSize: '0.9rem',
          }}
        >
          <strong>ℹ️ Department Coordinator Accounts:</strong> Each school coordinator can sign in from the main login screen using their assigned credentials. Once logged in, they can view, sort (by year in NCC), filter, dial phone numbers, and export their department&apos;s cadets.
        </div>

        {loadingCoordinators ? (
          <NccLoader label="Loading coordinator accounts" />
        ) : (
          <div className="table-container" style={{ margin: 0 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>School / Department</th>
                  <th>Code</th>
                  <th>Coordinator Username</th>
                  <th>Default Initial Password</th>
                  <th>Cadets</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {coordinators.map((coord) => (
                  <tr key={coord.id}>
                    <td>
                      <strong>{coord.department}</strong>
                      <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{coord.school}</div>
                    </td>
                    <td>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 6,
                          background: '#f1f5f9',
                          fontWeight: 700,
                          fontSize: '0.8rem',
                          color: '#334155',
                        }}
                      >
                        {coord.shortCode}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <code style={{ background: '#f8fafc', padding: '2px 6px', borderRadius: 4, fontWeight: 700 }}>
                          {coord.username}
                        </code>
                        <button
                          type="button"
                          className="btn small"
                          style={{ padding: '2px 6px', fontSize: '0.72rem' }}
                          onClick={() => copyToClipboard(coord.username, `user-${coord.id}`)}
                          title="Copy username"
                        >
                          {copiedKey === `user-${coord.id}` ? '✓ Copied' : 'Copy'}
                        </button>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <code style={{ background: '#f8fafc', padding: '2px 6px', borderRadius: 4, color: '#047857', fontWeight: 600 }}>
                          {coord.defaultPassword}
                        </code>
                        <button
                          type="button"
                          className="btn small"
                          style={{ padding: '2px 6px', fontSize: '0.72rem' }}
                          onClick={() => copyToClipboard(coord.defaultPassword, `pass-${coord.id}`)}
                          title="Copy password"
                        >
                          {copiedKey === `pass-${coord.id}` ? '✓ Copied' : 'Copy'}
                        </button>
                      </div>
                    </td>
                    <td>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: 12,
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          background: '#e0e7ff',
                          color: '#3730a3',
                        }}
                      >
                        {coord.cadetCount || 0} cadets
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn small"
                          onClick={() => {
                            setSelectedCoord(coord);
                            setCoordNewPassword('');
                            setShowCoordResetModal(true);
                          }}
                        >
                          Reset Password
                        </button>
                        <button
                          type="button"
                          className="btn small secondary"
                          onClick={() => {
                            const portalLoginUrl = typeof window !== 'undefined' && window.location?.origin
                              ? `${window.location.origin}/login`
                              : 'https://ctncc.onrender.com/login';
                            const credText = `Department: ${coord.department}\nPortal URL: ${portalLoginUrl}\nUsername: ${coord.username}\nPassword: ${coord.defaultPassword}`;
                            copyToClipboard(credText, `all-${coord.id}`);
                          }}
                        >
                          {copiedKey === `all-${coord.id}` ? '✓ Copied' : 'Copy All'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Coordinator Reset Password Modal */}
      {showCoordResetModal && selectedCoord && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal">
            <h3>Reset Password for {selectedCoord.department} Coordinator</h3>
            <p className="modal-subtitle">Username: <strong>{selectedCoord.username}</strong> ({selectedCoord.school})</p>

            <div className="form-group">
              <label>New Password</label>
              <input
                type="text"
                value={coordNewPassword}
                onChange={(e) => setCoordNewPassword(e.target.value)}
                placeholder="Enter new coordinator password"
                required
              />
            </div>

            <div className="modal-actions">
              <button className="btn" onClick={() => setShowCoordResetModal(false)}>
                Cancel
              </button>
              <button className="btn primary" onClick={handleResetCoordPassword}>
                Save Password
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send Credentials Email Modal */}
      {showEmailModal && (
        <div className="modal-overlay" style={{ padding: '20px' }}>
          <div className="modal email-dispatcher-modal" style={{ maxWidth: '920px', width: '100%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>

            {/* Modal Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '14px', borderBottom: '1px solid #e2e8f0' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#1e3a8a', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span>✉</span> Email Login Credentials to Cadets
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: '#64748b' }}>
                  Send Registration Numbers &amp; Passwords from the credentials list directly to cadets via email.
                </p>
              </div>
              <button
                onClick={() => setShowEmailModal(false)}
                style={{ background: 'transparent', border: 'none', fontSize: '1.4rem', cursor: 'pointer', color: '#64748b' }}
                title="Close"
              >
                &times;
              </button>
            </div>

            {/* Modal Navigation Tabs */}
            <div className="email-modal-tabs" style={{ display: 'flex', gap: 8, margin: '14px 0', borderBottom: '1px solid #e2e8f0', paddingBottom: 8 }}>
              <button
                type="button"
                className={`email-tab-btn ${emailActiveTab === 'recipients' ? 'active' : ''}`}
                onClick={() => setEmailActiveTab('recipients')}
              >
                1. Cadets &amp; Recipients ({selectedEmailRegNos.size}/{emailCadets.length})
              </button>
              <button
                type="button"
                className={`email-tab-btn ${emailActiveTab === 'setup' ? 'active' : ''}`}
                onClick={() => setEmailActiveTab('setup')}
              >
                2. Email Provider &amp; Setup {smtpConfig.user ? '✓' : ''}
              </button>
              <button
                type="button"
                className={`email-tab-btn ${emailActiveTab === 'preview' ? 'active' : ''}`}
                onClick={() => setEmailActiveTab('preview')}
              >
                3. Email Template Preview
              </button>
            </div>

            {/* Modal Body / Tabs Content */}
            <div style={{ flex: 1, overflowY: 'auto', paddingRight: 4, minHeight: '340px' }}>

              {/* TAB 1: RECIPIENTS */}
              {emailActiveTab === 'recipients' && (
                <div>
                  {emailListLoading ? (
                    <NccLoader label="Loading cadets and matching credentials" />
                  ) : (
                    <div>
                      {/* Top Bar for Table */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <button type="button" className="btn small" onClick={handleSelectAll}>
                            Select All ({emailCadets.length})
                          </button>
                          <button type="button" className="btn small secondary" onClick={handleDeselectAll}>
                            Deselect All
                          </button>
                          <button
                            type="button"
                            className="btn small"
                            onClick={() => setShowPlainPasswords(!showPlainPasswords)}
                            style={{ background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1' }}
                          >
                            {showPlainPasswords ? '🙈 Hide Passwords' : '👁 Show Passwords'}
                          </button>
                        </div>
                        <div style={{ flex: 1, maxWidth: '280px' }}>
                          <input
                            type="text"
                            placeholder="Filter cadets..."
                            value={emailSearch}
                            onChange={(e) => setEmailSearch(e.target.value)}
                            style={{ width: '100%', padding: '6px 12px', fontSize: '0.9rem', borderRadius: 8, border: '1px solid #cbd5e1' }}
                          />
                        </div>
                      </div>

                      {/* Recipients Table */}
                      <div className="table-container" style={{ maxHeight: '340px', overflowY: 'auto' }}>
                        <table className="data-table" style={{ fontSize: '0.88rem' }}>
                          <thead>
                            <tr>
                              <th style={{ width: '40px' }}>
                                <input
                                  type="checkbox"
                                  checked={selectedEmailRegNos.size === emailCadets.length && emailCadets.length > 0}
                                  onChange={(e) => e.target.checked ? handleSelectAll() : handleDeselectAll()}
                                />
                              </th>
                              <th>Reg No</th>
                              <th>Name</th>
                              <th>Course</th>
                              <th>Password</th>
                              <th>Email Address</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredEmailCadets.map(cadet => {
                              const isSelected = selectedEmailRegNos.has(cadet.reg_no);
                              const isEditing = editingEmailRegNo === cadet.reg_no;

                              return (
                                <tr key={cadet.reg_no} style={{ background: isSelected ? '#f8faff' : 'transparent' }}>
                                  <td>
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => toggleSelectCadet(cadet.reg_no)}
                                    />
                                  </td>
                                  <td style={{ fontWeight: 600, fontFamily: 'monospace' }}>{cadet.reg_no}</td>
                                  <td>{cadet.name}</td>
                                  <td>{cadet.course || '-'}</td>
                                  <td>
                                    <span style={{ fontFamily: 'monospace', background: '#f1f5f9', padding: '2px 6px', borderRadius: 4, border: '1px solid #e2e8f0' }}>
                                      {showPlainPasswords ? cadet.password : '••••••••'}
                                    </span>
                                  </td>
                                  <td>
                                    {isEditing ? (
                                      <div style={{ display: 'flex', gap: 4 }}>
                                        <input
                                          type="email"
                                          value={tempEditEmail}
                                          onChange={(e) => setTempEditEmail(e.target.value)}
                                          style={{ padding: '2px 6px', fontSize: '0.85rem', width: '180px' }}
                                        />
                                        <button
                                          className="btn small primary"
                                          onClick={() => saveEditedEmail(cadet.reg_no)}
                                          style={{ padding: '2px 6px', fontSize: '0.75rem' }}
                                        >
                                          Save
                                        </button>
                                        <button
                                          className="btn small secondary"
                                          onClick={() => setEditingEmailRegNo(null)}
                                          style={{ padding: '2px 6px', fontSize: '0.75rem' }}
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ) : (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <span>{cadet.email || <span style={{ color: '#ef4444' }}>Missing</span>}</span>
                                        <button
                                          onClick={() => startEditEmail(cadet)}
                                          title="Edit email"
                                          style={{ background: 'none', border: 'none', cursor: 'pointer', opacity: 0.6, fontSize: '0.8rem' }}
                                        >
                                          ✏️
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                  <td>
                                    {cadet.isValidEmail ? (
                                      <span className="cadet-status-pill ok">Valid</span>
                                    ) : (
                                      <span className="cadet-status-pill short" title="Invalid format">Check</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div style={{ marginTop: 8, fontSize: '0.82rem', color: '#64748b', display: 'flex', justifyContent: 'space-between' }}>
                        <span>Selected: <strong>{selectedEmailRegNos.size}</strong> of {emailCadets.length} cadets</span>
                        <span>💡 Tip: Click ✏️ to fix any typos in cadet emails directly.</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: SETUP & PROVIDER */}
              {emailActiveTab === 'setup' && (
                <div style={{ maxWidth: '640px', margin: '0 auto' }}>

                  {/* Provider Choice Cards */}
                  <label style={{ display: 'block', marginBottom: 8, fontWeight: 700, color: '#1e293b' }}>
                    Choose Email Provider:
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 16 }}>
                    <div
                      onClick={() => setSmtpConfig({ ...smtpConfig, service: 'gmail', host: '', port: '587' })}
                      style={{
                        border: smtpConfig.service === 'gmail' ? '2px solid #143f6b' : '1px solid #cbd5e1',
                        borderRadius: 10,
                        padding: '12px 14px',
                        cursor: 'pointer',
                        background: smtpConfig.service === 'gmail' ? '#f0f6fb' : '#ffffff',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#143f6b' }}>
                        <span>🔴</span> Gmail (Recommended)
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#5b728c' }}>
                        Fastest setup (under 1 min) using a 16-character Google App Password.
                      </p>
                    </div>

                    <div
                      onClick={() => setSmtpConfig({ ...smtpConfig, service: 'outlook', host: 'smtp-mail.outlook.com', port: '587' })}
                      style={{
                        border: smtpConfig.service === 'outlook' ? '2px solid #143f6b' : '1px solid #cbd5e1',
                        borderRadius: 10,
                        padding: '12px 14px',
                        cursor: 'pointer',
                        background: smtpConfig.service === 'outlook' ? '#f0f6fb' : '#ffffff',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#1e3a8a' }}>
                        <span>🔵</span> Outlook / Office 365
                      </div>
                      <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                        Standard Outlook or institutional Office 365 SMTP relay.
                      </p>
                    </div>
                  </div>

                  {/* Gmail Help Box */}
                  {smtpConfig.service === 'gmail' && (
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 16px', marginBottom: 16, fontSize: '0.85rem' }}>
                      <strong style={{ color: '#1e3a8a' }}>How to get your Gmail App Password:</strong>
                      <ol style={{ margin: '6px 0 0', paddingLeft: 20, color: '#475569', lineHeight: 1.5 }}>
                        <li>Open <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" style={{ color: '#1f5eff', fontWeight: 600 }}>myaccount.google.com/apppasswords</a></li>
                        <li>(Ensure 2-Step Verification is turned on in your Google Account).</li>
                        <li>Enter an App name like <strong>CT NCC Portal</strong> and click <strong>Create</strong>.</li>
                        <li>Copy the 16-character password and paste it into the password field below.</li>
                      </ol>
                    </div>
                  )}

                  {/* Credentials Fields */}
                  <div className="form-group" style={{ marginBottom: 12 }}>
                    <label style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                      Sender Email Address ({smtpConfig.service === 'gmail' ? 'Gmail' : 'Outlook'}):
                    </label>
                    <input
                      type="email"
                      value={smtpConfig.user}
                      onChange={(e) => setSmtpConfig({ ...smtpConfig, user: e.target.value })}
                      placeholder={smtpConfig.service === 'gmail' ? 'example@gmail.com' : 'example@outlook.com'}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 12 }}>
                    <label style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                      {smtpConfig.service === 'gmail' ? '16-Character App Password:' : 'Password / App Password:'}
                    </label>
                    <input
                      type="password"
                      value={smtpConfig.pass}
                      onChange={(e) => setSmtpConfig({ ...smtpConfig, pass: e.target.value })}
                      placeholder={smtpConfig.service === 'gmail' ? 'xxxx xxxx xxxx xxxx' : 'Your password'}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                    <small style={{ color: '#64748b', fontSize: '0.78rem' }}>
                      Credentials are kept in secure session memory or can be configured in your .env file as <code>SMTP_USER</code> and <code>SMTP_PASS</code>.
                    </small>
                  </div>

                  {/* Test Email Section */}
                  <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px dashed #cbd5e1' }}>
                    <label style={{ fontWeight: 700, color: '#1e3a8a', display: 'block', marginBottom: 6 }}>
                      Send Test Email (Verify Connection):
                    </label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="email"
                        value={testEmailAddress}
                        onChange={(e) => setTestEmailAddress(e.target.value)}
                        placeholder="Recipient test email"
                        style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                      />
                      <button
                        type="button"
                        className="btn secondary"
                        onClick={handleSendTestEmail}
                        disabled={testEmailStatus.state === 'sending' || !smtpConfig.user || !smtpConfig.pass}
                      >
                        {testEmailStatus.state === 'sending' ? 'Sending...' : 'Send Test'}
                      </button>
                    </div>

                    {testEmailStatus.message && (
                      <div style={{
                        marginTop: 8,
                        padding: '8px 12px',
                        borderRadius: 6,
                        fontSize: '0.84rem',
                        background: testEmailStatus.state === 'success' ? '#dcfce7' : '#fee2e2',
                        color: testEmailStatus.state === 'success' ? '#15803d' : '#b91c1c',
                        border: testEmailStatus.state === 'success' ? '1px solid #bbf7d0' : '1px solid #fecaca'
                      }}>
                        {testEmailStatus.message}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: TEMPLATE PREVIEW */}
              {emailActiveTab === 'preview' && (
                <div>
                  <div className="form-group" style={{ marginBottom: 12 }}>
                    <label style={{ fontWeight: 600 }}>Email Subject Line:</label>
                    <input
                      type="text"
                      value={customSubject}
                      onChange={(e) => setCustomSubject(e.target.value)}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </div>

                  <div className="form-group" style={{ marginBottom: 14 }}>
                    <label style={{ fontWeight: 600 }}>Optional Announcement Note (appended to email):</label>
                    <input
                      type="text"
                      placeholder="e.g. Please log in before Friday parade to confirm attendance."
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1' }}
                    />
                  </div>

                  <label style={{ fontWeight: 600, display: 'block', marginBottom: 6 }}>Rendered Email Preview:</label>
                  <div style={{ border: '1px solid #cbd5e1', borderRadius: 10, padding: 16, background: '#f8fafc', maxHeight: '340px', overflowY: 'auto' }}>
                    <div style={{ maxWidth: '540px', margin: '0 auto', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden' }}>
                      <div style={{ background: 'linear-gradient(135deg, #1e3a8a, #1f5eff)', padding: 18, textAlign: 'center', color: '#ffffff' }}>
                        <h4 style={{ margin: 0, fontSize: '1rem', letterSpacing: '0.05em' }}>CT UNIVERSITY &mdash; NCC</h4>
                        <p style={{ margin: '2px 0 0', fontSize: '0.78rem', opacity: 0.9 }}>Unity and Discipline &bull; 3 PB BN NCC</p>
                      </div>
                      <div style={{ padding: 20, fontSize: '0.88rem', color: '#1e293b' }}>
                        <p style={{ marginTop: 0 }}>Dear Cadet <strong>{previewSampleCadet.name}</strong>,</p>
                        <p>Welcome to the <strong>CT University NCC Cadet Portal</strong>. Below are your login credentials:</p>
                        <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, padding: '12px 16px', margin: '14px 0' }}>
                          <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Portal URL:</div>
                          <div style={{ fontWeight: 600, color: '#1f5eff', marginBottom: 8 }}>
                            {typeof window !== 'undefined' && window.location?.origin ? `${window.location.origin}/login` : 'https://ctncc.onrender.com/login'}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Registration Number:</div>
                          <div style={{ fontWeight: 700, fontFamily: 'monospace', marginBottom: 8 }}>{previewSampleCadet.reg_no}</div>
                          <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Initial Password:</div>
                          <div style={{ fontWeight: 700, fontFamily: 'monospace', color: '#1e3a8a', background: '#e0e7ff', display: 'inline-block', padding: '2px 8px', borderRadius: 4 }}>
                            {previewSampleCadet.password}
                          </div>
                        </div>
                        {customNote && (
                          <div style={{ background: '#fef9c3', borderLeft: '4px solid #ca8a04', padding: '8px 12px', fontSize: '0.82rem', color: '#854d0e', marginBottom: 12 }}>
                            <strong>Note:</strong> {customNote}
                          </div>
                        )}
                        <p style={{ fontSize: '0.78rem', color: '#64748b', margin: 0 }}>
                          🔒 Security notice: Please keep your password safe. Do not share your login credentials with anyone.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* BATCH SENDING PROGRESS OVERLAY */}
              {batchSendStatus.state !== 'idle' && (
                <div style={{
                  marginTop: 16,
                  padding: 18,
                  borderRadius: 10,
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                    <h4 style={{ margin: 0, color: '#1e3a8a' }}>
                      {batchSendStatus.state === 'sending' && '⏳ Dispatching Credentials Emails...'}
                      {batchSendStatus.state === 'done' && '🎉 All Emails Dispatched!'}
                      {batchSendStatus.state === 'error' && '❌ Sending Encountered an Error'}
                    </h4>
                    <span style={{ fontSize: '0.88rem', fontWeight: 600, color: '#475569' }}>
                      {batchSendStatus.sent + batchSendStatus.failed} / {batchSendStatus.total} processed
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div style={{ width: '100%', height: 10, background: '#e2e8f0', borderRadius: 6, overflow: 'hidden', marginBottom: 12 }}>
                    <div
                      style={{
                        height: '100%',
                        background: batchSendStatus.state === 'error' ? '#dc2626' : 'linear-gradient(90deg, #1f5eff, #15803d)',
                        width: `${batchSendStatus.total > 0 ? ((batchSendStatus.sent + batchSendStatus.failed) / batchSendStatus.total) * 100 : 0}%`,
                        transition: 'width 0.3s ease'
                      }}
                    />
                  </div>

                  {batchSendStatus.error && (
                    <div style={{ padding: '8px 12px', background: '#fee2e2', color: '#b91c1c', borderRadius: 6, fontSize: '0.85rem', marginBottom: 10 }}>
                      {batchSendStatus.error}
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 16, fontSize: '0.85rem', marginBottom: 10 }}>
                    <span style={{ color: '#15803d', fontWeight: 600 }}>✓ Successfully Sent: {batchSendStatus.sent}</span>
                    <span style={{ color: '#dc2626', fontWeight: 600 }}>✕ Failed/Skipped: {batchSendStatus.failed}</span>
                  </div>

                  {/* Result Details List */}
                  {batchSendStatus.results.length > 0 && (
                    <div style={{ maxHeight: '160px', overflowY: 'auto', fontSize: '0.8rem', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 6, padding: 8 }}>
                      {batchSendStatus.results.map((r, idx) => (
                        <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px solid #f1f5f9' }}>
                          <span>
                            <strong>{r.reg_no}</strong> ({r.name || 'Cadet'}) &mdash; {r.email}
                          </span>
                          <span style={{ color: r.success ? '#15803d' : '#dc2626', fontWeight: 600 }}>
                            {r.success ? 'Sent ✓' : `Failed: ${r.error || 'Error'}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

            </div>

            {/* Modal Footer / Actions */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 14, borderTop: '1px solid #e2e8f0', marginTop: 12, flexWrap: 'wrap', gap: 10 }}>
              <div style={{ fontSize: '0.84rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                {smtpConfig.user ? (
                  <span style={{ color: '#15803d' }}>● Provider: {smtpConfig.service.toUpperCase()} ({smtpConfig.user})</span>
                ) : (
                  <span style={{ color: '#f59e0b' }}>⚠ Setup email credentials in Tab 2 before sending</span>
                )}
              </div>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setShowEmailModal(false)}
                >
                  {batchSendStatus.state === 'done' ? 'Done / Close' : 'Cancel'}
                </button>

                <button
                  type="button"
                  className="btn primary"
                  onClick={handleSendBatchEmails}
                  disabled={
                    batchSendStatus.state === 'sending' ||
                    selectedEmailRegNos.size === 0 ||
                    (!smtpConfig.user && !smtpStatusInfo.configured)
                  }
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="22" y1="2" x2="11" y2="13"></line>
                    <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                  </svg>
                  {batchSendStatus.state === 'sending'
                    ? 'Sending Emails...'
                    : `Send to ${selectedEmailRegNos.size} Selected Cadets`}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}