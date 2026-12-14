import { db } from './database';
import { scheduleAutoBackup } from '../services/backup';
import type {
  AppSettings,
  Category,
  EntryStatus,
  Habit,
  HabitEntry,
  SignalLog,
  SkipReasonTag,
  WellnessSignal,
} from '../types/habit';
import { getDateRange, todayStr } from '../utils/dates';

export async function saveHabit(habit: Habit): Promise<void> {
  await db.habits.put(habit);
  scheduleAutoBackup();
}

export async function archiveHabit(habitId: string, archived: boolean): Promise<void> {
  await db.habits.update(habitId, {
    archived,
    archivedAt: archived ? todayStr() : null,
  });
  scheduleAutoBackup();
}

export async function deleteHabit(habitId: string): Promise<void> {
  await db.transaction('rw', [db.habits, db.entries], async () => {
    await db.habits.delete(habitId);
    await db.entries.where('habitId').equals(habitId).delete();
  });
  scheduleAutoBackup();
}

export async function reorderHabits(orderedIds: string[]): Promise<void> {
  await db.transaction('rw', db.habits, async () => {
    for (let i = 0; i < orderedIds.length; i++) {
      await db.habits.update(orderedIds[i], { order: i });
    }
  });
  scheduleAutoBackup();
}

export async function toggleBinaryOrNegativeHabit(
  habit: Habit,
  dateStr: string,
  currentEntry?: HabitEntry
): Promise<void> {
  const id = `${habit.id}_${dateStr}`;

  if (habit.type === 'binary') {
    if (currentEntry?.status === 'completed') {
      await db.entries.delete(id);
    } else {
      await db.entries.put({
        id,
        habitId: habit.id,
        date: dateStr,
        status: 'completed',
        note: currentEntry?.note,
        updatedAt: Date.now(),
      });
    }
  } else if (habit.type === 'negative' && (!habit.goalValue || habit.goalValue === 0)) {
    // Cycle: none -> completed (evitei!) -> failed (recaí) -> none
    if (!currentEntry || currentEntry.status === 'skipped') {
      await db.entries.put({
        id,
        habitId: habit.id,
        date: dateStr,
        status: 'completed',
        note: currentEntry?.note,
        updatedAt: Date.now(),
      });
    } else if (currentEntry.status === 'completed') {
      await db.entries.put({
        id,
        habitId: habit.id,
        date: dateStr,
        status: 'failed',
        note: currentEntry.note,
        updatedAt: Date.now(),
      });
    } else {
      await db.entries.delete(id);
    }
  }

  scheduleAutoBackup();
}

export async function updateHabitValue(
  habit: Habit,
  dateStr: string,
  value: number,
  note?: string
): Promise<void> {
  const id = `${habit.id}_${dateStr}`;
  const cleanValue = Math.max(0, Math.round(value * 100) / 100);

  if (habit.type === 'quantitative') {
    if (cleanValue === 0 && !note) {
      await db.entries.delete(id);
    } else {
      const goal = habit.goalValue ?? 1;
      const status: EntryStatus = cleanValue >= goal ? 'completed' : 'partial';
      await db.entries.put({
        id,
        habitId: habit.id,
        date: dateStr,
        status,
        value: cleanValue,
        note,
        updatedAt: Date.now(),
      });
    }
  } else if (habit.type === 'negative') {
    const limit = habit.goalValue ?? 0;
    const status: EntryStatus = cleanValue <= limit ? 'completed' : 'failed';
    await db.entries.put({
      id,
      habitId: habit.id,
      date: dateStr,
      status,
      value: cleanValue,
      note,
      updatedAt: Date.now(),
    });
  }

  scheduleAutoBackup();
}

export async function saveEntryNote(
  habitId: string,
  dateStr: string,
  note: string,
  existing?: HabitEntry
): Promise<void> {
  const id = `${habitId}_${dateStr}`;
  if (existing) {
    await db.entries.update(id, {
      note: note.trim() || undefined,
      updatedAt: Date.now(),
    });
  } else if (note.trim()) {
    await db.entries.put({
      id,
      habitId,
      date: dateStr,
      status: 'partial',
      note: note.trim(),
      updatedAt: Date.now(),
    });
  }
  scheduleAutoBackup();
}

