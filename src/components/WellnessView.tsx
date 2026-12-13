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
  todayStr,
} from '../utils/dates';
import {
  buildSignalLogMap,
  computeSignalStats,
  computeWellnessHabitCorrelations,
  getSignalLog,
} from '../utils/wellnessEngine';
import {
  saveSignalNote,
  seedDefaultSignals,
  toggleSignalDate,
} from '../db/actions';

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
  const today = todayStr();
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

  // History strip focus & floating tooltip
  const [historySignalId, setHistorySignalId] = useState<string>('');
  const [tooltip, setTooltip] = useState<{
    date: string;
    label: string;
    note?: string;
    x: number;
    y: number;
  } | null>(null);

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

  if (activeSignals.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto mb-5">
          <HeartPulse className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-semibold tracking-tight mb-2">
          Bem-estar & Sintomas
        </h2>
        <p className="text-zinc-500 dark:text-zinc-400 max-w-md mx-auto mb-8 text-sm leading-relaxed">
          Marque rapidamente dores físicas, sintomas ou estados de energia/humor (marcação binária: marcou = teve, não marcou = não teve) e descubra como seus hábitos se cruzam com eles.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => seedDefaultSignals()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-sm transition cursor-pointer shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            Criar sinais sugeridos
          </button>
          <button
            onClick={onNewSignal}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-medium text-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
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
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl p-1">
            <button
              onClick={() => setSelectedDate(addDays(selectedDate, -1))}
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              title="Dia anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setSelectedDate(today)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                selectedDate === today
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Hoje
            </button>
            <button
              onClick={() => setSelectedDate(addDays(selectedDate, 1))}
              disabled={selectedDate >= today}
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
              title="Próximo dia"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight">
              Bem-estar & Sintomas
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 capitalize">
              {formatDateLong(selectedDate)} • {markedTodayCount} marcado
              {markedTodayCount !== 1 ? 's' : ''}
            </p>
          </div>
        </div>

        <button
          onClick={onNewSignal}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Novo sinal
        </button>
      </div>

      {/* SECTION 1: Binary Daily Check-in */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'physical', 'mental', 'energy'] as const).map((g) => (
              <button
                key={g}
                onClick={() => setGroupFilter(g)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  groupFilter === g
                    ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                    : 'bg-white dark:bg-zinc-900/70 text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                {g === 'all'
                  ? 'Todos'
                  : `${SIGNAL_GROUP_LABELS[g].emoji} ${SIGNAL_GROUP_LABELS[g].label}`}
              </button>
            ))}
          </div>

          <span className="text-[11px] text-zinc-400">
            Marque apenas o que aconteceu neste dia
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {visibleSignals.map((signal) => {
            const log = getSignalLog(logMap, signal.id, selectedDate);
            const isMarked = Boolean(log);
            const stats = statsMap.get(signal.id);

            return (
              <div
                key={signal.id}
                className={`group rounded-2xl border transition-all p-3.5 ${
                  isMarked
                    ? 'bg-white dark:bg-zinc-900 shadow-xs'
                    : 'bg-white/70 dark:bg-zinc-900/50 border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
                style={
                  isMarked
                    ? {
                        borderColor: signal.color,
                        backgroundColor: `${signal.color}0d`,
                      }
                    : undefined
                }
              >
                <div className="flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => toggleSignalDate(signal.id, selectedDate, log)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 transition ${
                        isMarked
                          ? 'text-white shadow-xs'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-base'
                      }`}
                      style={isMarked ? { backgroundColor: signal.color } : undefined}
                    >
                      {isMarked ? (
                        <Check className="w-4 h-4 stroke-[2.5]" />
                      ) : (
                        <span>{signal.icon}</span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {isMarked ? `${signal.icon} ${signal.name}` : signal.name}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {isMarked ? (
                          <span style={{ color: signal.color }} className="font-medium">
                            Registrado em {formatDateShort(selectedDate)}
                          </span>
                        ) : (
                          <span>
                            {stats ? `${stats.count30d}x nos últimos 30d` : 'Não marcado'}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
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
                        className={`p-1.5 rounded-lg transition cursor-pointer ${
                          log?.note
                            ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                            : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                        }`}
                        title="Adicionar observação"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEditSignal(signal)}
                      className="p-1.5 rounded-lg text-zinc-300 dark:text-zinc-700 group-hover:text-zinc-500 dark:group-hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                      title="Editar sinal"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isMarked && log?.note && editingNoteId !== signal.id && (
                  <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400 italic pl-12">
                    📝 {log.note}
                  </p>
                )}

                {editingNoteId === signal.id && (
                  <div className="mt-2.5 pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800 flex items-center gap-1.5">
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Nota opcional (ex: à tarde)..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-zinc-100 dark:bg-zinc-800 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      onKeyDown={async (e) => {
                        if (e.key === 'Enter') {
                          await saveSignalNote(signal.id, selectedDate, noteDraft, log);
                          setEditingNoteId(null);
                        }
                      }}
                      autoFocus
                    />
                    <button
                      onClick={async () => {
                        await saveSignalNote(signal.id, selectedDate, noteDraft, log);
                        setEditingNoteId(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium cursor-pointer"
                    >
                      Salvar
                    </button>
                    <button
                      onClick={() => setEditingNoteId(null)}
                      className="p-1 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* SECTION 2: Cross-Analysis (Sintomas × Hábitos) */}
      <section className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <GitCompareArrows className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">
                Cruzamento: Sintomas × Hábitos
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {lagDays === 0
                  ? 'Compara o hábito e o sinal registrados no mesmo dia'
                  : 'Compara o hábito no dia D com o sinal no dia seguinte (D+1)'}
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl p-0.5 text-[11px] font-medium">
              <button
                onClick={() => setLagDays(0)}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  lagDays === 0
                    ? 'bg-white dark:bg-zinc-700 shadow-xs text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500'
                }`}
              >
                Mesmo dia
              </button>
              <button
                onClick={() => setLagDays(1)}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  lagDays === 1
                    ? 'bg-white dark:bg-zinc-700 shadow-xs text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500'
                }`}
              >
                Dia seguinte (D+1)
              </button>
            </div>

            <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl p-0.5 text-[11px] font-medium">
              <button
                onClick={() => setPerspective('habit_to_signal')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  perspective === 'habit_to_signal'
                    ? 'bg-white dark:bg-zinc-700 shadow-xs text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500'
                }`}
              >
                Hábito → Sinal
              </button>
              <button
                onClick={() => setPerspective('signal_to_habit')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  perspective === 'signal_to_habit'
                    ? 'bg-white dark:bg-zinc-700 shadow-xs text-zinc-900 dark:text-zinc-100'
                    : 'text-zinc-500'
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
            onChange={(e) => setFilterSignalId(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 focus:outline-none"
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
            onChange={(e) => setFilterHabitId(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 focus:outline-none"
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
          <div className="p-6 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 text-center text-xs text-zinc-500 dark:text-zinc-400">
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
                  className="p-3.5 rounded-xl bg-zinc-50/90 dark:bg-zinc-800/50 border border-zinc-200/70 dark:border-zinc-800 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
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
                          <strong className="text-zinc-900 dark:text-zinc-100">
                            {c.signalRateWhenHabitDone}%
                          </strong>{' '}
                          dos dias (vs{' '}
                          <strong>{c.signalRateWhenHabitMissed}%</strong> quando não cumpre).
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
                          <strong className="text-zinc-900 dark:text-zinc-100">
                            {c.habitRateWhenSignalPresent}%
                          </strong>{' '}
                          dos dias (vs{' '}
                          <strong>{c.habitRateWhenSignalAbsent}%</strong> sem o sinal).
                        </>
                      )}
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0 ${
                        isBeneficial
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {lift > 0 ? '+' : ''}
                      {lift} pp
                    </span>
                  </div>

                  {/* Mini comparison bars */}
                  <div className="space-y-1.5 text-[11px]">
                    <div className="flex items-center gap-2">
                      <span className="w-36 truncate text-zinc-500 dark:text-zinc-400">
                        {leftLabel}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-zinc-200 dark:bg-zinc-700/70 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${leftPct}%`,
                            backgroundColor: isHabitToSignal ? c.signalColor : c.habitColor,
                          }}
                        />
                      </div>
                      <span className="w-8 text-right font-semibold">{leftPct}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-36 truncate text-zinc-500 dark:text-zinc-400">
                        {rightLabel}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-zinc-200 dark:bg-zinc-700/70 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-zinc-400 dark:bg-zinc-500"
                          style={{ width: `${rightPct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right font-semibold">{rightPct}%</span>
                    </div>
                  </div>

                  <div className="text-[10px] text-zinc-400">
                    {c.sampleSize} dias analisados • {c.signalOccurrences} ocorrências de{' '}
                    {c.signalName}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 3: Frequency & 365-Day Heatmap */}
      {focusedHistorySignal && (
        <section className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">Histórico dos últimos 365 dias</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Clique em qualquer quadrado para abrir aquele dia e ajustar a marcação
              </p>
            </div>
            <select
              value={focusedHistorySignal.id}
              onChange={(e) => setHistorySignalId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-medium focus:outline-none"
            >
              {activeSignals.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.icon} {s.name} ({statsMap.get(s.id)?.count365d ?? 0}x em 365d)
                </option>
              ))}
            </select>
          </div>

          <div className="relative">
            <div className="overflow-x-auto pb-2">
              <div className="inline-block">
                {/* Month labels aligned to week columns */}
                <div className="flex gap-[3px] pl-7 mb-1 text-[10px] text-zinc-500 dark:text-zinc-400 select-none">
                  {historyWeeks.map((_, wIdx) => (
                    <div
                      key={wIdx}
                      className="w-[11px] sm:w-3 overflow-visible whitespace-nowrap"
                    >
                      {historyMonthByWeek.get(wIdx) ?? ''}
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

                  {/* 52/53 week columns */}
                  <div className="flex gap-[3px]">
                    {historyWeeks.map((week, wIdx) => (
                      <div key={wIdx} className="flex flex-col gap-[3px]">
                        {week.map((d) => {
                          const outOfWindow = d < window365Start || d > today;
                          if (outOfWindow) {
                            return (
                              <div
                                key={d}
                                className="w-[11px] h-[11px] sm:w-3 sm:h-3 opacity-0 pointer-events-none"
                              />
                            );
                          }
                          const log = getSignalLog(logMap, focusedHistorySignal.id, d);
                          const isSelected = d === selectedDate;
                          const isTodayCell = d === today;
                          const label = log
                            ? `Teve ${focusedHistorySignal.icon} ${focusedHistorySignal.name}`
                            : 'Não teve';

                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setSelectedDate(d)}
                              onMouseEnter={(e) => {
                                const rect = e.currentTarget.getBoundingClientRect();
                                setTooltip({
                                  date: d,
                                  label,
                                  note: log?.note,
                                  x: rect.left + rect.width / 2,
                                  y: rect.top,
                                });
                              }}
                              onMouseLeave={() => setTooltip(null)}
                              className={`w-[11px] h-[11px] sm:w-3 sm:h-3 rounded-[3px] transition-transform hover:scale-125 focus:outline-none cursor-pointer ${
                                log
                                  ? 'border border-black/5 dark:border-white/10'
                                  : 'bg-zinc-200/70 dark:bg-zinc-800/80'
                              } ${
                                isSelected || isTodayCell
                                  ? 'ring-1 ring-offset-1 ring-zinc-900 dark:ring-white dark:ring-offset-zinc-950'
                                  : ''
                              }`}
                              style={
                                log
                                  ? { backgroundColor: focusedHistorySignal.color }
                                  : undefined
                              }
                              aria-label={`${d}: ${label}`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {tooltip && (
              <div
                className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-full px-2.5 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-zinc-50 dark:text-zinc-900 text-xs shadow-lg border border-zinc-800 dark:border-zinc-200 whitespace-nowrap"
                style={{ left: tooltip.x, top: tooltip.y - 8 }}
              >
                <div className="font-semibold">{formatDateLong(tooltip.date)}</div>
                <div className="text-zinc-300 dark:text-zinc-600">{tooltip.label}</div>
                {tooltip.note && (
                  <div className="text-[11px] text-emerald-300 dark:text-emerald-700 mt-0.5">
                    "{tooltip.note}"
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <span>
                30d:{' '}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {statsMap.get(focusedHistorySignal.id)?.count30d ?? 0}x
                </strong>
              </span>
              <span>
                90d:{' '}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {statsMap.get(focusedHistorySignal.id)?.count90d ?? 0}x
                </strong>
              </span>
              <span>
                365d:{' '}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {statsMap.get(focusedHistorySignal.id)?.count365d ?? 0}x
                </strong>
              </span>
              <span>
                Última vez:{' '}
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {statsMap.get(focusedHistorySignal.id)?.lastDate
                    ? formatDateShort(statsMap.get(focusedHistorySignal.id)!.lastDate!)
                    : 'Nunca'}
                </strong>
              </span>
            </div>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-3 rounded-[3px] inline-block"
                  style={{ backgroundColor: focusedHistorySignal.color }}
                />
                Teve
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-[3px] bg-zinc-200/70 dark:bg-zinc-800/80 inline-block" />
                Não teve
              </span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
