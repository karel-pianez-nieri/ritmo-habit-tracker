import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FastForward,
  X,
} from 'lucide-react';
import {
  SKIP_REASON_LABELS,
  type Habit,
  type HabitEntry,
} from '../types/habit';
import {
  formatDateLong,
  getCalendarGrid,
  getMonthDates,
  MONTH_FULL,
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

interface MonthlyViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  weekStartsOn: 0 | 1;
  onOpenSkip: (habit: Habit, dateStr: string) => void;
  onJumpToDay: (dateStr: string) => void;
}

export const MonthlyView: React.FC<MonthlyViewProps> = ({
  habits,
  entries,
  weekStartsOn,
  onOpenSkip,
  onJumpToDay,
}) => {
  const today = todayStr();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0..11
  const [selectedHabitId, setSelectedHabitId] = useState<string>('all');
  const [focusedDate, setFocusedDate] = useState<string>(today);

  const entryMap = useMemo(() => buildEntryMap(entries), [entries]);
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived).sort((a, b) => a.order - b.order),
    [habits]
  );

  const selectedHabit = useMemo(
    () => habits.find((h) => h.id === selectedHabitId) ?? null,
    [habits, selectedHabitId]
  );

  const grid = useMemo(
    () => getCalendarGrid(year, month, weekStartsOn),
    [year, month, weekStartsOn]
  );
  const monthDates = useMemo(() => getMonthDates(year, month), [year, month]);

  const weekdayHeaders = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => WEEKDAY_SHORT[(weekStartsOn + i) % 7]);
  }, [weekStartsOn]);

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  // Monthly KPI summary
  const monthSummary = useMemo(() => {
    let completed = 0;
    let skipped = 0;
    let expected = 0;
    let totalQuantity = 0;

    for (const d of monthDates) {
      if (d > today) continue;
      if (selectedHabit) {
        const e = getEntry(entryMap, selectedHabit.id, d);
        if (e?.value) totalQuantity += e.value;
        if (e?.status === 'skipped') {
          skipped++;
          continue;
        }
        if (e?.status === 'completed') {
          completed++;
          expected++;
        } else if (
          (selectedHabit.frequencyType === 'daily' ||
            selectedHabit.frequencyType === 'specific_days' ||
            selectedHabit.frequencyType === 'interval') &&
          isHabitScheduledOnDate(selectedHabit, d)
        ) {
          expected++;
        }
      } else {
        const info = computeDailyIntensity(d, activeHabits, entryMap);
        completed += info.completed;
        skipped += info.skipped;
        expected += info.scheduled;
      }
    }

    if (selectedHabit?.frequencyType === 'monthly_target') {
      expected = selectedHabit.targetCount ?? 4;
    } else if (selectedHabit?.frequencyType === 'weekly_target') {
      expected = Math.round((monthDates.filter((d) => d <= today).length / 7) * (selectedHabit.targetCount ?? 3));
    }

    const rate = expected > 0 ? Math.min(100, Math.round((completed / expected) * 100)) : 0;
    return { completed, skipped, expected, rate, totalQuantity };
  }, [monthDates, today, selectedHabit, activeHabits, entryMap]);

  const handleIndividualCellClick = async (dateStr: string) => {
    if (!selectedHabit || dateStr > today) return;
    const entry = getEntry(entryMap, selectedHabit.id, dateStr);
    if (entry?.status === 'skipped') {
      await unskipHabitDate(selectedHabit.id, dateStr);
      return;
    }
    if (selectedHabit.type === 'quantitative') {
      const nextVal = entry?.status === 'completed' ? 0 : (selectedHabit.goalValue ?? 1);
      await updateHabitValue(selectedHabit, dateStr, nextVal, entry?.note);
    } else if (selectedHabit.type === 'negative' && (selectedHabit.goalValue ?? 0) > 0) {
      const limit = selectedHabit.goalValue ?? 0;
      if (!entry) await updateHabitValue(selectedHabit, dateStr, 0);
      else if (entry.status === 'completed')
        await updateHabitValue(selectedHabit, dateStr, limit + (selectedHabit.stepValue ?? 15));
      else await unskipHabitDate(selectedHabit.id, dateStr);
    } else {
      await toggleBinaryOrNegativeHabit(selectedHabit, dateStr, entry);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800/80 rounded-xl p-1">
            <button
              onClick={prevMonth}
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                setYear(now.getFullYear());
                setMonth(now.getMonth());
              }}
              className="px-2.5 py-1 rounded-lg text-xs font-medium hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
            >
              Hoje
            </button>
            <button
              onClick={nextMonth}
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              {MONTH_FULL[month]} {year}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Visão mensal detalhada
            </p>
          </div>
        </div>

        <select
          value={selectedHabitId}
          onChange={(e) => setSelectedHabitId(e.target.value)}
          className="px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-zinc-100 dark:bg-zinc-800 border border-transparent focus:border-emerald-500 focus:outline-none"
        >
          <option value="all">📊 Visão Geral (Todos os hábitos)</option>
          {habits.map((h) => (
            <option key={h.id} value={h.id}>
              {h.icon} {h.name} {h.archived ? '(Arquivado)' : ''}
            </option>
          ))}
        </select>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-3.5">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Consistência</div>
          <div className="text-2xl font-semibold mt-0.5 text-emerald-600 dark:text-emerald-400">
            {monthSummary.rate}%
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-3.5">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Concluídos</div>
          <div className="text-2xl font-semibold mt-0.5 text-zinc-900 dark:text-zinc-100">
            {monthSummary.completed}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-3.5">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Pulos protegidos</div>
          <div className="text-2xl font-semibold mt-0.5 text-zinc-600 dark:text-zinc-300">
            {monthSummary.skipped}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-3.5">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            {selectedHabit?.unit ? `Total (${selectedHabit.unit})` : 'Esperados (líq.)'}
          </div>
          <div className="text-2xl font-semibold mt-0.5">
            {selectedHabit?.unit
              ? monthSummary.totalQuantity.toLocaleString('pt-BR')
              : monthSummary.expected}
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
        <div className="grid grid-cols-7 gap-2 mb-2">
          {weekdayHeaders.map((w) => (
            <div
              key={w}
              className="text-center text-xs font-medium text-zinc-400 dark:text-zinc-500 py-1"
            >
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {grid.map((dateStr, idx) => {
            if (!dateStr) {
              return <div key={`empty-${idx}`} className="aspect-square" />;
            }

            const dayNum = Number(dateStr.slice(8, 10));
            const isToday = dateStr === today;
            const isFuture = dateStr > today;
            const isFocused = dateStr === focusedDate;

            if (selectedHabit) {
              const entry = getEntry(entryMap, selectedHabit.id, dateStr);
              const scheduled = isHabitScheduledOnDate(selectedHabit, dateStr);
              const isSkipped = entry?.status === 'skipped';
              const isCompleted = entry?.status === 'completed';
              const isPartial = entry?.status === 'partial';
              const isExplicitFailed = entry?.status === 'failed';
              const isUnloggedFailure =
                !entry && isImplicitFailure(selectedHabit, dateStr, entry, today);

              return (
                <button
                  key={dateStr}
                  onClick={() => {
                    setFocusedDate(dateStr);
                    handleIndividualCellClick(dateStr);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (!isFuture) onOpenSkip(selectedHabit, dateStr);
                  }}
                  disabled={isFuture}
                  className={`aspect-square rounded-xl p-1.5 flex flex-col items-center justify-between border transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                    isSkipped
                      ? 'skip-pattern border-zinc-400/80 dark:border-zinc-500/80 text-zinc-600 dark:text-zinc-300'
                      : isCompleted
                        ? 'text-white border-transparent shadow-xs'
                        : isExplicitFailed
                          ? 'bg-rose-500/80 text-white border-transparent'
                          : isUnloggedFailure
                            ? 'bg-rose-500/15 dark:bg-rose-500/20 border-rose-400/50 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25'
                            : isPartial
                              ? 'border-2'
                              : scheduled
                                ? 'bg-zinc-50 dark:bg-zinc-800/60 border-zinc-200/70 dark:border-zinc-800 hover:border-zinc-400'
                                : 'bg-zinc-50/40 dark:bg-zinc-900 border-dashed border-zinc-200/50 dark:border-zinc-800/60 text-zinc-400'
                  } ${isToday ? 'ring-2 ring-emerald-500 ring-offset-1 dark:ring-offset-zinc-950' : ''}`}
                  style={
                    isCompleted
                      ? { backgroundColor: selectedHabit.color }
                      : isPartial
                        ? {
                            borderColor: selectedHabit.color,
                            backgroundColor: `${selectedHabit.color}18`,
                          }
                        : undefined
                  }
                  title={
                    isSkipped
                      ? `Pulado: ${SKIP_REASON_LABELS[entry.skipReason ?? 'other'].label}${entry.note ? ` — ${entry.note}` : ''}`
                      : isUnloggedFailure
                        ? 'Falha (não registrado sem justificativa) — clique para corrigir ou clique direito para pular'
                        : undefined
                  }
                >
                  <span className="text-[11px] font-semibold self-start">{dayNum}</span>
                  <div className="my-auto">
                    {isSkipped ? (
                      <FastForward className="w-4 h-4" />
                    ) : isCompleted ? (
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    ) : isExplicitFailed || isUnloggedFailure ? (
                      <X className="w-4 h-4" />
                    ) : isPartial && entry?.value ? (
                      <span className="text-[10px] font-bold">{entry.value}</span>
                    ) : null}
                  </div>
                </button>
              );
            }

            // Global mode cell
            const info = computeDailyIntensity(dateStr, activeHabits, entryMap);
            const pct = Math.round(info.ratio * 100);
            const isGlobalFailure = !isFuture && dateStr < today && info.scheduled > 0 && info.ratio === 0;

            return (
              <button
                key={dateStr}
                onClick={() => setFocusedDate(dateStr)}
                className={`aspect-square rounded-xl p-1.5 sm:p-2 flex flex-col justify-between border transition text-left cursor-pointer ${
                  isFocused
                    ? 'border-emerald-500 bg-emerald-50/60 dark:bg-emerald-950/30'
                    : info.scheduled === 0 && info.skipped > 0
                      ? 'skip-pattern border-zinc-400/70'
                      : isGlobalFailure
                        ? 'bg-rose-500/10 dark:bg-rose-500/15 border-rose-400/40 hover:border-rose-400'
                        : 'border-zinc-200/70 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 hover:border-zinc-300 dark:hover:border-zinc-700'
                } ${isToday ? 'ring-2 ring-emerald-500/70' : ''} ${isFuture ? 'opacity-40' : ''}`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-semibold">{dayNum}</span>
                  {info.skipped > 0 && (
                    <span
                      className="w-2 h-2 rounded-full bg-zinc-400 dark:bg-zinc-500"
                      title={`${info.skipped} pulado(s)`}
                    />
                  )}
                </div>

                {!isFuture && info.scheduled > 0 && (
                  <div className="w-full space-y-1">
                    <div
                      className={`text-[10px] font-medium hidden sm:block ${
                        isGlobalFailure
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {isGlobalFailure ? 'Falha (0)' : `${info.completed}/${info.scheduled}`}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isGlobalFailure
                            ? 'bg-rose-500/70'
                            : pct >= 95
                              ? 'bg-emerald-600 dark:bg-emerald-400'
                              : pct >= 50
                                ? 'bg-emerald-400 dark:bg-emerald-500'
                                : 'bg-emerald-300 dark:bg-emerald-700'
                        }`}
                        style={{ width: `${isGlobalFailure ? 100 : pct}%` }}
                      />
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Quick Detail Panel (in global mode) */}
      {!selectedHabit && focusedDate && (
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold capitalize">
              {formatDateLong(focusedDate)}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {(() => {
                const info = computeDailyIntensity(focusedDate, activeHabits, entryMap);
                return `${info.completed} de ${info.scheduled} concluídos${
                  info.skipped > 0 ? ` • ${info.skipped} pulado(s) protegido(s)` : ''
                }`;
              })()}
            </p>
          </div>
          <button
            onClick={() => onJumpToDay(focusedDate)}
            className="px-3.5 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:opacity-90 transition cursor-pointer shrink-0"
          >
            Abrir este dia na visão Hoje →
          </button>
        </div>
      )}
    </div>
  );
};
