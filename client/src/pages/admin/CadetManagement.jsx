import React, { useState, useEffect } from 'react';
import { 
  addCadet, 
  updateCadet, 
  deleteCadet, 
  createCadetCredentials,
  updateRankAssignment,
  bulkImportCadets,
  bulkDeleteCadets,
  apiUrl,
} from '../../api/api.js';
import { fetchAdminClassAttendance } from '../../api/api.js';
import { handleCadetPhotoError } from '../../utils/photoHelper.js';
import { useToast } from '../../context/ToastContext.jsx';
import NccLoader from '../../components/NccLoader.jsx';

const RANK_OPTIONS = ['CDT', 'SUO', 'UO', 'SGT', 'CPL', 'LPCL'];
const TEAM_OPTIONS = [
  { value: '', label: 'None (Unassigned)' },
  { value: 'Alpha', label: 'Alpha' },
  { value: 'Bravo', label: 'Bravo' },
  { value: 'Charlie', label: 'Charlie' },
];

const DIRECTORY_COLUMNS = [
  { key: 'photo_url', label: 'Photo', defaultVisible: false },
  { key: 'regimental_number', label: 'Regimental No', defaultVisible: true },
  { key: 'rank', label: 'Rank', defaultVisible: true },
  { key: 'name', label: 'Name', defaultVisible: true },
  { key: 'father_name', label: 'Father Name', defaultVisible: true },
  { key: 'mother_name', label: 'Mother Name', defaultVisible: false },
  { key: 'address', label: 'Residential Address', defaultVisible: false },
  { key: 'date_of_birth', label: 'D.O.B', defaultVisible: false },
  { key: 'bank_account_number', label: 'Bank Acct No', defaultVisible: false },
  { key: 'ifsc_code', label: 'IFSC Code', defaultVisible: false },
  { key: 'blood_group', label: 'Blood Gp', defaultVisible: false },
  { key: 'mobile_number', label: 'Mob No', defaultVisible: true },
  { key: 'email_address', label: 'Email Address', defaultVisible: false },
  { key: 'parents_mobile', label: 'Parents Mob', defaultVisible: false },
  { key: 'aadhar_number', label: 'Aadhar No', defaultVisible: false },
  { key: 'reg_no', label: 'URN (Reg No)', defaultVisible: false },
  { key: 'course', label: 'Course', defaultVisible: true },
  { key: 'school', label: 'School', defaultVisible: true },
  { key: 'sem', label: 'Sem', defaultVisible: false },
  { key: 'team', label: 'Team', defaultVisible: false },
  { key: 'prev_year1_attendance', label: '1st Yr Att', defaultVisible: false },
  { key: 'prev_year2_attendance', label: '2nd Yr Att', defaultVisible: false },
];

const DEFAULT_COLUMN_VISIBILITY = Object.fromEntries(
  DIRECTORY_COLUMNS.map(({ key, defaultVisible }) => [key, defaultVisible])
);

function renderPhoneCell(number, title) {
  if (!number) return '-';
  return (
    <a
      href={`tel:${String(number).replace(/[^\d+]/g, '')}`}
      className="phone-link"
      title={title}
    >
      <svg
        className="phone-icon"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
      </svg>
      <span>{number}</span>
    </a>
  );
}

function normalizeNccYear(yearValue) {
  const raw = String(yearValue || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.startsWith('1')) return '1st';
  if (raw.startsWith('2')) return '2nd';
  if (raw.startsWith('3')) return '3rd';
  return '';
}

