import React, { useMemo, useState } from 'react';
import {
  SKIP_REASON_LABELS,
  type Habit,
  type HabitEntry,
} from '../types/habit';
import {
  addDays,
  formatDateLong,
  getDateRange,
  getWeekday,
  MONTH_SHORT,
  parseDate,
  todayStr,
} from '../utils/dates';
import {
  buildEntryMap,
  computeDailyIntensity,
  getEntry,
  isFixedScheduleHabit,
  isHabitScheduledOnDate,
  isImplicitFailure,
} from '../utils/habitEngine';

interface HeatmapProps {
  year: number;
  habits: Habit[];
  entries: HabitEntry[];
  /** If provided, renders individual habit heatmap; otherwise renders global intensity heatmap */
  habit?: Habit | null;
  onSelectDate?: (dateStr: string) => void;
  compact?: boolean;
}

interface TooltipState {
  date: string;
  label: string;
  sublabel?: string;
  x: number;
  y: number;
}

export const Heatmap: React.FC<HeatmapProps> = ({
  year,
  habits,
  entries,
  habit = null,
  onSelectDate,
  compact = false,
}) => {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const today = todayStr();

  const entryMap = useMemo(() => buildEntryMap(entries), [entries]);

  // Build week columns for the selected year (starting on Sunday for classic GitHub layout)
  const { weeks, monthByWeek } = useMemo(() => {
    const startOfYear = `${year}-01-01`;
    const endOfYear = `${year}-12-31`;
    const firstDow = getWeekday(startOfYear);
    const gridStart = addDays(startOfYear, -firstDow);

    const allDates = getDateRange(gridStart, endOfYear);
    while (allDates.length % 7 !== 0) {
      allDates.push(addDays(allDates[allDates.length - 1], 1));
    }

    const weekCols: string[][] = [];
    for (let i = 0; i < allDates.length; i += 7) {
      weekCols.push(allDates.slice(i, i + 7));
    }

    const labels = new Map<number, string>();
    let lastMonth = -1;
    weekCols.forEach((col, idx) => {
      const inYear = col.find((d) => d.startsWith(`${year}-`));
      if (inYear) {
        const m = parseDate(inYear).getMonth();
        if (m !== lastMonth) {
          labels.set(idx, MONTH_SHORT[m]);
          lastMonth = m;
        }
      }
    });

    return { weeks: weekCols, monthByWeek: labels };
  }, [year]);

  // Precompute consecutive streak length at each date from habit.createdAt.
  // Skipped days ALWAYS preserve the streak (e.g., 10 -> skip -> 11) without resetting or incrementing.
  const { streakByDate, protectedStreakByDate } = useMemo(() => {
    const completedMap = new Map<string, number>();
    const skippedMap = new Map<string, number>();
    if (!habit) return { streakByDate: completedMap, protectedStreakByDate: skippedMap };

    const scanStart = habit.createdAt;
    const yearEnd = `${year}-12-31`;
    const scanEnd = yearEnd < today ? yearEnd : today;
    if (scanStart > scanEnd) {
      return { streakByDate: completedMap, protectedStreakByDate: skippedMap };
    }

    const dates = getDateRange(scanStart, scanEnd);
    let streak = 0;
    const isFixed = isFixedScheduleHabit(habit);

    for (const d of dates) {
      const entry = getEntry(entryMap, habit.id, d);

      if (entry?.status === 'skipped') {
        // Preserves current streak intact (10 -> skip -> next completed is 11)
        skippedMap.set(d, streak);
        continue;
      }

      if (entry?.status === 'completed') {
        streak++;
        completedMap.set(d, streak);
      } else if (isFixed) {
        if (isHabitScheduledOnDate(habit, d)) {
          // Only break on past days or explicit failure (never prematurely break today)
          if (d < today || entry?.status === 'failed') {
            streak = 0;
          }
        }
      } else {
        if (entry?.status === 'failed') {
          streak = 0;
        }
      }
    }

    return { streakByDate: completedMap, protectedStreakByDate: skippedMap };
  }, [habit, year, today, entryMap]);

  const cellSize = compact
    ? 'w-2.5 h-2.5'
    : 'w-[11px] h-[11px] sm:w-3 sm:h-3';

  const getStreakOpacity = (streakLen: number): number => {
    if (streakLen <= 1) return 0.42;
    if (streakLen <= 3) return 0.62;
    if (streakLen <= 6) return 0.82;
    return 1;
  };

  const getCellPresentation = (dateStr: string) => {
    const inYear = dateStr.startsWith(`${year}-`);
    if (!inYear) {
      return {
        className: 'opacity-0 pointer-events-none',
        style: {},
        label: '',
        sublabel: undefined,
      };
    }

    const isFuture = dateStr > today;

    if (habit) {
      const entry = getEntry(entryMap, habit.id, dateStr);
      const scheduled = isHabitScheduledOnDate(habit, dateStr);

      if (entry?.status === 'skipped') {
        const reasonMeta = SKIP_REASON_LABELS[entry.skipReason ?? 'other'];
        const heldStreak = protectedStreakByDate.get(dateStr) ?? 0;
        const streakInfo =
          heldStreak > 0
            ? `Sequência mantida em ${heldStreak} dia${heldStreak > 1 ? 's' : ''}`
            : 'Sequência protegida';
        return {
          className: 'skip-pattern border border-zinc-400/80 dark:border-zinc-500/80',
          style: {},
          label: `Pulado (${reasonMeta.emoji} ${reasonMeta.label})`,
          sublabel: entry.note ? `${streakInfo} • "${entry.note}"` : streakInfo,
        };
      }

      if (entry?.status === 'completed') {
        const streakLen = streakByDate.get(dateStr) ?? 1;
        let opacity = getStreakOpacity(streakLen);
        let detail = `Sequência: ${streakLen} dia${streakLen > 1 ? 's' : ''}`;

        if (habit.type === 'quantitative' && habit.goalValue && entry.value !== undefined) {
          const ratio = entry.value / habit.goalValue;
          // Combine streak continuity with quantitative achievement
          opacity = Math.max(getStreakOpacity(streakLen), ratio >= 1.2 ? 1 : 0.78);
          detail = `${entry.value} ${habit.unit ?? ''} • ${detail}`;
        } else if (
          habit.type === 'negative' &&
          habit.goalValue &&
          habit.goalValue > 0 &&
          entry.value !== undefined
        ) {
          const margin = 1 - entry.value / habit.goalValue;
          opacity = Math.max(
            getStreakOpacity(streakLen),
            margin >= 0.75 ? 1 : margin >= 0.4 ? 0.8 : 0.6
          );
          detail = `${entry.value}/${habit.goalValue} ${habit.unit ?? ''} • ${detail}`;
        }

        return {
          className: 'border border-black/5 dark:border-white/10',
          style: { backgroundColor: habit.color, opacity },
          label: `Concluído (${detail})`,
          sublabel: entry.note,
        };
      }

      if (entry?.status === 'partial') {
        const pct = habit.goalValue
          ? Math.round(((entry.value ?? 0) / habit.goalValue) * 100)
          : 50;
        return {
          className: 'border border-black/5 dark:border-white/10',
          style: {
            backgroundColor: habit.color,
            opacity: Math.max(0.28, Math.min(0.7, (pct / 100) * 0.7)),
          },
          label: `Parcial (${entry.value ?? 0}${habit.unit ? ' ' + habit.unit : ''} • ${pct}%)`,
          sublabel: entry.note,
        };
      }

      if (entry?.status === 'failed') {
        return {
          className: 'bg-rose-500/80 dark:bg-rose-500/75 border border-rose-600/30',
          style: {},
          label:
            entry.value !== undefined && habit.unit
              ? `Falha — acima do limite (${entry.value} ${habit.unit})`
              : 'Falha / Recaída',
          sublabel: entry.note,
        };
      }

      // Past scheduled day with no entry and no skip justification = Falha
      if (isImplicitFailure(habit, dateStr, entry, today)) {
        return {
          className: 'bg-rose-500/75 dark:bg-rose-500/70 border border-rose-600/30',
          style: {},
          label: 'Falha (não registrado sem justificativa)',
          sublabel: 'Clique para registrar ou adicionar justificativa de pulo',
        };
      }

      if (isFuture || !scheduled || dateStr < habit.createdAt) {
        return {
          className: 'bg-zinc-200/45 dark:bg-zinc-800/45',
          style: {},
          label: isFuture
            ? 'Futuro'
            : dateStr < habit.createdAt
              ? 'Antes da criação'
              : 'Folga agendada',
          sublabel: undefined,
        };
      }

      return {
        className: 'bg-zinc-200 dark:bg-zinc-800',
        style: {},
        label: dateStr === today ? 'Pendente hoje' : 'Sem registro',
        sublabel: undefined,
      };
    }

    // Global intensity heatmap (monochromatic Emerald Green gradient)
    if (isFuture) {
      return {
        className: 'bg-zinc-200/40 dark:bg-zinc-800/40',
        style: {},
        label: 'Futuro',
        sublabel: undefined,
      };
    }

    const info = computeDailyIntensity(dateStr, habits, entryMap);
    if (info.scheduled === 0 && info.skipped > 0) {
      return {
        className: 'skip-pattern border border-zinc-400/80 dark:border-zinc-500/80',
        style: {},
        label: `${info.skipped} hábito(s) pulado(s)`,
        sublabel: 'Dia protegido',
      };
    }

    if (info.scheduled === 0) {
      return {
        className: 'bg-zinc-200/50 dark:bg-zinc-800/50',
        style: {},
        label: 'Sem hábitos agendados',
        sublabel: undefined,
      };
    }

    const pct = Math.round(info.ratio * 100);

    // Past day with scheduled habits and 0% progress (no completion, no partial) = Failure
    if (info.ratio === 0 && dateStr < today) {
      return {
        className: 'bg-rose-500/75 dark:bg-rose-500/70 border border-rose-600/30',
        style: {},
        label: `0/${info.scheduled} concluídos (0% — Falha)`,
        sublabel:
          info.skipped > 0
            ? `${info.skipped} pulado(s) protegido(s)`
            : 'Não registrado sem justificativa',
      };
    }

    let colorClass = 'bg-zinc-200 dark:bg-zinc-800';
    if (info.ratio > 0 && info.ratio < 0.35) {
      colorClass =
        'bg-emerald-200 dark:bg-emerald-950 border border-emerald-300/70 dark:border-emerald-800/70';
    } else if (info.ratio >= 0.35 && info.ratio < 0.65) {
      colorClass = 'bg-emerald-300 dark:bg-emerald-800';
    } else if (info.ratio >= 0.65 && info.ratio < 0.95) {
      colorClass = 'bg-emerald-400 dark:bg-emerald-600';
    } else if (info.ratio >= 0.95) {
      colorClass = 'bg-emerald-600 dark:bg-emerald-400';
    }

    return {
      className: colorClass,
      style: {},
      label: `${info.completed}/${info.scheduled} concluídos (${pct}%)`,
      sublabel: info.skipped > 0 ? `${info.skipped} pulado(s) protegido(s)` : undefined,
    };
  };

  return (
    <div className="relative">
      <div className="overflow-x-auto pb-2">
        <div className="inline-block">
          {/* Month Labels aligned directly to each week column */}
          <div className="flex gap-[3px] pl-7 mb-1 text-[10px] text-zinc-500 dark:text-zinc-400 select-none">
            {weeks.map((_, wIdx) => (
              <div
                key={wIdx}
                className={`${compact ? 'w-2.5' : 'w-[11px] sm:w-3'} overflow-visible whitespace-nowrap`}
              >
                {monthByWeek.get(wIdx) ?? ''}
              </div>
            ))}
          </div>

          <div className="flex gap-1">
            {/* Weekday axis */}
            <div className="flex flex-col justify-between pr-1 text-[10px] text-zinc-400 dark:text-zinc-500 select-none py-0.5 w-6">
              <span></span>
              <span>Seg</span>
              <span></span>
              <span>Qua</span>
              <span></span>
              <span>Sex</span>
              <span></span>
            </div>

            {/* Columns */}
            <div className="flex gap-[3px]">
              {weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-[3px]">
                  {week.map((dateStr) => {
                    const cell = getCellPresentation(dateStr);
                    const isToday = dateStr === today;
                    return (
                      <button
                        key={dateStr}
                        type="button"
                        onClick={() => onSelectDate?.(dateStr)}
                        onMouseEnter={(e) => {
                          if (!cell.label) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          setTooltip({
                            date: dateStr,
                            label: cell.label,
                            sublabel: cell.sublabel,
                            x: rect.left + rect.width / 2,
                            y: rect.top,
                          });
                        }}
                        onMouseLeave={() => setTooltip(null)}
                        className={`${cellSize} rounded-[3px] transition-transform hover:scale-125 focus:outline-none ${cell.className} ${
                          isToday
                            ? 'ring-1 ring-offset-1 ring-zinc-900 dark:ring-white dark:ring-offset-zinc-950'
                            : ''
                        }`}
                        style={cell.style}
                        aria-label={`${dateStr}: ${cell.label}`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-xs text-zinc-500 dark:text-zinc-400">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] skip-pattern border border-zinc-400/80 inline-block" />
            Pulado (protegido)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-rose-500/75 inline-block" />
            Falha / Não registrado
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-zinc-200/60 dark:bg-zinc-800/60 inline-block" />
            Não agendado
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span>{habit ? 'Menor sequência' : 'Menos'}</span>
          {habit ? (
            <>
              <span
                className="w-3 h-3 rounded-[3px]"
                style={{ backgroundColor: habit.color, opacity: 0.42 }}
                title="Início de sequência"
              />
              <span
                className="w-3 h-3 rounded-[3px]"
                style={{ backgroundColor: habit.color, opacity: 0.62 }}
              />
              <span
                className="w-3 h-3 rounded-[3px]"
                style={{ backgroundColor: habit.color, opacity: 0.82 }}
              />
              <span
                className="w-3 h-3 rounded-[3px]"
                style={{ backgroundColor: habit.color, opacity: 1 }}
                title="Sequência longa (7+ dias)"
              />
            </>
          ) : (
            <>
              <span className="w-3 h-3 rounded-[3px] bg-emerald-200 dark:bg-emerald-950 border border-emerald-300/70 dark:border-emerald-800/70" />
              <span className="w-3 h-3 rounded-[3px] bg-emerald-300 dark:bg-emerald-800" />
              <span className="w-3 h-3 rounded-[3px] bg-emerald-400 dark:bg-emerald-600" />
              <span className="w-3 h-3 rounded-[3px] bg-emerald-600 dark:bg-emerald-400" />
            </>
          )}
          <span>{habit ? 'Maior sequência' : 'Mais'}</span>
        </div>
      </div>

      {/* Floating Tooltip */}
      {tooltip && (
        <div
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-full px-2.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-zinc-50 dark:text-zinc-900 text-xs shadow-lg border border-zinc-800 dark:border-zinc-200 whitespace-nowrap"
          style={{ left: tooltip.x, top: tooltip.y - 8 }}
        >
          <div className="font-semibold">{formatDateLong(tooltip.date)}</div>
          <div className="text-zinc-300 dark:text-zinc-600">{tooltip.label}</div>
          {tooltip.sublabel && (
            <div className="text-[11px] text-emerald-300 dark:text-emerald-700 mt-0.5">
              {tooltip.sublabel}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
