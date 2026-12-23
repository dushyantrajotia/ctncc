import React, { useEffect, useMemo, useState } from 'react';
import { fetchAdminClassAttendance } from '../../api/api.js';
import NccLoader from '../../components/NccLoader.jsx';

const CUSTOM_EXPORT_COLUMNS = [
  { key: 'regimental_number', label: 'Regimental No' },
  { key: 'rank', label: 'Rank' },
  { key: 'name', label: 'Name' },
  { key: 'father_name', label: 'Father Name' },
  { key: 'mother_name', label: 'Mother Name' },
  { key: 'address', label: 'Residential Address' },
  { key: 'date_of_birth', label: 'D.O.B' },
  { key: 'bank_account_number', label: 'Bank Acct No' },
  { key: 'ifsc_code', label: 'IFSC Code' },
  { key: 'blood_group', label: 'Blood Gp' },
  { key: 'mobile_number', label: 'Mob No' },
  { key: 'email_address', label: 'Email Address' },
  { key: 'parents_mobile', label: 'Parents Mob' },
  { key: 'aadhar_number', label: 'Aadhar No' },
  { key: 'reg_no', label: 'URN (Reg No)' },
  { key: 'course', label: 'Course' },
  { key: 'school', label: 'School' },
  { key: 'sem', label: 'Sem' },
  { key: 'year_in_ncc', label: 'Year in NCC' },
  { key: 'team', label: 'Team' },
  { key: 'is_2ic', label: '2IC' },
  { key: 'prev_year1_attendance', label: '1st Yr Att' },
  { key: 'prev_year2_attendance', label: '2nd Yr Att' },
];

const DEFAULT_CUSTOM_COLUMNS = ['regimental_number', 'rank', 'name', 'father_name', 'mobile_number', 'course', 'school'];

const YEAR_OPTIONS = ['1st', '2nd', '3rd'];

const normalizeYear = (rawYear) => {
  const val = String(rawYear || '').trim().toLowerCase();
  if (val.startsWith('1')) return '1st';
  if (val.startsWith('2')) return '2nd';
  if (val.startsWith('3')) return '3rd';
  return '';
};

