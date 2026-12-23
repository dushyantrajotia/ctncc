import React, { useState, useEffect } from 'react';

export default function InstallAppPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showIOSModal, setShowIOSModal] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    // Check if running in standalone mode (already installed PWA or native app)
    const isStandaloneMode =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true ||
      document.referrer.includes('android-app://') ||
      Boolean(window.Capacitor);

    setIsStandalone(isStandaloneMode);

    if (isStandaloneMode) return;

    // Check if dismissed in this session
    if (sessionStorage.getItem('ctncc_install_dismissed')) {
      setDismissed(true);
    }

    // Detect iOS
    const ua = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(ua) && !window.MSStream;
    setIsIOS(isIosDevice);

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  if (isStandalone || dismissed) {
    return null;
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstallable(false);
      }
      setDeferredPrompt(null);
    } else if (isIOS) {
      setShowIOSModal(true);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    sessionStorage.setItem('ctncc_install_dismissed', '1');
  };

  // Only show if browser supports install prompt or is iOS
  if (!isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      <div className="install-app-banner" role="banner">
        <div className="install-banner-left">
          <img src="/ncc_logo.png" alt="CT NCC" className="install-banner-icon" />
          <div className="install-banner-text">
            <strong>Install CT NCC App</strong>
            <span>Add to home screen for 1-tap access & real-time updates</span>
          </div>
        </div>
        <div className="install-banner-actions">
          <button
            type="button"
            className="btn small primary install-btn"
            onClick={handleInstallClick}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ marginRight: 6 }}
            >
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            Install App
          </button>
          <button
            type="button"
            className="install-banner-close"
            onClick={handleDismiss}
            aria-label="Dismiss install prompt"
            title="Dismiss"
          >
            ✕
          </button>
        </div>
      </div>

      {showIOSModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true">
          <div className="modal">
            <h3 style={{ marginTop: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <img src="/ncc_logo.png" alt="NCC" style={{ width: 28, height: 28 }} />
              Install on iPhone / iPad
            </h3>
            <p style={{ color: '#475569', fontSize: '0.95rem' }}>
              Follow these simple steps in Safari to install CT NCC:
            </p>
            <ol style={{ paddingLeft: 20, lineHeight: 1.8, fontSize: '0.92rem', color: '#1e293b' }}>
              <li>
                Tap the <strong>Share</strong> button at the bottom of Safari (
                <span style={{ fontSize: '1.1rem' }}>⎙</span> / box with arrow pointing up).
              </li>
              <li>
                Scroll down and tap <strong>Add to Home Screen</strong> (
                <span style={{ fontSize: '1.1rem' }}>⊕</span>).
              </li>
              <li>
                Tap <strong>Add</strong> in the top right corner.
              </li>
            </ol>
            <div className="modal-actions">
              <button
                type="button"
                className="btn primary"
                onClick={() => setShowIOSModal(false)}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
