import { useEffect, useState } from 'react';

const getTodayStart = () => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
};

export const useTodayStart = () => {
  const [todayStart, setTodayStart] = useState(getTodayStart);

  useEffect(() => {
    const update = () => {
      const current = getTodayStart();
      setTodayStart((previous) => (previous.getTime() === current.getTime() ? previous : current));
    };
    const tomorrow = new Date(todayStart);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const timer = setTimeout(update, Math.max(0, tomorrow.getTime() - Date.now()));

    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [todayStart]);

  return todayStart;
};
