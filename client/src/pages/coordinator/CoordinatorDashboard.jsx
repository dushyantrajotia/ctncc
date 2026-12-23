import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useNavigate } from 'react-router-dom';
import {
  fetchCoordinatorCadets,
  fetchCoordinatorTodayAttendance,
  downloadCoordinatorTodayAttendance,
  coordinatorLogout,
  fetchSessions,
} from '../../api/api.js';
import { handleCadetPhotoError } from '../../utils/photoHelper.js';
import { useToast } from '../../context/ToastContext.jsx';
import NccLoader from '../../components/NccLoader.jsx';

const COLUMNS_CONFIG = [
  { key: 'photo_url', label: 'Photo', defaultVisible: false },
  { key: 'reg_no', label: 'Reg. No.', defaultVisible: true },
  { key: 'rank', label: 'Rank', defaultVisible: false },
  { key: 'name', label: 'Name', defaultVisible: true },
  { key: 'father_name', label: "Father's Name", defaultVisible: false },
  { key: 'mother_name', label: "Mother's Name", defaultVisible: false },
  { key: 'mobile_number', label: 'Mobile Number', defaultVisible: true },
  { key: 'parents_mobile', label: "Parent's Mobile", defaultVisible: false },
  { key: 'sem', label: 'Sem', defaultVisible: true },
  { key: 'course', label: 'Course', defaultVisible: true },
  { key: 'year_in_ncc', label: 'Year in NCC', defaultVisible: true },
  { key: 'attendance', label: 'Attendance', defaultVisible: true },
];

const DEFAULT_VISIBILITY = Object.fromEntries(
  COLUMNS_CONFIG.map(({ key, defaultVisible }) => [key, defaultVisible])
);

function CoordinatorNavIcon({ icon }) {
  switch (icon) {
    case 'cadets':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'export':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
      );
    case 'menu':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      );
    case 'logout':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
    default:
      return null;
  }
}