export default function DatabaseTools() {
  const [exportType, setExportType] = useState('present');
  const [date, setDate] = useState('');
  const [year, setYear] = useState('');
  const [eventName, setEventName] = useState('');
  const [message, setMessage] = useState('');
  const [cadets, setCadets] = useState([]);
  const [cadetSearch, setCadetSearch] = useState('');
  const [selectedCadets, setSelectedCadets] = useState([]);
  const [selectedColumns, setSelectedColumns] = useState(DEFAULT_CUSTOM_COLUMNS);
  const [filterYears, setFilterYears] = useState([]);
  const [loadingCadets, setLoadingCadets] = useState(false);
  const [exportingCustom, setExportingCustom] = useState(false);

  useEffect(() => {
    loadCadets();
  }, []);

  const loadCadets = async () => {
    try {
      setLoadingCadets(true);
      const { data } = await fetchAdminClassAttendance();
      const sortedCadets = (data || []).slice().sort((a, b) => {
        const schoolCompare = String(a.school || '').localeCompare(String(b.school || ''));
        if (schoolCompare !== 0) return schoolCompare;
        const yrA = normalizeYear(a.year_in_ncc) || '9';
        const yrB = normalizeYear(b.year_in_ncc) || '9';
        if (yrA !== yrB) return yrA.localeCompare(yrB);
        const nameA = String(a.name || '').localeCompare(String(b.name || ''));
        if (nameA !== 0) return nameA;
        return String(a.reg_no || '').localeCompare(String(b.reg_no || ''));
      });
      setCadets(sortedCadets);
    } catch (err) {
      setMessage(`Failed to load cadets: ${err.message}`);
    } finally {
      setLoadingCadets(false);
    }
  };

  const yearCounts = useMemo(() => {
    const counts = { '1st': 0, '2nd': 0, '3rd': 0, other: 0 };
    cadets.forEach(cadet => {
      const yr = normalizeYear(cadet.year_in_ncc);
      if (counts[yr] !== undefined) {
        counts[yr]++;
      } else {
        counts.other++;
      }
    });
    return counts;
  }, [cadets]);

  const selectedYearCounts = useMemo(() => {
    const selectedSet = new Set(selectedCadets.map(String));
    const counts = { '1st': 0, '2nd': 0, '3rd': 0, other: 0 };
    cadets.forEach(cadet => {
      if (selectedSet.has(String(cadet.reg_no))) {
        const yr = normalizeYear(cadet.year_in_ncc);
        if (counts[yr] !== undefined) {
          counts[yr]++;
        } else {
          counts.other++;
        }
      }
    });
    return counts;
  }, [cadets, selectedCadets]);

  const isYearFullySelected = (yr) => {
    const total = yearCounts[yr] || 0;
    return total > 0 && selectedYearCounts[yr] === total;
  };

  const isYearPartiallySelected = (yr) => {
    const total = yearCounts[yr] || 0;
    const selected = selectedYearCounts[yr] || 0;
    return selected > 0 && selected < total;
  };

  const toggleCadetsByYear = (yr) => {
    const targetRegs = cadets
      .filter(cadet => (yr === 'other' ? !normalizeYear(cadet.year_in_ncc) : normalizeYear(cadet.year_in_ncc) === yr))
      .map(cadet => String(cadet.reg_no));

    if (targetRegs.length === 0) return;

    const fullySelected = isYearFullySelected(yr);

    setSelectedCadets(prev => {
      if (fullySelected) {
        const removeSet = new Set(targetRegs);
        return prev.filter(regNo => !removeSet.has(regNo));
      }
      const currentSet = new Set(prev);
      const toAdd = targetRegs.filter(regNo => !currentSet.has(regNo));
      return [...prev, ...toAdd];
    });
  };

  const toggleFilterYear = (yr) => {
    setFilterYears(prev => (
      prev.includes(yr)
        ? prev.filter(item => item !== yr)
        : [...prev, yr]
    ));
  };

  const filteredCadets = useMemo(() => {
    let list = cadets;

    if (filterYears.length > 0) {
      list = list.filter(cadet => {
        const yr = normalizeYear(cadet.year_in_ncc);
        return filterYears.includes(yr);
      });
    }

    const search = cadetSearch.trim().toLowerCase();
    if (search) {
      list = list.filter(cadet => {
        const values = [cadet.reg_no, cadet.name, cadet.father_name, cadet.school, cadet.course, cadet.year_in_ncc];
        return values.some(value => String(value || '').toLowerCase().includes(search));
      });
    }

    return list;
  }, [cadets, filterYears, cadetSearch]);

  const selectedCadetCount = selectedCadets.length;
  const selectedColumnCount = selectedColumns.length;
  const visibleCadetRegs = filteredCadets.map(cadet => String(cadet.reg_no));
  const allVisibleSelected = visibleCadetRegs.length > 0 && visibleCadetRegs.every(regNo => selectedCadets.includes(regNo));

  const toggleCadet = (regNo) => {
    const regNoValue = String(regNo);
    setSelectedCadets(prev => (
      prev.includes(regNoValue)
        ? prev.filter(item => item !== regNoValue)
        : [...prev, regNoValue]
    ));
  };

  const toggleVisibleCadets = () => {
    setSelectedCadets(prev => {
      if (allVisibleSelected) {
        const visible = new Set(visibleCadetRegs);
        return prev.filter(regNo => !visible.has(regNo));
      }

      const merged = [...prev];
      visibleCadetRegs.forEach(regNo => {
        if (!merged.includes(regNo)) {
          merged.push(regNo);
        }
      });
      return merged;
    });
  };

  const toggleColumn = (columnKey) => {
    setSelectedColumns(prev => (
      prev.includes(columnKey)
        ? prev.filter(item => item !== columnKey)
        : [...prev, columnKey]
    ));
  };

  const parseDownloadName = (contentDisposition) => {
    if (!contentDisposition) return 'custom_cadet_export.xlsx';
    const match = contentDisposition.match(/filename="?([^";]+)"?/i);
    return match ? match[1] : 'custom_cadet_export.xlsx';
  };

  const handleCustomExport = async () => {
    if (!selectedCadets.length) {
      setMessage('Select at least one cadet to export');
      return;
    }

    if (!selectedColumns.length) {
      setMessage('Select at least one column to export');
      return;
    }

    try {
      setExportingCustom(true);
      setMessage('');

      const res = await fetch('/api/admin/export-custom-cadets-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          regNos: selectedCadets,
          columns: selectedColumns,
          years: YEAR_OPTIONS.filter(yr => isYearFullySelected(yr)),
        }),
      });

      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({}));
        throw new Error(errorBody.error || errorBody.message || 'Custom export failed');
      }

      const blob = await res.blob();
      const downloadName = parseDownloadName(res.headers.get('content-disposition'));
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = downloadName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      setMessage(`Exported ${selectedCadets.length} cadet(s) with ${selectedColumns.length} column(s).`);
    } catch (err) {
      setMessage('Export failed: ' + err.message);
    } finally {
      setExportingCustom(false);
    }
  };

  const handleExport = () => {
    try {
      let downloadUrl = '';
      switch (exportType) {
        case 'present':
          if (!date) {
            setMessage('Select date for present export');
            return;
          }
          downloadUrl = `/export-excel?date=${encodeURIComponent(date)}${year ? `&year_in_ncc=${encodeURIComponent(year)}` : ''}`;
          break;
        case 'absent':
          if (!date) {
            setMessage('Select date for absent export');
            return;
          }
          downloadUrl = `/export-absent-excel?date=${encodeURIComponent(date)}${year ? `&year_in_ncc=${encodeURIComponent(year)}` : ''}`;
          break;
        case 'event':
          if (!eventName.trim()) {
            setMessage('Enter event name for event export');
            return;
          }
          downloadUrl = `/export-event-attendance-excel?event_name=${encodeURIComponent(eventName.trim())}${year ? `&year_in_ncc=${encodeURIComponent(year)}` : ''}`;
          break;
        default:
          return;
      }

      window.open(downloadUrl, '_blank');
      setMessage('Export started in a new tab.');
    } catch (err) {
      setMessage('Export failed: ' + err.message);
    }
  };

  return (
    <div className="database-tools">
      <h2>Database Tools</h2>

      {message && (
        <div className={`message ${message.includes('failed') ? 'error' : 'success'}`}>
          {message}
        </div>
      )}

      <div className="tools-grid">
        {/* Custom Export Section (full width) */}
        <div className="tool-section" style={{ gridColumn: '1 / -1' }}>
          <h3>Custom Cadet Export</h3>
          <div className="tool-card">
            <div className="info-box" style={{ marginBottom: 14 }}>
              <p style={{ marginTop: 0, marginBottom: 6 }}>
                Pick the columns you need and select cadets by year or individually. The generated Excel file will include only the selected cadets and columns.
              </p>
              <p style={{ margin: 0, fontSize: '0.88rem' }}>
                Selected cadets: <strong>{selectedCadetCount}</strong> of <strong>{cadets.length}</strong>
                {selectedCadetCount > 0 && (
                  <span style={{ color: '#4b5563', marginLeft: 8 }}>
                    ({selectedYearCounts['1st']} in 1st Yr • {selectedYearCounts['2nd']} in 2nd Yr • {selectedYearCounts['3rd']} in 3rd Yr{selectedYearCounts.other > 0 ? ` • ${selectedYearCounts.other} Other` : ''})
                  </span>
                )}
                {' '}| Selected columns: <strong>{selectedColumnCount}</strong> of <strong>{CUSTOM_EXPORT_COLUMNS.length}</strong>
              </p>
            </div>

            {/* Year Multi-Selection Box */}
            <div className="year-export-box">
              <div className="year-export-header">
                <div className="year-export-title-group">
                  <h4>
                    <span>🎓</span> Select Cadets by Year in NCC
                  </h4>
                  <p>
                    Click any year to select all its cadets. Pick 1st year, 2nd year, 3rd year, or any combination (any 2 or all 3).
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn small secondary"
                    onClick={() => setSelectedCadets(cadets.map(c => String(c.reg_no)))}
                    disabled={loadingCadets || cadets.length === 0 || selectedCadets.length === cadets.length}
                    style={{ fontSize: '0.78rem', padding: '5px 10px' }}
                  >
                    Select All ({cadets.length})
                  </button>
                  <button
                    type="button"
                    className="btn small secondary"
                    onClick={() => setSelectedCadets([])}
                    disabled={!selectedCadets.length}
                    style={{ fontSize: '0.78rem', padding: '5px 10px' }}
                  >
                    Clear All
                  </button>
                </div>
              </div>

              <div className="year-cards-grid">
                {YEAR_OPTIONS.map(yr => {
                  const total = yearCounts[yr] || 0;
                  const selected = selectedYearCounts[yr] || 0;
                  const isFull = total > 0 && selected === total;
                  const isPartial = selected > 0 && selected < total;

                  return (
                    <div
                      key={yr}
                      className={`year-select-card ${isFull ? 'active' : isPartial ? 'partial' : ''}`}
                      onClick={() => toggleCadetsByYear(yr)}
                    >
                      <div className="year-select-card-left">
                        <input
                          type="checkbox"
                          checked={isFull}
                          ref={el => { if (el) el.indeterminate = isPartial; }}
                          onChange={() => {}}
                        />
                        <div>
                          <div className="year-select-card-name">
                            {yr} Year Cadets
                          </div>
                          <div className="year-select-card-count">
                            {selected} of {total} selected
                          </div>
                        </div>
                      </div>
                      <span className="year-card-status-badge">
                        {isFull ? 'Selected' : isPartial ? 'Partial' : total > 0 ? 'Click to Add' : 'None'}
                      </span>
                    </div>
                  );
                })}

                {yearCounts.other > 0 && (
                  <div
                    key="other"
                    className={`year-select-card ${isYearFullySelected('other') ? 'active' : isYearPartiallySelected('other') ? 'partial' : ''}`}
                    onClick={() => toggleCadetsByYear('other')}
                  >
                    <div className="year-select-card-left">
                      <input
                        type="checkbox"
                        checked={isYearFullySelected('other')}
                        ref={el => { if (el) el.indeterminate = isYearPartiallySelected('other'); }}
                        onChange={() => {}}
                      />
                      <div>
                        <div className="year-select-card-name">
                          Other / Unassigned
                        </div>
                        <div className="year-select-card-count">
                          {selectedYearCounts.other} of {yearCounts.other} selected
                        </div>
                      </div>
                    </div>
                    <span className="year-card-status-badge">
                      {isYearFullySelected('other') ? 'Selected' : isYearPartiallySelected('other') ? 'Partial' : 'Click to Add'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Search and View Filter Bar */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end', marginBottom: 12 }}>
              <div style={{ flex: '2 1 260px' }}>
                <label style={{ display: 'block', marginBottom: 6, fontSize: '0.88rem', fontWeight: 600, color: '#3a465d' }}>
                  Search Cadets
                </label>
                <input
                  value={cadetSearch}
                  onChange={e => setCadetSearch(e.target.value)}
                  placeholder="Search by name, reg no, school, course, or father name"
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ flex: '1 1 260px' }}>
                <label style={{ display: 'block', marginBottom: 6, fontSize: '0.88rem', fontWeight: 600, color: '#3a465d' }}>
                  Filter Cadet List by Year
                </label>
                <div className="filter-pills-bar">
                  <button
                    type="button"
                    className={`filter-pill-btn ${filterYears.length === 0 ? 'active' : ''}`}
                    onClick={() => setFilterYears([])}
                  >
                    All Years
                  </button>
                  {YEAR_OPTIONS.map(yr => (
                    <button
                      key={yr}
                      type="button"
                      className={`filter-pill-btn ${filterYears.includes(yr) ? 'active' : ''}`}
                      onClick={() => toggleFilterYear(yr)}
                    >
                      {yr} Year ({yearCounts[yr] || 0})
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="action-buttons" style={{ marginBottom: 14 }}>
              <button
                className="btn secondary"
                type="button"
                onClick={toggleVisibleCadets}
                disabled={loadingCadets || filteredCadets.length === 0}
              >
                {allVisibleSelected ? `Unselect Visible Cadets (${filteredCadets.length})` : `Select Visible Cadets (${filteredCadets.length})`}
              </button>
              <button
                className="btn secondary"
                type="button"
                onClick={() => setSelectedCadets([])}
                disabled={!selectedCadets.length}
              >
                Clear Cadet Selection
              </button>
              <button
                className="btn secondary"
                type="button"
                onClick={() => setSelectedColumns(CUSTOM_EXPORT_COLUMNS.map(col => col.key))}
              >
                Select All Columns
              </button>
              <button
                className="btn secondary"
                type="button"
                onClick={() => setSelectedColumns(DEFAULT_CUSTOM_COLUMNS)}
              >
                Reset Columns
              </button>
            </div>

            <div className="custom-export-lists-grid">
              <div>
                <label style={{ display: 'block', marginBottom: 6, fontWeight: 600 }}>
                  Cadet Selection ({filteredCadets.length} shown)
                </label>
                <div className="cadet-selection-list">
                  {loadingCadets ? (
                    <NccLoader size="sm" label="Loading cadets" />
                  ) : filteredCadets.length === 0 ? (
                    <div className="empty-state">No cadets match your search or filter.</div>
                  ) : (
                    filteredCadets.map(cadet => {
                      const regNo = String(cadet.reg_no);
                      const yr = normalizeYear(cadet.year_in_ncc);
                      const yrClass = yr === '1st' ? 'y1' : yr === '2nd' ? 'y2' : yr === '3rd' ? 'y3' : 'y-other';
                      return (
                        <label key={regNo} className="cadet-checkbox-item">
                          <input
                            type="checkbox"
                            checked={selectedCadets.includes(regNo)}
                            onChange={() => toggleCadet(regNo)}
                          />
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', flexWrap: 'wrap' }}>
                            <strong>{cadet.name || 'Unnamed Cadet'}</strong>
                            <span className="text-muted" style={{ fontSize: '0.84rem' }}>
                              ({regNo}{cadet.school ? ` • ${cadet.school}` : ''})
                            </span>
                            {yr ? (
                              <span className={`cadet-year-pill ${yrClass}`}>
                                {yr} Yr
                              </span>
                            ) : null}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: 6, fontWeight: 600 }}>
                  Columns to Export ({selectedColumnCount} of {CUSTOM_EXPORT_COLUMNS.length} selected)
                </label>
                <div className="cadet-selection-list">
                  {CUSTOM_EXPORT_COLUMNS.map(column => (
                    <label key={column.key} className="cadet-checkbox-item">
                      <input
                        type="checkbox"
                        checked={selectedColumns.includes(column.key)}
                        onChange={() => toggleColumn(column.key)}
                      />
                      <span>{column.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <button
              className="btn primary"
              onClick={handleCustomExport}
              disabled={exportingCustom || selectedCadets.length === 0 || selectedColumns.length === 0}
              style={{ minWidth: 220 }}
            >
              {exportingCustom
                ? 'Exporting Excel...'
                : `Download Custom Excel (${selectedCadetCount} Cadet${selectedCadetCount === 1 ? '' : 's'})`}
            </button>
          </div>
        </div>

        {/* Export Section */}
        <div className="tool-section" style={{ gridColumn: '1 / -1' }}>
          <h3>Export Data (Live)</h3>
          <div className="tool-card">
            <div className="form-group">
              <label>Export Type</label>
              <select
                value={exportType}
                onChange={(e) => setExportType(e.target.value)}
              >
                <option value="present">Present Cadets by Date</option>
                <option value="absent">Absent Cadets by Date</option>
                <option value="event">Event Attendance by Event Name</option>
              </select>
            </div>

            {(exportType === 'present' || exportType === 'absent') && (
              <div className="form-row">
                <div className="form-group">
                  <label>Date</label>
                  <input type="date" value={date} onChange={e => setDate(e.target.value)} />
                </div>
                <div className="form-group">
                  <label>Year (Optional)</label>
                  <select value={year} onChange={e => setYear(e.target.value)}>
                    <option value="">All Years</option>
                    <option value="1st">1st</option>
                    <option value="2nd">2nd</option>
                    <option value="3rd">3rd</option>
                  </select>
                </div>
              </div>
            )}

            {exportType === 'event' && (
              <div className="form-row">
                <div className="form-group">
                  <label>Event Name</label>
                  <input value={eventName} onChange={e => setEventName(e.target.value)} placeholder="Enter exact event name" />
                </div>
                <div className="form-group">
                  <label>Year (Optional)</label>
                  <select value={year} onChange={e => setYear(e.target.value)}>
                    <option value="">All Years</option>
                    <option value="1st">1st</option>
                    <option value="2nd">2nd</option>
                    <option value="3rd">3rd</option>
                  </select>
                </div>
              </div>
            )}

            <button 
              className="btn primary" 
              onClick={handleExport}
            >
              Export Excel
            </button>
          </div>
        </div>

        {/* Import Section */}
        <div className="tool-section" style={{ gridColumn: '1 / -1' }}>
          <h3>Import Data</h3>
          <div className="tool-card">
            <div className="info-box">
              <p><strong>Current status:</strong> Automated import/backup/restore is not wired to backend yet.</p>
              <p style={{ marginBottom: 0 }}>
                For now, import and deep database operations should be done in Supabase dashboard (as you already do).
              </p>
            </div>
          </div>
        </div>
      </div>

      
    </div>
  );
}