import type { PostKind } from './api';
import { formatDailyDayLabel } from './dates';
import { isRecord } from './guards';

/** Feed-only data; no replay inputs or community level lists. */
export type SplashSummary = {
  postKind: PostKind;
  playersToday?: number;
  todayDailyTitle?: string;
  todayDailySubtitle?: string;
  todayDailyDayLabel?: string;
  todayDailyBg?: string;
  daily?: {
    date?: string;
    levelId?: string;
    levelTitle?: string;
    relayAuthor?: string;
    usesRelay?: boolean;
    runners?: number;
  };
  customLevel?: { title?: string; creator?: string; clears?: number };
  profile?: { streak?: number };
};

/**
 * Backdrop files renamed since older posts saved their path in postData
 * (the moonlit courtyard became a jpg on 2026-12-06).
 */
const RENAMED_BACKDROPS: Readonly<Record<string, string>> = {
  'assets/backgrounds/moonlit-courtyard.png':
    'assets/backgrounds/moonlit-courtyard.jpg',
};

const currentBgUrl = (url: string): string => RENAMED_BACKDROPS[url] ?? url;

/** Also supports daily posts created before artwork was included in postData. */
export const splashFromPostData = (raw: unknown): SplashSummary | null => {
  if (!isRecord(raw) || typeof raw.levelId !== 'string') return null;
  if (
    raw.kind === 'daily' &&
    typeof raw.date === 'string' &&
    typeof raw.levelTitle === 'string'
  ) {
    return {
      postKind: 'daily',
      todayDailyTitle: raw.levelTitle,
      ...(typeof raw.levelSubtitle === 'string'
        ? { todayDailySubtitle: raw.levelSubtitle }
        : {}),
      todayDailyDayLabel: formatDailyDayLabel(
        raw.date,
        typeof raw.levelDayLabel === 'string' ? raw.levelDayLabel : ''
      ),
      ...(typeof raw.levelBg === 'string'
        ? { todayDailyBg: currentBgUrl(raw.levelBg) }
        : {}),
      daily: {
        date: raw.date,
        levelId: raw.levelId,
        levelTitle: raw.levelTitle,
        ...(typeof raw.relayAuthor === 'string'
          ? { relayAuthor: raw.relayAuthor }
          : {}),
        ...(typeof raw.usesRelay === 'boolean'
          ? { usesRelay: raw.usesRelay }
          : {}),
      },
    };
  }
  if (
    raw.kind === 'custom' &&
    typeof raw.title === 'string' &&
    typeof raw.creator === 'string'
  ) {
    return {
      postKind: 'custom',
      customLevel: { title: raw.title, creator: raw.creator },
    };
  }
  return null;
};

/** A failed or incomplete lookup must never turn a challenge into a campaign card. */
export const mergeSplashSummary = (
  initial: SplashSummary | null,
  refreshed: SplashSummary
): SplashSummary => {
  if (
    initial &&
    (initial.postKind === 'daily' || initial.postKind === 'custom') &&
    initial.postKind !== refreshed.postKind
  ) {
    return { ...refreshed, ...initial };
  }
  return {
    ...initial,
    ...refreshed,
    ...(initial?.daily || refreshed.daily
      ? { daily: { ...initial?.daily, ...refreshed.daily } }
      : {}),
  };
};
