const DAY_MS = 24 * 60 * 60 * 1000;
export const DAILY_START_DATE = '2026-12-03';

/** Zero-based publication day, independent of chamber IDs or list length. */
export const dailyDayIndex = (date: string): number | null => {
  const ms = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== date)
    return null;
  const day = Math.floor(
    (ms - Date.parse(`${DAILY_START_DATE}T00:00:00Z`)) / DAY_MS
  );
  return day >= 0 ? day : null;
};

/** Daily 1 is December 3; edition numbers keep increasing when chambers repeat. */
export const dailyNumberForDate = (date: string): number | null => {
  const index = dailyDayIndex(date);
  return index === null ? null : index + 1;
};

/** Saved labels may predate the current order; the post date owns its number. */
export const formatDailyDayLabel = (
  date: string,
  chamberLabel = ''
): string => {
  const number = dailyNumberForDate(date);
  if (number === null) return chamberLabel || 'Daily Challenge';
  const theme = chamberLabel
    .replace(/^Daily\s+\d+\s*(?:[•·—-]\s*)?/, '')
    .trim();
  return `Daily ${number}${theme ? ` • ${theme}` : ''}`;
};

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
