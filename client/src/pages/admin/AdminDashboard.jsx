import React, { useEffect, useMemo, useState } from 'react';
import {
  fetchAdminClassAttendance,
  fetchAdminDashboard,
  fetchSessions,
} from '../../api/api.js';
import NccLoader from '../../components/NccLoader.jsx';

const YEAR_ORDER = ['1st', '2nd', '3rd'];
const TEAM_ORDER = ['Alpha', 'Bravo', 'Charlie'];

function normalizeTeam(rawTeam) {
  const value = String(rawTeam || '').trim().toLowerCase();
  if (!value) return null;
  if (value === 'alpha') return 'Alpha';
  if (value === 'bravo') return 'Bravo';
  if (value === 'charlie') return 'Charlie';
  return null;
}

function normalizeYear(rawYear) {
  const value = String(rawYear || '').trim().toLowerCase();
  if (!value) return null;
  if (value.startsWith('1')) return '1st';
  if (value.startsWith('2')) return '2nd';
  if (value.startsWith('3')) return '3rd';
  return null;
}

function parseAttendancePercentage(attendanceValue) {
  if (attendanceValue == null) return 0;
  if (typeof attendanceValue === 'number') return attendanceValue;
  const cleaned = String(attendanceValue).replace('%', '').trim();
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export default function AdminDashboard({ onNavigate }) {
  const [stats, setStats] = useState(null);
  const [cadets, setCadets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastSync, setLastSync] = useState(null);
  const [session, setSession] = useState('');
  const [currentSessionId, setCurrentSessionId] = useState('');
  const [currentClassCount, setCurrentClassCount] = useState(0);
  const [sessionOptions, setSessionOptions] = useState([]);

  useEffect(() => {
    let active = true;
    fetchSessions()
      .then((res) => {
        if (!active) return;
        const curr = res?.currentSession || '2026-27';
        setCurrentSessionId(curr);
        setCurrentClassCount(Number(res?.currentClassCount || 0));
        setSessionOptions(Array.isArray(res?.sessions) ? res.sessions : []);
        setSession(curr);
      })
      .catch(() => {
        if (active) setSession('2026-27');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (session) {
      loadDashboard(session);
    }
  }, [session]);

  const loadDashboard = async (selectedSession = session) => {
    try {
      setLoading(true);
      setError('');

      const [summaryResponse, classAttendanceResponse] = await Promise.all([
        fetchAdminDashboard(),
        fetchAdminClassAttendance({ session: selectedSession }),
      ]);

      setStats(summaryResponse?.data || null);
      setCadets(classAttendanceResponse?.data || []);
      setLastSync(new Date());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const analytics = useMemo(() => {
    const yearStrength = {
      '1st': 0,
      '2nd': 0,
      '3rd': 0,
    };

    const detainedVsNotByYear = {
      '1st': { detained: 0, notDetained: 0 },
      '2nd': { detained: 0, notDetained: 0 },
      '3rd': { detained: 0, notDetained: 0 },
    };

    const teamStrengthByYear = {
      '1st': { Alpha: 0, Bravo: 0, Charlie: 0 },
      '2nd': { Alpha: 0, Bravo: 0, Charlie: 0 },
      '3rd': { Alpha: 0, Bravo: 0, Charlie: 0 },
    };

    (cadets || []).forEach(cadet => {
      const normalizedYear = normalizeYear(cadet.year_in_ncc);
      if (!normalizedYear) return;

      yearStrength[normalizedYear] += 1;

      const normalizedTeam = normalizeTeam(cadet.team);
      if (normalizedTeam) {
        teamStrengthByYear[normalizedYear][normalizedTeam] += 1;
      }

      const attendance = parseAttendancePercentage(cadet.attendance);
      if (cadet.total_days > 0 && attendance < 75) {
        detainedVsNotByYear[normalizedYear].detained += 1;
      } else {
        detainedVsNotByYear[normalizedYear].notDetained += 1;
      }
    });

    return {
      yearStrength,
      detainedVsNotByYear,
      teamStrengthByYear,
    };
  }, [cadets]);

  const maxYearStrength = Math.max(...YEAR_ORDER.map(year => analytics.yearStrength[year]), 1);
  const maxTeamYearStrength = Math.max(
    ...YEAR_ORDER.flatMap(year => TEAM_ORDER.map(team => analytics.teamStrengthByYear[year][team])),
    1
  );
  const totalDetainedCadets = YEAR_ORDER.reduce((sum, year) => {
    return sum + (analytics.detainedVsNotByYear[year]?.detained || 0);
  }, 0);

  if (loading) return <NccLoader label="Loading dashboard" />;
  if (error) return <div className="error">Error: {error}</div>;

  return (
    <div className="admin-dashboard">
      {/* Session Selector Banner */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
        padding: '12px 16px',
        backgroundColor: '#fff',
        borderRadius: 10,
        boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
        marginBottom: 16
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 700, color: '#14243b', fontSize: '0.95rem' }}>Academic Session:</span>
          <select
            value={session}
            onChange={(e) => setSession(e.target.value)}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: '1.5px solid #143f6b',
              fontWeight: 600,
              color: '#143f6b',
              backgroundColor: '#f0f6fb',
              cursor: 'pointer'
            }}
          >
            {(sessionOptions.length > 0 ? sessionOptions : [
              { id: currentSessionId || session || '2026-27', label: `Session ${currentSessionId || session || '2026-27'} (Current)`, isCurrent: true },
              { id: '2025-26', label: 'Session 2025-26 (38 Classes Archive)', isCurrent: false },
            ]).map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
          <span style={{
            fontSize: '0.8rem',
            padding: '3px 8px',
            borderRadius: 12,
            backgroundColor: session === (currentSessionId || session) ? '#dcfce7' : '#fef3c7',
            color: session === (currentSessionId || session) ? '#166534' : '#92400e',
            fontWeight: 600
          }}>
            {session === (currentSessionId || session)
              ? `● Current Active Session (${currentClassCount} Classes)`
              : '📂 Historical Archive (38 Classes)'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn small secondary"
            onClick={() => loadDashboard(session)}
          >
            ↻ Refresh
          </button>
          <a
            href="/api/admin/download-archive-2025-26"
            className="btn small"
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 }}
            download
          >
            📥 Download 2025-26 Excel Archive
          </a>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value">{stats?.cadets || 0}</div>
          <div className="stat-label">Total Enrolled Cadets</div>
        </div>

        <div className="stat-card">
          <div className="stat-value" style={{ color: totalDetainedCadets > 0 ? '#a41623' : '#15803d' }}>
            {totalDetainedCadets}
          </div>
          <div className="stat-label">Detained (&lt; 75% Attendance)</div>
        </div>

        <div className="stat-card">
          <div className="stat-value" style={{ color: '#05668d' }}>
            {Math.max(0, (cadets?.length || 0) - totalDetainedCadets)}
          </div>
          <div className="stat-label">Eligible (&ge; 75% Attendance)</div>
        </div>
      </div>

      <div className="dashboard-sections">
        <div className="section">
          <h3>Cadet Strength by Year</h3>
          <p className="text-muted" style={{ marginTop: 0 }}>
            Comparison of 1st, 2nd, and 3rd year cadet strength.
          </p>

          <div className="year-strength-chart">
            {YEAR_ORDER.map(year => {
              const value = analytics.yearStrength[year];
              const heightPercent = Math.max((value / maxYearStrength) * 100, value > 0 ? 8 : 2);
              return (
                <div className="year-strength-item" key={year}>
                  <div className="year-strength-value">{value}</div>
                  <div className="year-strength-bar-wrap">
                    <div className="year-strength-bar" style={{ height: `${heightPercent}%` }} />
                  </div>
                  <div className="year-strength-label">{year}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="section">
          <h3>Cadet Strength by Team and Year</h3>
          <p className="text-muted" style={{ marginTop: 0 }}>
            Team-wise strength split for each NCC year.
          </p>

          <div className="mini-chart-list">
            {YEAR_ORDER.map(year => (
              <div key={year} style={{ marginBottom: 14 }}>
                <div style={{ fontWeight: 700, marginBottom: 8 }}>{year} Year</div>
                {TEAM_ORDER.map(team => {
                  const value = analytics.teamStrengthByYear[year][team];
                  const widthPercent = Math.max((value / maxTeamYearStrength) * 100, value > 0 ? 5 : 2);
                  const fillColor = team === 'Alpha' ? '#2563eb' : team === 'Bravo' ? '#f59e0b' : '#16a34a';

                  return (
                    <div className="mini-chart-row" key={`${year}-${team}`}>
                      <div className="mini-chart-label">{team}</div>
                      <div className="mini-chart-track">
                        <div className="mini-chart-fill" style={{ width: `${widthPercent}%`, background: fillColor }} />
                      </div>
                      <div className="mini-chart-value">{value}</div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        <div className="section">
          <h3>Detained vs Not Detained by Year</h3>
          <p className="text-muted" style={{ marginTop: 0 }}>
            Detention threshold is attendance below 75%.
          </p>

          <div className="detained-chart-list">
            {YEAR_ORDER.map(year => {
              const detained = analytics.detainedVsNotByYear[year].detained;
              const notDetained = analytics.detainedVsNotByYear[year].notDetained;
              const total = detained + notDetained;
              const detainedPercent = total > 0 ? (detained / total) * 100 : 0;
              const safePercent = total > 0 ? (notDetained / total) * 100 : 0;
              const pieStyle = {
                background: `conic-gradient(#dc2626 0 ${detainedPercent}%, #16a34a ${detainedPercent}% 100%)`,
              };

              return (
                <div className="detained-row" key={year}>
                  <div className="detained-year">{year} Year</div>
                  <div className="detained-pie-wrap">
                    <div className="detained-pie" style={pieStyle} role="img" aria-label={`${year}: ${detained} detained and ${notDetained} not detained`}>
                      <div className="detained-pie-center">{total}</div>
                    </div>
                  </div>
                  <div className="detained-values">
                    <span className="detained-count">Detained: {detained} ({detainedPercent.toFixed(1)}%)</span>
                    <span className="safe-count">Not Detained: {notDetained} ({safePercent.toFixed(1)}%)</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      
    </div>
  );
}