export async function skipHabitRange(
  habitId: string,
  startDate: string,
  endDate: string,
  reason: SkipReasonTag,
  note?: string
): Promise<number> {
  const dates = getDateRange(startDate, endDate);
  const now = Date.now();
  const entries: HabitEntry[] = dates.map((d) => ({
    id: `${habitId}_${d}`,
    habitId,
    date: d,
    status: 'skipped',
    skipReason: reason,
    note: note?.trim() || undefined,
    updatedAt: now,
  }));

  await db.entries.bulkPut(entries);
  scheduleAutoBackup();
  return entries.length;
}

export async function unskipHabitDate(habitId: string, dateStr: string): Promise<void> {
  await db.entries.delete(`${habitId}_${dateStr}`);
  scheduleAutoBackup();
}

export async function saveCategory(category: Category): Promise<void> {
  await db.categories.put(category);
  scheduleAutoBackup();
}

export async function deleteCategory(categoryId: string): Promise<void> {
  await db.categories.delete(categoryId);
  scheduleAutoBackup();
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<void> {
  await db.settings.update('settings', patch);
  scheduleAutoBackup();
}

// --- Wellness Signals & Binary Logs ---

export async function saveSignal(signal: WellnessSignal): Promise<void> {
  await db.signals.put(signal);
  scheduleAutoBackup();
}

export async function archiveSignal(signalId: string, archived: boolean): Promise<void> {
  await db.signals.update(signalId, { archived });
  scheduleAutoBackup();
}

export async function deleteSignal(signalId: string): Promise<void> {
  await db.transaction('rw', [db.signals, db.signalLogs], async () => {
    await db.signals.delete(signalId);
    await db.signalLogs.where('signalId').equals(signalId).delete();
  });
  scheduleAutoBackup();
}

/**
 * Pure binary toggle: if logged on that date, removes it (did not have it);
 * otherwise creates a log (had it on that date).
 */
export async function toggleSignalDate(
  signalId: string,
  dateStr: string,
  existing?: SignalLog
): Promise<boolean> {
  const id = `${signalId}_${dateStr}`;
  if (existing) {
    await db.signalLogs.delete(id);
    scheduleAutoBackup();
    return false;
  } else {
    await db.signalLogs.put({
      id,
      signalId,
      date: dateStr,
      updatedAt: Date.now(),
    });
    scheduleAutoBackup();
    return true;
  }
}

export async function saveSignalNote(
  signalId: string,
  dateStr: string,
  note: string,
  existing?: SignalLog
): Promise<void> {
  const id = `${signalId}_${dateStr}`;
  if (existing) {
    await db.signalLogs.update(id, {
      note: note.trim() || undefined,
      updatedAt: Date.now(),
    });
  } else {
    await db.signalLogs.put({
      id,
      signalId,
      date: dateStr,
      note: note.trim() || undefined,
      updatedAt: Date.now(),
    });
  }
  scheduleAutoBackup();
}

export async function seedDefaultSignals(): Promise<void> {
  const today = todayStr();
  const defaults: WellnessSignal[] = [
    {
      id: `sig-${crypto.randomUUID()}`,
      name: 'Dor de cabeça',
      icon: '🤕',
      group: 'physical',
      polarity: 'negative',
      color: '#e11d48',
      order: 0,
      archived: false,
      createdAt: today,
    },
    {
      id: `sig-${crypto.randomUUID()}`,
      name: 'Dor muscular',
      icon: '💪',
      group: 'physical',
      polarity: 'negative',
      color: '#c2410c',
      order: 1,
      archived: false,
      createdAt: today,
    },
    {
      id: `sig-${crypto.randomUUID()}`,
      name: 'Estresse / Ansiedade',
      icon: '😰',
      group: 'mental',
      polarity: 'negative',
      color: '#b45309',
      order: 2,
      archived: false,
      createdAt: today,
    },
    {
      id: `sig-${crypto.randomUUID()}`,
      name: 'Cansaço / Fadiga',
      icon: '😴',
      group: 'energy',
      polarity: 'negative',
      color: '#b45309',
      order: 3,
      archived: false,
      createdAt: today,
    },
    {
      id: `sig-${crypto.randomUUID()}`,
      name: 'Sono ruim',
      icon: '🌙',
      group: 'energy',
      polarity: 'negative',
      color: '#475569',
      order: 4,
      archived: false,
      createdAt: today,
    },
    {
      id: `sig-${crypto.randomUUID()}`,
      name: 'Alta disposição',
      icon: '⚡',
      group: 'energy',
      polarity: 'positive',
      color: '#047857',
      order: 5,
      archived: false,
      createdAt: today,
    },
  ];

  await db.signals.bulkAdd(defaults);
  scheduleAutoBackup();
}
