import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_NONE,
  type InputBitmask,
} from '../shared/api';
import {
  BAT_RETURN_SPEED,
  BAT_STOP_LENGTH,
  batAwake,
  batChainPoint,
  batPathPos,
  batSteps,
  batWaitDone,
  createBatStates,
  moveBat,
  stepBats,
  stunBat,
  type BatState,
} from '../shared/bats';
import {
  CHAIN_REEL_STUN_TICKS,
  chainHand,
  chainTargetPoint,
  targetWeight,
  type ChainState,
} from '../shared/chain';
import type { BatDef, LevelDef, PlatformDef, Point } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  type SimulationState,
} from '../shared/simulation';

/**
 * Chime bats on the Gaol Chain (`BAT_CHAIN_API.md`). A bare chamber: a
 * floor at y 500, you on the left (hand at x 114, y 481), Chain III with
 * the Ratchet and the clasp, and one bat flying x 300–700 on a line at hand
 * height (west first). Thrown level on tick 75, the hook bites it at about
 * (376, 484) on tick 89, 262 px out.
 */
const KIT = { tier: 3, ratchet: true, tempered: true, bind: true } as const;
const BAT: BatDef = {
  id: 'b',
  minX: 300,
  maxX: 700,
  y: 481,
  startX: 400,
  dir: -1,
};
const FLOOR: PlatformDef = {
  id: 'floor',
  x: 0,
  y: 500,
  width: 1600,
  height: 40,
  style: 'stone',
};

const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'bat-chain-lab',
  dayLabel: 'Lab',
  title: 'Bat Chain Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  width: 1600,
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 100, y: 462 },
  platforms: [FLOOR],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: -500,
    y: -500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  chain: { ...KIT },
  bats: [{ ...BAT }],
  ...patch,
});

const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const bat = (sim: SimulationState): BatState => sim.bats[0]!;
const myChain = (sim: SimulationState): ChainState | undefined =>
  sim.chain?.chains.find((c) => c.owner === -1);

type Watch = (sim: SimulationState) => void;

/** Steps `ticks` ticks of `input`, calling `watch` after each. */
const hold = (
  sim: SimulationState,
  input: InputBitmask,
  ticks: number,
  watch: Watch = () => {}
): string[] => {
  const events: string[] = [];
  for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
    stepSimulation(sim, input);
    events.push(...sim.events);
    watch(sim);
  }
  return events;
};

/** Throws level on tick 75 and waits for the bite (tick 89). */
const hookBat = (sim: SimulationState): string[] => {
  const events = hold(sim, INPUT_NONE, 74);
  events.push(...hold(sim, INPUT_CHAIN, 1));
  for (let i = 0; i < 30 && myChain(sim)?.phase === 'flying'; i += 1) {
    events.push(...hold(sim, INPUT_NONE, 1));
  }
  return events;
};

void describe('chime bats on the chain: the hook', () => {
  void it('bites a bat in flight within 18 px of its centre (Light, weight 1)', () => {
    const sim = createInitialSimulation(lab(), [], 'hooded-runner');
    const events = hookBat(sim);
    assert.ok(events.includes('chain-hooked:-1:bat:b'), events.join(' '));
    const c = myChain(sim)!;
    assert.equal(c.phase, 'attached');
    assert.deepEqual(c.target, { kind: 'bat', id: 'b', ox: 0, oy: 0 });
    const p = chainTargetPoint(sim, c.target!)!;
    assert.deepEqual(p, { x: bat(sim).x, y: bat(sim).y });
    assert.equal(targetWeight(sim, c.target!), 1);
    assert.ok(Math.abs(c.length - 262) < 2, `length ${c.length}`);
  });

  void it('flies past a bat more than 18 px off its line', () => {
    // Thrown on tick 5 the hook passes under the bat's bob.
    const sim = createInitialSimulation(lab(), [], 'hooded-runner');
    const events = hold(sim, INPUT_NONE, 4);
    events.push(...hold(sim, INPUT_CHAIN, 1), ...hold(sim, INPUT_NONE, 40));
    assert.ok(!events.some((e) => e.startsWith('chain-hooked')));
    assert.ok(events.includes('chain-short:-1'));
  });

  // Daily 59: a hook-proof bat (`BatDef.hookProof`) is no chain target.
  void it('flies through a hook-proof bat on its line', () => {
    const level = lab({ bats: [{ ...BAT, hookProof: true }] });
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    const events = hookBat(sim);
    events.push(...hold(sim, INPUT_NONE, 30));
    assert.ok(!events.some((e) => e.startsWith('chain-hooked')));
    assert.ok(events.includes('chain-short:-1'));
    assert.equal(bat(sim).mode, 'fly');
  });

  void it('is null (no chain point) once the bat is gone', () => {
    const sim = createInitialSimulation(lab(), [], 'hooded-runner');
    assert.ok(batChainPoint(sim.bats, 'b'));
    bat(sim).mode = 'gone';
    assert.equal(batChainPoint(sim.bats, 'b'), null);
    bat(sim).mode = 'fly';
    bat(sim).destroyed = true;
    assert.equal(batChainPoint(sim.bats, 'b'), null);
  });
});

