import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Flame,
  GripVertical,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import type { Category, Habit, HabitStats } from '../types/habit';
import { getFrequencyLabel } from '../utils/habitEngine';
import { reorderHabits } from '../db/actions';

interface HabitsViewProps {
  habits: Habit[];
  categories: Category[];
  statsMap: Map<string, HabitStats>;
  onNewHabit: () => void;
  onEditHabit: (habit: Habit) => void;
  onLoadDemo: () => void;
}

export const HabitsView: React.FC<HabitsViewProps> = ({
  habits,
  categories,
  statsMap,
  onNewHabit,
  onEditHabit,
  onLoadDemo,
}) => {
  const [statusTab, setStatusTab] = useState<'active' | 'archived'>('active');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const categoryMap = useMemo(() => {
    const m = new Map<string, Category>();
    categories.forEach((c) => m.set(c.id, c));
    return m;
  }, [categories]);

  const activeCount = useMemo(() => habits.filter((h) => !h.archived).length, [habits]);
  const archivedCount = useMemo(() => habits.filter((h) => h.archived).length, [habits]);

  const filteredHabits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return habits
      .filter((h) => (statusTab === 'active' ? !h.archived : h.archived))
      .filter((h) => (categoryFilter === 'all' ? true : h.categoryId === categoryFilter))
      .filter((h) => (!q ? true : h.name.toLowerCase().includes(q)))
      .sort((a, b) => a.order - b.order);
  }, [habits, statusTab, categoryFilter, search]);

  const handleDrop = async (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    const allSorted = habits
      .filter((h) => !h.archived)
      .sort((a, b) => a.order - b.order)
      .map((h) => h.id);
    const fromIdx = allSorted.indexOf(draggedId);
    const toIdx = allSorted.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    allSorted.splice(fromIdx, 1);
    allSorted.splice(toIdx, 0, draggedId);
    setDraggedId(null);
    await reorderHabits(allSorted);
  };

  if (habits.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-5">
          <Sparkles className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-semibold tracking-tight mb-2">
          Nenhum hábito criado ainda
        </h2>
        <p className="text-zinc-500 dark:text-zinc-400 max-w-md mx-auto mb-8 text-sm leading-relaxed">
          Crie seus hábitos binários, quantitativos ou a evitar e clique em qualquer hábito para editar detalhes, metas ou pulos.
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
    <div className="space-y-5">
      {/* Clean Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Hábitos</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Clique em um hábito para editar • Arraste para reordenar
          </p>
        </div>
      </div>

      {/* Minimalist Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-xl p-1 shrink-0 self-start">
          <button
            onClick={() => setStatusTab('active')}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
              statusTab === 'active'
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Ativos ({activeCount})
          </button>
          <button
            onClick={() => setStatusTab('archived')}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
              statusTab === 'archived'
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            Arquivados ({archivedCount})
          </button>
        </div>

        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar hábito..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-xs focus:outline-none focus:border-emerald-500"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 focus:outline-none"
        >
          <option value="all">Todas categorias</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Minimalist Clickable Habit List */}
      {filteredHabits.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 rounded-2xl p-10 text-center text-xs text-zinc-500">
          Nenhum hábito encontrado.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredHabits.map((habit) => {
            const stats = statsMap.get(habit.id);
            const cat = categoryMap.get(habit.categoryId);

            const goalSummary =
              habit.type === 'quantitative' && habit.goalValue
                ? `${habit.goalValue} ${habit.unit ?? ''}`
                : habit.type === 'negative'
                  ? (habit.goalValue ?? 0) > 0
                    ? `≤ ${habit.goalValue} ${habit.unit ?? ''}`
                    : 'Evitar'
                  : null;

            return (
              <div
                key={habit.id}
                role="button"
                tabIndex={0}
                draggable={statusTab === 'active'}
                onDragStart={() => setDraggedId(habit.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(habit.id)}
                onClick={() => onEditHabit(habit)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onEditHabit(habit);
                  }
                }}
                className="group bg-white dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 hover:border-emerald-500/50 dark:hover:border-emerald-500/40 hover:shadow-xs rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {statusTab === 'active' && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="hidden sm:flex text-zinc-300 dark:text-zinc-700 group-hover:text-zinc-400 cursor-grab active:cursor-grabbing"
                      title="Arraste para reordenar"
                    >
                      <GripVertical className="w-4 h-4" />
                    </div>
                  )}

                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
                    style={{ backgroundColor: `${habit.color}20` }}
                  >
                    {habit.icon}
                  </div>

                  <div className="min-w-0">
                    <div className="font-medium text-sm text-zinc-900 dark:text-zinc-100 truncate">
                      {habit.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                      <span>{getFrequencyLabel(habit)}</span>
                      {goalSummary && (
                        <>
                          <span>•</span>
                          <span>{goalSummary}</span>
                        </>
                      )}
                      {cat && (
                        <>
                          <span>•</span>
                          <span className="truncate">{cat.name}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Essential Right Summary */}
                <div className="flex items-center gap-3 shrink-0">
                  {stats && (
                    <div className="flex items-center gap-3 text-right">
                      <div title="Sequência atual">
                        <div className="text-xs font-semibold text-amber-600 dark:text-amber-400 inline-flex items-center gap-0.5">
                          <Flame className="w-3.5 h-3.5" />
                          {stats.currentStreak}
                        </div>
                      </div>
                      <div
                        className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
                        title="Habit Score (0–100)"
                      >
                        {stats.habitScore}
                      </div>
                    </div>
                  )}
                  <ChevronRight className="w-4 h-4 text-zinc-300 dark:text-zinc-700 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
