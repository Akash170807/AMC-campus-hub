import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let display = error?.message || 'An unexpected application error occurred.';
    if (display.startsWith('{') && display.includes('"operationType"')) {
      try {
        const parsed = JSON.parse(display) as { error?: string; operationType?: string; path?: string };
        display = parsed.error || `Database ${parsed.operationType || 'operation'} error`;
      } catch {
        // Keep raw message
      }
    }
    return { hasError: true, message: display };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-center shadow-sm">
            <h1 className="font-display text-xl font-bold text-[#0B1D3A]">
              AMC Campus Hub
            </h1>
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#0B1D3A] text-white text-xs font-semibold hover:bg-[#162E54]"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