function getCadetWing(cadet) {
  const regt = String(cadet?.regimental_number || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (regt.includes('SDIA') || /^PB\d+SD/.test(regt)) return 'SD';
  if (regt.includes('SWIA') || /^PB\d+SW/.test(regt)) return 'SW';
  const explicit = String(cadet?.sd_sw || '').trim().toUpperCase();
  if (explicit === 'SD' || explicit === 'SW') return explicit;
  return '';
}

function parseAttendancePercent(value) {
  const num = parseFloat(String(value || '').replace('%', ''));
  return Number.isFinite(num) ? num : 0;
}

function calculateCadetPoints(cadet) {
  const attPercent = parseAttendancePercent(cadet?.attendance);
  const eventsCount = Array.isArray(cadet?.events) ? cadet.events.length : 0;
  const attPoints = attPercent / 10;
  const eventPoints = eventsCount * 0.5;
  const total = Number((attPoints + eventPoints).toFixed(2));
  return { total, attPoints, eventPoints };
}

function getDirectoryAttendanceValue(cadet, key) {
  const direct = cadet?.[key];
  if (direct != null && String(direct).trim() !== '') return direct;
  const yearBucket = normalizeNccYear(cadet?.year_in_ncc);
  if (key === 'prev_year1_attendance' && yearBucket === '1st') {
    return cadet?.attendance || '0.00%';
  }
  if (key === 'prev_year2_attendance' && yearBucket === '2nd') {
    return cadet?.attendance || '0.00%';
  }
  return '';
}

function renderAttendanceBadge(value) {
  if (value == null || String(value).trim() === '') return '-';
  const attVal = parseFloat(String(value).replace('%', ''));
  const isDetained = !Number.isNaN(attVal) && attVal < 75;
  return (
    <span className={`att-badge ${isDetained ? 'att-badge-detained' : 'att-badge-ok'}`} style={{
      display: 'inline-block',
      padding: '3px 8px',
      borderRadius: 4,
      fontSize: '0.85rem',
      fontWeight: 700,
      background: isDetained ? '#fee2e2' : '#dcfce7',
      color: isDetained ? '#b91c1c' : '#15803d',
      border: `1px solid ${isDetained ? '#fecaca' : '#bbf7d0'}`
    }}>
      {value}
    </span>
  );
}

function renderDirectoryCell(cadet, key) {
  switch (key) {
    case 'photo_url':
      return (
        <img
          src={(cadet.photo_url || '').trim() ? cadet.photo_url : '/default-avatar.svg'}
          alt={cadet.name || cadet.reg_no}
          data-reg-no={cadet.reg_no}
          onError={(e) => handleCadetPhotoError(e, '/default-avatar.svg')}
          style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', border: '1px solid #d4dbe8' }}
        />
      );
    case 'rank':
      return cadet.rank || 'CDT';
    case 'mobile_number':
      return renderPhoneCell(cadet.mobile_number, `Call ${cadet.name} (${cadet.mobile_number})`);
    case 'parents_mobile':
      return renderPhoneCell(cadet.parents_mobile, `Call Parent of ${cadet.name} (${cadet.parents_mobile})`);
    case 'prev_year1_attendance':
    case 'prev_year2_attendance':
      return renderAttendanceBadge(getDirectoryAttendanceValue(cadet, key));
    default:
      return cadet[key] || '-';
  }
}

function SortableColumnHeader({ label, field, sortConfig, onChangeSort }) {
  const activeDir = sortConfig?.field === field ? sortConfig.direction : null;

  const cycleSort = () => {
    if (activeDir === 'desc') onChangeSort({ field, direction: 'asc' });
    else if (activeDir === 'asc') onChangeSort(null);
    else onChangeSort({ field, direction: 'desc' });
  };

  const toggleDir = (dir) => {
    onChangeSort(activeDir === dir ? null : { field, direction: dir });
  };

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span
        onClick={cycleSort}
        style={{ cursor: 'pointer', userSelect: 'none' }}
        title={`Click to toggle ${label.toLowerCase()} sort (High/Low)`}
      >
        {label}
      </span>
      <div style={{ display: 'inline-flex', flexDirection: 'column', gap: 1, verticalAlign: 'middle' }}>
        <button
          type="button"
          onClick={() => toggleDir('asc')}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: 0,
            lineHeight: '9px',
            color: activeDir === 'asc' ? '#143f6b' : '#94a3b8',
            fontSize: '11px',
            fontWeight: activeDir === 'asc' ? 'bold' : 'normal',
          }}
          title="Sort Low to High (Increasing)"
          aria-label={`Sort ${label.toLowerCase()} low to high`}
        >
          ▲
        </button>
        <button
          type="button"
          onClick={() => toggleDir('desc')}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: 0,
            lineHeight: '9px',
            color: activeDir === 'desc' ? '#143f6b' : '#94a3b8',
            fontSize: '11px',
            fontWeight: activeDir === 'desc' ? 'bold' : 'normal',
          }}
          title="Sort High to Low (Decreasing)"
          aria-label={`Sort ${label.toLowerCase()} high to low`}
        >
          ▼
        </button>
      </div>
    </div>
  );
}

