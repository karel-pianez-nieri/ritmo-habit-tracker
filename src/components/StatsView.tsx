import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  FastForward,
  Flame,
  GitCompareArrows,
  HeartPulse,
  HelpCircle,
  TrendingUp,
} from 'lucide-react';
import {
  SKIP_REASON_LABELS,
  type Habit,
  type HabitEntry,
  type HabitStats,
  type SignalLog,
  type SkipReasonTag,
  type WellnessSignal,
} from '../types/habit';
import { addDays, formatDateShort, getDateRange, WEEKDAY_SHORT } from '../utils/dates';
import {
  buildEntryMap,
  computeDailyIntensity,
  computeHabitCorrelations,
  getFrequencyLabel,
} from '../utils/habitEngine';
import { computeWellnessHabitCorrelations } from '../utils/wellnessEngine';
import { useToday } from '../hooks/useToday';
import { Heatmap } from './Heatmap';

interface StatsViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  entryMap?: Map<string, HabitEntry>;
  signals: WellnessSignal[];
  signalLogs: SignalLog[];
  statsMap: Map<string, HabitStats>;
  onJumpToDay: (dateStr: string) => void;
  onOpenWellness: () => void;
}

export const StatsView: React.FC<StatsViewProps> = ({
  habits,
  entries,
  entryMap: providedEntryMap,
  signals,
  signalLogs,
  statsMap,
  onJumpToDay,
  onOpenWellness,
}) => {
  const today = useToday();
  const currentYear = Number(today.slice(0, 4));
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.archived).sort((a, b) => a.order - b.order),
    [habits]
  );

  const [focusedHabitId, setFocusedHabitId] = useState<string>(
    activeHabits[0]?.id ?? habits[0]?.id ?? ''
  );
  const [showFormulas, setShowFormulas] = useState(false);

  const focusedHabit = useMemo(
    () => habits.find((h) => h.id === focusedHabitId) ?? activeHabits[0] ?? null,
    [habits, activeHabits, focusedHabitId]
  );
  const focusedStats = focusedHabit ? statsMap.get(focusedHabit.id) : undefined;

  const entryMap = useMemo(
    () => providedEntryMap ?? buildEntryMap(entries),
    [providedEntryMap, entries]
  );

  // Global aggregated KPIs with exact source attribution
  const globalKpis = useMemo(() => {
    if (activeHabits.length === 0) {
      return {
        avgScore: 0,
        bestStreak: 0,
        bestStreakHabit: null as Habit | null,
        avg30d: 0,
        totalSkips: 0,
      };
    }
    let scoreSum = 0;
    let rate30Sum = 0;
    let bestStreak = 0;
    let bestStreakHabit: Habit | null = null;
    let totalSkips = 0;

    for (const h of activeHabits) {
      const s = statsMap.get(h.id);
      if (!s) continue;
      scoreSum += s.habitScore;
      rate30Sum += s.completionRate30d;
      if (s.bestStreak > bestStreak) {
        bestStreak = s.bestStreak;
        bestStreakHabit = h;
      }
      totalSkips += s.totalSkipped;
    }

    return {
      avgScore: Math.round(scoreSum / activeHabits.length),
      bestStreak,
      bestStreakHabit,
      avg30d: Math.round(rate30Sum / activeHabits.length),
      totalSkips,
    };
  }, [activeHabits, statsMap]);

  // 30-day global consistency trend (respects archivedAt via habits)
  const trend30d = useMemo(() => {
    const dates = getDateRange(addDays(today, -29), today);
    return dates.map((d) => {
      const info = computeDailyIntensity(d, habits, entryMap);
      return {
        date: d,
        pct: Math.round(info.ratio * 100),
        skipped: info.skipped,
        scheduled: info.scheduled,
        isFailure: info.scheduled > 0 && info.ratio === 0 && d < today,
      };
    });
  }, [today, habits, entryMap]);

  // Correlations
  const correlations = useMemo(
    () => computeHabitCorrelations(habits, entries, today),
    [habits, entries, today]
  );

  // Top Wellness × Habits insights
  const wellnessCorrelations = useMemo(
    () =>
      computeWellnessHabitCorrelations(signals, signalLogs, habits, entries, {
        lagDays: 0,
        windowDays: 365,
        referenceDate: today,
        minLift: 12,
      }).slice(0, 4),
    [signals, signalLogs, habits, entries, today]
  );

  if (habits.length === 0) {
    return (
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-12 text-center">
        <Activity className="w-10 h-10 text-[var(--text-muted)] mx-auto mb-3" aria-hidden="true" />
        <h1 className="text-base font-semibold">Sem dados para estatísticas ainda</h1>
        <p className="text-xs text-[var(--text-muted)] mt-1">
          Crie hábitos ou carregue os dados de demonstração nas Configurações para explorar os gráficos.
        </p>
      </div>
    );
  }

  const bestStreakUnit =
    globalKpis.bestStreakHabit?.frequencyType === 'weekly_target'
      ? 'sem.'
      : globalKpis.bestStreakHabit?.frequencyType === 'monthly_target'
        ? 'meses'
        : 'dias';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Estatísticas Completas</h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Habit Score (0–100), sequências protegidas, tendências, dias da semana e correlações
          </p>
        </div>

        <button
          type="button"
          aria-expanded={showFormulas}
          onClick={() => setShowFormulas((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 min-h-9 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] transition-colors cursor-pointer self-start sm:self-auto"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[var(--accent-text)]" aria-hidden="true" />
          {showFormulas ? 'Ocultar fórmulas' : 'Como os cálculos funcionam?'}
        </button>
      </div>

      {/* Collapsible Formula & Source Methodology Panel */}
      {showFormulas && (
        <div className="bg-[var(--surface-subtle)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5 space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
          <div className="font-semibold text-[var(--text-primary)] text-sm">
            Fórmulas e fontes das métricas
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <div className="font-semibold text-[var(--accent-text)]">
                1. Habit Score Médio (0–100)
              </div>
              <p>
                Usa <strong>Média Móvel Exponencial</strong> (estilo Loop Habit Tracker) para cada hábito ativo:
                dia concluído soma <code className="px-1 rounded bg-[var(--surface-muted)]">S = S·m + (1−m)</code>;
                falha decai suavemente <code className="px-1 rounded bg-[var(--surface-muted)]">S = S·m</code>;
                e <strong>pulo congela</strong> a nota (<code className="px-1 rounded bg-[var(--surface-muted)]">S = S</code>),
                com <code className="px-1 rounded bg-[var(--surface-muted)]">m = 0,5^(√f / 13)</code> ajustado à frequência semanal <em>f</em>.
                O card mostra a média simples entre todos os hábitos ativos.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-[var(--text-primary)]">
                2. Consistência (30d)
              </div>
              <p>
                Média das taxas de conclusão dos últimos 30 dias entre todos os hábitos ativos.
                Para cada hábito: <code className="px-1 rounded bg-[var(--surface-muted)]">concluídos ÷ (agendados − pulados)</code>.
                Dias passados não registrados sem justificativa contam no denominador como falha.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-[var(--warning-text)]">
                3. Maior Sequência
              </div>
              <p>
                Recorde histórico da maior sequência consecutiva entre todos os seus hábitos ativos (exibindo qual hábito atingiu o recorde).
                Dias pulados <strong>nunca quebram a sequência</strong>: se você estava em 10, pulou e completou no dia seguinte, conta 11.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Habit Score Médio</span>
            <Activity className="w-4 h-4 text-[var(--accent-text)]" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold mt-1 text-[var(--accent-text)] tabular-nums">
            {globalKpis.avgScore}
            <span className="text-xs font-normal text-[var(--text-muted)]"> / 100</span>
          </div>
          <div className="text-xs text-[var(--text-muted)] mt-1">
            Média EWMA ({activeHabits.length} hábitos ativos)
          </div>
        </div>

        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Consistência (30d)</span>
            <TrendingUp className="w-4 h-4 text-[var(--accent-text)]" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold mt-1 text-[var(--text-primary)] tabular-nums">
            {globalKpis.avg30d}%
          </div>
          <div className="text-xs text-[var(--text-muted)] mt-1">
            Média dos hábitos ativos (30d)
          </div>
        </div>

        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Maior Sequência</span>
            <Award className="w-4 h-4 text-[var(--warning-text)]" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold mt-1 text-[var(--warning-text)] tabular-nums">
            {globalKpis.bestStreak}
            <span className="text-xs font-normal text-[var(--text-muted)] ml-1">{bestStreakUnit}</span>
          </div>
          <div className="text-xs text-[var(--text-muted)] mt-1 truncate">
            {globalKpis.bestStreakHabit
              ? `${globalKpis.bestStreakHabit.icon} ${globalKpis.bestStreakHabit.name} (recorde)`
              : 'Recorde geral'}
          </div>
        </div>

        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>Pulos Protegidos</span>
            <FastForward className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold mt-1 text-[var(--text-secondary)] tabular-nums">
            {globalKpis.totalSkips}
          </div>
          <div className="text-xs text-[var(--text-muted)] mt-1">
            Dias justificados (todos os hábitos)
          </div>
        </div>
      </div>

      {/* 30-Day Global Trend */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold">Tendência dos últimos 30 dias</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Percentual diário de hábitos cumpridos (pulos excluídos do denominador; dias sem registro contam como falha)
            </p>
          </div>
        </div>
        <div className="flex items-end gap-1 h-32">
          {trend30d.map((pt) => {
            const barColor = pt.isFailure
              ? 'bg-rose-600/85 dark:bg-rose-500/80'
              : pt.scheduled === 0
                ? 'bg-[var(--surface-muted)]'
                : pt.pct >= 90
                  ? 'bg-emerald-700 dark:bg-emerald-400'
                  : pt.pct >= 50
                    ? 'bg-emerald-500 dark:bg-emerald-600'
                    : pt.pct > 0
                      ? 'bg-amber-500 dark:bg-amber-400'
                      : 'bg-[var(--surface-muted)]';
            const barDesc = pt.isFailure
              ? '0% — Falha (não registrado)'
              : pt.scheduled === 0
                ? 'Sem hábitos agendados'
                : `${pt.pct}%`;
            return (
              <button
                key={pt.date}
                type="button"
                onClick={() => onJumpToDay(pt.date)}
                aria-label={`${formatDateShort(pt.date)}: ${barDesc}`}
                className="flex-1 h-full flex flex-col justify-end group cursor-pointer rounded-t-sm"
                title={`${pt.date}: ${barDesc}${pt.skipped > 0 ? ` (${pt.skipped} pulado)` : ''}`}
              >
                <div
                  className={`w-full rounded-t-sm transition-opacity group-hover:opacity-80 ${barColor}`}
                  style={{ height: `${pt.isFailure ? 14 : Math.max(8, pt.pct)}%` }}
                />
              </button>
            );
          })}
        </div>
        <div className="flex justify-between text-xs text-[var(--text-muted)] mt-2">
          <span>30 dias atrás</span>
          <span>15 dias atrás</span>
          <span>Hoje</span>
        </div>

        {/* Color Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-700 dark:bg-emerald-400 inline-block" />
            ≥ 90% (Excelente)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 dark:bg-emerald-600 inline-block" />
            50% – 89% (Bom)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-500 dark:bg-amber-400 inline-block" />
            1% – 49% (Parcial)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-600/85 dark:bg-rose-500/80 inline-block" />
            0% (Falha / Não registrado)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[var(--surface-muted)] inline-block" />
            Pendente / Sem agendados
          </span>
        </div>
      </div>

      {/* Habit Score Overview Table */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)]">
          <h2 className="text-sm font-semibold">Desempenho por Hábito</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Selecione um hábito para inspecionar o mapa de calor individual e dias da semana abaixo
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <th className="py-3 px-4 font-medium">Hábito</th>
                <th className="py-3 px-3 font-medium">Habit Score</th>
                <th className="py-3 px-3 font-medium">Sequência</th>
                <th className="py-3 px-3 font-medium text-right">7d</th>
                <th className="py-3 px-3 font-medium text-right">30d</th>
                <th className="py-3 px-3 font-medium text-right">Ano</th>
                <th className="py-3 px-3 font-medium text-right">Pulos</th>
                <th className="py-3 px-4 font-medium text-right">Acumulado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
              {habits.map((h) => {
                const s = statsMap.get(h.id);
                if (!s) return null;
                const isSelected = focusedHabit?.id === h.id;
                return (
                  <tr
                    key={h.id}
                    className={`transition-colors ${
                      isSelected
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/30'
                        : 'hover:bg-[var(--surface-subtle)]/70'
                    }`}
                  >
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setFocusedHabitId(h.id)}
                        className="flex items-center gap-2.5 text-left w-full py-1 rounded-lg cursor-pointer"
                      >
                        <span
                          aria-hidden="true"
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-sm shrink-0"
                          style={{ backgroundColor: `${h.color}22` }}
                        >
                          {h.icon}
                        </span>
                        <div>
                          <div className="font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                            {h.name}
                            {h.archived && (
                              <span className="text-[11px] px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                                Arquivado
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[var(--text-muted)]">
                            {getFrequencyLabel(h)}
                          </div>
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${s.habitScore}%`,
                              backgroundColor: h.color,
                            }}
                          />
                        </div>
                        <span className="text-xs font-bold tabular-nums">{s.habitScore}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 text-xs tabular-nums">
                        <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--warning-text)]">
                          <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                          {s.currentStreak}
                        </span>
                        <span className="text-[var(--text-muted)]">(rec. {s.bestStreak})</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right text-xs font-medium tabular-nums">
                      {s.completionRate7d}%
                    </td>
                    <td className="py-3 px-3 text-right text-xs font-semibold tabular-nums">
                      {s.completionRate30d}%
                    </td>
                    <td className="py-3 px-3 text-right text-xs text-[var(--text-muted)] tabular-nums">
                      {s.completionRateYear}%
                    </td>
                    <td className="py-3 px-3 text-right text-xs text-[var(--text-secondary)] font-medium tabular-nums">
                      {s.totalSkipped}
                      {h.monthlySkipLimit !== null && h.monthlySkipLimit !== undefined && (
                        <span className="text-[11px] text-[var(--text-muted)] ml-1">
                          ({s.skipsThisMonth}/{h.monthlySkipLimit} mês)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-[var(--text-secondary)] tabular-nums">
                      {h.unit && s.totalQuantity > 0
                        ? `${s.totalQuantity.toLocaleString('pt-BR')} ${h.unit}`
                        : `${s.totalCompleted}x`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deep-Dive Panel for Focused Habit */}
      {focusedHabit && focusedStats && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Individual Heatmap */}
          <div className="lg:col-span-2 bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3 gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xl" aria-hidden="true">{focusedHabit.icon}</span>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold truncate">{focusedHabit.name}</h3>
                  <p className="text-xs text-[var(--text-muted)] tabular-nums">
                    Mapa de calor individual ({currentYear}) • Habit Score {focusedStats.habitScore}/100
                  </p>
                </div>
              </div>
              {focusedHabit.unit && focusedStats.averageQuantity > 0 && (
                <div className="text-right text-xs shrink-0">
                  <div className="text-[var(--text-muted)]">Média por registro</div>
                  <div className="font-semibold tabular-nums">
                    {focusedStats.averageQuantity} {focusedHabit.unit}
                  </div>
                </div>
              )}
            </div>
            <Heatmap
              year={currentYear}
              habits={habits}
              entries={entries}
              entryMap={entryMap}
              habit={focusedHabit}
              compact
              onSelectDate={(d) => {
                if (d <= today) onJumpToDay(d);
              }}
            />
          </div>

          {/* Weekday Breakdown + Skip Reasons */}
          <div className="space-y-4">
            <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5">
              <h3 className="text-sm font-semibold mb-3">Melhores e piores dias da semana</h3>
              <div className="space-y-2">
                {WEEKDAY_SHORT.map((label, idx) => {
                  const rate = focusedStats.weekdayRates[idx];
                  const isBest = focusedStats.bestWeekday === idx && rate >= 0;
                  const isWorst =
                    focusedStats.worstWeekday === idx &&
                    focusedStats.worstWeekday !== focusedStats.bestWeekday &&
                    rate >= 0;
                  return (
                    <div key={label} className="flex items-center gap-2.5 text-xs">
                      <span className="w-8 text-[var(--text-muted)] font-medium">
                        {label}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-[width]"
                          style={{
                            width: `${Math.max(0, rate)}%`,
                            backgroundColor: isBest
                              ? 'var(--accent)'
                              : isWorst
                                ? 'var(--warning)'
                                : focusedHabit.color,
                          }}
                        />
                      </div>
                      <span className="w-10 text-right font-semibold tabular-nums">
                        {rate < 0 ? '—' : `${rate}%`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5">
              <h3 className="text-sm font-semibold mb-2.5">Motivos de pulo</h3>
              {focusedStats.totalSkipped === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Nenhum pulo registrado neste hábito.</p>
              ) : (
                <div className="space-y-1.5">
                  {(Object.keys(SKIP_REASON_LABELS) as SkipReasonTag[])
                    .filter((tag) => focusedStats.skipReasons[tag] > 0)
                    .map((tag) => (
                      <div
                        key={tag}
                        className="flex items-center justify-between text-xs py-1"
                      >
                        <span className="text-[var(--text-secondary)]">
                          {SKIP_REASON_LABELS[tag].emoji} {SKIP_REASON_LABELS[tag].label}
                        </span>
                        <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                          {focusedStats.skipReasons[tag]}x
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Wellness × Habits Cross-Insights Summary */}
      {wellnessCorrelations.length > 0 && (
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
            <div className="flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-[var(--danger-text)]" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold">
                  Cruzamento: Bem-estar & Sintomas × Hábitos
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Principais associações encontradas entre seus hábitos e sinais físicos/mentais
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenWellness}
              className="inline-flex items-center gap-1 min-h-9 px-2 text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer shrink-0"
            >
              Ver análise completa
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {wellnessCorrelations.map((c) => {
              const isBeneficial =
                c.signalPolarity === 'positive' ? c.signalLift > 0 : c.signalLift < 0;
              return (
                <div
                  key={`${c.signalId}-${c.habitId}`}
                  className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] flex flex-col justify-between gap-2"
                >
                  <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    Quando você cumpre{' '}
                    <strong>
                      {c.habitIcon} {c.habitName}
                    </strong>
                    ,{' '}
                    <strong>
                      {c.signalIcon} {c.signalName}
                    </strong>{' '}
                    ocorre em{' '}
                    <span className="font-bold text-[var(--text-primary)] tabular-nums">
                      {c.signalRateWhenHabitDone}%
                    </span>{' '}
                    dos dias (vs <span className="tabular-nums">{c.signalRateWhenHabitMissed}%</span> quando não cumpre).
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)] tabular-nums">{c.sampleSize} dias analisados</span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold tabular-nums ${
                        isBeneficial
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'bg-[var(--danger-soft)] text-[var(--danger-text)]'
                      }`}
                    >
                      {c.signalLift > 0 ? '+' : ''}
                      {c.signalLift} pp
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Correlations Panel */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-3">
          <GitCompareArrows className="w-4 h-4 text-[var(--accent-text)]" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold">Correlações entre Hábitos (últimos 90 dias)</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Como cumprir um hábito influencia sua chance de cumprir outro no mesmo dia
            </p>
          </div>
        </div>

        {correlations.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)] py-3">
            Continue registrando por algumas semanas para descobrirmos padrões estatísticos entre seus hábitos.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {correlations.map((c) => {
              const positive = c.lift > 0;
              return (
                <div
                  key={`${c.habitAId}-${c.habitBId}`}
                  className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] flex flex-col justify-between gap-2"
                >
                  <div className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    Nos dias em que você faz <strong>{c.habitAName}</strong>, você cumpre{' '}
                    <strong>{c.habitBName}</strong>{' '}
                    <span className="font-bold text-[var(--accent-text)] tabular-nums">
                      {c.rateWhenADone}%
                    </span>{' '}
                    das vezes (vs <span className="tabular-nums">{c.rateWhenAMissed}%</span> quando não faz).
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-muted)] tabular-nums">{c.sampleSize} dias analisados</span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold tabular-nums ${
                        positive
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                          : 'bg-[var(--danger-soft)] text-[var(--danger-text)]'
                      }`}
                    >
                      {positive ? '+' : ''}
                      {c.lift} pp
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
