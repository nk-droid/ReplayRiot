import { redis } from '@devvit/web/server';
import type { CustomLevelInfo, GhostRun } from '../../shared/api';
import {
  compileCustomLevel,
  CUSTOM_LEVEL_PREFIX,
  parseCustomLevelSpec,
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

const levelKey = (id: string): string => `custom:${id}`;
const clearsKey = (id: string): string => `custom:${id}:clears`;

export const newCustomLevelId = (): string =>
  `${CUSTOM_LEVEL_PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const saveCustomLevel = async (
  level: StoredCustomLevel
): Promise<void> => {
  await redis.set(levelKey(level.id), JSON.stringify(level));
};

export const loadCustomLevel = async (
  id: string
): Promise<StoredCustomLevel | null> => {
  if (!id.startsWith(CUSTOM_LEVEL_PREFIX)) return null;
  try {
    const raw = await redis.get(levelKey(id));
    if (!raw) return null;
    const parsed: StoredCustomLevel = JSON.parse(raw);
    const spec = parseCustomLevelSpec(parsed.spec);
    return spec ? { ...parsed, spec } : null;
  } catch (err) {
    console.error(`Failed to load custom level ${id}:`, err);
    return null;
  }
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
