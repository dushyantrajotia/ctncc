import React, { useState, useEffect, useMemo } from 'react';
import {
  createEvent,
  deleteEvent,
  fetchAdminEventAttendance,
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
 * Parse event name like "Aabhar (11 April 2026)" into:
 *   { cleanName: "Aabhar", day: 11, month: "April", year: 2026, monthIndex: 3, sortKey: "2026-04-11" }
 * Returns null date fields if the pattern doesn't match.
 */
function parseEventNameAndDate(fullName) {
  const raw = String(fullName || '').trim();
  const match = raw.match(/^(.+?)\s*\((\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\)\s*$/);

  if (!match) {
    return { fullName: raw, cleanName: raw, day: null, month: null, year: null, monthIndex: -1, sortKey: '' };
  }

  const cleanName = match[1].trim();
  const day = parseInt(match[2], 10);
  const month = match[3].charAt(0).toUpperCase() + match[3].slice(1).toLowerCase();
  const year = parseInt(match[4], 10);
  const monthIndex = MONTH_INDEX[month.toLowerCase()] ?? -1;
  const sortKey = monthIndex >= 0
    ? `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    : '';

  return { fullName: raw, cleanName, day, month, year, monthIndex, sortKey };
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

export default function EventManagement() {
  const { toast, confirmDialog } = useToast();
  const [events, setEvents] = useState([]);
  const [eventRows, setEventRows] = useState([]);
  const [expandedEvents, setExpandedEvents] = useState({});
  const [selectedEvent, setSelectedEvent] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [eventForm, setEventForm] = useState({
    name: '',
    description: '',
    date: new Date().toISOString().split('T')[0],
    venue: '',
    organizer: 'NCC Unit'
  });

  useEffect(() => {
    loadEvents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedEvent, selectedYear]);

  const loadEvents = async () => {
    try {
      setLoading(true);
      const { data } = await fetchAdminEventAttendance();
      const rows = Array.isArray(data) ? data : [];
      setEventRows(rows);

      const eventMap = new Map();
      rows.forEach(item => {
        const eventName = item.event_name;
        if (!eventName) return;

        if (selectedEvent && eventName !== selectedEvent) return;
        if (selectedYear && item.year_in_ncc !== selectedYear) return;

        const existing = eventMap.get(eventName);
        if (!existing) {
          eventMap.set(eventName, {
            event_name: eventName,
            attendees: new Set(item.reg_no ? [String(item.reg_no)] : []),
          });
          return;
        }

        if (item.reg_no) {
          existing.attendees.add(String(item.reg_no));
        }
      });

      const aggregatedEvents = Array.from(eventMap.values()).map(event => ({
        event_name: event.event_name,
        total_attendees: event.attendees.size,
      }));

      setEvents(aggregatedEvents);
      setExpandedEvents(prev => {
        const next = {};
        aggregatedEvents.forEach(event => {
          next[event.event_name] = prev[event.event_name] || false;
        });
        return next;
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const eventNames = [...new Set(eventRows.map(item => item.event_name).filter(Boolean))];
  const attendanceRows = eventRows
    .filter(item => (!selectedEvent || item.event_name === selectedEvent))
    .filter(item => (!selectedYear || item.year_in_ncc === selectedYear));

  const getAttendanceRowsForEvent = (eventName) => attendanceRows
    .filter(item => item.event_name === eventName)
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

  // Group events by month
  const groupedEvents = useMemo(() => {
    const parsed = events.map(ev => ({
      ...ev,
      parsed: parseEventNameAndDate(ev.event_name),
    }));

    // Sort by date (events with dates first, then by date ascending)
    parsed.sort((a, b) => {
      if (a.parsed.sortKey && b.parsed.sortKey) return a.parsed.sortKey.localeCompare(b.parsed.sortKey);
      if (a.parsed.sortKey) return -1;
      if (b.parsed.sortKey) return 1;
      return a.parsed.cleanName.localeCompare(b.parsed.cleanName);
    });

    const groups = new Map();
    parsed.forEach(ev => {
      const key = monthYearKey(ev.parsed.monthIndex, ev.parsed.year);
      if (!groups.has(key)) {
        groups.set(key, { label: key, monthIndex: ev.parsed.monthIndex, year: ev.parsed.year, events: [] });
      }
      groups.get(key).events.push(ev);
    });

    // Sort groups chronologically, "Other" at end
    return Array.from(groups.values()).sort((a, b) => {
      if (a.label === 'Other') return 1;
      if (b.label === 'Other') return -1;
      if (a.year !== b.year) return a.year - b.year;
      return a.monthIndex - b.monthIndex;
    });
  }, [events]);

  const toggleEventRows = (eventName) => {
    setExpandedEvents(prev => ({
      ...prev,
      [eventName]: !prev[eventName]
    }));
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setEventForm(prev => ({ ...prev, [name]: value }));
  };

  const handleCreateEvent = async () => {
    try {
      if (!eventForm.name || !eventForm.date) {
        toast.error('Event name and date are required');
        return;
      }

      await createEvent(eventForm);
      toast.success(`Event "${eventForm.name}" created successfully!`);
      setShowCreateModal(false);
      setEventForm({
        name: '',
        description: '',
        date: new Date().toISOString().split('T')[0],
        venue: '',
        organizer: 'NCC Unit'
      });
      loadEvents();
    } catch (err) {
      toast.error('Error creating event: ' + err.message);
    }
  };

  const handleDeleteEvent = async (eventName) => {
    const confirmed = await confirmDialog({
      title: 'Delete Event',
      message: `Delete event "${eventName}" and all its attendance records?`,
      confirmText: 'Delete Event',
      danger: true,
    });
    if (!confirmed) return;

    try {
      await deleteEvent(eventName);
      toast.success('Event deleted successfully!');
      loadEvents();
    } catch (err) {
      toast.error('Error deleting event: ' + err.message);
    }
  };

  const handleExportAttendance = () => {
    if (!selectedEvent) {
      toast.error('Please select an event to export attendance');
      return;
    }

    const params = new URLSearchParams();
    params.set('event_name', selectedEvent);
    if (selectedYear) params.set('year_in_ncc', selectedYear);

    window.open(apiUrl(`/export-event-attendance-excel?${params.toString()}`), '_blank');
  };

  if (loading) return <NccLoader label="Loading events" />;

  return (
    <div className="event-management">
      <div className="page-header-row">
        <h2>Event Management</h2>
        <button className="btn primary" onClick={() => setShowCreateModal(true)}>
          + Create New Event
        </button>
      </div>

      <div className="form-row" style={{ marginBottom: 16 }}>
        <div className="form-group">
          <label>Event Filter</label>
          <select
            value={selectedEvent}
            onChange={e => setSelectedEvent(e.target.value)}
          >
            <option value="">All Events</option>
            {eventNames.map(eventName => (
              <option key={eventName} value={eventName}>{eventName}</option>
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
          <button className="btn" onClick={handleExportAttendance}>
            Export Attendance
          </button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="table-container">
        <table className="data-table">
          <thead>
            <tr>
              <th>Event Name</th>
              <th>Date</th>
              <th>Attendees</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {groupedEvents.map(group => (
              <React.Fragment key={group.label}>
                <tr className="month-group-header">
                  <td colSpan={4}>
                    <strong>{group.label}</strong>
                  </td>
                </tr>
                {group.events.map(ev => {
                  const isExpanded = !!expandedEvents[ev.event_name];
                  const rowsForEvent = getAttendanceRowsForEvent(ev.event_name);
                  const dateDisplay = ev.parsed.day
                    ? `${ordinalDay(ev.parsed.day)} ${ev.parsed.month}`
                    : '—';

                  return (
                    <React.Fragment key={ev.event_name}>
                      <tr>
                        <td>
                          <button
                            type="button"
                            onClick={() => toggleEventRows(ev.event_name)}
                            style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                            aria-label={isExpanded ? `Collapse ${ev.parsed.cleanName}` : `Expand ${ev.parsed.cleanName}`}
                            title={isExpanded ? 'Hide cadets' : 'Show cadets'}
                          >
                            {isExpanded ? '▼' : '▶'}
                          </button>{' '}
                          {ev.parsed.cleanName}
                        </td>
                        <td>{dateDisplay}</td>
                        <td>{ev.total_attendees}</td>
                        <td>
                          <button
                            className="btn small danger"
                            onClick={() => handleDeleteEvent(ev.event_name)}
                          >
                            Delete Event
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
                                  {rowsForEvent.length > 0 ? rowsForEvent.map((row, idx) => (
                                    <tr key={`${row.event_name}-${row.reg_no}-${idx}`}>
                                      <td>{row.reg_no}</td>
                                      <td>{row.name || '-'}</td>
                                      <td>{row.course || '-'}</td>
                                      <td>{row.year_in_ncc || '-'}</td>
                                      <td>{row.school || '-'}</td>
                                    </tr>
                                  )) : (
                                    <tr>
                                      <td colSpan={5}>No attendance records for this event.</td>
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

      {events.length === 0 && (
        <div className="empty-state">
          <p>No events found. Create your first event!</p>
        </div>
      )}

      {showCreateModal && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Create New Event</h3>
            <div className="form-group">
              <label>Event Name *</label>
              <input
                type="text"
                name="name"
                value={eventForm.name}
                onChange={handleInputChange}
                placeholder="e.g., Annual NCC Camp"
              />
            </div>
            <div className="form-group">
              <label>Description</label>
              <textarea
                name="description"
                value={eventForm.description}
                onChange={handleInputChange}
                placeholder="Event description..."
                rows="3"
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Date *</label>
                <input
                  type="date"
                  name="date"
                  value={eventForm.date}
                  onChange={handleInputChange}
                />
              </div>
              <div className="form-group">
                <label>Venue</label>
                <input
                  type="text"
                  name="venue"
                  value={eventForm.venue}
                  onChange={handleInputChange}
                  placeholder="e.g., University Ground"
                />
              </div>
            </div>
            <div className="form-group">
              <label>Organizer</label>
              <input
                type="text"
                name="organizer"
                value={eventForm.organizer}
                onChange={handleInputChange}
                placeholder="Event organizer"
              />
            </div>
            <div className="modal-actions">
              <button className="btn" onClick={() => setShowCreateModal(false)}>
                Cancel
              </button>
              <button className="btn primary" onClick={handleCreateEvent}>
                Create Event
              </button>
            </div>
          </div>
        </div>
      )}

      
    </div>
  );
}