void describe('chime bats on the chain: the reel', () => {
  void it('drags it down the chain at 6 px a tick, stops it 40 px out, dazed 30 ticks', () => {
    const sim = createInitialSimulation(lab(), [], 'hooded-runner');
    hookBat(sim);
    const px = sim.player.x;
    let prev = { x: bat(sim).x, y: bat(sim).y };
    let dragged = 0;
    let awakeWhileDragged = true;
    let dazedAt = -1;
    const events = hold(sim, INPUT_CHAIN, 80, (s) => {
      const b = bat(s);
      const step = dist(prev, b);
      if (b.dragged) {
        dragged += 1;
        // Along the chain line, at the Ratchet's reel speed (or less at the end).
        assert.ok(step <= 6 + 1e-6, `step ${step}`);
        // (On its arrival tick it's dragged the last bit and dazed.)
        if (!batAwake(b) && !((b.dazedTicks ?? 0) > 0)) {
          awakeWhileDragged = false;
        }
      }
      if (dazedAt < 0 && (b.dazedTicks ?? 0) > 0) dazedAt = s.tick;
      prev = { x: b.x, y: b.y };
    });
    assert.ok(dragged > 30, `dragged ${dragged}`);
    assert.ok(awakeWhileDragged, 'a dragged bat is awake (it still kills)');
    assert.ok(events.includes('bat-dazed:b'), events.join(' '));
    assert.equal(sim.player.x, px, 'a Light bat never hauls you');
    const hand = chainHand(sim.player);
    assert.ok(Math.abs(dist(hand, bat(sim)) - BAT_STOP_LENGTH) < 0.6);
    // Harmless and hovering for 30 ticks from its arrival, then awake.
    const sim2 = createInitialSimulation(lab(), [], 'hooded-runner');
    hookBat(sim2);
    const at = { x: 0, y: 0 };
    let harmless = 0;
    let dazedTick = -1;
    hold(sim2, INPUT_CHAIN, 80, (s) => {
      const b = bat(s);
      if (dazedTick < 0 && (b.dazedTicks ?? 0) > 0) {
        dazedTick = s.tick;
        at.x = b.x;
        at.y = b.y;
      }
      if (dazedTick >= 0 && !batAwake(b)) {
        harmless += 1;
        // (It arrives within 0.5 px of the stop; the reel takes the rest.)
        assert.ok(dist(at, b) < 0.6, 'a dazed bat hovers where it is');
      }
    });
    assert.equal(harmless, CHAIN_REEL_STUN_TICKS);
  });

  void it('a solid block stops a moved bat (and ledges do not)', () => {
    const b: BatState = {
      ...createInitialSimulation(lab(), [], 'hooded-runner').bats[0]!,
      x: 200,
      y: 300,
    };
    const wall: PlatformDef = {
      id: 'wall',
      x: 220,
      y: 200,
      width: 40,
      height: 200,
      style: 'stone',
    };
    moveBat([b], 'b', 10, 0, [wall]);
    assert.equal(b.x, 200, 'into stone: it stops');
    moveBat([b], 'b', 10, 0, [{ ...wall, style: 'ledge' }]);
    assert.equal(b.x, 210, 'a ledge never stops it');
    moveBat([b], 'b', -10, 0, [wall]);
    assert.equal(b.x, 200, 'away from stone: free');
  });
});

