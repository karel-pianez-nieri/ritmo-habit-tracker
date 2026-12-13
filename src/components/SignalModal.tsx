import React, { useState } from 'react';
import { Archive, Trash2, X } from 'lucide-react';
import {
  HABIT_COLORS,
  SIGNAL_GROUP_LABELS,
  SIGNAL_ICONS,
  type SignalGroup,
  type SignalPolarity,
  type WellnessSignal,
} from '../types/habit';
import { todayStr } from '../utils/dates';
import { archiveSignal, deleteSignal, saveSignal } from '../db/actions';

interface SignalModalProps {
  signal?: WellnessSignal | null;
  nextOrder: number;
  onClose: () => void;
}

export const SignalModal: React.FC<SignalModalProps> = ({
  signal,
  nextOrder,
  onClose,
}) => {
  const isEditing = Boolean(signal);

  const [name, setName] = useState(signal?.name ?? '');
  const [icon, setIcon] = useState(signal?.icon ?? SIGNAL_ICONS[0]);
  const [group, setGroup] = useState<SignalGroup>(signal?.group ?? 'physical');
  const [polarity, setPolarity] = useState<SignalPolarity>(signal?.polarity ?? 'negative');
  const [color, setColor] = useState(signal?.color ?? '#e11d48');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handlePolarityChange = (next: SignalPolarity) => {
    setPolarity(next);
    if (!isEditing) {
      setColor(next === 'positive' ? '#10b981' : '#e11d48');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const record: WellnessSignal = {
      id: signal?.id ?? `sig-${crypto.randomUUID()}`,
      name: name.trim(),
      icon,
      group,
      polarity,
      color,
      order: signal?.order ?? nextOrder,
      archived: signal?.archived ?? false,
      createdAt: signal?.createdAt ?? todayStr(),
    };

    await saveSignal(record);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-base font-semibold">
            {isEditing ? 'Editar sinal / sintoma' : 'Novo sinal / sintoma'}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Name */}
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
              Nome *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Dor de cabeça, Ansiedade, Alta disposição..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 border border-transparent focus:border-emerald-500 focus:outline-none text-sm"
              autoFocus
            />
          </div>

          {/* Polarity */}
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              Tipo de sinal
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handlePolarityChange('negative')}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                  polarity === 'negative'
                    ? 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <div className="text-xs font-semibold">Sintoma / Dor</div>
                <div className="text-[10px] opacity-80 mt-0.5">
                  Algo que você quer reduzir
                </div>
              </button>
              <button
                type="button"
                onClick={() => handlePolarityChange('positive')}
                className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                  polarity === 'positive'
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                }`}
              >
                <div className="text-xs font-semibold">Bem-estar positivo</div>
                <div className="text-[10px] opacity-80 mt-0.5">
                  Algo que você quer aumentar
                </div>
              </button>
            </div>
          </div>

          {/* Group */}
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              Categoria
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['physical', 'mental', 'energy'] as SignalGroup[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroup(g)}
                  className={`px-2.5 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                    group === g
                      ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900/5 dark:bg-zinc-100/10 text-zinc-900 dark:text-zinc-100'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                  }`}
                >
                  {SIGNAL_GROUP_LABELS[g].emoji} {SIGNAL_GROUP_LABELS[g].label.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Icon */}
          <div>
            <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
              Ícone
            </label>
            <div className="grid grid-cols-8 gap-1 p-2 rounded-xl bg-zinc-100/80 dark:bg-zinc-800/60">
              {SIGNAL_ICONS.map((em) => (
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

          {/* Color */}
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
                  className={`w-6 h-6 rounded-full transition cursor-pointer ${
                    color === c
                      ? 'scale-110 ring-2 ring-offset-2 ring-zinc-900 dark:ring-white dark:ring-offset-zinc-900'
                      : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between pt-3 border-t border-zinc-200 dark:border-zinc-800">
            {isEditing && signal ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await archiveSignal(signal.id, !signal.archived);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  {signal.archived ? 'Restaurar' : 'Arquivar'}
                </button>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteSignal(signal.id);
                      onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-500 cursor-pointer"
                  >
                    Confirmar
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
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer"
              >
                {isEditing ? 'Salvar' : 'Criar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
