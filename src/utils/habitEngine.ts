import type {
  Habit,
  HabitCorrelation,
  HabitEntry,
  HabitStats,
  SkipReasonTag,
} from '../types/habit';
import {
  addDays,
  diffDays,
  getDateRange,
  getMonthKey,
  getWeekDates,
  getWeekday,
  todayStr,
} from './dates';

export function isFixedScheduleHabit(habit: Habit): boolean {
  return (
    habit.frequencyType === 'daily' ||
    habit.frequencyType === 'specific_days' ||
    habit.frequencyType === 'interval'
  );
}

/**
 * Returns true when a past scheduled day has no entry and no skip justification,
 * which counts as an implicit failure.
 */
export function isImplicitFailure(
  habit: Habit,
  dateStr: string,
  entry: HabitEntry | undefined,
  referenceDate: string = todayStr()
): boolean {
  if (entry) return entry.status === 'failed';
  if (dateStr >= referenceDate) return false;
  if (!isFixedScheduleHabit(habit)) return false;
  return isHabitScheduledOnDate(habit, dateStr);
}

export function isHabitActiveOnDate(habit: Habit, dateStr: string): boolean {
  if (dateStr < habit.createdAt) return false;
  if (habit.archived) {
    if (!habit.archivedAt || dateStr > habit.archivedAt) return false;
  }
  return true;
}

export function isHabitScheduledOnDate(habit: Habit, dateStr: string): boolean {
  if (!isHabitActiveOnDate(habit, dateStr)) return false;

  switch (habit.frequencyType) {
    case 'daily':
      return true;
    case 'specific_days':
      return (habit.specificDays ?? []).includes(getWeekday(dateStr));
    case 'interval': {
      const interval = Math.max(1, habit.intervalDays ?? 2);
      const diff = diffDays(habit.createdAt, dateStr);
      return diff >= 0 && diff % interval === 0;
    }
    case 'weekly_target':
    case 'monthly_target':
      // Flexible frequency: can be done any day
      return true;
    default:
      return true;
  }
}

export function getFrequencyLabel(habit: Habit): string {
  switch (habit.frequencyType) {
    case 'daily':
      return 'Todos os dias';
    case 'specific_days': {
      const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
      const list = (habit.specificDays ?? []).slice().sort().map((d) => days[d]);
      return list.length === 5 && !list.includes('Dom') && !list.includes('Sáb')
        ? 'Seg a Sex'
        : list.join(', ') || 'Dias específicos';
    }
    case 'weekly_target':
      return `${habit.targetCount ?? 3}x por semana`;
    case 'monthly_target':
      return `${habit.targetCount ?? 4}x por mês`;
    case 'interval':
      return `A cada ${habit.intervalDays ?? 2} dias`;
  }
}

export function buildEntryMap(entries: HabitEntry[]): Map<string, HabitEntry> {
  const map = new Map<string, HabitEntry>();
  for (const e of entries) {
    map.set(`${e.habitId}_${e.date}`, e);
  }
  return map;
}

export function getEntry(
  entryMap: Map<string, HabitEntry>,
  habitId: string,
  dateStr: string
): HabitEntry | undefined {
  return entryMap.get(`${habitId}_${dateStr}`);
}

export function getSkipsInMonth(
  habitId: string,
  monthKey: string,
  entries: HabitEntry[]
): number {
  let count = 0;
  for (const e of entries) {
    if (e.habitId === habitId && e.status === 'skipped' && e.date.startsWith(monthKey)) {
      count++;
    }
  }
  return count;
}

export function getFlexiblePeriodProgress(
  habit: Habit,
  anchorDate: string,
  entryMap: Map<string, HabitEntry>,
  weekStartsOn: 0 | 1 = 1
): { completed: number; target: number; periodLabel: string } | null {
  if (habit.frequencyType === 'weekly_target') {
    const weekDates = getWeekDates(anchorDate, weekStartsOn);
    let completed = 0;
    for (const d of weekDates) {
      if (getEntry(entryMap, habit.id, d)?.status === 'completed') completed++;
    }
    return { completed, target: habit.targetCount ?? 3, periodLabel: 'semana' };
  }
  if (habit.frequencyType === 'monthly_target') {
    const monthKey = getMonthKey(anchorDate);
    const [y, m] = monthKey.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    let completed = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const d = `${monthKey}-${String(day).padStart(2, '0')}`;
      if (getEntry(entryMap, habit.id, d)?.status === 'completed') completed++;
    }
    return { completed, target: habit.targetCount ?? 4, periodLabel: 'mês' };
  }
  return null;
}

