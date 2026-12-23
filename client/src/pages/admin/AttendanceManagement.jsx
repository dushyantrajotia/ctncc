import React, { useState, useEffect } from 'react';
import QrScanner from '../../components/QrScanner.jsx';
import ErrorBoundary from '../../components/ErrorBoundary.jsx';
import ExportAttendance from '../shared/ExportAttendance.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import NccLoader from '../../components/NccLoader.jsx';
import { 
  manualAttendance, 
  deleteAttendanceRecord,
  bulkMarkAttendance,
  bulkRecordEventAttendance,
  bulkRecordCampAttendance,
  fetchAdminClassAttendance 
} from '../../api/api.js';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatEventNameWithDate(name, dateStr) {
  const trimmed = String(name || '').trim();
  if (!dateStr) return trimmed;
  const d = new Date(dateStr + 'T00:00:00');
  if (isNaN(d.getTime())) return trimmed;
  const day = d.getDate();
  const month = MONTH_NAMES[d.getMonth()];
  const year = d.getFullYear();
  return `${trimmed} (${day} ${month} ${year})`;
}

function formatCampNameWithDates(name, fromDateStr, toDateStr) {
  const trimmed = String(name || '').trim();
  if (!fromDateStr || !toDateStr) return trimmed;
  
  const fD = new Date(fromDateStr + 'T00:00:00');
  const tD = new Date(toDateStr + 'T00:00:00');
  if (isNaN(fD.getTime()) || isNaN(tD.getTime())) return trimmed;
  
  const fromDay = fD.getDate();
  const fromMonth = MONTH_NAMES[fD.getMonth()];
  const fromYear = fD.getFullYear();
  
  const toDay = tD.getDate();
  const toMonth = MONTH_NAMES[tD.getMonth()];
  const toYear = tD.getFullYear();
  
  return `${trimmed} (${fromDay} ${fromMonth} ${fromYear} - ${toDay} ${toMonth} ${toYear})`;
}

