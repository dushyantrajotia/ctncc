import React from 'react';

export default function NccLoader({
  label = 'Loading...',
  fullScreen = false,
  overlay = false,
  size = 'md',
  showRipples = false,
}) {
  const sizeClass =
    size === 'sm'
      ? 'nis-spinner-sm'
      : size === 'lg'
        ? 'nis-spinner-lg'
        : 'nis-spinner-md';

  const wrapperClass = fullScreen
    ? 'nis-loader-fullscreen'
    : overlay
      ? 'nis-loader-overlay'
      : 'nis-loader-inline';

  return (
    <div className={wrapperClass} role="status" aria-live="polite" aria-label={label || 'Loading'}>
      <div className="nis-loader-inner">
        <div className={`nis-spinner-container ${sizeClass}`} aria-hidden="true">
          {showRipples && (
            <>
              <div className="nis-ripple nis-ripple-1" />
              <div className="nis-ripple nis-ripple-2" />
              <div className="nis-ripple nis-ripple-3" />
            </>
          )}
          <div className="nis-layer-saffron" />
          <div className="nis-layer-white" />
          <div className="nis-layer-green" />
          <div className="nis-chakra-center" />
        </div>

        {label ? (
          <div className="nis-loader-text-wrap">
            <span className="nis-loader-label">{label}</span>
            <span className="nis-loader-dots" aria-hidden="true">
              <span className="nis-dot nis-dot-1" />
              <span className="nis-dot nis-dot-2" />
              <span className="nis-dot nis-dot-3" />
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}
