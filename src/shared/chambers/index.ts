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
import { STAGE_011, STAGE_011_SOLUTION } from './stage011';
import { STAGE_012, STAGE_012_SOLUTION } from './stage012';
import { STAGE_013, STAGE_013_SOLUTION } from './stage013';
import { STAGE_014, STAGE_014_SOLUTION } from './stage014';
import { STAGE_015, STAGE_015_SOLUTION } from './stage015';
import { STAGE_016, STAGE_016_SOLUTION } from './stage016';
import { STAGE_017, STAGE_017_SOLUTION } from './stage017';
import { STAGE_018, STAGE_018_SOLUTION } from './stage018';
import { STAGE_019, STAGE_019_SOLUTION } from './stage019';
import { STAGE_020, STAGE_020_SOLUTION } from './stage020';
import { STAGE_021, STAGE_021_SOLUTION } from './stage021';
import { STAGE_022, STAGE_022_SOLUTION } from './stage022';
import { STAGE_023, STAGE_023_SOLUTION } from './stage023';
import { STAGE_024, STAGE_024_SOLUTION } from './stage024';
import { STAGE_025, STAGE_025_SOLUTION } from './stage025';
import { STAGE_026, STAGE_026_SOLUTION } from './stage026';
import { STAGE_027, STAGE_027_SOLUTION } from './stage027';
import { STAGE_028, STAGE_028_SOLUTION } from './stage028';
import { STAGE_029, STAGE_029_SOLUTION } from './stage029';
import { STAGE_030, STAGE_030_SOLUTION } from './stage030';
import { STAGE_031, STAGE_031_SOLUTION } from './stage031';
import { STAGE_032, STAGE_032_SOLUTION } from './stage032';
import { STAGE_033, STAGE_033_SOLUTION } from './stage033';
import { STAGE_034, STAGE_034_SOLUTION } from './stage034';
import { STAGE_035, STAGE_035_SOLUTION } from './stage035';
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
import { DAILY_011, DAILY_011_SOLUTION } from './daily011';
import { DAILY_012, DAILY_012_SOLUTION } from './daily012';
import { DAILY_013, DAILY_013_SOLUTION } from './daily013';
import { DAILY_014, DAILY_014_SOLUTION } from './daily014';
import { DAILY_015, DAILY_015_SOLUTION } from './daily015';
import { DAILY_016, DAILY_016_SOLUTION } from './daily016';
import { DAILY_017, DAILY_017_SOLUTION } from './daily017';
import { DAILY_018, DAILY_018_SOLUTION } from './daily018';
import { DAILY_019, DAILY_019_SOLUTION } from './daily019';
import { DAILY_020, DAILY_020_SOLUTION } from './daily020';

/**
 * Chambers built from `plans/` one file each (`stageNNN.ts`, `dailyNNN.ts`):
 * the LevelDef plus its scripted solution.
 */

/** Campaign stages built from the plans so far, in play order. */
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
  STAGE_011,
  STAGE_012,
  STAGE_013,
  STAGE_014,
  STAGE_015,
  STAGE_016,
  STAGE_017,
  STAGE_018,
  STAGE_019,
  STAGE_020,
  STAGE_021,
  STAGE_022,
  STAGE_023,
  STAGE_024,
  STAGE_025,
  STAGE_026,
  STAGE_027,
  STAGE_028,
  STAGE_029,
  STAGE_030,
  STAGE_031,
  STAGE_032,
  STAGE_033,
  STAGE_034,
  STAGE_035,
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
  DAILY_011,
  DAILY_012,
  DAILY_013,
  DAILY_014,
  DAILY_015,
  DAILY_016,
  DAILY_017,
  DAILY_018,
  DAILY_019,
  DAILY_020,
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
  [STAGE_011, STAGE_011_SOLUTION],
  [STAGE_012, STAGE_012_SOLUTION],
  [STAGE_013, STAGE_013_SOLUTION],
  [STAGE_014, STAGE_014_SOLUTION],
  [STAGE_015, STAGE_015_SOLUTION],
  [STAGE_016, STAGE_016_SOLUTION],
  [STAGE_017, STAGE_017_SOLUTION],
  [STAGE_018, STAGE_018_SOLUTION],
  [STAGE_019, STAGE_019_SOLUTION],
  [STAGE_020, STAGE_020_SOLUTION],
  [STAGE_021, STAGE_021_SOLUTION],
  [STAGE_022, STAGE_022_SOLUTION],
  [STAGE_023, STAGE_023_SOLUTION],
  [STAGE_024, STAGE_024_SOLUTION],
  [STAGE_025, STAGE_025_SOLUTION],
  [STAGE_026, STAGE_026_SOLUTION],
  [STAGE_027, STAGE_027_SOLUTION],
  [STAGE_028, STAGE_028_SOLUTION],
  [STAGE_029, STAGE_029_SOLUTION],
  [STAGE_030, STAGE_030_SOLUTION],
  [STAGE_031, STAGE_031_SOLUTION],
  [STAGE_032, STAGE_032_SOLUTION],
  [STAGE_033, STAGE_033_SOLUTION],
  [STAGE_034, STAGE_034_SOLUTION],
  [STAGE_035, STAGE_035_SOLUTION],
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
  [DAILY_011, DAILY_011_SOLUTION],
  [DAILY_012, DAILY_012_SOLUTION],
  [DAILY_013, DAILY_013_SOLUTION],
  [DAILY_014, DAILY_014_SOLUTION],
  [DAILY_015, DAILY_015_SOLUTION],
  [DAILY_016, DAILY_016_SOLUTION],
  [DAILY_017, DAILY_017_SOLUTION],
  [DAILY_018, DAILY_018_SOLUTION],
  [DAILY_019, DAILY_019_SOLUTION],
  [DAILY_020, DAILY_020_SOLUTION],
];

/** Scripted solutions for every chamber above, by chamber id. */
export const CHAMBER_SOLUTIONS: Record<string, LevelSolutionScript> =
  Object.fromEntries(ALL.map(([level, solution]) => [level.id, solution]));
