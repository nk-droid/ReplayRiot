import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_SWAP,
  type InputBitmask,
} from '../shared/api';
import {
  anchorBites,
  isCrystal,
  liveAnchorRings,
  platformMaterial,
} from '../shared/anchorArrow';
import { chainOwner } from '../shared/chain';
import type { LevelDef, PlatformDef } from '../shared/levels';
import {
  ACTOR_HEIGHT,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;

const floor: PlatformDef = {
  id: 'floor',
  x: 0,
  y: FLOOR,
  width: 960,
  height: 540 - FLOOR,
  style: 'stone',
};

/** A 45° shot from a runner standing at x 60 meets this spar's underside. */
const spar = (material?: PlatformDef['material']): PlatformDef => ({
  id: 'spar',
  x: 180,
  y: 240,
  width: 120,
  height: 20,
  style: 'stone',
  ...(material ? { material } : {}),
});

/** A wall 180 px to the right of the spawn, at hand height. */
const wall = (material?: PlatformDef['material']): PlatformDef => ({
  id: 'wall',
  x: 250,
  y: 200,
  width: 40,
  height: FLOOR - 200,
  style: 'stone',
  ...(material ? { material } : {}),
});

const room = (platforms: PlatformDef[], extra: Partial<LevelDef> = {}) =>
  ({
    id: 'crystal-test',
    dayLabel: 'Test',
    title: 'Test',
    subtitle: '',
    bgKey: '',
    bgAssetUrl: '',
    maxClones: 2,
    parAttempts: 1,
    parTimeMs: 1000,
    parMoves: 1,
    width: 960,
    spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
    platforms: [floor, ...platforms],
    switches: [],
    lasers: [],
    spikes: [],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: 900,
      y: FLOOR,
      width: 68,
      height: 86,
      requiredSwitchIds: [],
      requiresKey: false,
    },
    hints: [],
    quiver: { stun: 2, resonance: 0, anchor: 2 },
    chain: { tier: 2, ratchet: true },
    ...extra,
  }) satisfies LevelDef;

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

/** SWAP to the Anchor Arrow (no Resonance held), then a 45° shot. */
const anchorUp: InputBitmask[] = [
  INPUT_SWAP,
  INPUT_NONE,
  ...hold(INPUT_FIRE, 16),
  INPUT_NONE,
];

const play = (sim: SimulationState, inputs: InputBitmask[]): string[] => {
  const log: string[] = [];
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
  }
  return log;
};

const has = (log: string[], prefix: string): boolean =>
  log.some((e) => e.slice(e.indexOf(':') + 1).startsWith(prefix));

void describe('crystal surfaces (stage 106)', () => {
  void it('is its own material: no anchor bites it', () => {
    const p = spar('crystal');
    assert.equal(platformMaterial(p), 'crystal');
    assert.equal(anchorBites('crystal'), false);
    assert.equal(isCrystal(p), true);
    assert.equal(isCrystal(spar()), false);
    assert.equal(isCrystal(spar('metal')), false);
  });

  void it('an Anchor Arrow snaps on crystal and embeds in stone', () => {
    const snap = createInitialSimulation(room([spar('crystal')]), []);
    const log = play(snap, [...anchorUp, ...hold(INPUT_NONE, 40)]);
    assert.ok(has(log, 'anchor-snapped:-1:'), 'snapped');
    assert.ok(!has(log, 'anchor-embedded'), 'no ring');
    assert.equal(liveAnchorRings(snap).length, 0);
    assert.equal(snap.player.bow?.anchor, 1, 'spent');
    assert.equal(snap.pickups.length, 0, 'no pickup');
    // The same shot into stone leaves a ring on the underside.
    const bite = createInitialSimulation(room([spar('stone')]), []);
    play(bite, [...anchorUp, ...hold(INPUT_NONE, 40)]);
    assert.equal(liveAnchorRings(bite).length, 1);
    assert.equal(liveAnchorRings(bite)[0]!.y, 260);
  });

  void it('a chain hook clanks off crystal with a smooth spark', () => {
    const sim = createInitialSimulation(room([wall('crystal')]), []);
    const log = play(sim, [INPUT_CHAIN, ...hold(INPUT_NONE, 16)]);
    assert.ok(has(log, 'chain-clank:-1:250'), log.join(' '));
    assert.ok(has(log, 'chain-smooth:-1:250'), log.join(' '));
    assert.ok(!has(log, 'chain-hooked'), 'no bite');
    // It comes home like any miss.
    play(sim, hold(INPUT_NONE, 30));
    assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
    // Bare stone clanks too, but without the crystal spark.
    const stone = createInitialSimulation(room([wall()]), []);
    const stoneLog = play(stone, [INPUT_CHAIN, ...hold(INPUT_NONE, 16)]);
    assert.ok(has(stoneLog, 'chain-clank:-1:250'));
    assert.ok(!has(stoneLog, 'chain-smooth'));
  });

  void it('a 45° hook skids off a crystal ceiling; a ring below it still bites', () => {
    const ceiling = (material?: PlatformDef['material']): PlatformDef => ({
      ...spar(material),
      x: 0,
      width: 960,
    });
    const bare = createInitialSimulation(room([ceiling('crystal')]), []);
    const log = play(bare, [INPUT_CHAIN | INPUT_JUMP, ...hold(INPUT_NONE, 16)]);
    assert.ok(has(log, 'chain-smooth:-1:'), log.join(' '));
    assert.ok(!has(log, 'chain-hooked'));
    // A brass ring bolted under the crystal is still a ring (hookables win).
    const ringed = createInitialSimulation(
      room([ceiling('crystal')], { rings: [{ id: 'r', x: 215, y: 262 }] }),
      []
    );
    const ringLog = play(ringed, [
      INPUT_CHAIN | INPUT_JUMP,
      ...hold(INPUT_NONE, 16),
    ]);
    assert.ok(has(ringLog, 'chain-hooked:-1:ring:r'), ringLog.join(' '));
    assert.ok(!has(ringLog, 'chain-smooth'));
  });
});