export default function AttendanceManagement({ initialView = 'qr', onNavigate }) {
  const { toast, confirmDialog } = useToast();
  const [cadets, setCadets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attendanceView, setAttendanceView] = useState(initialView || 'qr');
  const [qrMode, setQrMode] = useState('class');
  const [qrStatus, setQrStatus] = useState('');

  useEffect(() => {
    if (initialView) {
      setAttendanceView(initialView);
    }
  }, [initialView]);
  
  // Manual attendance state
  const [manualData, setManualData] = useState({
    regNo: '',
    date: new Date().toISOString().split('T')[0],
    status: 'P'
  });
  
  // Bulk attendance state
  const [bulkData, setBulkData] = useState([]);
  const [bulkDate, setBulkDate] = useState(new Date().toISOString().split('T')[0]);
  const [bulkStatus, setBulkStatus] = useState('P');
  const [bulkSearch, setBulkSearch] = useState('');

  // Bulk event attendance state
  const [eventBulkData, setEventBulkData] = useState([]);
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState(new Date().toISOString().split('T')[0]);
  const [eventSearch, setEventSearch] = useState('');

  // Bulk camp attendance state
  const [campBulkData, setCampBulkData] = useState([]);
  const [campName, setCampName] = useState('');
  const [campFromDate, setCampFromDate] = useState(new Date().toISOString().split('T')[0]);
  const [campToDate, setCampToDate] = useState(new Date().toISOString().split('T')[0]);
  const [campSearch, setCampSearch] = useState('');

  // Bulk mode: 'class', 'event', or 'camp'
  const [bulkMode, setBulkMode] = useState('class');
  
  // Delete attendance state
  const [deleteData, setDeleteData] = useState({
    regNo: '',
    date: ''
  });

  useEffect(() => {
    loadCadets();
  }, []);

  const loadCadets = async () => {
    try {
      setLoading(true);
      const { data } = await fetchAdminClassAttendance();
      setCadets(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleManualAttendance = async () => {
    try {
      if (!manualData.regNo || !manualData.date) {
        toast.error('Registration number and date are required');
        return;
      }

      await manualAttendance(manualData.regNo, manualData.date, manualData.status);
      toast.success(`Marked ${manualData.regNo} as ${manualData.status === 'P' ? 'present' : 'absent'} for ${manualData.date}`);
      
      // Reset form
      setManualData({
        regNo: '',
        date: new Date().toISOString().split('T')[0],
        status: 'P'
      });
    } catch (err) {
      toast.error('Error marking attendance: ' + err.message);
    }
  };

  const handleDeleteAttendance = async () => {
    try {
      if (!deleteData.regNo || !deleteData.date) {
        toast.error('Registration number and date are required');
        return;
      }

      const confirmed = await confirmDialog({
        title: 'Delete Attendance Record',
        message: `Delete attendance record for ${deleteData.regNo} on ${deleteData.date}?`,
        confirmText: 'Delete',
        danger: true,
      });
      if (!confirmed) return;

      await deleteAttendanceRecord(deleteData.regNo, deleteData.date);
      toast.success('Attendance record deleted successfully!');
      
      // Reset form
      setDeleteData({
        regNo: '',
        date: ''
      });
    } catch (err) {
      toast.error('Error deleting attendance: ' + err.message);
    }
  };

  const handleBulkAttendance = async () => {
    try {
      if (bulkData.length === 0) {
        toast.error('No cadets selected for bulk attendance');
        return;
      }

      if (!bulkDate) {
        toast.error('Date is required for bulk attendance');
        return;
      }

      const attendanceData = bulkData.map(regNo => ({
        regNo,
        date: bulkDate,
        status: bulkStatus
      }));

      await bulkMarkAttendance(attendanceData);
      toast.success(`Bulk attendance marked for ${bulkData.length} cadets`);
      
      // Reset
      setBulkData([]);
    } catch (err) {
      toast.error('Error in bulk attendance: ' + err.message);
    }
  };

  const toggleBulkSelection = (regNo) => {
    setBulkData(prev => 
      prev.includes(regNo) 
        ? prev.filter(id => id !== regNo)
        : [...prev, regNo]
    );
  };

  const selectAllCadets = () => {
    const target = filteredBulkCadets.map(c => c.reg_no);
    const allSelected = target.length > 0 && target.every(regNo => bulkData.includes(regNo));

    if (allSelected) {
      setBulkData(prev => prev.filter(regNo => !target.includes(regNo)));
      return;
    }

    setBulkData(prev => [...new Set([...prev, ...target])]);
  };

  const toggleEventSelection = (regNo) => {
    setEventBulkData(prev => 
      prev.includes(regNo)
        ? prev.filter(id => id !== regNo)
        : [...prev, regNo]
    );
  };

  const selectAllEventCadets = () => {
    const target = filteredEventCadets.map(c => c.reg_no);
    const allSelected = target.length > 0 && target.every(regNo => eventBulkData.includes(regNo));

    if (allSelected) {
      setEventBulkData(prev => prev.filter(regNo => !target.includes(regNo)));
      return;
    }

    setEventBulkData(prev => [...new Set([...prev, ...target])]);
  };

  const handleBulkEventAttendance = async () => {
    try {
      if (!eventName.trim()) {
        toast.error('Event name is required');
        return;
      }

      if (!eventDate) {
        toast.error('Event date is required');
        return;
      }

      if (eventBulkData.length === 0) {
        toast.error('No cadets selected for bulk event attendance');
        return;
      }

      const fullEventName = formatEventNameWithDate(eventName, eventDate);
      const eventAttendanceData = eventBulkData.map(regNo => ({ regNo, eventName: fullEventName }));
      await bulkRecordEventAttendance(eventAttendanceData);
      toast.success(`Bulk event attendance recorded for ${eventBulkData.length} cadets`);
      setEventBulkData([]);
      setEventName('');
      setEventDate(new Date().toISOString().split('T')[0]);
    } catch (err) {
      toast.error('Error in bulk event attendance: ' + err.message);
    }
  };

  const toggleCampSelection = (regNo) => {
    setCampBulkData(prev => 
      prev.includes(regNo)
        ? prev.filter(id => id !== regNo)
        : [...prev, regNo]
    );
  };

  const selectAllCampCadets = () => {
    const target = filteredCampCadets.map(c => c.reg_no);
    const allSelected = target.length > 0 && target.every(regNo => campBulkData.includes(regNo));

    if (allSelected) {
      setCampBulkData(prev => prev.filter(regNo => !target.includes(regNo)));
      return;
    }

    setCampBulkData(prev => [...new Set([...prev, ...target])]);
  };

  const handleBulkCampAttendance = async () => {
    try {
      if (!campName.trim()) {
        toast.error('Camp name is required');
        return;
      }

      if (!campFromDate || !campToDate) {
        toast.error('Camp from and to dates are required');
        return;
      }

      if (campBulkData.length === 0) {
        toast.error('No cadets selected for bulk camp attendance');
        return;
      }

      const fullCampName = formatCampNameWithDates(campName, campFromDate, campToDate);
      const campAttendanceData = campBulkData.map(regNo => ({ regNo, campName: fullCampName }));
      await bulkRecordCampAttendance(campAttendanceData);
      toast.success(`Bulk camp attendance recorded for ${campBulkData.length} cadets`);
      setCampBulkData([]);
      setCampName('');
      setCampFromDate(new Date().toISOString().split('T')[0]);
      setCampToDate(new Date().toISOString().split('T')[0]);
    } catch (err) {
      toast.error('Error in bulk camp attendance: ' + err.message);
    }
  };

  const filteredBulkCadets = cadets.filter(cadet => {
    const q = bulkSearch.trim().toLowerCase();
    if (!q) return true;
    return String(cadet.reg_no || '').toLowerCase().includes(q)
      || String(cadet.name || '').toLowerCase().includes(q)
      || String(cadet.school || '').toLowerCase().includes(q);
  });

  const filteredEventCadets = cadets.filter(cadet => {
    const q = eventSearch.trim().toLowerCase();
    if (!q) return true;
    return String(cadet.reg_no || '').toLowerCase().includes(q)
      || String(cadet.name || '').toLowerCase().includes(q)
      || String(cadet.school || '').toLowerCase().includes(q);
  });

  const filteredCampCadets = cadets.filter(cadet => {
    const q = campSearch.trim().toLowerCase();
    if (!q) return true;
    return String(cadet.reg_no || '').toLowerCase().includes(q)
      || String(cadet.name || '').toLowerCase().includes(q)
      || String(cadet.school || '').toLowerCase().includes(q);
  });

  if (loading) return <NccLoader label="Loading cadets" />;

  return (
    <div className="attendance-management">
      <h2>Attendance Management</h2>

      {error && <div className="error">{error}</div>}

      <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
        <button
          className={`btn ${attendanceView === 'qr' ? 'primary' : 'secondary'}`}
          onClick={() => setAttendanceView('qr')}
          type="button"
        >
          📷 QR Scanner
        </button>
        <button
          className={`btn ${attendanceView === 'records' ? 'primary' : 'secondary'}`}
          onClick={() => setAttendanceView('records')}
          type="button"
        >
          📝 Manual & Bulk Tools
        </button>
        <button
          className={`btn ${attendanceView === 'export' ? 'primary' : 'secondary'}`}
          onClick={() => setAttendanceView('export')}
          type="button"
        >
          📥 Export Excel
        </button>
      </div>

      {attendanceView === 'qr' && (
        <div className="card" style={{ maxWidth: 640, margin: '0 auto', padding: 20 }}>
          <h3 style={{ marginTop: 0 }}>QR Code Attendance Scanner</h3>
          <p className="text-muted" style={{ marginTop: 0, fontSize: '0.9rem' }}>
            Scan cadet QR codes for regular class, event, or training camp.
          </p>

          <div className="form-row" style={{ marginBottom: 16 }}>
            <label style={{ fontWeight: 600, display: 'block', marginBottom: 6 }}>Attendance Mode</label>
            <select
              className="select"
              value={qrMode}
              onChange={e => setQrMode(e.target.value)}
            >
              <option value="class">Regular Class Attendance</option>
              <option value="event">Special Event Attendance</option>
              <option value="camp">Training Camp Attendance</option>
            </select>
          </div>

          <ErrorBoundary fallbackTitle="QR Scanner Error"><QrScanner mode={qrMode} onStatus={setQrStatus} /></ErrorBoundary>

          {qrStatus && (
            <div style={{
              marginTop: 12,
              padding: '10px 14px',
              borderRadius: 8,
              background: String(qrStatus || '').toLowerCase().includes('already') ? '#fef3c7' : '#f0fdf4',
              border: `1px solid ${String(qrStatus || '').toLowerCase().includes('already') ? '#fde68a' : '#bbf7d0'}`,
              color: String(qrStatus || '').toLowerCase().includes('already') ? '#92400e' : '#166534',
              fontWeight: 600,
              fontSize: '0.9rem'
            }}>
              {String(qrStatus)}
            </div>
          )}
        </div>
      )}

      {attendanceView === 'export' && (
        <div style={{ maxWidth: 700, margin: '0 auto' }}>
          <ExportAttendance />
        </div>
      )}

      {attendanceView === 'records' && (
        <div className="management-sections">
        {/* Manual Attendance Section */}
        <div className="section">
          <h3>Manual Attendance Entry</h3>
          <div className="form-card">
            <div className="form-row">
              <div className="form-group">
                <label>Registration Number *</label>
                <input
                  type="text"
                  value={manualData.regNo}
                  onChange={(e) => setManualData({...manualData, regNo: e.target.value})}
                  placeholder="Enter reg number"
                />
              </div>
              <div className="form-group">
                <label>Date *</label>
                <input
                  type="date"
                  value={manualData.date}
                  onChange={(e) => setManualData({...manualData, date: e.target.value})}
                />
              </div>
              <div className="form-group">
                <label>Status</label>
                <select
                  value={manualData.status}
                  onChange={(e) => setManualData({...manualData, status: e.target.value})}
                >
                  <option value="P">Present</option>
                  <option value="A">Absent</option>
                </select>
              </div>
            </div>
            <button className="btn primary" onClick={handleManualAttendance}>
              Mark Attendance
            </button>
          </div>
        </div>

        {/* Delete Attendance Section */}
        <div className="section">
          <h3>Delete Attendance Record</h3>
          <div className="form-card">
            <div className="form-row">
              <div className="form-group">
                <label>Registration Number *</label>
                <input
                  type="text"
                  value={deleteData.regNo}
                  onChange={(e) => setDeleteData({...deleteData, regNo: e.target.value})}
                  placeholder="Enter reg number"
                />
              </div>
              <div className="form-group">
                <label>Date *</label>
                <input
                  type="date"
                  value={deleteData.date}
                  onChange={(e) => setDeleteData({...deleteData, date: e.target.value})}
                />
              </div>
            </div>
            <button className="btn danger" onClick={handleDeleteAttendance}>
              Delete Record
            </button>
          </div>
        </div>

        {/* Bulk Attendance (class / event) */}
        <div className="section">
          <h3>Bulk Attendance</h3>
          <div className="form-card">
            <div className="form-row" style={{ alignItems: 'center', marginBottom: 12 }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Mode</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className={bulkMode === 'class' ? 'btn small primary' : 'btn small secondary'} type="button" onClick={() => setBulkMode('class')}>Class Attendance</button>
                  <button className={bulkMode === 'event' ? 'btn small primary' : 'btn small secondary'} type="button" onClick={() => setBulkMode('event')}>Event Attendance</button>
                  <button className={bulkMode === 'camp' ? 'btn small primary' : 'btn small secondary'} type="button" onClick={() => setBulkMode('camp')}>Camp Attendance</button>
                </div>
              </div>
            </div>

            {bulkMode === 'class' ? (
              <div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Date *</label>
                    <input
                      type="date"
                      value={bulkDate}
                      onChange={(e) => setBulkDate(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label>Status</label>
                    <select
                      value={bulkStatus}
                      onChange={(e) => setBulkStatus(e.target.value)}
                    >
                      <option value="P">Present</option>
                      <option value="A">Absent</option>
                    </select>
                  </div>
                </div>

                <div className="bulk-selection-info">
                  <p>Selected: {bulkData.length} cadets</p>
                  <input
                    className="input"
                    style={{ maxWidth: 280 }}
                    value={bulkSearch}
                    onChange={e => setBulkSearch(e.target.value)}
                    placeholder="Search reg no, name, school"
                  />
                  <button className="btn small" onClick={selectAllCadets}>
                    {filteredBulkCadets.length > 0 && filteredBulkCadets.every(c => bulkData.includes(c.reg_no))
                      ? 'Deselect All (Filtered)'
                      : 'Select All (Filtered)'}
                  </button>
                </div>

                <div className="cadet-selection-list">
                  <div style={{ maxHeight: 320, overflowY: 'auto', paddingRight: 8 }}>
                    {filteredBulkCadets.map(cadet => (
                      <div key={`bulk-${cadet.reg_no}`} className="cadet-checkbox-item">
                        <input
                          type="checkbox"
                          id={`cadet-${cadet.reg_no}`}
                          checked={bulkData.includes(cadet.reg_no)}
                          onChange={() => toggleBulkSelection(cadet.reg_no)}
                        />
                        <label htmlFor={`cadet-${cadet.reg_no}`}>
                          {cadet.reg_no} - {cadet.name} ({cadet.school})
                        </label>
                      </div>
                    ))}
                    {filteredBulkCadets.length === 0 && (
                      <p className="text-muted" style={{ margin: 0 }}>No cadets match search.</p>
                    )}
                  </div>
                </div>

                <button 
                  className="btn primary" 
                  onClick={handleBulkAttendance}
                  disabled={bulkData.length === 0}
                >
                  Mark Selected as {bulkStatus === 'P' ? 'Present' : 'Absent'}
                </button>
              </div>
            ) : bulkMode === 'event' ? (
              <div>
                <div className="form-row">
                  <div className="form-group" style={{ flex: 1 }}>
                    <label>Event Name *</label>
                    <input
                      type="text"
                      value={eventName}
                      onChange={(e) => setEventName(e.target.value)}
                      placeholder="e.g., Army Day"
                    />
                  </div>
                  <div className="form-group">
                    <label>Event Date *</label>
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="bulk-selection-info">
                  <p>Selected: {eventBulkData.length} cadets</p>
                  <input
                    className="input"
                    style={{ maxWidth: 280 }}
                    value={eventSearch}
                    onChange={e => setEventSearch(e.target.value)}
                    placeholder="Search reg no, name, school"
                  />
                  <button className="btn small" onClick={selectAllEventCadets}>
                    {filteredEventCadets.length > 0 && filteredEventCadets.every(c => eventBulkData.includes(c.reg_no))
                      ? 'Deselect All (Filtered)'
                      : 'Select All (Filtered)'}
                  </button>
                </div>

                <div className="cadet-selection-list">
                  <div style={{ maxHeight: 320, overflowY: 'auto', paddingRight: 8 }}>
                    {filteredEventCadets.map(cadet => (
                      <div key={`event-${cadet.reg_no}`} className="cadet-checkbox-item">
                        <input
                          type="checkbox"
                          id={`event-cadet-${cadet.reg_no}`}
                          checked={eventBulkData.includes(cadet.reg_no)}
                          onChange={() => toggleEventSelection(cadet.reg_no)}
                        />
                        <label htmlFor={`event-cadet-${cadet.reg_no}`}>
                          {cadet.reg_no} - {cadet.name} ({cadet.school})
                        </label>
                      </div>
                    ))}
                    {filteredEventCadets.length === 0 && (
                      <p className="text-muted" style={{ margin: 0 }}>No cadets match search.</p>
                    )}
                  </div>
                </div>

                <button
                  className="btn primary"
                  onClick={handleBulkEventAttendance}
                  disabled={eventBulkData.length === 0 || !eventName.trim() || !eventDate}
                >
                  Mark Event Attendance
                </button>
              </div>
            ) : (
              <div>
                <div className="form-row">
                  <div className="form-group" style={{ flex: 1 }}>
                    <label>Camp Name *</label>
                    <input
                      type="text"
                      value={campName}
                      onChange={(e) => setCampName(e.target.value)}
                      placeholder="e.g., Annual Training Camp (ATC)"
                    />
                  </div>
                  <div className="form-group">
                    <label>From Date *</label>
                    <input
                      type="date"
                      value={campFromDate}
                      onChange={(e) => setCampFromDate(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label>To Date *</label>
                    <input
                      type="date"
                      value={campToDate}
                      onChange={(e) => setCampToDate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="bulk-selection-info">
                  <p>Selected: {campBulkData.length} cadets</p>
                  <input
                    className="input"
                    style={{ maxWidth: 280 }}
                    value={campSearch}
                    onChange={e => setCampSearch(e.target.value)}
                    placeholder="Search reg no, name, school"
                  />
                  <button className="btn small" onClick={selectAllCampCadets}>
                    {filteredCampCadets.length > 0 && filteredCampCadets.every(c => campBulkData.includes(c.reg_no))
                      ? 'Deselect All (Filtered)'
                      : 'Select All (Filtered)'}
                  </button>
                </div>

                <div className="cadet-selection-list">
                  <div style={{ maxHeight: 320, overflowY: 'auto', paddingRight: 8 }}>
                    {filteredCampCadets.map(cadet => (
                      <div key={`camp-${cadet.reg_no}`} className="cadet-checkbox-item">
                        <input
                          type="checkbox"
                          id={`camp-cadet-${cadet.reg_no}`}
                          checked={campBulkData.includes(cadet.reg_no)}
                          onChange={() => toggleCampSelection(cadet.reg_no)}
                        />
                        <label htmlFor={`camp-cadet-${cadet.reg_no}`}>
                          {cadet.reg_no} - {cadet.name} ({cadet.school})
                        </label>
                      </div>
                    ))}
                    {filteredCampCadets.length === 0 && (
                      <p className="text-muted" style={{ margin: 0 }}>No cadets match search.</p>
                    )}
                  </div>
                </div>

                <button
                  className="btn primary"
                  onClick={handleBulkCampAttendance}
                  disabled={campBulkData.length === 0 || !campName.trim() || !campFromDate || !campToDate}
                >
                  Mark Camp Attendance
                </button>
              </div>
            )}
          </div>
        </div>
        </div>
      )}
    </div>
  );
}