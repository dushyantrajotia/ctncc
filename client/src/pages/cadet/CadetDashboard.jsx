import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNavigate } from 'react-router-dom';
import { cadetLogout, fetchSessions } from '../../api/api.js';
import QrScanner from '../../components/QrScanner.jsx';
import ExportAttendance from '../shared/ExportAttendance.jsx';
import ErrorBoundary from '../../components/ErrorBoundary.jsx';
import { handleCadetPhotoError } from '../../utils/photoHelper.js';

function CadetNavIcon({ icon }) {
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
    case 'profile':
      return (
        <svg {...commonProps}>
          <circle cx="12" cy="7" r="4" />
          <path d="M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2" />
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
    case 'qr':
      return (
        <svg {...commonProps}>
          <rect x="3" y="3" width="7" height="7" />
          <rect x="14" y="3" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" />
          <path d="M14 14h3v3h-3z" />
          <path d="M20 14v3h-3" />
          <path d="M14 20h7v-3" />
        </svg>
      );
    case 'school-view':
      return (
        <svg {...commonProps}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'mark-attendance':
      return (
        <svg {...commonProps}>
          <rect x="2" y="6" width="20" height="12" rx="2" />
          <circle cx="12" cy="12" r="2" />
          <path d="M6 12h.01M18 12h.01" />
        </svg>
      );
    case 'export':
      return (
        <svg {...commonProps}>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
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

function formatClassDate(dateStr) {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return dateStr;
    const day = d.getDate();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const weekday = days[d.getDay()];
    return `${weekday}, ${day} ${month} ${year}`;
  } catch {
    return dateStr;
  }
}

const BREADCRUMB_MAP = {
  'details': { section: 'Cadet Profile', title: 'Personal & NCC Details' },
  'attendance': { section: 'Cadet Profile', title: 'Class Attendance' },
  'events': { section: 'Cadet Profile', title: 'Event Attendance' },
  'camps': { section: 'Cadet Profile', title: 'Camp Attendance' },
  'qr': { section: 'Cadet Profile', title: 'Digital ID QR Code' },
  'rank-scope': { section: 'Leadership', title: 'Team & School Directory' },
  'mark-attendance': { section: '2IC Operations', title: 'Mark Attendance' },
  'export-attendance': { section: '2IC Operations', title: 'Export Excel' },
};

export default function CadetDashboard() {
  const { cadetData, qrDataUrl, role, logout } = useAuth();
  const [tab, setTab] = useState('details');
  const [markType, setMarkType] = useState('class');
  const [markStatus, setMarkStatus] = useState('');
  const [currentSessionLabel, setCurrentSessionLabel] = useState('');
  const [scopeYearFilter, setScopeYearFilter] = useState('');
  const [scopeSchoolFilter, setScopeSchoolFilter] = useState('');
  const [showEventsModal, setShowEventsModal] = useState(false);
  const [modalEvents, setModalEvents] = useState([]);
  const [modalEventsTitle, setModalEventsTitle] = useState('');
  const [photoError, setPhotoError] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('ctncc_cadet_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    try {
      localStorage.setItem('ctncc_cadet_sidebar_collapsed', String(collapsed));
    } catch {}
  }, [collapsed]);

  useEffect(() => {
    fetchSessions()
      .then((res) => {
        if (res?.currentSession) setCurrentSessionLabel(res.currentSession);
      })
      .catch(() => {});
  }, []);

  if (role !== 'cadet' || !cadetData) {
    navigate('/login');
    return null;
  }

  const cadetInitials = (cadetData?.name || '')
    .trim()
    .split(/\s+/)
    .map(part => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'CDT';

  const attendanceValue = cadetData.attendance || '0%';
  const rankScope = cadetData.rank_scope;
  const hasRankScope = Boolean(rankScope && rankScope.rank);
  const is2ic = Boolean(cadetData.is_2ic) || Boolean(rankScope?.is2ic);
  const isSUO = rankScope?.rank === 'SUO';
  const hasTeamScope = Boolean(rankScope?.team);

  const rankScopeCadets = (rankScope?.cadets || []).filter(cadet => {
    if (!isSUO) return true;
    const schoolOk = !scopeSchoolFilter || cadet.school === scopeSchoolFilter;
    const yearOk = !scopeYearFilter || cadet.year_in_ncc === scopeYearFilter;
    return schoolOk && yearOk;
  });

  const scopeSchools = [...new Set((rankScope?.cadets || []).map(c => c.school).filter(Boolean))].sort();
  const scopeLabel = 'Team';
  const scopeValue = rankScope?.team;
  const scopeEmptyMessage = 'No cadets found in your team.';
  const scopeNavLabel = hasTeamScope ? `${scopeValue} Team` : 'Team View';
  const canRenderScopeTable = isSUO || hasTeamScope;

  const handleLogout = async () => {
    await cadetLogout();
    logout();
    navigate('/login');
  };

  const handleSelectTab = (key) => {
    setTab(key);
    setMobileOpen(false);
  };

  const currentBreadcrumb = BREADCRUMB_MAP[tab] || { section: 'Cadet Portal', title: 'Dashboard' };

  const navGroups = [
    {
      title: 'Cadet Profile',
      items: [
        { key: 'details', label: 'Profile Details', icon: 'profile' },
        { key: 'attendance', label: 'Class Attendance', icon: 'attendance' },
        { key: 'events', label: 'Events Attended', icon: 'events' },
        { key: 'camps', label: 'Camps Attended', icon: 'camps' },
        { key: 'qr', label: 'My Digital ID', icon: 'qr' },
      ],
    },
    ...(hasRankScope || is2ic ? [{
      title: 'Leadership & 2IC',
      items: [
        ...(hasRankScope ? [{ key: 'rank-scope', label: scopeNavLabel, icon: 'school-view' }] : []),
        ...(is2ic ? [{ key: 'mark-attendance', label: 'Mark Attendance', icon: 'mark-attendance' }] : []),
        ...(is2ic ? [{ key: 'export-attendance', label: 'Export Excel', icon: 'export' }] : []),
      ]
    }] : []),
  ];

  return (
    <div className="admin-portal-shell">
      {/* Mobile Drawer Backdrop */}
      <div
        className={`admin-mobile-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      {/* Modern Collapsible Sidebar */}
      <aside
        className={`admin-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Cadet Navigation"
      >
        <div className="admin-sidebar-header">
          <div
            className="admin-sidebar-brand"
            onClick={() => handleSelectTab('details')}
            title="CT University NCC Cadet Portal"
          >
            <img src="/ncc_logo.png" alt="NCC Logo" />
            {!collapsed && (
              <div className="admin-sidebar-brand-text">
                <h2>CTU — NCC</h2>
                <span>{is2ic ? '2IC Staff Portal' : 'Cadet Portal'}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            className="admin-sidebar-collapse-btn"
            onClick={() => setCollapsed(prev => !prev)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? '»' : '«'}
          </button>
        </div>

        <div className="admin-sidebar-body">
          {navGroups.map((group) => (
            <div className="admin-nav-group" key={group.title}>
              <div className="admin-nav-group-title">
                {collapsed ? '•' : group.title}
              </div>

              {group.items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`admin-nav-btn ${tab === item.key ? 'active' : ''}`}
                  onClick={() => handleSelectTab(item.key)}
                  title={collapsed ? item.label : undefined}
                  aria-label={item.label}
                >
                  <div className="admin-nav-icon-wrap">
                    <CadetNavIcon icon={item.icon} />
                  </div>
                  {!collapsed && <span>{item.label}</span>}
                </button>
              ))}
            </div>
          ))}
        </div>

        <div className="admin-sidebar-footer">
          {!collapsed && (
            <div className="admin-user-pill">
              {cadetData.photo_url && !photoError ? (
                <img
                  src={cadetData.photo_url}
                  alt={cadetData.name}
                  data-reg-no={cadetData.reg_no}
                  className="admin-user-avatar"
                  style={{ objectFit: 'cover' }}
                  onError={(e) => handleCadetPhotoError(e, () => setPhotoError(true))}
                />
              ) : (
                <div className="admin-user-avatar">{cadetInitials}</div>
              )}
              <div className="admin-user-details">
                <div className="admin-user-name" title={cadetData.name}>{cadetData.name}</div>
                <div className="admin-user-role">
                  {cadetData.rank || 'CDT'} &bull; {cadetData.reg_no}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            className="admin-logout-btn"
            onClick={handleLogout}
            title="Log out of Cadet Portal"
          >
            <div className="admin-nav-icon-wrap">
              <CadetNavIcon icon="logout" />
            </div>
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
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

            <div className="cadet-rank-pill">
              🎖️ {cadetData.rank || 'CDT'}{is2ic ? ' • 2IC' : ''}
            </div>
          </div>
        </header>

        {/* Workspace Body */}
        <main className="admin-content-area">
          {/* Welcome Card banner shown on Profile Details tab */}
          {tab === 'details' && (
            <div className="card" style={{ marginBottom: 18 }}>
              <div className="cadet-top-profile-header">
                <div className="cadet-photo-frame">
                  {cadetData.photo_url && !photoError ? (
                    <img
                      src={cadetData.photo_url}
                      alt={cadetData.name}
                      data-reg-no={cadetData.reg_no}
                      className="cadet-photo-img"
                      onError={(e) => handleCadetPhotoError(e, () => setPhotoError(true))}
                    />
                  ) : (
                    <div className="cadet-photo-placeholder" title={cadetData.name}>
                      {cadetInitials}
                    </div>
                  )}
                </div>
                <div className="cadet-top-title-group">
                  <h2>Welcome, {cadetData.name}</h2>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
                    <div className="cadet-reg-badge">
                      <span>Reg No:</span>
                      <span className="cadet-reg-num">{cadetData.reg_no}</span>
                    </div>
                    {cadetData.rank && (
                      <span style={{
                        background: '#eff6ff',
                        border: '1px solid #bfdbfe',
                        color: '#1e40af',
                        padding: '2px 8px',
                        borderRadius: 12,
                        fontSize: '0.75rem',
                        fontWeight: 700
                      }}>
                        {cadetData.rank}
                      </span>
                    )}
                    {is2ic && (
                      <span style={{
                        background: '#fef3c7',
                        border: '1px solid #fde68a',
                        color: '#92400e',
                        padding: '2px 8px',
                        borderRadius: 12,
                        fontSize: '0.75rem',
                        fontWeight: 700
                      }}>
                        ⭐ 2IC
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 1: Profile Details */}
          {tab === 'details' && (
            <div className="card">
              <div className="cadet-details-container">
                <div className="cadet-details-section">
                  <h3 className="cadet-section-header">Academic &amp; NCC Details</h3>
                  <div className="cadet-details-grid">
                    <div className="cadet-detail-row">
                      <strong>Course:</strong>
                      <span>{cadetData.course?.trim() || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Semester:</strong>
                      <span>{cadetData.sem || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Year in NCC:</strong>
                      <span>{cadetData.year_in_ncc || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>School:</strong>
                      <span>{cadetData.school || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Rank:</strong>
                      <span>{cadetData.rank || 'CDT'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>SD / SW:</strong>
                      <span>{cadetData.sd_sw || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Regimental Number:</strong>
                      <span>{cadetData.regimental_number || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Team:</strong>
                      <span>{cadetData.team || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Status:</strong>
                      <span>
                        {cadetData.shortAttendance ? (
                          <span className="cadet-status-pill short">Short Attendance</span>
                        ) : (
                          <span className="cadet-status-pill ok">OK</span>
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="cadet-details-section">
                  <h3 className="cadet-section-header">Personal Details</h3>
                  <div className="cadet-details-grid">
                    <div className="cadet-detail-row">
                      <strong>Father Name:</strong>
                      <span>{cadetData.father_name || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Mother Name:</strong>
                      <span>{cadetData.mother_name || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Date of Birth:</strong>
                      <span>{cadetData.date_of_birth || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Blood Group:</strong>
                      <span>{cadetData.blood_group || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Aadhaar Number:</strong>
                      <span>{cadetData.aadhar_number || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>PAN Number:</strong>
                      <span>{cadetData.pan_number || '-'}</span>
                    </div>
                  </div>
                </div>

                <div className="cadet-details-section">
                  <h3 className="cadet-section-header">Contact Information</h3>
                  <div className="cadet-details-grid">
                    <div className="cadet-detail-row">
                      <strong>Mobile Number:</strong>
                      <span>{cadetData.mobile_number || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Parent's Mobile:</strong>
                      <span>{cadetData.parents_mobile || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>Email Address:</strong>
                      <span>{cadetData.email_address || '-'}</span>
                    </div>
                    <div className="cadet-detail-row full-width">
                      <strong>Address:</strong>
                      <span>{cadetData.address || '-'}</span>
                    </div>
                  </div>
                </div>

                <div className="cadet-details-section">
                  <h3 className="cadet-section-header">Bank Details</h3>
                  <div className="cadet-details-grid">
                    <div className="cadet-detail-row">
                      <strong>Bank Account Number:</strong>
                      <span>{cadetData.bank_account_number || '-'}</span>
                    </div>
                    <div className="cadet-detail-row">
                      <strong>IFSC Code:</strong>
                      <span>{cadetData.ifsc_code || '-'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Attendance History & Breakdown */}
          {tab === 'attendance' && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Class Attendance</h2>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                gap: 10,
                marginBottom: 20
              }}>
                <div className="card" style={{ padding: '12px 14px', textAlign: 'center', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8 }}>
                  <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>Total Days</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#1e293b', marginTop: 4 }}>{cadetData.total_days}</div>
                </div>
                <div className="card" style={{ padding: '12px 14px', textAlign: 'center', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8 }}>
                  <div style={{ fontSize: '0.8rem', color: '#166534', fontWeight: 600 }}>Present Days</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#16a34a', marginTop: 4 }}>{cadetData.present_days}</div>
                </div>
                <div className="card" style={{ padding: '12px 14px', textAlign: 'center', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8 }}>
                  <div style={{ fontSize: '0.8rem', color: '#991b1b', fontWeight: 600 }}>Absent Days</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#dc2626', marginTop: 4 }}>{cadetData.absent_days}</div>
                </div>
                <div className="card" style={{ padding: '12px 14px', textAlign: 'center', background: '#f0f6fb', border: '1px solid rgba(20, 63, 107, 0.2)', borderRadius: 8 }}>
                  <div style={{ fontSize: '0.8rem', color: '#143f6b', fontWeight: 600 }}>Attendance</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#143f6b', marginTop: 4 }}>{attendanceValue}</div>
                </div>
                {[
                  { label: '1st Year Att', value: cadetData.prev_year1_attendance },
                  { label: '2nd Year Att', value: cadetData.prev_year2_attendance },
                ]
                  .filter(item => Boolean(item.value))
                  .map(({ label, value }) => {
                    const num = parseFloat(String(value).replace('%', ''));
                    const isDetained = !Number.isNaN(num) && num < 75;
                    return (
                      <div
                        key={label}
                        className="card"
                        style={{
                          padding: '12px 14px',
                          textAlign: 'center',
                          background: isDetained ? '#fef2f2' : '#f0fdf4',
                          border: `1px solid ${isDetained ? '#fecaca' : '#bbf7d0'}`,
                          borderRadius: 8
                        }}
                      >
                        <div style={{ fontSize: '0.8rem', color: isDetained ? '#991b1b' : '#166534', fontWeight: 600 }}>{label}</div>
                        <div style={{ fontSize: '1.4rem', fontWeight: 700, color: isDetained ? '#dc2626' : '#16a34a', marginTop: 4 }}>{value}</div>
                      </div>
                    );
                  })}
              </div>

              <div style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
                flexWrap: 'wrap',
                gap: 8
              }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#1e293b' }}>
                  Class Dates Attendance ({cadetData.class_history?.length || 0})
                </h3>
                <div style={{ fontSize: '0.8rem', display: 'flex', gap: 12 }}>
                  <span style={{ color: '#16a34a', fontWeight: 600 }}>● Present</span>
                  <span style={{ color: '#dc2626', fontWeight: 600 }}>● Absent</span>
                </div>
              </div>

              {(!cadetData.class_history || cadetData.class_history.length === 0) ? (
                <p style={{ color: '#64748b', fontSize: '0.9rem' }}>No individual class sessions recorded yet.</p>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 10 }}>
                  {cadetData.class_history.map((item, idx) => {
                    const isPresent = item.status === 'P';
                    return (
                      <div
                        key={idx}
                        style={{
                          padding: '10px 14px',
                          borderRadius: 8,
                          border: `1.5px solid ${isPresent ? '#22c55e' : '#ef4444'}`,
                          background: isPresent ? '#f0fdf4' : '#fef2f2',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.875rem', color: '#0f172a' }}>
                            {formatClassDate(item.date)}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b', fontFamily: 'monospace' }}>
                            {item.date}
                          </div>
                        </div>

                        <span style={{
                          padding: '3px 8px',
                          borderRadius: 4,
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          background: isPresent ? '#dcfce7' : '#fee2e2',
                          color: isPresent ? '#15803d' : '#b91c1c'
                        }}>
                          {isPresent ? '✓ Present' : '✗ Absent'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Events History */}
          {tab === 'events' && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Event Attendance</h2>
              {(!cadetData.events || cadetData.events.length === 0) ? (
                <p style={{ color: '#6b7280' }}>No events recorded for this session.</p>
              ) : (
                <ul className="cadet-events-list">
                  {cadetData.events.map((event, index) => (
                    <li key={index} className="cadet-event-item">
                      <div className="cadet-event-content">
                        <span className="cadet-event-name">{event.event_name}</span>
                        {event.date && (
                          <span className="cadet-event-date">
                            {new Date(event.date).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric'
                            })}
                          </span>
                        )}
                      </div>
                      <span className="cadet-event-badge">Attended</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Tab 4: Camps History */}
          {tab === 'camps' && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Camp Attendance</h2>
              {(!cadetData.camps || cadetData.camps.length === 0) ? (
                <p style={{ color: '#6b7280' }}>No camps recorded for this session.</p>
              ) : (
                <ul className="cadet-events-list">
                  {cadetData.camps.map((camp, index) => (
                    <li key={index} className="cadet-event-item">
                      <div className="cadet-event-content">
                        <span className="cadet-event-name">{camp.camp_name || camp.event_name}</span>
                        {camp.created_at && (
                          <span className="cadet-event-date">
                            {new Date(camp.created_at).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric'
                            })}
                          </span>
                        )}
                      </div>
                      <span className="cadet-event-badge" style={{ background: '#e0e7ff', color: '#3730a3' }}>
                        Camp Completed
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Tab 5: Personal QR Code */}
          {tab === 'qr' && (
            <div className="card" style={{ maxWidth: 440, margin: '0 auto', textAlign: 'center', padding: 24 }}>
              <h2 style={{ marginTop: 0 }}>My Cadet ID (QR Code)</h2>
              <p style={{ color: '#6b7280', marginBottom: 16 }}>
                Present this QR code to the 2IC or Scanner Staff to mark your attendance.
              </p>

              {qrDataUrl ? (
                <div style={{
                  padding: 16,
                  background: '#ffffff',
                  borderRadius: 12,
                  display: 'inline-block',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.05)'
                }}>
                  <img
                    src={qrDataUrl}
                    alt="Cadet QR Code"
                    style={{ width: 220, height: 220, display: 'block', margin: '0 auto' }}
                  />
                  <div style={{ marginTop: 8, fontWeight: 700, color: '#0f172a', fontSize: '1rem' }}>
                    {cadetData.name}
                  </div>
                  <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                    {cadetData.reg_no}
                  </div>
                </div>
              ) : (
                <p>Generating QR code...</p>
              )}

              {qrDataUrl && (
                <div style={{ marginTop: 18 }}>
                  <a
                    className="btn primary"
                    href={qrDataUrl}
                    download={`cadet_${cadetData.reg_no}_qr.png`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    ⬇️ Download QR Code
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Tab 6: Rank Scope / Team View */}
          {tab === 'rank-scope' && hasRankScope && (
            <div className="card">
              <div className="rank-scope-header" style={{ marginBottom: 16 }}>
                <h2 style={{ margin: 0 }}>{scopeLabel}: {scopeValue}</h2>
                <div className="rank-scope-meta" style={{ color: '#64748b', fontSize: '0.88rem', marginTop: 4 }}>
                  <span>Rank: <strong>{rankScope.rank}</strong></span>
                  {rankScope.team && <span> &bull; Team: <strong>{rankScope.team}</strong></span>}
                </div>
              </div>

              {isSUO && (
                <div className="rank-scope-filters" style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
                  <select
                    className="select"
                    value={scopeYearFilter}
                    onChange={e => setScopeYearFilter(e.target.value)}
                  >
                    <option value="">All Years</option>
                    <option value="1st">1st Year</option>
                    <option value="2nd">2nd Year</option>
                    <option value="3rd">3rd Year</option>
                  </select>

                  <select
                    className="select"
                    value={scopeSchoolFilter}
                    onChange={e => setScopeSchoolFilter(e.target.value)}
                  >
                    <option value="">All Schools</option>
                    {scopeSchools.map(school => (
                      <option key={school} value={school}>{school}</option>
                    ))}
                  </select>
                </div>
              )}

              {canRenderScopeTable ? (
                rankScopeCadets.length === 0 ? (
                  <p style={{ color: '#6b7280' }}>{scopeEmptyMessage}</p>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Reg No</th>
                          <th>Name</th>
                          <th>Mobile</th>
                          <th>Course</th>
                          <th>Year</th>
                          <th>Attendance %</th>
                          <th>Events</th>
                          <th>Camps</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rankScopeCadets.map(cadet => {
                          const mobile = cadet.mobile_number || cadet.mobile;
                          return (
                            <tr key={cadet.reg_no}>
                              <td>{cadet.reg_no}</td>
                              <td>{cadet.name}</td>
                              <td>
                                {mobile ? (
                                  <a
                                    href={`tel:${String(mobile).replace(/[^\d+]/g, '')}`}
                                    className="phone-link"
                                    title={`Call ${cadet.name} (${mobile})`}
                                  >
                                    <span>{mobile}</span>
                                  </a>
                                ) : '-'}
                              </td>
                              <td>{cadet.course || '-'}</td>
                              <td>{cadet.year_in_ncc || '-'}</td>
                              <td>{cadet.attendance}</td>
                              <td className="cell-events">
                                {((cadet.events || []).length > 0) ? (
                                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                    <span>{(cadet.events || []).length}</span>
                                    <button
                                      className="btn small"
                                      type="button"
                                      onClick={() => {
                                        setModalEvents(cadet.events || []);
                                        setModalEventsTitle(`${cadet.name} — Events`);
                                        setShowEventsModal(true);
                                      }}
                                    >
                                      View
                                    </button>
                                  </div>
                                ) : '-'}
                              </td>
                              <td className="cell-events">
                                {((cadet.camps || []).length > 0) ? (
                                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                                    <span>{(cadet.camps || []).length}</span>
                                    <button
                                      className="btn small"
                                      type="button"
                                      onClick={() => {
                                        setModalEvents(cadet.camps || []);
                                        setModalEventsTitle(`${cadet.name} — Camps`);
                                        setShowEventsModal(true);
                                      }}
                                    >
                                      View
                                    </button>
                                  </div>
                                ) : '-'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : null}
            </div>
          )}

          {/* Tab 7: 2IC Mark Attendance (QR Scanner) */}
          {tab === 'mark-attendance' && is2ic && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Mark Attendance (2IC Staff)</h2>
              <div style={{ maxWidth: 640, margin: '0 auto' }}>
                <h3 style={{ marginTop: 0 }}>2IC QR Code Attendance</h3>
                <p style={{ color: '#6b7280', marginTop: 0, fontSize: '0.9rem' }}>
                  Scan cadet QR codes for Class, Event, or Camp attendance.
                </p>

                <div className="form-row" style={{ marginBottom: 14 }}>
                  <label style={{ fontWeight: 600, display: 'block', marginBottom: 4 }}>Attendance Type</label>
                  <select
                    className="select"
                    value={markType}
                    onChange={e => setMarkType(e.target.value)}
                  >
                    <option value="class">Regular Class</option>
                    <option value="event">Special Event</option>
                    <option value="camp">Training Camp</option>
                  </select>
                </div>

                <ErrorBoundary fallbackTitle="QR Scanner Error">
                  <QrScanner
                    mode={markType}
                    onStatus={setMarkStatus}
                  />
                </ErrorBoundary>

                {markStatus && (
                  <div style={{
                    marginTop: 12,
                    padding: '10px 14px',
                    borderRadius: 8,
                    background: String(markStatus).toLowerCase().includes('already') ? '#fef3c7' : '#f0fdf4',
                    border: `1px solid ${String(markStatus).toLowerCase().includes('already') ? '#fde68a' : '#bbf7d0'}`,
                    color: String(markStatus).toLowerCase().includes('already') ? '#92400e' : '#166534',
                    fontWeight: 600,
                    fontSize: '0.9rem'
                  }}>
                    {String(markStatus)}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 8: 2IC Export Attendance */}
          {tab === 'export-attendance' && is2ic && (
            <div className="card">
              <ExportAttendance />
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Quick-Bar */}
      <nav className="admin-mobile-bottom-bar" aria-label="Cadet Mobile Quick Navigation">
        <button
          type="button"
          className={`admin-mobile-nav-item ${tab === 'details' ? 'active' : ''}`}
          onClick={() => handleSelectTab('details')}
          aria-label="Profile"
        >
          <CadetNavIcon icon="profile" />
          <span>Profile</span>
        </button>

        <button
          type="button"
          className={`admin-mobile-nav-item ${tab === 'attendance' ? 'active' : ''}`}
          onClick={() => handleSelectTab('attendance')}
          aria-label="Attendance"
        >
          <CadetNavIcon icon="attendance" />
          <span>Attendance</span>
        </button>

        {is2ic && (
          <button
            type="button"
            className={`admin-mobile-nav-item ${tab === 'mark-attendance' ? 'active' : ''}`}
            onClick={() => handleSelectTab('mark-attendance')}
            aria-label="Mark Attendance"
          >
            <CadetNavIcon icon="mark-attendance" />
            <span>Mark Att</span>
          </button>
        )}

        <button
          type="button"
          className={`admin-mobile-nav-item ${tab === 'qr' ? 'active' : ''}`}
          onClick={() => handleSelectTab('qr')}
          aria-label="My QR"
        >
          <CadetNavIcon icon="qr" />
          <span>My QR</span>
        </button>

        <button
          type="button"
          className={`admin-mobile-nav-item ${mobileOpen ? 'active' : ''}`}
          onClick={() => setMobileOpen(prev => !prev)}
          aria-label="More options"
        >
          <CadetNavIcon icon="menu" />
          <span>Menu</span>
        </button>
      </nav>

      {/* Events Modal */}
      {showEventsModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal">
            <h3 style={{ marginTop: 0 }}>{modalEventsTitle || 'Events'}</h3>
            {modalEvents.length === 0 ? (
              <p style={{ color: '#6b7280' }}>No events recorded yet.</p>
            ) : (
              <ul>
                {modalEvents.map((ev, i) => (
                  <li key={i}>{ev.event_name || ev.camp_name || ev}</li>
                ))}
              </ul>
            )}
            <div className="modal-actions" style={{ marginTop: 16 }}>
              <button className="btn primary" onClick={() => setShowEventsModal(false)} type="button">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
