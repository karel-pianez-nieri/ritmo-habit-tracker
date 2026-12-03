import type { Habit, HabitEntry } from '../types/habit';
import { todayStr } from '../utils/dates';

const notifiedKeys = new Set<string>();

export function isNotificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationsSupported()) return 'unsupported';
  return Notification.requestPermission();
}

export function checkAndFireReminders(
  habits: Habit[],
  entries: HabitEntry[],
  enabled: boolean
): void {
  if (!enabled || !isNotificationsSupported() || Notification.permission !== 'granted') {
    return;
  }

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const currentHHMM = `${hh}:${mm}`;
  const today = todayStr();

  const entryMap = new Map<string, HabitEntry>();
  for (const e of entries) {
    if (e.date === today) {
      entryMap.set(e.habitId, e);
    }
  }

  for (const habit of habits) {
    if (habit.archived || !habit.reminderTime) continue;
    if (habit.reminderTime !== currentHHMM) continue;

    const key = `${habit.id}_${today}_${currentHHMM}`;
    if (notifiedKeys.has(key)) continue;

    const entry = entryMap.get(habit.id);
    if (entry && (entry.status === 'completed' || entry.status === 'skipped')) {
      continue;
    }

    notifiedKeys.add(key);
    try {
      new Notification(`Ritmo — ${habit.icon} ${habit.name}`, {
        body: habit.description || 'Hora de registrar seu hábito de hoje!',
        icon: `${import.meta.env.BASE_URL}favicon.svg`,
      });
    } catch {
      // Ignore notification errors in restricted contexts
    }
  }
}
