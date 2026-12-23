import React, { createContext, useCallback, useContext, useRef, useState } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const confirmResolveRef = useRef(null);

  const dismissToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const pushToast = useCallback((message, type = 'info', duration = 3600) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts(prev => [...prev, { id, message: String(message || ''), type }]);
    if (duration > 0) {
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
      }, duration);
    }
  }, []);

  const toast = {
    success: (msg, duration) => pushToast(msg, 'success', duration),
    error: (msg, duration = 4800) => pushToast(msg, 'error', duration),
    info: (msg, duration) => pushToast(msg, 'info', duration),
    warning: (msg, duration = 4500) => pushToast(msg, 'warning', duration),
  };

  const confirmDialog = useCallback((options) => {
    const config = typeof options === 'string'
      ? { message: options }
      : (options || {});
    return new Promise((resolve) => {
      confirmResolveRef.current = resolve;
      setConfirmState({
        title: config.title || 'Please Confirm',
        message: config.message || 'Are you sure you want to continue?',
        confirmText: config.confirmText || 'Confirm',
        cancelText: config.cancelText || 'Cancel',
        danger: Boolean(config.danger),
      });
    });
  }, []);

  const handleConfirmChoice = (accepted) => {
    const resolver = confirmResolveRef.current;
    confirmResolveRef.current = null;
    setConfirmState(null);
    if (resolver) resolver(accepted);
  };

  return (
    <ToastContext.Provider value={{ toast, confirmDialog }}>
      {children}

      {/* Non-blocking Toast Stack */}
      <div className="toast-stack" role="region" aria-live="polite" aria-label="Notifications">
        {toasts.map(item => (
          <div key={item.id} className={`toast-item toast-${item.type}`}>
            <span className="toast-message">{item.message}</span>
            <button
              type="button"
              className="toast-close"
              onClick={() => dismissToast(item.id)}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        ))}
      </div>

      {/* Styled Confirm Modal */}
      {confirmState && (
        <div className="modal-overlay" role="dialog" aria-modal="true" style={{ zIndex: 2500 }}>
          <div className="modal" style={{ maxWidth: 440 }}>
            <h3 style={{ marginTop: 0 }}>{confirmState.title}</h3>
            <p style={{ color: '#475569', margin: '0 0 18px', lineHeight: 1.5 }}>{confirmState.message}</p>
            <div className="modal-actions">
              <button type="button" className="btn secondary" onClick={() => handleConfirmChoice(false)}>
                {confirmState.cancelText}
              </button>
              <button
                type="button"
                className={`btn ${confirmState.danger ? 'danger' : 'primary'}`}
                onClick={() => handleConfirmChoice(true)}
              >
                {confirmState.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toast: {
        success: (msg) => console.log(msg),
        error: (msg) => console.error(msg),
        info: (msg) => console.log(msg),
        warning: (msg) => console.warn(msg),
      },
      confirmDialog: (opts) => Promise.resolve(window.confirm(typeof opts === 'string' ? opts : opts?.message)),
    };
  }
  return ctx;
}