export default function CadetManagement() {
  const { toast, confirmDialog } = useToast();
  const [cadets, setCadets] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [schoolFilter, setSchoolFilter] = useState('');
  const [wingFilter, setWingFilter] = useState(''); // '' | 'SD' | 'SW'
  const [campFilter, setCampFilter] = useState(''); // '' | <camp_name>
  const [detainedOnly, setDetainedOnly] = useState(false);
  const [sortConfig, setSortConfig] = useState(null); // { field: 'attendance' | 'points', direction: 'asc' | 'desc' } | null
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [cleaningPassedOut, setCleaningPassedOut] = useState(false);
  const [selectedCadet, setSelectedCadet] = useState(null);
  const [openMenu, setOpenMenu] = useState(null);
  const [campFilterMenu, setCampFilterMenu] = useState(null);
  const [listModal, setListModal] = useState(null); // { title, emptyText, items }
  const [columnVisibility, setColumnVisibility] = useState(DEFAULT_COLUMN_VISIBILITY);
  
  const [formData, setFormData] = useState({
    reg_no: '',
    name: '',
    course: '',
    sem: '',
    year_in_ncc: '',
    school: '',
    sd_sw: '',
    regimental_number: '',
    rank: 'CDT',
    team: '',
    is_2ic: false,
    father_name: '',
    mother_name: '',
    address: '',
    date_of_birth: '',
    bank_account_number: '',
    ifsc_code: '',
    blood_group: '',
    mobile_number: '',
    email_address: '',
    parents_mobile: '',
    aadhar_number: '',
    photo_url: '',
    password: ''
  });

  useEffect(() => {
    loadCadets();
  }, [yearFilter, schoolFilter]);

  useEffect(() => {
    if (!openMenu && !campFilterMenu) return undefined;
    const closeMenus = () => {
      setOpenMenu(null);
      setCampFilterMenu(null);
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') closeMenus();
    };
    window.addEventListener('click', closeMenus);
    window.addEventListener('resize', closeMenus);
    window.addEventListener('scroll', closeMenus, true);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', closeMenus);
      window.removeEventListener('resize', closeMenus);
      window.removeEventListener('scroll', closeMenus, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu, campFilterMenu]);

  const handleToggleCampFilterMenu = (e) => {
    e.stopPropagation();
    setOpenMenu(null);
    const rect = e.currentTarget.getBoundingClientRect();
    const right = Math.max(12, window.innerWidth - rect.right);
    const top = rect.bottom + 6;
    setCampFilterMenu(prev => (prev ? null : { top, right }));
  };

  const handleToggleRowMenu = (e, cadet) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const openUp = window.innerHeight - rect.bottom < 110 && rect.top > 110;
    const right = Math.max(12, window.innerWidth - rect.right);
    const top = openUp ? undefined : rect.bottom + 6;
    const bottom = openUp ? window.innerHeight - rect.top + 6 : undefined;
    setOpenMenu(prev =>
      prev && prev.cadet.reg_no === cadet.reg_no
        ? null
        : { cadet, top, bottom, right }
    );
  };

  const loadCadets = async () => {
    try {
      setLoading(true);
      const { data } = await fetchAdminClassAttendance({
        year_in_ncc: yearFilter,
        school: schoolFilter,
      });
      setCadets(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const toggleColumn = (column) => {
    setColumnVisibility(prev => ({
      ...prev,
      [column]: !prev[column],
    }));
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const resetFormState = () => {
    setFormData({
      reg_no: '',
      name: '',
      course: '',
      sem: '',
      year_in_ncc: '',
      school: '',
      sd_sw: '',
      regimental_number: '',
      rank: 'CDT',
      team: '',
      is_2ic: false,
      father_name: '',
      mother_name: '',
      address: '',
      date_of_birth: '',
      bank_account_number: '',
      ifsc_code: '',
      blood_group: '',
      mobile_number: '',
      email_address: '',
      parents_mobile: '',
      aadhar_number: '',
      photo_url: '',
      password: ''
    });
  };

  const handleAddCadet = async () => {
    try {
      if (!formData.reg_no || !formData.name) {
        toast.error('Registration number and name are required');
        return;
      }

      await addCadet(formData);
      
      // If password provided, create credentials
      if (formData.password) {
        await createCadetCredentials(formData.reg_no, formData.password);
      }

      toast.success('Cadet added successfully!');
      setShowAddModal(false);
      resetFormState();
      loadCadets();
    } catch (err) {
      toast.error('Error adding cadet: ' + err.message);
    }
  };

  const handleUpdateCadet = async () => {
    try {
      if (!selectedCadet) return;
      
      const updateData = { ...formData };
      delete updateData.password; // Don't update password through this form
      delete updateData.rank;
      delete updateData.team;
      delete updateData.is_2ic;
      
      await updateCadet(selectedCadet.reg_no, updateData);
      const rankRes = await updateRankAssignment(
        selectedCadet.reg_no,
        formData.rank || 'CDT',
        Boolean(formData.is_2ic),
        formData.team || ''
      );
      if (rankRes?.warning) {
        toast.warning(rankRes.warning);
      } else {
        toast.success('Cadet updated successfully!');
      }
      setShowEditModal(false);
      loadCadets();
    } catch (err) {
      toast.error('Error updating cadet: ' + err.message);
    }
  };

  const handleDeleteCadet = async (cadet) => {
    const regNo = typeof cadet === 'object' ? cadet.reg_no : cadet;
    const label = typeof cadet === 'object' && cadet.name ? `${cadet.name} (${regNo})` : regNo;
    const confirmed = await confirmDialog({
      title: 'Delete Cadet',
      message: `Are you sure you want to delete ${label}? This will also delete all attendance records!`,
      confirmText: 'Delete Cadet',
      danger: true,
    });
    if (!confirmed) return;

    try {
      const res = await deleteCadet(regNo);
      if (res?.warning) {
        toast.warning(res.warning);
      } else {
        toast.success('Cadet deleted successfully!');
      }
      loadCadets();
    } catch (err) {
      toast.error('Error deleting cadet: ' + err.message);
    }
  };

  const openEditModal = (cadet) => {
    setSelectedCadet(cadet);
    setFormData({
      reg_no: cadet.reg_no,
      name: cadet.name,
      course: cadet.course || '',
      sem: cadet.sem || '',
      year_in_ncc: cadet.year_in_ncc || '',
      school: cadet.school || '',
      sd_sw: cadet.sd_sw || '',
      regimental_number: cadet.regimental_number || '',
      rank: cadet.rank || 'CDT',
      team: cadet.team || '',
      is_2ic: Boolean(cadet.is_2ic),
      father_name: cadet.father_name || '',
      mother_name: cadet.mother_name || '',
      address: cadet.address || '',
      date_of_birth: cadet.date_of_birth || '',
      bank_account_number: cadet.bank_account_number || '',
      ifsc_code: cadet.ifsc_code || '',
      blood_group: cadet.blood_group || '',
      mobile_number: cadet.mobile_number || '',
      email_address: cadet.email_address || '',
      parents_mobile: cadet.parents_mobile || '',
      aadhar_number: cadet.aadhar_number || '',
      photo_url: cadet.photo_url || '',
      password: '' // Don't show existing password
    });
    setShowEditModal(true);
  };

  useEffect(() => {
    setPage(1);
  }, [yearFilter, schoolFilter, wingFilter, campFilter, detainedOnly, searchTerm, sortConfig]);

  const campOptions = [...new Set(
    cadets.flatMap(c => (Array.isArray(c.camps) ? c.camps : [])).filter(Boolean)
  )].sort();

  const wingFilteredCadets = wingFilter
    ? cadets.filter(cadet => getCadetWing(cadet) === wingFilter)
    : cadets;

  const campFilteredCadets = campFilter
    ? wingFilteredCadets.filter(cadet => {
        const campsList = Array.isArray(cadet.camps) ? cadet.camps : [];
        return campsList.includes(campFilter);
      })
    : wingFilteredCadets;

  const visibleCadets = detainedOnly
    ? campFilteredCadets.filter(cadet => {
        const attendanceValue = parseFloat(String(cadet.attendance || '').replace('%', ''));
        return !Number.isNaN(attendanceValue) && attendanceValue < 75;
      })
    : campFilteredCadets;

  const searchedCadets = visibleCadets.filter(cadet => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return String(cadet.reg_no || '').toLowerCase().includes(q)
      || String(cadet.name || '').toLowerCase().includes(q)
      || String(cadet.school || '').toLowerCase().includes(q)
      || String(cadet.mobile_number || '').toLowerCase().includes(q)
      || String(cadet.aadhar_number || '').toLowerCase().includes(q)
      || String(cadet.regimental_number || '').toLowerCase().includes(q);
  });

  if (loading) return <NccLoader label="Loading cadets" />;

  const sortedCadets = [...searchedCadets].sort((a, b) => {
    if (!sortConfig) return 0;
    const valA = sortConfig.field === 'points'
      ? calculateCadetPoints(a).total
      : parseAttendancePercent(a.attendance);
    const valB = sortConfig.field === 'points'
      ? calculateCadetPoints(b).total
      : parseAttendancePercent(b.attendance);
    return sortConfig.direction === 'desc' ? valB - valA : valA - valB;
  });

  const handlePrintDirectory = () => {
    window.print();
  };

  const campFilterLabel = campFilter || null;

  const printFilterSummary = [
    `Year: ${yearFilter ? `${yearFilter} Year` : 'All Years'}`,
    `School: ${schoolFilter || 'All Schools'}`,
    `Wing: ${wingFilter === 'SD' ? 'SD (Boys)' : wingFilter === 'SW' ? 'SW (Girls)' : 'All (SD & SW)'}`,
    campFilterLabel ? `Camp/Achievements: ${campFilterLabel}` : null,
    detainedOnly ? 'Detained Only (< 75%)' : null,
    searchTerm.trim() ? `Search: "${searchTerm.trim()}"` : null,
  ].filter(Boolean).join('  •  ');

  const totalPages = Math.max(1, Math.ceil(sortedCadets.length / pageSize));
  const pagedCadets = sortedCadets.slice((page - 1) * pageSize, page * pageSize);

  const passedOutCount = cadets.filter(
    c => String(c.year_in_ncc || '').trim().toLowerCase() === 'passed out'
  ).length;

  const handleBulkImportSubmit = async (e) => {
    e.preventDefault();
    if (!importFile) {
      toast.error('Please select a CSV or Excel (.xlsx / .xls) file first.');
      return;
    }
    setImporting(true);
    setImportResult(null);
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          const idx = dataUrl.indexOf(',');
          resolve(idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl);
        };
        reader.onerror = () => reject(new Error('Failed to read selected file'));
        reader.readAsDataURL(importFile);
      });

      const res = await bulkImportCadets({
        fileName: importFile.name,
        fileBase64: base64,
      });
      setImportResult(res);
      toast.success(`Imported ${res.imported} cadets (${res.credentialsCreated} credentials created).`);
      loadCadets();
    } catch (err) {
      toast.error('Bulk import failed: ' + err.message);
    } finally {
      setImporting(false);
    }
  };

  const handleCleanupPassedOut = async () => {
    const confirmed = await confirmDialog({
      title: 'Clean Up Passed Out Cadets',
      message: `Delete all ${passedOutCount} Passed Out cadets and their attendance records from the active database?`,
      confirmText: `Delete ${passedOutCount} Cadets`,
      danger: true,
    });
    if (!confirmed) return;
    setCleaningPassedOut(true);
    try {
      const res = await bulkDeleteCadets({ year_in_ncc: 'Passed Out' });
      if (res.warning) {
        toast.warning(`${res.message} (${res.warning})`);
      } else {
        toast.success(res.message || 'Passed Out cadets cleaned up.');
      }
      loadCadets();
    } catch (err) {
      toast.error('Cleanup failed: ' + err.message);
    } finally {
      setCleaningPassedOut(false);
    }
  };

  return (
    <div className="cadet-management">
      <div className="page-header-row no-print">
        <h2>Cadet Management</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {passedOutCount > 0 && (
            <button
              className="btn danger"
              type="button"
              onClick={handleCleanupPassedOut}
              disabled={cleaningPassedOut}
            >
              {cleaningPassedOut ? 'Cleaning...' : `Clean Up Passed Out (${passedOutCount})`}
            </button>
          )}
          <button
            className="btn secondary"
            type="button"
            onClick={handlePrintDirectory}
            disabled={sortedCadets.length === 0}
            title="Print the currently filtered cadet directory"
          >
            🖨️ Print ({sortedCadets.length})
          </button>
          <button
            className="btn secondary"
            type="button"
            onClick={() => {
              setImportFile(null);
              setImportResult(null);
              setShowImportModal(true);
            }}
          >
            + Bulk Import (CSV/Excel)
          </button>
          <button className="btn primary" onClick={() => { resetFormState(); setShowAddModal(true); }}>
            + Add New Cadet
          </button>
        </div>
      </div>

      <div className="form-row no-print" style={{ marginBottom: 16 }}>
        <div className="form-group">
          <label>Year in NCC</label>
          <select
            value={yearFilter}
            onChange={e => setYearFilter(e.target.value)}
          >
            <option value="">All Years</option>
            <option value="1st">1st Year</option>
            <option value="2nd">2nd Year</option>
            <option value="3rd">3rd Year</option>
            <option value="Passed Out">Passed Out</option>
          </select>
        </div>
        <div className="form-group">
          <label>School</label>
          <select
            value={schoolFilter}
            onChange={e => setSchoolFilter(e.target.value)}
          >
            <option value="">All Schools</option>
            {[...new Set(cadets.map(c => c.school).filter(Boolean))].sort().map(school => (
              <option key={school} value={school}>{school}</option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label>Wing (SD / SW)</label>
          <select
            value={wingFilter}
            onChange={e => setWingFilter(e.target.value)}
          >
            <option value="">All (SD &amp; SW)</option>
            <option value="SD">SD (Boys)</option>
            <option value="SW">SW (Girls)</option>
          </select>
        </div>
        <div className="form-group">
          <label>Camp/Achievements</label>
          <select
            value={campFilter}
            onChange={e => setCampFilter(e.target.value)}
          >
            <option value="">All Camps</option>
            {campOptions.map(camp => (
              <option key={camp} value={camp}>{camp}</option>
            ))}
          </select>
        </div>
        <div className="form-group" style={{ alignSelf: 'flex-end' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={detainedOnly}
              onChange={e => setDetainedOnly(e.target.checked)}
            />
            Detained only (&lt; 75%)
          </label>
        </div>
      </div>

      {error && <div className="error no-print">{error}</div>}

      <div className="card no-print" style={{ marginBottom: 12 }}>
        <div className="form-row" style={{ marginBottom: 0, flexWrap: 'wrap', gap: '8px 12px' }}>
          {DIRECTORY_COLUMNS.map(({ key, label }) => (
            <label key={key} style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0 }}>
              <input
                type="checkbox"
                checked={Boolean(columnVisibility[key])}
                onChange={() => toggleColumn(key)}
              />
              {label}
            </label>
          ))}
        </div>
      </div>

      <div className="search-bar no-print" style={{ marginBottom: 12 }}>
        <input
          type="text"
          placeholder="Search by reg no, name, school, mobile, aadhar"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          className="search-input"
        />
        <span className="search-count">
          {searchedCadets.length} of {visibleCadets.length} cadets
        </span>
      </div>

      <div className="table-container screen-only-directory">
        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: 56, textAlign: 'center', whiteSpace: 'nowrap' }}>Sr. No.</th>
              {DIRECTORY_COLUMNS.map(({ key, label }) =>
                columnVisibility[key] ? <th key={key}>{label}</th> : null
              )}
              <th style={{ whiteSpace: 'nowrap' }}>
                <SortableColumnHeader
                  label="Attendance"
                  field="attendance"
                  sortConfig={sortConfig}
                  onChangeSort={setSortConfig}
                />
              </th>
              <th style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>Events</th>
              <th style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                <SortableColumnHeader
                  label="Points"
                  field="points"
                  sortConfig={sortConfig}
                  onChangeSort={setSortConfig}
                />
              </th>
              <th style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <span>Camp/Achievements</span>
                  <button
                    type="button"
                    onClick={handleToggleCampFilterMenu}
                    title={campFilter ? `Filtered: ${campFilterLabel}` : 'Filter by Camp/Achievements'}
                    aria-label="Filter by Camp/Achievements"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 24,
                      height: 24,
                      padding: 0,
                      borderRadius: 6,
                      border: `1px solid ${campFilter ? '#143f6b' : '#cbd5e1'}`,
                      background: campFilter ? '#143f6b' : '#ffffff',
                      color: campFilter ? '#ffffff' : '#64748b',
                      cursor: 'pointer',
                    }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                    </svg>
                  </button>
                </div>
              </th>
              <th style={{ width: 64, textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {pagedCadets.map((cadet, idx) => {
              const eventsList = Array.isArray(cadet.events) ? cadet.events : [];
              const campsList = Array.isArray(cadet.camps) ? cadet.camps : [];
              const pointsInfo = calculateCadetPoints(cadet);
              const serialNo = (page - 1) * pageSize + idx + 1;
              return (
              <tr key={cadet.reg_no}>
                <td style={{ textAlign: 'center', fontWeight: 600, color: '#475569' }}>{serialNo}</td>
                {DIRECTORY_COLUMNS.map(({ key }) =>
                  columnVisibility[key] ? <td key={key}>{renderDirectoryCell(cadet, key)}</td> : null
                )}
                <td>
                  {renderAttendanceBadge(cadet.attendance || '0.00%')}
                </td>
                <td style={{ textAlign: 'center' }}>
                  {eventsList.length > 0 ? (
                    <button
                      type="button"
                      className="event-count-btn"
                      onClick={() => setListModal({
                        title: `${cadet.name} (${cadet.reg_no}) — Events`,
                        emptyText: 'No events recorded yet.',
                        items: eventsList.map(ev => ev.event_name || ev),
                      })}
                      title={`View ${eventsList.length} event${eventsList.length === 1 ? '' : 's'} attended`}
                    >
                      {eventsList.length}
                    </button>
                  ) : (
                    <span className="text-muted">0</span>
                  )}
                </td>
                <td style={{ textAlign: 'center' }}>
                  <span
                    className="points-pill"
                    title={`${pointsInfo.attPoints.toFixed(2)} (Attendance) + ${pointsInfo.eventPoints.toFixed(2)} (Events)`}
                  >
                    {pointsInfo.total}
                  </span>
                </td>
                <td style={{ textAlign: 'center' }}>
                  {campsList.length > 0 ? (
                    <button
                      type="button"
                      className="event-count-btn"
                      onClick={() => setListModal({
                        title: `${cadet.name} (${cadet.reg_no}) — Camp/Achievements`,
                        emptyText: 'No camps or achievements recorded yet.',
                        items: campsList.map(c => c.camp_name || c),
                      })}
                      title={`View ${campsList.length} camp${campsList.length === 1 ? '' : 's'} / achievement${campsList.length === 1 ? '' : 's'}`}
                    >
                      {campsList.length}
                    </button>
                  ) : (
                    <span className="text-muted">0</span>
                  )}
                </td>
                <td style={{ textAlign: 'center' }}>
                  <button
                    type="button"
                    className="row-kebab-btn"
                    aria-label={`Actions for ${cadet.name}`}
                    onClick={(e) => handleToggleRowMenu(e, cadet)}
                  >
                    ⋮
                  </button>
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Print-only directory: prints ALL filtered & sorted cadets without pagination or Actions */}
      <div className="print-only-directory">
        <div className="print-directory-header">
          <div>
            <h2>CT University NCC — Cadet Directory</h2>
            <p className="print-directory-filters">{printFilterSummary}</p>
          </div>
          <div className="print-directory-meta">
            <div><strong>Total Cadets:</strong> {sortedCadets.length}</div>
            <div><strong>Printed:</strong> {new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
          </div>
        </div>
        <table className="data-table print-directory-table">
          <thead>
            <tr>
              <th style={{ textAlign: 'center', width: 48 }}>Sr. No.</th>
              {DIRECTORY_COLUMNS.map(({ key, label }) =>
                columnVisibility[key] ? <th key={key}>{label}</th> : null
              )}
              <th>Attendance</th>
              <th style={{ textAlign: 'center' }}>Events</th>
              <th style={{ textAlign: 'center' }}>Points</th>
              <th style={{ textAlign: 'center' }}>Camp/Achievements</th>
            </tr>
          </thead>
          <tbody>
            {sortedCadets.map((cadet, idx) => {
              const eventsList = Array.isArray(cadet.events) ? cadet.events : [];
              const campsList = Array.isArray(cadet.camps) ? cadet.camps : [];
              const pointsInfo = calculateCadetPoints(cadet);
              return (
                <tr key={cadet.reg_no}>
                  <td style={{ textAlign: 'center', fontWeight: 600 }}>{idx + 1}</td>
                  {DIRECTORY_COLUMNS.map(({ key }) =>
                    columnVisibility[key] ? <td key={key}>{renderDirectoryCell(cadet, key)}</td> : null
                  )}
                  <td>{renderAttendanceBadge(cadet.attendance || '0.00%')}</td>
                  <td style={{ textAlign: 'center' }}>{eventsList.length}</td>
                  <td style={{ textAlign: 'center', fontWeight: 700 }}>{pointsInfo.total}</td>
                  <td style={{ textAlign: 'center' }}>{campsList.length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {campFilterMenu && (
        <div
          className="row-kebab-menu"
          style={{
            top: `${campFilterMenu.top}px`,
            right: `${campFilterMenu.right}px`,
            minWidth: 230,
            maxWidth: 320,
            maxHeight: 290,
            overflowY: 'auto',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {[
            { value: '', label: 'All Camps' },
            ...campOptions.map(camp => ({ value: camp, label: camp })),
          ].map(opt => {
            const isSelected = campFilter === opt.value;
            return (
              <button
                key={opt.value || 'all'}
                type="button"
                className="row-kebab-item"
                style={{
                  fontWeight: isSelected ? 700 : 500,
                  background: isSelected ? '#eff6ff' : undefined,
                  color: isSelected ? '#143f6b' : undefined,
                  justifyContent: 'space-between',
                }}
                onClick={() => {
                  setCampFilter(opt.value);
                  setCampFilterMenu(null);
                }}
              >
                <span style={{ textAlign: 'left', lineHeight: 1.3 }}>{opt.label}</span>
                {isSelected && <span>✓</span>}
              </button>
            );
          })}
        </div>
      )}

      {openMenu && (
        <div
          className="row-kebab-menu"
          style={{
            top: openMenu.top !== undefined ? `${openMenu.top}px` : 'auto',
            bottom: openMenu.bottom !== undefined ? `${openMenu.bottom}px` : 'auto',
            right: `${openMenu.right}px`,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="row-kebab-item"
            onClick={() => {
              const target = openMenu.cadet;
              setOpenMenu(null);
              openEditModal(target);
            }}
          >
            ✏️ Edit
          </button>
          <button
            type="button"
            className="row-kebab-item danger"
            onClick={() => {
              const target = openMenu.cadet;
              setOpenMenu(null);
              handleDeleteCadet(target);
            }}
          >
            🗑️ Delete
          </button>
        </div>
      )}

      {listModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => setListModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>{listModal.title}</h3>
            {(listModal.items || []).length === 0 ? (
              <p style={{ color: '#6b7280' }}>{listModal.emptyText}</p>
            ) : (
              <ul>
                {(listModal.items || []).map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            )}
            <div className="modal-actions" style={{ marginTop: 16 }}>
              <button className="btn primary" onClick={() => setListModal(null)} type="button">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="pagination-row no-print">
        <button className="btn small" onClick={() => setPage(prev => Math.max(1, prev - 1))} disabled={page <= 1}>
          Previous
        </button>
        <span className="text-muted">Page {page} of {totalPages}</span>
        <button className="btn small" onClick={() => setPage(prev => Math.min(totalPages, prev + 1))} disabled={page >= totalPages}>
          Next
        </button>
      </div>

      {searchedCadets.length === 0 && (
        <div className="empty-state no-print">
          <p>No cadets found for current filters.</p>
        </div>
      )}

      {/* Add Cadet Modal */}
      {showAddModal && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Add New Cadet</h3>
            <div className="form-group">
              <label>Registration Number *</label>
              <input
                type="text"
                name="reg_no"
                value={formData.reg_no}
                onChange={handleInputChange}
                placeholder="e.g., NCC2024001"
              />
            </div>
            <div className="form-group">
              <label>Full Name *</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
                placeholder="Enter full name"
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Course</label>
                <input
                  type="text"
                  name="course"
                  value={formData.course}
                  onChange={handleInputChange}
                  placeholder="e.g., B.Tech"
                />
              </div>
              <div className="form-group">
                <label>Semester</label>
                <input
                  type="text"
                  name="sem"
                  value={formData.sem}
                  onChange={handleInputChange}
                  placeholder="e.g., 4th"
                />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>SD/SW</label>
                <select
                  name="sd_sw"
                  value={formData.sd_sw}
                  onChange={handleInputChange}
                >
                  <option value="">Select</option>
                  <option value="SD">SD</option>
                  <option value="SW">SW</option>
                </select>
              </div>
              <div className="form-group">
                <label>Regimental Number</label>
                <input
                  type="text"
                  name="regimental_number"
                  value={formData.regimental_number}
                  onChange={handleInputChange}
                  placeholder="e.g., PB/24/001"
                />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Year in NCC</label>
                <select
                  name="year_in_ncc"
                  value={formData.year_in_ncc}
                  onChange={handleInputChange}
                >
                  <option value="">Select Year</option>
                  <option value="1st">1st Year</option>
                  <option value="2nd">2nd Year</option>
                  <option value="3rd">3rd Year</option>
                </select>
              </div>
              <div className="form-group">
                <label>School</label>
                <input
                  type="text"
                  name="school"
                  value={formData.school}
                  onChange={handleInputChange}
                  placeholder="e.g., SOE"
                />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Father Name</label>
                <input type="text" name="father_name" value={formData.father_name} onChange={handleInputChange} />
              </div>
              <div className="form-group">
                <label>Mother Name</label>
                <input type="text" name="mother_name" value={formData.mother_name} onChange={handleInputChange} />
              </div>
            </div>
            <div className="form-group">
              <label>Address</label>
              <input type="text" name="address" value={formData.address} onChange={handleInputChange} />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Date of Birth</label>
                <input type="date" name="date_of_birth" value={formData.date_of_birth} onChange={handleInputChange} />
              </div>
              <div className="form-group">
                <label>Blood Group</label>
                <input type="text" name="blood_group" value={formData.blood_group} onChange={handleInputChange} placeholder="e.g., B+" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Mobile Number</label>
                <input type="text" name="mobile_number" value={formData.mobile_number} onChange={handleInputChange} />
              </div>
              <div className="form-group">
                <label>Email Address</label>
                <input type="email" name="email_address" value={formData.email_address} onChange={handleInputChange} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Parents Mobile</label>
                <input type="text" name="parents_mobile" value={formData.parents_mobile} onChange={handleInputChange} />
              </div>
              <div className="form-group">
                <label>Aadhar Number</label>
                <input type="text" name="aadhar_number" value={formData.aadhar_number} onChange={handleInputChange} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Bank Account Number</label>
                <input type="text" name="bank_account_number" value={formData.bank_account_number} onChange={handleInputChange} />
              </div>
              <div className="form-group">
                <label>IFSC Code</label>
                <input type="text" name="ifsc_code" value={formData.ifsc_code} onChange={handleInputChange} />
              </div>
            </div>
            <div className="form-group">
              <label>Photo URL</label>
              <input type="text" name="photo_url" value={formData.photo_url} onChange={handleInputChange} placeholder="https://.../photos/1st/REG001.jpeg or photos/2nd/REG001.png" />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Rank</label>
                <select name="rank" value={formData.rank || 'CDT'} onChange={handleInputChange}>
                  {RANK_OPTIONS.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Team</label>
                <select name="team" value={formData.team || ''} onChange={handleInputChange}>
                  {TEAM_OPTIONS.map(opt => (
                    <option key={opt.value || 'none'} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" name="is_2ic" checked={Boolean(formData.is_2ic)} onChange={handleInputChange} style={{ width: 'auto' }} />
                Assign 2IC (Attendance Marking Permission)
              </label>
            </div>
            <div className="form-group">
              <label>Initial Password (optional)</label>
              <input
                type="password"
                name="password"
                value={formData.password}
                onChange={handleInputChange}
                placeholder="Leave blank for default"
              />
              <small>If blank, cadet will need to reset password on first login</small>
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowAddModal(false)}>
                Cancel
              </button>
              <button className="btn primary" onClick={handleAddCadet}>
                Add Cadet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Cadet Modal */}
      {showEditModal && selectedCadet && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Edit Cadet: {selectedCadet.name}</h3>
            <div className="form-group">
              <label>Registration Number</label>
              <input
                type="text"
                name="reg_no"
                value={formData.reg_no}
                onChange={handleInputChange}
                disabled
              />
            </div>
            <div className="form-group">
              <label>Full Name *</label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleInputChange}
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Course</label>
                <input
                  type="text"
                  name="course"
                  value={formData.course}
                  onChange={handleInputChange}
                />
              </div>
              <div className="form-group">
                <label>Semester</label>
                <input
                  type="text"
                  name="sem"
                  value={formData.sem}
                  onChange={handleInputChange}
                />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>SD/SW</label>
                <select
                  name="sd_sw"
                  value={formData.sd_sw}
                  onChange={handleInputChange}
                >
                  <option value="">Select</option>
                  <option value="SD">SD</option>
                  <option value="SW">SW</option>
                </select>
              </div>
              <div className="form-group">
                <label>Regimental Number</label>
                <input
                  type="text"
                  name="regimental_number"
                  value={formData.regimental_number}
                  onChange={handleInputChange}
                />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Year in NCC</label>
                <select
                  name="year_in_ncc"
                  value={formData.year_in_ncc}
                  onChange={handleInputChange}
                >
                  <option value="">Select Year</option>
                  <option value="1st">1st Year</option>
                  <option value="2nd">2nd Year</option>
                  <option value="3rd">3rd Year</option>
                </select>
              </div>
              <div className="form-group">
                <label>School</label>
                <input
                  type="text"
                  name="school"
                  value={formData.school}
                  onChange={handleInputChange}
                />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Father Name</label>
                <input type="text" name="father_name" value={formData.father_name} onChange={handleInputChange} />
              </div>
              <div className="form-group">
                <label>Mother Name</label>
                <input type="text" name="mother_name" value={formData.mother_name} onChange={handleInputChange} />
              </div>
            </div>
            <div className="form-group">
              <label>Address</label>
              <input type="text" name="address" value={formData.address} onChange={handleInputChange} />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Date of Birth</label>
                <input type="date" name="date_of_birth" value={formData.date_of_birth} onChange={handleInputChange} />
              </div>
              <div className="form-group">
                <label>Blood Group</label>
                <input type="text" name="blood_group" value={formData.blood_group} onChange={handleInputChange} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Mobile Number</label>
                <input type="text" name="mobile_number" value={formData.mobile_number} onChange={handleInputChange} />
              </div>
              <div className="form-group">
                <label>Email Address</label>
                <input type="email" name="email_address" value={formData.email_address} onChange={handleInputChange} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Parents Mobile</label>
                <input type="text" name="parents_mobile" value={formData.parents_mobile} onChange={handleInputChange} />
              </div>
              <div className="form-group">
                <label>Aadhar Number</label>
                <input type="text" name="aadhar_number" value={formData.aadhar_number} onChange={handleInputChange} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Bank Account Number</label>
                <input type="text" name="bank_account_number" value={formData.bank_account_number} onChange={handleInputChange} />
              </div>
              <div className="form-group">
                <label>IFSC Code</label>
                <input type="text" name="ifsc_code" value={formData.ifsc_code} onChange={handleInputChange} />
              </div>
            </div>
            <div className="form-group">
              <label>Photo URL</label>
              <input type="text" name="photo_url" value={formData.photo_url} onChange={handleInputChange} />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Rank</label>
                <select name="rank" value={formData.rank || 'CDT'} onChange={handleInputChange}>
                  {RANK_OPTIONS.map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Team</label>
                <select name="team" value={formData.team || ''} onChange={handleInputChange}>
                  {TEAM_OPTIONS.map(opt => (
                    <option key={opt.value || 'none'} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" name="is_2ic" checked={Boolean(formData.is_2ic)} onChange={handleInputChange} style={{ width: 'auto' }} />
                Assign 2IC (Attendance Marking Permission)
              </label>
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowEditModal(false)}>
                Cancel
              </button>
              <button className="btn primary" onClick={handleUpdateCadet}>
                Update Cadet
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showImportModal && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: 520 }}>
            <h3>Bulk Import Cadets (CSV / Excel)</h3>
            <p className="modal-subtitle" style={{ fontSize: '0.88rem' }}>
              Upload a <code>.xlsx</code>, <code>.xls</code>, or <code>.csv</code> file with columns like <strong>Regimental No</strong>, <strong>Rank</strong>, <strong>Name</strong>, <strong>URN (Reg No)</strong>, <strong>Course</strong>, <strong>School</strong>, <strong>Sem</strong>, <strong>Year in NCC</strong>, <strong>Mob No</strong>, <strong>Email Address</strong>, and optional <strong>Password</strong> (defaults to Reg No if blank).
            </p>
            <div style={{ marginBottom: 14 }}>
              <a
                href={apiUrl('/api/admin/cadets/import-template')}
                className="btn small secondary"
                style={{ textDecoration: 'none' }}
                download="cadet_import_template.xlsx"
              >
                📥 Download Sample Template (.xlsx)
              </a>
            </div>
            <form onSubmit={handleBulkImportSubmit}>
              <div className="form-group">
                <label>Select Spreadsheet File</label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                  required
                />
              </div>

              {importResult && (
                <div style={{
                  marginBottom: 12,
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  color: '#166534',
                  fontSize: '0.86rem'
                }}>
                  Imported: <strong>{importResult.imported}</strong> • Credentials created: <strong>{importResult.credentialsCreated}</strong> • Skipped: <strong>{importResult.skipped}</strong>
                  {importResult.errors?.length > 0 && (
                    <div style={{ color: '#b91c1c', marginTop: 6 }}>
                      Errors: {importResult.errors.slice(0, 5).join('; ')}
                    </div>
                  )}
                </div>
              )}

              <div className="modal-actions">
                <button type="button" className="btn" onClick={() => setShowImportModal(false)} disabled={importing}>
                  Close
                </button>
                <button type="submit" className="btn primary" disabled={importing || !importFile}>
                  {importing ? 'Importing...' : 'Upload & Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}