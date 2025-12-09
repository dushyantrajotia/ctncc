import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { Tabs } from '../../components/Tabs.jsx';
import { useNavigate } from 'react-router-dom';

export default function CadetDashboard() {
  const { cadetData, qrDataUrl, role, logout } = useAuth();
  const [tab, setTab] = useState('details');
  const navigate = useNavigate();

  if (role !== 'cadet' || !cadetData) {
    navigate('/login');
    return null;
  }

  const attendanceValue = cadetData.attendance || '0%';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="main-layout">
      <div className="sidebar">
        <div className="sidebar-title">CT NCC Cadet</div>
        <div className="sidebar-link active">
          Dashboard
        </div>
        <div className="sidebar-subtitle">Session</div>
        <div className="sidebar-link logout" onClick={handleLogout}>
          Logout
        </div>
      </div>
      <div className="content">
        <div className="page-header">
          <img src="/ncc_logo.png" alt="NCC" />
          <div className="page-header-title">
            <h1>CT UNIVERSITY - NCC</h1>
            <p>Cadet Dashboard</p>
          </div>
          <img src="/ct_university.png" alt="CT University" />
        </div>
        <div className="card">
          <h2 style={{ marginTop: 0, marginBottom: 8 }}>
            Welcome, {cadetData.name}
          </h2>
          <div style={{ fontSize: '0.9rem', color: '#6b7280', marginBottom: 10 }}>
            Reg No: {cadetData.reg_no} · {cadetData.course} · Sem {cadetData.sem}
          </div>

          <Tabs
            tabs={[
              { key: 'details', label: 'Details' },
              { key: 'attendance', label: 'Attendance' },
              { key: 'events', label: 'Event Attendance' },
              { key: 'qr', label: 'QR Code' },
            ]}
            active={tab}
            onChange={setTab}
          />

          {tab === 'details' && (
            <div>
              <p><strong>Course:</strong> {cadetData.course}</p>
              <p><strong>Semester:</strong> {cadetData.sem}</p>
              <p><strong>Year in NCC:</strong> {cadetData.year_in_ncc}</p>
              <p><strong>School:</strong> {cadetData.school}</p>
              <p><strong>Attendance:</strong> {attendanceValue}</p>
              <p>
                <strong>Status:</strong>{' '}
                {cadetData.isDefaulter ? (
                  <span style={{ color: '#dc2626' }}>Short Attendance</span>
                ) : (
                  <span style={{ color: '#16a34a' }}>OK</span>
                )}
              </p>
            </div>
          )}

          {tab === 'attendance' && (
            <div>
              <p><strong>Present days:</strong> {cadetData.present_days}</p>
              <p><strong>Total days:</strong> {cadetData.total_days}</p>
              <p><strong>Absent days:</strong> {cadetData.absent_days}</p>
              <p><strong>Attendance:</strong> {attendanceValue}</p>
            </div>
          )}

          {tab === 'events' && (
            <div>
              <p><strong>Events attended:</strong></p>
              {(!cadetData.events || cadetData.events.length === 0) ? (
                <p style={{ color: '#6b7280' }}>No events recorded yet.</p>
              ) : (
                <ul>
                  {cadetData.events.map((ev, idx) => (
                    <li key={idx}>
                      {ev.event_name} <span style={{ color: '#6b7280' }}>({ev.date})</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === 'qr' && (
            <div style={{ textAlign: 'center' }}>
              <p>Your permanent QR code:</p>
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Cadet QR"
                  style={{ maxWidth: 260, width: '100%', borderRadius: 12 }}
                />
              ) : (
                <p>QR not available.</p>
              )}
              <p style={{ fontSize: '0.85rem', color: '#6b7280' }}>
                Show this QR to the admin scanner to mark attendance.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
