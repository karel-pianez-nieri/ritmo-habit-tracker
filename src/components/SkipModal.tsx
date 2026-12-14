import React, { useId, useMemo, useState } from 'react';
import { AlertTriangle, CalendarRange, FastForward, ShieldCheck } from 'lucide-react';
import {
  SKIP_REASON_LABELS,
  type Habit,
  type HabitEntry,
  type SkipReasonTag,
} from '../types/habit';
import { formatDateLong, getDateRange, getMonthKey } from '../utils/dates';
import { getSkipsInMonth } from '../utils/habitEngine';
import { skipHabitRange } from '../db/actions';
import { Modal } from './ui/Modal';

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
  const uid = useId();
  const titleId = `${uid}-title`;
  const fromId = `${uid}-from`;
  const toId = `${uid}-to`;
  const noteId = `${uid}-note`;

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
    <Modal
      titleId={titleId}
      onClose={onClose}
      maxWidthClass="max-w-md"
      headerContent={
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--surface-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0">
            <FastForward className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 id={titleId} className="text-sm font-semibold">
              Pular hábito
            </h2>
            <p className="text-xs text-[var(--text-muted)] truncate">
              {habit.icon} {habit.name}
            </p>
          </div>
        </div>
      }
    >
      <form onSubmit={handleConfirm} className="p-4 sm:p-5 space-y-4">
        {/* Info box */}
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[var(--accent-text)]" />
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
                ? 'bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300'
                : 'bg-[var(--surface-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            <div className="flex items-center gap-2">
              {quotaStatus.exceeded && <AlertTriangle className="w-4 h-4 shrink-0" />}
              <span>
                {quotaStatus.exceeded
                  ? `Limite mensal atingido (${quotaStatus.usedInStartMonth}/${quotaStatus.limit} pulos). Ajuste o limite na edição do hábito se necessário.`
                  : 'Cota mensal de pulos:'}
              </span>
            </div>
            {!quotaStatus.exceeded && (
              <span className="font-semibold tabular-nums">
                {quotaStatus.usedInStartMonth} / {quotaStatus.limit} usados
              </span>
            )}
          </div>
        )}

        {/* Mode Toggle: Single day vs Range */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {isRange ? 'Período de pulo' : formatDateLong(startDate)}
          </span>
          <button
            type="button"
            onClick={() => {
              setIsRange((r) => !r);
              setEndDate(startDate);
            }}
            className="inline-flex items-center gap-1.5 min-h-9 px-2 rounded-lg text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
          >
            <CalendarRange className="w-3.5 h-3.5" />
            {isRange ? 'Pular apenas 1 dia' : 'Pular um período (ex: férias)'}
          </button>
        </div>

        {isRange && (
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor={fromId} className="block text-xs text-[var(--text-muted)] mb-1">
                De
              </label>
              <input
                id={fromId}
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (e.target.value > endDate) setEndDate(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-subtle)] text-xs"
              />
            </div>
            <div>
              <label htmlFor={toId} className="block text-xs text-[var(--text-muted)] mb-1">
                Até
              </label>
              <input
                id={toId}
                type="date"
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface-subtle)] text-xs"
              />
            </div>
          </div>
        )}

        {/* Reason Tags */}
        <div>
          <span className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            Motivo
          </span>
          <div role="group" aria-label="Motivo do pulo" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(Object.keys(SKIP_REASON_LABELS) as SkipReasonTag[]).map((tag) => (
              <button
                key={tag}
                type="button"
                aria-pressed={reason === tag}
                onClick={() => setReason(tag)}
                className={`flex items-center gap-2 px-3 min-h-10 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  reason === tag
                    ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900/10 dark:bg-zinc-100/10 text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[var(--border-strong)]'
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
          <label htmlFor={noteId} className="block text-xs font-medium text-[var(--text-muted)] mb-1">
            Nota (opcional)
          </label>
          <input
            id={noteId}
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ex: Exame de sangue em jejum às 7h"
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] text-sm"
            autoFocus
          />
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 min-h-10 rounded-xl text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={quotaStatus.exceeded || targetDates.length === 0}
            className="px-4 min-h-10 rounded-xl bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 disabled:opacity-40 text-white dark:text-zinc-900 text-xs sm:text-sm font-medium transition-opacity cursor-pointer disabled:cursor-not-allowed"
          >
            Confirmar pulo{targetDates.length > 1 ? ` (${targetDates.length} dias)` : ''}
          </button>
        </div>
      </form>
    </Modal>
  );
};
