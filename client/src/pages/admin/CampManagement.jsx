import React, { useState, useEffect, useMemo } from 'react';
import {
  createCamp,
  deleteCamp,
  fetchAdminCampAttendance,
  apiUrl,
} from '../../api/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import NccLoader from '../../components/NccLoader.jsx';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTH_INDEX = {};
MONTH_NAMES.forEach((m, i) => { MONTH_INDEX[m.toLowerCase()] = i; });

/**
 * Parse camp name like "Annual Training Camp (15 January 2026 - 25 January 2026)" into:
 *   { cleanName: "Annual Training Camp", fromDay: 15, fromMonth: "January", fromYear: 2026, ... }
 * Returns null date fields if the pattern doesn't match.
 */
function parseCampNameAndDates(fullName) {
  const raw = String(fullName || '').trim();
  const match = raw.match(/^(.+?)\s*\((\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s*-\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\)\s*$/);

  if (!match) {
    return { 
      fullName: raw, 
      cleanName: raw, 
      fromDay: null, 
      fromMonth: null, 
      fromYear: null, 
      fromMonthIndex: -1,
      toDay: null, 
      toMonth: null, 
      toYear: null, 
      sortKey: '' 
    };
  }

  const cleanName = match[1].trim();
  const fromDay = parseInt(match[2], 10);
  const fromMonth = match[3].charAt(0).toUpperCase() + match[3].slice(1).toLowerCase();
  const fromYear = parseInt(match[4], 10);
  
  const toDay = parseInt(match[5], 10);
  const toMonth = match[6].charAt(0).toUpperCase() + match[6].slice(1).toLowerCase();
  const toYear = parseInt(match[7], 10);

  const fromMonthIndex = MONTH_INDEX[fromMonth.toLowerCase()] ?? -1;
  const sortKey = fromMonthIndex >= 0
    ? `${fromYear}-${String(fromMonthIndex + 1).padStart(2, '0')}-${String(fromDay).padStart(2, '0')}`
    : '';

  return {
    fullName: raw,
    cleanName,
    fromDay,
    fromMonth,
    fromYear,
    fromMonthIndex,
    toDay,
    toMonth,
    toYear,
    sortKey
  };
}

function ordinalDay(day) {
  if (!day) return '';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = day % 100;
  return day + (s[(v - 20) % 10] || s[v] || s[0]);
}

function monthYearKey(monthIndex, year) {
  if (monthIndex < 0 || !year) return 'Other';
  return `${MONTH_NAMES[monthIndex]} ${year}`;
}

export default function CampManagement() {
  const { toast, confirmDialog } = useToast();
  const [camps, setCamps] = useState([]);
  const [campRows, setCampRows] = useState([]);
  const [expandedCamps, setExpandedCamps] = useState({});
  const [selectedCamp, setSelectedCamp] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [campForm, setCampForm] = useState({
    name: '',
    description: '',
    fromDate: new Date().toISOString().split('T')[0],
    toDate: new Date().toISOString().split('T')[0],
    venue: '',
    organizer: 'NCC Unit'
  });

  useEffect(() => {
    loadCamps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCamp, selectedYear]);

  const loadCamps = async () => {
    try {
      setLoading(true);
      const { data } = await fetchAdminCampAttendance();
      const rows = Array.isArray(data) ? data : [];
      setCampRows(rows);

      const campMap = new Map();
      rows.forEach(item => {
        const campName = item.camp_name;
        if (!campName) return;

        if (selectedCamp && campName !== selectedCamp) return;
        if (selectedYear && item.year_in_ncc !== selectedYear) return;

        const existing = campMap.get(campName);
        if (!existing) {
          campMap.set(campName, {
            camp_name: campName,
            attendees: new Set(item.reg_no ? [String(item.reg_no)] : []),
          });
          return;
        }

        if (item.reg_no) {
          existing.attendees.add(String(item.reg_no));
        }
      });

      const aggregatedCamps = Array.from(campMap.values()).map(camp => ({
        camp_name: camp.camp_name,
        total_attendees: camp.attendees.size,
      }));

      setCamps(aggregatedCamps);
      setExpandedCamps(prev => {
        const next = {};
        aggregatedCamps.forEach(camp => {
          next[camp.camp_name] = prev[camp.camp_name] || false;
        });
        return next;
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const campNames = [...new Set(campRows.map(item => item.camp_name).filter(Boolean))];
  const attendanceRows = campRows
    .filter(item => (!selectedCamp || item.camp_name === selectedCamp))
    .filter(item => (!selectedYear || item.year_in_ncc === selectedYear));

  const getAttendanceRowsForCamp = (campName) => attendanceRows
    .filter(item => item.camp_name === campName)
    .slice()
    .sort((a, b) => {
      const schoolA = String(a.school || '').toLowerCase();
      const schoolB = String(b.school || '').toLowerCase();
      const schoolCompare = schoolA.localeCompare(schoolB);
      if (schoolCompare !== 0) return schoolCompare;

      const nameA = String(a.name || '').toLowerCase();
      const nameB = String(b.name || '').toLowerCase();
      const nameCompare = nameA.localeCompare(nameB);
      if (nameCompare !== 0) return nameCompare;

      return String(a.reg_no || '').localeCompare(String(b.reg_no || ''));
    });

  // Group camps by starting month
  const groupedCamps = useMemo(() => {
    const parsed = camps.map(c => ({
      ...c,
      parsed: parseCampNameAndDates(c.camp_name),
    }));

    // Sort by starting date ascending
    parsed.sort((a, b) => {
      if (a.parsed.sortKey && b.parsed.sortKey) return a.parsed.sortKey.localeCompare(b.parsed.sortKey);
      if (a.parsed.sortKey) return -1;
      if (b.parsed.sortKey) return 1;
      return a.parsed.cleanName.localeCompare(b.parsed.cleanName);
    });

    const groups = new Map();
    parsed.forEach(c => {
      const key = monthYearKey(c.parsed.fromMonthIndex, c.parsed.fromYear);
      if (!groups.has(key)) {
        groups.set(key, { label: key, monthIndex: c.parsed.fromMonthIndex, year: c.parsed.fromYear, camps: [] });
      }
      groups.get(key).camps.push(c);
    });

    // Sort groups chronologically, "Other" at end
    return Array.from(groups.values()).sort((a, b) => {
      if (a.label === 'Other') return 1;
      if (b.label === 'Other') return -1;
      if (a.year !== b.year) return a.year - b.year;
      return a.monthIndex - b.monthIndex;
    });
  }, [camps]);

  const toggleCampRows = (campName) => {
    setExpandedCamps(prev => ({
      ...prev,
      [campName]: !prev[campName]
    }));
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setCampForm(prev => ({ ...prev, [name]: value }));
  };

  const handleCreateCamp = async () => {
    try {
      if (!campForm.name || !campForm.fromDate || !campForm.toDate) {
        toast.error('Camp name, starting date, and ending date are required');
        return;
      }

      // Compile interval formatted name
      const fD = new Date(campForm.fromDate + 'T00:00:00');
      const tD = new Date(campForm.toDate + 'T00:00:00');
      
      const fromDay = fD.getDate();
      const fromMonth = MONTH_NAMES[fD.getMonth()];
      const fromYear = fD.getFullYear();
      
      const toDay = tD.getDate();
      const toMonth = MONTH_NAMES[tD.getMonth()];
      const toYear = tD.getFullYear();
      
      const combinedCampName = `${campForm.name.trim()} (${fromDay} ${fromMonth} ${fromYear} - ${toDay} ${toMonth} ${toYear})`;

      await createCamp({
        ...campForm,
        name: combinedCampName
      });

      toast.success(`Camp "${campForm.name}" registered successfully!`);
      setShowCreateModal(false);
      setCampForm({
        name: '',
        description: '',
        fromDate: new Date().toISOString().split('T')[0],
        toDate: new Date().toISOString().split('T')[0],
        venue: '',
        organizer: 'NCC Unit'
      });
      loadCamps();
    } catch (err) {
      toast.error('Error registering camp: ' + err.message);
    }
  };

  const handleDeleteCamp = async (campName) => {
    const confirmed = await confirmDialog({
      title: 'Delete Camp',
      message: `Delete camp "${campName}" and all its attendance records?`,
      confirmText: 'Delete Camp',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await deleteCamp(campName);
      toast.success('Camp deleted successfully!');
      loadCamps();
    } catch (err) {
      toast.error('Error deleting camp: ' + err.message);
    }
  };

  const handleExportAttendance = () => {
    if (!selectedCamp) {
      toast.error('Please select a camp to export attendance');
      return;
    }

    const params = new URLSearchParams();
    params.set('camp_name', selectedCamp);
    if (selectedYear) params.set('year_in_ncc', selectedYear);

    window.open(apiUrl(`/export-camp-attendance-excel?${params.toString()}`), '_blank');
  };

  if (loading) return <NccLoader label="Loading camps" />;

  return (
    <div className="event-management">
      <div className="page-header-row">
        <h2>Camp Management</h2>
        <button className="btn primary" onClick={() => setShowCreateModal(true)}>
          + Create New Camp
        </button>
      </div>

      <div className="form-row" style={{ marginBottom: 16 }}>
        <div className="form-group">
          <label>Camp Filter</label>
          <select
            value={selectedCamp}
            onChange={e => setSelectedCamp(e.target.value)}
          >
            <option value="">All Camps</option>
            {campNames.map(name => (
              <option key={name} value={name}>{name}</option>
            ))}
          </select>
        </div>
        <div className="form-group">
          <label>Year in NCC</label>
          <select
            value={selectedYear}
            onChange={e => setSelectedYear(e.target.value)}
          >
            <option value="">All Years</option>
            <option value="1st">1st Year</option>
            <option value="2nd">2nd Year</option>
            <option value="3rd">3rd Year</option>
          </select>
        </div>
        <div className="form-group" style={{ alignSelf: 'flex-end' }}>
          <button className="btn" onClick={handleExportAttendance} disabled={!selectedCamp}>
            Export Attendance
          </button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>Camp Name</th>
              <th>Date Interval</th>
              <th>Attendees</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {groupedCamps.map(group => (
              <React.Fragment key={group.label}>
                <tr className="month-group-header">
                  <td colSpan={4}>
                    <strong>{group.label}</strong>
                  </td>
                </tr>
                {group.camps.map(c => {
                  const isExpanded = !!expandedCamps[c.camp_name];
                  const rowsForCamp = getAttendanceRowsForCamp(c.camp_name);
                  
                  let dateDisplay = '—';
                  if (c.parsed.fromDay) {
                    const fromStr = `${ordinalDay(c.parsed.fromDay)} ${c.parsed.fromMonth}`;
                    const toStr = `${ordinalDay(c.parsed.toDay)} ${c.parsed.toMonth} ${c.parsed.toYear}`;
                    dateDisplay = `${fromStr} - ${toStr}`;
                  }

                  return (
                    <React.Fragment key={c.camp_name}>
                      <tr>
                        <td>
                          <button
                            type="button"
                            onClick={() => toggleCampRows(c.camp_name)}
                            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                            aria-label={isExpanded ? `Collapse ${c.parsed.cleanName}` : `Expand ${c.parsed.cleanName}`}
                            title={isExpanded ? 'Hide cadets' : 'Show cadets'}
                          >
                            {isExpanded ? '▼' : '▶'}
                          </button>{' '}
                          {c.parsed.cleanName}
                        </td>
                        <td>{dateDisplay}</td>
                        <td>{c.total_attendees}</td>
                        <td>
                          <button
                            className="btn small danger"
                            onClick={() => handleDeleteCamp(c.camp_name)}
                          >
                            Delete Camp
                          </button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr>
                          <td colSpan={4}>
                            <div className="table-container" style={{ margin: 0 }}>
                              <table className="data-table">
                                <thead>
                                  <tr>
                                    <th>Reg No</th>
                                    <th>Name</th>
                                    <th>Course</th>
                                    <th>Year</th>
                                    <th>School</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {rowsForCamp.length > 0 ? rowsForCamp.map((row, idx) => (
                                    <tr key={`${row.camp_name}-${row.reg_no}-${idx}`}>
                                      <td>{row.reg_no}</td>
                                      <td>{row.name || '-'}</td>
                                      <td>{row.course || '-'}</td>
                                      <td>{row.year_in_ncc || '-'}</td>
                                      <td>{row.school || '-'}</td>
                                    </tr>
                                  )) : (
                                    <tr>
                                      <td colSpan={5}>No attendance records for this camp.</td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {camps.length === 0 && (
        <div className="empty-state">
          <p>No camps found. Create your first camp!</p>
        </div>
      )}

      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Create New Camp</h3>
            <div className="form-group">
              <label>Camp Name *</label>
              <input
                type="text"
                name="name"
                value={campForm.name}
                onChange={handleInputChange}
                placeholder="e.g., Annual Training Camp (ATC)"
              />
            </div>
            <div className="form-group">
              <label>Description</label>
              <textarea
                name="description"
                value={campForm.description}
                onChange={handleInputChange}
                placeholder="Camp description..."
                rows="3"
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>From Date *</label>
                <input
                  type="date"
                  name="fromDate"
                  value={campForm.fromDate}
                  onChange={handleInputChange}
                />
              </div>
              <div className="form-group">
                <label>To Date *</label>
                <input
                  type="date"
                  name="toDate"
                  value={campForm.toDate}
                  onChange={handleInputChange}
                />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Venue</label>
                <input
                  type="text"
                  name="venue"
                  value={campForm.venue}
                  onChange={handleInputChange}
                  placeholder="e.g., Ludhiana"
                />
              </div>
              <div className="form-group">
                <label>Organizer</label>
                <input
                  type="text"
                  name="organizer"
                  value={campForm.organizer}
                  onChange={handleInputChange}
                  placeholder="e.g., 19 Pb Bn NCC"
                />
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowCreateModal(false)}>
                Cancel
              </button>
              <button className="btn primary" onClick={handleCreateCamp}>
                Create Camp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
