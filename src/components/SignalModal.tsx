import React, { useId, useState } from 'react';
import { Archive, Trash2 } from 'lucide-react';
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
import { Modal } from './ui/Modal';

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
  const uid = useId();
  const titleId = `${uid}-title`;
  const nameId = `${uid}-name`;

  const [name, setName] = useState(signal?.name ?? '');
  const [icon, setIcon] = useState(signal?.icon ?? SIGNAL_ICONS[0]);
  const [group, setGroup] = useState<SignalGroup>(signal?.group ?? 'physical');
  const [polarity, setPolarity] = useState<SignalPolarity>(signal?.polarity ?? 'negative');
  const [color, setColor] = useState(signal?.color ?? '#e11d48');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handlePolarityChange = (next: SignalPolarity) => {
    setPolarity(next);
    if (!isEditing) {
      setColor(next === 'positive' ? '#047857' : '#e11d48');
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
    <Modal
      titleId={titleId}
      onClose={onClose}
      maxWidthClass="max-w-md"
      headerContent={
        <h2 id={titleId} className="text-base font-semibold">
          {isEditing ? 'Editar sinal / sintoma' : 'Novo sinal / sintoma'}
        </h2>
      }
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
        {/* Name */}
        <div>
          <label htmlFor={nameId} className="block text-xs font-medium text-[var(--text-muted)] mb-1">
            Nome *
          </label>
          <input
            id={nameId}
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Dor de cabeça, Ansiedade, Alta disposição..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] border border-transparent focus:border-emerald-600 text-sm"
            autoFocus
          />
        </div>

        {/* Polarity */}
        <div>
          <span className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            Tipo de sinal
          </span>
          <div role="group" aria-label="Tipo de sinal" className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={polarity === 'negative'}
              onClick={() => handlePolarityChange('negative')}
              className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                polarity === 'negative'
                  ? 'border-rose-600 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
            >
              <div className="text-xs font-semibold">Sintoma / Dor</div>
              <div className="text-[11px] opacity-85 mt-0.5">
                Algo que você quer reduzir
              </div>
            </button>
            <button
              type="button"
              aria-pressed={polarity === 'positive'}
              onClick={() => handlePolarityChange('positive')}
              className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                polarity === 'positive'
                  ? 'border-emerald-600 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                  : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
              }`}
            >
              <div className="text-xs font-semibold">Bem-estar positivo</div>
              <div className="text-[11px] opacity-85 mt-0.5">
                Algo que você quer aumentar
              </div>
            </button>
          </div>
        </div>

        {/* Group */}
        <div>
          <span className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            Categoria
          </span>
          <div role="group" aria-label="Categoria do sinal" className="grid grid-cols-3 gap-2">
            {(['physical', 'mental', 'energy'] as SignalGroup[]).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={group === g}
                onClick={() => setGroup(g)}
                className={`px-2.5 min-h-10 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                  group === g
                    ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900/5 dark:bg-zinc-100/10 text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-muted)]'
                }`}
              >
                {SIGNAL_GROUP_LABELS[g].emoji} {SIGNAL_GROUP_LABELS[g].label.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Icon */}
        <div>
          <span className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            Ícone
          </span>
          <div
            role="group"
            aria-label="Selecionar ícone do sinal"
            className="grid grid-cols-6 sm:grid-cols-8 gap-1 p-2 rounded-xl bg-[var(--surface-subtle)]"
          >
            {SIGNAL_ICONS.map((em) => (
              <button
                key={em}
                type="button"
                aria-label={`Ícone ${em}`}
                aria-pressed={icon === em}
                onClick={() => setIcon(em)}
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

        {/* Color */}
        <div>
          <span className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
            Cor
          </span>
          <div
            role="group"
            aria-label="Selecionar cor do sinal"
            className="flex flex-wrap gap-2.5 p-2.5 rounded-xl bg-[var(--surface-subtle)]"
          >
            {HABIT_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Cor ${c}`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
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

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
          {isEditing && signal ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  await archiveSignal(signal.id, !signal.archived);
                  onClose();
                }}
                className="inline-flex items-center gap-1 px-2.5 min-h-10 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                {signal.archived ? 'Restaurar' : 'Arquivar'}
              </button>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 px-2.5 min-h-10 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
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
                  className="px-3 min-h-10 rounded-xl text-xs font-semibold bg-rose-700 text-white hover:bg-rose-600 cursor-pointer"
                >
                  Confirmar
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
              className="px-3.5 min-h-10 rounded-xl text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 min-h-10 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-xs font-medium transition-colors cursor-pointer"
            >
              {isEditing ? 'Salvar' : 'Criar'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
