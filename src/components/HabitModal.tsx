import React, { useState } from 'react';
import { Archive, FastForward, Trash2, X } from 'lucide-react';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white/95 dark:bg-zinc-900/95 backdrop-blur border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-base font-semibold">
            {isEditing ? 'Editar hábito' : 'Novo hábito'}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {/* Name & Description */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Nome do hábito *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Ir à academia, Beber água, Zero açúcar..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 border border-transparent focus:border-emerald-500 focus:outline-none text-sm"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Descrição (opcional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex: Pelo menos 45 min de treino de força"
                className="w-full px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 border border-transparent focus:border-emerald-500 focus:outline-none text-sm"
              />
            </div>
          </div>

          {/* Icon & Color */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Ícone
              </label>
              <div className="grid grid-cols-8 gap-1 p-2 rounded-xl bg-zinc-100/80 dark:bg-zinc-800/60">
                {HABIT_ICONS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setIcon(em)}
                    className={`h-8 rounded-lg flex items-center justify-center text-base transition cursor-pointer ${
                      icon === em
                        ? 'bg-white dark:bg-zinc-700 shadow-xs ring-2 ring-emerald-500'
                        : 'hover:bg-white/60 dark:hover:bg-zinc-700/50'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
                Cor
              </label>
              <div className="flex flex-wrap gap-2 p-2.5 rounded-xl bg-zinc-100/80 dark:bg-zinc-800/60">
                {HABIT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-7 h-7 rounded-full transition cursor-pointer ${
                      color === c ? 'scale-110 ring-2 ring-offset-2 ring-zinc-900 dark:ring-white dark:ring-offset-zinc-900' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Habit Type */}
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              Tipo de hábito
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'binary', label: 'Binário', desc: 'Feito / Não feito' },
                { id: 'quantitative', label: 'Quantitativo', desc: 'Meta numérica' },
                { id: 'negative', label: 'A Evitar', desc: 'Zero ou limite máx.' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setType(opt.id as HabitType)}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    type === opt.id
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="text-[10px] opacity-75 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>

            {type === 'negative' && (
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setNegativeMode('zero')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                    negativeMode === 'zero'
                      ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                  }`}
                >
                  Zero tolerância (ex: Zero açúcar)
                </button>
                <button
                  type="button"
                  onClick={() => setNegativeMode('limit')}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                    negativeMode === 'limit'
                      ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                  }`}
                >
                  Limite máximo (ex: ≤ 45 min)
                </button>
              </div>
            )}

            {(type === 'quantitative' || (type === 'negative' && negativeMode === 'limit')) && (
              <div className="mt-3 grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">
                    {type === 'negative' ? 'Limite máx.' : 'Meta diária'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={goalValue}
                    onChange={(e) => setGoalValue(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Unidade</label>
                  <input
                    type="text"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="ml, min, pág"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Passo (+/-)</label>
                  <input
                    type="number"
                    min={1}
                    value={stepValue}
                    onChange={(e) => setStepValue(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Frequency */}
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              Frequência
            </label>
            <select
              value={frequencyType}
              onChange={(e) => setFrequencyType(e.target.value as FrequencyType)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            >
              <option value="daily">Todos os dias</option>
              <option value="specific_days">Dias específicos da semana</option>
              <option value="weekly_target">Meta flexível semanal (X vezes/semana)</option>
              <option value="monthly_target">Meta flexível mensal (X vezes/mês)</option>
              <option value="interval">Intervalo personalizado (a cada X dias)</option>
            </select>

            {frequencyType === 'specific_days' && (
              <div className="flex gap-1.5 mt-2.5">
                {WEEKDAY_SHORT.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`flex-1 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                      specificDays.includes(idx)
                        ? 'bg-emerald-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {(frequencyType === 'weekly_target' || frequencyType === 'monthly_target') && (
              <div className="mt-2.5 flex items-center gap-2 text-sm">
                <span className="text-zinc-500">Completar</span>
                <input
                  type="number"
                  min={1}
                  max={frequencyType === 'weekly_target' ? 7 : 31}
                  value={targetCount}
                  onChange={(e) => setTargetCount(Number(e.target.value))}
                  className="w-20 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-center font-semibold"
                />
                <span className="text-zinc-500">
                  vezes por {frequencyType === 'weekly_target' ? 'semana' : 'mês'}
                </span>
              </div>
            )}

            {frequencyType === 'interval' && (
              <div className="mt-2.5 flex items-center gap-2 text-sm">
                <span className="text-zinc-500">Repetir a cada</span>
                <input
                  type="number"
                  min={2}
                  max={60}
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(Number(e.target.value))}
                  className="w-20 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-center font-semibold"
                />
                <span className="text-zinc-500">dias</span>
              </div>
            )}
          </div>

          {/* Category & Time of Day */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Categoria
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 text-sm focus:outline-none"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                Período do dia
              </label>
              <select
                value={timeOfDay}
                onChange={(e) => setTimeOfDay(e.target.value as TimeOfDay)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 text-sm focus:outline-none"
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
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/70 dark:border-zinc-800">
              <label className="flex items-center justify-between text-xs font-medium cursor-pointer">
                <span>Limite mensal de pulos</span>
                <input
                  type="checkbox"
                  checked={hasSkipLimit}
                  onChange={(e) => setHasSkipLimit(e.target.checked)}
                  className="accent-emerald-600 rounded"
                />
              </label>
              {hasSkipLimit ? (
                <div className="flex items-center gap-2 mt-2 text-xs text-zinc-500">
                  <span>Máximo</span>
                  <input
                    type="number"
                    min={0}
                    max={31}
                    value={monthlySkipLimit}
                    onChange={(e) => setMonthlySkipLimit(Number(e.target.value))}
                    className="w-16 px-2 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-center font-semibold text-zinc-900 dark:text-zinc-100"
                  />
                  <span>pulos/mês</span>
                </div>
              ) : (
                <p className="text-[11px] text-zinc-400 mt-1">Pulos ilimitados por mês</p>
              )}
            </div>

            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/70 dark:border-zinc-800">
              <label className="block text-xs font-medium mb-1.5">
                Lembrete diário (opcional)
              </label>
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="w-full px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800">
            {isEditing && habit ? (
              <div className="flex items-center gap-1.5 flex-wrap">
                {!habit.archived && onOpenSkip && (
                  <button
                    type="button"
                    onClick={() => onOpenSkip(habit)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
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
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  {habit.archived ? 'Restaurar' : 'Arquivar'}
                </button>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 cursor-pointer"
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
                    className="px-3 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 cursor-pointer"
                  >
                    Confirmar exclusão
                  </button>
                )}
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-medium transition cursor-pointer"
              >
                {isEditing ? 'Salvar alterações' : 'Criar hábito'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
