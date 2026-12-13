import type {
  Habit,
  HabitEntry,
  SignalLog,
  WellnessHabitCorrelation,
  WellnessSignal,
} from '../types/habit';
import { addDays, getDateRange, todayStr } from './dates';
import { buildEntryMap, getEntry, isHabitScheduledOnDate } from './habitEngine';

export function buildSignalLogMap(logs: SignalLog[]): Map<string, SignalLog> {
  const map = new Map<string, SignalLog>();
  for (const log of logs) {
    map.set(`${log.signalId}_${log.date}`, log);
  }
  return map;
}

export function getSignalLog(
  logMap: Map<string, SignalLog>,
  signalId: string,
  dateStr: string
): SignalLog | undefined {
  return logMap.get(`${signalId}_${dateStr}`);
}

export interface SignalSummaryStats {
  signalId: string;
  count30d: number;
  count90d: number;
  count365d: number;
  countYear: number;
  countAll: number;
  lastDate: string | null;
}

export function computeSignalStats(
  signal: WellnessSignal,
  logs: SignalLog[],
  referenceDate: string = todayStr()
): SignalSummaryStats {
  const cut30 = addDays(referenceDate, -29);
  const cut90 = addDays(referenceDate, -89);
  const cut365 = addDays(referenceDate, -364);
  const yearPrefix = `${referenceDate.slice(0, 4)}-`;

  let count30d = 0;
  let count90d = 0;
  let count365d = 0;
  let countYear = 0;
  let countAll = 0;
  let lastDate: string | null = null;

  for (const l of logs) {
    if (l.signalId !== signal.id) continue;
    if (l.date > referenceDate) continue;
    countAll++;
    if (l.date >= cut30) count30d++;
    if (l.date >= cut90) count90d++;
    if (l.date >= cut365) count365d++;
    if (l.date.startsWith(yearPrefix)) countYear++;
    if (!lastDate || l.date > lastDate) lastDate = l.date;
  }

  return {
    signalId: signal.id,
    count30d,
    count90d,
    count365d,
    countYear,
    countAll,
    lastDate,
  };
}

/**
 * Crosses binary wellness signals (symptoms / feelings / physical pain) with habits.
 * Supports:
 * - lagDays = 0: Same day (Habit on day D vs Signal on day D)
 * - lagDays = 1: Next day (Habit on day D vs Signal on day D+1, e.g. workout -> soreness next day)
 */
export function computeWellnessHabitCorrelations(
  signals: WellnessSignal[],
  logs: SignalLog[],
  habits: Habit[],
  entries: HabitEntry[],
  options: {
    lagDays?: 0 | 1;
    windowDays?: number;
    referenceDate?: string;
    minLift?: number;
  } = {}
): WellnessHabitCorrelation[] {
  const {
    lagDays = 0,
    windowDays = 365,
    referenceDate = todayStr(),
    minLift = 10,
  } = options;

  const activeSignals = signals.filter((s) => !s.archived);
  const activeHabits = habits.filter((h) => !h.archived);
  if (activeSignals.length === 0 || activeHabits.length === 0) return [];

  const entryMap = buildEntryMap(entries);
  const logMap = buildSignalLogMap(logs);

  const startDate = addDays(referenceDate, -windowDays);
  const endHabitDate = addDays(referenceDate, lagDays === 1 ? -1 : 0);
  if (startDate > endHabitDate) return [];

  const dates = getDateRange(startDate, endHabitDate);
  const results: WellnessHabitCorrelation[] = [];

  for (const signal of activeSignals) {
    for (const habit of activeHabits) {
      let doneAndSig = 0;
      let doneNoSig = 0;
      let missAndSig = 0;
      let missNoSig = 0;

      for (const d of dates) {
        if (d < habit.createdAt) continue;
        // Skip today for incomplete habits so we don't bias with unfinished days
        if (d === referenceDate && !getEntry(entryMap, habit.id, d)) continue;
        if (!isHabitScheduledOnDate(habit, d)) continue;

        const signalDate = lagDays === 0 ? d : addDays(d, 1);
        if (signalDate < signal.createdAt || signalDate > referenceDate) continue;

        const entry = getEntry(entryMap, habit.id, d);
        if (entry?.status === 'skipped') continue;

        const habitDone = entry?.status === 'completed';
        const hasSignal = Boolean(getSignalLog(logMap, signal.id, signalDate));

        if (habitDone) {
          if (hasSignal) doneAndSig++;
          else doneNoSig++;
        } else {
          if (hasSignal) missAndSig++;
          else missNoSig++;
        }
      }

      const doneTotal = doneAndSig + doneNoSig;
      const missTotal = missAndSig + missNoSig;
      const sigPresentTotal = doneAndSig + missAndSig;
      const sigAbsentTotal = doneNoSig + missNoSig;
      const sampleSize = doneTotal + missTotal;

      // Require enough data in both buckets to avoid noisy coincidences
      if (doneTotal < 4 || missTotal < 4 || sigPresentTotal < 3 || sigAbsentTotal < 3) {
        continue;
      }

      const signalRateWhenHabitDone = Math.round((doneAndSig / doneTotal) * 100);
      const signalRateWhenHabitMissed = Math.round((missAndSig / missTotal) * 100);
      const signalLift = signalRateWhenHabitDone - signalRateWhenHabitMissed;

      const habitRateWhenSignalPresent = Math.round((doneAndSig / sigPresentTotal) * 100);
      const habitRateWhenSignalAbsent = Math.round((doneNoSig / sigAbsentTotal) * 100);
      const habitLift = habitRateWhenSignalPresent - habitRateWhenSignalAbsent;

      if (Math.abs(signalLift) >= minLift || Math.abs(habitLift) >= minLift) {
        results.push({
          signalId: signal.id,
          signalName: signal.name,
          signalIcon: signal.icon,
          signalColor: signal.color,
          signalPolarity: signal.polarity,
          habitId: habit.id,
          habitName: habit.name,
          habitIcon: habit.icon,
          habitColor: habit.color,
          signalRateWhenHabitDone,
          signalRateWhenHabitMissed,
          signalLift,
          habitRateWhenSignalPresent,
          habitRateWhenSignalAbsent,
          habitLift,
          signalOccurrences: sigPresentTotal,
          sampleSize,
          lagDays,
        });
      }
    }
  }

  return results.sort(
    (a, b) =>
      Math.max(Math.abs(b.signalLift), Math.abs(b.habitLift)) -
      Math.max(Math.abs(a.signalLift), Math.abs(a.habitLift))
  );
}
