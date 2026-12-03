import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  FastForward,
  Flame,
  MessageSquare,
  Minus,
  Plus,
  ShieldAlert,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import {
  SKIP_REASON_LABELS,
  TIME_OF_DAY_LABELS,
  type Category,
  type Habit,
  type HabitEntry,
  type HabitStats,
  type TimeOfDay,
} from '../types/habit';
import {
  addDays,
  formatDateLong,
  formatDateShort,
  getDateRange,
  getWeekday,
  todayStr,
  WEEKDAY_SHORT,
} from '../utils/dates';
import {
  buildEntryMap,
  computeDailyIntensity,
  getEntry,
  getFlexiblePeriodProgress,
  getFrequencyLabel,
  isFixedScheduleHabit,
  isHabitScheduledOnDate,
  isImplicitFailure,
} from '../utils/habitEngine';
import {
  saveEntryNote,
  toggleBinaryOrNegativeHabit,
  unskipHabitDate,
  updateHabitValue,
} from '../db/actions';

interface TodayViewProps {
  selectedDate: string;
  onChangeDate: (date: string) => void;
  habits: Habit[];
  entries: HabitEntry[];
  categories: Category[];
  statsMap: Map<string, HabitStats>;
  weekStartsOn: 0 | 1;
  onNewHabit: () => void;
  onManageHabits: () => void;
  onOpenSkip: (habit: Habit, dateStr: string) => void;
  onLoadDemo: () => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  selectedDate,
  onChangeDate,
  habits,
  entries,
  categories,
  statsMap,
  weekStartsOn,
  onNewHabit,
  onManageHabits,
  onOpenSkip,
  onLoadDemo,
}) => {
  const today = todayStr();
  const [filterTime, setFilterTime] = useState<TimeOfDay | 'all'>('all');
  const [showOffDays, setShowOffDays] = useState(false);
  const [editingNoteHabitId, setEditingNoteHabitId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const entryMap = useMemo(() => buildEntryMap(entries), [entries]);
  const categoryMap = useMemo(() => {
    const m = new Map<string, Category>();
    categories.forEach((c) => m.set(c.id, c));
    return m;
  }, [categories]);

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived).sort((a, b) => a.order - b.order),
    [habits]
  );

  // Dashboard KPI metrics
  const dashboardMetrics = useMemo(() => {
    let scheduled = 0;
    let completed = 0;
    let skipped = 0;
    let scoreSum = 0;
    let topStreak = 0;
    let topStreakHabit: Habit | null = null;

    for (const h of activeHabits) {
      const stats = statsMap.get(h.id);
      if (stats) {
        scoreSum += stats.habitScore;
        if (stats.currentStreak > topStreak) {
          topStreak = stats.currentStreak;
          topStreakHabit = h;
        }
      }

      const entry = getEntry(entryMap, h.id, selectedDate);
      if (entry?.status === 'skipped') {
        skipped++;
        continue;
      }
      if (isFixedScheduleHabit(h) && isHabitScheduledOnDate(h, selectedDate)) {
        scheduled++;
        if (entry?.status === 'completed') completed++;
      } else if (!isFixedScheduleHabit(h) && entry?.status === 'completed') {
        scheduled++;
        completed++;
      }
    }

    const pct = scheduled === 0 ? 0 : Math.round((completed / scheduled) * 100);
    const avgScore = activeHabits.length > 0 ? Math.round(scoreSum / activeHabits.length) : 0;

    // Mini last 7 days momentum
    const last7 = getDateRange(addDays(today, -6), today).map((d) => {
      const info = computeDailyIntensity(d, activeHabits, entryMap);
      return {
        date: d,
        label: WEEKDAY_SHORT[getWeekday(d)],
        pct: Math.round(info.ratio * 100),
        isFailure: info.scheduled > 0 && info.ratio === 0 && d < today,
        scheduled: info.scheduled,
      };
    });

    return {
      scheduled,
      completed,
      skipped,
      pct,
      avgScore,
      topStreak,
      topStreakHabit,
      last7,
    };
  }, [activeHabits, statsMap, entryMap, selectedDate, today]);

  const { visibleHabits, hiddenOffDayCount } = useMemo(() => {
    let offCount = 0;
    const list = activeHabits.filter((h) => {
      if (selectedDate < h.createdAt && selectedDate !== today) return false;
      if (filterTime !== 'all' && h.timeOfDay !== filterTime) return false;
      const entry = getEntry(entryMap, h.id, selectedDate);
      const scheduled = isHabitScheduledOnDate(h, selectedDate);
      if (!scheduled && !entry) {
        offCount++;
        return showOffDays;
      }
      return true;
    });
    return { visibleHabits: list, hiddenOffDayCount: offCount };
  }, [activeHabits, filterTime, selectedDate, today, entryMap, showOffDays]);

  if (activeHabits.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-5">
          <Sparkles className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-semibold tracking-tight mb-2">
          Bem-vindo ao Ritmo
        </h2>
        <p className="text-zinc-500 dark:text-zinc-400 max-w-md mx-auto mb-8 text-sm leading-relaxed">
          Seu rastreador de hábitos 100% offline com mapa de calor, proteção de sequência ao pular dias imprevistos e estatísticas completas.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onNewHabit}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-sm transition cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Criar primeiro hábito
          </button>
          <button
            onClick={onLoadDemo}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-medium text-sm transition cursor-pointer"
          >
            Carregar dados de demonstração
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
              onClick={() => onChangeDate(addDays(selectedDate, -1))}
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              title="Dia anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => onChangeDate(today)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                selectedDate === today
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              Hoje
            </button>
            <button
              onClick={() => onChangeDate(addDays(selectedDate, 1))}
              disabled={selectedDate >= today}
              className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
              title="Próximo dia"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div>
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight capitalize">
              {formatDateLong(selectedDate)}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Dashboard do dia • {selectedDate === today ? 'Resumo e check-in rápido' : 'Registro retroativo'}
            </p>
          </div>
        </div>

        <button
          onClick={onManageHabits}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition cursor-pointer self-start sm:self-auto"
        >
          Gerenciar hábitos
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Dashboard KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Daily Progress */}
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Progresso do dia</span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {dashboardMetrics.pct}%
            </span>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold">
              {dashboardMetrics.completed}
              <span className="text-sm font-normal text-zinc-400">
                {' '}
                / {dashboardMetrics.scheduled}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden mt-2">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${dashboardMetrics.pct}%` }}
              />
            </div>
            {dashboardMetrics.skipped > 0 && (
              <div className="text-[11px] text-zinc-500 mt-1.5">
                {dashboardMetrics.skipped} pulado(s) protegido(s)
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Active Streak Leader */}
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Maior sequência ativa</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">
              {dashboardMetrics.topStreak}
              <span className="text-xs font-normal text-zinc-400 ml-1">
                {dashboardMetrics.topStreakHabit?.frequencyType === 'weekly_target'
                  ? 'sem.'
                  : dashboardMetrics.topStreakHabit?.frequencyType === 'monthly_target'
                    ? 'meses'
                    : 'dias'}
              </span>
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-1">
              {dashboardMetrics.topStreakHabit
                ? `${dashboardMetrics.topStreakHabit.icon} ${dashboardMetrics.topStreakHabit.name}`
                : 'Comece hoje!'}
            </div>
          </div>
        </div>

        {/* Card 3: Average Habit Score */}
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Habit Score médio</span>
            <Activity className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
              {dashboardMetrics.avgScore}
              <span className="text-xs font-normal text-zinc-400"> / 100</span>
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
              Força média de {activeHabits.length} hábito{activeHabits.length !== 1 ? 's' : ''}
            </div>
          </div>
        </div>

        {/* Card 4: Last 7 Days Momentum */}
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 mb-2">
            <span>Ritmo (7 dias)</span>
            <span className="text-[10px]">clique no dia</span>
          </div>
          <div className="flex items-end gap-1.5 h-12">
            {dashboardMetrics.last7.map((d) => {
              const isSelected = d.date === selectedDate;
              return (
                <button
                  key={d.date}
                  onClick={() => onChangeDate(d.date)}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-1 cursor-pointer group"
                  title={`${formatDateShort(d.date)}: ${d.isFailure ? '0% (Falha)' : `${d.pct}%`}`}
                >
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-xs transition-all ${
                        d.isFailure
                          ? 'bg-rose-500/80'
                          : d.pct >= 85
                            ? 'bg-emerald-600 dark:bg-emerald-400'
                            : d.pct >= 50
                              ? 'bg-emerald-400 dark:bg-emerald-600'
                              : d.pct > 0
                                ? 'bg-amber-400'
                                : 'bg-zinc-200 dark:bg-zinc-800'
                      } ${isSelected ? 'ring-1 ring-zinc-900 dark:ring-white' : ''}`}
                      style={{ height: `${d.isFailure ? 22 : Math.max(12, d.pct)}%` }}
                    />
                  </div>
                  <span
                    className={`text-[9px] leading-none ${
                      isSelected
                        ? 'font-bold text-zinc-900 dark:text-zinc-100'
                        : 'text-zinc-400'
                    }`}
                  >
                    {d.label.slice(0, 1)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section Header + Period Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'morning', 'afternoon', 'evening', 'anytime'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setFilterTime(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                filterTime === t
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-white dark:bg-zinc-900/70 text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
              }`}
            >
              {t === 'all'
                ? 'Todos os períodos'
                : `${TIME_OF_DAY_LABELS[t].emoji} ${TIME_OF_DAY_LABELS[t].label}`}
            </button>
          ))}
        </div>

        {hiddenOffDayCount > 0 || showOffDays ? (
          <button
            onClick={() => setShowOffDays((s) => !s)}
            className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
          >
            {showOffDays
              ? 'Ocultar folgas agendadas'
              : `Mostrar ${hiddenOffDayCount} folga(s) agendada(s)`}
          </button>
        ) : null}
      </div>

      {/* Daily Check-in List */}
      <div className="space-y-2.5">
        {visibleHabits.map((habit) => {
          const entry = getEntry(entryMap, habit.id, selectedDate);
          const stats = statsMap.get(habit.id);
          const scheduled = isHabitScheduledOnDate(habit, selectedDate);
          const cat = categoryMap.get(habit.categoryId);
          const flexProgress = getFlexiblePeriodProgress(
            habit,
            selectedDate,
            entryMap,
            weekStartsOn
          );

          const isCompleted = entry?.status === 'completed';
          const isSkipped = entry?.status === 'skipped';
          const isExplicitFailed = entry?.status === 'failed';
          const isUnloggedFailure =
            !entry && isImplicitFailure(habit, selectedDate, entry, today);
          const isFailed = isExplicitFailed || isUnloggedFailure;
          const isNumeric =
            habit.type === 'quantitative' ||
            (habit.type === 'negative' && (habit.goalValue ?? 0) > 0);
          const currentVal = entry?.value ?? 0;
          const step = habit.stepValue ?? 1;

          return (
            <div
              key={habit.id}
              className={`rounded-2xl border transition-all p-3.5 sm:p-4 ${
                isSkipped
                  ? 'skip-pattern border-zinc-300 dark:border-zinc-700'
                  : isCompleted
                    ? 'bg-white dark:bg-zinc-900/90 border-zinc-200/90 dark:border-zinc-700/80'
                    : isFailed
                      ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-900/50'
                      : 'bg-white dark:bg-zinc-900/60 border-zinc-200/80 dark:border-zinc-800/90 hover:border-zinc-300 dark:hover:border-zinc-700'
              } ${!scheduled && !entry ? 'opacity-65' : ''}`}
            >
              <div className="flex items-center gap-3">
                {/* Primary Check Action */}
                {!isNumeric ? (
                  <button
                    onClick={() => toggleBinaryOrNegativeHabit(habit, selectedDate, entry)}
                    disabled={isSkipped}
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer disabled:cursor-not-allowed ${
                      isSkipped
                        ? 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-300 dark:border-zinc-700'
                        : isCompleted
                          ? 'text-white shadow-sm scale-[1.02]'
                          : isFailed
                            ? 'bg-rose-500 text-white'
                            : 'bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-400'
                    }`}
                    style={
                      isCompleted && !isSkipped
                        ? { backgroundColor: habit.color }
                        : undefined
                    }
                    title={
                      isSkipped
                        ? 'Pulado (desfaça o pulo para registrar)'
                        : habit.type === 'negative'
                          ? 'Clique: Evitei ✓ → Recaí ✕ → Limpar'
                          : 'Marcar como concluído'
                    }
                  >
                    {isSkipped ? (
                      <FastForward className="w-4 h-4" />
                    ) : isCompleted ? (
                      <Check className="w-5 h-5 stroke-[2.5]" />
                    ) : isFailed ? (
                      <X className="w-5 h-5 stroke-[2.5]" />
                    ) : (
                      <span className="text-lg">{habit.icon}</span>
                    )}
                  </button>
                ) : (
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-lg"
                    style={{ backgroundColor: `${habit.color}20` }}
                  >
                    {habit.icon}
                  </div>
                )}

                {/* Center Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`font-medium text-sm sm:text-base truncate ${
                        isCompleted
                          ? 'text-zinc-900 dark:text-zinc-50'
                          : 'text-zinc-800 dark:text-zinc-200'
                      }`}
                    >
                      {habit.name}
                    </span>

                    {habit.type === 'negative' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300">
                        <ShieldAlert className="w-3 h-3" />
                        Evitar
                      </span>
                    )}

                    {isUnloggedFailure && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-rose-500/15 text-rose-700 dark:text-rose-300">
                        Falha (não registrado)
                      </span>
                    )}

                    {!scheduled && !entry && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-zinc-200/80 dark:bg-zinc-800 text-zinc-500">
                        Folga agendada
                      </span>
                    )}

                    {flexProgress && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                        {flexProgress.completed}/{flexProgress.target}{' '}
                        {flexProgress.periodLabel === 'mês' ? 'no mês' : 'na semana'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 mt-1 text-xs text-zinc-500 dark:text-zinc-400 flex-wrap">
                    {cat && (
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.name}
                      </span>
                    )}
                    <span>• {getFrequencyLabel(habit)}</span>
                    {stats && (
                      <>
                        <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-medium">
                          <Flame className="w-3.5 h-3.5" />
                          {stats.currentStreak}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-medium text-[11px]"
                          title="Habit Score (0–100)"
                        >
                          Score {stats.habitScore}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Skip Banner */}
                  {isSkipped && (
                    <div className="mt-2 inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs">
                      <span>
                        {SKIP_REASON_LABELS[entry.skipReason ?? 'other'].emoji}{' '}
                        <strong>Pulado:</strong>{' '}
                        {SKIP_REASON_LABELS[entry.skipReason ?? 'other'].label}
                        {entry.note ? ` — "${entry.note}"` : ''}
                      </span>
                      <button
                        onClick={() => unskipHabitDate(habit.id, selectedDate)}
                        className="inline-flex items-center gap-0.5 underline hover:text-zinc-900 dark:hover:text-white cursor-pointer ml-1"
                        title="Desfazer pulo"
                      >
                        <Undo2 className="w-3 h-3" />
                        Desfazer
                      </button>
                    </div>
                  )}

                  {/* Quantitative / Negative-limit inline progress */}
                  {isNumeric && !isSkipped && (
                    <div className="mt-2.5 flex items-center gap-2.5 flex-wrap">
                      <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl p-0.5">
                        <button
                          onClick={() =>
                            updateHabitValue(
                              habit,
                              selectedDate,
                              Math.max(0, currentVal - step),
                              entry?.note
                            )
                          }
                          className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
                          title={`-${step}`}
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={currentVal}
                          onChange={(e) =>
                            updateHabitValue(
                              habit,
                              selectedDate,
                              Number(e.target.value) || 0,
                              entry?.note
                            )
                          }
                          className="w-16 text-center bg-transparent text-xs font-semibold focus:outline-none"
                        />
                        <button
                          onClick={() =>
                            updateHabitValue(
                              habit,
                              selectedDate,
                              currentVal + step,
                              entry?.note
                            )
                          }
                          className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
                          title={`+${step}`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex-1 min-w-[120px] max-w-xs">
                        <div className="flex justify-between text-[11px] mb-1">
                          <span className="text-zinc-500 dark:text-zinc-400">
                            {habit.type === 'negative' ? 'Limite máx:' : 'Meta:'}{' '}
                            {habit.goalValue} {habit.unit}
                          </span>
                          <span
                            className={`font-semibold ${
                              habit.type === 'negative' &&
                              currentVal > (habit.goalValue ?? 0)
                                ? 'text-rose-500'
                                : isCompleted
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-zinc-600 dark:text-zinc-300'
                            }`}
                          >
                            {habit.goalValue
                              ? `${Math.round((currentVal / habit.goalValue) * 100)}%`
                              : ''}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${Math.min(
                                100,
                                habit.goalValue ? (currentVal / habit.goalValue) * 100 : 0
                              )}%`,
                              backgroundColor:
                                habit.type === 'negative' &&
                                currentVal > (habit.goalValue ?? 0)
                                  ? '#f43f5e'
                                  : habit.color,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Entry Note preview */}
                  {!isSkipped && entry?.note && editingNoteHabitId !== habit.id && (
                    <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400 italic">
                      📝 {entry.note}
                    </p>
                  )}
                </div>

                {/* Right Action Buttons (Check-in focused: Skip + Note) */}
                <div className="flex items-center gap-1 shrink-0">
                  {!isSkipped && (
                    <button
                      onClick={() => onOpenSkip(habit, selectedDate)}
                      className="p-2 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                      title="Pular hábito (protege sequência)"
                    >
                      <FastForward className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => {
                      if (editingNoteHabitId === habit.id) {
                        setEditingNoteHabitId(null);
                      } else {
                        setEditingNoteHabitId(habit.id);
                        setNoteDraft(entry?.note ?? '');
                      }
                    }}
                    className={`p-2 rounded-xl transition cursor-pointer ${
                      entry?.note
                        ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                        : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                    title="Nota do dia"
                  >
                    <MessageSquare className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Inline Note Editor */}
              {editingNoteHabitId === habit.id && (
                <div className="mt-3 pt-3 border-t border-zinc-200/70 dark:border-zinc-800 flex items-center gap-2">
                  <input
                    type="text"
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Escreva uma observação para este dia..."
                    className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-zinc-100 dark:bg-zinc-800 border border-transparent focus:border-emerald-500 focus:outline-none"
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter') {
                        await saveEntryNote(habit.id, selectedDate, noteDraft, entry);
                        setEditingNoteHabitId(null);
                      }
                    }}
                    autoFocus
                  />
                  <button
                    onClick={async () => {
                      await saveEntryNote(habit.id, selectedDate, noteDraft, entry);
                      setEditingNoteHabitId(null);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-500 cursor-pointer"
                  >
                    Salvar
                  </button>
                  <button
                    onClick={() => setEditingNoteHabitId(null)}
                    className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
