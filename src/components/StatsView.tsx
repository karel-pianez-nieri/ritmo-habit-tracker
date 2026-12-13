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
import { addDays, getDateRange, todayStr, WEEKDAY_SHORT } from '../utils/dates';
import {
  buildEntryMap,
  computeDailyIntensity,
  computeHabitCorrelations,
  getFrequencyLabel,
} from '../utils/habitEngine';
import { computeWellnessHabitCorrelations } from '../utils/wellnessEngine';
import { Heatmap } from './Heatmap';

interface StatsViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  signals: WellnessSignal[];
  signalLogs: SignalLog[];
  statsMap: Map<string, HabitStats>;
  onJumpToDay: (dateStr: string) => void;
  onOpenWellness: () => void;
}

export const StatsView: React.FC<StatsViewProps> = ({
  habits,
  entries,
  signals,
  signalLogs,
  statsMap,
  onJumpToDay,
  onOpenWellness,
}) => {
  const today = todayStr();
  const currentYear = new Date().getFullYear();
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

  const entryMap = useMemo(() => buildEntryMap(entries), [entries]);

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

  // 30-day global consistency trend
  const trend30d = useMemo(() => {
    const dates = getDateRange(addDays(today, -29), today);
    return dates.map((d) => {
      const info = computeDailyIntensity(d, activeHabits, entryMap);
      return {
        date: d,
        pct: Math.round(info.ratio * 100),
        skipped: info.skipped,
        scheduled: info.scheduled,
        isFailure: info.scheduled > 0 && info.ratio === 0 && d < today,
      };
    });
  }, [today, activeHabits, entryMap]);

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
      <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-12 text-center">
        <Activity className="w-10 h-10 text-zinc-400 mx-auto mb-3" />
        <h2 className="text-base font-semibold">Sem dados para estatísticas ainda</h2>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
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
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Habit Score (0–100), sequências protegidas, tendências, dias da semana e correlações
          </p>
        </div>

        <button
          onClick={() => setShowFormulas((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 text-xs font-medium text-zinc-600 dark:text-zinc-300 transition cursor-pointer self-start sm:self-auto"
        >
          <HelpCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          {showFormulas ? 'Ocultar fórmulas' : 'Como os cálculos funcionam?'}
        </button>
      </div>

      {/* Collapsible Formula & Source Methodology Panel */}
      {showFormulas && (
        <div className="bg-zinc-100/80 dark:bg-zinc-900/90 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-4 sm:p-5 space-y-3 text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
          <div className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">
            Fórmulas e fontes das métricas
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                1. Habit Score Médio (0–100)
              </div>
              <p>
                Usa <strong>Média Móvel Exponencial</strong> (estilo Loop Habit Tracker) para cada hábito ativo:
                dia concluído soma <code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">S = S·m + (1−m)</code>;
                falha decai suavemente <code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">S = S·m</code>;
                e <strong>pulo congela</strong> a nota (<code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">S = S</code>),
                com <code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">m = 0,5^(√f / 13)</code> ajustado à frequência semanal <em>f</em>.
                O card mostra a média simples entre todos os hábitos ativos.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                2. Consistência (30d)
              </div>
              <p>
                Média das taxas de conclusão dos últimos 30 dias entre todos os hábitos ativos.
                Para cada hábito: <code className="px-1 rounded bg-zinc-200/80 dark:bg-zinc-800">concluídos ÷ (agendados − pulados)</code>.
                Dias passados não registrados sem justificativa contam no denominador como falha.
              </p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-amber-600 dark:text-amber-400">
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
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Habit Score Médio</span>
            <Activity className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-400">
            {globalKpis.avgScore}
            <span className="text-xs font-normal text-zinc-400"> / 100</span>
          </div>
          <div className="text-[11px] text-zinc-400 mt-1">
            Média EWMA ({activeHabits.length} hábitos ativos)
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Consistência (30d)</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold mt-1 text-zinc-900 dark:text-zinc-100">
            {globalKpis.avg30d}%
          </div>
          <div className="text-[11px] text-zinc-400 mt-1">
            Média dos hábitos ativos (30d)
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Maior Sequência</span>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold mt-1 text-amber-600 dark:text-amber-400">
            {globalKpis.bestStreak}
            <span className="text-xs font-normal text-zinc-400 ml-1">{bestStreakUnit}</span>
          </div>
          <div className="text-[11px] text-zinc-400 mt-1 truncate">
            {globalKpis.bestStreakHabit
              ? `${globalKpis.bestStreakHabit.icon} ${globalKpis.bestStreakHabit.name} (recorde)`
              : 'Recorde geral'}
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
            <span>Pulos Protegidos</span>
            <FastForward className="w-4 h-4 text-zinc-500" />
          </div>
          <div className="text-2xl font-bold mt-1 text-zinc-700 dark:text-zinc-200">
            {globalKpis.totalSkips}
          </div>
          <div className="text-[11px] text-zinc-400 mt-1">
            Dias justificados (todos os hábitos)
          </div>
        </div>
      </div>

      {/* 30-Day Global Trend */}
      <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-sm font-semibold">Tendência dos últimos 30 dias</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Percentual diário de hábitos cumpridos (pulos excluídos do denominador; dias sem registro contam como falha)
            </p>
          </div>
        </div>
        <div className="flex items-end gap-1 h-32">
          {trend30d.map((pt) => {
            const barColor = pt.isFailure
              ? 'bg-rose-500/80'
              : pt.scheduled === 0
                ? 'bg-zinc-200 dark:bg-zinc-800'
                : pt.pct >= 90
                  ? 'bg-emerald-600 dark:bg-emerald-400'
                  : pt.pct >= 50
                    ? 'bg-emerald-400/85 dark:bg-emerald-600'
                    : pt.pct > 0
                      ? 'bg-amber-400 dark:bg-amber-500/80'
                      : 'bg-zinc-200 dark:bg-zinc-800';
            return (
              <button
                key={pt.date}
                onClick={() => onJumpToDay(pt.date)}
                className="flex-1 h-full flex flex-col justify-end group cursor-pointer"
                title={`${pt.date}: ${
                  pt.isFailure
                    ? '0% — Falha (não registrado)'
                    : pt.scheduled === 0
                      ? 'Sem hábitos agendados'
                      : `${pt.pct}%`
                }${pt.skipped > 0 ? ` (${pt.skipped} pulado)` : ''}`}
              >
                <div
                  className={`w-full rounded-t-sm transition-all group-hover:opacity-80 ${barColor}`}
                  style={{ height: `${pt.isFailure ? 14 : Math.max(6, pt.pct)}%` }}
                />
              </button>
            );
          })}
        </div>
        <div className="flex justify-between text-[10px] text-zinc-400 mt-2">
          <span>30 dias atrás</span>
          <span>15 dias atrás</span>
          <span>Hoje</span>
        </div>

        {/* Color Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 text-[11px] text-zinc-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 dark:bg-emerald-400 inline-block" />
            ≥ 90% (Excelente)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-400/85 dark:bg-emerald-600 inline-block" />
            50% – 89% (Bom)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-amber-400 dark:bg-amber-500/80 inline-block" />
            1% – 49% (Parcial)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-rose-500/80 inline-block" />
            0% (Falha / Não registrado)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-zinc-200 dark:bg-zinc-800 inline-block" />
            Pendente / Sem agendados
          </span>
        </div>
      </div>

      {/* Habit Score Overview Table */}
      <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">Desempenho por Hábito</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Clique em um hábito para inspecionar o mapa de calor individual e dias da semana abaixo
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-zinc-400 border-b border-zinc-100 dark:border-zinc-800/70">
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
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/60 text-sm">
              {habits.map((h) => {
                const s = statsMap.get(h.id);
                if (!s) return null;
                const isSelected = focusedHabit?.id === h.id;
                return (
                  <tr
                    key={h.id}
                    onClick={() => setFocusedHabitId(h.id)}
                    className={`cursor-pointer transition ${
                      isSelected
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25'
                        : 'hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-sm shrink-0"
                          style={{ backgroundColor: `${h.color}22` }}
                        >
                          {h.icon}
                        </span>
                        <div>
                          <div className="font-medium text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5">
                            {h.name}
                            {h.archived && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-500">
                                Arquivado
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-zinc-400">
                            {getFrequencyLabel(h)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${s.habitScore}%`,
                              backgroundColor: h.color,
                            }}
                          />
                        </div>
                        <span className="text-xs font-bold">{s.habitScore}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600 dark:text-amber-400">
                          <Flame className="w-3.5 h-3.5" />
                          {s.currentStreak}
                        </span>
                        <span className="text-zinc-400">(rec. {s.bestStreak})</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right text-xs font-medium">
                      {s.completionRate7d}%
                    </td>
                    <td className="py-3 px-3 text-right text-xs font-semibold">
                      {s.completionRate30d}%
                    </td>
                    <td className="py-3 px-3 text-right text-xs text-zinc-500 dark:text-zinc-400">
                      {s.completionRateYear}%
                    </td>
                    <td className="py-3 px-3 text-right text-xs text-zinc-600 dark:text-zinc-300 font-medium">
                      {s.totalSkipped}
                      {h.monthlySkipLimit !== null && h.monthlySkipLimit !== undefined && (
                        <span className="text-[10px] text-zinc-400 ml-1">
                          ({s.skipsThisMonth}/{h.monthlySkipLimit} mês)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-zinc-600 dark:text-zinc-300">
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
          <div className="lg:col-span-2 bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">{focusedHabit.icon}</span>
                <div>
                  <h3 className="text-sm font-semibold">{focusedHabit.name}</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Mapa de calor individual ({currentYear}) • Habit Score {focusedStats.habitScore}/100
                  </p>
                </div>
              </div>
              {focusedHabit.unit && focusedStats.averageQuantity > 0 && (
                <div className="text-right text-xs">
                  <div className="text-zinc-400">Média por registro</div>
                  <div className="font-semibold">
                    {focusedStats.averageQuantity} {focusedHabit.unit}
                  </div>
                </div>
              )}
            </div>
            <Heatmap
              year={currentYear}
              habits={habits}
              entries={entries}
              habit={focusedHabit}
              compact
              onSelectDate={(d) => {
                if (d <= today) onJumpToDay(d);
              }}
            />
          </div>

          {/* Weekday Breakdown + Skip Reasons */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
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
                      <span className="w-8 text-zinc-500 dark:text-zinc-400 font-medium">
                        {label}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.max(0, rate)}%`,
                            backgroundColor: isBest
                              ? '#10b981'
                              : isWorst
                                ? '#f59e0b'
                                : focusedHabit.color,
                          }}
                        />
                      </div>
                      <span className="w-10 text-right font-semibold">
                        {rate < 0 ? '—' : `${rate}%`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
              <h3 className="text-sm font-semibold mb-2.5">Motivos de pulo</h3>
              {focusedStats.totalSkipped === 0 ? (
                <p className="text-xs text-zinc-400">Nenhum pulo registrado neste hábito.</p>
              ) : (
                <div className="space-y-1.5">
                  {(Object.keys(SKIP_REASON_LABELS) as SkipReasonTag[])
                    .filter((tag) => focusedStats.skipReasons[tag] > 0)
                    .map((tag) => (
                      <div
                        key={tag}
                        className="flex items-center justify-between text-xs py-1"
                      >
                        <span className="text-zinc-600 dark:text-zinc-300">
                          {SKIP_REASON_LABELS[tag].emoji} {SKIP_REASON_LABELS[tag].label}
                        </span>
                        <span className="font-semibold text-zinc-800 dark:text-zinc-200">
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
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <HeartPulse className="w-4 h-4 text-rose-500" />
              <div>
                <h2 className="text-sm font-semibold">
                  Cruzamento: Bem-estar & Sintomas × Hábitos
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Principais associações encontradas entre seus hábitos e sinais físicos/mentais
                </p>
              </div>
            </div>
            <button
              onClick={onOpenWellness}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
            >
              Ver análise completa
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {wellnessCorrelations.map((c) => {
              const isBeneficial =
                c.signalPolarity === 'positive' ? c.signalLift > 0 : c.signalLift < 0;
              return (
                <div
                  key={`${c.signalId}-${c.habitId}`}
                  className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/70 dark:border-zinc-800 flex flex-col justify-between gap-2"
                >
                  <div className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                    Quando você cumpre{' '}
                    <strong>
                      {c.habitIcon} {c.habitName}
                    </strong>
                    ,{' '}
                    <strong>
                      {c.signalIcon} {c.signalName}
                    </strong>{' '}
                    ocorre em{' '}
                    <span className="font-bold text-zinc-900 dark:text-zinc-100">
                      {c.signalRateWhenHabitDone}%
                    </span>{' '}
                    dos dias (vs {c.signalRateWhenHabitMissed}% quando não cumpre).
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400">{c.sampleSize} dias analisados</span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold ${
                        isBeneficial
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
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
      <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-3">
          <GitCompareArrows className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <div>
            <h2 className="text-sm font-semibold">Correlações entre Hábitos (últimos 90 dias)</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Como cumprir um hábito influencia sua chance de cumprir outro no mesmo dia
            </p>
          </div>
        </div>

        {correlations.length === 0 ? (
          <p className="text-xs text-zinc-400 py-3">
            Continue registrando por algumas semanas para descobrirmos padrões estatísticos entre seus hábitos.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {correlations.map((c) => {
              const positive = c.lift > 0;
              return (
                <div
                  key={`${c.habitAId}-${c.habitBId}`}
                  className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/70 dark:border-zinc-800 flex flex-col justify-between gap-2"
                >
                  <div className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                    Nos dias em que você faz <strong>{c.habitAName}</strong>, você cumpre{' '}
                    <strong>{c.habitBName}</strong>{' '}
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {c.rateWhenADone}%
                    </span>{' '}
                    das vezes (vs {c.rateWhenAMissed}% quando não faz).
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-400">{c.sampleSize} dias analisados</span>
                    <span
                      className={`px-2 py-0.5 rounded-md font-semibold ${
                        positive
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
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
