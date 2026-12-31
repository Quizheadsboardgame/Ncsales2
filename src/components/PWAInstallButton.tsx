import React, { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  label?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  label = 'Install App',
}) => {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await promptInstall();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-300 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/25 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${className}`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{label}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-pwa-title"
        >
          <div className="bg-[#11151E] border border-white/[0.10] rounded-2xl max-w-sm w-full overflow-hidden shadow-[0_32px_90px_rgba(0,0,0,0.75)]">
            <div className="px-5 py-4 bg-[#151A26] border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center">
                  <Smartphone className="w-4 h-4" />
                </div>
                <h2
                  id="ios-pwa-title"
                  className="font-display text-base font-extrabold text-white tracking-tight"
                >
                  Install on iPhone / iPad
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg cursor-pointer transition-colors"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                Install <strong className="text-white">NC Ledger</strong> to your home screen for
                full-screen access and offline stall support:
              </p>

              <ol className="space-y-3 text-xs text-slate-300">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#090B10] border border-white/[0.10] font-mono font-bold text-amber-400 flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span className="pt-0.5 leading-relaxed">
                    Tap the{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-white">
                      <Share className="w-3.5 h-3.5 text-amber-400" />
                      Share
                    </span>{' '}
                    button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#090B10] border border-white/[0.10] font-mono font-bold text-amber-400 flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span className="pt-0.5 leading-relaxed">
                    Scroll down and tap{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-white">
                      <PlusSquare className="w-3.5 h-3.5 text-amber-400" />
                      Add to Home Screen
                    </span>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#090B10] border border-white/[0.10] font-mono font-bold text-amber-400 flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span className="pt-0.5 leading-relaxed">
                    Tap <strong className="text-white">Add</strong> in the top-right corner.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
