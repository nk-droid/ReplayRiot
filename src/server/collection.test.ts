import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import type { PlayerProfile } from '../shared/api';
import {
  grantCollectionReward,
  RELIC_IDS,
  RELIC_META,
  restoreCollectionRewards,
  REWARD_SKINS,
  rewardSkinForVariant,
  SKIN_META,
  SKIN_SHEETS,
  STARTER_SKINS,
} from '../shared/collection';
import { LEVELS } from '../shared/levels';

const profile = (): PlayerProfile => ({
  username: 'u/Collector',
  streak: 0,
  spiritInk: 100,
  mapFragments: 1,
  starsByLevel: {},
  bestTimeMsByLevel: {},
  bestAttemptsByLevel: {},
  unlockedRelics: ['echo-hourglass'],
  unlockedSkins: [...STARTER_SKINS],
  selectedSkin: 'hooded-runner',
  tutorialDone: false,
  totalClears: 0,
  flairOptOut: false,
  flairText: '',
});

void describe('hero and relic collection rewards', () => {
  void it('keeps new heroes and Halloween skins locked without a clear', () => {
    const player = profile();
    restoreCollectionRewards(player, LEVELS);
    assert.deepEqual(player.unlockedSkins, STARTER_SKINS);
    assert.deepEqual(player.unlockedRelics, ['echo-hourglass']);
    for (const skin of SKIN_META.filter(
      (entry) => entry.kind === 'character' || entry.theme === 'halloween'
    )) {
      assert.ok(!player.unlockedSkins.includes(skin.id));
      assert.ok(skin.unlockHint);
    }
  });

  void it('credits old verified clears and leaves uncleared stages locked', () => {
    const player = profile();
    const pumpkinStage = LEVELS.find(
      (level) => level.rewardSkinId === 'pumpkin-trickster'
    );
    const foxStage = LEVELS.find(
      (level) => level.rewardSkinId === 'starfall-fox'
    );
    const witchStage = LEVELS.find(
      (level) => level.rewardSkinId === 'midnight-witch'
    );
    assert.ok(pumpkinStage && foxStage && witchStage);
    player.starsByLevel[pumpkinStage.id] = 1;
    player.starsByLevel[foxStage.id] = 3;
    player.starsByLevel[witchStage.id] = 0;
    restoreCollectionRewards(player, LEVELS);
    assert.ok(player.unlockedSkins.includes('pumpkin-trickster'));
    assert.ok(player.unlockedSkins.includes('starfall-fox'));
    assert.ok(!player.unlockedSkins.includes('midnight-witch'));
    assert.ok(!player.unlockedSkins.includes('crowned-sovereign'));
    assert.equal(player.selectedSkin, 'hooded-runner');
  });

  void it('grants a stage’s hero and relic once and reports both new rewards', () => {
    const player = profile();
    const harbor = LEVELS.find((level) => level.rewardSkinId === 'tide-runner');
    assert.ok(harbor);
    assert.deepEqual(grantCollectionReward(player, harbor), {
      newlyUnlockedSkin: 'tide-runner',
      newlyUnlockedRelic: 'tide-pearl',
    });
    assert.deepEqual(grantCollectionReward(player, harbor), {
      newlyUnlockedSkin: null,
      newlyUnlockedRelic: null,
    });
    assert.equal(
      player.unlockedSkins.filter((id) => id === 'tide-runner').length,
      1
    );
    assert.equal(
      player.unlockedRelics.filter((id) => id === 'tide-pearl').length,
      1
    );
  });

  void it('restores the full collection for an existing campaign completion', () => {
    const player = profile();
    for (const level of LEVELS) player.starsByLevel[level.id] = 1;
    restoreCollectionRewards(player, LEVELS);
    const once = JSON.stringify(player);
    restoreCollectionRewards(player, LEVELS);
    assert.equal(JSON.stringify(player), once);
    assert.deepEqual(
      new Set(player.unlockedSkins),
      new Set(SKIN_META.map((skin) => skin.id))
    );
    assert.deepEqual(new Set(player.unlockedRelics), new Set(RELIC_IDS));
  });

  void it('provides real campaign unlocks and matching hints for every earned hero', () => {
    assert.equal(SKIN_META.length, 15);
    assert.equal(
      SKIN_META.filter((skin) => skin.kind === 'character').length,
      4
    );
    assert.equal(
      SKIN_META.filter((skin) => skin.theme === 'halloween').length,
      2
    );
    for (const id of REWARD_SKINS) {
      const level = LEVELS.find((entry) => entry.rewardSkinId === id);
      const meta = SKIN_META.find((entry) => entry.id === id);
      assert.ok(level && meta, id);
      const number = level.dayLabel.match(/^Lv (\d+)/)?.[1];
      assert.equal(meta.unlockHint, `Beat Lv ${number} to unlock`, id);
    }
  });

  void it('makes every relic collectible, including the existing grimoire', () => {
    assert.equal(RELIC_IDS.length, 16);
    const atlasCells: number[] = [];
    for (const id of RELIC_IDS) {
      const level = LEVELS.find((entry) => entry.rewardRelicId === id);
      assert.ok(level, id);
      const meta = RELIC_META[id];
      const number = level.dayLabel.match(/^Lv (\d+)/)?.[1];
      assert.equal(meta.unlockHint, `Beat Lv ${number} to unlock`, id);
      if (meta.atlasIndex !== undefined) atlasCells.push(meta.atlasIndex);
    }
    assert.deepEqual(atlasCells, [0, 1, 2, 3, 4, 5]);
  });

  void it('never rewards a starter skin, which every player already owns', () => {
    for (const level of LEVELS) {
      if (!level.rewardSkinId) continue;
      assert.ok(!STARTER_SKINS.includes(level.rewardSkinId), level.id);
    }
  });

  void it('resolves both ghost variants for every character and reward skin', () => {
    for (const id of REWARD_SKINS) {
      assert.equal(rewardSkinForVariant(id), id);
      assert.equal(rewardSkinForVariant(`${id}-ghost-cyan`), id);
      assert.equal(rewardSkinForVariant(`${id}-ghost-purple`), id);
      assert.equal(rewardSkinForVariant(`${id}-unrelated`), null);
    }
    assert.equal(rewardSkinForVariant('midnight-witchcraft'), null);
    assert.equal(rewardSkinForVariant('hooded-runner'), null);
  });

  void it('ships every registered hero sheet and the collection relic atlas', () => {
    for (const id of REWARD_SKINS) {
      assert.ok(existsSync(join('public', SKIN_SHEETS[id].url)), id);
    }
    assert.ok(existsSync('public/assets/ui/collection-relics.png'));
  });
});
