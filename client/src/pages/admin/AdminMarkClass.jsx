import React, { useState } from 'react';
import QrScanner from '../../components/QrScanner.jsx';

export default function AdminMarkClass() {
  const [status, setStatus] = useState('');

  return (
    <div>
      <h2>Mark Class Attendance</h2>
      <p style={{ fontSize: '0.9rem', color: '#6b7280', marginBottom: 8 }}>
        Ensure you are logged in as admin. Scan each cadet&apos;s QR to mark them present for today.
      </p>
      <QrScanner mode="class" onStatus={setStatus} />
      {status && (
        <p style={{ marginTop: 8, fontSize: '0.9rem' }}>{status}</p>
      )}
    </div>
  );
}
