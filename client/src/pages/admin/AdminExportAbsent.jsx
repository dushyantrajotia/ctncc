import React, { useState } from 'react';

export default function AdminExportAbsent() {
  const [date, setDate] = useState('');
  const [year, setYear] = useState('');
  const [school, setSchool] = useState('');
  const [error, setError] = useState('');

  const handleDownload = () => {
    setError('');
    if (!date) {
      setError('Please select a date');
      return;
    }
    if (!year) {
      setError('Please select year in NCC (required for absent list)');
      return;
    }

    const params = new URLSearchParams();
    params.set('date', date);
    params.set('year_in_ncc', year);
    if (school) params.set('school', school);

    window.open(`/export-absent-excel?${params.toString()}`, '_blank');
  };

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Export Absent Cadets (Excel)</h2>
      <p style={{ fontSize: '0.9rem', color: '#6b7280' }}>
        Choose date, year and optional school to download Excel of absent cadets for that day.
      </p>

      {error && <p style={{ color: '#dc2626', fontSize: '0.85rem' }}>{error}</p>}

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
          <option value="">Select Year</option>
          <option value="1st">1st Year</option>
          <option value="2nd">2nd Year</option>
          <option value="3rd">3rd Year</option>
        </select>
      </div>

      <div className="form-row">
        <label>School</label>
        <input
          className="input"
          value={school}
          onChange={e => setSchool(e.target.value)}
          placeholder="Leave empty for all schools"
        />
      </div>

      <button className="btn" onClick={handleDownload}>
        Download Excel
      </button>
    </div>
  );
}
