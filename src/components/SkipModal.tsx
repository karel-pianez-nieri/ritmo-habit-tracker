import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarRange, FastForward, ShieldCheck, X } from 'lucide-react';
import {
  SKIP_REASON_LABELS,
  type Habit,
  type HabitEntry,
  type SkipReasonTag,
} from '../types/habit';
import { formatDateLong, getDateRange, getMonthKey } from '../utils/dates';
import { getSkipsInMonth } from '../utils/habitEngine';
import { skipHabitRange } from '../db/actions';

interface SkipModalProps {
  habit: Habit;
  initialDate: string;
  entries: HabitEntry[];
  onClose: () => void;
}

export const SkipModal: React.FC<SkipModalProps> = ({
  habit,
  initialDate,
  entries,
  onClose,
}) => {
  const [isRange, setIsRange] = useState(false);
  const [startDate, setStartDate] = useState(initialDate);
  const [endDate, setEndDate] = useState(initialDate);
  const [reason, setReason] = useState<SkipReasonTag>('health');
  const [note, setNote] = useState('');

  const targetDates = useMemo(() => {
    return isRange ? getDateRange(startDate, endDate) : [startDate];
  }, [isRange, startDate, endDate]);

  // Check monthly skip limit across all affected months
  const quotaStatus = useMemo(() => {
    const limit = habit.monthlySkipLimit;
    if (limit === null || limit === undefined) {
      return { hasLimit: false, exceeded: false, usedInStartMonth: 0, limit: 0 };
    }

    const monthKey = getMonthKey(startDate);
    const alreadyUsed = getSkipsInMonth(habit.id, monthKey, entries);
    // Count new skips in that month
    const existingSet = new Set(
      entries
        .filter((e) => e.habitId === habit.id && e.status === 'skipped')
        .map((e) => e.date)
    );
    const newlyAddedInMonth = targetDates.filter(
      (d) => d.startsWith(monthKey) && !existingSet.has(d)
    ).length;

    return {
      hasLimit: true,
      usedInStartMonth: alreadyUsed,
      projected: alreadyUsed + newlyAddedInMonth,
      limit,
      exceeded: alreadyUsed + newlyAddedInMonth > limit,
    };
  }, [habit, startDate, targetDates, entries]);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quotaStatus.exceeded) return;
    if (targetDates.length === 0) return;

    await skipHabitRange(
      habit.id,
      startDate,
      isRange ? endDate : startDate,
      reason,
      note
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 flex items-center justify-center">
              <FastForward className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">Pular hábito</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {habit.icon} {habit.name}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-5 space-y-4">
          {/* Info box */}
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-100 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700/70 text-xs text-zinc-700 dark:text-zinc-300">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              Pular protege sua <strong>sequência (streak)</strong> e congela o{' '}
              <strong>Habit Score</strong>. O dia não conta como feito e é excluído do denominador da taxa (%).
            </span>
          </div>

          {/* Monthly Quota Banner */}
          {quotaStatus.hasLimit && (
            <div
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs border ${
                quotaStatus.exceeded
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                  : 'bg-zinc-100 dark:bg-zinc-800/80 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              <div className="flex items-center gap-2">
                {quotaStatus.exceeded && <AlertTriangle className="w-4 h-4 shrink-0" />}
                <span>
                  {quotaStatus.exceeded
                    ? `Limite mensal atingido (${quotaStatus.usedInStartMonth}/${quotaStatus.limit} pulos). Ajuste o limite na edição do hábito se necessário.`
                    : `Cota mensal de pulos:`}
                </span>
              </div>
              {!quotaStatus.exceeded && (
                <span className="font-semibold">
                  {quotaStatus.usedInStartMonth} / {quotaStatus.limit} usados
                </span>
              )}
            </div>
          )}

          {/* Mode Toggle: Single day vs Range */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {isRange ? 'Período de pulo' : formatDateLong(startDate)}
            </span>
            <button
              type="button"
              onClick={() => {
                setIsRange((r) => !r);
                setEndDate(startDate);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <CalendarRange className="w-3.5 h-3.5" />
              {isRange ? 'Pular apenas 1 dia' : 'Pular um período (ex: férias)'}
            </button>
          </div>

          {isRange && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">De</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (e.target.value > endDate) setEndDate(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Até</label>
                <input
                  type="date"
                  min={startDate}
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs"
                />
              </div>
            </div>
          )}

          {/* Reason Tags */}
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              Motivo
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(SKIP_REASON_LABELS) as SkipReasonTag[]).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setReason(tag)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                    reason === tag
                      ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900/10 dark:bg-zinc-100/10 text-zinc-900 dark:text-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <span>{SKIP_REASON_LABELS[tag].emoji}</span>
                  <span>{SKIP_REASON_LABELS[tag].label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Nota (opcional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex: Exame de sangue em jejum às 7h"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={quotaStatus.exceeded || targetDates.length === 0}
              className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 disabled:opacity-40 text-white dark:text-zinc-900 text-xs sm:text-sm font-medium transition cursor-pointer disabled:cursor-not-allowed"
            >
              Confirmar pulo{targetDates.length > 1 ? ` (${targetDates.length} dias)` : ''}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
