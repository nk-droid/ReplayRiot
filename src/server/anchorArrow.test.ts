import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  INPUT_SWAP,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import {
  ANCHOR_TICKS,
  liveAnchorRings,
  nextArrowKind,
  platformMaterial,
} from '../shared/anchorArrow';
import { chainOwner } from '../shared/chain';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { STAGE_083, STAGE_083_SOLUTION } from '../shared/chambers/stage083';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type BowState,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;

const floor: PlatformDef = {
  id: 'floor',
  x: 0,
  y: FLOOR,
  width: 1600,
  height: 540 - FLOOR,
  style: 'stone',
};

/** A 45° shot from a runner standing at x 60 meets this spar's underside at x ≈ 215. */
const spar = (
  id: string,
  x: number,
  material?: PlatformDef['material']
): PlatformDef => ({
  id,
  x,
  y: 240,
  width: 120,
  height: 20,
  style: 'stone',
  ...(material ? { material } : {}),
});

const room = (extra: Partial<LevelDef> = {}): LevelDef => ({
  id: 'anchor-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1600,
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [floor, spar('wood', 180, 'wood')],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1560,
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
});

const hold = (bits: InputBitmask, ticks: number): InputBitmask[] =>
  Array.from({ length: ticks }, () => bits);

/** SWAP once (Stun → Anchor when you hold no Resonance), then a 45° shot. */
const anchorUp: InputBitmask[] = [
  INPUT_SWAP,
  INPUT_NONE,
  ...hold(INPUT_FIRE, 16),
  INPUT_NONE,
];

/** Jump + CHAIN: the 45° hook, then wait for the bite. */
const hookUp: InputBitmask[] = [
  INPUT_CHAIN | INPUT_JUMP,
  ...hold(INPUT_NONE, 20),
];

const play = (
  sim: SimulationState,
  inputs: InputBitmask[],
  log: string[] = []
): string[] => {
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
  }
  return log;
};

/** The tick an event happened (its first line starting with `prefix`). */
const tickOf = (log: string[], prefix: string): number => {
  const hit = log.find((e) => e.slice(e.indexOf(':') + 1).startsWith(prefix));
  return hit ? Number(hit.split(':')[0]) : -1;
};

const record = (
  level: LevelDef,
  inputs: InputBitmask[],
  prior: GhostRun[] = []
): GhostRun => {
  const sim = createInitialSimulation(level, prior);
  for (const inp of inputs) stepSimulation(sim, inp);
  return buildGhostRunFromState(sim, 'test', prior.length + 1);
};

const bow = (
  stun: number,
  resonance: number,
  anchor: number,
  nocked: BowState['nocked'] = 'stun'
): BowState => ({
  stun,
  resonance,
  anchor,
  heavy: 0,
  nocked,
  heldTicks: 0,
  cooldown: 0,
  prevFire: false,
  prevSwap: false,
});

