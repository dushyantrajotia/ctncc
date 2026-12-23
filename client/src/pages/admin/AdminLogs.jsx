import React, { useEffect, useState } from 'react';
import { fetchAdminLogs } from '../../api/api.js';
import NccLoader from '../../components/NccLoader.jsx';

export default function AdminLogs() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastSync, setLastSync] = useState(null);

  const loadLogs = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetchAdminLogs(150);
      setRows(res.data || []);
      setLastSync(new Date());
    } catch (err) {
      setError(err.message || 'Failed to load logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
    const timer = setInterval(loadLogs, 30000);
    return () => clearInterval(timer);
  }, []);

  if (loading) return <NccLoader label="Loading logs" />;

  return (
    <div className="card">
      <div className="page-header-row" style={{ marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>Logs</h2>
        <button className="btn" onClick={loadLogs} type="button">Refresh</button>
      </div>

      {lastSync && (
        <p className="text-muted" style={{ marginTop: 0 }}>
          Last synced: {lastSync.toLocaleString()}
        </p>
      )}

      {error && <div className="error">{error}</div>}

      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Actor</th>
              <th>Table</th>
              <th>Action</th>
              <th>Reg No</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id}>
                <td>{row.timestamp ? new Date(row.timestamp).toLocaleString() : '-'}</td>
                <td>{row.actor || '-'}</td>
                <td>{row.table_name}</td>
                <td>{row.action}</td>
                <td>{row.reg_no || '-'}</td>
                <td>{row.details || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rows.length === 0 && (
        <div className="empty-state">
          <p>No logs found.</p>
        </div>
      )}
    </div>
  );
}
