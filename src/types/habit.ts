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

export type AppView =
  | 'today'
  | 'habits'
  | 'wellness'
  | 'weekly'
  | 'monthly'
  | 'annual'
  | 'stats'
  | 'settings';

export type SignalGroup = 'physical' | 'mental' | 'energy';

export type SignalPolarity = 'negative' | 'positive';

export interface WellnessSignal {
  id: string;
  name: string;
  icon: string;
  group: SignalGroup;
  /** 'negative' = sintoma/dor a evitar; 'positive' = estado positivo (ex: alta energia) */
  polarity: SignalPolarity;
  color: string;
  order: number;
  archived: boolean;
  createdAt: string; // YYYY-MM-DD
}

export interface SignalLog {
  /** Chave composta `${signalId}_${date}` — presença = teve, ausência = não teve */
  id: string;
  signalId: string;
  date: string; // YYYY-MM-DD
  note?: string;
  updatedAt: number;
}

export interface WellnessHabitCorrelation {
  signalId: string;
  signalName: string;
  signalIcon: string;
  signalColor: string;
  signalPolarity: SignalPolarity;
  habitId: string;
  habitName: string;
  habitIcon: string;
  habitColor: string;
  /** % of days with the signal when habit was completed */
  signalRateWhenHabitDone: number;
  /** % of days with the signal when habit was missed/failed */
  signalRateWhenHabitMissed: number;
  /** signalRateWhenHabitDone - signalRateWhenHabitMissed (percentage points) */
  signalLift: number;
  /** % of days habit was completed when signal occurred */
  habitRateWhenSignalPresent: number;
  /** % of days habit was completed when signal did NOT occur */
  habitRateWhenSignalAbsent: number;
  /** habitRateWhenSignalPresent - habitRateWhenSignalAbsent */
  habitLift: number;
  /** Number of days the signal occurred in the overlap sample */
  signalOccurrences: number;
  sampleSize: number;
  lagDays: 0 | 1;
}

export const SIGNAL_GROUP_LABELS: Record<SignalGroup, { label: string; emoji: string }> = {
  physical: { label: 'Dor / Físico', emoji: '🩺' },
  mental: { label: 'Mente / Humor', emoji: '🧠' },
  energy: { label: 'Energia / Sono', emoji: '⚡' },
};

export const SIGNAL_ICONS = [
  '🤕', '😴', '😰', '💪', '⚡', '🌙', '🤢', '🔥',
  '🧘', '😊', '😔', '😤', '🤧', '❤️‍🩹', '🦴', '😵‍💫',
];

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
  signals?: WellnessSignal[];
  signalLogs?: SignalLog[];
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
  '#047857', // Deep Emerald (5.48:1 with white)
  '#0f766e', // Deep Teal (5.47:1 with white)
  '#4d7c0f', // Olive Green (4.99:1 with white)
  '#b45309', // Warm Ochre (5.02:1 with white)
  '#c2410c', // Terracotta (5.18:1 with white)
  '#e11d48', // Crimson Rose (4.70:1 with white)
  '#0e7490', // Deep Cyan (5.36:1 with white)
  '#475569', // Slate (7.58:1 with white)
  '#15803d', // Forest Green (5.02:1 with white)
  '#9a3412', // Rust Bronze (7.31:1 with white)
];

export const HABIT_ICONS = [
  '🏋️', '💧', '📚', '🧘', '🏃', '💻', '🥗', '😴',
  '🎸', '✍️', '🧠', '🚶', '💊', '🌿', '🚫', '📱',
  '☕', '🎯', '🧹', '🗣️', '💰', '🎨', '🚲', '⚡',
];
