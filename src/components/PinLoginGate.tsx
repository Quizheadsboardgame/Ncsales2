import React, { useState } from 'react';
import { BookOpen, Delete, Lock, Unlock } from 'lucide-react';

interface PinLoginGateProps {
  onUnlockWithPin: (pin: string) => Promise<boolean>;
  isChecking: boolean;
  error: string | null;
  onClearError: () => void;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const PinLoginGate: React.FC<PinLoginGateProps> = ({
  onUnlockWithPin,
  isChecking,
  error,
  onClearError,
}) => {
  const [pin, setPin] = useState('');

  const handleAppend = (digit: string) => {
    if (pin.length >= 8 || isChecking) return;
    onClearError();
    const next = pin + digit;
    setPin(next);
  };

  const handleBackspace = () => {
    if (isChecking) return;
    onClearError();
    setPin((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (isChecking) return;
    onClearError();
    setPin('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length < 4 || isChecking) return;
    const ok = await onUnlockWithPin(pin);
    if (!ok) {
      setPin('');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <BookOpen className="w-5 h-5 text-amber-600" />
            <span className="text-base font-bold tracking-tight text-slate-900">
              Newtons Collectables
            </span>
          </div>
          <span className="text-xs text-slate-500 hidden sm:inline whitespace-nowrap">
            Weekly Stall Sales Ledger
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-lg bg-slate-900 text-amber-400 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">Enter Access PIN</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Unlock to sync your ledger across devices.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="pin-login-input" className="sr-only">
                Access PIN
              </label>
              <input
                id="pin-login-input"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                autoFocus
                maxLength={8}
                value={pin}
                onChange={(e) => {
                  onClearError();
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 8));
                }}
                placeholder="••••"
                className="w-full px-4 py-3 text-center text-xl font-mono font-bold tracking-[0.45em] bg-slate-50 focus:bg-white border border-slate-200 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/30 rounded-lg"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700 text-center"
              >
                {error}
              </div>
            )}

            {/* Touch-friendly keypad for mobile/tablet at the stall */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              {KEYPAD_DIGITS.map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleAppend(digit)}
                  disabled={isChecking}
                  className="h-11 text-base font-semibold font-mono text-slate-900 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClear}
                disabled={isChecking || pin.length === 0}
                className="h-11 text-xs font-semibold text-slate-600 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handleAppend('0')}
                disabled={isChecking}
                className="h-11 text-base font-semibold font-mono text-slate-900 bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                disabled={isChecking || pin.length === 0}
                aria-label="Delete last digit"
                className="h-11 flex items-center justify-center text-slate-600 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <Delete className="w-4 h-4" />
              </button>
            </div>

            <button
              type="submit"
              disabled={pin.length < 4 || isChecking}
              className="w-full inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-45 rounded-lg transition-colors cursor-pointer"
            >
              <Unlock className="w-4 h-4" />
              <span>{isChecking ? 'Verifying...' : 'Unlock Ledger'}</span>
            </button>
          </form>
        </div>
      </main>
    </div>
  );
};