export function groupEntriesByHabit(entries: HabitEntry[]): Map<string, HabitEntry[]> {
  const map = new Map<string, HabitEntry[]>();
  for (const e of entries) {
    let list = map.get(e.habitId);
    if (!list) {
      list = [];
      map.set(e.habitId, list);
    }
    list.push(e);
  }
  return map;
}

/**
 * Computes streaks, Habit Score (0-100 EWMA frozen on skips), completion rates,
 * weekday breakdown, quantitative totals, and skip reasons for a single habit.
 */
export function computeHabitStats(
  habit: Habit,
  entries: HabitEntry[],
  weekStartsOn: 0 | 1 = 1,
  referenceDate: string = todayStr(),
  prefilteredEntries?: HabitEntry[]
): HabitStats {
  const habitEntries = prefilteredEntries ?? entries.filter((e) => e.habitId === habit.id);
  const entryMap = new Map<string, HabitEntry>();
  for (const e of habitEntries) {
    entryMap.set(e.date, e);
  }

  const endDate =
    habit.archived && habit.archivedAt && habit.archivedAt < referenceDate
      ? habit.archivedAt
      : referenceDate;

  const allDates = habit.createdAt <= endDate ? getDateRange(habit.createdAt, endDate) : [];

  // Frequency ratio for Loop-style Habit Score decay
  let freqRatio = 1;
  if (habit.frequencyType === 'specific_days') {
    freqRatio = Math.max(1, habit.specificDays?.length ?? 7) / 7;
  } else if (habit.frequencyType === 'weekly_target') {
    freqRatio = Math.min(1, (habit.targetCount ?? 3) / 7);
  } else if (habit.frequencyType === 'monthly_target') {
    freqRatio = Math.min(1, (habit.targetCount ?? 4) / 30);
  } else if (habit.frequencyType === 'interval') {
    freqRatio = 1 / Math.max(1, habit.intervalDays ?? 2);
  }

  const multiplier = Math.pow(0.5, Math.sqrt(freqRatio) / 13.0);

  let score = 0;
  let bestStreak = 0;
  let runningStreak = 0;

  let totalCompleted = 0;
  let totalSkipped = 0;
  let totalExpected = 0;
  let totalQuantity = 0;
  let quantityDays = 0;

  const weekdayCompleted = [0, 0, 0, 0, 0, 0, 0];
  const weekdayExpected = [0, 0, 0, 0, 0, 0, 0];

  const skipReasons: Record<SkipReasonTag, number> = {
    health: 0,
    travel: 0,
    work: 0,
    rest: 0,
    other: 0,
  };

  const isFlexible =
    habit.frequencyType === 'weekly_target' || habit.frequencyType === 'monthly_target';

  for (const d of allDates) {
    const entry = entryMap.get(d);
    const scheduled = isHabitScheduledOnDate(habit, d);

    if (entry?.value !== undefined && entry.value > 0) {
      totalQuantity += entry.value;
      quantityDays++;
    }

    if (entry?.status === 'skipped') {
      totalSkipped++;
      const tag = entry.skipReason ?? 'other';
      skipReasons[tag] = (skipReasons[tag] ?? 0) + 1;
      // Skip freezes score & preserves running streak without incrementing!
      continue;
    }

    if (entry?.status === 'completed') {
      totalCompleted++;
      const wd = getWeekday(d);
      weekdayCompleted[wd]++;
      weekdayExpected[wd]++;
      totalExpected++;

      score = score * multiplier + (1 - multiplier);
      if (!isFlexible) {
        runningStreak++;
        if (runningStreak > bestStreak) bestStreak = runningStreak;
      }
    } else if (entry?.status === 'partial' && habit.goalValue && habit.goalValue > 0) {
      const ratio = Math.min(1, (entry.value ?? 0) / habit.goalValue);
      score = score * multiplier + ratio * (1 - multiplier);
      if (!isFlexible && scheduled) {
        const wd = getWeekday(d);
        weekdayExpected[wd]++;
        totalExpected++;
        if (d < referenceDate) {
          runningStreak = 0;
        }
      }
    } else if (scheduled && !isFlexible) {
      // Missed or failed on a scheduled day
      const wd = getWeekday(d);
      // Don't penalize today if the day hasn't ended yet and there's no explicit 'failed' entry
      if (d < referenceDate || entry?.status === 'failed') {
        weekdayExpected[wd]++;
        totalExpected++;
        score = score * multiplier;
        runningStreak = 0;
      }
    } else if (isFlexible) {
      // For flexible habits, gentle decay on non-completed past days
      if (d < referenceDate) {
        score = score * Math.pow(multiplier, freqRatio);
      }
    }
  }

  // Current streak calculation
  let currentStreak = 0;
  if (!isFlexible) {
    // Walk backwards from endDate
    for (let i = allDates.length - 1; i >= 0; i--) {
      const d = allDates[i];
      const scheduled = isHabitScheduledOnDate(habit, d);
      if (!scheduled) continue;

      const entry = entryMap.get(d);
      if (entry?.status === 'completed') {
        currentStreak++;
      } else if (entry?.status === 'skipped') {
        // Protected! Doesn't break, doesn't increment
        continue;
      } else {
        // If today hasn't been logged yet (and isn't explicitly failed), don't break streak yet
        if (d === referenceDate && entry?.status !== 'failed') {
          continue;
        }
        break;
      }
    }
  } else {
    // Flexible weekly/monthly streak (number of consecutive completed periods or days)
    const { current, best } = computeFlexibleStreaks(habit, entryMap, endDate, weekStartsOn);
    currentStreak = current;
    bestStreak = best;
  }

  // Completion rates over specific windows
  const calcWindowRate = (daysBack: number | null): number => {
    const start =
      daysBack === null
        ? habit.createdAt
        : addDays(endDate, -(daysBack - 1)) < habit.createdAt
          ? habit.createdAt
          : addDays(endDate, -(daysBack - 1));
    if (start > endDate) return 0;

    const windowDates = getDateRange(start, endDate);
    let comp = 0;
    let skip = 0;
    let exp = 0;

    for (const d of windowDates) {
      const entry = entryMap.get(d);
      if (entry?.status === 'skipped') {
        skip++;
        continue;
      }
      if (entry?.status === 'completed') {
        comp++;
        if (!isFlexible) exp++;
      } else if (!isFlexible && isHabitScheduledOnDate(habit, d)) {
        if (d < referenceDate || entry?.status === 'failed') {
          exp++;
        }
      }
    }

    if (isFlexible) {
      const effectiveDays = Math.max(0, windowDates.length - skip);
      if (habit.frequencyType === 'weekly_target') {
        exp = Math.max(1, Math.round((effectiveDays / 7) * (habit.targetCount ?? 3)));
      } else {
        exp = Math.max(1, Math.round((effectiveDays / 30) * (habit.targetCount ?? 4)));
      }
      return Math.min(100, Math.round((comp / exp) * 100));
    }

    if (exp === 0) return comp > 0 ? 100 : 0;
    return Math.min(100, Math.round((comp / exp) * 100));
  };

  const weekdayRates = weekdayExpected.map((exp, idx) =>
    exp === 0 ? -1 : Math.round((weekdayCompleted[idx] / exp) * 100)
  );

  let bestWeekday: number | null = null;
  let worstWeekday: number | null = null;
  for (let i = 0; i < 7; i++) {
    if (weekdayRates[i] < 0) continue;
    if (bestWeekday === null || weekdayRates[i] > weekdayRates[bestWeekday]) bestWeekday = i;
    if (worstWeekday === null || weekdayRates[i] < weekdayRates[worstWeekday]) worstWeekday = i;
  }

  const currentMonthKey = getMonthKey(referenceDate);
  const skipsThisMonth = habitEntries.filter(
    (e) => e.status === 'skipped' && e.date.startsWith(currentMonthKey)
  ).length;

  const yearStart = `${referenceDate.slice(0, 4)}-01-01`;
  const daysSinceYearStart = Math.max(1, diffDays(yearStart, referenceDate) + 1);

  return {
    habitId: habit.id,
    currentStreak,
    bestStreak: Math.max(bestStreak, currentStreak),
    habitScore: Math.round(Math.min(100, Math.max(0, score * 100))),
    completionRate7d: calcWindowRate(7),
    completionRate30d: calcWindowRate(30),
    completionRateYear: calcWindowRate(daysSinceYearStart),
    completionRateAll: calcWindowRate(null),
    totalCompleted,
    totalSkipped,
    totalExpected,
    totalMissed: Math.max(0, totalExpected - totalCompleted),
    totalQuantity,
    averageQuantity: quantityDays > 0 ? Math.round((totalQuantity / quantityDays) * 10) / 10 : 0,
    skipsThisMonth,
    weekdayRates,
    bestWeekday,
    worstWeekday,
    skipReasons,
  };
}

