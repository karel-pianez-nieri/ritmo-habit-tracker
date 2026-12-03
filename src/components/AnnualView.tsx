import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Habit, HabitEntry } from '../types/habit';
import {
  getMonthDates,
  MONTH_FULL,
  MONTH_SHORT,
  todayStr,
} from '../utils/dates';
import {
  buildEntryMap,
  computeDailyIntensity,
  getEntry,
  isHabitScheduledOnDate,
} from '../utils/habitEngine';
import { Heatmap } from './Heatmap';

interface AnnualViewProps {
  habits: Habit[];
  entries: HabitEntry[];
  onJumpToDay: (dateStr: string) => void;
}

export const AnnualView: React.FC<AnnualViewProps> = ({
  habits,
  entries,
  onJumpToDay,
}) => {
  const today = todayStr();
  const [year, setYear] = useState(new Date().getFullYear());
  const [selectedHabitId, setSelectedHabitId] = useState<string>('all');

  const entryMap = useMemo(() => buildEntryMap(entries), [entries]);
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

      if (selectedHabit?.frequencyType === 'monthly_target' && dates.some((d) => d <= today && d >= selectedHabit.createdAt)) {
        expected = selectedHabit.targetCount ?? 4;
      } else if (selectedHabit?.frequencyType === 'weekly_target') {
        const activeDays = dates.filter((d) => d <= today && d >= selectedHabit.createdAt).length;
        expected = activeDays > 0 ? Math.max(1, Math.round((activeDays / 7) * (selectedHabit.targetCount ?? 3))) : 0;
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800/80 rounded-xl p-1">
            <button
              onClick={() => setYear((y) => y - 1)}
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 py-1 text-sm font-semibold">{year}</span>
            <button
              onClick={() => setYear((y) => y + 1)}
              className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-zinc-700 transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Visão Anual</h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Mapa de calor de 365 dias e evolução mensal
            </p>
          </div>
        </div>

        <select
          value={selectedHabitId}
          onChange={(e) => setSelectedHabitId(e.target.value)}
          className="px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-zinc-100 dark:bg-zinc-800 border border-transparent focus:border-emerald-500 focus:outline-none"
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
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Consistência no ano</div>
          <div className="text-2xl font-semibold mt-0.5 text-emerald-600 dark:text-emerald-400">
            {yearTotals.avgRate}%
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Total de check-ins</div>
          <div className="text-2xl font-semibold mt-0.5 text-zinc-900 dark:text-zinc-100">
            {yearTotals.completed}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Dias pulados (protegidos)</div>
          <div className="text-2xl font-semibold mt-0.5 text-zinc-600 dark:text-zinc-300">
            {yearTotals.skipped}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Melhor mês</div>
          <div className="text-lg font-semibold mt-1 truncate">
            {yearTotals.bestMonth
              ? `${yearTotals.bestMonth.fullName} (${yearTotals.bestMonth.rate}%)`
              : '—'}
          </div>
        </div>
      </div>

      {/* Main 365-Day Heatmap */}
      <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-semibold">
              {selectedHabit
                ? `${selectedHabit.icon} ${selectedHabit.name} — ${year}`
                : `Frequência Geral — ${year}`}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Clique em qualquer quadrado para abrir aquele dia
            </p>
          </div>
        </div>

        <Heatmap
          year={year}
          habits={habits}
          entries={entries}
          habit={selectedHabit}
          onSelectDate={(d) => {
            if (d <= today) onJumpToDay(d);
          }}
        />
      </div>

      {/* Month-by-Month Bar Chart */}
      <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-4 sm:p-5">
        <h2 className="text-sm font-semibold mb-4">Consistência mês a mês ({year})</h2>
        <div className="grid grid-cols-12 gap-1.5 sm:gap-3 items-end h-44 pt-4">
          {monthlyBreakdown.map((m) => (
            <div key={m.monthIndex} className="flex flex-col items-center h-full justify-end group">
              <div className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1 opacity-80 group-hover:opacity-100">
                {m.expected > 0 ? `${m.rate}%` : ''}
              </div>
              <div className="w-full max-w-[32px] flex-1 flex items-end bg-zinc-100 dark:bg-zinc-800/70 rounded-lg overflow-hidden">
                <div
                  className="w-full rounded-t-lg transition-all duration-300"
                  style={{
                    height: `${m.rate}%`,
                    backgroundColor: selectedHabit ? selectedHabit.color : '#10b981',
                    opacity: m.expected > 0 ? 1 : 0.15,
                  }}
                  title={`${m.fullName}: ${m.completed}/${m.expected} (${m.rate}%) • ${m.skipped} pulos`}
                />
              </div>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5">
                {m.name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
