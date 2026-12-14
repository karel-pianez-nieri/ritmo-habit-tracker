import React, { memo, useCallback, useState } from 'react';
import { formatDateLong } from '../../utils/dates';

export interface HeatmapCellData {
  date: string;
  hidden?: boolean;
  className: string;
  style?: React.CSSProperties;
  label: string;
  sublabel?: string;
  isHighlighted?: boolean;
}

interface TooltipState {
  date: string;
  label: string;
  sublabel?: string;
  x: number;
  y: number;
  placeBelow: boolean;
}

interface CalendarHeatmapGridProps {
  weeks: HeatmapCellData[][];
  monthByWeek: Map<number, string>;
  compact?: boolean;
  onSelectDate?: (dateStr: string) => void;
  gridAriaLabel?: string;
}

const WEEKDAY_AXIS = ['', 'Seg', '', 'Qua', '', 'Sex', ''];

const HeatmapCells = memo(function HeatmapCells({
  weeks,
  monthByWeek,
  compact,
  onSelectDate,
  onShowTooltip,
  onHideTooltip,
  gridAriaLabel,
}: {
  weeks: HeatmapCellData[][];
  monthByWeek: Map<number, string>;
  compact: boolean;
  onSelectDate?: (dateStr: string) => void;
  onShowTooltip: (cell: HeatmapCellData, el: HTMLElement) => void;
  onHideTooltip: () => void;
  gridAriaLabel: string;
}) {
  const cellSize = compact
    ? 'w-3 h-3 sm:w-2.5 sm:h-2.5'
    : 'w-4 h-4 sm:w-3 sm:h-3';
  const monthWidth = compact
    ? 'w-3 sm:w-2.5'
    : 'w-4 sm:w-3';

  return (
    <div className="overflow-x-auto pb-2" role="region" aria-label={gridAriaLabel}>
      <div className="inline-block">
        {/* Month Labels aligned directly to each week column */}
        <div
          aria-hidden="true"
          className="flex gap-1 sm:gap-[3px] pl-7 mb-1 text-[11px] sm:text-[10px] text-[var(--text-muted)] select-none"
        >
          {weeks.map((_, wIdx) => (
            <div
              key={wIdx}
              className={`${monthWidth} overflow-visible whitespace-nowrap`}
            >
              {monthByWeek.get(wIdx) ?? ''}
            </div>
          ))}
        </div>

        <div className="flex gap-1">
          {/* Weekday axis */}
          <div
            aria-hidden="true"
            className="flex flex-col justify-between pr-1 text-[11px] sm:text-[10px] text-[var(--text-muted)] select-none py-0.5 w-6"
          >
            {WEEKDAY_AXIS.map((lbl, idx) => (
              <span key={idx}>{lbl}</span>
            ))}
          </div>

          {/* Columns */}
          <div className="flex gap-1 sm:gap-[3px]">
            {weeks.map((week, wIdx) => (
              <div key={wIdx} className="flex flex-col gap-1 sm:gap-[3px]">
                {week.map((cell) => {
                  if (cell.hidden) {
                    return (
                      <div
                        key={cell.date}
                        aria-hidden="true"
                        className={`${cellSize} opacity-0 pointer-events-none`}
                      />
                    );
                  }

                  return (
                    <button
                      key={cell.date}
                      type="button"
                      onClick={() => onSelectDate?.(cell.date)}
                      onMouseEnter={(e) => onShowTooltip(cell, e.currentTarget)}
                      onMouseLeave={onHideTooltip}
                      onFocus={(e) => onShowTooltip(cell, e.currentTarget)}
                      onBlur={onHideTooltip}
                      className={`${cellSize} rounded-[3px] transition-transform motion-reduce:transition-none hover:scale-125 motion-reduce:hover:scale-100 cursor-pointer ${cell.className} ${
                        cell.isHighlighted
                          ? 'ring-1 ring-offset-1 ring-zinc-900 dark:ring-white dark:ring-offset-zinc-950'
                          : ''
                      }`}
                      style={cell.style}
                      aria-label={`${formatDateLong(cell.date)}: ${cell.label}${
                        cell.sublabel ? ` — ${cell.sublabel}` : ''
                      }`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
});

/**
 * Shared 53-week GitHub-style calendar heatmap grid with memoized cells
 * and isolated keyboard+pointer tooltip positioning clamped to the viewport.
 */
export const CalendarHeatmapGrid: React.FC<CalendarHeatmapGridProps> = ({
  weeks,
  monthByWeek,
  compact = false,
  onSelectDate,
  gridAriaLabel = 'Mapa de calor anual',
}) => {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  const handleShowTooltip = useCallback((cell: HeatmapCellData, el: HTMLElement) => {
    if (!cell.label) return;
    const rect = el.getBoundingClientRect();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const rawX = rect.left + rect.width / 2;
    const clampedX = Math.max(96, Math.min(vw - 96, rawX));
    const placeBelow = rect.top < 84;
    setTooltip({
      date: cell.date,
      label: cell.label,
      sublabel: cell.sublabel,
      x: clampedX,
      y: placeBelow ? rect.bottom + 8 : rect.top - 8,
      placeBelow,
    });
  }, []);

  const handleHideTooltip = useCallback(() => {
    setTooltip(null);
  }, []);

  return (
    <div className="relative">
      <HeatmapCells
        weeks={weeks}
        monthByWeek={monthByWeek}
        compact={compact}
        onSelectDate={onSelectDate}
        onShowTooltip={handleShowTooltip}
        onHideTooltip={handleHideTooltip}
        gridAriaLabel={gridAriaLabel}
      />

      {tooltip && (
        <div
          role="tooltip"
          className={`fixed z-50 pointer-events-none -translate-x-1/2 ${
            tooltip.placeBelow ? '' : '-translate-y-full'
          } px-2.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-zinc-50 dark:text-zinc-900 text-xs shadow-lg border border-zinc-800 dark:border-zinc-200 max-w-[260px]`}
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <div className="font-semibold truncate">{formatDateLong(tooltip.date)}</div>
          <div className="text-zinc-300 dark:text-zinc-700">{tooltip.label}</div>
          {tooltip.sublabel && (
            <div className="text-[11px] text-emerald-300 dark:text-emerald-800 mt-0.5 break-words">
              {tooltip.sublabel}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
