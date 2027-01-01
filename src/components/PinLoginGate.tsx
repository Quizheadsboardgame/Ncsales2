import React, { useState } from 'react';
import { Delete, Unlock } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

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
    <div className="min-h-screen bg-[#090B10] bg-[radial-gradient(ellipse_75%_45%_at_50%_0%,rgba(251,191,36,0.10),transparent_65%)] text-slate-100 flex flex-col">
      <header className="border-b border-white/[0.08] bg-[#090B10]/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="inline-flex items-center gap-3 shrink-0">
            <img
              src="/pwa-192x192.png?v=2"
              alt="Newtons Collectables logo"
              className="w-9 h-9 rounded-lg object-cover border border-white/15 shrink-0"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
              Newtons Collectables
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-xs font-medium text-slate-400 hidden sm:inline whitespace-nowrap">
              Weekly Stall Sales Ledger
            </span>
            <PWAInstallButton />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-[380px] w-full bg-[#11151E] border border-white/[0.09] rounded-2xl p-7 sm:p-8 shadow-[0_24px_80px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.06)]">
          <div className="flex items-center gap-3.5 mb-6">
            <img
              src="/pwa-192x192.png?v=2"
              alt="NC Sales Ledger"
              className="w-12 h-12 rounded-xl object-cover border border-white/15 shadow-md shrink-0"
            />
            <div>
              <h1 className="font-display text-xl font-extrabold tracking-tight text-white">
                Enter Access PIN
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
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
                className="w-full px-4 py-3.5 text-center text-2xl font-mono font-bold tracking-[0.5em] text-amber-300 placeholder:text-slate-600 bg-[#090B10] border border-white/[0.10] focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/25 rounded-xl transition-colors"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-300 text-center"
              >
                {error}
              </div>
            )}

            {/* Tactile machined keypad for stall touchscreens & mobile */}
            <div className="grid grid-cols-3 gap-2.5 pt-1">
              {KEYPAD_DIGITS.map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleAppend(digit)}
                  disabled={isChecking}
                  className="h-12 text-lg font-bold font-mono text-white bg-[#171C28] hover:bg-[#1F2636] active:scale-[0.97] border border-white/[0.08] hover:border-white/[0.16] rounded-xl transition-all duration-150 cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={handleClear}
                disabled={isChecking || pin.length === 0}
                className="h-12 text-xs font-semibold text-slate-300 bg-[#131722] hover:bg-[#1B2130] active:scale-[0.97] disabled:opacity-35 border border-white/[0.07] rounded-xl transition-all duration-150 cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => handleAppend('0')}
                disabled={isChecking}
                className="h-12 text-lg font-bold font-mono text-white bg-[#171C28] hover:bg-[#1F2636] active:scale-[0.97] border border-white/[0.08] hover:border-white/[0.16] rounded-xl transition-all duration-150 cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={handleBackspace}
                disabled={isChecking || pin.length === 0}
                aria-label="Delete last digit"
                className="h-12 flex items-center justify-center text-slate-300 bg-[#131722] hover:bg-[#1B2130] active:scale-[0.97] disabled:opacity-35 border border-white/[0.07] rounded-xl transition-all duration-150 cursor-pointer"
              >
                <Delete className="w-4 h-4" />
              </button>
            </div>

            <button
              type="submit"
              disabled={pin.length < 4 || isChecking}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 text-sm font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 active:scale-[0.99] disabled:opacity-40 rounded-xl shadow-[0_10px_28px_rgba(251,191,36,0.20)] transition-all duration-150 cursor-pointer"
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
