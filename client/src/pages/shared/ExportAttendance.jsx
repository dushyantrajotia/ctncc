import React, { useEffect, useState } from 'react';
import { fetchClassAttendance, apiUrl } from '../../api/api.js';

const DEFAULT_SCHOOLS = [
  'School of Engineering & Technology',
  'School of Management Studies',
  'School of Social Science & Liberal Arts',
  'School of Pharmaceutical Sciences',
  'School of Law',
  'School of Allied and Healthcare',
  'School of Hotel Management, Airlines and Tourism',
  'School of Design and Innovation',
  'Collegiate'
];

export default function ExportAttendance() {
  const getTodayDate = () => new Date().toISOString().split('T')[0];

  const [exportType, setExportType] = useState('present');
  const [date, setDate] = useState(getTodayDate);
  const [year, setYear] = useState('');
  const [school, setSchool] = useState(''); // Empty string = All Schools
  const [schoolOptions, setSchoolOptions] = useState(DEFAULT_SCHOOLS);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadSchools = async () => {
      try {
        const res = await fetchClassAttendance();
        const rows = res.data || [];
        const dbSchools = rows.map(r => r.school).filter(Boolean);
        const combined = Array.from(new Set([...DEFAULT_SCHOOLS, ...dbSchools])).sort();
        setSchoolOptions(combined);
      } catch (err) {
        console.error('Failed to load dynamic schools list:', err);
        setSchoolOptions(DEFAULT_SCHOOLS);
      }
    };

    loadSchools();
  }, []);

  const handleDownload = () => {
    setError('');

    if (!date) {
      setError('Please select a date');
      return;
    }

    const params = new URLSearchParams();
    params.set('date', date);
    if (year) params.set('year_in_ncc', year);
    if (school) params.set('school', school);

    const endpoint = exportType === 'present' ? '/export-excel' : '/export-absent-excel';
    const downloadUrl = apiUrl(`${endpoint}?${params.toString()}`);
    window.open(downloadUrl, '_blank');
  };

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Export Attendance (Excel)</h2>
      <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>
        Choose export type and filters to download attendance Excel.
      </p>

      {error && <p style={{ color: '#dc2626', fontSize: '0.85rem' }}>{error}</p>}

      <div className="form-row">
        <label>Export Type</label>
        <select
          className="select"
          value={exportType}
          onChange={e => setExportType(e.target.value)}
        >
          <option value="present">Present Cadets</option>
          <option value="absent">Absent Cadets</option>
        </select>
      </div>

      <div className="form-row">
        <label>Date</label>
        <input
          type="date"
          className="input"
          value={date}
          onChange={e => setDate(e.target.value)}
        />
      </div>

      <div className="form-row">
        <label>Year in NCC</label>
        <select
          className="select"
          value={year}
          onChange={e => setYear(e.target.value)}
        >
          <option value="">All Years</option>
          <option value="1st">1st Year</option>
          <option value="2nd">2nd Year</option>
          <option value="3rd">3rd Year</option>
        </select>
      </div>

      <div className="form-row">
        <label>School</label>
        <select
          className="select"
          value={school}
          onChange={e => setSchool(e.target.value)}
        >
          <option value="">All Schools</option>
          {schoolOptions.map(s => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <button className="btn primary" onClick={handleDownload} type="button">
        Download Excel
      </button>
    </div>
  );
}
