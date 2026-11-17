import { context, reddit, redis } from '@devvit/web/server';
import type {
  CommunityGhost,
  LeaderboardEntry,
  PlayerProfile,
  SkinId,
} from '../../shared/api';
import { CUSTOM_LEVEL_PREFIX } from '../../shared/editor';
import {
  LEADERBOARD_ENGINE_VERSION,
  reverifyLeaderboard,
} from '../../shared/leaderboard';
import { DAILY_LEVELS, type LevelDef } from '../../shared/levels';
import { resolveLevel } from './customLevels';
import {
  buildSeedCommunityGhosts,
  buildSeedLeaderboard,
} from '../../shared/presets';

export const ALL_SKINS: SkinId[] = [
  'hooded-runner',
  'cyber-cat',
  'chrono-mage',
  'void-knight',
];

/** Skins earned by clearing a chamber (`LevelDef.rewardSkinId`), never free. */
export const REWARD_SKINS: SkinId[] = [
  'crowned-sovereign',
  'clockwork-automaton',
];

const COMMUNITY_GHOST_CAP = 40;
const LEADERBOARD_PER_LEVEL = 10;

export type Runner = {
  /** Display form, e.g. "u/name". */
  name: string;
  /** Raw Reddit username, or null for logged-out viewers. */
  raw: string | null;
};

export const getRunner = async (): Promise<Runner> => {
  const raw = (await reddit.getCurrentUsername()) ?? null;
  return { name: raw ? `u/${raw}` : 'u/TimeRunner', raw };
};

export const postUrlFor = (postId: string): string =>
  `https://www.reddit.com/r/${context.subredditName}/comments/${postId.replace(/^t3_/, '')}/`;

export const createDefaultProfile = (username: string): PlayerProfile => ({
  username,
  streak: 0,
  spiritInk: 100,
  mapFragments: 1,
  starsByLevel: {},
  bestTimeMsByLevel: {},
  bestAttemptsByLevel: {},
  unlockedRelics: ['echo-hourglass'],
  unlockedSkins: [...ALL_SKINS],
  selectedSkin: 'hooded-runner',
  tutorialDone: false,
  totalClears: 0,
  flairOptOut: false,
  flairText: '',
  goldFragments: [],
  collectedInkCaches: [],
  unlockedUpgrades: [],
  satchelSpoils: {},
  bossRelicUses: {},
});

export const getProfile = async (username: string): Promise<PlayerProfile> => {
  try {
    const raw = await redis.get(`profile:${username}`);
    if (raw) {
      const parsed: PlayerProfile = JSON.parse(raw);
      const merged = { ...createDefaultProfile(username), ...parsed };
      // Players who cleared anything before the tutorial existed don't need it.
      if (!merged.tutorialDone && Object.keys(merged.starsByLevel).length > 0) {
        merged.tutorialDone = true;
      }
      const earned = merged.unlockedSkins.filter((s) =>
        REWARD_SKINS.includes(s)
      );
      return { ...merged, unlockedSkins: [...ALL_SKINS, ...earned] };
    }
  } catch (err) {
    console.error('Failed to parse profile from redis:', err);
  }
  return createDefaultProfile(username);
};

export const saveProfile = async (profile: PlayerProfile): Promise<void> => {
  await redis.set(`profile:${profile.username}`, JSON.stringify(profile));
};

const isCustomLevelId = (levelId: string): boolean =>
  levelId.startsWith(CUSTOM_LEVEL_PREFIX);

/**
 * The board a chamber's runs are ranked on: its own for a player-made
 * chamber, the campaign board otherwise. Daily challenges have none here;
 * they rank only on their day's board (`core/daily.ts`).
 */
export const leaderboardKeyFor = (levelId: string): string | null =>
  isCustomLevelId(levelId)
    ? `leaderboard:custom:${levelId}`
    : DAILY_LEVELS.some((lvl) => lvl.id === levelId)
      ? null
      : 'leaderboard:global';

const engineKey = (key: string): string => `${key}:engine`;

/**
 * Reads a board, re-verifying it once per engine version: runs that no
 * longer reach the exit are dropped and every star is recomputed.
 */
