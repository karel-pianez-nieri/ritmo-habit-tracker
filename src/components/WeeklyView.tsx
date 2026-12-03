import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Flame,
  X,
} from 'lucide-react';
import type { Habit, HabitEntry, HabitStats } from '../types/habit';
import {
  addDays,
  formatDateShort,
  getWeekDates,
  getWeekday,
  todayStr,
  WEEKDAY_SHORT,
} from '../utils/dates';
import {
  buildEntryMap,
  computeDailyIntensity,
  getEntry,
  isHabitScheduledOnDate,
  isImplicitFailure,
} from '../utils/habitEngine';
import {
  toggleBinaryOrNegativeHabit,
  unskipHabitDate,
  updateHabitValue,
} from '../db/actions';

interface WeeklyViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  statsMap: Map<string, HabitStats>;
  weekStartsOn: 0 | 1;
  onOpenSkip: (habit: Habit, dateStr: string) => void;
  onEditHabit: (habit: Habit) => void;
}

export const WeeklyView: React.FC<WeeklyViewProps> = ({
  habits,
  entries,
  statsMap,
  weekStartsOn,
  onOpenSkip,
  onEditHabit,
}) => {
  const today = todayStr();
  const [anchorDate, setAnchorDate] = useState(today);
  const weekDates = useMemo(
    () => getWeekDates(anchorDate, weekStartsOn),
    [anchorDate, weekStartsOn]
  );
  const entryMap = useMemo(() => buildEntryMap(entries), [entries]);
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived).sort((a, b) => a.order - b.order),
    [habits]
  );

  const handleCellClick = async (habit: Habit, dateStr: string, e: React.MouseEvent) => {
    if (dateStr > today) return;
    const entry = getEntry(entryMap, habit.id, dateStr);

    if (e.shiftKey) {
      if (entry?.status === 'skipped') {
        await unskipHabitDate(habit.id, dateStr);
      } else {
        onOpenSkip(habit, dateStr);
      }
      return;
    }

    if (entry?.status === 'skipped') {
      await unskipHabitDate(habit.id, dateStr);
      return;
    }

    if (habit.type === 'quantitative') {
      const goal = habit.goalValue ?? 1;
      const nextVal = entry?.status === 'completed' ? 0 : goal;
      await updateHabitValue(habit, dateStr, nextVal, entry?.note);
    } else if (habit.type === 'negative' && (habit.goalValue ?? 0) > 0) {
      const limit = habit.goalValue ?? 0;
      if (!entry) {
        await updateHabitValue(habit, dateStr, 0);
      } else if (entry.status === 'completed') {
        await updateHabitValue(habit, dateStr, limit + (habit.stepValue ?? 15));
      } else {
        await unskipHabitDate(habit.id, dateStr);
      }
    } else {
      await toggleBinaryOrNegativeHabit(habit, dateStr, entry);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800/80 rounded-xl p-1">
            <button
              onClick={() => setAnchorDate(addDays(anchorDate, -7))}
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
              title="Semana anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setAnchorDate(today)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
            >
              Esta semana
            </button>
            <button
              onClick={() => setAnchorDate(addDays(anchorDate, 7))}
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
              title="Próxima semana"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Visão Semanal</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {formatDateShort(weekDates[0])} – {formatDateShort(weekDates[6])}
            </p>
          </div>
        </div>

        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Clique para marcar • <kbd className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono text-[10px]">Shift + Clique</kbd> ou clique direito para <strong>Pular</strong>
        </p>
      </div>

      {/* Matrix Table */}
      <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-zinc-200/80 dark:border-zinc-800 text-xs text-zinc-500 dark:text-zinc-400">
                <th className="text-left font-medium py-3 px-4 w-56">Hábito</th>
                {weekDates.map((d) => {
                  const isToday = d === today;
                  return (
                    <th key={d} className="py-3 px-2 text-center font-medium">
                      <div
                        className={`inline-flex flex-col items-center px-2 py-1 rounded-xl ${
                          isToday
                            ? 'bg-emerald-600 text-white'
                            : ''
                        }`}
                      >
                        <span className="text-[11px] opacity-80">
                          {WEEKDAY_SHORT[getWeekday(d)]}
                        </span>
                        <span className="text-xs font-semibold">
                          {d.slice(8, 10)}
                        </span>
                      </div>
                    </th>
                  );
                })}
                <th className="py-3 px-4 text-right font-medium w-28">Semana</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {activeHabits.map((habit) => {
                const stats = statsMap.get(habit.id);
                let weekDone = 0;
                let weekExpected = 0;

                for (const d of weekDates) {
                  const entry = getEntry(entryMap, habit.id, d);
                  if (entry?.status === 'skipped') continue;
                  if (entry?.status === 'completed') weekDone++;
                  if (
                    (habit.frequencyType === 'daily' ||
                      habit.frequencyType === 'specific_days' ||
                      habit.frequencyType === 'interval') &&
                    isHabitScheduledOnDate(habit, d)
                  ) {
                    weekExpected++;
                  }
                }
                if (habit.frequencyType === 'weekly_target') {
                  weekExpected = habit.targetCount ?? 3;
                } else if (habit.frequencyType === 'monthly_target') {
                  weekExpected = Math.max(1, Math.round((habit.targetCount ?? 4) / 4));
                }

                return (
                  <tr
                    key={habit.id}
                    className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 transition"
                  >
                    <td className="py-3 px-4">
                      <button
                        onClick={() => onEditHabit(habit)}
                        className="flex items-center gap-2.5 text-left group cursor-pointer"
                      >
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0"
                          style={{ backgroundColor: `${habit.color}20` }}
                        >
                          {habit.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-800 dark:text-zinc-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 truncate max-w-[165px]">
                            {habit.name}
                          </div>
                          {stats && (
                            <div className="flex items-center gap-1.5 text-[11px] text-zinc-400">
                              <span className="inline-flex items-center gap-0.5 text-amber-500">
                                <Flame className="w-3 h-3" />
                                {stats.currentStreak}
                              </span>
                              <span>• Score {stats.habitScore}</span>
                            </div>
                          )}
                        </div>
                      </button>
                    </td>

                    {weekDates.map((d) => {
                      const entry = getEntry(entryMap, habit.id, d);
                      const scheduled = isHabitScheduledOnDate(habit, d);
                      const isFuture = d > today;
                      const unloggedFailure = !entry && isImplicitFailure(habit, d, entry, today);

                      return (
                        <td key={d} className="py-2.5 px-1.5 text-center">
                          <button
                            onClick={(e) => handleCellClick(habit, d, e)}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              if (isFuture) return;
                              if (entry?.status === 'skipped') {
                                unskipHabitDate(habit.id, d);
                              } else {
                                onOpenSkip(habit, d);
                              }
                            }}
                            disabled={isFuture}
                            className={`w-10 h-10 rounded-xl mx-auto flex items-center justify-center transition-all cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                              entry?.status === 'skipped'
                                ? 'skip-pattern border border-zinc-400/80 dark:border-zinc-500/80 text-zinc-600 dark:text-zinc-300'
                                : entry?.status === 'completed'
                                  ? 'text-white shadow-xs'
                                  : entry?.status === 'partial'
                                    ? 'border-2 text-xs font-bold'
                                    : entry?.status === 'failed'
                                      ? 'bg-rose-500/85 text-white'
                                      : unloggedFailure
                                        ? 'bg-rose-500/15 dark:bg-rose-500/20 border border-rose-400/40 text-rose-500 hover:bg-rose-500/25'
                                        : scheduled
                                          ? 'bg-zinc-100 dark:bg-zinc-800/80 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-400'
                                          : 'bg-zinc-100/40 dark:bg-zinc-800/30 border border-dashed border-zinc-200 dark:border-zinc-800 text-zinc-300 dark:text-zinc-700'
                            }`}
                            style={
                              entry?.status === 'completed'
                                ? { backgroundColor: habit.color }
                                : entry?.status === 'partial'
                                  ? {
                                      borderColor: habit.color,
                                      color: habit.color,
                                      backgroundColor: `${habit.color}18`,
                                    }
                                  : undefined
                            }
                            title={
                              unloggedFailure
                                ? `${habit.name} (${formatDateShort(d)}) — Falha (não registrado sem justificativa)`
                                : `${habit.name} (${formatDateShort(d)})`
                            }
                          >
                            {entry?.status === 'skipped' ? (
                              <FastForward className="w-4 h-4" />
                            ) : entry?.status === 'completed' ? (
                              <Check className="w-4 h-4 stroke-[2.5]" />
                            ) : entry?.status === 'partial' ? (
                              <span>
                                {habit.goalValue
                                  ? `${Math.round(((entry.value ?? 0) / habit.goalValue) * 100)}%`
                                  : '•'}
                              </span>
                            ) : entry?.status === 'failed' || unloggedFailure ? (
                              <X className="w-4 h-4" />
                            ) : null}
                          </button>
                        </td>
                      );
                    })}

                    <td className="py-3 px-4 text-right">
                      <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        {weekDone}/{weekExpected}
                      </span>
                      <div className="w-16 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 ml-auto mt-1 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(
                              100,
                              weekExpected > 0 ? (weekDone / weekExpected) * 100 : 0
                            )}%`,
                            backgroundColor: habit.color,
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}

              {/* Daily Totals Footer */}
              <tr className="bg-zinc-50/80 dark:bg-zinc-900/90 font-medium text-xs">
                <td className="py-3 px-4 text-zinc-500 dark:text-zinc-400">
                  Resumo diário
                </td>
                {weekDates.map((d) => {
                  const info = computeDailyIntensity(d, activeHabits, entryMap);
                  const pct = Math.round(info.ratio * 100);
                  return (
                    <td key={d} className="py-3 px-1.5 text-center">
                      <span
                        className={`text-[11px] font-semibold ${
                          pct >= 80
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : pct > 0
                              ? 'text-zinc-700 dark:text-zinc-300'
                              : 'text-zinc-400'
                        }`}
                      >
                        {info.scheduled > 0 ? `${pct}%` : '—'}
                      </span>
                    </td>
                  );
                })}
                <td className="py-3 px-4" />
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
