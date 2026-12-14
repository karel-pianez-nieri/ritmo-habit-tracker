import React, { useMemo } from 'react';
import {
  SKIP_REASON_LABELS,
  type Habit,
  type HabitEntry,
} from '../types/habit';
import {
  addDays,
  getDateRange,
  getWeekday,
  MONTH_SHORT,
  parseDate,
} from '../utils/dates';
import {
  buildEntryMap,
  computeDailyIntensity,
  getEntry,
  isFixedScheduleHabit,
  isHabitScheduledOnDate,
  isImplicitFailure,
} from '../utils/habitEngine';
import { useToday } from '../hooks/useToday';
import { CalendarHeatmapGrid, type HeatmapCellData } from './ui/CalendarHeatmapGrid';

interface HeatmapProps {
  year: number;
  habits: Habit[];
  entries: HabitEntry[];
  entryMap?: Map<string, HabitEntry>;
  /** If provided, renders individual habit heatmap; otherwise renders global intensity heatmap */
  habit?: Habit | null;
  onSelectDate?: (dateStr: string) => void;
  compact?: boolean;
}

function getStreakOpacity(streakLen: number): number {
  if (streakLen <= 1) return 0.42;
  if (streakLen <= 3) return 0.62;
  if (streakLen <= 6) return 0.82;
  return 1;
}

export const Heatmap: React.FC<HeatmapProps> = ({
  year,
  habits,
  entries,
  entryMap: providedEntryMap,
  habit = null,
  onSelectDate,
  compact = false,
}) => {
  const today = useToday();

  const entryMap = useMemo(
    () => providedEntryMap ?? buildEntryMap(entries),
    [providedEntryMap, entries]
  );

  // Build week columns for the selected year (starting on Sunday for classic GitHub layout)
  const { rawWeeks, monthByWeek } = useMemo(() => {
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

    return { rawWeeks: weekCols, monthByWeek: labels };
  }, [year]);

  // Precompute consecutive streak length at each date from habit.createdAt.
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
        skippedMap.set(d, streak);
        continue;
      }

      if (entry?.status === 'completed') {
        streak++;
        completedMap.set(d, streak);
      } else if (isFixed) {
        if (isHabitScheduledOnDate(habit, d)) {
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

  // Precompute all 371 cell descriptors once per data change (never on tooltip hover!)
  const cellWeeks = useMemo<HeatmapCellData[][]>(() => {
    return rawWeeks.map((week) =>
      week.map((dateStr): HeatmapCellData => {
        const inYear = dateStr.startsWith(`${year}-`);
        if (!inYear) {
          return {
            date: dateStr,
            hidden: true,
            className: '',
            label: '',
          };
        }

        const isFuture = dateStr > today;
        const isToday = dateStr === today;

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
              date: dateStr,
              isHighlighted: isToday,
              className: 'skip-pattern border border-zinc-400/80 dark:border-zinc-500/80',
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
              date: dateStr,
              isHighlighted: isToday,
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
              date: dateStr,
              isHighlighted: isToday,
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
              date: dateStr,
              isHighlighted: isToday,
              className: 'bg-rose-500/80 dark:bg-rose-500/75 border border-rose-600/30',
              label:
                entry.value !== undefined && habit.unit
                  ? `Falha — acima do limite (${entry.value} ${habit.unit})`
                  : 'Falha / Recaída',
              sublabel: entry.note,
            };
          }

          if (isImplicitFailure(habit, dateStr, entry, today)) {
            return {
              date: dateStr,
              isHighlighted: isToday,
              className: 'bg-rose-500/75 dark:bg-rose-500/70 border border-rose-600/30',
              label: 'Falha (não registrado sem justificativa)',
              sublabel: 'Clique para registrar ou adicionar justificativa de pulo',
            };
          }

          if (isFuture || !scheduled || dateStr < habit.createdAt) {
            return {
              date: dateStr,
              isHighlighted: isToday,
              className: 'bg-zinc-200/55 dark:bg-zinc-800/50',
              label: isFuture
                ? 'Futuro'
                : dateStr < habit.createdAt
                  ? 'Antes da criação'
                  : 'Folga agendada',
            };
          }

          return {
            date: dateStr,
            isHighlighted: isToday,
            className: 'bg-zinc-200 dark:bg-zinc-800',
            label: isToday ? 'Pendente hoje' : 'Sem registro',
          };
        }

        // Global intensity heatmap
        if (isFuture) {
          return {
            date: dateStr,
            isHighlighted: isToday,
            className: 'bg-zinc-200/45 dark:bg-zinc-800/45',
            label: 'Futuro',
          };
        }

        const info = computeDailyIntensity(dateStr, habits, entryMap);
        if (info.scheduled === 0 && info.skipped > 0) {
          return {
            date: dateStr,
            isHighlighted: isToday,
            className: 'skip-pattern border border-zinc-400/80 dark:border-zinc-500/80',
            label: `${info.skipped} hábito(s) pulado(s)`,
            sublabel: 'Dia protegido',
          };
        }

        if (info.scheduled === 0) {
          return {
            date: dateStr,
            isHighlighted: isToday,
            className: 'bg-zinc-200/55 dark:bg-zinc-800/55',
            label: 'Sem hábitos agendados',
          };
        }

        const pct = Math.round(info.ratio * 100);

        if (info.ratio === 0 && dateStr < today) {
          return {
            date: dateStr,
            isHighlighted: isToday,
            className: 'bg-rose-500/75 dark:bg-rose-500/70 border border-rose-600/30',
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
          colorClass = 'bg-emerald-500 dark:bg-emerald-600';
        } else if (info.ratio >= 0.95) {
          colorClass = 'bg-emerald-700 dark:bg-emerald-400';
        }

        return {
          date: dateStr,
          isHighlighted: isToday,
          className: colorClass,
          label: `${info.completed}/${info.scheduled} concluídos (${pct}%)`,
          sublabel: info.skipped > 0 ? `${info.skipped} pulado(s) protegido(s)` : undefined,
        };
      })
    );
  }, [rawWeeks, year, today, habit, habits, entryMap, streakByDate, protectedStreakByDate]);

  return (
    <div>
      <CalendarHeatmapGrid
        weeks={cellWeeks}
        monthByWeek={monthByWeek}
        compact={compact}
        onSelectDate={onSelectDate}
        gridAriaLabel={
          habit
            ? `Mapa de calor de ${habit.name} em ${year}`
            : `Mapa de calor geral em ${year}`
        }
      />

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-2 text-xs text-[var(--text-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] skip-pattern border border-zinc-400/80 inline-block" />
            Pulado (protegido)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-rose-500/80 inline-block" />
            Falha / Não registrado
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-zinc-200 dark:bg-zinc-800 inline-block" />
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
              <span className="w-3 h-3 rounded-[3px] bg-emerald-500 dark:bg-emerald-600" />
              <span className="w-3 h-3 rounded-[3px] bg-emerald-700 dark:bg-emerald-400" />
            </>
          )}
          <span>{habit ? 'Maior sequência' : 'Mais'}</span>
        </div>
      </div>
    </div>
  );
};
