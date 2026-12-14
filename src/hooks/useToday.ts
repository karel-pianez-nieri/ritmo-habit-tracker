import { useEffect, useState } from 'react';
import { todayStr } from '../utils/dates';

/**
 * Returns today's YYYY-MM-DD string and refreshes automatically at local midnight
 * or when the app tab returns to foreground.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => todayStr());

  useEffect(() => {
    const sync = () => {
      const current = todayStr();
      setToday((prev) => (prev === current ? prev : current));
    };

    const scheduleMidnightTick = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1
      );
      const ms = Math.max(1000, nextMidnight.getTime() - now.getTime());
      return window.setTimeout(() => {
        sync();
        timerId = scheduleMidnightTick();
      }, ms);
    };

    let timerId = scheduleMidnightTick();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') sync();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', sync);

    return () => {
      window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', sync);
    };
  }, []);

  return today;
}