void describe('chime bats on the chain: the leash', () => {
  void it('held, it flutters at the end of the link and never drags its holder', () => {
    const sim = createInitialSimulation(lab(), [], 'hooded-runner');
    hookBat(sim);
    const L = myChain(sim)!.length;
    const px = sim.player.x;
    let taut = 0;
    let slack = 0;
    const events = hold(sim, INPUT_NONE, 400, (s) => {
      const b = bat(s);
      assert.ok(dist(chainHand(s.player), b) <= L + 0.01);
      if (b.taut) taut += 1;
      else slack += 1;
    });
    assert.equal(sim.player.x, px);
    assert.ok(taut > 50 && slack > 50, `taut ${taut} slack ${slack}`);
    assert.ok(events.includes('bat-taut:b'));
    assert.equal(sim.status, 'running');
  });

  void it('let go, it flies back to its path at ≤ 4 px a tick (no teleport)', () => {
    const sim = createInitialSimulation(lab(), [], 'hooded-runner');
    hookBat(sim);
    hold(sim, INPUT_CHAIN, 70); // reeled in, dazed
    hold(sim, INPUT_NONE, 40);
    // In a bind kit a tap fires the second hook; here it misses and the
    // whole chain comes home (the bat is let go).
    hold(sim, INPUT_CHAIN, 1);
    let prev = { x: bat(sim).x, y: bat(sim).y };
    let back = -1;
    hold(sim, INPUT_NONE, 400, (s) => {
      const b = bat(s);
      assert.ok(dist(prev, b) <= BAT_RETURN_SPEED + 1e-6);
      prev = { x: b.x, y: b.y };
      if (back < 0 && !b.offPath) back = s.tick;
    });
    assert.ok(back > 0, 'back on its path');
    // Bats are stepped to the tick the run's clock now shows.
    const p = batPathPos(lab().bats![0]!, sim.tick);
    assert.ok(Math.abs(bat(sim).x - p.x) < 1e-6);
  });

  void it('bound to a ring (A = bat, B = ring), it never works free', () => {
    const sim = createInitialSimulation(
      lab({ rings: [{ id: 'r', x: 180, y: 415 }] }),
      [],
      'hooded-runner'
    );
    hookBat(sim);
    hold(sim, INPUT_NONE, 10);
    const events = hold(sim, INPUT_CHAIN | INPUT_JUMP, 1);
    events.push(...hold(sim, INPUT_NONE, 20));
    const bound = events.find((e) => e.startsWith('chain-bound:'));
    assert.ok(bound?.startsWith('chain-bound:-1:bat:b:ring:r:'), bound);
    const c = sim.chain!.chains.find((x) => x.bind)!;
    const ring = { x: 180, y: 415 };
    let taut = 0;
    hold(sim, INPUT_NONE, 1200, (s) => {
      assert.ok(dist(ring, bat(s)) <= c.length + 0.01);
      if (bat(s).taut) taut += 1;
    });
    assert.equal(c.phase, 'tied');
    assert.ok(sim.chain!.chains.includes(c), 'still bound after 20 s');
    assert.ok(taut > 0);
  });

  void it('an end gone (out of the world) breaks the bind as lost', () => {
    const sim = createInitialSimulation(
      lab({ rings: [{ id: 'r', x: 180, y: 415 }] }),
      [],
      'hooded-runner'
    );
    hookBat(sim);
    hold(sim, INPUT_NONE, 10);
    hold(sim, INPUT_CHAIN | INPUT_JUMP, 1);
    hold(sim, INPUT_NONE, 20);
    assert.ok(sim.chain!.chains.some((x) => x.bind));
    bat(sim).mode = 'gone';
    bat(sim).hitTick = sim.tick;
    const events = hold(sim, INPUT_NONE, 2);
    assert.ok(events.some((e) => /^chain-break:\d+:-?\d+:-?\d+:lost$/.test(e)));
  });
});

