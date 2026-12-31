import React from 'react';
import { Calendar, ChevronLeft, ChevronRight, Copy, RotateCcw } from 'lucide-react';
import { WeekLedgerMeta } from '../types/ledger';
import {
  formatShortDate,
  getAdjacentWeek,
  getIsoWeek,
  getIsoWeekDateRange,
  makeWeekId,
} from '../lib/calculations';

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
    <section className="bg-white border border-slate-200 rounded-xl p-4 mb-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => onSelectWeek(prev.year, prev.week)}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-colors cursor-pointer"
              aria-label="Previous week"
              title={`Week ${prev.week}, ${prev.year}`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-3 py-1 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="text-sm font-bold text-slate-900 whitespace-nowrap tabular-nums">
                Week {weekNumber}, {year}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectWeek(next.year, next.week)}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-white rounded-md transition-colors cursor-pointer"
              aria-label="Next week"
              title={`Week ${next.week}, ${next.year}`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-slate-700 tabular-nums">
              {formatShortDate(startDate)} – {formatShortDate(endDate)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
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
              className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500"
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
              className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Current Week
            </button>
          )}

          {vendorCount === 0 && hasPreviousSaved && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onRolloverPrevious}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-900 bg-amber-400 hover:bg-amber-500 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Load Stall Roster</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
