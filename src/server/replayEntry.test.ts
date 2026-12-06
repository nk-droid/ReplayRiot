import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_LEVELS, LEVELS } from '../shared/levels';
import { solveCampaignLevel } from '../shared/presets';
import {
  carriedCratesInto,
  replayEntryInto,
  skyStartTickInto,
} from '../shared/simulation';

void describe('Replay entry into a later phase', () => {
  void it('matches the crates and sky the phase-by-phase helpers rebuild', () => {
    let checked = 0;
    for (const level of [...LEVELS, ...DAILY_LEVELS]) {
      if (!level.segments) continue;
      const parts = solveCampaignLevel(level).segments;
      if (!parts) continue;
      for (let upTo = 0; upTo < parts.length; upTo += 1) {
        assert.deepEqual(
          replayEntryInto(level, parts, upTo),
          {
            carriedCrates: carriedCratesInto(level, parts, upTo),
            skyStartTick: skyStartTickInto(level, parts, upTo),
          },
          `${level.id} phase ${upTo + 1}`
        );
        checked += 1;
      }
    }
    assert.ok(checked > 40, `only ${checked} phases checked`);
  });
});
