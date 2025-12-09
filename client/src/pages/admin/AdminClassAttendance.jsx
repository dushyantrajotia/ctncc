import React, { useEffect, useState } from 'react';
import { fetchClassAttendance } from '../../api/api.js';

export default function AdminClassAttendance() {
  const [year, setYear] = useState('');
  const [school, setSchool] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchClassAttendance({
        year_in_ncc: year,
        school,
      });
      setRows(res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, school]);

  const uniqueSchools = [...new Set(rows.map(r => r.school).filter(Boolean))];

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Class Attendance</h2>

      <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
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

        <select
          className="select"
          value={school}
          onChange={e => setSchool(e.target.value)}
        >
          <option value="">All Schools</option>
          {uniqueSchools.map(s => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <p>Loading...</p>
      ) : rows.length === 0 ? (
        <p>No attendance data.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Reg No</th>
                <th>Name</th>
                <th>Course</th>
                <th>Sem</th>
                <th>Year</th>
                <th>School</th>
                <th>Attendance %</th>
                <th>Present</th>
                <th>Total</th>
                <th>Absent</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.reg_no}>
                  <td>{row.reg_no}</td>
                  <td>{row.name}</td>
                  <td>{row.course}</td>
                  <td>{row.sem}</td>
                  <td>{row.year_in_ncc}</td>
                  <td>{row.school}</td>
                  <td>{row.attendance}</td>
                  <td>{row.present_days}</td>
                  <td>{row.total_days}</td>
                  <td>{row.absent_days}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
