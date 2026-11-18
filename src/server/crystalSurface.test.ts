import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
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
import { STAGE_106, STAGE_106_SOLUTION } from '../shared/chambers/stage106';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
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

const SEGMENTS = STAGE_106_SOLUTION.segments ?? [];

/** Solves one segment's script and replays it like the server. */
const solveSegment = (
  seg: number,
  clones: Array<{ actions: WaypointAction[] }>,
  finalPlayer: WaypointAction[]
) => {
  const sol = solveLevelWithScript(STAGE_106, { clones, finalPlayer }, seg);
  const sim = createInitialSimulation(
    STAGE_106,
    sol.ghostRuns,
    'hooded-runner',
    {
      segment: seg,
    }
  );
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    events.push(...sim.events);
  }
  const verified = verifyRun(STAGE_106, sol.ghostRuns, sol.winningInputs, {
    segment: seg,
  });
  return { sol, sim, events, verified };
};

void describe('stage 106 · Geode Drop', () => {
  void it('both segments clear as scripted; the main path leaves the gold', () => {
    assert.equal(SEGMENTS.length, 2);
    SEGMENTS.forEach((seg, i) => {
      const run = solveSegment(i, seg.clones, seg.finalPlayer);
      assert.equal(run.verified.escaped, true, `segment ${i}`);
      assert.equal(run.sim.goldFragmentCollected, false, `segment ${i}`);
      assert.ok(!run.events.some((e) => e.startsWith('clone-died')));
    });
    // Segment B: echo 1 stalls mid-fall in the Heart's static.
    const b = solveSegment(1, SEGMENTS[1]!.clones, SEGMENTS[1]!.finalPlayer);
    assert.ok(b.events.includes('clone-fractured:0:stall'));
    assert.equal(b.sim.ghosts[0]!.alive, true);
  });

  void it('segment B: you alone never reach E (walk-offs and every coyote leap)', () => {
    const b = SEGMENTS[1]!;
    const alone = solveLevelWithScript(
      STAGE_106,
      { clones: b.clones, finalPlayer: b.finalPlayer },
      1
    );
    assert.equal(
      verifyRun(STAGE_106, [], alone.winningInputs, { segment: 1 }).escaped,
      false
    );
    // A running leap off A3's lip, jumping on each tick of coyote time.
    for (let delay = 0; delay <= 8; delay += 1) {
      const sim = createInitialSimulation(STAGE_106, [], 'hooded-runner', {
        segment: 1,
      });
      let left = -1;
      for (let i = 0; i < 400 && sim.status === 'running'; i += 1) {
        if (left < 0 && !sim.player.onGround) left = i;
        const jump = left >= 0 && i >= left + delay && i < left + delay + 18;
        stepSimulation(sim, INPUT_LEFT | (jump ? INPUT_JUMP : 0));
      }
      assert.equal(sim.status, 'failed', `delay ${delay}`);
    }
  });

  void it('the gold on the lintel: an Echo Vault off echo 1 on A1', () => {
    const a = SEGMENTS[0]!.finalPlayer;
    // The main path to A1: lc-1, the rg-1 swing and its landing wait.
    const land = a.findIndex((w) => w.kind === 'wait');
    const toA1 = a.slice(0, land + 1);
    const rest = a.slice(land + 1);
    const mount: WaypointAction[] = [
      ...toA1,
      { kind: 'runTo', x: 722 },
      { kind: 'waitUntil', tick: 345 },
      { kind: 'jump', holdJumpTicks: 18 },
      { kind: 'runTo', x: 740 },
    ];
    const runner: WaypointAction[] = [
      ...toA1,
      { kind: 'runTo', x: 700 },
      { kind: 'jumpTo', x: 722 },
      // At the top of its jump, vault off its head over SL's top.
      { kind: 'waitUntil', tick: 369 },
      { kind: 'jumpTo', x: 640 },
      { kind: 'runTo', x: 640, maxTicks: 90 },
      { kind: 'runTo', x: 700 },
      ...rest,
    ];
    const run = solveSegment(0, [{ actions: mount }], runner);
    assert.equal(run.verified.escaped, true);
    assert.equal(run.verified.goldFragmentCollected, true);
    assert.ok(run.events.includes('beacon-lit:0'));
    assert.ok(!run.events.some((e) => e.startsWith('clone-died')));
    // You took it, not the echo (it never leaves A1's floor).
    const echoOnly = createInitialSimulation(
      STAGE_106,
      run.sol.ghostRuns,
      'hooded-runner',
      {
        segment: 0,
      }
    );
    echoOnly.player.alive = false;
    for (let i = 0; i < 500; i += 1) stepSimulation(echoOnly, INPUT_NONE);
    assert.equal(echoOnly.goldFragmentCollected, false);
  });
});
