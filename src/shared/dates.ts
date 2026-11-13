const DAY_MS = 24 * 60 * 60 * 1000;

export const utcDateString = (ms: number = Date.now()): string =>
  new Date(ms).toISOString().slice(0, 10);

export const previousUtcDate = (date: string): string =>
  utcDateString(Date.parse(`${date}T00:00:00Z`) - DAY_MS);

export const formatDailyDate = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
