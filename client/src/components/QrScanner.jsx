import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { apiUrl } from '../api/api.js';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatEventNameWithDate(name, dateStr) {
  const trimmed = String(name || '').trim();
  if (!dateStr) return trimmed;
  try {
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return trimmed;
    const day = d.getDate();
    const month = MONTH_NAMES[d.getMonth()];
    const year = d.getFullYear();
    return `${trimmed} (${day} ${month} ${year})`;
  } catch {
    return trimmed;
  }
}

function formatCampNameWithDates(name, fromDateStr, toDateStr) {
  const trimmed = String(name || '').trim();
  if (!fromDateStr || !toDateStr) return trimmed;
  try {
    const fD = new Date(fromDateStr + 'T00:00:00');
    const tD = new Date(toDateStr + 'T00:00:00');
    if (isNaN(fD.getTime()) || isNaN(tD.getTime())) return trimmed;

    const fromDay = fD.getDate();
    const fromMonth = MONTH_NAMES[fD.getMonth()];
    const fromYear = fD.getFullYear();

    const toDay = tD.getDate();
    const toMonth = MONTH_NAMES[tD.getMonth()];
    const toYear = tD.getFullYear();

    return `${trimmed} (${fromDay} ${fromMonth} ${fromYear} - ${toDay} ${toMonth} ${toYear})`;
  } catch {
    return trimmed;
  }
}

function playBeep(success = true) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = success ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(success ? 940 : 260, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  } catch (_) {}
}

