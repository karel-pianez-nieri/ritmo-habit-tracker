import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  GitCompareArrows,
  HeartPulse,
  MessageSquare,
  Pencil,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  SIGNAL_GROUP_LABELS,
  type Habit,
  type HabitEntry,
  type SignalGroup,
  type SignalLog,
  type WellnessSignal,
} from '../types/habit';
import {
  addDays,
  formatDateLong,
  formatDateShort,
  getDateRange,
  getWeekday,
  MONTH_SHORT,
  parseDate,
} from '../utils/dates';
import {
  buildSignalLogMap,
  computeSignalStats,
  computeWellnessHabitCorrelations,
  getSignalLog,
} from '../utils/wellnessEngine';
import { getContrastForeground } from '../utils/colors';
import {
  saveSignalNote,
  seedDefaultSignals,
  toggleSignalDate,
} from '../db/actions';
import { useToday } from '../hooks/useToday';
import { CalendarHeatmapGrid, type HeatmapCellData } from './ui/CalendarHeatmapGrid';

interface WellnessViewProps {
  signals: WellnessSignal[];
  signalLogs: SignalLog[];
  habits: Habit[];
  entries: HabitEntry[];
  onNewSignal: () => void;
  onEditSignal: (signal: WellnessSignal) => void;
}

export const WellnessView: React.FC<WellnessViewProps> = ({
  signals,
  signalLogs,
  habits,
  entries,
  onNewSignal,
  onEditSignal,
}) => {
  const today = useToday();
  const [selectedDate, setSelectedDate] = useState(today);
  const [groupFilter, setGroupFilter] = useState<SignalGroup | 'all'>('all');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  // Cross-analysis controls
  const [lagDays, setLagDays] = useState<0 | 1>(0);
  const [perspective, setPerspective] = useState<'habit_to_signal' | 'signal_to_habit'>(
    'habit_to_signal'
  );
  const [filterSignalId, setFilterSignalId] = useState<string>('all');
  const [filterHabitId, setFilterHabitId] = useState<string>('all');

  // History strip focus
  const [historySignalId, setHistorySignalId] = useState<string>('');

  const logMap = useMemo(() => buildSignalLogMap(signalLogs), [signalLogs]);
  const activeSignals = useMemo(
    () => signals.filter((s) => !s.archived).sort((a, b) => a.order - b.order),
    [signals]
  );
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived).sort((a, b) => a.order - b.order),
    [habits]
  );

  const visibleSignals = useMemo(
    () =>
      activeSignals.filter((s) => (groupFilter === 'all' ? true : s.group === groupFilter)),
    [activeSignals, groupFilter]
  );

  const markedTodayCount = useMemo(() => {
    let count = 0;
    for (const s of activeSignals) {
      if (getSignalLog(logMap, s.id, selectedDate)) count++;
    }
    return count;
  }, [activeSignals, logMap, selectedDate]);

  // Signal frequency stats
  const statsMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeSignalStats>>();
    for (const s of activeSignals) {
      map.set(s.id, computeSignalStats(s, signalLogs, today));
    }
    return map;
  }, [activeSignals, signalLogs, today]);

  // Cross-correlations between Signals and Habits (last 365 days)
  const correlations = useMemo(() => {
    const all = computeWellnessHabitCorrelations(signals, signalLogs, habits, entries, {
      lagDays,
      windowDays: 365,
      referenceDate: today,
      minLift: 10,
    });
    return all
      .filter((c) => (filterSignalId === 'all' ? true : c.signalId === filterSignalId))
      .filter((c) => (filterHabitId === 'all' ? true : c.habitId === filterHabitId))
      .slice(0, 8);
  }, [signals, signalLogs, habits, entries, lagDays, today, filterSignalId, filterHabitId]);

  const focusedHistorySignal = useMemo(
    () =>
      activeSignals.find((s) => s.id === historySignalId) ?? activeSignals[0] ?? null,
    [activeSignals, historySignalId]
  );

  // Rolling 365-day GitHub-style week columns (Sunday -> Saturday)
  const { historyWeeks, historyMonthByWeek, window365Start } = useMemo(() => {
    const start365 = addDays(today, -364);
    const firstDow = getWeekday(start365);
    const gridStart = addDays(start365, -firstDow);
    const allDates = getDateRange(gridStart, today);
    while (allDates.length % 7 !== 0) {
      allDates.push(addDays(allDates[allDates.length - 1], 1));
    }

    const weekCols: string[][] = [];
    for (let i = 0; i < allDates.length; i += 7) {
      weekCols.push(allDates.slice(i, i + 7));
    }

    const monthLabels = new Map<number, string>();
    let lastMonthKey = '';
    weekCols.forEach((col, idx) => {
      const validDay = col.find((d) => d >= start365 && d <= today);
      if (validDay) {
        const key = validDay.slice(0, 7);
        if (key !== lastMonthKey) {
          monthLabels.set(idx, MONTH_SHORT[parseDate(validDay).getMonth()]);
          lastMonthKey = key;
        }
      }
    });

    return {
      historyWeeks: weekCols,
      historyMonthByWeek: monthLabels,
      window365Start: start365,
    };
  }, [today]);

  const historyCellWeeks = useMemo<HeatmapCellData[][]>(() => {
    if (!focusedHistorySignal) return [];
    return historyWeeks.map((week) =>
      week.map((d): HeatmapCellData => {
        const outOfWindow = d < window365Start || d > today;
        if (outOfWindow) {
          return {
            date: d,
            hidden: true,
            className: '',
            label: '',
          };
        }
        const log = getSignalLog(logMap, focusedHistorySignal.id, d);
        const label = log
          ? `Teve ${focusedHistorySignal.icon} ${focusedHistorySignal.name}`
          : 'Não teve';
        return {
          date: d,
          isHighlighted: d === selectedDate || d === today,
          className: log
            ? 'border border-black/5 dark:border-white/10'
            : 'bg-zinc-200/80 dark:bg-zinc-800/80',
          style: log ? { backgroundColor: focusedHistorySignal.color } : undefined,
          label,
          sublabel: log?.note ? `"${log.note}"` : undefined,
        };
      })
    );
  }, [historyWeeks, window365Start, today, focusedHistorySignal, logMap, selectedDate]);

  if (activeSignals.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[var(--danger-soft)] text-[var(--danger-text)] flex items-center justify-center mx-auto mb-5">
          <HeartPulse className="w-8 h-8" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight mb-2">
          Bem-estar & Sintomas
        </h1>
        <p className="text-[var(--text-muted)] max-w-md mx-auto mb-8 text-sm leading-relaxed">
          Marque rapidamente dores físicas, sintomas ou estados de energia/humor (marcação binária: marcou = teve, não marcou = não teve) e descubra como seus hábitos se cruzam com eles.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => seedDefaultSignals()}
            className="inline-flex items-center gap-2 px-5 min-h-11 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-medium text-sm transition-colors cursor-pointer shadow-sm"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            Criar sinais sugeridos
          </button>
          <button
            type="button"
            onClick={onNewSignal}
            className="inline-flex items-center gap-2 px-5 min-h-11 rounded-xl bg-[var(--surface-muted)] hover:opacity-90 text-[var(--text-primary)] font-medium text-sm transition-opacity cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Criar personalizado
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Date & Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
          <div
            role="group"
            aria-label="Navegação de data"
            className="flex items-center gap-1 bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-1"
          >
            <button
              type="button"
              onClick={() => setSelectedDate(addDays(selectedDate, -1))}
              className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              aria-label="Dia anterior"
              title="Dia anterior"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              aria-pressed={selectedDate === today}
              className={`px-3 min-h-10 sm:min-h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                selectedDate === today
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(addDays(selectedDate, 1))}
              disabled={selectedDate >= today}
              className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-subtle)] transition-colors disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              aria-label="Próximo dia"
              title="Próximo dia"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight">
              Bem-estar & Sintomas
            </h1>
            <p className="text-xs text-[var(--text-muted)] capitalize">
              {formatDateLong(selectedDate)} • {markedTodayCount} marcado
              {markedTodayCount !== 1 ? 's' : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onNewSignal}
          className="inline-flex items-center gap-1.5 px-3.5 min-h-10 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Novo sinal
        </button>
      </div>

      {/* SECTION 1: Binary Daily Check-in */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Filtrar por grupo" className="flex flex-wrap items-center gap-1.5">
            {(['all', 'physical', 'mental', 'energy'] as const).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={groupFilter === g}
                onClick={() => setGroupFilter(g)}
                className={`px-3 min-h-9 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  groupFilter === g
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-[var(--surface-card)] text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {g === 'all'
                  ? 'Todos'
                  : `${SIGNAL_GROUP_LABELS[g].emoji} ${SIGNAL_GROUP_LABELS[g].label}`}
              </button>
            ))}
          </div>

          <span className="text-xs text-[var(--text-muted)]">
            Marque apenas o que aconteceu neste dia
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {visibleSignals.map((signal) => {
            const log = getSignalLog(logMap, signal.id, selectedDate);
            const isMarked = Boolean(log);
            const stats = statsMap.get(signal.id);
            const checkFg = getContrastForeground(signal.color);

            return (
              <div
                key={signal.id}
                className={`group rounded-2xl border transition-colors p-3.5 ${
                  isMarked
                    ? 'bg-[var(--surface-card)] shadow-xs'
                    : 'bg-[var(--surface-card)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                }`}
                style={
                  isMarked
                    ? {
                        borderColor: signal.color,
                        backgroundColor: `${signal.color}12`,
                      }
                    : undefined
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    aria-pressed={isMarked}
                    onClick={() => toggleSignalDate(signal.id, selectedDate, log)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer rounded-xl"
                  >
                    <div
                      aria-hidden="true"
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        isMarked
                          ? 'shadow-xs'
                          : 'bg-[var(--surface-subtle)] text-base'
                      }`}
                      style={
                        isMarked
                          ? { backgroundColor: signal.color, color: checkFg }
                          : undefined
                      }
                    >
                      {isMarked ? (
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      ) : (
                        <span>{signal.icon}</span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {isMarked ? `${signal.icon} ${signal.name}` : signal.name}
                      </div>
                      <div className="text-xs text-[var(--text-muted)]">
                        {isMarked ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                            <span
                              className="w-2 h-2 rounded-full inline-block"
                              style={{ backgroundColor: signal.color }}
                              aria-hidden="true"
                            />
                            Registrado em {formatDateShort(selectedDate)}
                          </span>
                        ) : (
                          <span className="tabular-nums">
                            {stats ? `${stats.count30d}x nos últimos 30d` : 'Não marcado'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {isMarked && (
                      <button
                        type="button"
                        onClick={() => {
                          if (editingNoteId === signal.id) {
                            setEditingNoteId(null);
                          } else {
                            setEditingNoteId(signal.id);
                            setNoteDraft(log?.note ?? '');
                          }
                        }}
                        aria-label={`Observação de ${signal.name}`}
                        aria-expanded={editingNoteId === signal.id}
                        className={`min-w-9 min-h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                          log?.note
                            ? 'text-[var(--accent-text)] bg-[var(--accent-soft)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                        }`}
                        title="Adicionar observação"
                      >
                        <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEditSignal(signal)}
                      aria-label={`Editar ${signal.name}`}
                      className="min-w-9 min-h-9 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                      title="Editar sinal"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {isMarked && log?.note && editingNoteId !== signal.id && (
                  <p className="mt-2 text-xs text-[var(--text-muted)] italic pl-12 break-words">
                    📝 {log.note}
                  </p>
                )}

                {editingNoteId === signal.id && (
                  <div className="mt-2.5 pt-2.5 border-t border-[var(--border-subtle)] flex items-center gap-1.5">
                    <input
                      type="text"
                      value={noteDraft}
                      aria-label={`Nota para ${signal.name}`}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Nota opcional (ex: à tarde)..."
                      className="flex-1 min-w-0 px-2.5 py-2 rounded-lg text-xs bg-[var(--surface-subtle)]"
                      onKeyDown={async (e) => {
                        if (e.key === 'Enter') {
                          await saveSignalNote(signal.id, selectedDate, noteDraft, log);
                          setEditingNoteId(null);
                        } else if (e.key === 'Escape') {
                          setEditingNoteId(null);
                        }
                      }}
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await saveSignalNote(signal.id, selectedDate, noteDraft, log);
                        setEditingNoteId(null);
                      }}
                      className="px-3 min-h-9 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
                    >
                      Salvar
                    </button>
                    <button
                      type="button"
                      aria-label="Cancelar nota"
                      onClick={() => setEditingNoteId(null)}
                      className="min-w-9 min-h-9 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 2: Cross-Analysis (Sintomas × Hábitos) */}
      <section className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
              <GitCompareArrows className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">
                Cruzamento: Sintomas × Hábitos
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {lagDays === 0
                  ? 'Compara o hábito e o sinal registrados no mesmo dia'
                  : 'Compara o hábito no dia D com o sinal no dia seguinte (D+1)'}
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Janela temporal"
              className="flex items-center gap-1 bg-[var(--surface-subtle)] rounded-xl p-0.5 text-xs font-medium"
            >
              <button
                type="button"
                aria-pressed={lagDays === 0}
                onClick={() => setLagDays(0)}
                className={`px-2.5 min-h-9 rounded-lg transition-colors cursor-pointer ${
                  lagDays === 0
                    ? 'bg-[var(--surface-card)] shadow-xs text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Mesmo dia
              </button>
              <button
                type="button"
                aria-pressed={lagDays === 1}
                onClick={() => setLagDays(1)}
                className={`px-2.5 min-h-9 rounded-lg transition-colors cursor-pointer ${
                  lagDays === 1
                    ? 'bg-[var(--surface-card)] shadow-xs text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Dia seguinte (D+1)
              </button>
            </div>

            <div
              role="group"
              aria-label="Direção da análise"
              className="flex items-center gap-1 bg-[var(--surface-subtle)] rounded-xl p-0.5 text-xs font-medium"
            >
              <button
                type="button"
                aria-pressed={perspective === 'habit_to_signal'}
                onClick={() => setPerspective('habit_to_signal')}
                className={`px-2.5 min-h-9 rounded-lg transition-colors cursor-pointer ${
                  perspective === 'habit_to_signal'
                    ? 'bg-[var(--surface-card)] shadow-xs text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Hábito → Sinal
              </button>
              <button
                type="button"
                aria-pressed={perspective === 'signal_to_habit'}
                onClick={() => setPerspective('signal_to_habit')}
                className={`px-2.5 min-h-9 rounded-lg transition-colors cursor-pointer ${
                  perspective === 'signal_to_habit'
                    ? 'bg-[var(--surface-card)] shadow-xs text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                }`}
              >
                Sinal → Hábito
              </button>
            </div>
          </div>
        </div>

        {/* Signal & Habit Filter Dropdowns */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterSignalId}
            aria-label="Filtrar correlações por sinal"
            onChange={(e) => setFilterSignalId(e.target.value)}
            className="px-3 min-h-9 rounded-xl bg-[var(--surface-subtle)] text-xs font-medium text-[var(--text-secondary)]"
          >
            <option value="all">Todos os sinais</option>
            {activeSignals.map((s) => (
              <option key={s.id} value={s.id}>
                {s.icon} {s.name}
              </option>
            ))}
          </select>

          <select
            value={filterHabitId}
            aria-label="Filtrar correlações por hábito"
            onChange={(e) => setFilterHabitId(e.target.value)}
            className="px-3 min-h-9 rounded-xl bg-[var(--surface-subtle)] text-xs font-medium text-[var(--text-secondary)]"
          >
            <option value="all">Todos os hábitos</option>
            {activeHabits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.icon} {h.name}
              </option>
            ))}
          </select>
        </div>

        {/* Correlation Cards */}
        {correlations.length === 0 ? (
          <div className="p-6 rounded-xl bg-[var(--surface-subtle)] text-center text-xs text-[var(--text-muted)]">
            Ainda não há registros suficientes para encontrar padrões estatísticos com esses filtros (mínimo de alguns dias com e sem cada hábito/sinal). Continue marcando seus dias!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {correlations.map((c) => {
              const isHabitToSignal = perspective === 'habit_to_signal';
              const lift = isHabitToSignal ? c.signalLift : c.habitLift;
              const isBeneficial = isHabitToSignal
                ? c.signalPolarity === 'positive'
                  ? lift > 0
                  : lift < 0
                : lift > 0;

              const leftLabel = isHabitToSignal
                ? `Com ${c.habitIcon} ${c.habitName}`
                : `Com ${c.signalIcon} ${c.signalName}`;
              const rightLabel = isHabitToSignal
                ? `Sem ${c.habitIcon} ${c.habitName}`
                : `Sem ${c.signalIcon} ${c.signalName}`;
              const leftPct = isHabitToSignal
                ? c.signalRateWhenHabitDone
                : c.habitRateWhenSignalPresent;
              const rightPct = isHabitToSignal
                ? c.signalRateWhenHabitMissed
                : c.habitRateWhenSignalAbsent;

              return (
                <div
                  key={`${c.signalId}-${c.habitId}-${c.lagDays}`}
                  className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
                      {isHabitToSignal ? (
                        <>
                          Quando você cumpre{' '}
                          <strong>
                            {c.habitIcon} {c.habitName}
                          </strong>
                          ,{' '}
                          <strong>
                            {c.signalIcon} {c.signalName}
                          </strong>{' '}
                          {c.lagDays === 1 ? 'no dia seguinte ' : ''}ocorre em{' '}
                          <strong className="text-[var(--text-primary)] tabular-nums">
                            {c.signalRateWhenHabitDone}%
                          </strong>{' '}
                          dos dias (vs{' '}
                          <strong className="tabular-nums">{c.signalRateWhenHabitMissed}%</strong> quando não cumpre).
                        </>
                      ) : (
                        <>
                          Nos dias {c.lagDays === 1 ? 'anteriores a ' : 'com '}
                          <strong>
                            {c.signalIcon} {c.signalName}
                          </strong>
                          , você cumpre{' '}
                          <strong>
                            {c.habitIcon} {c.habitName}
                          </strong>{' '}
                          em{' '}
                          <strong className="text-[var(--text-primary)] tabular-nums">
                            {c.habitRateWhenSignalPresent}%
                          </strong>{' '}
                          dos dias (vs{' '}
                          <strong className="tabular-nums">{c.habitRateWhenSignalAbsent}%</strong> sem o sinal).
                        </>
                      )}
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-semibold shrink-0 tabular-nums ${
                        isBeneficial
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'bg-[var(--danger-soft)] text-[var(--danger-text)]'
                      }`}
                    >
                      {lift > 0 ? '+' : ''}
                      {lift} pp
                    </span>
                  </div>

                  {/* Mini comparison bars */}
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-28 sm:w-36 truncate text-[var(--text-muted)]">
                        {leftLabel}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${leftPct}%`,
                            backgroundColor: isHabitToSignal ? c.signalColor : c.habitColor,
                          }}
                        />
                      </div>
                      <span className="w-9 text-right font-semibold tabular-nums">{leftPct}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-28 sm:w-36 truncate text-[var(--text-muted)]">
                        {rightLabel}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-zinc-500"
                          style={{ width: `${rightPct}%` }}
                        />
                      </div>
                      <span className="w-9 text-right font-semibold tabular-nums">{rightPct}%</span>
                    </div>
                  </div>

                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {c.sampleSize} dias analisados • {c.signalOccurrences} ocorrências de{' '}
                    {c.signalName}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 3: Frequency & 365-Day Heatmap (using shared CalendarHeatmapGrid) */}
      {focusedHistorySignal && (
        <section className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Histórico dos últimos 365 dias</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Toque em qualquer quadrado para abrir aquele dia e ajustar a marcação
              </p>
            </div>
            <select
              value={focusedHistorySignal.id}
              aria-label="Selecionar sinal para histórico de 365 dias"
              onChange={(e) => setHistorySignalId(e.target.value)}
              className="px-3 min-h-9 rounded-xl bg-[var(--surface-subtle)] text-xs font-medium"
            >
              {activeSignals.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.icon} {s.name} ({statsMap.get(s.id)?.count365d ?? 0}x em 365d)
                </option>
              ))}
            </select>
          </div>

          <CalendarHeatmapGrid
            weeks={historyCellWeeks}
            monthByWeek={historyMonthByWeek}
            onSelectDate={setSelectedDate}
            gridAriaLabel={`Histórico de 365 dias de ${focusedHistorySignal.name}`}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] pt-1">
            <div className="flex flex-wrap items-center gap-4 tabular-nums">
              <span>
                30d:{' '}
                <strong className="text-[var(--text-primary)]">
                  {statsMap.get(focusedHistorySignal.id)?.count30d ?? 0}x
                </strong>
              </span>
              <span>
                90d:{' '}
                <strong className="text-[var(--text-primary)]">
                  {statsMap.get(focusedHistorySignal.id)?.count90d ?? 0}x
                </strong>
              </span>
              <span>
                365d:{' '}
                <strong className="text-[var(--text-primary)]">
                  {statsMap.get(focusedHistorySignal.id)?.count365d ?? 0}x
                </strong>
              </span>
              <span>
                Última vez:{' '}
                <strong className="text-[var(--text-primary)]">
                  {statsMap.get(focusedHistorySignal.id)?.lastDate
                    ? formatDateShort(statsMap.get(focusedHistorySignal.id)!.lastDate!)
                    : 'Nunca'}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-[3px] inline-block"
                  style={{ backgroundColor: focusedHistorySignal.color }}
                />
                Teve
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-[3px] bg-zinc-200 dark:bg-zinc-800 inline-block" />
                Não teve
              </span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
