import React from 'react';
import { Calendar, ChevronLeft, ChevronRight, Copy, RotateCcw } from 'lucide-react';
import { WeekLedgerMeta } from '../types/ledger';
import {
  formatShortDate,
  formatWeekRange,
  getAdjacentWeek,
  getIsoWeek,
  getIsoWeekDateRange,
  makeWeekId,
} from '../lib/calculations';
import { PWAInstallButton } from './PWAInstallButton';

interface WeekSelectorBarProps {
  year: number;
  weekNumber: number;
  vendorCount: number;
  savedWeeks: WeekLedgerMeta[];
  onSelectWeek: (year: number, weekNumber: number) => void;
  onRolloverPrevious: () => void;
  onLoadRoster: () => void;
  isBusy: boolean;
}

export const WeekSelectorBar: React.FC<WeekSelectorBarProps> = ({
  year,
  weekNumber,
  vendorCount,
  savedWeeks,
  onSelectWeek,
  onRolloverPrevious,
  onLoadRoster,
  isBusy,
}) => {
  const { startDate, endDate } = getIsoWeekDateRange(year, weekNumber);
  const current = getIsoWeek();
  const isCurrentWeek = current.year === year && current.week === weekNumber;
  const prev = getAdjacentWeek(year, weekNumber, -1);
  const next = getAdjacentWeek(year, weekNumber, 1);
  const currentWeekId = makeWeekId(year, weekNumber);

  const hasPreviousSaved = savedWeeks.some((w) => w.year === prev.year && w.weekNumber === prev.week);

  return (
    <section className="bg-[#11151E] border border-white/[0.08] rounded-2xl p-4 sm:p-5 mb-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="inline-flex items-center border border-white/[0.10] rounded-xl bg-[#090B10] p-1">
            <button
              type="button"
              onClick={() => onSelectWeek(prev.year, prev.week)}
              className="p-2 text-slate-400 hover:text-white hover:bg-[#19202F] rounded-lg transition-colors cursor-pointer"
              aria-label="Previous week"
              title={`Week ${prev.week}, ${prev.year}`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-3.5 py-1 flex items-center gap-2.5">
              <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-display text-base font-extrabold text-white whitespace-nowrap tabular-nums tracking-tight">
                Week {weekNumber}, {year}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectWeek(next.year, next.week)}
              className="p-2 text-slate-400 hover:text-white hover:bg-[#19202F] rounded-lg transition-colors cursor-pointer"
              aria-label="Next week"
              title={`Week ${next.week}, ${next.year}`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2.5 text-xs text-slate-400">
            <span className="font-semibold text-slate-200 tabular-nums">
              {formatWeekRange(startDate, endDate)}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="tabular-nums text-slate-400">
              {vendorCount} {vendorCount === 1 ? 'vendor' : 'vendors'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {savedWeeks.length > 0 && (
            <select
              aria-label="Jump to saved week"
              value={savedWeeks.some((w) => w.id === currentWeekId) ? currentWeekId : ''}
              onChange={(e) => {
                const chosen = savedWeeks.find((w) => w.id === e.target.value);
                if (chosen) onSelectWeek(chosen.year, chosen.weekNumber);
              }}
              className="px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#090B10] border border-white/[0.10] hover:border-white/[0.18] rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-400 transition-colors cursor-pointer"
            >
              <option value="" disabled>
                Saved weeks ({savedWeeks.length})
              </option>
              {savedWeeks.map((w) => {
                const range = getIsoWeekDateRange(w.year, w.weekNumber);
                return (
                  <option key={w.id} value={w.id}>
                    Week {w.weekNumber}, {w.year} ({formatShortDate(range.startDate)})
                  </option>
                );
              })}
            </select>
          )}

          {!isCurrentWeek && (
            <button
              type="button"
              onClick={() => onSelectWeek(current.year, current.week)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-200 bg-[#19202F] hover:bg-[#232D42] border border-white/[0.08] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Current Week
            </button>
          )}

          {vendorCount === 0 && hasPreviousSaved && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onRolloverPrevious}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-zinc-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Roll Over Week {prev.week}</span>
            </button>
          )}

          {vendorCount === 0 && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onLoadRoster}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1B2232] hover:bg-[#252F44] border border-white/[0.10] disabled:opacity-45 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Load Stall Roster</span>
            </button>
          )}

          <PWAInstallButton className="rounded-xl" />
        </div>
      </div>
    </section>
  );
};