void describe('Anchor Arrow (stage 83)', () => {
  void it('SWAP cycles Stun → Resonance → Anchor through what you hold', () => {
    assert.equal(nextArrowKind(bow(3, 1, 2)), 'resonance');
    assert.equal(nextArrowKind(bow(3, 1, 2, 'resonance')), 'anchor');
    assert.equal(nextArrowKind(bow(3, 1, 2, 'anchor')), 'stun');
    assert.equal(nextArrowKind(bow(3, 0, 2)), 'anchor');
    assert.equal(nextArrowKind(bow(0, 1, 2, 'anchor')), 'resonance');
    // No anchors: the old Stun ↔ Resonance toggle.
    assert.equal(nextArrowKind(bow(3, 1, 0)), 'resonance');
    assert.equal(nextArrowKind(bow(3, 1, 0, 'resonance')), 'stun');
    assert.equal(nextArrowKind(bow(3, 0, 0)), 'stun');
    assert.equal(nextArrowKind(bow(0, 1, 0, 'resonance')), 'resonance');
    // Every actor spawns with the chamber's anchors.
    const sim = createInitialSimulation(room(), []);
    assert.equal(sim.player.bow?.anchor, 2);
    assert.equal(
      createInitialSimulation(room({ quiver: { stun: 2, resonance: 1 } }), [])
        .player.bow?.anchor,
      0
    );
  });

  void it('materials: wood and stone take an anchor, metal and glass snap it', () => {
    const p = (extra: Partial<PlatformDef>): PlatformDef => ({
      ...spar('x', 0),
      ...extra,
    });
    assert.equal(platformMaterial(p({})), 'stone');
    assert.equal(platformMaterial(p({ material: 'wood' })), 'wood');
    assert.equal(platformMaterial(p({ style: 'glass' })), 'glass');
    assert.equal(platformMaterial(p({ skin: 'portcullis' })), 'metal');
    for (const [material, bites] of [
      ['wood', true],
      ['stone', true],
      ['metal', false],
      ['glass', false],
    ] as const) {
      const level = room({ platforms: [floor, spar('s', 180, material)] });
      const sim = createInitialSimulation(level, []);
      const log = play(sim, [...anchorUp, ...hold(INPUT_NONE, 40)]);
      assert.equal(sim.player.bow?.anchor, 1, material);
      assert.equal(liveAnchorRings(sim).length, bites ? 1 : 0, material);
      assert.equal(tickOf(log, 'anchor-snapped') > 0, !bites, material);
      if (bites) {
        // The ring sits where the 45° line meets the underside.
        const r = liveAnchorRings(sim)[0]!;
        assert.ok(Math.abs(r.y - 260) < 0.01);
        assert.ok(Math.abs(r.x - (74 + (401 - 260))) <= 1, `x ${r.x}`);
      }
      // Never a pickup.
      assert.equal(sim.pickups.length, 0);
    }
  });

  void it('a ring lasts 6 s from its impact tick, then rusts', () => {
    const sim = createInitialSimulation(room(), []);
    const log = play(sim, [...anchorUp, ...hold(INPUT_NONE, 40)]);
    const hit = tickOf(log, 'anchor-embedded:anchor-1:-1');
    assert.ok(hit > 0);
    play(sim, hold(INPUT_NONE, hit + ANCHOR_TICKS - 1 - sim.tick), log);
    assert.equal(sim.tick, hit + ANCHOR_TICKS - 1);
    assert.equal(liveAnchorRings(sim).length, 1);
    play(sim, [INPUT_NONE], log);
    assert.equal(liveAnchorRings(sim).length, 0);
    assert.equal(tickOf(log, 'anchor-rusted:anchor-1'), hit + ANCHOR_TICKS);
  });

  void it('a level shot past range is spent: no pickup, even with recovery on', () => {
    const sim = createInitialSimulation(room({ platforms: [floor] }), []);
    const log = play(sim, [
      INPUT_SWAP,
      INPUT_NONE,
      INPUT_FIRE,
      ...hold(INPUT_NONE, 90),
    ]);
    assert.ok(tickOf(log, 'shot-fired:-1:anchor:0') > 0);
    assert.equal(sim.shots.length, 0);
    assert.equal(sim.pickups.length, 0);
    assert.equal(sim.player.bow?.anchor, 1);
  });

  void it('hook it and haul up; when it rusts the chain zips back (no break)', () => {
    const sim = createInitialSimulation(room(), []);
    const log = play(sim, [...anchorUp, ...hold(INPUT_NONE, 30), ...hookUp]);
    assert.ok(tickOf(log, 'chain-hooked:-1:ring:anchor-1') > 0);
    const y0 = sim.player.y;
    play(sim, [...hold(INPUT_CHAIN, 50), INPUT_NONE], log);
    assert.ok(sim.player.y < y0 - 100, `hauled up to ${sim.player.y}`);
    assert.ok(!sim.player.onGround);
    // Hang until it rusts: the chain retracts and you drop.
    const hit = tickOf(log, 'anchor-embedded:anchor-1');
    play(sim, hold(INPUT_NONE, hit + ANCHOR_TICKS - sim.tick + 60), log);
    assert.equal(tickOf(log, 'chain-break'), -1);
    assert.ok(sim.player.onGround);
    assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
  });

  void it('swing from it and let go: you fly like off a fixed ring', () => {
    // A ledge to x 90, then a 250 px pit: the spar's ring is 145 out and
    // 141 up from your hand at the edge.
    const level = room({
      platforms: [
        { ...floor, width: 90 },
        { ...floor, id: 'far', x: 340, width: 1260 },
        spar('wood', 180, 'wood'),
      ],
    });
    const solved = solveLevelWithScript(level, {
      clones: [],
      finalPlayer: [
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'anchor', up: true },
        { kind: 'wait', ticks: 20 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 4 },
        { kind: 'waitForChain', until: 'swinging' },
        { kind: 'pump', times: 1, dir: 1 },
        { kind: 'waitForSwing', dir: 1, angleDeg: 30 },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 90 },
      ],
    });
    const sim = createInitialSimulation(level, []);
    const log = play(sim, solved.winningInputs);
    assert.ok(tickOf(log, 'chain-hooked:-1:ring:anchor-1') > 0);
    assert.ok(sim.player.alive && sim.player.onGround);
    assert.ok(tickOf(log, 'swing-launch:-1') > 0);
    assert.ok(sim.player.x > 340, `landed at ${sim.player.x}`);
  });

  void it('tie off at it; the tie zips back when it rusts', () => {
    // A wooden post at your back takes a level anchor at hand height; you
    // hook a crate and tie the chain at the anchor (hand within 24 px).
    const level = room({
      platforms: [
        floor,
        { ...spar('post', 20, 'wood'), y: 300, width: 24, height: 120 },
      ],
      crates: [{ id: 'c', x: 300, y: FLOOR - 40, size: 40 }],
    });
    const sim = createInitialSimulation(level, []);
    sim.player.x = 46;
    sim.player.facing = -1;
    const log = play(sim, [
      INPUT_SWAP,
      INPUT_NONE,
      INPUT_FIRE,
      ...hold(INPUT_NONE, 10),
    ]);
    const r = liveAnchorRings(sim)[0];
    assert.ok(r && r.x === 44, `ring at ${r?.x}`);
    play(
      sim,
      [INPUT_RIGHT, INPUT_NONE, INPUT_CHAIN, ...hold(INPUT_NONE, 20)],
      log
    );
    assert.ok(tickOf(log, 'chain-hooked:-1:crate:c') > 0);
    play(sim, [INPUT_CHAIN, ...hold(INPUT_NONE, 5)], log);
    assert.equal(chainOwner(sim, sim.player)?.status, 'tied');
    assert.equal(sim.chain?.chains[0]?.tie?.id, r.id);
    const hit = tickOf(log, 'anchor-embedded:anchor-1');
    play(sim, hold(INPUT_NONE, hit + ANCHOR_TICKS - sim.tick + 30), log);
    assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
    assert.equal(tickOf(log, 'chain-break'), -1);
  });

  void it('rings are shared: you haul on an echo’s anchor, and the run verifies', () => {
    const level = room();
    // The echo shoots the spar and walks off right.
    const echo = record(level, [...anchorUp, ...hold(INPUT_RIGHT, 30)]);
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, [...hold(INPUT_NONE, 40), ...hookUp]);
    assert.ok(tickOf(log, 'anchor-embedded:anchor-1:0') > 0);
    assert.ok(tickOf(log, 'chain-hooked:-1:ring:anchor-1') > 0);
    assert.equal(sim.player.bow?.anchor, 2, 'yours are untouched');
    play(sim, [...hold(INPUT_CHAIN, 50), INPUT_NONE], log);
    const inputs = sim.recordedInputs.slice();
    const again = createInitialSimulation(level, [echo]);
    for (const inp of inputs) stepSimulation(again, inp);
    assert.equal(again.player.x, sim.player.x);
    assert.equal(again.player.y, sim.player.y);
    assert.equal(verifyRun(level, [echo], inputs).ticks, inputs.length);
  });

  void it('falls with its wood: a retracting gate drops the ring and the chain', () => {
    const gate: PlatformDef = {
      ...spar('gate', 180, 'wood'),
      controlledBySwitchId: 'p',
      behavior: 'retract',
    };
    const level = room({
      platforms: [floor, gate],
      switches: [
        {
          id: 'p',
          x: 400,
          y: FLOOR,
          width: 60,
          color: 'amber',
          label: 'Gate',
          wirePoints: [],
        },
      ],
    });
    // The echo walks onto the plate later and holds it.
    const echo = record(level, [
      ...hold(INPUT_NONE, 90),
      ...hold(INPUT_RIGHT, 90),
    ]);
    const sim = createInitialSimulation(level, [echo]);
    const log = play(sim, [...anchorUp, ...hold(INPUT_NONE, 30), ...hookUp]);
    assert.ok(tickOf(log, 'chain-hooked:-1:ring:anchor-1') > 0);
    play(sim, hold(INPUT_NONE, 120), log);
    assert.ok(tickOf(log, 'anchor-fell:anchor-1') > 0);
    assert.equal(liveAnchorRings(sim).length, 0);
    assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
  });

  void it('a wooden panel takes it as a ring, not a step', () => {
    const level = room({
      platforms: [floor],
      panels: [{ id: 'pn', x: 300, y: 300, width: 40, height: 120 }],
    });
    const sim = createInitialSimulation(level, []);
    play(sim, [INPUT_SWAP, INPUT_NONE, INPUT_FIRE, ...hold(INPUT_NONE, 40)]);
    assert.equal(sim.stuckArrows.length, 0);
    const r = liveAnchorRings(sim)[0];
    assert.ok(r);
    assert.equal(r.x, 300);
    assert.equal(r.hostId, 'panel:pn');
  });

  void it('the fire waypoint swaps to Anchor (through Resonance) and fires', () => {
    const level = room({ quiver: { stun: 2, resonance: 1, anchor: 2 } });
    const solved = solveLevelWithScript(level, {
      clones: [],
      finalPlayer: [
        { kind: 'fire', arrow: 'anchor', up: true },
        { kind: 'wait', ticks: 40 },
      ],
    });
    // Two presses: Stun → Resonance → Anchor.
    assert.deepEqual(solved.winningInputs.slice(0, 5), [
      INPUT_SWAP,
      INPUT_NONE,
      INPUT_SWAP,
      INPUT_NONE,
      INPUT_FIRE,
    ]);
    const sim = createInitialSimulation(level, []);
    const log = play(sim, solved.winningInputs);
    assert.ok(tickOf(log, 'shot-fired:-1:anchor:45') > 0);
    assert.equal(sim.player.bow?.resonance, 1);
    assert.equal(liveAnchorRings(sim).length, 1);
  });
});