function computeFlexibleStreaks(
  habit: Habit,
  entryMap: Map<string, HabitEntry>,
  endDate: string,
  weekStartsOn: 0 | 1
): { current: number; best: number } {
  const target = habit.targetCount ?? (habit.frequencyType === 'weekly_target' ? 3 : 4);
  if (habit.createdAt > endDate) return { current: 0, best: 0 };

  if (habit.frequencyType === 'weekly_target') {
    const periods: { completed: number; skipped: number; isCurrent: boolean }[] = [];
    let cursor = getWeekDates(habit.createdAt, weekStartsOn)[0];
    const currentWeekStart = getWeekDates(endDate, weekStartsOn)[0];

    while (cursor <= currentWeekStart) {
      const weekDates = getWeekDates(cursor, weekStartsOn);
      let completed = 0;
      let skipped = 0;
      for (const d of weekDates) {
        const e = entryMap.get(d);
        if (e?.status === 'completed') completed++;
        if (e?.status === 'skipped') skipped++;
      }
      periods.push({ completed, skipped, isCurrent: cursor === currentWeekStart });
      cursor = addDays(cursor, 7);
    }

    return evaluatePeriodStreaks(periods, target);
  } else {
    // monthly_target
    const periods: { completed: number; skipped: number; isCurrent: boolean }[] = [];
    let [y, m] = habit.createdAt.split('-').map(Number);
    const [endY, endM] = endDate.split('-').map(Number);

    while (y < endY || (y === endY && m <= endM)) {
      const key = `${y}-${String(m).padStart(2, '0')}`;
      const daysInMonth = new Date(y, m, 0).getDate();
      let completed = 0;
      let skipped = 0;
      for (let day = 1; day <= daysInMonth; day++) {
        const d = `${key}-${String(day).padStart(2, '0')}`;
        const e = entryMap.get(d);
        if (e?.status === 'completed') completed++;
        if (e?.status === 'skipped') skipped++;
      }
      periods.push({ completed, skipped, isCurrent: y === endY && m === endM });
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }

    return evaluatePeriodStreaks(periods, target);
  }
}