void describe('chime bats on the chain: stuns', () => {
  void it('stunned on a leash, it dangles at the link end, then rises back', () => {
    // A short deck: the bat falls into the pit and the link catches it.
    const level = lab({
      height: 900,
      platforms: [
        { ...FLOOR, width: 140 },
        { id: 'pit', x: 0, y: 880, width: 1600, height: 20, style: 'stone' },
      ],
    });
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    hookBat(sim);
    const L = myChain(sim)!.length;
    assert.ok(stunBat(bat(sim), sim.tick, sim.events));
    let dangled = 0;
    const events = hold(sim, INPUT_NONE, 150, (s) => {
      const b = bat(s);
      if (b.mode !== 'dangle') return;
      dangled += 1;
      assert.ok(!batAwake(b), 'harmless');
      assert.equal(batSteps(s.bats).length, 0, 'no step');
      assert.ok(Math.abs(dist(chainHand(s.player), b) - L) < 0.01);
    });
    assert.ok(dangled > 60, `dangled ${dangled}`);
    // It sways down toward the bottom of its link.
    const hand = chainHand(sim.player);
    assert.ok(bat(sim).y > hand.y + 0.9 * L, `y ${bat(sim).y}`);
    events.push(...hold(sim, INPUT_NONE, 160));
    assert.ok(events.includes('bat-rising:b'));
    assert.equal(bat(sim).mode, 'fly');
    assert.ok(dist(chainHand(sim.player), bat(sim)) <= L + 0.01);
  });

  void it('one that lands within its leash lies there as a step', () => {
    const sim = createInitialSimulation(lab(), [], 'hooded-runner');
    hookBat(sim);
    hold(sim, INPUT_CHAIN, 70); // dazed 40 px out, over the floor
    stunBat(bat(sim), sim.tick, sim.events);
    const events = hold(sim, INPUT_NONE, 30);
    assert.ok(events.includes('bat-landed:b'));
    assert.equal(bat(sim).mode, 'lie');
    assert.equal(batSteps(sim.bats).length, 1);
  });
});

void describe('chime bats on the chain: bells', () => {
  // Below the hook's level line (it passes under the bell), on the drag
  // line once the bat has fluttered up its leash.
  const bell = {
    id: 'bl',
    x: 250,
    y: 440,
    radius: 160,
    size: 'small' as const,
  };

  void it('a bat dragged through a bell rings it (the bat is the clapper)', () => {
    const sim = createInitialSimulation(
      lab({ bells: [bell] }),
      [],
      'hooded-runner'
    );
    const events = hookBat(sim);
    assert.ok(events.includes('chain-hooked:-1:bat:b'), events.join(' '));
    for (let i = 0; i < 60 && bat(sim).y > 450; i += 1)
      hold(sim, INPUT_NONE, 1);
    events.push(...hold(sim, INPUT_CHAIN, 70));
    assert.ok(events.includes('bell-pulse:bl:160:bat-b'), events.join(' '));
    assert.ok(!events.includes('bat-stunned:b'));
    assert.ok(events.includes('bat-dazed:b'));
  });

  void it('a bat bound to a bell rings it on each slack → taut turn', () => {
    const sim = createInitialSimulation(
      lab({ bells: [{ ...bell, x: 180, y: 415 }] }),
      [],
      'hooded-runner'
    );
    hookBat(sim);
    hold(sim, INPUT_NONE, 10);
    const events = hold(sim, INPUT_CHAIN | INPUT_JUMP, 1);
    events.push(...hold(sim, INPUT_NONE, 20));
    assert.ok(
      events.some((e) => e.startsWith('chain-bound:-1:bat:b:bell:bl:')),
      events.join(' ')
    );
    const later = hold(sim, INPUT_NONE, 900);
    const yanks = later.filter((e) => e === 'bat-taut:b').length;
    const rings = later.filter((e) => e === 'bell-pulse:bl:160:bat-b').length;
    assert.ok(yanks >= 2, `yanks ${yanks}`);
    assert.equal(rings, yanks);
  });
});