export default function CoordinatorDashboard() {
  const { coordinatorData, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [cadets, setCadets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [todayStatus, setTodayStatus] = useState({
    loading: true,
    hasClassToday: false,
    count: 0,
    date: '',
    message: '',
  });
  const [downloadingToday, setDownloadingToday] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [detainedOnly, setDetainedOnly] = useState(false);
  const [sortBy, setSortBy] = useState('year_in_ncc');
  const [sortDirection, setSortDirection] = useState('asc');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [selectedCadet, setSelectedCadet] = useState(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [columnVisibility, setColumnVisibility] = useState(DEFAULT_VISIBILITY);

  // Shell navigation state (matching AdminLayout & CadetDashboard)
  const [currentSessionLabel, setCurrentSessionLabel] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('ctncc_coord_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('ctncc_coord_sidebar_collapsed', String(collapsed));
    } catch {}
  }, [collapsed]);

  useEffect(() => {
    fetchSessions()
      .then((res) => {
        if (res?.currentSession) setCurrentSessionLabel(res.currentSession);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadCadets();
  }, [yearFilter]);

  useEffect(() => {
    loadTodayAttendance();
  }, []);

  const loadTodayAttendance = async () => {
    try {
      setTodayStatus((prev) => ({ ...prev, loading: true }));
      const res = await fetchCoordinatorTodayAttendance();
      setTodayStatus({
        loading: false,
        hasClassToday: Boolean(res?.hasClassToday),
        count: Number(res?.count || 0),
        date: res?.date || '',
        message: res?.message || (res?.hasClassToday ? '' : 'No class today'),
      });
    } catch {
      setTodayStatus({
        loading: false,
        hasClassToday: false,
        count: 0,
        date: '',
        message: 'No class today',
      });
    }
  };

  const loadCadets = async () => {
    try {
      setLoading(true);
      setError('');
      const response = await fetchCoordinatorCadets({
        year_in_ncc: yearFilter,
      });
      setCadets(response?.cadets || []);
    } catch (err) {
      setError(err.message || 'Failed to load department cadets');
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshAll = () => {
    loadCadets();
    loadTodayAttendance();
  };

  const handleDownloadTodayAttendance = async () => {
    try {
      setDownloadingToday(true);
      await downloadCoordinatorTodayAttendance();
      toast.success("Downloaded today's present cadets.");
      loadTodayAttendance();
    } catch (err) {
      const msg = err?.message || 'No class today';
      if (err?.hasClassToday === false || msg.toLowerCase().includes('no class today')) {
        setTodayStatus({
          loading: false,
          hasClassToday: false,
          count: 0,
          date: err?.date || todayStatus.date,
          message: 'No class today',
        });
        toast.info('No class today');
      } else {
        toast.error(msg);
      }
    } finally {
      setDownloadingToday(false);
    }
  };

  const handleLogout = async () => {
    try {
      await coordinatorLogout();
    } catch {}
    logout();
    navigate('/login');
  };

  const toggleColumn = (key) => {
    setColumnVisibility((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSort = (columnKey) => {
    if (sortBy === columnKey) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(columnKey);
      setSortDirection('asc');
    }
  };

  const getYearOrder = (yearStr) => {
    const s = String(yearStr || '').toLowerCase();
    if (s.includes('1')) return 1;
    if (s.includes('2')) return 2;
    if (s.includes('3')) return 3;
    return 9;
  };

  const getAttendanceValue = (cadet) => {
    const val = parseFloat(String(cadet?.attendance || '').replace('%', ''));
    return Number.isNaN(val) ? 0 : val;
  };

  const isDetained = (cadet) => getAttendanceValue(cadet) < 75;

  const summary = useMemo(() => {
    const years = { '1st': 0, '2nd': 0, '3rd': 0 };
    let detained = 0;

    cadets.forEach((c) => {
      const y = String(c.year_in_ncc || '').trim();
      if (y.includes('1')) years['1st']++;
      else if (y.includes('2')) years['2nd']++;
      else if (y.includes('3')) years['3rd']++;
      if (isDetained(c)) detained++;
    });

    return {
      total: cadets.length,
      detained,
      eligible: Math.max(0, cadets.length - detained),
      years,
    };
  }, [cadets]);

  const filteredAndSortedCadets = useMemo(() => {
    let result = [...cadets];

    if (detainedOnly) {
      result = result.filter(isDetained);
    }

    const q = searchTerm.trim().toLowerCase();
    if (q) {
      result = result.filter((c) =>
        String(c.reg_no || '').toLowerCase().includes(q) ||
        String(c.name || '').toLowerCase().includes(q) ||
        String(c.course || '').toLowerCase().includes(q) ||
        String(c.sem || '').toLowerCase().includes(q) ||
        String(c.mobile_number || '').toLowerCase().includes(q) ||
        String(c.father_name || '').toLowerCase().includes(q) ||
        String(c.mother_name || '').toLowerCase().includes(q) ||
        String(c.parents_mobile || '').toLowerCase().includes(q)
      );
    }

    result.sort((a, b) => {
      const valA = a[sortBy] || '';
      const valB = b[sortBy] || '';

      if (sortBy === 'year_in_ncc') {
        const orderA = getYearOrder(valA);
        const orderB = getYearOrder(valB);
        if (orderA !== orderB) {
          return sortDirection === 'asc' ? orderA - orderB : orderB - orderA;
        }
        return String(a.name || '').localeCompare(String(b.name || ''));
      }

      if (sortBy === 'attendance') {
        const numA = getAttendanceValue(a);
        const numB = getAttendanceValue(b);
        if (numA !== numB) {
          return sortDirection === 'asc' ? numA - numB : numB - numA;
        }
      }

      if (sortBy === 'sem') {
        const numA = parseInt(String(valA).replace(/\D/g, ''), 10) || 0;
        const numB = parseInt(String(valB).replace(/\D/g, ''), 10) || 0;
        if (numA !== numB) {
          return sortDirection === 'asc' ? numA - numB : numB - numA;
        }
      }

      const comp = String(valA).localeCompare(String(valB), undefined, { numeric: true, sensitivity: 'base' });
      return sortDirection === 'asc' ? comp : -comp;
    });

    return result;
  }, [cadets, searchTerm, sortBy, sortDirection, detainedOnly]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSortedCadets.length / pageSize));
  const pagedCadets = filteredAndSortedCadets.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    setPage(1);
  }, [searchTerm, yearFilter, sortBy, sortDirection, detainedOnly]);

  const exportToCSV = () => {
    if (!filteredAndSortedCadets.length) return;

    const headers = [
      'Registration Number',
      'Name',
      'Rank',
      'Year in NCC',
      'Course',
      'Semester',
      'Mobile Number',
      "Father's Name",
      "Mother's Name",
      "Parent's Mobile",
      'Attendance Percentage',
      'Detention Status',
      'School',
    ];

    const rows = filteredAndSortedCadets.map((c) => [
      c.reg_no,
      `"${(c.name || '').replace(/"/g, '""')}"`,
      c.rank || 'CDT',
      c.year_in_ncc || '',
      `"${(c.course || '').replace(/"/g, '""')}"`,
      c.sem || '',
      c.mobile_number || '',
      `"${(c.father_name || '').replace(/"/g, '""')}"`,
      `"${(c.mother_name || '').replace(/"/g, '""')}"`,
      c.parents_mobile || '',
      c.attendance || '0%',
      isDetained(c) ? 'Detained (< 75%)' : 'Eligible (>= 75%)',
      `"${(c.school || coordinatorData?.school || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filename = `${(coordinatorData?.shortCode || 'department')}_cadets_${detainedOnly ? 'detained_' : ''}${new Date().toISOString().slice(0, 10)}.csv`;
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const openCadetDetails = (cadet) => {
    setSelectedCadet(cadet);
    setShowDetailModal(true);
  };

  const deptLabel = coordinatorData?.department || coordinatorData?.school || 'Department Portal';
  const shortCode = coordinatorData?.shortCode || 'DEPT';

  return (
    <div className="admin-portal-shell">
      {/* Mobile Drawer Backdrop */}
      <div
        className={`admin-mobile-backdrop ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      {/* Sidebar matching Admin & Cadet Portals */}
      <aside
        className={`admin-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Coordinator Navigation"
      >
        <div className="admin-sidebar-header">
          <div className="admin-sidebar-brand" title={deptLabel}>
            <img src="/ncc_logo.png" alt="NCC Logo" />
            {!collapsed && (
              <div className="admin-sidebar-brand-text">
                <h2>CTU — NCC</h2>
                <span>{shortCode} Coordinator</span>
              </div>
            )}
          </div>

          <button
            type="button"
            className="admin-sidebar-collapse-btn"
            onClick={() => setCollapsed((prev) => !prev)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? '»' : '«'}
          </button>
        </div>

        <div className="admin-sidebar-body">
          <div className="admin-nav-group">
            <div className="admin-nav-group-title">
              {collapsed ? '•' : 'Department'}
            </div>

            <button
              type="button"
              className="admin-nav-btn active"
              onClick={() => setMobileOpen(false)}
              title={collapsed ? 'Cadet Directory' : undefined}
            >
              <div className="admin-nav-icon-wrap">
                <CoordinatorNavIcon icon="cadets" />
              </div>
              {!collapsed && <span>Cadet Directory</span>}
            </button>
          </div>
        </div>

        <div className="admin-sidebar-footer">
          {!collapsed && (
            <div className="admin-user-pill">
              <div className="admin-user-avatar">{shortCode.slice(0, 2)}</div>
              <div className="admin-user-details">
                <div className="admin-user-name" title={deptLabel}>{deptLabel}</div>
                <div className="admin-user-role">{coordinatorData?.username || 'Coordinator'}</div>
              </div>
            </div>
          )}

          <button
            type="button"
            className="admin-logout-btn"
            onClick={handleLogout}
            title="Sign out of Coordinator Portal"
          >
            <div className="admin-nav-icon-wrap">
              <CoordinatorNavIcon icon="logout" />
            </div>
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="admin-main-viewport">
        <header className="admin-topbar">
          <div className="admin-topbar-left">
            <button
              type="button"
              className="admin-topbar-mobile-toggle"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation drawer"
            >
              ☰
            </button>

            <div className="admin-breadcrumb">
              <span className="admin-breadcrumb-section">{shortCode}</span>
              <span className="admin-breadcrumb-separator">/</span>
              <span className="admin-breadcrumb-active">Cadet Directory</span>
            </div>
          </div>

          <div className="admin-topbar-right">
            <div className="admin-session-badge" title="Active academic attendance session">
              <span className="admin-session-dot" />
              <span>{currentSessionLabel ? `Session ${currentSessionLabel}` : 'Active Session'}</span>
            </div>
          </div>
        </header>

        <main className="admin-content-area">
          <div className="cadet-management">
            {/* Page Header */}
            <div className="page-header-row">
              <div>
                <h2>Department Cadet Directory</h2>
                <p className="text-muted" style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
                  {coordinatorData?.school || deptLabel}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn secondary small"
                  onClick={handleRefreshAll}
                  disabled={loading}
                >
                  ↻ Refresh
                </button>
                <button
                  type="button"
                  className="btn secondary small"
                  onClick={handleDownloadTodayAttendance}
                  disabled={downloadingToday}
                  title="Download today's present cadets in your department"
                >
                  {downloadingToday
                    ? 'Downloading...'
                    : todayStatus.hasClassToday
                      ? `📅 Download Today's Attendance (${todayStatus.count})`
                      : "📅 Download Today's Attendance"}
                </button>
                <button
                  type="button"
                  className="btn primary small"
                  onClick={exportToCSV}
                  disabled={!filteredAndSortedCadets.length}
                >
                  📥 Export CSV
                </button>
              </div>
            </div>

            {!todayStatus.loading && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                  padding: '10px 14px',
                  marginBottom: 14,
                  borderRadius: 10,
                  border: `1px solid ${todayStatus.hasClassToday ? '#bbf7d0' : '#e2e8f0'}`,
                  background: todayStatus.hasClassToday ? '#f0fdf4' : '#f8fafc',
                  color: todayStatus.hasClassToday ? '#166534' : '#475569',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                }}
              >
                <span>
                  {todayStatus.hasClassToday
                    ? `Today's Class (${todayStatus.date}): ${todayStatus.count} present cadet${todayStatus.count === 1 ? '' : 's'} in ${shortCode}`
                    : `Today's Class${todayStatus.date ? ` (${todayStatus.date})` : ''}: No class today`}
                </span>
                {todayStatus.hasClassToday && (
                  <button
                    type="button"
                    className="btn small primary"
                    onClick={handleDownloadTodayAttendance}
                    disabled={downloadingToday}
                  >
                    {downloadingToday ? 'Downloading...' : 'Download Present List (.xlsx)'}
                  </button>
                )}
              </div>
            )}

            {/* Compact Summary Cards */}
            <div className="stats-grid">
              <div className="stat-card">
                <div className="stat-value">{summary.total}</div>
                <div className="stat-label">Total Enrolled</div>
              </div>
              <div className="stat-card">
                <div className="stat-value" style={{ color: '#15803d' }}>{summary.eligible}</div>
                <div className="stat-label">Eligible (&ge; 75%)</div>
              </div>
              <div className="stat-card">
                <div className="stat-value" style={{ color: summary.detained > 0 ? '#a41623' : '#15803d' }}>
                  {summary.detained}
                </div>
                <div className="stat-label">Detained (&lt; 75%)</div>
              </div>
              <div className="stat-card">
                <div className="stat-value" style={{ fontSize: '1.05rem', lineHeight: 1.5, color: '#05668d' }}>
                  1st: {summary.years['1st']} &bull; 2nd: {summary.years['2nd']} &bull; 3rd: {summary.years['3rd']}
                </div>
                <div className="stat-label">Strength by NCC Year</div>
              </div>
            </div>

            {/* Filters aligned with Admin Cadet Directory */}
            <div className="form-row" style={{ marginBottom: 14 }}>
              <div className="form-group">
                <label>Year in NCC</label>
                <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
                  <option value="">All Years</option>
                  <option value="1st">1st Year</option>
                  <option value="2nd">2nd Year</option>
                  <option value="3rd">3rd Year</option>
                </select>
              </div>

              <div className="form-group">
                <label>Sort By</label>
                <select
                  value={`${sortBy}-${sortDirection}`}
                  onChange={(e) => {
                    const [k, d] = e.target.value.split('-');
                    setSortBy(k);
                    setSortDirection(d);
                  }}
                >
                  <option value="year_in_ncc-asc">Year in NCC (1st → 3rd)</option>
                  <option value="year_in_ncc-desc">Year in NCC (3rd → 1st)</option>
                  <option value="attendance-asc">Attendance (Low → High)</option>
                  <option value="attendance-desc">Attendance (High → Low)</option>
                  <option value="name-asc">Name (A → Z)</option>
                  <option value="reg_no-asc">Reg. No. (Ascending)</option>
                  <option value="sem-asc">Semester (Low → High)</option>
                  <option value="course-asc">Course (A → Z)</option>
                </select>
              </div>

              <div className="form-group" style={{ alignSelf: 'flex-end' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={detainedOnly}
                    onChange={(e) => setDetainedOnly(e.target.checked)}
                    style={{ width: 'auto' }}
                  />
                  Detained only (&lt; 75%)
                </label>
              </div>
            </div>

            {error && <div className="error">{error}</div>}

            {/* Clean Column Selector matching Admin */}
            <div className="card" style={{ marginBottom: 12 }}>
              <div className="form-row" style={{ marginBottom: 0, flexWrap: 'wrap', gap: '8px 14px' }}>
                {COLUMNS_CONFIG.map(({ key, label }) => (
                  <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(columnVisibility[key])}
                      onChange={() => toggleColumn(key)}
                      style={{ width: 'auto' }}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            {/* Search Bar */}
            <div className="search-bar" style={{ marginBottom: 12 }}>
              <input
                type="text"
                placeholder="Search by reg no, name, mobile, course..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="search-input"
              />
              <span className="search-count">
                Showing {filteredAndSortedCadets.length} of {cadets.length} cadets
              </span>
            </div>

            {/* Table */}
            {loading ? (
              <NccLoader label="Loading department cadets" />
            ) : filteredAndSortedCadets.length === 0 ? (
              <div className="empty-state">
                <p>No cadets found matching your filters.</p>
                {detainedOnly && (
                  <button
                    type="button"
                    className="btn small primary"
                    onClick={() => setDetainedOnly(false)}
                    style={{ marginTop: 8 }}
                  >
                    Show All Cadets
                  </button>
                )}
              </div>
            ) : (
              <div className="table-container">
                <table className="data-table">
                  <thead>
                    <tr>
                      {columnVisibility.photo_url && <th>Photo</th>}
                      {columnVisibility.reg_no && (
                        <th onClick={() => handleSort('reg_no')} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          Reg. No. {sortBy === 'reg_no' && (sortDirection === 'asc' ? '▲' : '▼')}
                        </th>
                      )}
                      {columnVisibility.rank && (
                        <th onClick={() => handleSort('rank')} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          Rank {sortBy === 'rank' && (sortDirection === 'asc' ? '▲' : '▼')}
                        </th>
                      )}
                      {columnVisibility.name && (
                        <th onClick={() => handleSort('name')} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          Name {sortBy === 'name' && (sortDirection === 'asc' ? '▲' : '▼')}
                        </th>
                      )}
                      {columnVisibility.father_name && (
                        <th onClick={() => handleSort('father_name')} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          Father&apos;s Name {sortBy === 'father_name' && (sortDirection === 'asc' ? '▲' : '▼')}
                        </th>
                      )}
                      {columnVisibility.mother_name && (
                        <th onClick={() => handleSort('mother_name')} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          Mother&apos;s Name {sortBy === 'mother_name' && (sortDirection === 'asc' ? '▲' : '▼')}
                        </th>
                      )}
                      {columnVisibility.mobile_number && <th>Mobile</th>}
                      {columnVisibility.parents_mobile && <th>Parent&apos;s Mobile</th>}
                      {columnVisibility.sem && (
                        <th onClick={() => handleSort('sem')} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          Sem {sortBy === 'sem' && (sortDirection === 'asc' ? '▲' : '▼')}
                        </th>
                      )}
                      {columnVisibility.course && (
                        <th onClick={() => handleSort('course')} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          Course {sortBy === 'course' && (sortDirection === 'asc' ? '▲' : '▼')}
                        </th>
                      )}
                      {columnVisibility.year_in_ncc && (
                        <th onClick={() => handleSort('year_in_ncc')} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          Year {sortBy === 'year_in_ncc' && (sortDirection === 'asc' ? '▲' : '▼')}
                        </th>
                      )}
                      {columnVisibility.attendance && (
                        <th onClick={() => handleSort('attendance')} style={{ cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          Attendance {sortBy === 'attendance' && (sortDirection === 'asc' ? '▲' : '▼')}
                        </th>
                      )}
                      <th style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedCadets.map((cadet) => {
                      const detained = isDetained(cadet);
                      return (
                        <tr key={cadet.reg_no}>
                          {columnVisibility.photo_url && (
                            <td>
                              <img
                                src={(cadet.photo_url || '').trim() ? cadet.photo_url : '/default-avatar.svg'}
                                alt={cadet.name || cadet.reg_no}
                                data-reg-no={cadet.reg_no}
                                onError={(e) => handleCadetPhotoError(e, '/default-avatar.svg')}
                                style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', border: '1px solid #cbd5e1' }}
                              />
                            </td>
                          )}
                          {columnVisibility.reg_no && (
                            <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                              <button
                                type="button"
                                onClick={() => openCadetDetails(cadet)}
                                style={{
                                  background: 'none',
                                  border: 0,
                                  padding: 0,
                                  color: '#143f6b',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  textDecoration: 'underline',
                                  fontSize: 'inherit',
                                }}
                              >
                                {cadet.reg_no}
                              </button>
                            </td>
                          )}
                          {columnVisibility.rank && <td>{cadet.rank || 'CDT'}</td>}
                          {columnVisibility.name && <td style={{ fontWeight: 600 }}>{cadet.name}</td>}
                          {columnVisibility.father_name && <td>{cadet.father_name || '-'}</td>}
                          {columnVisibility.mother_name && <td>{cadet.mother_name || '-'}</td>}
                          {columnVisibility.mobile_number && (
                            <td>
                              {cadet.mobile_number ? (
                                <a
                                  href={`tel:${String(cadet.mobile_number).replace(/[^\d+]/g, '')}`}
                                  className="phone-link"
                                  title={`Call ${cadet.name} (${cadet.mobile_number})`}
                                >
                                  <span>{cadet.mobile_number}</span>
                                </a>
                              ) : '-'}
                            </td>
                          )}
                          {columnVisibility.parents_mobile && (
                            <td>
                              {cadet.parents_mobile ? (
                                <a
                                  href={`tel:${String(cadet.parents_mobile).replace(/[^\d+]/g, '')}`}
                                  className="phone-link"
                                  title={`Call parent of ${cadet.name} (${cadet.parents_mobile})`}
                                >
                                  <span>{cadet.parents_mobile}</span>
                                </a>
                              ) : '-'}
                            </td>
                          )}
                          {columnVisibility.sem && <td>{cadet.sem || '-'}</td>}
                          {columnVisibility.course && <td>{cadet.course || '-'}</td>}
                          {columnVisibility.year_in_ncc && <td>{cadet.year_in_ncc || '-'}</td>}
                          {columnVisibility.attendance && (
                            <td>
                              <span
                                style={{
                                  display: 'inline-block',
                                  padding: '3px 8px',
                                  borderRadius: 4,
                                  fontSize: '0.85rem',
                                  fontWeight: 700,
                                  background: detained ? '#fee2e2' : '#dcfce7',
                                  color: detained ? '#b91c1c' : '#15803d',
                                  border: `1px solid ${detained ? '#fecaca' : '#bbf7d0'}`,
                                }}
                              >
                                {cadet.attendance || '0.00%'}
                              </span>
                            </td>
                          )}
                          <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              onClick={() => openCadetDetails(cadet)}
                              className="btn small secondary"
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="pagination-row">
                <button
                  type="button"
                  className="btn small"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                >
                  Previous
                </button>
                <span className="text-muted">Page {page} of {totalPages}</span>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Quick-Bar */}
      <nav className="admin-mobile-bottom-bar" aria-label="Coordinator Mobile Navigation">
        <button
          type="button"
          className="admin-mobile-nav-item active"
          onClick={() => setMobileOpen(false)}
          aria-label="Cadet Directory"
        >
          <CoordinatorNavIcon icon="cadets" />
          <span>Cadets</span>
        </button>

        <button
          type="button"
          className="admin-mobile-nav-item"
          onClick={exportToCSV}
          disabled={!filteredAndSortedCadets.length}
          aria-label="Export CSV"
        >
          <CoordinatorNavIcon icon="export" />
          <span>Export</span>
        </button>

        <button
          type="button"
          className={`admin-mobile-nav-item ${mobileOpen ? 'active' : ''}`}
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Menu"
        >
          <CoordinatorNavIcon icon="menu" />
          <span>Menu</span>
        </button>
      </nav>

      {/* Cadet Detail Modal (same shared cadet info) */}
      {showDetailModal && selectedCadet && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => setShowDetailModal(false)}>
          <div className="modal" style={{ maxWidth: 600 }} onClick={(e) => e.stopPropagation()}>
            <div className="cadet-top-profile-header">
              <div className="cadet-photo-frame">
                <img
                  src={(selectedCadet.photo_url || '').trim() ? selectedCadet.photo_url : '/default-avatar.svg'}
                  alt={selectedCadet.name}
                  data-reg-no={selectedCadet.reg_no}
                  onError={(e) => handleCadetPhotoError(e, '/default-avatar.svg')}
                  className="cadet-photo-img"
                />
              </div>
              <div className="cadet-top-title-group">
                <h2>{selectedCadet.name}</h2>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
                  <span className="cadet-reg-num">{selectedCadet.reg_no}</span>
                  <span className="cadet-rank-pill">{selectedCadet.rank || 'CDT'}</span>
                  <span className={`cadet-status-pill ${isDetained(selectedCadet) ? 'short' : 'ok'}`}>
                    {selectedCadet.attendance || '0%'}
                  </span>
                </div>
              </div>
            </div>

            <div className="coord-detail-grid">
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>Year in NCC</span>
                <strong>{selectedCadet.year_in_ncc ? `${selectedCadet.year_in_ncc} Year` : '-'}</strong>
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>Course &amp; Sem</span>
                <strong>{selectedCadet.course || '-'} {selectedCadet.sem ? `(${selectedCadet.sem})` : ''}</strong>
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>School / Dept</span>
                <strong>{selectedCadet.school || coordinatorData?.school || '-'}</strong>
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>Wing (SD/SW)</span>
                <strong>{selectedCadet.sd_sw || '-'}</strong>
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>Mobile Number</span>
                {selectedCadet.mobile_number ? (
                  <a href={`tel:${String(selectedCadet.mobile_number).replace(/[^\d+]/g, '')}`} className="phone-link">
                    {selectedCadet.mobile_number}
                  </a>
                ) : <strong>-</strong>}
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>Parent&apos;s Mobile</span>
                {selectedCadet.parents_mobile ? (
                  <a href={`tel:${String(selectedCadet.parents_mobile).replace(/[^\d+]/g, '')}`} className="phone-link">
                    {selectedCadet.parents_mobile}
                  </a>
                ) : <strong>-</strong>}
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>Father&apos;s Name</span>
                <strong>{selectedCadet.father_name || '-'}</strong>
              </div>
              <div>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>Mother&apos;s Name</span>
                <strong>{selectedCadet.mother_name || '-'}</strong>
              </div>
              {selectedCadet.regimental_number && (
                <div>
                  <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>Regimental Number</span>
                  <strong>{selectedCadet.regimental_number}</strong>
                </div>
              )}
              {selectedCadet.blood_group && (
                <div>
                  <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>Blood Group</span>
                  <strong>{selectedCadet.blood_group}</strong>
                </div>
              )}
              {selectedCadet.date_of_birth && (
                <div>
                  <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>Date of Birth</span>
                  <strong>{selectedCadet.date_of_birth}</strong>
                </div>
              )}
            </div>

            {selectedCadet.address && (
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line)', fontSize: '0.88rem' }}>
                <span className="text-muted" style={{ display: 'block', fontSize: '0.78rem' }}>Home Address</span>
                <p style={{ margin: '4px 0 0' }}>{selectedCadet.address}</p>
              </div>
            )}

            <div className="modal-actions" style={{ marginTop: 18 }}>
              {selectedCadet.mobile_number && (
                <a
                  href={`tel:${String(selectedCadet.mobile_number).replace(/[^\d+]/g, '')}`}
                  className="btn primary"
                >
                  📞 Call Cadet
                </a>
              )}
              <button type="button" className="btn secondary" onClick={() => setShowDetailModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