function evaluatePeriodStreaks(
  periods: { completed: number; skipped: number; isCurrent: boolean }[],
  target: number
): { current: number; best: number } {
  let best = 0;
  let running = 0;

  for (const p of periods) {
    const effectiveTarget = Math.max(1, target - p.skipped);
    if (p.completed >= effectiveTarget) {
      running++;
      if (running > best) best = running;
    } else if (!p.isCurrent) {
      running = 0;
    }
  }

  // Current streak
  let current = 0;
  for (let i = periods.length - 1; i >= 0; i--) {
    const p = periods[i];
    const effectiveTarget = Math.max(1, target - p.skipped);
    if (p.completed >= effectiveTarget) {
      current++;
    } else if (p.isCurrent) {
      // Current period still in progress
      continue;
    } else {
      break;
    }
  }

  return { current, best: Math.max(best, current) };
}

/**
 * Computes global daily completion intensity across all habits for a date.
 */
export function computeDailyIntensity(
  dateStr: string,
  habits: Habit[],
  entryMap: Map<string, HabitEntry>
): {
  completed: number;
  partial: number;
  skipped: number;
  scheduled: number;
  ratio: number; // 0..1
} {
  let completed = 0;
  let partial = 0;
  let skipped = 0;
  let scheduled = 0;

  for (const habit of habits) {
    if (!isHabitActiveOnDate(habit, dateStr)) continue;
    const isFixed =
      habit.frequencyType === 'daily' ||
      habit.frequencyType === 'specific_days' ||
      habit.frequencyType === 'interval';

    const entry = getEntry(entryMap, habit.id, dateStr);

    if (entry?.status === 'skipped') {
      skipped++;
      continue;
    }

    if (isFixed) {
      if (!isHabitScheduledOnDate(habit, dateStr)) continue;
      scheduled++;
      if (entry?.status === 'completed') completed++;
      else if (entry?.status === 'partial') partial++;
    } else {
      // Flexible habits count toward the day if logged
      if (entry?.status === 'completed') {
        scheduled++;
        completed++;
      } else if (entry?.status === 'partial') {
        scheduled++;
        partial++;
      }
    }
  }

  const ratio = scheduled === 0 ? 0 : Math.min(1, (completed + partial * 0.5) / scheduled);
  return { completed, partial, skipped, scheduled, ratio };
}

