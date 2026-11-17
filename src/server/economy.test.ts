import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_RIGHT, type PlayerProfile } from '../shared/api';
import type { LevelDef } from '../shared/levels';
import { awardRunSecrets, inkCacheKey } from '../shared/satchel';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

/** A bare chamber: a floor at y 500, a gold fragment, an ink cache, an exit. */
const secretsLab = (): LevelDef => ({
  id: 'secrets-lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 1,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  rewardRelicId: 'echo-hourglass',
  spawn: { x: 100, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  goldFragment: { x: 220, y: 480 },
  inkCaches: [{ id: 'ink-1', x: 320, y: 480, amount: 25 }],
  exit: {
    x: 520,
    y: 500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
});

const oldSave = (): PlayerProfile => ({
  // A profile saved before gold, ink caches and the Satchel existed.
  username: 'u/old',
  streak: 0,
  spiritInk: 100,
  mapFragments: 1,
  starsByLevel: {},
  bestTimeMsByLevel: {},
  bestAttemptsByLevel: {},
  unlockedRelics: ['echo-hourglass'],
  unlockedSkins: ['hooded-runner'],
  selectedSkin: 'hooded-runner',
  tutorialDone: true,
  totalClears: 0,
  flairOptOut: false,
  flairText: '',
});

const runRight = (level: LevelDef): number[] => {
  const sim = createInitialSimulation(level, []);
  const inputs: number[] = [];
  while (sim.status === 'running' && inputs.length < 600) {
    stepSimulation(sim, INPUT_RIGHT);
    inputs.push(INPUT_RIGHT);
  }
  assert.equal(sim.status, 'escaped');
  return inputs;
};

void describe('gold fragments and ink caches', () => {
  void it('banks what the verified replay collected, once', () => {
    const level = secretsLab();
    const verified = verifyRun(level, [], runRight(level));
    assert.equal(verified.escaped, true);
    assert.equal(verified.goldFragmentCollected, true);
    assert.deepEqual(verified.collectedInkCaches, ['ink-1']);

    const profile = oldSave();
    const first = awardRunSecrets(profile, level, verified);
    assert.equal(first.goldFragmentEarned, 'secrets-lab');
    assert.deepEqual(first.inkCachesEarned, ['ink-1']);
    assert.deepEqual(profile.goldFragments, ['secrets-lab']);
    assert.deepEqual(profile.collectedInkCaches, [
      inkCacheKey('secrets-lab', 'ink-1'),
    ]);
    assert.equal(profile.spiritInk, 125);

    const again = awardRunSecrets(profile, level, verified);
    assert.equal(again.goldFragmentEarned, null);
    assert.deepEqual(again.inkCachesEarned, []);
    assert.equal(profile.spiritInk, 125);
    assert.equal(profile.goldFragments?.length, 1);
  });

  void it('ignores secrets the chamber does not define', () => {
    const level = { ...secretsLab(), goldFragment: undefined };
    const profile = oldSave();
    const res = awardRunSecrets(profile, level, {
      goldFragmentCollected: true,
      collectedInkCaches: ['ink-1', 'ink-1', 'ink-999'],
    });
    assert.equal(res.goldFragmentEarned, null);
    assert.deepEqual(res.inkCachesEarned, ['ink-1']);
    assert.equal(profile.spiritInk, 125);
    assert.equal(profile.goldFragments, undefined);
  });

  void it('keys caches by chamber so equal cache ids in two chambers both pay', () => {
    const a = { ...secretsLab(), id: 'chamber-a' };
    const b = { ...secretsLab(), id: 'chamber-b' };
    const profile = oldSave();
    awardRunSecrets(profile, a, { collectedInkCaches: ['ink-1'] });
    const res = awardRunSecrets(profile, b, { collectedInkCaches: ['ink-1'] });
    assert.deepEqual(res.inkCachesEarned, ['ink-1']);
    assert.equal(profile.spiritInk, 150);
    // A bare id saved by the first build still counts as taken.
    const legacy = { ...oldSave(), collectedInkCaches: ['ink-1'] };
    const none = awardRunSecrets(legacy, a, { collectedInkCaches: ['ink-1'] });
    assert.deepEqual(none.inkCachesEarned, []);
    assert.equal(legacy.spiritInk, 100);
  });
});
