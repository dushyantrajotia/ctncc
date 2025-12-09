import React, { useState } from 'react';
import QrScanner from '../../components/QrScanner.jsx';

export default function AdminMarkEvent() {
  const [status, setStatus] = useState('');

  return (
    <div>
      <h2>Mark Event Attendance</h2>
      <p style={{ fontSize: '0.9rem', color: '#6b7280', marginBottom: 8 }}>
        Enter the event name inside the scanner box (e.g. "Republic Day") and scan cadets who attended.
      </p>
      <QrScanner mode="event" onStatus={setStatus} />
      {status && (
        <p style={{ marginTop: 8, fontSize: '0.9rem' }}>{status}</p>
      )}
    </div>
  );
}
