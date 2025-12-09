import React, { useEffect, useRef, useState } from 'react';

export default function QrScanner({ mode = 'class', onStatus }) {
  const readerRef = useRef(null);
  const html5QrCodeRef = useRef(null);
  const [cameraId, setCameraId] = useState(null);
  const [cameras, setCameras] = useState([]);
  const [eventName, setEventName] = useState('');

  const setStatus = (msg) => {
    if (onStatus) onStatus(msg);
    console.log('[QR]', msg);
  };

  useEffect(() => {
    // populate cameras
    async function populateCameras() {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const cams = devices.filter(d => d.kind === 'videoinput');
        setCameras(cams);
        if (cams[0]) setCameraId(cams[0].deviceId);
        setStatus(`Found ${cams.length} camera(s)`);
      } catch (err) {
        setStatus('Error listing devices: ' + err.message);
      }
    }

    if (window.isSecureContext && navigator.mediaDevices) {
      populateCameras();
    } else {
      setStatus('Camera requires HTTPS or localhost.');
    }

    return () => {
      stopScanner();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startScanner = async () => {
    if (!cameraId) {
      setStatus('No camera selected.');
      return;
    }
    const Html5Qrcode = window.Html5Qrcode;
    if (!Html5Qrcode) {
      setStatus('Html5Qrcode not loaded.');
      return;
    }
    if (!html5QrCodeRef.current) {
      html5QrCodeRef.current = new Html5Qrcode(readerRef.current.id, { verbose: false });
    }
    try {
      const boxSize = window.innerWidth < 400 ? 200 : 250;
      await html5QrCodeRef.current.start(
        cameraId,
        { fps: 10, qrbox: boxSize },
        onScanSuccess
      );
      setStatus('Scanner started. Point camera at QR.');
    } catch (err) {
      setStatus('Failed to start scanner: ' + err.message);
    }
  };

  const stopScanner = async () => {
    if (!html5QrCodeRef.current) return;
    try {
      await html5QrCodeRef.current.stop();
      await html5QrCodeRef.current.clear();
      setStatus('Scanner stopped.');
    } catch (err) {
      setStatus('Error stopping scanner: ' + err.message);
    }
  };

  const onScanSuccess = (decodedText) => {
    setStatus('Scanned: ' + decodedText);
    let regNo = decodedText;
    try {
      const obj = JSON.parse(decodedText);
      regNo = obj.regNo || obj.RegNo || obj.regno || regNo;
    } catch (e) {
      // ignore parse error
    }

    if (!regNo) {
      setStatus('Invalid QR payload');
      return;
    }

    if (mode === 'event') {
      const trimmed = eventName.trim();
      if (!trimmed) {
        setStatus('Enter event name first.');
        return;
      }
      fetch('/mark-event-attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ regNo, eventName: trimmed }),
      })
        .then(r => r.json().catch(() => ({ success: false, message: 'Invalid server response' })))
        .then(json => {
          if (json.success) {
            setStatus('✅ ' + json.message);
          } else {
            setStatus('❌ ' + (json.message || json.error));
          }
        })
        .catch(err => setStatus('Network error: ' + err.message));
    } else {
      // class attendance
      fetch('/mark-attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ regNo }),
      })
        .then(r => r.json().catch(() => ({ success: false, message: 'Invalid server response' })))
        .then(json => {
          if (json.success) {
            setStatus('✅ ' + json.message);
          } else {
            setStatus('❌ ' + (json.message || json.error));
          }
        })
        .catch(err => setStatus('Network error: ' + err.message));
    }
  };

  const requestPermission = async () => {
    try {
      await navigator.mediaDevices.getUserMedia({ video: true });
      setStatus('Camera permission granted.');
    } catch (err) {
      setStatus('Camera permission denied: ' + err.message);
    }
  };

  return (
    <div className="card">
      <div className="form-row">
        <label>Mode</label>
        <div>{mode === 'event' ? 'Event Attendance' : 'Class Attendance'}</div>
      </div>

      {mode === 'event' && (
        <div className="form-row">
          <label>Event name</label>
          <input
            className="input"
            value={eventName}
            onChange={e => setEventName(e.target.value)}
            placeholder="e.g. Republic Day 2026"
          />
        </div>
      )}

      <div className="form-row">
        <label>Camera</label>
        <select
          className="select"
          value={cameraId || ''}
          onChange={e => setCameraId(e.target.value)}
        >
          {cameras.map((c, idx) => (
            <option key={c.deviceId} value={c.deviceId}>
              {c.label || `Camera ${idx + 1}`}
            </option>
          ))}
        </select>
      </div>

      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        <button className="btn" onClick={startScanner}>Start</button>
        <button className="btn secondary" onClick={stopScanner}>Stop</button>
        <button className="btn secondary" onClick={requestPermission}>Request Permission</button>
      </div>

      <div
        id="qr-reader-container"
        style={{ display: 'flex', justifyContent: 'center' }}
      >
        <div
          id="qr-reader"
          ref={readerRef}
          style={{
            width: '100%',
            maxWidth: 360,
            height: 360,
            background: 'black',
            borderRadius: 12,
            overflow: 'hidden',
          }}
        ></div>
      </div>
    </div>
  );
}
