import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Monitor,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  className?: string;
  label?: string;
  compactOnMobile?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  className = '',
  label = 'Install App',
  compactOnMobile = false,
}) => {
  const { isInstallable, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    try {
      setIsInIframe(window.self !== window.top);
    } catch {
      setIsInIframe(true);
    }
  }, []);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const result = await promptInstall();
      if (result === 'accepted') return;
    }
    setShowGuide(true);
  };

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleCopyLink = () => {
    if (!currentUrl) return;
    navigator.clipboard?.writeText(currentUrl);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install NC Ledger as an app"
        className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-300 bg-amber-400/10 hover:bg-amber-400/20 border border-amber-400/30 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${className}`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={compactOnMobile ? 'hidden sm:inline' : ''}>{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="bg-[#11151E] border border-white/[0.10] rounded-2xl max-w-md w-full my-8 overflow-hidden shadow-[0_32px_90px_rgba(0,0,0,0.75)]">
            <div className="px-5 py-4 bg-[#151A26] border-b border-white/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-400 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h2
                    id="pwa-install-title"
                    className="font-display text-base font-extrabold text-white tracking-tight"
                  >
                    Install NC Ledger App
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Add to your home screen for offline &amp; full-screen access
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg cursor-pointer transition-colors"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {isInIframe && (
                <div className="p-3.5 rounded-xl bg-amber-400/10 border border-amber-400/25 space-y-2.5">
                  <p className="text-xs text-amber-200 leading-relaxed">
                    <strong className="text-amber-300">Open full page first:</strong> Browsers block
                    app installs inside embedded previews. Open the app in its own browser tab, then
                    install it from there.
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <a
                      href={currentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open in New Tab</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 bg-[#19202F] hover:bg-[#232D42] border border-white/[0.10] rounded-lg transition-colors cursor-pointer"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Link Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy App Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {isIOS ? (
                <div className="space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    iPhone &amp; iPad (Safari)
                  </p>
                  <ol className="space-y-2.5 text-xs text-slate-300">
                    <li className="flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-[#090B10] border border-white/[0.10] font-mono font-bold text-amber-400 flex items-center justify-center shrink-0">
                        1
                      </span>
                      <span className="pt-0.5 leading-relaxed">
                        Open the app link in <strong className="text-white">Safari</strong> and tap
                        the{' '}
                        <span className="inline-flex items-center gap-1 font-semibold text-white">
                          <Share className="w-3.5 h-3.5 text-amber-400" />
                          Share
                        </span>{' '}
                        button.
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
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div className="bg-[#0B0E15] border border-white/[0.08] rounded-xl p-3.5 space-y-2">
                    <p className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                      <span>iPhone / iPad (Safari)</span>
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Tap{' '}
                      <span className="inline-flex items-center gap-1 text-slate-200 font-semibold">
                        <Share className="w-3 h-3 text-amber-400" />
                        Share
                      </span>{' '}
                      → <strong className="text-slate-200">Add to Home Screen</strong> →{' '}
                      <strong className="text-slate-200">Add</strong>.
                    </p>
                  </div>

                  <div className="bg-[#0B0E15] border border-white/[0.08] rounded-xl p-3.5 space-y-2">
                    <p className="text-xs font-bold text-white flex items-center gap-1.5">
                      <MoreVertical className="w-3.5 h-3.5 text-amber-400" />
                      <span>Android (Chrome)</span>
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Tap the <strong className="text-slate-200">⋮ menu</strong> in Chrome →{' '}
                      <strong className="text-slate-200">Install app</strong> (or{' '}
                      <strong className="text-slate-200">Add to Home screen</strong>).
                    </p>
                  </div>

                  <div className="bg-[#0B0E15] border border-white/[0.08] rounded-xl p-3.5 space-y-2">
                    <p className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Monitor className="w-3.5 h-3.5 text-amber-400" />
                      <span>Desktop (Chrome / Edge / Safari)</span>
                    </p>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Click the <strong className="text-slate-200">Install</strong> icon on the
                      right side of your browser&apos;s address bar (or in Safari:{' '}
                      <strong className="text-slate-200">File → Add to Dock</strong>).
                    </p>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2.5 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
