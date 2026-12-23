import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { adminLogout } from '../api/api.js';

export function AdminNavIcon({ icon }) {
  const commonProps = {
    className: 'admin-nav-icon',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '2',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  };

  switch (icon) {
    case 'dashboard':
      return (
        <svg {...commonProps}>
          <rect x="3" y="3" width="7" height="9" rx="1" />
          <rect x="14" y="3" width="7" height="5" rx="1" />
          <rect x="14" y="12" width="7" height="9" rx="1" />
          <rect x="3" y="16" width="7" height="5" rx="1" />
        </svg>
      );
    case 'cadets':
      return (
        <svg {...commonProps}>
          <circle cx="9" cy="7" r="4" />
          <path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        </svg>
      );
    case 'attendance':
      return (
        <svg {...commonProps}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
          <path d="m9 16 2 2 4-4" />
        </svg>
      );
    case 'events':
      return (
        <svg {...commonProps}>
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      );
    case 'camps':
      return (
        <svg {...commonProps}>
          <path d="M2 21h20" />
          <path d="M19 21L12 4L5 21" />
          <path d="M12 4v17" />
          <path d="m12 14 5 7" />
          <path d="m12 14-5 7" />
        </svg>
      );
    case 'ranks':
      return (
        <svg {...commonProps}>
          <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
          <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
          <path d="M4 22h16" />
          <path d="M10 14.66V17c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-2.34" />
          <path d="M18 14.66V17c0 .55-.45 1-1 1h-2c-.55 0-1-.45-1-1v-2.34" />
          <path d="M12 2v20" />
        </svg>
      );
    case 'passwords':
      return (
        <svg {...commonProps}>
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          <circle cx="12" cy="16" r="1" />
        </svg>
      );
    case 'config':
      return (
        <svg {...commonProps}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
    case 'database':
      return (
        <svg {...commonProps}>
          <ellipse cx="12" cy="5" rx="9" ry="3" />
          <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
          <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
        </svg>
      );
    case 'logs':
      return (
        <svg {...commonProps}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
      );
    case 'logout':
      return (
        <svg {...commonProps}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
    case 'menu':
      return (
        <svg {...commonProps}>
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      );
    default:
      return null;
  }
}

const NAV_GROUPS = [
  {
    title: 'Operations',
    items: [
      { key: 'cadet-management', label: 'Cadet Directory', icon: 'cadets' },
      { key: 'attendance-management', label: 'Attendance Hub', icon: 'attendance' },
      { key: 'event-management', label: 'Events', icon: 'events' },
    ],
  },
  {
    title: 'System & Tools',
    items: [
      { key: 'system-config', label: 'System Config', icon: 'config' },
      { key: 'database-tools', label: 'Database Tools', icon: 'database' },
      { key: 'logs', label: 'Audit Logs', icon: 'logs' },
    ],
  },
];

export function AdminSidebar({
  activeKey,
  onSelect,
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
}) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await adminLogout();
    } catch (e) {
      console.error('Logout error:', e);
    }
    logout();
    navigate('/login');
  };

  const handleItemClick = (key) => {
    onSelect(key);
    if (onCloseMobile) onCloseMobile();
  };

  // Determine active category for mobile/display
  const isAttendanceActive = activeKey === 'attendance-management';

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      <div
        className={`admin-mobile-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={onCloseMobile}
        aria-hidden="true"
      />

      {/* Main Sidebar Shell */}
      <aside
        className={`admin-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Admin Navigation"
      >
        {/* Brand Header */}
        <div className="admin-sidebar-header">
          <div
            className="admin-sidebar-brand"
            onClick={() => handleItemClick('cadet-management')}
            title="CT University NCC Admin"
          >
            <img src="/ncc_logo.png" alt="NCC Logo" />
            {!collapsed && (
              <div className="admin-sidebar-brand-text">
                <h2>CTU — NCC</h2>
                <span>Admin Portal</span>
              </div>
            )}
          </div>

          <button
            type="button"
            className="admin-sidebar-collapse-btn"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? '»' : '«'}
          </button>
        </div>

        {/* Navigation Groups */}
        <div className="admin-sidebar-body">
          {NAV_GROUPS.map((group) => (
            <div className="admin-nav-group" key={group.title}>
              <div className="admin-nav-group-title">
                {collapsed ? '•' : group.title}
              </div>

              {group.items.map((item) => {
                const isActive = item.key === 'attendance-management'
                  ? isAttendanceActive
                  : activeKey === item.key;

                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`admin-nav-btn ${isActive ? 'active' : ''}`}
                    onClick={() => handleItemClick(item.key)}
                    title={collapsed ? item.label : undefined}
                    aria-label={item.label}
                  >
                    <div className="admin-nav-icon-wrap">
                      <AdminNavIcon icon={item.icon} />
                    </div>
                    {!collapsed && <span>{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Footer with User info & Logout */}
        <div className="admin-sidebar-footer">
          {!collapsed && (
            <div className="admin-user-pill">
              <div className="admin-user-avatar">A</div>
              <div className="admin-user-details">
                <div className="admin-user-name">Administrator</div>
                <div className="admin-user-role">Super Admin</div>
              </div>
            </div>
          )}

          <button
            type="button"
            className="admin-logout-btn"
            onClick={handleLogout}
            title="Log out of Admin Portal"
          >
            <div className="admin-nav-icon-wrap">
              <AdminNavIcon icon="logout" />
            </div>
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Quick-Bar (Shown only on small screens) */}
      <nav className="admin-mobile-bottom-bar" aria-label="Mobile Quick Navigation">
        <button
          type="button"
          className={`admin-mobile-nav-item ${activeKey === 'cadet-management' ? 'active' : ''}`}
          onClick={() => handleItemClick('cadet-management')}
          aria-label="Cadets"
        >
          <AdminNavIcon icon="cadets" />
          <span>Cadets</span>
        </button>

        <button
          type="button"
          className={`admin-mobile-nav-item ${isAttendanceActive ? 'active' : ''}`}
          onClick={() => handleItemClick('attendance-management')}
          aria-label="Attendance"
        >
          <AdminNavIcon icon="attendance" />
          <span>Attendance</span>
        </button>

        <button
          type="button"
          className={`admin-mobile-nav-item ${activeKey === 'event-management' ? 'active' : ''}`}
          onClick={() => handleItemClick('event-management')}
          aria-label="Events"
        >
          <AdminNavIcon icon="events" />
          <span>Events</span>
        </button>

        <button
          type="button"
          className={`admin-mobile-nav-item ${mobileOpen ? 'active' : ''}`}
          onClick={() => (mobileOpen ? onCloseMobile() : onSelect('mobile-toggle'))}
          aria-label="More options"
        >
          <AdminNavIcon icon="menu" />
          <span>Menu</span>
        </button>
      </nav>
    </>
  );
}
