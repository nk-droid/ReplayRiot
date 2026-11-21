import { redis } from '@devvit/web/server';
import type { CustomLevelInfo, GhostRun } from '../../shared/api';
import {
  buildSeedCustomLevels,
  compileCustomLevel,
  CUSTOM_LEVEL_PREFIX,
  parseCustomLevelSpec,
  SEED_CUSTOM_LEVELS,
  type ChamberRules,
  type CustomLevelSpec,
} from '../../shared/editor';
import { getLevelById, type LevelDef } from '../../shared/levels';

export type StoredCustomLevel = {
  id: string;
  title: string;
  creator: string;
  spec: CustomLevelSpec;
  parClones: number;
  parTimeMs: number;
  createdAt: number;
  postId: string;
  solution: { ghostRuns: GhostRun[]; winningInputs: number[] };
  /** Absent on chambers published before echo rules (they keep classic clones). */
  rules?: ChamberRules;
};

const CUSTOM_INDEX_KEY = 'custom:index';
const MAX_CUSTOM_INDEX = 30;
const levelKey = (id: string): string => `custom:${id}`;
const clearsKey = (id: string): string => `custom:${id}:clears`;

export const newCustomLevelId = (): string =>
  `${CUSTOM_LEVEL_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const saveCustomLevel = async (
  level: StoredCustomLevel
): Promise<void> => {
  await redis.set(levelKey(level.id), JSON.stringify(level));
  try {
    const rawIdx = await redis.get(CUSTOM_INDEX_KEY);
    let ids: string[] = [];
    if (rawIdx) {
      const parsed: unknown = JSON.parse(rawIdx);
      if (Array.isArray(parsed)) {
        ids = parsed.filter((id): id is string => typeof id === 'string');
      }
    }
    const next = [level.id, ...ids.filter((id) => id !== level.id)].slice(
      0,
      MAX_CUSTOM_INDEX
    );
    await redis.set(CUSTOM_INDEX_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn('Could not update custom level index:', err);
  }
};

export const loadCustomLevel = async (
  id: string
): Promise<StoredCustomLevel | null> => {
  if (!id.startsWith(CUSTOM_LEVEL_PREFIX)) return null;
  try {
    const raw = await redis.get(levelKey(id));
    if (raw) {
      const parsed: StoredCustomLevel = JSON.parse(raw);
      const spec = parseCustomLevelSpec(parsed.spec);
      return spec ? { ...parsed, spec } : null;
    }
  } catch (err) {
    console.error(`Failed to load custom level ${id}:`, err);
  }
  const seed = SEED_CUSTOM_LEVELS.find((c) => c.id === id);
  if (!seed) return null;
  return {
    id: seed.id,
    title: seed.title,
    creator: seed.creator,
    spec: seed.spec,
    parClones: seed.parClones,
    parTimeMs: seed.parTimeMs,
    createdAt: 0,
    postId: '',
    solution: seed.solution,
    ...(seed.rules ? { rules: seed.rules } : {}),
  };
};

export const compileStoredLevel = (stored: StoredCustomLevel): LevelDef =>
  compileCustomLevel(stored.spec, {
    id: stored.id,
    title: stored.title,
    creator: stored.creator,
    parClones: stored.parClones,
    parTimeMs: stored.parTimeMs,
    classicClones: stored.rules !== 'echo',
  });

/**
 * Campaign chamber, daily challenge or published player-made chamber; null
 * if unknown.
 */
export const resolveLevel = async (
  levelId: string
): Promise<LevelDef | null> => {
  const builtIn = getLevelById(levelId);
  if (builtIn) return builtIn;
  const stored = await loadCustomLevel(levelId);
  return stored ? compileStoredLevel(stored) : null;
};

export const incrementCustomClears = async (id: string): Promise<number> =>
  redis.incrBy(clearsKey(id), 1);

export const toCustomLevelInfo = async (
  stored: StoredCustomLevel
): Promise<CustomLevelInfo> => {
  const clears = Number((await redis.get(clearsKey(stored.id))) ?? '0') || 0;
  return {
    id: stored.id,
    title: stored.title,
    creator: stored.creator,
    spec: stored.spec,
    parClones: stored.parClones,
    parTimeMs: stored.parTimeMs,
    clears,
    ...(stored.rules ? { rules: stored.rules } : {}),
    solution: stored.solution,
  };
};

/**
 * Lists recently published Reddit user-created chambers followed by curated
 * seeded community challenges (deduplicated by id).
 */
export const listCustomLevels = async (
  limit = 20
): Promise<CustomLevelInfo[]> => {
  const out: CustomLevelInfo[] = [];
  const seen = new Set<string>();
  try {
    const rawIdx = await redis.get(CUSTOM_INDEX_KEY);
    if (rawIdx) {
      const parsed: unknown = JSON.parse(rawIdx);
      const ids = Array.isArray(parsed)
        ? parsed
            .filter((id): id is string => typeof id === 'string')
            .slice(0, limit)
        : [];
      const loaded = await Promise.all(ids.map((id) => loadCustomLevel(id)));
      const infos = await Promise.all(
        loaded
          .filter((item): item is StoredCustomLevel => item !== null)
          .map((item) => toCustomLevelInfo(item))
      );
      for (const info of infos) {
        if (!seen.has(info.id)) {
          seen.add(info.id);
          out.push(info);
        }
      }
    }
  } catch (err) {
    console.warn('Could not list custom levels:', err);
  }
  const seeds = buildSeedCustomLevels();
  const extraClears = await Promise.all(
    seeds.map((s) =>
      redis
        .get(clearsKey(s.id))
        .then((v) => Number(v ?? '0') || 0)
        .catch(() => 0)
    )
  );
  seeds.forEach((seed, idx) => {
    if (seen.has(seed.id)) return;
    seen.add(seed.id);
    out.push({
      ...seed,
      clears: seed.clears + (extraClears[idx] ?? 0),
    });
  });
  return out;
};
