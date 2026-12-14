import React, { useId, useState } from 'react';
import { Archive, FastForward, Trash2 } from 'lucide-react';
import {
  HABIT_COLORS,
  HABIT_ICONS,
  TIME_OF_DAY_LABELS,
  type Category,
  type FrequencyType,
  type Habit,
  type HabitType,
  type TimeOfDay,
} from '../types/habit';
import { todayStr, WEEKDAY_SHORT } from '../utils/dates';
import { archiveHabit, deleteHabit, saveHabit } from '../db/actions';
import { Modal } from './ui/Modal';

interface HabitModalProps {
  habit?: Habit | null;
  categories: Category[];
  nextOrder: number;
  onOpenSkip?: (habit: Habit) => void;
  onClose: () => void;
}

export const HabitModal: React.FC<HabitModalProps> = ({
  habit,
  categories,
  nextOrder,
  onOpenSkip,
  onClose,
}) => {
  const isEditing = Boolean(habit);
  const uid = useId();
  const titleId = `${uid}-title`;
  const nameId = `${uid}-name`;
  const descId = `${uid}-desc`;
  const goalId = `${uid}-goal`;
  const unitId = `${uid}-unit`;
  const stepId = `${uid}-step`;
  const freqId = `${uid}-freq`;
  const targetId = `${uid}-target`;
  const intervalId = `${uid}-interval`;
  const catId = `${uid}-cat`;
  const timeId = `${uid}-time`;
  const skipLimitCheckId = `${uid}-skip-check`;
  const skipLimitValId = `${uid}-skip-val`;
  const reminderId = `${uid}-reminder`;

  const [name, setName] = useState(habit?.name ?? '');
  const [description, setDescription] = useState(habit?.description ?? '');
  const [type, setType] = useState<HabitType>(habit?.type ?? 'binary');
  const [color, setColor] = useState(habit?.color ?? HABIT_COLORS[0]);
  const [icon, setIcon] = useState(habit?.icon ?? HABIT_ICONS[0]);
  const [categoryId, setCategoryId] = useState(
    habit?.categoryId ?? categories[0]?.id ?? 'cat-saude'
  );
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(habit?.timeOfDay ?? 'anytime');
  const [frequencyType, setFrequencyType] = useState<FrequencyType>(
    habit?.frequencyType ?? 'daily'
  );
  const [specificDays, setSpecificDays] = useState<number[]>(
    habit?.specificDays ?? [1, 2, 3, 4, 5]
  );
  const [targetCount, setTargetCount] = useState<number>(habit?.targetCount ?? 3);
  const [intervalDays, setIntervalDays] = useState<number>(habit?.intervalDays ?? 2);

  const [negativeMode, setNegativeMode] = useState<'zero' | 'limit'>(
    habit?.type === 'negative' && (habit.goalValue ?? 0) > 0 ? 'limit' : 'zero'
  );
  const [goalValue, setGoalValue] = useState<number>(habit?.goalValue ?? 30);
  const [unit, setUnit] = useState(habit?.unit ?? 'min');
  const [stepValue, setStepValue] = useState<number>(habit?.stepValue ?? 5);

  const [hasSkipLimit, setHasSkipLimit] = useState(
    habit?.monthlySkipLimit !== null && habit?.monthlySkipLimit !== undefined
  );
  const [monthlySkipLimit, setMonthlySkipLimit] = useState<number>(
    habit?.monthlySkipLimit ?? 3
  );
  const [reminderTime, setReminderTime] = useState(habit?.reminderTime ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const toggleDay = (day: number) => {
    setSpecificDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const computedGoal =
      type === 'quantitative'
        ? Math.max(1, goalValue)
        : type === 'negative'
          ? negativeMode === 'limit'
            ? Math.max(1, goalValue)
            : 0
          : undefined;

    const newHabit: Habit = {
      id: habit?.id ?? `habit-${crypto.randomUUID()}`,
      name: name.trim(),
      description: description.trim() || undefined,
      type,
      color,
      icon,
      categoryId,
      timeOfDay,
      frequencyType,
      specificDays: frequencyType === 'specific_days' ? specificDays : undefined,
      targetCount:
        frequencyType === 'weekly_target' || frequencyType === 'monthly_target'
          ? Math.max(1, targetCount)
          : undefined,
      intervalDays: frequencyType === 'interval' ? Math.max(2, intervalDays) : undefined,
      goalValue: computedGoal,
      unit:
        type === 'quantitative' || (type === 'negative' && negativeMode === 'limit')
          ? unit.trim() || 'un'
          : undefined,
      stepValue:
        type === 'quantitative' || (type === 'negative' && negativeMode === 'limit')
          ? Math.max(1, stepValue)
          : undefined,
      monthlySkipLimit: hasSkipLimit ? Math.max(0, monthlySkipLimit) : null,
      reminderTime: reminderTime || null,
      order: habit?.order ?? nextOrder,
      archived: habit?.archived ?? false,
      archivedAt: habit?.archivedAt ?? null,
      createdAt: habit?.createdAt ?? todayStr(),
    };

    await saveHabit(newHabit);
    onClose();
  };

  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      headerContent={
        <h2 id={titleId} className="text-base font-semibold">
          {isEditing ? 'Editar hábito' : 'Novo hábito'}
        </h2>
      }
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-5">
        {/* Name & Description */}
        <div className="space-y-3">
          <div>
            <label
              htmlFor={nameId}
              className="block text-xs font-medium text-[var(--text-muted)] mb-1"
            >
              Nome do hábito *
            </label>
            <input
              id={nameId}
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Ir à academia, Beber água, Zero açúcar..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] border border-transparent focus:border-emerald-600 text-sm"
              autoFocus
            />
          </div>

          <div>
            <label
              htmlFor={descId}
              className="block text-xs font-medium text-[var(--text-muted)] mb-1"
            >
              Descrição (opcional)
            </label>
            <input
              id={descId}
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex: Pelo menos 45 min de treino de força"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] border border-transparent focus:border-emerald-600 text-sm"
            />
          </div>
        </div>

        {/* Icon & Color */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Ícone
            </span>
            <div
              role="group"
              aria-label="Selecionar ícone do hábito"
              className="grid grid-cols-6 sm:grid-cols-8 gap-1 p-2 rounded-xl bg-[var(--surface-subtle)]"
            >
              {HABIT_ICONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setIcon(em)}
                  aria-label={`Ícone ${em}`}
                  aria-pressed={icon === em}
                  className={`min-h-9 rounded-lg flex items-center justify-center text-base transition-colors cursor-pointer ${
                    icon === em
                      ? 'bg-[var(--surface-card)] shadow-xs ring-2 ring-emerald-600 dark:ring-emerald-400'
                      : 'hover:bg-white/60 dark:hover:bg-zinc-700/50'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Cor
            </span>
            <div
              role="group"
              aria-label="Selecionar cor do hábito"
              className="flex flex-wrap gap-2.5 p-2.5 rounded-xl bg-[var(--surface-subtle)]"
            >
              {HABIT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Cor ${c}`}
                  aria-pressed={color === c}
                  className={`w-8 h-8 rounded-full transition-transform cursor-pointer ${
                    color === c
                      ? 'scale-110 ring-2 ring-offset-2 ring-zinc-900 dark:ring-white dark:ring-offset-zinc-900'
                      : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Habit Type */}
        <div>
          <span className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            Tipo de hábito
          </span>
          <div role="group" aria-label="Tipo de hábito" className="grid grid-cols-3 gap-2">
            {[
              { id: 'binary', label: 'Binário', desc: 'Feito / Não feito' },
              { id: 'quantitative', label: 'Quantitativo', desc: 'Meta numérica' },
              { id: 'negative', label: 'A Evitar', desc: 'Zero ou limite máx.' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={type === opt.id}
                onClick={() => setType(opt.id as HabitType)}
                className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  type === opt.id
                    ? 'border-emerald-600 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                    : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)]'
                }`}
              >
                <div className="text-xs font-semibold">{opt.label}</div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>

          {type === 'negative' && (
            <div className="mt-2.5 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                aria-pressed={negativeMode === 'zero'}
                onClick={() => setNegativeMode('zero')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                  negativeMode === 'zero'
                    ? 'border-amber-600 bg-amber-500/12 text-amber-800 dark:text-amber-300'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                Zero tolerância (ex: Zero açúcar)
              </button>
              <button
                type="button"
                aria-pressed={negativeMode === 'limit'}
                onClick={() => setNegativeMode('limit')}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                  negativeMode === 'limit'
                    ? 'border-amber-600 bg-amber-500/12 text-amber-800 dark:text-amber-300'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                Limite máximo (ex: ≤ 45 min)
              </button>
            </div>
          )}

          {(type === 'quantitative' || (type === 'negative' && negativeMode === 'limit')) && (
            <div className="mt-3 grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor={goalId} className="block text-xs text-[var(--text-muted)] mb-1">
                  {type === 'negative' ? 'Limite máx.' : 'Meta diária'}
                </label>
                <input
                  id={goalId}
                  type="number"
                  min={1}
                  value={goalValue}
                  onChange={(e) => setGoalValue(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--surface-subtle)] text-sm"
                />
              </div>
              <div>
                <label htmlFor={unitId} className="block text-xs text-[var(--text-muted)] mb-1">
                  Unidade
                </label>
                <input
                  id={unitId}
                  type="text"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="ml, min, pág"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--surface-subtle)] text-sm"
                />
              </div>
              <div>
                <label htmlFor={stepId} className="block text-xs text-[var(--text-muted)] mb-1">
                  Passo (+/-)
                </label>
                <input
                  id={stepId}
                  type="number"
                  min={1}
                  value={stepValue}
                  onChange={(e) => setStepValue(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--surface-subtle)] text-sm"
                />
              </div>
            </div>
          )}
        </div>

        {/* Frequency */}
        <div>
          <label
            htmlFor={freqId}
            className="block text-xs font-medium text-[var(--text-muted)] mb-1.5"
          >
            Frequência
          </label>
          <select
            id={freqId}
            value={frequencyType}
            onChange={(e) => setFrequencyType(e.target.value as FrequencyType)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] text-sm"
          >
            <option value="daily">Todos os dias</option>
            <option value="specific_days">Dias específicos da semana</option>
            <option value="weekly_target">Meta flexível semanal (X vezes/semana)</option>
            <option value="monthly_target">Meta flexível mensal (X vezes/mês)</option>
            <option value="interval">Intervalo personalizado (a cada X dias)</option>
          </select>

          {frequencyType === 'specific_days' && (
            <div role="group" aria-label="Dias específicos da semana" className="flex gap-1.5 mt-2.5">
              {WEEKDAY_SHORT.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={specificDays.includes(idx)}
                  onClick={() => toggleDay(idx)}
                  className={`flex-1 min-h-10 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    specificDays.includes(idx)
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {(frequencyType === 'weekly_target' || frequencyType === 'monthly_target') && (
            <div className="mt-2.5 flex items-center gap-2 text-sm flex-wrap">
              <label htmlFor={targetId} className="text-[var(--text-muted)]">
                Completar
              </label>
              <input
                id={targetId}
                type="number"
                min={1}
                max={frequencyType === 'weekly_target' ? 7 : 31}
                value={targetCount}
                onChange={(e) => setTargetCount(Number(e.target.value))}
                className="w-20 px-3 py-1.5 rounded-xl bg-[var(--surface-subtle)] text-center font-semibold"
              />
              <span className="text-[var(--text-muted)]">
                vezes por {frequencyType === 'weekly_target' ? 'semana' : 'mês'}
              </span>
            </div>
          )}

          {frequencyType === 'interval' && (
            <div className="mt-2.5 flex items-center gap-2 text-sm flex-wrap">
              <label htmlFor={intervalId} className="text-[var(--text-muted)]">
                Repetir a cada
              </label>
              <input
                id={intervalId}
                type="number"
                min={2}
                max={60}
                value={intervalDays}
                onChange={(e) => setIntervalDays(Number(e.target.value))}
                className="w-20 px-3 py-1.5 rounded-xl bg-[var(--surface-subtle)] text-center font-semibold"
              />
              <span className="text-[var(--text-muted)]">dias</span>
            </div>
          )}
        </div>

        {/* Category & Time of Day */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={catId}
              className="block text-xs font-medium text-[var(--text-muted)] mb-1"
            >
              Categoria
            </label>
            <select
              id={catId}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[var(--surface-subtle)] text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={timeId}
              className="block text-xs font-medium text-[var(--text-muted)] mb-1"
            >
              Período do dia
            </label>
            <select
              id={timeId}
              value={timeOfDay}
              onChange={(e) => setTimeOfDay(e.target.value as TimeOfDay)}
              className="w-full px-3 py-2.5 rounded-xl bg-[var(--surface-subtle)] text-sm"
            >
              {(['morning', 'afternoon', 'evening', 'anytime'] as TimeOfDay[]).map((t) => (
                <option key={t} value={t}>
                  {TIME_OF_DAY_LABELS[t].emoji} {TIME_OF_DAY_LABELS[t].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Skip Quota & Reminder */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
            <label
              htmlFor={skipLimitCheckId}
              className="flex items-center justify-between text-xs font-medium cursor-pointer min-h-7"
            >
              <span>Limite mensal de pulos</span>
              <input
                id={skipLimitCheckId}
                type="checkbox"
                checked={hasSkipLimit}
                onChange={(e) => setHasSkipLimit(e.target.checked)}
                className="w-4 h-4 rounded"
              />
            </label>
            {hasSkipLimit ? (
              <div className="flex items-center gap-2 mt-2 text-xs text-[var(--text-muted)]">
                <label htmlFor={skipLimitValId}>Máximo</label>
                <input
                  id={skipLimitValId}
                  type="number"
                  min={0}
                  max={31}
                  value={monthlySkipLimit}
                  onChange={(e) => setMonthlySkipLimit(Number(e.target.value))}
                  className="w-16 px-2 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-strong)] text-center font-semibold text-[var(--text-primary)]"
                />
                <span>pulos/mês</span>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-muted)] mt-1">Pulos ilimitados por mês</p>
            )}
          </div>

          <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-subtle)]">
            <label htmlFor={reminderId} className="block text-xs font-medium mb-1.5">
              Lembrete diário (opcional)
            </label>
            <input
              id={reminderId}
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--surface-card)] border border-[var(--border-strong)] text-xs"
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
          {isEditing && habit ? (
            <div className="flex items-center gap-1.5 flex-wrap">
              {!habit.archived && onOpenSkip && (
                <button
                  type="button"
                  onClick={() => onOpenSkip(habit)}
                  className="inline-flex items-center gap-1.5 px-3 min-h-10 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                  title="Agendar pulo ou férias"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  Pular
                </button>
              )}
              <button
                type="button"
                onClick={async () => {
                  await archiveHabit(habit.id, !habit.archived);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 min-h-10 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                {habit.archived ? 'Restaurar' : 'Arquivar'}
              </button>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 px-3 min-h-10 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Excluir
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await deleteHabit(habit.id);
                    onClose();
                  }}
                  className="px-3 min-h-10 rounded-xl text-xs font-semibold bg-rose-700 text-white hover:bg-rose-600 cursor-pointer"
                >
                  Confirmar exclusão
                </button>
              )}
            </div>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 min-h-10 rounded-xl text-xs sm:text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 min-h-10 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              {isEditing ? 'Salvar alterações' : 'Criar hábito'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
