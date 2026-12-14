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
  WEEKDAY_SHORT,
} from '../utils/dates';
import {
  buildEntryMap,
  computeDailyIntensity,
  getEntry,
  isHabitScheduledOnDate,
  isImplicitFailure,
} from '../utils/habitEngine';
import { getContrastForeground } from '../utils/colors';
import {
  toggleBinaryOrNegativeHabit,
  unskipHabitDate,
  updateHabitValue,
} from '../db/actions';
import { useToday } from '../hooks/useToday';

interface WeeklyViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  entryMap?: Map<string, HabitEntry>;
  statsMap: Map<string, HabitStats>;
  weekStartsOn: 0 | 1;
  onOpenSkip: (habit: Habit, dateStr: string) => void;
  onEditHabit: (habit: Habit) => void;
}

export const WeeklyView: React.FC<WeeklyViewProps> = ({
  habits,
  entries,
  entryMap: providedEntryMap,
  statsMap,
  weekStartsOn,
  onOpenSkip,
  onEditHabit,
}) => {
  const today = useToday();
  const [anchorDate, setAnchorDate] = useState(today);
  const [skipMode, setSkipMode] = useState(false);

  const weekDates = useMemo(
    () => getWeekDates(anchorDate, weekStartsOn),
    [anchorDate, weekStartsOn]
  );
  const entryMap = useMemo(
    () => providedEntryMap ?? buildEntryMap(entries),
    [providedEntryMap, entries]
  );
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived).sort((a, b) => a.order - b.order),
    [habits]
  );

  const handleCellClick = async (habit: Habit, dateStr: string, e: React.MouseEvent) => {
    if (dateStr > today) return;
    const entry = getEntry(entryMap, habit.id, dateStr);

    if (e.shiftKey || skipMode) {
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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4">
        <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
          <div
            role="group"
            aria-label="Navegação de semana"
            className="flex items-center gap-1 bg-[var(--surface-subtle)] rounded-xl p-1"
          >
            <button
              type="button"
              onClick={() => setAnchorDate(addDays(anchorDate, -7))}
              className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-card)] transition-colors cursor-pointer"
              aria-label="Semana anterior"
              title="Semana anterior"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(today)}
              className="px-3 min-h-10 sm:min-h-8 rounded-lg text-xs font-medium hover:bg-[var(--surface-card)] transition-colors cursor-pointer"
            >
              Esta semana
            </button>
            <button
              type="button"
              onClick={() => setAnchorDate(addDays(anchorDate, 7))}
              className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-card)] transition-colors cursor-pointer"
              aria-label="Próxima semana"
              title="Próxima semana"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Visão Semanal</h1>
            <p className="text-xs text-[var(--text-muted)]">
              {formatDateShort(weekDates[0])} – {formatDateShort(weekDates[6])}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            aria-pressed={skipMode}
            onClick={() => setSkipMode((m) => !m)}
            className={`inline-flex items-center gap-1.5 px-3 min-h-10 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
              skipMode
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-transparent'
                : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" aria-hidden="true" />
            {skipMode ? 'Modo Pular ativo' : 'Pular dia'}
          </button>
          <p className="text-xs text-[var(--text-muted)] hidden sm:block">
            {skipMode
              ? 'Toque em qualquer dia para pular ou desfazer'
              : 'Toque para marcar • Ative "Pular dia" ou Shift+Clique para pular'}
          </p>
        </div>
      </div>

      {skipMode && (
        <div
          role="status"
          className="px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-strong)] text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2"
        >
          <span>
            <strong>Modo Pular ativo:</strong> toque em qualquer célula para justificar um pulo (ou desfazer).
          </span>
          <button
            type="button"
            onClick={() => setSkipMode(false)}
            className="font-semibold text-[var(--accent-text)] hover:underline cursor-pointer min-h-8 px-2"
          >
            Concluir
          </button>
        </div>
      )}

      {/* Matrix Table */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                <th className="text-left font-medium py-3 px-4 w-56">Hábito</th>
                {weekDates.map((d) => {
                  const isToday = d === today;
                  return (
                    <th key={d} className="py-3 px-2 text-center font-medium">
                      <div
                        className={`inline-flex flex-col items-center px-2 py-1 rounded-xl ${
                          isToday
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                            : ''
                        }`}
                      >
                        <span className="text-[11px]">
                          {WEEKDAY_SHORT[getWeekday(d)]}
                        </span>
                        <span className="text-xs font-semibold tabular-nums">
                          {d.slice(8, 10)}
                        </span>
                      </div>
                    </th>
                  );
                })}
                <th className="py-3 px-4 text-right font-medium w-28">Semana</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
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

                const completedFg = getContrastForeground(habit.color);

                return (
                  <tr
                    key={habit.id}
                    className="hover:bg-[var(--surface-subtle)]/60 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onEditHabit(habit)}
                        className="flex items-center gap-2.5 text-left group cursor-pointer rounded-lg"
                      >
                        <span
                          aria-hidden="true"
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0"
                          style={{ backgroundColor: `${habit.color}22` }}
                        >
                          {habit.icon}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent-text)] truncate max-w-[165px]">
                            {habit.name}
                          </div>
                          {stats && (
                            <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] tabular-nums">
                              <span className="inline-flex items-center gap-0.5 text-[var(--warning-text)]">
                                <Flame className="w-3 h-3" aria-hidden="true" />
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

                      const statusDesc =
                        entry?.status === 'skipped'
                          ? 'Pulado'
                          : entry?.status === 'completed'
                            ? 'Concluído'
                            : entry?.status === 'partial'
                              ? 'Parcial'
                              : entry?.status === 'failed' || unloggedFailure
                                ? 'Falha'
                                : scheduled
                                  ? 'Pendente'
                                  : 'Folga agendada';

                      return (
                        <td key={d} className="py-2.5 px-1.5 text-center">
                          <button
                            type="button"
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
                            aria-pressed={entry?.status === 'completed'}
                            aria-label={`${habit.name} em ${formatDateShort(d)}: ${statusDesc}`}
                            className={`w-11 h-11 rounded-xl mx-auto flex items-center justify-center transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                              entry?.status === 'skipped'
                                ? 'skip-pattern border border-[var(--border-strong)] text-[var(--text-secondary)]'
                                : entry?.status === 'completed'
                                  ? 'shadow-xs'
                                  : entry?.status === 'partial'
                                    ? 'border-2 text-xs font-bold'
                                    : entry?.status === 'failed'
                                      ? 'bg-rose-600/90 text-white'
                                      : unloggedFailure
                                        ? 'bg-rose-500/15 dark:bg-rose-500/20 border border-rose-500/40 text-[var(--danger-text)] hover:bg-rose-500/25'
                                        : scheduled
                                          ? 'bg-[var(--surface-subtle)] hover:bg-[var(--surface-muted)] text-[var(--text-muted)]'
                                          : 'bg-[var(--surface-subtle)]/40 border border-dashed border-[var(--border-subtle)] text-[var(--text-muted)]'
                            }`}
                            style={
                              entry?.status === 'completed'
                                ? { backgroundColor: habit.color, color: completedFg }
                                : entry?.status === 'partial'
                                  ? {
                                      borderColor: habit.color,
                                      color: 'var(--text-primary)',
                                      backgroundColor: `${habit.color}24`,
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
                              <FastForward className="w-4 h-4" aria-hidden="true" />
                            ) : entry?.status === 'completed' ? (
                              <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                            ) : entry?.status === 'partial' ? (
                              <span className="tabular-nums">
                                {habit.goalValue
                                  ? `${Math.round(((entry.value ?? 0) / habit.goalValue) * 100)}%`
                                  : '•'}
                              </span>
                            ) : entry?.status === 'failed' || unloggedFailure ? (
                              <X className="w-4 h-4" aria-hidden="true" />
                            ) : null}
                          </button>
                        </td>
                      );
                    })}

                    <td className="py-3 px-4 text-right">
                      <span className="text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                        {weekDone}/{weekExpected}
                      </span>
                      <div className="w-16 h-1.5 rounded-full bg-[var(--surface-muted)] ml-auto mt-1 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-[width]"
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
              <tr className="bg-[var(--surface-subtle)]/70 font-medium text-xs">
                <td className="py-3 px-4 text-[var(--text-muted)]">
                  Resumo diário
                </td>
                {weekDates.map((d) => {
                  const info = computeDailyIntensity(d, activeHabits, entryMap);
                  const pct = Math.round(info.ratio * 100);
                  return (
                    <td key={d} className="py-3 px-1.5 text-center tabular-nums">
                      <span
                        className={`text-xs font-semibold ${
                          pct >= 80
                            ? 'text-[var(--accent-text)]'
                            : pct > 0
                              ? 'text-[var(--text-secondary)]'
                              : 'text-[var(--text-muted)]'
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
