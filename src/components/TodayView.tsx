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
import { getContrastForeground } from '../utils/colors';
import {
  saveEntryNote,
  toggleBinaryOrNegativeHabit,
  unskipHabitDate,
  updateHabitValue,
} from '../db/actions';
import { useToday } from '../hooks/useToday';

interface TodayViewProps {
  selectedDate: string;
  onChangeDate: (date: string) => void;
  habits: Habit[];
  entries: HabitEntry[];
  entryMap?: Map<string, HabitEntry>;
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
  entryMap: providedEntryMap,
  categories,
  statsMap,
  weekStartsOn,
  onNewHabit,
  onManageHabits,
  onOpenSkip,
  onLoadDemo,
}) => {
  const today = useToday();
  const [filterTime, setFilterTime] = useState<TimeOfDay | 'all'>('all');
  const [showOffDays, setShowOffDays] = useState(false);
  const [editingNoteHabitId, setEditingNoteHabitId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const entryMap = useMemo(
    () => providedEntryMap ?? buildEntryMap(entries),
    [providedEntryMap, entries]
  );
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
        <div className="w-16 h-16 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center mx-auto mb-5">
          <Sparkles className="w-8 h-8" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight mb-2">
          Bem-vindo ao Ritmo
        </h1>
        <p className="text-[var(--text-muted)] max-w-md mx-auto mb-8 text-sm leading-relaxed">
          Seu rastreador de hábitos 100% offline com mapa de calor, proteção de sequência ao pular dias imprevistos e estatísticas completas.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onNewHabit}
            className="inline-flex items-center gap-2 px-5 min-h-11 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] font-medium text-sm transition-colors cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Criar primeiro hábito
          </button>
          <button
            type="button"
            onClick={onLoadDemo}
            className="inline-flex items-center gap-2 px-5 min-h-11 rounded-xl bg-[var(--surface-muted)] hover:opacity-90 text-[var(--text-primary)] font-medium text-sm transition-opacity cursor-pointer"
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
        <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
          <div
            role="group"
            aria-label="Navegação de data"
            className="flex items-center gap-1 bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-1"
          >
            <button
              type="button"
              onClick={() => onChangeDate(addDays(selectedDate, -1))}
              className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              aria-label="Dia anterior"
              title="Dia anterior"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onChangeDate(today)}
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
              onClick={() => onChangeDate(addDays(selectedDate, 1))}
              disabled={selectedDate >= today}
              className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-subtle)] transition-colors disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              aria-label="Próximo dia"
              title="Próximo dia"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-semibold tracking-tight capitalize">
              {formatDateLong(selectedDate)}
            </h1>
            <p className="text-xs text-[var(--text-muted)]">
              Dashboard do dia • {selectedDate === today ? 'Resumo e check-in rápido' : 'Registro retroativo'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onManageHabits}
          className="inline-flex items-center gap-1.5 px-3.5 min-h-10 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] transition-colors cursor-pointer self-start sm:self-auto"
        >
          Gerenciar hábitos
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Dashboard KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Daily Progress */}
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Progresso do dia</span>
            <span className="font-semibold text-[var(--accent-text)] tabular-nums">
              {dashboardMetrics.pct}%
            </span>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold tabular-nums">
              {dashboardMetrics.completed}
              <span className="text-sm font-normal text-[var(--text-muted)]">
                {' '}
                / {dashboardMetrics.scheduled}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--surface-muted)] overflow-hidden mt-2">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-[width] duration-300"
                style={{ width: `${dashboardMetrics.pct}%` }}
              />
            </div>
            {dashboardMetrics.skipped > 0 && (
              <div className="text-xs text-[var(--text-muted)] mt-1.5">
                {dashboardMetrics.skipped} pulado(s) protegido(s)
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Active Streak Leader */}
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Maior sequência ativa</span>
            <Flame className="w-4 h-4 text-[var(--warning-text)]" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-[var(--warning-text)] tabular-nums">
              {dashboardMetrics.topStreak}
              <span className="text-xs font-normal text-[var(--text-muted)] ml-1">
                {dashboardMetrics.topStreakHabit?.frequencyType === 'weekly_target'
                  ? 'sem.'
                  : dashboardMetrics.topStreakHabit?.frequencyType === 'monthly_target'
                    ? 'meses'
                    : 'dias'}
              </span>
            </div>
            <div className="text-xs text-[var(--text-muted)] truncate mt-1">
              {dashboardMetrics.topStreakHabit
                ? `${dashboardMetrics.topStreakHabit.icon} ${dashboardMetrics.topStreakHabit.name}`
                : 'Comece hoje!'}
            </div>
          </div>
        </div>

        {/* Card 3: Average Habit Score */}
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Habit Score médio</span>
            <Activity className="w-4 h-4 text-[var(--accent-text)]" aria-hidden="true" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold text-[var(--accent-text)] tabular-nums">
              {dashboardMetrics.avgScore}
              <span className="text-xs font-normal text-[var(--text-muted)]"> / 100</span>
            </div>
            <div className="text-xs text-[var(--text-muted)] mt-1">
              Força média de {activeHabits.length} hábito{activeHabits.length !== 1 ? 's' : ''}
            </div>
          </div>
        </div>

        {/* Card 4: Last 7 Days Momentum */}
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-2">
            <span>Ritmo (7 dias)</span>
            <span className="text-[11px]">toque no dia</span>
          </div>
          <div className="flex items-end gap-1.5 h-14">
            {dashboardMetrics.last7.map((d) => {
              const isSelected = d.date === selectedDate;
              const barLabel = `${formatDateLong(d.date)}: ${
                d.isFailure ? '0% (Falha)' : `${d.pct}%`
              }`;
              return (
                <button
                  key={d.date}
                  type="button"
                  onClick={() => onChangeDate(d.date)}
                  aria-label={barLabel}
                  aria-pressed={isSelected}
                  className="flex-1 h-full min-w-[24px] flex flex-col items-center justify-end gap-1 cursor-pointer group rounded-md"
                  title={`${formatDateShort(d.date)}: ${d.isFailure ? '0% (Falha)' : `${d.pct}%`}`}
                >
                  <div className="w-full flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-xs transition-colors ${
                        d.isFailure
                          ? 'bg-rose-600/85 dark:bg-rose-500/80'
                          : d.pct >= 85
                            ? 'bg-emerald-700 dark:bg-emerald-400'
                            : d.pct >= 50
                              ? 'bg-emerald-500 dark:bg-emerald-600'
                              : d.pct > 0
                                ? 'bg-amber-500 dark:bg-amber-400'
                                : 'bg-[var(--surface-muted)]'
                      } ${isSelected ? 'ring-2 ring-zinc-900 dark:ring-white' : ''}`}
                      style={{ height: `${d.isFailure ? 22 : Math.max(14, d.pct)}%` }}
                    />
                  </div>
                  <span
                    className={`text-[11px] leading-none ${
                      isSelected
                        ? 'font-bold text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)]'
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
        <div role="group" aria-label="Filtrar por período do dia" className="flex flex-wrap items-center gap-1.5">
          {(['all', 'morning', 'afternoon', 'evening', 'anytime'] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={filterTime === t}
              onClick={() => setFilterTime(t)}
              className={`px-3 min-h-9 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                filterTime === t
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'bg-[var(--surface-card)] text-[var(--text-muted)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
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
            type="button"
            aria-pressed={showOffDays}
            onClick={() => setShowOffDays((s) => !s)}
            className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] min-h-9 px-2 cursor-pointer"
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
          const completedFg = getContrastForeground(habit.color);

          return (
            <div
              key={habit.id}
              className={`rounded-2xl border transition-colors p-3.5 sm:p-4 ${
                isSkipped
                  ? 'skip-pattern border-[var(--border-strong)]'
                  : isCompleted
                    ? 'bg-[var(--surface-card)] border-[var(--border-strong)]'
                    : isFailed
                      ? 'bg-rose-50/70 dark:bg-rose-950/25 border-rose-300 dark:border-rose-900/60'
                      : 'bg-[var(--surface-card)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              } ${!scheduled && !entry ? 'opacity-75' : ''}`}
            >
              <div className="flex items-start sm:items-center gap-3">
                {/* Primary Check Action (44x44px touch target) */}
                {!isNumeric ? (
                  <button
                    type="button"
                    onClick={() => toggleBinaryOrNegativeHabit(habit, selectedDate, entry)}
                    disabled={isSkipped}
                    aria-pressed={isCompleted}
                    aria-label={
                      isSkipped
                        ? `${habit.name}: pulado`
                        : isCompleted
                          ? `${habit.name}: concluído (toque para alterar)`
                          : isFailed
                            ? `${habit.name}: falha (toque para alterar)`
                            : `Marcar ${habit.name} como concluído`
                    }
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform cursor-pointer disabled:cursor-not-allowed ${
                      isSkipped
                        ? 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-strong)]'
                        : isCompleted
                          ? 'shadow-sm scale-[1.02]'
                          : isFailed
                            ? 'bg-rose-600 text-white'
                            : 'bg-[var(--surface-subtle)] hover:bg-[var(--surface-muted)] text-[var(--text-secondary)]'
                    }`}
                    style={
                      isCompleted && !isSkipped
                        ? { backgroundColor: habit.color, color: completedFg }
                        : undefined
                    }
                    title={
                      isSkipped
                        ? 'Pulado (desfaça o pulo para registrar)'
                        : habit.type === 'negative'
                          ? 'Toque: Evitei ✓ → Recaí ✕ → Limpar'
                          : 'Marcar como concluído'
                    }
                  >
                    {isSkipped ? (
                      <FastForward className="w-4 h-4" aria-hidden="true" />
                    ) : isCompleted ? (
                      <Check className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
                    ) : isFailed ? (
                      <X className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      <span className="text-lg" aria-hidden="true">{habit.icon}</span>
                    )}
                  </button>
                ) : (
                  <div
                    aria-hidden="true"
                    className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 text-lg"
                    style={{ backgroundColor: `${habit.color}22` }}
                  >
                    {habit.icon}
                  </div>
                )}

                {/* Center Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm sm:text-base text-[var(--text-primary)] truncate">
                      {habit.name}
                    </span>

                    {habit.type === 'negative' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-[var(--warning-soft)] text-[var(--warning-text)]">
                        <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                        Evitar
                      </span>
                    )}

                    {isUnloggedFailure && (
                      <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-[var(--danger-soft)] text-[var(--danger-text)]">
                        Falha (não registrado)
                      </span>
                    )}

                    {!scheduled && !entry && (
                      <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                        Folga agendada
                      </span>
                    )}

                    {flexProgress && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[var(--accent-soft)] text-[var(--accent-text)] tabular-nums">
                        {flexProgress.completed}/{flexProgress.target}{' '}
                        {flexProgress.periodLabel === 'mês' ? 'no mês' : 'na semana'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 mt-1 text-xs text-[var(--text-muted)] flex-wrap">
                    {cat && (
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: cat.color }}
                          aria-hidden="true"
                        />
                        {cat.name}
                      </span>
                    )}
                    <span>• {getFrequencyLabel(habit)}</span>
                    {stats && (
                      <>
                        <span className="inline-flex items-center gap-0.5 text-[var(--warning-text)] font-medium tabular-nums">
                          <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                          {stats.currentStreak}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] text-[var(--text-secondary)] font-medium text-[11px] tabular-nums"
                          title="Habit Score (0–100)"
                        >
                          Score {stats.habitScore}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Skip Banner */}
                  {isSkipped && (
                    <div className="mt-2 inline-flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--surface-subtle)] text-[var(--text-secondary)] text-xs">
                      <span>
                        {SKIP_REASON_LABELS[entry.skipReason ?? 'other'].emoji}{' '}
                        <strong>Pulado:</strong>{' '}
                        {SKIP_REASON_LABELS[entry.skipReason ?? 'other'].label}
                        {entry.note ? ` — "${entry.note}"` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => unskipHabitDate(habit.id, selectedDate)}
                        className="inline-flex items-center gap-1 underline hover:text-[var(--text-primary)] cursor-pointer min-h-8 px-1"
                        title="Desfazer pulo"
                      >
                        <Undo2 className="w-3 h-3" aria-hidden="true" />
                        Desfazer
                      </button>
                    </div>
                  )}

                  {/* Quantitative / Negative-limit inline progress */}
                  {isNumeric && !isSkipped && (
                    <div className="mt-2.5 flex items-center gap-2.5 flex-wrap">
                      <div className="flex items-center gap-1 bg-[var(--surface-subtle)] rounded-xl p-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateHabitValue(
                              habit,
                              selectedDate,
                              Math.max(0, currentVal - step),
                              entry?.note
                            )
                          }
                          aria-label={`Diminuir ${habit.name} em ${step} ${habit.unit ?? ''}`}
                          className="min-w-9 min-h-9 rounded-lg flex items-center justify-center hover:bg-[var(--surface-card)] transition-colors cursor-pointer"
                          title={`-${step}`}
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={currentVal}
                          aria-label={`Valor de ${habit.name}${habit.unit ? ` (${habit.unit})` : ''}`}
                          onChange={(e) =>
                            updateHabitValue(
                              habit,
                              selectedDate,
                              Number(e.target.value) || 0,
                              entry?.note
                            )
                          }
                          className="w-16 text-center bg-transparent text-xs sm:text-sm font-semibold tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateHabitValue(
                              habit,
                              selectedDate,
                              currentVal + step,
                              entry?.note
                            )
                          }
                          aria-label={`Aumentar ${habit.name} em ${step} ${habit.unit ?? ''}`}
                          className="min-w-9 min-h-9 rounded-lg flex items-center justify-center hover:bg-[var(--surface-card)] transition-colors cursor-pointer"
                          title={`+${step}`}
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      <div className="flex-1 min-w-[130px] max-w-xs">
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-[var(--text-muted)]">
                            {habit.type === 'negative' ? 'Limite máx:' : 'Meta:'}{' '}
                            {habit.goalValue} {habit.unit}
                          </span>
                          <span
                            className={`font-semibold tabular-nums ${
                              habit.type === 'negative' &&
                              currentVal > (habit.goalValue ?? 0)
                                ? 'text-[var(--danger-text)]'
                                : isCompleted
                                  ? 'text-[var(--accent-text)]'
                                  : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {habit.goalValue
                              ? `${Math.round((currentVal / habit.goalValue) * 100)}%`
                              : ''}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-[width] duration-300"
                            style={{
                              width: `${Math.min(
                                100,
                                habit.goalValue ? (currentVal / habit.goalValue) * 100 : 0
                              )}%`,
                              backgroundColor:
                                habit.type === 'negative' &&
                                currentVal > (habit.goalValue ?? 0)
                                  ? 'var(--danger)'
                                  : habit.color,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Entry Note preview */}
                  {!isSkipped && entry?.note && editingNoteHabitId !== habit.id && (
                    <p className="mt-1.5 text-xs text-[var(--text-muted)] italic break-words">
                      📝 {entry.note}
                    </p>
                  )}
                </div>

                {/* Right Action Buttons */}
                <div className="flex items-center gap-1 shrink-0">
                  {!isSkipped && (
                    <button
                      type="button"
                      onClick={() => onOpenSkip(habit, selectedDate)}
                      aria-label={`Pular ${habit.name}`}
                      className="min-w-10 min-h-10 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                      title="Pular hábito (protege sequência)"
                    >
                      <FastForward className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (editingNoteHabitId === habit.id) {
                        setEditingNoteHabitId(null);
                      } else {
                        setEditingNoteHabitId(habit.id);
                        setNoteDraft(entry?.note ?? '');
                      }
                    }}
                    aria-label={`Nota de ${habit.name}`}
                    aria-expanded={editingNoteHabitId === habit.id}
                    className={`min-w-10 min-h-10 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                      entry?.note
                        ? 'text-[var(--accent-text)] bg-[var(--accent-soft)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                    }`}
                    title="Nota do dia"
                  >
                    <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Inline Note Editor */}
              {editingNoteHabitId === habit.id && (
                <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex items-center gap-2">
                  <input
                    type="text"
                    value={noteDraft}
                    aria-label={`Observação de ${habit.name}`}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Escreva uma observação para este dia..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs sm:text-sm bg-[var(--surface-subtle)] border border-transparent focus:border-emerald-600"
                    onKeyDown={async (e) => {
                      if (e.key === 'Enter') {
                        await saveEntryNote(habit.id, selectedDate, noteDraft, entry);
                        setEditingNoteHabitId(null);
                      } else if (e.key === 'Escape') {
                        setEditingNoteHabitId(null);
                      }
                    }}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await saveEntryNote(habit.id, selectedDate, noteDraft, entry);
                      setEditingNoteHabitId(null);
                    }}
                    className="px-3.5 min-h-9 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
                  >
                    Salvar
                  </button>
                  <button
                    type="button"
                    aria-label="Cancelar edição de nota"
                    onClick={() => setEditingNoteHabitId(null)}
                    className="min-w-9 min-h-9 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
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
