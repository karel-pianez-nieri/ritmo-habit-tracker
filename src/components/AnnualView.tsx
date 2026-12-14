import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Habit, HabitEntry } from '../types/habit';
import {
  getMonthDates,
  MONTH_FULL,
  MONTH_SHORT,
} from '../utils/dates';
import {
  buildEntryMap,
  computeDailyIntensity,
  getEntry,
  isHabitScheduledOnDate,
} from '../utils/habitEngine';
import { useToday } from '../hooks/useToday';
import { Heatmap } from './Heatmap';

interface AnnualViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  entryMap?: Map<string, HabitEntry>;
  onJumpToDay: (dateStr: string) => void;
}

export const AnnualView: React.FC<AnnualViewProps> = ({
  habits,
  entries,
  entryMap: providedEntryMap,
  onJumpToDay,
}) => {
  const today = useToday();
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const [selectedHabitId, setSelectedHabitId] = useState<string>('all');

  const entryMap = useMemo(
    () => providedEntryMap ?? buildEntryMap(entries),
    [providedEntryMap, entries]
  );
  const selectedHabit = useMemo(
    () => habits.find((h) => h.id === selectedHabitId) ?? null,
    [habits, selectedHabitId]
  );

  // Month-by-month breakdown for the selected year
  const monthlyBreakdown = useMemo(() => {
    return Array.from({ length: 12 }, (_, mIdx) => {
      const dates = getMonthDates(year, mIdx);
      let completed = 0;
      let skipped = 0;
      let expected = 0;

      for (const d of dates) {
        if (d > today) continue;
        if (selectedHabit) {
          const e = getEntry(entryMap, selectedHabit.id, d);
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

      if (
        selectedHabit?.frequencyType === 'monthly_target' &&
        dates.some((d) => d <= today && d >= selectedHabit.createdAt)
      ) {
        expected = selectedHabit.targetCount ?? 4;
      } else if (selectedHabit?.frequencyType === 'weekly_target') {
        const activeDays = dates.filter((d) => d <= today && d >= selectedHabit.createdAt).length;
        expected =
          activeDays > 0
            ? Math.max(1, Math.round((activeDays / 7) * (selectedHabit.targetCount ?? 3)))
            : 0;
      }

      const rate = expected > 0 ? Math.min(100, Math.round((completed / expected) * 100)) : 0;
      return {
        monthIndex: mIdx,
        name: MONTH_SHORT[mIdx],
        fullName: MONTH_FULL[mIdx],
        completed,
        skipped,
        expected,
        rate,
      };
    });
  }, [year, today, selectedHabit, habits, entryMap]);

  const yearTotals = useMemo(() => {
    let completed = 0;
    let skipped = 0;
    let expected = 0;
    let bestMonth: (typeof monthlyBreakdown)[0] | null = null;

    for (const m of monthlyBreakdown) {
      completed += m.completed;
      skipped += m.skipped;
      expected += m.expected;
      if (m.expected > 0 && (!bestMonth || m.rate > bestMonth.rate)) {
        bestMonth = m;
      }
    }

    const avgRate = expected > 0 ? Math.min(100, Math.round((completed / expected) * 100)) : 0;
    return { completed, skipped, avgRate, bestMonth };
  }, [monthlyBreakdown]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div
            role="group"
            aria-label="Selecionar ano"
            className="flex items-center gap-1 bg-[var(--surface-subtle)] rounded-xl p-1"
          >
            <button
              type="button"
              onClick={() => setYear((y) => y - 1)}
              aria-label="Ano anterior"
              className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-card)] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="px-3 py-1 text-sm font-semibold tabular-nums">{year}</span>
            <button
              type="button"
              onClick={() => setYear((y) => y + 1)}
              aria-label="Próximo ano"
              className="min-w-10 min-h-10 sm:min-w-8 sm:min-h-8 rounded-lg flex items-center justify-center hover:bg-[var(--surface-card)] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Visão Anual</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Mapa de calor de 365 dias e evolução mensal
            </p>
          </div>
        </div>

        <select
          value={selectedHabitId}
          aria-label="Selecionar hábito para visão anual"
          onChange={(e) => setSelectedHabitId(e.target.value)}
          className="px-3 min-h-10 rounded-xl text-xs sm:text-sm font-medium bg-[var(--surface-subtle)] border border-[var(--border-subtle)]"
        >
          <option value="all">📊 Mapa de Calor Geral (Todos os hábitos)</option>
          {habits.map((h) => (
            <option key={h.id} value={h.id}>
              {h.icon} {h.name} {h.archived ? '(Arquivado)' : ''}
            </option>
          ))}
        </select>
      </div>

      {/* Year Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4">
          <div className="text-xs text-[var(--text-muted)]">Consistência no ano</div>
          <div className="text-2xl font-semibold mt-0.5 text-[var(--accent-text)] tabular-nums">
            {yearTotals.avgRate}%
          </div>
        </div>
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4">
          <div className="text-xs text-[var(--text-muted)]">Total de check-ins</div>
          <div className="text-2xl font-semibold mt-0.5 text-[var(--text-primary)] tabular-nums">
            {yearTotals.completed}
          </div>
        </div>
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4">
          <div className="text-xs text-[var(--text-muted)]">Dias pulados (protegidos)</div>
          <div className="text-2xl font-semibold mt-0.5 text-[var(--text-secondary)] tabular-nums">
            {yearTotals.skipped}
          </div>
        </div>
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4">
          <div className="text-xs text-[var(--text-muted)]">Melhor mês</div>
          <div className="text-lg font-semibold mt-1 truncate">
            {yearTotals.bestMonth
              ? `${yearTotals.bestMonth.fullName} (${yearTotals.bestMonth.rate}%)`
              : '—'}
          </div>
        </div>
      </div>

      {/* Main 365-Day Heatmap */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold">
              {selectedHabit
                ? `${selectedHabit.icon} ${selectedHabit.name} — ${year}`
                : `Frequência Geral — ${year}`}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Toque em qualquer quadrado para abrir aquele dia
            </p>
          </div>
        </div>

        <Heatmap
          year={year}
          habits={habits}
          entries={entries}
          entryMap={entryMap}
          habit={selectedHabit}
          onSelectDate={(d) => {
            if (d <= today) onJumpToDay(d);
          }}
        />
      </div>

      {/* Month-by-Month Bar Chart */}
      <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-4 sm:p-5">
        <h2 className="text-sm font-semibold mb-4">Consistência mês a mês ({year})</h2>
        <div className="grid grid-cols-12 gap-1 sm:gap-3 items-end h-44 pt-4">
          {monthlyBreakdown.map((m) => (
            <div key={m.monthIndex} className="flex flex-col items-center h-full justify-end group">
              <div className="text-[10px] sm:text-[11px] font-semibold text-[var(--text-muted)] mb-1 tabular-nums">
                {m.expected > 0 ? `${m.rate}%` : ''}
              </div>
              <div className="w-full max-w-[32px] flex-1 flex items-end bg-[var(--surface-subtle)] rounded-lg overflow-hidden">
                <div
                  className="w-full rounded-t-lg transition-[height] duration-300"
                  style={{
                    height: `${m.rate}%`,
                    backgroundColor: selectedHabit ? selectedHabit.color : 'var(--accent)',
                    opacity: m.expected > 0 ? 1 : 0.2,
                  }}
                  title={`${m.fullName}: ${m.completed}/${m.expected} (${m.rate}%) • ${m.skipped} pulos`}
                />
              </div>
              <span className="text-[11px] text-[var(--text-muted)] mt-1.5">
                {m.name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
