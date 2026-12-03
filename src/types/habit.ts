export type HabitType = 'binary' | 'quantitative' | 'negative';

export type FrequencyType =
  | 'daily'
  | 'specific_days'
  | 'weekly_target'
  | 'monthly_target'
  | 'interval';

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime';

export type SkipReasonTag = 'health' | 'travel' | 'work' | 'rest' | 'other';

export type EntryStatus = 'completed' | 'partial' | 'skipped' | 'failed';

export type ThemeMode = 'light' | 'dark' | 'system';

export type AppView = 'today' | 'habits' | 'weekly' | 'monthly' | 'annual' | 'stats' | 'settings';

export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
  order: number;
}

export interface Habit {
  id: string;
  name: string;
  description?: string;
  type: HabitType;
  color: string;
  icon: string;
  categoryId: string;
  timeOfDay: TimeOfDay;
  frequencyType: FrequencyType;
  /** 0 = Domingo, 1 = Segunda ... 6 = Sábado */
  specificDays?: number[];
  /** Meta para weekly_target (ex: 3x/sem) ou monthly_target (ex: 4x/mês) */
  targetCount?: number;
  /** Intervalo em dias para frequencyType === 'interval' (ex: a cada 2 dias) */
  intervalDays?: number;
  /** Meta numérica para quantitative (ex: 2000) ou limite máximo para negative (0 ou undefined = zero tolerância) */
  goalValue?: number;
  unit?: string;
  stepValue?: number;
  /** Limite mensal opcional de pulos (null/undefined = ilimitado) */
  monthlySkipLimit?: number | null;
  /** Horário do lembrete HH:mm */
  reminderTime?: string | null;
  order: number;
  archived: boolean;
  archivedAt?: string | null;
  createdAt: string; // YYYY-MM-DD
}

export interface HabitEntry {
  /** Chave composta `${habitId}_${date}` */
  id: string;
  habitId: string;
  date: string; // YYYY-MM-DD
  status: EntryStatus;
  value?: number;
  skipReason?: SkipReasonTag;
  note?: string;
  updatedAt: number;
}

export interface AppSettings {
  id: 'settings';
  theme: ThemeMode;
  weekStartsOn: 0 | 1;
  backupReminderDays: number;
  lastBackupAt: number | null;
  lastBackupMethod: 'folder' | 'manual' | null;
  autoBackupEnabled: boolean;
  notificationsEnabled: boolean;
}

export interface BackupPayload {
  version: number;
  app: 'ritmo-habit-tracker';
  exportedAt: string;
  categories: Category[];
  habits: Habit[];
  entries: HabitEntry[];
  settings: Omit<AppSettings, 'id'>;
}

export interface HabitStats {
  habitId: string;
  currentStreak: number;
  bestStreak: number;
  habitScore: number; // 0 - 100 (Loop-style EWMA, frozen on skip)
  completionRate7d: number;
  completionRate30d: number;
  completionRateYear: number;
  completionRateAll: number;
  totalCompleted: number;
  totalSkipped: number;
  totalExpected: number;
  totalMissed: number;
  totalQuantity: number;
  averageQuantity: number;
  skipsThisMonth: number;
  weekdayRates: number[]; // 0..6 (Sun..Sat)
  bestWeekday: number | null;
  worstWeekday: number | null;
  skipReasons: Record<SkipReasonTag, number>;
}

export interface HabitCorrelation {
  habitAId: string;
  habitBId: string;
  habitAName: string;
  habitBName: string;
  habitAColor: string;
  habitBColor: string;
  rateWhenADone: number;
  rateWhenAMissed: number;
  lift: number; // difference in percentage points
  sampleSize: number;
}

export const SKIP_REASON_LABELS: Record<SkipReasonTag, { label: string; emoji: string }> = {
  health: { label: 'Saúde / Exame', emoji: '🩺' },
  travel: { label: 'Viagem', emoji: '✈️' },
  work: { label: 'Trabalho / Imprevisto', emoji: '💼' },
  rest: { label: 'Descanso / Recuperação', emoji: '🌙' },
  other: { label: 'Outro motivo', emoji: '📌' },
};

export const TIME_OF_DAY_LABELS: Record<TimeOfDay, { label: string; emoji: string }> = {
  morning: { label: 'Manhã', emoji: '🌅' },
  afternoon: { label: 'Tarde', emoji: '☀️' },
  evening: { label: 'Noite', emoji: '🌙' },
  anytime: { label: 'Qualquer hora', emoji: '✨' },
};

export const HABIT_COLORS = [
  '#10b981', // Emerald
  '#0d9488', // Teal
  '#65a30d', // Lime / Olive
  '#d97706', // Amber
  '#ea580c', // Terracotta / Orange
  '#e11d48', // Rose
  '#0891b2', // Deep Cyan
  '#475569', // Slate
  '#16a34a', // Forest Green
  '#b45309', // Warm Ochre
];

export const HABIT_ICONS = [
  '🏋️', '💧', '📚', '🧘', '🏃', '💻', '🥗', '😴',
  '🎸', '✍️', '🧠', '🚶', '💊', '🌿', '🚫', '📱',
  '☕', '🎯', '🧹', '🗣️', '💰', '🎨', '🚲', '⚡',
];
