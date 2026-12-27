import React from 'react';
import { stopNarrator } from '../../audio/narrator';
import { stopNightAmbience } from '../../audio/soundEngine';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  errorStack: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      errorStack: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'حدث خطأ غير متوقع أثناء تشغيل الشاشة',
      errorStack: error?.stack || '',
    };
  }

  componentDidCatch(): void {
    stopNarrator();
    stopNightAmbience();
  }

  private handleReturnHome = () => {
    stopNarrator();
    stopNightAmbience();
    try {
      localStorage.removeItem('laylat_almafia_active_game_v1');
      sessionStorage.removeItem('laylat_almafia_room_session_v1');
      localStorage.removeItem('laylat_almafia_room_session_v1');
    } catch {
      // ignore
    }
    this.setState({ hasError: false, errorMessage: '', errorStack: '' });
    if (typeof window !== 'undefined') {
      const cleanUrl = window.location.origin + window.location.pathname;
      window.location.replace(cleanUrl);
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="app-shell">
        <main
          className="screen"
          style={{
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            gap: 20,
          }}
        >
          <div className="surface-card stack-md" style={{ width: '100%', maxWidth: 420 }}>
            <h1 className="heading-lg">حدث خلل غير متوقع</h1>
            <p className="text-secondary" style={{ margin: 0 }}>
              تعذّر عرض هذه الشاشة بشكل سليم. يمكنك العودة إلى الشاشة الرئيسية ومتابعة اللعب بأمان.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={this.handleReturnHome}
            >
              العودة للشاشة الرئيسية
            </button>
            <details style={{ textAlign: 'start', fontSize: 12 }}>
              <summary className="text-muted" style={{ cursor: 'pointer' }}>
                تفاصيل الخطأ للمطور
              </summary>
              <pre
                dir="ltr"
                style={{
                  marginTop: 8,
                  padding: 10,
                  borderRadius: 8,
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-secondary)',
                  overflowX: 'auto',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  maxHeight: 180,
                }}
              >
                {this.state.errorMessage}
                {this.state.errorStack ? `\n\n${this.state.errorStack}` : ''}
              </pre>
            </details>
          </div>
        </main>
      </div>
    );
  }
}