/** Stage 83 waypoints: an anchor 45° up, and a pumped swing off the ring. */
const SHOOT_UP: WaypointAction[] = [
  { kind: 'face', dir: 1 },
  { kind: 'fire', arrow: 'anchor', up: true },
  { kind: 'wait', ticks: 8 },
];
const swing83 = (reel = 4): WaypointAction[] => [
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: reel },
  { kind: 'waitForChain', until: 'swinging' },
  { kind: 'pump', times: 1, dir: 1 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 30 },
  { kind: 'chain', action: 'release' },
];
const R0: WaypointAction[] = [
  { kind: 'runTo', x: 363 },
  ...SHOOT_UP,
  ...swing83(),
];

const run83 = (
  clones: WaypointAction[][],
  finalPlayer: WaypointAction[]
): { sim: SimulationState; log: string[]; ghosts: GhostRun[] } => {
  const sol = solveLevelWithScript(STAGE_083, {
    clones: clones.map((actions) => ({ actions })),
    finalPlayer,
  });
  const sim = createInitialSimulation(STAGE_083, sol.ghostRuns);
  const log = play(sim, sol.winningInputs);
  return { sim, log, ghosts: sol.ghostRuns };
};

void describe('Stage 83: Anchor Arrow', () => {
  void it('escapes with both echoes, needs each, kills none and leaves the gold', () => {
    const sol = solveLevelWithScript(STAGE_083, STAGE_083_SOLUTION);
    assert.equal(sol.escaped, true);
    const v = verifyRun(STAGE_083, sol.ghostRuns, sol.winningInputs);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected ?? false, false);
    const sim = createInitialSimulation(STAGE_083, sol.ghostRuns);
    const log = play(sim, sol.winningInputs);
    assert.ok(!log.some((e) => /clone-died|clone-shot|snag|gold/.test(e)));
    assert.ok(sim.ghosts.every((g) => g.alive));
    // The runner borrows two rings: S2 from echo 1, S3 from echo 2.
    assert.ok(
      log.some((e) => /anchor-embedded:anchor-\d+:0:.*:aw-y2$/.test(e))
    );
    assert.ok(
      log.some((e) => /anchor-embedded:anchor-\d+:1:.*:aw-y3$/.test(e))
    );
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_083, fewer, sol.winningInputs).escaped,
        false,
        `clears without echo ${drop + 1}`
      );
    }
  });

  void it('alone, the runner is out of anchors on the dolphin', () => {
    const { sim, log } = run83(
      [],
      [
        ...R0,
        { kind: 'runTo', x: 903 },
        ...SHOOT_UP,
        ...swing83(),
        { kind: 'runTo', x: 1180 },
        { kind: 'fire', arrow: 'anchor', up: true },
        { kind: 'wait', ticks: 10 },
      ]
    );
    assert.equal(sim.player.bow?.anchor, 0);
    assert.ok(sim.player.onGround && sim.player.y + ACTOR_HEIGHT === 320);
    // FIRE with Anchor asked for looses a Stun Arrow: no ring in Y2.
    assert.ok(tickOf(log, 'shot-fired:-1:stun:45') > 0);
    assert.ok(!log.some((e) => e.endsWith(':aw-y2')));
  });

  void it('no vault launches from the pier: a rider on a jumping echo under the office falls short', () => {
    for (const ex of [880, 898]) {
      for (let d = 0; d <= 24; d += 2) {
        const echo: WaypointAction[] = [
          ...R0,
          { kind: 'runTo', x: ex },
          { kind: 'waitUntil', tick: 360 },
          { kind: 'jump' },
        ];
        const { sim } = run83([echo], [...R0, { kind: 'runTo', x: ex }]);
        const hop = sim.tick + 2;
        let landed = false;
        for (let t = 0; t < 260 && sim.status === 'running'; t += 1) {
          const go = Math.max(hop + 60, 360) + d;
          let inp: InputBitmask = INPUT_NONE;
          if (sim.tick >= hop && sim.tick < hop + 16) inp = INPUT_JUMP;
          if (sim.tick >= go - 6 && sim.tick < go) inp = INPUT_RIGHT;
          if (sim.tick >= go) {
            inp = INPUT_RIGHT | (sim.tick < go + 20 ? INPUT_JUMP : 0);
          }
          stepSimulation(sim, inp);
          if (sim.player.onGround && sim.player.y + ACTOR_HEIGHT < 420) {
            landed ||= sim.player.x > 1000;
          }
        }
        assert.equal(landed, false, `echo at ${ex}, jump +${d}`);
      }
    }
  });

  // The doc's convoy: echo 2 rides echo 1's rings and spends its own on S1
  // and S3; you trail it spending nothing, land on its head on the wall and
  // jump through the crane jib.
  const ECHO_1 = STAGE_083_SOLUTION.clones[0]!.actions;
  const CONVOY_ECHO_2: WaypointAction[] = [
    { kind: 'runTo', x: 363 },
    { kind: 'waitUntil', tick: 100 },
    ...swing83(),
    { kind: 'runTo', x: 903 },
    ...SHOOT_UP,
    ...swing83(),
    { kind: 'runTo', x: 1180 },
    { kind: 'waitUntil', tick: 360 },
    ...swing83(6),
    { kind: 'runTo', x: 1510 },
    ...SHOOT_UP,
    ...swing83(6),
    { kind: 'runTo', x: 1838 },
    { kind: 'wait', ticks: 10 },
  ];

  void it('gold: trail echo 2 through four borrowed rings and jump off its head on the wall', () => {
    const { sim, log, ghosts } = run83(
      [ECHO_1, CONVOY_ECHO_2],
      [
        { kind: 'runTo', x: 363 },
        { kind: 'waitUntil', tick: 175 },
        ...swing83(),
        { kind: 'runTo', x: 903 },
        { kind: 'waitUntil', tick: 345 },
        ...swing83(),
        { kind: 'runTo', x: 1180 },
        { kind: 'waitUntil', tick: 430 },
        ...swing83(6),
        { kind: 'runTo', x: 1510 },
        { kind: 'waitUntil', tick: 545 },
        ...swing83(6),
        { kind: 'wait', ticks: 1 },
        { kind: 'jump' },
        { kind: 'jump' },
        { kind: 'runTo', x: 1885 },
      ]
    );
    assert.equal(sim.status, 'escaped');
    assert.equal(sim.player.bow?.anchor, 2, 'you spent nothing');
    assert.ok(tickOf(log, 'gold-fragment-collected') > 0);
    assert.ok(sim.ghosts.every((g) => g.alive));
    const v = verifyRun(STAGE_083, ghosts, sim.recordedInputs);
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });

  void it('the gold is out of reach from the wall top (a plain jump falls 39 px short)', () => {
    const { sim, log } = run83([], [{ kind: 'wait', ticks: 1 }]);
    void log;
    // Stand on the wall's left end, under the jib, and jump straight up.
    sim.player.x = 1816;
    sim.player.y = 360 - ACTOR_HEIGHT;
    const out = play(sim, [...hold(INPUT_JUMP, 20), ...hold(INPUT_NONE, 60)]);
    assert.equal(tickOf(out, 'gold-fragment-collected'), -1);
    assert.equal(sim.player.y + ACTOR_HEIGHT, 360);
  });

  void it('the convoy clears with one echo (the doc’s Insight 3)', () => {
    const { sim } = run83(
      [ECHO_1],
      [
        { kind: 'runTo', x: 363 },
        { kind: 'waitUntil', tick: 175 },
        ...swing83(),
        { kind: 'runTo', x: 903 },
        ...SHOOT_UP,
        ...swing83(),
        { kind: 'runTo', x: 1180 },
        { kind: 'waitUntil', tick: 360 },
        ...swing83(6),
        { kind: 'runTo', x: 1510 },
        ...SHOOT_UP,
        ...swing83(6),
        { kind: 'runTo', x: 1885 },
      ]
    );
    assert.equal(sim.status, 'escaped');
  });
});