/**
 * Computes pairwise positive/negative habit correlations over the last 90 days.
 */
export function computeHabitCorrelations(
  habits: Habit[],
  entries: HabitEntry[],
  referenceDate: string = todayStr()
): HabitCorrelation[] {
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeHabits.length < 2) return [];

  const entryMap = buildEntryMap(entries);
  const startDate = addDays(referenceDate, -90);
  const dates = getDateRange(startDate, addDays(referenceDate, -1));

  const results: HabitCorrelation[] = [];

  for (let i = 0; i < activeHabits.length; i++) {
    for (let j = 0; j < activeHabits.length; j++) {
      if (i === j) continue;
      const a = activeHabits[i];
      const b = activeHabits[j];

      let aDoneTotal = 0;
      let aDoneBDone = 0;
      let aMissTotal = 0;
      let aMissBDone = 0;

      for (const d of dates) {
        if (!isHabitScheduledOnDate(a, d) || !isHabitScheduledOnDate(b, d)) continue;
        const ea = getEntry(entryMap, a.id, d);
        const eb = getEntry(entryMap, b.id, d);
        if (ea?.status === 'skipped' || eb?.status === 'skipped') continue;

        const aDone = ea?.status === 'completed';
        const bDone = eb?.status === 'completed';

        if (aDone) {
          aDoneTotal++;
          if (bDone) aDoneBDone++;
        } else {
          aMissTotal++;
          if (bDone) aMissBDone++;
        }
      }

      if (aDoneTotal >= 5 && aMissTotal >= 4) {
        const rateWhenADone = Math.round((aDoneBDone / aDoneTotal) * 100);
        const rateWhenAMissed = Math.round((aMissBDone / aMissTotal) * 100);
        const lift = rateWhenADone - rateWhenAMissed;

        if (Math.abs(lift) >= 10) {
          results.push({
            habitAId: a.id,
            habitBId: b.id,
            habitAName: `${a.icon} ${a.name}`,
            habitBName: `${b.icon} ${b.name}`,
            habitAColor: a.color,
            habitBColor: b.color,
            rateWhenADone,
            rateWhenAMissed,
            lift,
            sampleSize: aDoneTotal + aMissTotal,
          });
        }
      }
    }
  }

  return results
    .sort((x, y) => Math.abs(y.lift) - Math.abs(x.lift))
    .slice(0, 6);
}