export default function QrScanner({ mode = 'class', onStatus }) {
  const html5QrCodeRef = useRef(null);
  const isMountedRef = useRef(true);
  const lastScanRef = useRef({ text: '', time: 0 });
  const fileInputRef = useRef(null);

  // Unique DOM ID per component mount to prevent collision
  const [viewportId] = useState(() => 'qr-viewport-' + Math.random().toString(36).substring(2, 9));

  const [cameraId, setCameraId] = useState('');
  const [cameras, setCameras] = useState([]);
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [campName, setCampName] = useState('');
  const [campFromDate, setCampFromDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [campToDate, setCampToDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [isScanning, setIsScanning] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [recentScans, setRecentScans] = useState([]);
  const [manualRegNo, setManualRegNo] = useState('');

  const setStatus = (msg) => {
    const text = typeof msg === 'string' ? msg : (msg?.message || JSON.stringify(msg));
    if (onStatus) onStatus(text);
  };

  useEffect(() => {
    isMountedRef.current = true;

    async function initCameras() {
      try {
        setCameraError('');
        if (typeof Html5Qrcode !== 'undefined' && Html5Qrcode.getCameras) {
          const devs = await Html5Qrcode.getCameras().catch(() => []);
          if (isMountedRef.current && devs && devs.length > 0) {
            setCameras(devs);
            const backCam = devs.find(c => {
              const lbl = (c.label || '').toLowerCase();
              return lbl.includes('back') || lbl.includes('rear') || lbl.includes('environment');
            });
            setCameraId(backCam ? backCam.id : devs[0].id);
            setStatus(`Found ${devs.length} camera(s). Click "Start Scanner" to begin.`);
          }
        }
      } catch (err) {
        console.warn('initCameras error:', err);
      }
    }

    initCameras();

    return () => {
      isMountedRef.current = false;
      const scanner = html5QrCodeRef.current;
      if (scanner) {
        try {
          if (scanner.isScanning || scanner.getState?.() === 2) {
            scanner.stop().catch(() => {}).finally(() => {
              try { scanner.clear(); } catch (_) {}
            });
          } else {
            try { scanner.clear(); } catch (_) {}
          }
        } catch (_) {}
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getScannerInstance = () => {
    const QrLib = Html5Qrcode || window?.Html5Qrcode;
    if (!QrLib) {
      throw new Error('QR scanner library is not loaded.');
    }
    const elem = document.getElementById(viewportId);
    if (!elem) {
      throw new Error('Scanner element is not attached to the DOM.');
    }
    if (!html5QrCodeRef.current) {
      html5QrCodeRef.current = new QrLib(viewportId, { verbose: false });
    }
    return html5QrCodeRef.current;
  };

  const handleScanPayload = async (rawText) => {
    let regNo = String(rawText || '').trim();
    try {
      const obj = JSON.parse(rawText);
      regNo = obj.regNo || obj.RegNo || obj.regno || regNo;
    } catch {}

    regNo = String(regNo || '').trim();
    if (!regNo) {
      setStatus('Invalid QR payload.');
      playBeep(false);
      return;
    }

    // Debounce duplicate scans: 3.5s for identical regNo, 1s minimum between distinct scans
    const now = Date.now();
    if (lastScanRef.current.text === regNo && now - lastScanRef.current.time < 3500) {
      return;
    }
    if (now - lastScanRef.current.time < 1000) {
      return;
    }
    lastScanRef.current = { text: regNo, time: now };

    setIsProcessing(true);
    setStatus(`Processing ${regNo}...`);

    try {
      let endpoint = '/mark-attendance';
      let payload = { regNo };

      if (mode === 'event') {
        const trimmed = eventName.trim();
        if (!trimmed) {
          setStatus('⚠️ Please enter an event name above.');
          playBeep(false);
          setIsProcessing(false);
          return;
        }
        if (!eventDate) {
          setStatus('⚠️ Please select an event date above.');
          playBeep(false);
          setIsProcessing(false);
          return;
        }
        endpoint = '/mark-event-attendance';
        payload = { regNo, eventName: formatEventNameWithDate(trimmed, eventDate) };
      } else if (mode === 'camp') {
        const trimmed = campName.trim();
        if (!trimmed) {
          setStatus('⚠️ Please enter a camp name above.');
          playBeep(false);
          setIsProcessing(false);
          return;
        }
        if (!campFromDate || !campToDate) {
          setStatus('⚠️ Please select camp dates above.');
          playBeep(false);
          setIsProcessing(false);
          return;
        }
        endpoint = '/mark-camp-attendance';
        payload = { regNo, campName: formatCampNameWithDates(trimmed, campFromDate, campToDate) };
      }

      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({ success: false, message: 'Invalid server response' }));
      const isSuccess = Boolean(data.success);
      const message = data.message || data.error || (isSuccess ? `Marked ${regNo}` : 'Operation failed');

      playBeep(isSuccess);
      setStatus((isSuccess ? '✅ ' : '❌ ') + message);

      if (isMountedRef.current) {
        setRecentScans(prev => [
          {
            id: Date.now() + Math.random(),
            regNo,
            message,
            success: isSuccess,
            time: new Date().toLocaleTimeString(),
            mode
          },
          ...prev.slice(0, 7)
        ]);
      }
    } catch (err) {
      playBeep(false);
      setStatus('Network error: ' + (err.message || String(err)));
    } finally {
      if (isMountedRef.current) {
        setIsProcessing(false);
      }
    }
  };

  const startScanner = async () => {
    try {
      setCameraError('');
      const scanner = getScannerInstance();

      if (scanner.isScanning || scanner.getState?.() === 2) {
        setIsScanning(true);
        return;
      }

      // Use specific deviceId if valid, otherwise use { facingMode: 'environment' }
      const cameraConfig = (cameraId && cameraId.trim() !== '') ? cameraId : { facingMode: 'environment' };
      const boxSize = typeof window !== 'undefined' && window.innerWidth < 440 ? 200 : 250;

      await scanner.start(
        cameraConfig,
        {
          fps: 10,
          qrbox: { width: boxSize, height: boxSize },
        },
        (decodedText) => {
          handleScanPayload(decodedText);
        },
        () => {} // Suppress per-frame scan failures
      );

      // Once started and permission is granted, refresh device list to get full labels
      try {
        if (Html5Qrcode.getCameras) {
          const devs = await Html5Qrcode.getCameras().catch(() => []);
          if (isMountedRef.current && devs && devs.length > 0) {
            setCameras(devs);
          }
        }
      } catch (_) {}

      if (isMountedRef.current) {
        setIsScanning(true);
        setStatus('📷 Scanner active. Point camera at cadet QR code.');
      }
    } catch (err) {
      console.warn('startScanner error:', err);
      const errMsg = err?.message || String(err);
      if (isMountedRef.current) {
        setIsScanning(false);
        setCameraError(errMsg);
        setStatus('Failed to start scanner: ' + errMsg);
      }
    }
  };

  const stopScanner = async () => {
    try {
      const scanner = html5QrCodeRef.current;
      if (scanner) {
        if (scanner.isScanning || scanner.getState?.() === 2) {
          await scanner.stop();
        }
        try {
          await scanner.clear();
        } catch (_) {}
      }
    } catch (err) {
      console.warn('stopScanner error:', err);
    } finally {
      if (isMountedRef.current) {
        setIsScanning(false);
        setStatus('Scanner stopped.');
      }
    }
  };

  const requestPermission = async () => {
    try {
      setCameraError('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('MediaDevices API not supported in this browser environment.');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach(t => t.stop());

      if (Html5Qrcode.getCameras) {
        const devs = await Html5Qrcode.getCameras().catch(() => []);
        setCameras(devs || []);
        if (devs && devs.length > 0) {
          setCameraId(devs[0].id);
        }
      }
      setStatus('Camera permission granted. You can now click "Start Scanner".');
    } catch (err) {
      const errMsg = err?.message || String(err);
      setCameraError(errMsg);
      setStatus('Camera permission denied: ' + errMsg);
    }
  };

  const handleFileScan = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setStatus('Scanning QR from uploaded file...');
      const scanner = getScannerInstance();
      const decoded = await scanner.scanFile(file, true);
      if (decoded) {
        handleScanPayload(decoded);
      }
    } catch (err) {
      console.warn('scanFile error:', err);
      setStatus('No readable QR code found in selected image.');
      playBeep(false);
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualRegNo.trim()) return;
    handleScanPayload(manualRegNo.trim());
    setManualRegNo('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {cameraError && (
        <div style={{
          padding: '10px 14px',
          background: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: 8,
          color: '#991b1b',
          fontSize: '0.86rem'
        }}>
          <strong>Camera Note:</strong> {cameraError}
        </div>
      )}

      {mode === 'event' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 10 }}>
          <div>
            <label style={{ fontWeight: 600, display: 'block', marginBottom: 4, fontSize: '0.85rem' }}>Event Name *</label>
            <input
              className="input"
              value={eventName}
              onChange={e => setEventName(e.target.value)}
              placeholder="e.g. Republic Day Parade"
            />
          </div>
          <div>
            <label style={{ fontWeight: 600, display: 'block', marginBottom: 4, fontSize: '0.85rem' }}>Event Date *</label>
            <input
              className="input"
              type="date"
              value={eventDate}
              onChange={e => setEventDate(e.target.value)}
            />
          </div>
        </div>
      )}

      {mode === 'camp' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 130px 130px', gap: 10 }}>
          <div>
            <label style={{ fontWeight: 600, display: 'block', marginBottom: 4, fontSize: '0.85rem' }}>Camp Name *</label>
            <input
              className="input"
              value={campName}
              onChange={e => setCampName(e.target.value)}
              placeholder="e.g. CATC-XII Camp"
            />
          </div>
          <div>
            <label style={{ fontWeight: 600, display: 'block', marginBottom: 4, fontSize: '0.85rem' }}>From Date *</label>
            <input
              className="input"
              type="date"
              value={campFromDate}
              onChange={e => setCampFromDate(e.target.value)}
            />
          </div>
          <div>
            <label style={{ fontWeight: 600, display: 'block', marginBottom: 4, fontSize: '0.85rem' }}>To Date *</label>
            <input
              className="input"
              type="date"
              value={campToDate}
              onChange={e => setCampToDate(e.target.value)}
            />
          </div>
        </div>
      )}

      {/* Camera Controls Bar */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <select
            className="select"
            value={cameraId || ''}
            onChange={e => {
              setCameraId(e.target.value);
              if (isScanning) stopScanner();
            }}
            style={{ width: '100%', fontSize: '0.85rem' }}
          >
            {cameras.map((c, idx) => (
              <option key={c.id || idx} value={c.id}>
                {c.label || `Camera ${idx + 1}`}
              </option>
            ))}
            {cameras.length === 0 && (
              <option value="">Default Environment Camera</option>
            )}
          </select>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {!isScanning ? (
            <button
              className="btn primary"
              onClick={startScanner}
              type="button"
              style={{ padding: '7px 14px', fontSize: '0.85rem' }}
            >
              ▶ Start Scanner
            </button>
          ) : (
            <button
              className="btn danger"
              onClick={stopScanner}
              type="button"
              style={{ background: '#dc2626', color: '#fff', padding: '7px 14px', fontSize: '0.85rem' }}
            >
              ⏹ Stop Scanner
            </button>
          )}

          <button
            className="btn secondary"
            onClick={requestPermission}
            type="button"
            title="Request camera permission in browser"
            style={{ padding: '7px 12px', fontSize: '0.85rem' }}
          >
            🔒 Permission
          </button>

          <button
            className="btn secondary"
            onClick={() => fileInputRef.current?.click()}
            type="button"
            title="Scan QR from an image file"
            style={{ padding: '7px 12px', fontSize: '0.85rem' }}
          >
            📁 File
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleFileScan}
          />
        </div>
      </div>

      {/* Scanner Viewport Box */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          background: '#090e1a',
          borderRadius: 12,
          padding: 8,
          minHeight: 280,
          position: 'relative',
          border: '1px solid #1e293b'
        }}
      >
        <div
          id={viewportId}
          style={{
            width: '100%',
            maxWidth: 380,
            minHeight: 260,
            borderRadius: 8,
            overflow: 'hidden'
          }}
        />

        {!isScanning && (
          <div style={{
            position: 'absolute',
            color: '#94a3b8',
            textAlign: 'center',
            padding: 20,
            pointerEvents: 'none'
          }}>
            <div style={{ fontSize: '2.5rem', marginBottom: 6 }}>📷</div>
            <div style={{ fontWeight: 600, color: '#e2e8f0', fontSize: '0.95rem' }}>Camera is idle</div>
            <div style={{ fontSize: '0.8rem', marginTop: 4, color: '#64748b' }}>
              Click "Start Scanner" or upload a QR image
            </div>
          </div>
        )}

        {isProcessing && (
          <div style={{
            position: 'absolute',
            top: 12,
            right: 12,
            background: 'rgba(37, 99, 235, 0.9)',
            color: '#fff',
            padding: '4px 10px',
            borderRadius: 14,
            fontSize: '0.75rem',
            fontWeight: 600,
            boxShadow: '0 2px 6px rgba(0,0,0,0.3)'
          }}>
            Processing...
          </div>
        )}
      </div>

      {/* Manual Entry Fallback */}
      <form onSubmit={handleManualSubmit} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          className="input"
          value={manualRegNo}
          onChange={e => setManualRegNo(e.target.value)}
          placeholder="Manual Cadet Reg No (e.g. DL21SDA100001)"
          style={{ flex: 1, fontSize: '0.85rem' }}
        />
        <button
          className="btn secondary"
          type="submit"
          style={{ padding: '7px 14px', fontSize: '0.85rem', whiteSpace: 'nowrap' }}
        >
          Mark Present
        </button>
      </form>

      {/* Live Recent Scans Feed */}
      {recentScans.length > 0 && (
        <div style={{
          marginTop: 6,
          background: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
          padding: '10px 14px'
        }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', marginBottom: 8 }}>
            Recent Scans
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {recentScans.map(scan => (
              <div
                key={scan.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.82rem',
                  padding: '5px 8px',
                  background: scan.success ? '#f0fdf4' : '#fef2f2',
                  border: `1px solid ${scan.success ? '#bbf7d0' : '#fecaca'}`,
                  borderRadius: 6
                }}
              >
                <div>
                  <strong style={{ color: scan.success ? '#166534' : '#991b1b' }}>{scan.regNo}</strong>
                  <span style={{ color: '#64748b', marginLeft: 8, fontSize: '0.78rem' }}>{scan.message}</span>
                </div>
                <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>{scan.time}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
