import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
    isQuotaError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    const raw = error?.message || 'An unexpected error occurred.';
    const isQuotaError =
      raw.toLowerCase().includes('quota exceeded') ||
      raw.toLowerCase().includes('resource_exhausted');
    let friendly = raw;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.error === 'string') {
        friendly = `${parsed.error}${parsed.path ? ` (${parsed.operationType} on ${parsed.path})` : ''}`;
      }
    } catch {
      // keep raw message
    }
    return {
      hasError: true,
      errorMessage: friendly,
      isQuotaError,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, errorMessage: '', isQuotaError: false });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090B10] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#11151E] border border-white/[0.09] rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center gap-3.5 mb-4">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  {this.state.isQuotaError ? 'Cloud Database Quota Reached' : 'Sync Interrupted'}
                </h2>
                <p className="text-xs text-slate-400">
                  {this.state.isQuotaError
                    ? 'Daily free-tier usage resets at midnight Pacific Time.'
                    : 'A database permission or connection error occurred.'}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-300 bg-[#090B10] border border-white/[0.08] rounded-xl p-3 font-mono break-words mb-5">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Reload Ledger</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
