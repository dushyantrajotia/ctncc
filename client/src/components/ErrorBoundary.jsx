import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary caught error]', error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="card" style={{ padding: 24, textAlign: 'center', maxWidth: 520, margin: '20px auto', border: '1px solid #fecaca', background: '#fff5f5' }}>
          <div style={{ fontSize: '2.2rem', marginBottom: 8 }}>⚠️</div>
          <h3 style={{ margin: '0 0 8px', color: '#b91c1c' }}>
            {this.props.fallbackTitle || 'Unable to Load Scanner'}
          </h3>
          <p style={{ color: '#64748b', fontSize: '0.88rem', marginBottom: 16 }}>
            {this.state.error?.message || 'The camera scanner encountered a browser or permission error.'}
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button className="btn primary small" onClick={this.handleRetry} type="button">
              Retry Scanner
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

