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

interface MonthlyViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  entryMap?: Map<string, HabitEntry>;
  weekStartsOn: 0 | 1;
  onOpenSkip: (habit: Habit, dateStr: string) => void;
  onJumpToDay: (dateStr: string) => void;
}

export const MonthlyView: React.FC<MonthlyViewProps> = ({
  habits,
  entries,
  entryMap: providedEntryMap,
  weekStartsOn,
  onOpenSkip,
  onJumpToDay,
}) => {
  const today = useToday();
  const [nowYear, nowMonth] = useMemo(() => {
    const [y, m] = today.split('-').map(Number);
    return [y, m - 1];
  }, [today]);

  const [year, setYear] = useState(nowYear);
  const [month, setMonth] = useState(nowMonth); // 0..11
  const [selectedHabitId, setSelectedHabitId] = useState<string>('all');
  const [focusedDate, setFocusedDate] = useState<string>(today);
  const [skipMode, setSkipMode] = useState(false);

  const entryMap = useMemo(
    () => providedEntryMap ?? buildEntryMap(entries),
    [providedEntryMap, entries]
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

  // Monthly KPI summary (respects archivedAt consistently with AnnualView)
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
        const info = computeDailyIntensity(d, habits, entryMap);
        completed += info.completed;
        skipped += info.skipped;
        expected += info.scheduled;
      }
    }

    if (selectedHabit?.frequencyType === 'monthly_target') {
      expected = selectedHabit.targetCount ?? 4;
    } else if (selectedHabit?.frequencyType === 'weekly_target') {
      expected = Math.round(
        (monthDates.filter((d) => d <= today).length / 7) * (selectedHabit.targetCount ?? 3)
      );
    }

    const rate = expected > 0 ? Math.min(100, Math.round((completed / expected) * 100)) : 0;
    return { completed, skipped, expected, rate, totalQuantity };
  }, [monthDates, today, selectedHabit, habits, entryMap]);

  const handleIndividualCellClick = async (dateStr: string, e?: React.MouseEvent) => {
    if (!selectedHabit || dateStr > today) return;
    const entry = getEntry(entryMap, selectedHabit.id, dateStr);

    if (e?.shiftKey || skipMode) {
      if (entry?.status === 'skipped') {
        await unskipHabitDate(selectedHabit.id, dateStr);
      } else {
        onOpenSkip(selectedHabit, dateStr);
      }
      return;
    }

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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4">
        <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
          <div
            role="group"
            aria-label="Navegação de mês"
            className="flex items-center gap-1 bg-[var(--surface-subtle)] rounded-xl p-1"
          >
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Mês anterior"
              className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-card)] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                setYear(nowYear);
                setMonth(nowMonth);
              }}
              className="px-3 min-h-10 sm:min-h-8 rounded-lg text-xs font-medium hover:bg-[var(--surface-card)] transition-colors cursor-pointer"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Próximo mês"
              className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-card)] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">
              {MONTH_FULL[month]} {year}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Visão mensal detalhada
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedHabit && (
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
          )}
          <select
            value={selectedHabitId}
            aria-label="Selecionar hábito para visão mensal"
            onChange={(e) => {
              setSelectedHabitId(e.target.value);
              if (e.target.value === 'all') setSkipMode(false);
            }}
            className="px-3 min-h-10 rounded-xl text-xs sm:text-sm font-medium bg-[var(--surface-subtle)] border border-[var(--border-subtle)]"
          >
            <option value="all">📊 Visão Geral (Todos os hábitos)</option>
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.icon} {h.name} {h.archived ? '(Arquivado)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-3.5">
          <div className="text-xs text-[var(--text-muted)]">Consistência</div>
          <div className="text-2xl font-semibold mt-0.5 text-[var(--accent-text)] tabular-nums">
            {monthSummary.rate}%
          </div>
        </div>
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-3.5">
          <div className="text-xs text-[var(--text-muted)]">Concluídos</div>
          <div className="text-2xl font-semibold mt-0.5 text-[var(--text-primary)] tabular-nums">
            {monthSummary.completed}
          </div>
        </div>
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-3.5">
          <div className="text-xs text-[var(--text-muted)]">Pulos protegidos</div>
          <div className="text-2xl font-semibold mt-0.5 text-[var(--text-secondary)] tabular-nums">
            {monthSummary.skipped}
          </div>
        </div>
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-3.5">
          <div className="text-xs text-[var(--text-muted)]">
            {selectedHabit?.unit ? `Total (${selectedHabit.unit})` : 'Esperados (líq.)'}
          </div>
          <div className="text-2xl font-semibold mt-0.5 tabular-nums">
            {selectedHabit?.unit
              ? monthSummary.totalQuantity.toLocaleString('pt-BR')
              : monthSummary.expected}
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-3.5 sm:p-4">
        <div className="grid grid-cols-7 gap-2 mb-2">
          {weekdayHeaders.map((w) => (
            <div
              key={w}
              className="text-center text-xs font-medium text-[var(--text-muted)] py-1"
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
              const completedFg = getContrastForeground(selectedHabit.color);

              const dayState = isSkipped
                ? 'Pulado'
                : isCompleted
                  ? 'Concluído'
                  : isExplicitFailed || isUnloggedFailure
                    ? 'Falha'
                    : isPartial
                      ? 'Parcial'
                      : isFuture
                        ? 'Futuro'
                        : scheduled
                          ? 'Pendente'
                          : 'Folga';

              return (
                <button
                  key={dateStr}
                  type="button"
                  onClick={(e) => {
                    setFocusedDate(dateStr);
                    handleIndividualCellClick(dateStr, e);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    if (!isFuture) onOpenSkip(selectedHabit, dateStr);
                  }}
                  disabled={isFuture}
                  aria-pressed={isCompleted}
                  aria-label={`${formatDateLong(dateStr)}: ${dayState}`}
                  className={`aspect-square min-h-[42px] rounded-xl p-1.5 flex flex-col items-center justify-between border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                    isSkipped
                      ? 'skip-pattern border-[var(--border-strong)] text-[var(--text-secondary)]'
                      : isCompleted
                        ? 'border-transparent shadow-xs'
                        : isExplicitFailed
                          ? 'bg-rose-600/90 text-white border-transparent'
                          : isUnloggedFailure
                            ? 'bg-rose-500/15 dark:bg-rose-500/20 border-rose-500/50 text-[var(--danger-text)] hover:bg-rose-500/25'
                            : isPartial
                              ? 'border-2'
                              : scheduled
                                ? 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                                : 'bg-[var(--surface-subtle)]/40 border-dashed border-[var(--border-subtle)] text-[var(--text-muted)]'
                  } ${isToday ? 'ring-2 ring-emerald-600 dark:ring-emerald-400 ring-offset-1 dark:ring-offset-zinc-950' : ''}`}
                  style={
                    isCompleted
                      ? { backgroundColor: selectedHabit.color, color: completedFg }
                      : isPartial
                        ? {
                            borderColor: selectedHabit.color,
                            backgroundColor: `${selectedHabit.color}22`,
                          }
                        : undefined
                  }
                  title={
                    isSkipped
                      ? `Pulado: ${SKIP_REASON_LABELS[entry.skipReason ?? 'other'].label}${entry.note ? ` — ${entry.note}` : ''}`
                      : isUnloggedFailure
                        ? 'Falha (não registrado sem justificativa) — toque para corrigir ou ative Pular dia'
                        : undefined
                  }
                >
                  <span className="text-xs font-semibold self-start tabular-nums">{dayNum}</span>
                  <div className="my-auto">
                    {isSkipped ? (
                      <FastForward className="w-4 h-4" aria-hidden="true" />
                    ) : isCompleted ? (
                      <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                    ) : isExplicitFailed || isUnloggedFailure ? (
                      <X className="w-4 h-4" aria-hidden="true" />
                    ) : isPartial && entry?.value ? (
                      <span className="text-[11px] font-bold tabular-nums">{entry.value}</span>
                    ) : null}
                  </div>
                </button>
              );
            }

            // Global mode cell
            const info = computeDailyIntensity(dateStr, habits, entryMap);
            const pct = Math.round(info.ratio * 100);
            const isGlobalFailure = !isFuture && dateStr < today && info.scheduled > 0 && info.ratio === 0;

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => setFocusedDate(dateStr)}
                aria-pressed={isFocused}
                aria-label={`${formatDateLong(dateStr)}: ${
                  isFuture
                    ? 'Futuro'
                    : info.scheduled === 0
                      ? 'Sem hábitos agendados'
                      : `${info.completed} de ${info.scheduled} concluídos`
                }`}
                className={`aspect-square min-h-[42px] rounded-xl p-1.5 sm:p-2 flex flex-col justify-between border transition-colors text-left cursor-pointer ${
                  isFocused
                    ? 'border-emerald-600 dark:border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/35'
                    : info.scheduled === 0 && info.skipped > 0
                      ? 'skip-pattern border-[var(--border-strong)]'
                      : isGlobalFailure
                        ? 'bg-rose-500/12 dark:bg-rose-500/15 border-rose-500/40 hover:border-rose-500'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-subtle)]/60 hover:border-[var(--border-strong)]'
                } ${isToday ? 'ring-2 ring-emerald-600/80 dark:ring-emerald-400/80' : ''} ${isFuture ? 'opacity-45' : ''}`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-xs font-semibold tabular-nums">{dayNum}</span>
                  {info.skipped > 0 && (
                    <span
                      className="w-2 h-2 rounded-full bg-zinc-500 dark:bg-zinc-400"
                      title={`${info.skipped} pulado(s)`}
                    />
                  )}
                </div>

                {!isFuture && info.scheduled > 0 && (
                  <div className="w-full space-y-1">
                    <div
                      className={`text-[11px] font-medium hidden sm:block tabular-nums ${
                        isGlobalFailure
                          ? 'text-[var(--danger-text)]'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {isGlobalFailure ? 'Falha (0)' : `${info.completed}/${info.scheduled}`}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isGlobalFailure
                            ? 'bg-rose-600/80 dark:bg-rose-500/75'
                            : pct >= 95
                              ? 'bg-emerald-700 dark:bg-emerald-400'
                              : pct >= 50
                                ? 'bg-emerald-500 dark:bg-emerald-500'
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
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold capitalize">
              {formatDateLong(focusedDate)}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {(() => {
                const info = computeDailyIntensity(focusedDate, habits, entryMap);
                return `${info.completed} de ${info.scheduled} concluídos${
                  info.skipped > 0 ? ` • ${info.skipped} pulado(s) protegido(s)` : ''
                }`;
              })()}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onJumpToDay(focusedDate)}
            className="px-4 min-h-10 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer shrink-0"
          >
            Abrir este dia na visão Hoje →
          </button>
        </div>
      )}
    </div>
  );
};
