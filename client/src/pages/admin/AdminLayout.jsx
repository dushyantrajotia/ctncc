import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNavigate } from 'react-router-dom';
import { AdminSidebar } from '../../components/AdminSidebar.jsx';
import { ROLES } from '../../constants/roles.js';
import CadetManagement from './CadetManagement.jsx';
import AttendanceManagement from './AttendanceManagement.jsx';
import EventManagement from './EventManagement.jsx';
import SystemConfig from './SystemConfig.jsx';
import DatabaseTools from './DatabaseTools.jsx';
import AdminLogs from './AdminLogs.jsx';
import ErrorBoundary from '../../components/ErrorBoundary.jsx';
import { fetchSessions } from '../../api/api.js';

const BREADCRUMBS = {
  'cadet-management': { section: 'Operations', title: 'Cadet Directory' },
  'attendance-management': { section: 'Operations', title: 'Attendance Hub' },
  'event-management': { section: 'Operations', title: 'Events Management' },
  'system-config': { section: 'System & Tools', title: 'System Configuration' },
  'database-tools': { section: 'System & Tools', title: 'Database Tools' },
  'logs': { section: 'System & Tools', title: 'Audit Logs' },
};

export default function AdminLayout() {
  const { role } = useAuth();
  const [active, setActive] = useState('cadet-management');
  const [attendanceSubTab, setAttendanceSubTab] = useState('qr');
  const [currentSessionLabel, setCurrentSessionLabel] = useState('');
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('ctncc_admin_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    try {
      localStorage.setItem('ctncc_admin_sidebar_collapsed', String(collapsed));
    } catch {}
  }, [collapsed]);

  useEffect(() => {
    fetchSessions()
      .then((res) => {
        if (res?.currentSession) setCurrentSessionLabel(res.currentSession);
      })
      .catch(() => {});
  }, []);

  if (role !== ROLES.ADMIN) {
    navigate('/login');
    return null;
  }

  const handleSelectNav = (key) => {
    if (key === 'mobile-toggle') {
      setMobileOpen(prev => !prev);
      return;
    }
    setActive(key);
    setMobileOpen(false);
  };

  const handleNavigate = (key, subView = null) => {
    setActive(key);
    if (subView) setAttendanceSubTab(subView);
    setMobileOpen(false);
  };

  let content = null;
  switch (active) {
    case 'cadet-management':
      content = <CadetManagement />;
      break;
    case 'attendance-management':
      content = <AttendanceManagement initialView={attendanceSubTab} onNavigate={handleNavigate} />;
      break;
    case 'event-management':
      content = <EventManagement />;
      break;
    case 'system-config':
      content = <SystemConfig />;
      break;
    case 'database-tools':
      content = <DatabaseTools />;
      break;
    case 'logs':
      content = <AdminLogs />;
      break;
    default:
      content = <CadetManagement />;
  }

  const currentBreadcrumb = BREADCRUMBS[active] || { section: 'Admin', title: 'Portal' };

  return (
    <div className="admin-portal-shell">
      {/* Sidebar Navigation */}
      <AdminSidebar
        activeKey={active}
        onSelect={handleSelectNav}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed(prev => !prev)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      {/* Main Content Viewport */}
      <div className="admin-main-viewport">
        {/* Sticky Topbar */}
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button
              type="button"
              className="admin-topbar-mobile-toggle"
              onClick={() => setMobileOpen(prev => !prev)}
              aria-label="Toggle navigation drawer"
            >
              ☰
            </button>

            <div className="admin-breadcrumb">
              <span className="admin-breadcrumb-section">{currentBreadcrumb.section}</span>
              <span className="admin-breadcrumb-separator">/</span>
              <span className="admin-breadcrumb-active">{currentBreadcrumb.title}</span>
            </div>
          </div>

          <div className="admin-topbar-right">
            <div className="admin-session-badge" title="Active academic attendance session">
              <span className="admin-session-dot" />
              <span>{currentSessionLabel ? `Session ${currentSessionLabel}` : 'Active Session'}</span>
            </div>
          </div>
        </header>

        {/* Dynamic Page Content */}
        <main className="admin-content-area">
          <ErrorBoundary fallbackTitle="Admin Section Error">
            {content}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