void describe('chime bats on the chain: swoopers', () => {
  // A swooper over open air (no platforms): its line at y 300, x 400–600.
  const def: BatDef = {
    id: 'b',
    minX: 400,
    maxX: 600,
    y: 300,
    startX: 500,
    dir: 1,
    swoop: true,
  };
  const level = lab({ bats: [def] });
  const jumper = {
    x: 486,
    y: 400,
    w: 28,
    h: 38,
    airborne: true,
    alive: true,
  };

  void it('a leashed swooper still dives, but never past its link', () => {
    const bats = createBatStates(level);
    const b = bats[0]!;
    const leash = { x: b.x, y: b.y - 20, length: 60 };
    const events: string[] = [];
    let prev = { x: b.x, y: b.y };
    for (let t = 1; t <= 80; t += 1) {
      b.leashes = [leash];
      stepBats(level, bats, t, [], 2000, events, [jumper]);
      assert.ok(dist(leash, b) <= leash.length + 1e-6);
      assert.ok(dist(prev, b) <= 8 + 1e-6, `tick ${t} jumped`);
      prev = { x: b.x, y: b.y };
    }
    assert.ok(events.includes('bat-flare:b') && events.includes('bat-dive:b'));
    assert.ok(events.includes('bat-taut:b'));
  });

  void it('off its path, a swooper flares from where it is (no jump)', () => {
    const bats = createBatStates(level);
    const b = bats[0]!;
    b.x -= 120;
    b.y += 60;
    b.offPath = true;
    const events: string[] = [];
    let prev = { x: b.x, y: b.y };
    for (let t = 1; t <= 12; t += 1) {
      stepBats(level, bats, t, [], 2000, events, [jumper]);
      assert.ok(dist(prev, b) <= 8 + 1e-6, `tick ${t} jumped`);
      prev = { x: b.x, y: b.y };
    }
    assert.ok(events.includes('bat-flare:b'));
  });
});

void describe('chime bats on the chain: echoes and scripts', () => {
  void it('an echo replays its hook and reel exactly (recording = replay)', () => {
    const level = lab();
    const live = createInitialSimulation(level, [], 'hooded-runner');
    const track: string[] = [];
    const watch: Watch = (s) =>
      track.push(
        `${bat(s).mode}:${bat(s).x.toFixed(4)},${bat(s).y.toFixed(4)}`
      );
    hold(live, INPUT_NONE, 74, watch);
    hold(live, INPUT_CHAIN, 1, watch);
    hold(live, INPUT_NONE, 22, watch);
    hold(live, INPUT_CHAIN, 70, watch);
    hold(live, INPUT_NONE, 100, watch);
    const ghost = buildGhostRunFromState(live, 'echo', 1);
    const replay = createInitialSimulation(level, [ghost], 'hooded-runner');
    const again: string[] = [];
    hold(replay, INPUT_NONE, track.length, (s) =>
      again.push(`${bat(s).mode}:${bat(s).x.toFixed(4)},${bat(s).y.toFixed(4)}`)
    );
    assert.deepEqual(again, track);
    assert.ok(replay.chain!.chains.some((c) => c.target?.kind === 'bat'));
  });

  void it('waitForBat idles until the bat is where (and which way) you asked', () => {
    const level = lab();
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    assert.equal(batWaitDone(sim, { id: 'b', dir: 1 }), false);
    assert.equal(batWaitDone(sim, { id: 'b', dir: -1, awake: true }), true);
    const sol = solveLevelWithScript(level, {
      clones: [],
      finalPlayer: [
        { kind: 'waitForBat', id: 'b', dir: 1, minX: 349, maxX: 352 },
        { kind: 'chain', action: 'fire' },
        { kind: 'wait', ticks: 5 },
      ],
    });
    const replay = createInitialSimulation(level, [], 'hooded-runner');
    const events = hold(replay, INPUT_NONE, 0);
    for (const input of sol.winningInputs) {
      stepSimulation(replay, input);
      events.push(...replay.events);
    }
    assert.ok(events.includes('chain-hooked:-1:bat:b'), events.join(' '));
  });
});
