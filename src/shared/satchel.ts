import type { PlayerProfile } from './api';
import type { LevelDef } from './levels';

/** Profile key for an ink cache: cache ids are only unique per chamber. */
export const inkCacheKey = (levelId: string, cacheId: string): string =>
  `${levelId}/${cacheId}`;

/**
 * Banks the secrets a server-verified run picked up: the chamber's Gold
 * Fragment (stored by chamber id) and each Spirit Ink cache, each once ever.
 * Only ids the chamber defines count.
 */
export const awardRunSecrets = (
  profile: Pick<
    PlayerProfile,
    'goldFragments' | 'collectedInkCaches' | 'spiritInk'
  >,
  level: Pick<LevelDef, 'id' | 'goldFragment' | 'inkCaches'>,
  verified: { goldFragmentCollected?: boolean; collectedInkCaches?: string[] }
): { goldFragmentEarned: string | null; inkCachesEarned: string[] } => {
  let goldFragmentEarned: string | null = null;
  if (verified.goldFragmentCollected && level.goldFragment) {
    const goldList = (profile.goldFragments ??= []);
    if (!goldList.includes(level.id)) {
      goldList.push(level.id);
      goldFragmentEarned = level.id;
    }
  }
  const inkCachesEarned: string[] = [];
  const caches = level.inkCaches ?? [];
  for (const cacheId of new Set(verified.collectedInkCaches ?? [])) {
    const def = caches.find((x) => x.id === cacheId);
    if (!def) continue;
    const cacheList = (profile.collectedInkCaches ??= []);
    const key = inkCacheKey(level.id, cacheId);
    // Bare ids are how the first build stored them; still count as taken.
    if (cacheList.includes(key) || cacheList.includes(cacheId)) continue;
    cacheList.push(key);
    profile.spiritInk += def.amount;
    inkCachesEarned.push(cacheId);
  }
  return { goldFragmentEarned, inkCachesEarned };
};