const readLeaderboard = async (
  key: string
): Promise<LeaderboardEntry[] | null> => {
  try {
    const [raw, engine] = await Promise.all([
      redis.get(key),
      redis.get(engineKey(key)),
    ]);
    if (!raw) return null;
    const parsed: LeaderboardEntry[] = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    if (engine === LEADERBOARD_ENGINE_VERSION) return parsed;

    const levels = new Map<string, LevelDef | null>();
    for (const id of new Set(parsed.map((e) => e.levelId))) {
      levels.set(id, await resolveLevel(id));
    }
    const cleaned = rankEntries(
      reverifyLeaderboard(parsed, (id) => levels.get(id) ?? null)
    );
    await Promise.all([
      redis.set(key, JSON.stringify(cleaned)),
      redis.set(engineKey(key), LEADERBOARD_ENGINE_VERSION),
    ]);
    if (cleaned.length !== parsed.length) {
      console.log(
        `Leaderboard ${key}: removed ${parsed.length - cleaned.length} run(s) that don't reach the exit`
      );
    }
    return cleaned;
  } catch (err) {
    console.error(`Failed to read leaderboard ${key}:`, err);
  }
  return null;
};

/** Campaign boards plus, when given, one player-made chamber's board. */
export const getLeaderboard = async (
  customLevelId?: string
): Promise<LeaderboardEntry[]> => {
  const global = (await readLeaderboard('leaderboard:global')) ?? [];
  const campaign = global.length > 0 ? global : buildSeedLeaderboard();
  const key = customLevelId ? leaderboardKeyFor(customLevelId) : null;
  if (!key) return campaign;
  const custom = (await readLeaderboard(key)) ?? [];
  return [...custom, ...campaign];
};

const rankEntries = (entries: LeaderboardEntry[]): LeaderboardEntry[] => {
  const byLevel = new Map<string, LeaderboardEntry[]>();
  for (const entry of entries) {
    const bucket = byLevel.get(entry.levelId) ?? [];
    bucket.push(entry);
    byLevel.set(entry.levelId, bucket);
  }
  const combined: LeaderboardEntry[] = [];
  for (const [, bucket] of byLevel) {
    bucket.sort((a, b) =>
      a.attempts !== b.attempts ? a.attempts - b.attempts : a.timeMs - b.timeMs
    );
    combined.push(
      ...bucket
        .slice(0, LEADERBOARD_PER_LEVEL)
        .map((item, idx) => ({ ...item, rank: idx + 1 }))
    );
  }
  return combined;
};

/**
 * Upserts a player's best run. Player-made chambers get their own key so the
 * campaign board (sent on every load) doesn't grow with every new chamber.
 */
export const saveLeaderboardEntry = async (
  entry: LeaderboardEntry
): Promise<LeaderboardEntry[]> => {
  const key = leaderboardKeyFor(entry.levelId);
  if (!key) return getLeaderboard();
  const existing =
    (await readLeaderboard(key)) ??
    (isCustomLevelId(entry.levelId) ? [] : buildSeedLeaderboard());
  const previous = existing.find(
    (e) => e.username === entry.username && e.levelId === entry.levelId
  );
  const isBetter =
    !previous ||
    entry.attempts < previous.attempts ||
    (entry.attempts === previous.attempts && entry.timeMs < previous.timeMs);
  const next = isBetter
    ? [
        ...existing.filter(
          (e) => !(e.username === entry.username && e.levelId === entry.levelId)
        ),
        entry,
      ]
    : existing;
  const ranked = rankEntries(next);
  await Promise.all([
    redis.set(key, JSON.stringify(ranked)),
    redis.set(engineKey(key), LEADERBOARD_ENGINE_VERSION),
  ]);
  return ranked;
};

export const getCommunityGhosts = async (): Promise<CommunityGhost[]> => {
  try {
    const raw = await redis.get('ghosts:community');
    if (raw) {
      const parsed: CommunityGhost[] = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch (err) {
    console.error('Failed to parse community ghosts from redis:', err);
  }
  return buildSeedCommunityGhosts();
};

/** Keeps the newest share plus the best-voted ghosts, capped. */
export const saveCommunityGhosts = async (
  ghosts: CommunityGhost[],
  pinnedId?: string
): Promise<CommunityGhost[]> => {
  const pinned = pinnedId ? ghosts.filter((g) => g.id === pinnedId) : [];
  const rest = ghosts
    .filter((g) => g.id !== pinnedId)
    .sort((a, b) => b.upvotes - a.upvotes);
  const kept = [...pinned, ...rest].slice(0, COMMUNITY_GHOST_CAP);
  await redis.set('ghosts:community', JSON.stringify(kept));
  return kept;
};

/** One upvote per Redditor per ghost; returns false if they already voted. */
export const recordGhostUpvote = async (
  ghostId: string,
  voter: string
): Promise<boolean> => {
  const added = await redis.hSetNX(`ghost:upvoters:${ghostId}`, voter, '1');
  return added === 1;
};
