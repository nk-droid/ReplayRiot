import type { LeaderboardEntry } from './api';
import type { LevelDef } from './levels';
import {
  calculateStars,
  ticksToMs,
  verifyRun,
  verifySegmentedRun,
} from './simulation';

/**
 * Bump when the engine or chamber layouts change in a way that could alter
 * replays: stored boards are then re-verified once on next read.
 */
export const LEADERBOARD_ENGINE_VERSION = '2026-11-15.6';

/**
 * Keeps only runs that still reach the exit when replayed with the current
 * engine, with attempts, time and stars recomputed from that replay. Runs
 * stored before server-side verification (or on older builds) can carry
 * stars for a run that doesn't actually clear; this removes them.
 */
export const reverifyLeaderboard = (
  entries: readonly LeaderboardEntry[],
  levelFor: (levelId: string) => LevelDef | null
): LeaderboardEntry[] =>
  entries.flatMap((entry) => {
    const level = levelFor(entry.levelId);
    if (
      !level ||
      !Array.isArray(entry.ghostRuns) ||
      !Array.isArray(entry.winningInputs) ||
      entry.ghostRuns.length > level.maxClones
    ) {
      return [];
    }
    // Multi-phase chambers (stage 150) verify every committed phase.
    if (level.segments) {
      if (!entry.segments) return [];
      const run = verifySegmentedRun(level, entry.segments);
      if (!run.escaped) return [];
      const ms = ticksToMs(run.ticks);
      return [
        {
          ...entry,
          attempts: run.attempts,
          timeMs: ms,
          stars: calculateStars(level, run.attempts, ms),
        },
      ];
    }
    const replay = verifyRun(level, entry.ghostRuns, entry.winningInputs);
    if (!replay.escaped) return [];
    const attempts = entry.ghostRuns.length + 1;
    const timeMs = ticksToMs(replay.ticks);
    return [
      {
        ...entry,
        attempts,
        timeMs,
        stars: calculateStars(level, attempts, timeMs),
      },
    ];
  });
