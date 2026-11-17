import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_RIGHT, type PlayerProfile } from '../shared/api';
import {
  CAMPAIGN_CHAMBERS,
  campaignRegionOf,
  regionGoldCount,
  vaultOpenFor,
} from '../shared/campaign';
import { getLevelById, type LevelDef } from '../shared/levels';
import {
  awardRunSecrets,
  damageWindowMultiplier,
  inkCacheKey,
  isAssistedLoadout,
  sanitizeLoadout,
} from '../shared/satchel';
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

void describe('satchel loadout (server side)', () => {
  const owned = {
    spoils: { 'aegis-pip': 1, 'ember-tip': 0 },
    relics: { 'sundial-aegis': 2 },
  };

  void it('keeps only owned items with charges left', () => {
    const ctx = { campaign: true, boss: true, ...owned };
    assert.deepEqual(
      sanitizeLoadout({ spoil: 'aegis-pip', bossRelic: 'sundial-aegis' }, ctx),
      { spoil: 'aegis-pip', bossRelic: 'sundial-aegis' }
    );
    // Not owned / no charges left / unknown ids are dropped.
    assert.equal(sanitizeLoadout({ spoil: 'ember-tip' }, ctx), undefined);
    assert.equal(sanitizeLoadout({ spoil: 'spare-quiver' }, ctx), undefined);
    assert.equal(
      sanitizeLoadout({ bossRelic: 'chrono-lance' }, ctx),
      undefined
    );
    assert.equal(sanitizeLoadout({ spoil: 'nope' }, ctx), undefined);
    assert.equal(
      sanitizeLoadout({ spoil: 'aegis-pip' }, { campaign: true, boss: false }),
      undefined
    );
  });

  void it('rejects prototype keys and non-object payloads', () => {
    const ctx = { campaign: true, boss: true, ...owned };
    for (const raw of [
      null,
      'aegis-pip',
      ['aegis-pip'],
      { spoil: '__proto__' },
      { spoil: 'constructor', bossRelic: 'toString' },
      JSON.parse('{"__proto__": {"spoil": "aegis-pip"}}'),
    ]) {
      assert.equal(sanitizeLoadout(raw, ctx), undefined);
    }
    // An owned item with no charge record at all is dropped.
    assert.equal(
      sanitizeLoadout(
        { spoil: 'aegis-pip' },
        { campaign: true, boss: false, spoils: {} }
      ),
      undefined
    );
  });

  void it('allows a relic only on boss stages and nothing outside the campaign', () => {
    assert.deepEqual(
      sanitizeLoadout(
        { spoil: 'aegis-pip', bossRelic: 'sundial-aegis' },
        { campaign: true, boss: false, ...owned }
      ),
      { spoil: 'aegis-pip' }
    );
    // Dailies and player-made chambers are item-free.
    assert.equal(
      sanitizeLoadout(
        { spoil: 'aegis-pip', bossRelic: 'sundial-aegis' },
        { campaign: false, boss: true, ...owned }
      ),
      undefined
    );
    assert.equal(
      isAssistedLoadout(
        sanitizeLoadout(
          { spoil: 'aegis-pip' },
          { campaign: false, boss: false, ...owned }
        )
      ),
      false
    );
  });

  void it("doesn't stack a relic and a spoil window bonus", () => {
    assert.equal(
      damageWindowMultiplier({
        bossRelic: 'stillwater-hourglass',
        spoil: 'hourglass-grain',
      }),
      1.35
    );
    assert.equal(damageWindowMultiplier({ spoil: 'frost-arrow' }), 1.2);
    assert.equal(damageWindowMultiplier({ bossRelic: 'echo-banner' }), 1.2);
    assert.equal(damageWindowMultiplier(undefined), 1);
  });
});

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

void describe('vault unlocks', () => {
  const goldIn = (region: number): string[] =>
    CAMPAIGN_CHAMBERS.filter(
      (lvl) => lvl.goldFragment && campaignRegionOf(lvl.id) === region
    ).map((lvl) => lvl.id);

  void it('maps campaign chambers to their Atlas region', () => {
    assert.equal(campaignRegionOf('clocktower-tutorial'), 1);
    assert.equal(campaignRegionOf('starlight-observatory'), 2);
    assert.equal(campaignRegionOf('rift-long-way-round'), 7);
    assert.equal(campaignRegionOf('the-last-echo'), 7);
    assert.equal(campaignRegionOf('custom-whatever'), null);
  });

  void it('counts only Gold Fragments from the vault’s own region', () => {
    const vault = getLevelById('moonlit-skyline');
    assert.ok(vault?.vaultUnlock);
    assert.equal(vault.vaultUnlock.region, 2);
    const region1 = goldIn(1);
    const region2 = goldIn(2);
    assert.ok(region1.length >= vault.vaultUnlock.goldFragments);
    assert.ok(region2.length >= vault.vaultUnlock.goldFragments);

    const profile = { ...oldSave(), goldFragments: region1 };
    assert.equal(regionGoldCount(profile.goldFragments, 2), 0);
    assert.equal(vaultOpenFor(vault, profile), false);
    profile.goldFragments = region2.slice(0, vault.vaultUnlock.goldFragments);
    assert.equal(vaultOpenFor(vault, profile), true);
  });

  void it('opens for old saves only if the vault was already cleared', () => {
    const vault = getLevelById('workshop-clockmakers-drawer');
    assert.ok(vault?.vaultUnlock);
    const fresh = oldSave();
    assert.equal(vaultOpenFor(vault, fresh), false);
    fresh.starsByLevel[vault.id] = 2;
    assert.equal(vaultOpenFor(vault, fresh), true);
    // Chambers without a vault requirement are always open.
    const stage1 = getLevelById('clocktower-tutorial');
    assert.ok(stage1);
    assert.equal(vaultOpenFor(stage1, oldSave()), true);
  });

  void it('every built vault can be opened from its own region', () => {
    for (const lvl of CAMPAIGN_CHAMBERS) {
      const req = lvl.vaultUnlock;
      if (!req) continue;
      assert.equal(campaignRegionOf(lvl.id), req.region, lvl.id);
      assert.ok(
        goldIn(req.region).length >= req.goldFragments,
        `${lvl.id} needs ${req.goldFragments} region ${req.region} fragments`
      );
    }
  });
});
