import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { adminLogout } from '../api/api.js';

export function AdminSidebar({ activeKey, onSelect }) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await adminLogout();
    logout();
    navigate('/login');
  };

  return (
    <div className="sidebar">
      <div className="sidebar-title">CT NCC Admin</div>

      <div
        className={`sidebar-link ${activeKey === 'home' ? 'active' : ''}`}
        onClick={() => onSelect('home')}
      >
        Home
      </div>

      <div className="sidebar-subtitle">Attendance</div>
      <div
        className={`sidebar-link ${activeKey === 'attendance-class' ? 'active' : ''}`}
        onClick={() => onSelect('attendance-class')}
      >
        Class Attendance
      </div>
      <div
        className={`sidebar-link ${activeKey === 'attendance-events' ? 'active' : ''}`}
        onClick={() => onSelect('attendance-events')}
      >
        Event Attendance
      </div>

      <div className="sidebar-subtitle">Mark Attendance</div>
      <div
        className={`sidebar-link ${activeKey === 'mark-class' ? 'active' : ''}`}
        onClick={() => onSelect('mark-class')}
      >
        Class Attendance
      </div>
      <div
        className={`sidebar-link ${activeKey === 'mark-events' ? 'active' : ''}`}
        onClick={() => onSelect('mark-events')}
      >
        Event Attendance
      </div>

      {/* NEW: export section */}
      <div className="sidebar-subtitle">Export Attendance</div>
      <div
        className={`sidebar-link ${activeKey === 'export-present' ? 'active' : ''}`}
        onClick={() => onSelect('export-present')}
      >
        Present Cadets
      </div>
      <div
        className={`sidebar-link ${activeKey === 'export-absent' ? 'active' : ''}`}
        onClick={() => onSelect('export-absent')}
      >
        Absent Cadets
      </div>

      {/* NEW: detained */}
      <div className="sidebar-subtitle">Detained</div>
      <div
        className={`sidebar-link ${activeKey === 'detained' ? 'active' : ''}`}
        onClick={() => onSelect('detained')}
      >
        &lt; 75% Attendance
      </div>

      <div className="sidebar-subtitle">Session</div>
      <div className="sidebar-link logout" onClick={handleLogout}>
        Logout
      </div>
    </div>
  );
}
