import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cadetLogin, adminLogin } from '../api/api.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function LoginPage() {
  const [mode, setMode] = useState('cadet'); // 'cadet' | 'admin'
  const [regNo, setRegNo] = useState('');
  const [cadetPassword, setCadetPassword] = useState('');
  const [adminUser, setAdminUser] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const { loginCadet, loginAdmin } = useAuth();
  const navigate = useNavigate();

  const handleSubmitCadet = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await cadetLogin(regNo.trim(), cadetPassword);
      loginCadet(res.cadet, res.qrDataUrl);
      navigate('/cadet/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAdmin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await adminLogin(adminUser.trim(), adminPass);
      loginAdmin();
      navigate('/admin');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-wrapper">
        <div className="login-card">
        {/* NEW: logos on top */}
        <div className="login-header">
            <img src="/ncc_logo.png" alt="NCC" />
            <div className="login-header-title">
            CT UNIVERSITY<br />
            <span style={{ fontSize: '0.85rem', color: '#6b7280' }}>NCC Attendance Portal</span>
            </div>
            <img src="/ct_university.png" alt="CT University" />
        </div>

        <div style={{ textAlign: 'center', fontSize: '0.9rem', color: '#6b7280' }}>
            Login as Cadet or Admin
        </div>

        <div className="login-toggle">
          <button
            className={mode === 'cadet' ? 'active' : ''}
            onClick={() => setMode('cadet')}
          >
            Cadet
          </button>
          <button
            className={mode === 'admin' ? 'active' : ''}
            onClick={() => setMode('admin')}
          >
            Admin
          </button>
        </div>

        {error && (
          <div style={{ color: '#dc2626', fontSize: '0.85rem', marginBottom: 8 }}>
            {error}
          </div>
        )}

        {mode === 'cadet' ? (
          <form onSubmit={handleSubmitCadet}>
            <div className="form-row">
              <label>Registration Number</label>
              <input
                className="input"
                value={regNo}
                onChange={e => setRegNo(e.target.value)}
                required
              />
            </div>
            <div className="form-row">
              <label>Password</label>
              <input
                className="input"
                type="password"
                value={cadetPassword}
                onChange={e => setCadetPassword(e.target.value)}
                required
              />
            </div>
            <button className="btn" type="submit" disabled={loading}>
              {loading ? 'Logging in...' : 'Login as Cadet'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmitAdmin}>
            <div className="form-row">
              <label>Admin Username</label>
              <input
                className="input"
                value={adminUser}
                onChange={e => setAdminUser(e.target.value)}
                required
              />
            </div>
            <div className="form-row">
              <label>Password</label>
              <input
                className="input"
                type="password"
                value={adminPass}
                onChange={e => setAdminPass(e.target.value)}
                required
              />
            </div>
            <button className="btn" type="submit" disabled={loading}>
              {loading ? 'Logging in...' : 'Login as Admin'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
