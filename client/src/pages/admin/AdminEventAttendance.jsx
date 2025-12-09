import React, { useEffect, useState } from 'react';
import { fetchEventAttendance } from '../../api/api.js';

export default function AdminEventAttendance() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filterEvent, setFilterEvent] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetchEventAttendance();
      setRows(res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const eventNames = [...new Set(rows.map(r => r.event_name))];

  const filteredRows = rows.filter(row =>
    !filterEvent || row.event_name === filterEvent
  );

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Event Attendance</h2>

      <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
        <select
          className="select"
          value={filterEvent}
          onChange={e => setFilterEvent(e.target.value)}
        >
          <option value="">All Events</option>
          {eventNames.map(ev => (
            <option key={ev} value={ev}>{ev}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <p>Loading...</p>
      ) : filteredRows.length === 0 ? (
        <p>No event attendance data.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Event</th>
                <th>Reg No</th>
                <th>Name</th>
                <th>Year</th>
                <th>Course</th>
                <th>Sem</th>
                <th>School</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, idx) => (
                <tr key={`${row.reg_no}-${row.event_name}-${idx}`}>
                  <td>{row.date}</td>
                  <td>{row.event_name}</td>
                  <td>{row.reg_no}</td>
                  <td>{row.name}</td>
                  <td>{row.year_in_ncc}</td>
                  <td>{row.course}</td>
                  <td>{row.sem}</td>
                  <td>{row.school}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
