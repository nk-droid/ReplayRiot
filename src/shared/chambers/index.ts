import type { LevelDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { STAGE_001, STAGE_001_SOLUTION } from './stage001';
import { STAGE_002, STAGE_002_SOLUTION } from './stage002';
import { STAGE_003, STAGE_003_SOLUTION } from './stage003';
import { STAGE_004, STAGE_004_SOLUTION } from './stage004';
import { STAGE_005, STAGE_005_SOLUTION } from './stage005';
import { STAGE_006, STAGE_006_SOLUTION } from './stage006';
import { STAGE_007, STAGE_007_SOLUTION } from './stage007';
import { STAGE_008, STAGE_008_SOLUTION } from './stage008';
import { STAGE_009, STAGE_009_SOLUTION } from './stage009';
import { STAGE_010, STAGE_010_SOLUTION } from './stage010';
import { DAILY_001, DAILY_001_SOLUTION } from './daily001';
import { DAILY_002, DAILY_002_SOLUTION } from './daily002';
import { DAILY_003, DAILY_003_SOLUTION } from './daily003';
import { DAILY_004, DAILY_004_SOLUTION } from './daily004';
import { DAILY_005, DAILY_005_SOLUTION } from './daily005';
import { DAILY_006, DAILY_006_SOLUTION } from './daily006';
import { DAILY_007, DAILY_007_SOLUTION } from './daily007';
import { DAILY_008, DAILY_008_SOLUTION } from './daily008';
import { DAILY_009, DAILY_009_SOLUTION } from './daily009';
import { DAILY_010, DAILY_010_SOLUTION } from './daily010';

/**
 * Chambers built from `plans/` one file each (`stageNNN.ts`, `dailyNNN.ts`):
 * the LevelDef plus its scripted solution.
 */

/** Campaign stages 1–10, in play order. */
export const EARLY_CAMPAIGN: LevelDef[] = [
  STAGE_001,
  STAGE_002,
  STAGE_003,
  STAGE_004,
  STAGE_005,
  STAGE_006,
  STAGE_007,
  STAGE_008,
  STAGE_009,
  STAGE_010,
];

/** Daily challenges in schedule order (daily 1 first). */
export const DAILY_CHAMBERS: LevelDef[] = [
  DAILY_001,
  DAILY_002,
  DAILY_003,
  DAILY_004,
  DAILY_005,
  DAILY_006,
  DAILY_007,
  DAILY_008,
  DAILY_009,
  DAILY_010,
];

const ALL: Array<[LevelDef, LevelSolutionScript]> = [
  [STAGE_001, STAGE_001_SOLUTION],
  [STAGE_002, STAGE_002_SOLUTION],
  [STAGE_003, STAGE_003_SOLUTION],
  [STAGE_004, STAGE_004_SOLUTION],
  [STAGE_005, STAGE_005_SOLUTION],
  [STAGE_006, STAGE_006_SOLUTION],
  [STAGE_007, STAGE_007_SOLUTION],
  [STAGE_008, STAGE_008_SOLUTION],
  [STAGE_009, STAGE_009_SOLUTION],
  [STAGE_010, STAGE_010_SOLUTION],
  [DAILY_001, DAILY_001_SOLUTION],
  [DAILY_002, DAILY_002_SOLUTION],
  [DAILY_003, DAILY_003_SOLUTION],
  [DAILY_004, DAILY_004_SOLUTION],
  [DAILY_005, DAILY_005_SOLUTION],
  [DAILY_006, DAILY_006_SOLUTION],
  [DAILY_007, DAILY_007_SOLUTION],
  [DAILY_008, DAILY_008_SOLUTION],
  [DAILY_009, DAILY_009_SOLUTION],
  [DAILY_010, DAILY_010_SOLUTION],
];

/** Scripted solutions for every chamber above, by chamber id. */
export const CHAMBER_SOLUTIONS: Record<string, LevelSolutionScript> =
  Object.fromEntries(ALL.map(([level, solution]) => [level.id, solution]));
