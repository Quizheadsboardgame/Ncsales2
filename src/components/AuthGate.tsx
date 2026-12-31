import React from 'react';
import { BookOpen, Cloud, FileDown, ShieldCheck, Users } from 'lucide-react';

interface AuthGateProps {
  onSignIn: () => Promise<void>;
  isSigningIn: boolean;
  error: string | null;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onSignIn, isSigningIn, error }) => {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <BookOpen className="w-5 h-5 text-amber-600" />
            <span className="text-base font-bold tracking-tight text-slate-900">
              Newtons Collectables
            </span>
          </div>
          <span className="text-xs text-slate-500 hidden sm:inline whitespace-nowrap">
            Weekly Stall Accounting & Vendor Payouts
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-semibold text-amber-700 tracking-wide">
              Cloud-Synced Sales Ledger
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 leading-tight text-balance">
              Manage every vendor payout, trade-in, and VAT reserve from any device.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              Built for card and collectibles stalls. Track weekly sales across your vendor roster,
              deduct commissions and trade-in stock intake accurately, calculate VAT strictly on
              stall commission, and export print-ready PDF statements in one click.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <Cloud className="w-4 h-4 text-slate-700 mb-2" />
                <h2 className="text-sm font-semibold text-slate-900">Seamless Device Sync</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Open on your phone at the stall, tablet at close, or desktop at home with instant
                  cloud memory.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <Users className="w-4 h-4 text-slate-700 mb-2" />
                <h2 className="text-sm font-semibold text-slate-900">Flexible Vendor Roster</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Add or remove vendors per week, roll over your lineup, and track individual
                  settlement status.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <FileDown className="w-4 h-4 text-slate-700 mb-2" />
                <h2 className="text-sm font-semibold text-slate-900">PDF Statements & Reports</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Download individual vendor payout PDFs, consolidated weekly VAT reports, and CSV
                  spreadsheets.
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <ShieldCheck className="w-4 h-4 text-slate-700 mb-2" />
                <h2 className="text-sm font-semibold text-slate-900">Private Cloud Account</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Protected by Google authentication so only your account can view or update stall
                  finances.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
              <h2 className="text-lg font-bold text-slate-900">Open Your Sales Ledger</h2>
              <p className="text-sm text-slate-600 mt-1.5">
                Sign in with Google to load your saved weeks, vendor roster, and VAT settings across
                all devices.
              </p>

              {error && (
                <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="mt-6 w-full inline-flex items-center justify-center gap-3 px-4 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                </svg>
                <span>{isSigningIn ? 'Signing in...' : 'Continue with Google'}</span>
              </button>

              <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500 space-y-1.5">
                <p>Default starter roster includes Pete, Kieron, Roy, Charlie, Connor, Newton Collectables, Ollie, and Issac.</p>
                <p>You can add, rename, or remove any vendor at any time.</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
