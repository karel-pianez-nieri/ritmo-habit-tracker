import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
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

  const reorderRelative = async (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    const allSorted = habits
      .filter((h) => !h.archived)
      .sort((a, b) => a.order - b.order)
      .map((h) => h.id);
    const fromIdx = allSorted.indexOf(sourceId);
    const toIdx = allSorted.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    allSorted.splice(fromIdx, 1);
    allSorted.splice(toIdx, 0, sourceId);
    await reorderHabits(allSorted);
  };

  const handleDrop = async (targetId: string) => {
    if (!draggedId) return;
    const src = draggedId;
    setDraggedId(null);
    await reorderRelative(src, targetId);
  };

  const handleMoveStep = async (index: number, delta: -1 | 1) => {
    const current = filteredHabits[index];
    const adjacent = filteredHabits[index + delta];
    if (!current || !adjacent) return;
    await reorderRelative(current.id, adjacent.id);
  };

  if (habits.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-16 text-center">
        <div className="w-16 h-16 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center mx-auto mb-5">
          <Sparkles className="w-8 h-8" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight mb-2">
          Nenhum hábito criado ainda
        </h1>
        <p className="text-[var(--text-muted)] max-w-md mx-auto mb-8 text-sm leading-relaxed">
          Crie seus hábitos binários, quantitativos ou a evitar e toque em qualquer hábito para editar detalhes, metas ou pulos.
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
    <div className="space-y-5">
      {/* Clean Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Hábitos</h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Toque em um hábito para editar • Use as setas ou arraste para reordenar
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div
          role="group"
          aria-label="Filtrar por status"
          className="flex items-center gap-1 bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-xl p-1 shrink-0 self-start"
        >
          <button
            type="button"
            aria-pressed={statusTab === 'active'}
            onClick={() => setStatusTab('active')}
            className={`px-3 min-h-9 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              statusTab === 'active'
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            Ativos ({activeCount})
          </button>
          <button
            type="button"
            aria-pressed={statusTab === 'archived'}
            onClick={() => setStatusTab('archived')}
            className={`px-3 min-h-9 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              statusTab === 'archived'
                ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            Arquivados ({archivedCount})
          </button>
        </div>

        <div className="relative flex-1">
          <Search
            className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            aria-label="Buscar hábito"
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar hábito..."
            className="w-full pl-8 pr-3 min-h-10 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs sm:text-sm focus:border-emerald-600"
          />
        </div>

        <select
          value={categoryFilter}
          aria-label="Filtrar por categoria"
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 min-h-10 rounded-xl bg-[var(--surface-card)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)]"
        >
          <option value="all">Todas categorias</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Clickable & Reorderable Habit List */}
      {filteredHabits.length === 0 ? (
        <div className="bg-[var(--surface-card)] border border-[var(--border-subtle)] rounded-2xl p-10 text-center text-xs text-[var(--text-muted)]">
          Nenhum hábito encontrado.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredHabits.map((habit, idx) => {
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
                draggable={statusTab === 'active'}
                onDragStart={() => setDraggedId(habit.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDrop(habit.id)}
                className="group bg-[var(--surface-card)] border border-[var(--border-subtle)] hover:border-emerald-600/50 dark:hover:border-emerald-500/40 hover:shadow-xs rounded-2xl px-3.5 py-3 flex items-center justify-between gap-2 transition-colors"
              >
                {statusTab === 'active' && (
                  <div
                    aria-hidden="true"
                    className="hidden sm:flex text-[var(--text-muted)] opacity-45 group-hover:opacity-90 cursor-grab active:cursor-grabbing shrink-0"
                    title="Arraste para reordenar"
                  >
                    <GripVertical className="w-4 h-4" />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onEditHabit(habit)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer rounded-xl py-0.5"
                >
                  <div
                    aria-hidden="true"
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0"
                    style={{ backgroundColor: `${habit.color}22` }}
                  >
                    {habit.icon}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-sm text-[var(--text-primary)] truncate">
                      {habit.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mt-0.5 truncate">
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

                  {stats && (
                    <div className="flex items-center gap-2.5 text-right shrink-0">
                      <div title="Sequência atual">
                        <span className="text-xs font-semibold text-[var(--warning-text)] inline-flex items-center gap-0.5 tabular-nums">
                          <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                          {stats.currentStreak}
                        </span>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded-lg bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--text-primary)] tabular-nums"
                        title="Habit Score (0–100)"
                      >
                        {stats.habitScore}
                      </span>
                    </div>
                  )}
                  <ChevronRight
                    className="w-4 h-4 text-[var(--text-muted)] group-hover:text-[var(--accent-text)] group-hover:translate-x-0.5 transition-transform shrink-0"
                    aria-hidden="true"
                  />
                </button>

                {/* Accessible & Touch-Friendly Reorder Buttons */}
                {statusTab === 'active' && filteredHabits.length > 1 && (
                  <div className="flex flex-col gap-0.5 shrink-0 border-l border-[var(--border-subtle)] pl-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveStep(idx, -1)}
                      aria-label={`Mover ${habit.name} para cima`}
                      className="min-w-8 min-h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === filteredHabits.length - 1}
                      onClick={() => handleMoveStep(idx, 1)}
                      aria-label={`Mover ${habit.name} para baixo`}
                      className="min-w-8 min-h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
