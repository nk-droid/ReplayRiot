import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import {
  CHAIN_RETRACT_TICKS,
  chainOwner,
  chainTargetPoint,
  heldChain,
  type ChainState,
} from '../shared/chain';
import { bindEnds, bindsOn, isBind, paidOut } from '../shared/bind';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import { STAGE_112, STAGE_112_SOLUTION } from '../shared/chambers/stage112';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Bind (Chain III's Binding Clasp) labs. A bare chamber: one long floor at
 * y 500, spawn on the left (hand at x 114, y 481), Chain III with the clasp.
 */
const KIT = { tier: 3, ratchet: true, tempered: true, bind: true } as const;

const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'bind-lab',
  dayLabel: 'Lab',
  title: 'Bind Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  width: 1200,
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 100, y: 462 },
  platforms: [
    { id: 'floor', x: 0, y: 500, width: 1200, height: 40, style: 'stone' },
  ],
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
  ...patch,
});

type Steps = Array<[InputBitmask, number]>;

const run = (
  sim: SimulationState,
  steps: Steps,
  onTick: (sim: SimulationState) => void = () => {}
): SimulationState => {
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      onTick(sim);
    }
  }
  return sim;
};

const play = (
  level: LevelDef,
  steps: Steps,
  onTick?: (sim: SimulationState) => void
): SimulationState => run(createInitialSimulation(level, []), steps, onTick);

const crate = (sim: SimulationState, id = 'c') =>
  sim.crates.find((c) => c.id === id)!;
const bindOf = (sim: SimulationState): ChainState | undefined =>
  sim.chain?.chains.find((c) => isBind(c));
const linkSpan = (sim: SimulationState, c: ChainState): number => {
  const e = bindEnds(sim, c)!;
  return Math.hypot(e.a.x - e.b.x, e.a.y - e.b.y);
};

/** Throw level, then wait for the bite. */
const THROW: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 20],
];
/** A tap while hooked: the second hook (wait for its bite). */
const BIND: Steps = [
  [INPUT_CHAIN, 1],
  [INPUT_NONE, 30],
];
const BIND_UP: Steps = [
  [INPUT_CHAIN | INPUT_JUMP, 1],
  [INPUT_NONE, 30],
];
const TURN_LEFT: Steps = [
  [INPUT_LEFT, 1],
  [INPUT_NONE, 1],
];

/** A crate at x 300 (box 300–340) and a ring at hand height by the wall. */
const BETWEEN = lab({
  crates: [{ id: 'c', x: 300, y: 460, size: 40 }],
  rings: [{ id: 'r', x: 40, y: 481 }],
});

void describe('Bind · making one', () => {
  void it('leaves a kit without the clasp letting go on a tap', () => {
    const level = lab({
      ...BETWEEN,
      chain: { tier: 3, ratchet: true, tempered: true },
    });
    const events: string[] = [];
    const sim = play(level, [...THROW, ...TURN_LEFT, ...BIND], (s) =>
      events.push(...s.events)
    );
    assert.ok(events.some((e) => e.startsWith('chain-released:-1')));
    assert.ok(!events.some((e) => e.startsWith('bind-fired')));
    assert.equal(bindOf(sim), undefined);
  });

  void it('stands between: the link is taut the instant it forms', () => {
    const events: string[] = [];
    const sim = play(BETWEEN, [...THROW, ...TURN_LEFT, ...BIND], (s) =>
      events.push(...s.events)
    );
    const c = bindOf(sim);
    assert.ok(c, 'a bind');
    assert.ok(events.some((e) => e.startsWith('bind-fired:-1:0')));
    assert.ok(
      events.some((e) => e.startsWith('chain-bound:-1:crate:c:ring:r:'))
    );
    assert.equal(c.target?.kind, 'crate');
    assert.equal(c.bind?.b.kind, 'ring');
    assert.equal(c.tie?.kind, 'ring', 'a bind to a ring is a tie there');
    assert.ok(Math.abs(c.length - linkSpan(sim, c)) < 1.5, 'taut');
    assert.equal(c.tension, 'taut');
    assert.equal(chainOwner(sim, sim.player)?.status, 'tied');
    assert.equal(heldChain(sim, sim.player), null, 'your chain is spent');
  });

  void it('pays out A + flight: walking toward A adds slack', () => {
    // Hook the crate from x 114 (186 px), walk 80 px toward it, bind.
    const sim = play(BETWEEN, [
      ...THROW,
      [INPUT_RIGHT, 20],
      [INPUT_NONE, 4],
      ...TURN_LEFT,
      ...BIND,
    ]);
    const c = bindOf(sim)!;
    const span = linkSpan(sim, c);
    assert.ok(c.length > span + 60, `slack: L ${c.length} vs ${span}`);
    assert.ok(Math.abs(c.length - (186 + (c.bind?.flight ?? 0))) < 1.5);
    assert.equal(c.tension, 'slack');
  });

  void it('stands beyond A: slack is twice your distance from A', () => {
    // A: a ring 86 px east of the hand; B: a crate 100 px past it. The
    // second hook flies through A's ring and bites the crate.
    const level = lab({
      crates: [{ id: 'c', x: 300, y: 460, size: 40 }],
      rings: [{ id: 'r', x: 200, y: 481 }],
    });
    const sim = play(level, [...THROW, ...BIND]);
    const c = bindOf(sim)!;
    assert.ok(c, 'bound');
    assert.equal(c.target?.kind, 'crate', 'the ring end is B');
    const span = linkSpan(sim, c);
    assert.ok(Math.abs(span - 100) < 1);
    assert.ok(Math.abs(c.length - (span + 2 * 86)) < 1.5, `L ${c.length}`);
  });

  void it('aims 45° with Jump, without jumping', () => {
    const level = lab({
      crates: [{ id: 'c', x: 300, y: 460, size: 40 }],
      rings: [{ id: 'up', x: 214, y: 381 }],
    });
    // Hook the crate east, then 45° up-east at the ring (100 px up).
    const events: string[] = [];
    const sim = play(level, [...THROW, ...BIND_UP], (s) =>
      events.push(...s.events)
    );
    assert.ok(events.some((e) => e.startsWith('bind-fired:-1:45')));
    assert.ok(bindOf(sim), 'bound to the ring above');
    assert.ok(sim.player.onGround && sim.player.y === 462, 'no jump');
  });

  void it('misses into nothing: the whole chain comes home', () => {
    const level = lab({ crates: [{ id: 'c', x: 300, y: 460, size: 40 }] });
    const events: string[] = [];
    const sim = play(level, [...THROW, ...TURN_LEFT, ...BIND], (s) =>
      events.push(...s.events)
    );
    assert.ok(events.some((e) => e.startsWith('bind-missed:-1')));
    assert.equal(bindOf(sim), undefined);
    run(sim, [[INPUT_NONE, CHAIN_RETRACT_TICKS + 2]]);
    assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
    assert.equal(sim.chain?.chains.length, 0);
  });

  void it('reaches only what is left of the chain', () => {
    // 286 px paid out to a crate at x 400: the second hook flies 74 px.
    const reachTo = (ringX: number) =>
      lab({
        crates: [{ id: 'c', x: 400, y: 460, size: 40 }],
        rings: [{ id: 'r', x: ringX, y: 481 }],
      });
    const ok = play(reachTo(60), [...THROW, ...TURN_LEFT, ...BIND]);
    assert.ok(bindOf(ok), 'a ring 50 px behind is in reach');
    const events: string[] = [];
    const sim = play(reachTo(20), [...THROW, ...TURN_LEFT, ...BIND], (s) =>
      events.push(...s.events)
    );
    assert.equal(bindOf(sim), undefined, 'one 90 px behind is not');
    assert.ok(events.some((e) => e.startsWith('bind-missed')));
  });

  void it('shows the paid-out length while you hold the chain', () => {
    const sim = play(BETWEEN, THROW);
    const p = paidOut(sim, sim.player);
    assert.ok(p !== null && Math.abs(p - 186) < 1, `paid out ${p}`);
  });
});

void describe('Bind · holding', () => {
  void it('a belt slides under a bound crate: no strain, no lift', () => {
    const level = lab({
      ...BETWEEN,
      crates: [{ id: 'c', x: 300, y: 460, size: 40 }],
      conveyors: [{ id: 'cv', x: 280, y: 500, width: 300, speed: 60 }],
    });
    const events: string[] = [];
    const sim = play(level, [...THROW, ...TURN_LEFT, ...BIND], (s) =>
      events.push(...s.events)
    );
    const c = bindOf(sim)!;
    assert.ok(c, 'bound');
    const x0 = crate(sim).x;
    run(sim, [[INPUT_NONE, 400]], (s) => events.push(...s.events));
    assert.ok(Math.abs(crate(sim).x - x0) < 1.01, `held: ${crate(sim).x}`);
    assert.equal(crate(sim).y, 460, 'on the belt');
    assert.ok(!events.some((e) => e.startsWith('chain-strain')));
    assert.ok(isBind(bindOf(sim)!));
  });

  void it('a pushed crate stops dead at the length (the pusher too)', () => {
    // Bind from between (taut), then push the crate on away from the ring.
    const sim = play(BETWEEN, [
      ...THROW,
      ...TURN_LEFT,
      ...BIND,
      [INPUT_RIGHT, 120],
    ]);
    const c = bindOf(sim)!;
    assert.ok(linkSpan(sim, c) <= c.length + 0.5);
    assert.ok(sim.player.x + 28 <= crate(sim).x + 0.5, 'held behind it');
  });

  void it('a belt tows a bound crate of equal weight behind it', () => {
    // A rides the belt east; B rests on stone west of it: B comes along.
    const level = lab({
      crates: [
        { id: 'a', x: 420, y: 460, size: 40 },
        { id: 'b', x: 200, y: 460, size: 40 },
      ],
      conveyors: [{ id: 'cv', x: 400, y: 500, width: 600, speed: 60 }],
      spawn: { x: 300, y: 462 },
    });
    // From between them (hand 314): hook a (east), turn, bind b (west).
    const sim = play(level, [...THROW, ...TURN_LEFT, ...BIND]);
    assert.ok(bindOf(sim), 'bound');
    const b0 = crate(sim, 'b').x;
    run(sim, [
      [INPUT_JUMP, 1],
      [INPUT_NONE, 200],
    ]);
    assert.ok(crate(sim, 'b').x > b0 + 100, 'towed east');
    const c = bindOf(sim)!;
    assert.ok(linkSpan(sim, c) <= c.length + 0.5);
  });

  void it('on ice, a bind is a brake: the block stops dead at the radius', () => {
    // Stone to x 400, ice beyond; an ice block at 420; a ring 45° up.
    const level = lab({
      platforms: [
        { id: 'stone', x: 0, y: 500, width: 400, height: 40, style: 'stone' },
        {
          id: 'ice',
          x: 400,
          y: 500,
          width: 800,
          height: 40,
          style: 'stone',
          surface: 'ice',
        },
      ],
      iceBlocks: [{ id: 'ib', x: 420, y: 460 }],
      rings: [{ id: 'r', x: 414, y: 381 }],
      spawn: { x: 300, y: 462 },
    });
    const events: string[] = [];
    const sim = play(level, [...THROW, ...BIND_UP], (s) =>
      events.push(...s.events)
    );
    const c = bindOf(sim)!;
    assert.ok(c, 'bound');
    // Link 106 + 141: the west face stops 226 px east of the ring.
    const stopX = 414 + Math.sqrt(c.length * c.length - 100 * 100);
    run(sim, [[INPUT_RIGHT, 40]]);
    assert.ok((crate(sim, 'ib').slideVx ?? 0) > 0, 'pushed: it slides');
    run(sim, [
      [INPUT_LEFT, 30],
      [INPUT_NONE, 200],
    ]);
    const ib = crate(sim, 'ib');
    assert.ok(Math.abs(ib.x - stopX) < 0.5, `stopped at ${ib.x} (${stopX})`);
    assert.equal(ib.slideVx ?? 0, 0, 'no bounce');
    assert.equal(ib.y, 460, 'never lifted');
    assert.ok(!events.some((e) => e.startsWith('chain-strain')));
  });

  void it('a mover deck out-pulls a bind: red 60 ticks, then it snaps', () => {
    const level = lab({
      crates: [{ id: 'c', x: 300, y: 420, size: 40 }],
      rings: [{ id: 'r', x: 40, y: 441 }],
      chain: { tier: 3, ratchet: true, bind: true },
      movers: [
        {
          id: 'deck',
          width: 300,
          height: 20,
          mode: 'pingpong',
          path: [
            { x: 400, y: 470 },
            { x: 900, y: 470 },
          ],
          speed: 60,
          startTick: 90,
          carriesCrates: true,
        },
      ],
      spawn: { x: 100, y: 422 },
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 1200, height: 40, style: 'stone' },
        { id: 'step', x: 0, y: 460, width: 240, height: 40, style: 'stone' },
      ],
    });
    const events: string[] = [];
    const sim = play(level, [...THROW, ...TURN_LEFT, ...BIND], (s) =>
      events.push(...s.events)
    );
    assert.ok(bindOf(sim), 'bound');
    run(sim, [[INPUT_NONE, 400]], (s) => events.push(...s.events));
    const strain = events.findIndex((e) => e.startsWith('chain-strain'));
    const snap = events.findIndex(
      (e) => e.startsWith('chain-break') && e.endsWith(':tension')
    );
    assert.ok(strain >= 0, 'strained');
    assert.ok(snap > strain, 'snapped');
    assert.notEqual(chainOwner(sim, sim.player)?.status, 'tied');
    assert.ok(crate(sim).x > 340, 'the deck carried it off');
  });
});

void describe('Bind · untie, enemies, echoes', () => {
  void it('any actor tapping at either end unties it', () => {
    for (const endX of [290, 60]) {
      const sim = play(BETWEEN, [...THROW, ...TURN_LEFT, ...BIND]);
      assert.ok(bindOf(sim));
      // Walk to the end (crate west face 300 / ring at 40), press CHAIN.
      const target = endX;
      for (let i = 0; i < 200; i += 1) {
        const cx = sim.player.x + 14;
        if (Math.abs(cx - target) < 4) break;
        stepSimulation(sim, cx < target ? INPUT_RIGHT : INPUT_LEFT);
      }
      const events: string[] = [];
      run(
        sim,
        [
          [INPUT_CHAIN, 1],
          [INPUT_NONE, 2],
        ],
        (s) => events.push(...s.events)
      );
      assert.ok(
        events.some((e) => e.startsWith('chain-untied:-1:-1')),
        `untied at x ${endX}`
      );
      assert.equal(bindOf(sim), undefined);
      assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
    }
  });

  void it('a bound mite is tethered and chews free', () => {
    const level = lab({
      mites: [{ id: 'm', x: 330, y: 500, dir: 1 }],
      rings: [{ id: 'r', x: 40, y: 481 }],
    });
    const events: string[] = [];
    const sim = play(level, [...THROW, ...TURN_LEFT, ...BIND], (s) =>
      events.push(...s.events)
    );
    const c = bindOf(sim);
    assert.ok(c, 'bound');
    assert.equal(c.target?.kind, 'mite');
    run(sim, [[INPUT_NONE, 200]]);
    const m = sim.mites.find((x) => x.id === 'm')!;
    const ring = { x: 40, y: 481 };
    const p = chainTargetPoint(sim, c.target!)!;
    assert.ok(Math.hypot(p.x - ring.x, p.y - ring.y) <= c.length + 2);
    void m;
    run(sim, [[INPUT_NONE, 400]], (s) => events.push(...s.events));
    assert.ok(events.some((e) => e.startsWith('mite-chewed-free:m')));
  });

  void it('outlives the echo that made it, and replays exactly', () => {
    const level = lab({
      ...BETWEEN,
      conveyors: [{ id: 'cv', x: 280, y: 500, width: 300, speed: 60 }],
    });
    const echoSteps: Steps = [...THROW, ...TURN_LEFT, ...BIND];
    const rec = play(level, echoSteps);
    assert.ok(bindOf(rec), 'the echo-to-be bound it');
    const ghost = buildGhostRunFromState(rec, '[BOT] Lab', 1);
    const sim = createInitialSimulation(level, [ghost]);
    run(sim, [[INPUT_NONE, 600]]);
    const c = bindOf(sim)!;
    assert.ok(c, 'still bound long after the echo stopped');
    assert.equal(c.owner, 0);
    assert.equal(bindsOn(sim, 'ring', 'r').length, 1);
    // The runner's own chain is free.
    assert.equal(chainOwner(sim, sim.player)?.status, 'ready');
    // Same as when it was recorded.
    assert.ok(Math.abs(crate(sim).x - crate(rec).x) < 2);
    const v = verifyRun(level, [ghost], sim.recordedInputs);
    assert.equal(v.escaped, false);
  });

  void it('swinging, a tap still launches (no bind)', () => {
    const level = lab({
      rings: [{ id: 'hi', x: 300, y: 300 }],
      platforms: [
        { id: 'floor', x: 0, y: 500, width: 1200, height: 40, style: 'stone' },
        { id: 'lip', x: 0, y: 500, width: 160, height: 40, style: 'stone' },
      ],
      spawn: { x: 120, y: 462 },
    });
    const events: string[] = [];
    play(
      level,
      [
        [INPUT_CHAIN | INPUT_JUMP, 1],
        [INPUT_NONE, 20],
        [INPUT_CHAIN, 30],
        [INPUT_NONE, 20],
        [INPUT_CHAIN, 1],
        [INPUT_NONE, 5],
      ],
      (s) => events.push(...s.events)
    );
    assert.ok(!events.some((e) => e.startsWith('bind-fired')));
  });
});

void describe('Bind · enemy tow (daily 72)', () => {
  const TOW = { ...KIT, enemyTow: true };

  void it('a walking mite tows a bound Light crate, and never chews', () => {
    // Hook the crate, then the mite past it: the mite (A) walks east.
    const level = (chain: LevelDef['chain']): LevelDef =>
      lab({
        chain,
        crates: [{ id: 'c', x: 150, y: 460, size: 40 }],
        mites: [{ id: 'm', x: 250, y: 500, dir: 1 }],
      });
    const events: string[] = [];
    const towed = play(
      level(TOW),
      [...THROW, ...BIND, [INPUT_NONE, 500]],
      (s) => events.push(...s.events)
    );
    assert.ok(
      events.some((e) => e.startsWith('chain-bound:-1:mite:m:crate:c'))
    );
    assert.ok(crate(towed).x > 400, `towed to ${crate(towed).x}`);
    assert.ok(!events.some((e) => e.startsWith('mite-chewed-free')));
    assert.ok(bindOf(towed), 'the link holds');
    // Without the rule the mite strains at the link and chews free.
    const held: string[] = [];
    const leashed = play(
      level(KIT),
      [...THROW, ...BIND, [INPUT_NONE, 500]],
      (s) => held.push(...s.events)
    );
    assert.ok(crate(leashed).x < 160);
    assert.ok(held.some((e) => e.startsWith('mite-chewed-free:m')));
  });

  void it('a rook hooked first tows a bound crate instead of parking', () => {
    // Hook the rook's back ring, turn, bind the crate behind you.
    const level = (chain: LevelDef['chain']): LevelDef =>
      lab({
        chain,
        crates: [{ id: 'c', x: 20, y: 460, size: 40 }],
        rooks: [{ id: 'r', x: 400, y: 500, dir: 1 }],
      });
    const steps: Steps = [...THROW, ...TURN_LEFT, ...BIND, [INPUT_NONE, 300]];
    // Events from the tick the link forms (the held chain may park it first).
    const afterBind = (chain: LevelDef['chain']) => {
      const events: string[] = [];
      let bound = false;
      const sim = play(level(chain), steps, (s) => {
        if (s.events.some((e) => e.startsWith('chain-bound:-1:rook:r:crate:c')))
          bound = true;
        if (bound) events.push(...s.events);
      });
      assert.ok(bound, 'bound');
      return { sim, events };
    };
    const towed = afterBind(TOW);
    assert.ok(crate(towed.sim).x > 200, `towed to ${crate(towed.sim).x}`);
    assert.ok(!towed.events.some((e) => e.startsWith('rook-strain')));
    // Without the rule the bind parks it like any chain on its ring.
    const parked = afterBind(KIT);
    assert.ok(crate(parked.sim).x < 30);
    assert.ok(parked.sim.rooks![0]!.x < towed.sim.rooks![0]!.x - 100);
  });
});

void describe('Bind · scripted', () => {
  void it('the bind waypoint and waitForChain bound', () => {
    const level = lab({
      ...BETWEEN,
      conveyors: [{ id: 'cv', x: 280, y: 500, width: 300, speed: 60 }],
      exit: {
        x: 930,
        y: 500,
        width: 68,
        height: 86,
        requiredSwitchIds: [],
        requiresKey: false,
      },
    });
    const solved = solveLevelWithScript(level, {
      clones: [],
      finalPlayer: [
        { kind: 'chain', action: 'fire' },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'bind' },
        { kind: 'waitForChain', until: 'bound' },
        { kind: 'runTo', x: 240 },
        { kind: 'jumpTo', x: 420 },
        { kind: 'runTo', x: 930 },
      ],
    });
    assert.ok(solved.escaped, solved.failReason);
  });
});

void describe('Bind · stage 112', () => {
  const runner = STAGE_112_SOLUTION.finalPlayer;
  const solve = (finalPlayer: WaypointAction[]) => {
    const sol = solveLevelWithScript(STAGE_112, {
      ...STAGE_112_SOLUTION,
      finalPlayer,
    });
    return verifyRun(STAGE_112, sol.ghostRuns, sol.winningInputs);
  };
  /** The runner's near mark (the IB2 hook spot) moved to x. */
  const markAt = (x: number): WaypointAction[] =>
    runner.map((a) => (a.kind === 'slideTo' && a.x === 1123 ? { ...a, x } : a));

  void it('escapes with the scripted binds, leaving the gold', () => {
    const v = solve(runner);
    assert.ok(v.escaped, v.failReason);
    assert.ok(!v.goldFragmentCollected);
  });

  void it('a measure outside the near mark leaves G2 shut', () => {
    // Hooked from too far, IB2's link is too long: it slides off the lip.
    assert.equal(solve(markAt(1150)).escaped, false);
    assert.equal(solve(markAt(1160)).escaped, false);
    assert.ok(solve(markAt(1105)).escaped, 'inside the window');
  });

  void it('brake plates feel only a bound block', () => {
    // No echo 1: C1 rides the belt off p1 unbound, and g1 never opens
    // (an unbound C1 on p1 at the start doesn't hold it either).
    const sol = solveLevelWithScript(STAGE_112, {
      ...STAGE_112_SOLUTION,
      clones: STAGE_112_SOLUTION.clones.slice(1),
    });
    assert.equal(sol.escaped, false);
    const sim = createInitialSimulation(STAGE_112, []);
    run(sim, [[INPUT_NONE, 30]]);
    assert.equal(sim.activeSwitches.p1, false);
  });

  void it('the frosted block: reel it out of the niche, shatter it', () => {
    // After the curling push: onto IB3 (parked on pN), hook GB at the top
    // of a jump, reel once, drop to the low floor and shoot it there.
    const gold: WaypointAction[] = [
      { kind: 'jumpTo', x: 1300 },
      { kind: 'runTo', x: 1420 },
      { kind: 'waitUntil', tick: 572 },
      { kind: 'jumpTo', x: 1595 },
      { kind: 'jumpTo', x: 1625, maxTicks: 20 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 3 },
      { kind: 'wait', ticks: 100 },
      { kind: 'runTo', x: 1700 },
      { kind: 'face', dir: -1 },
      { kind: 'fire', arrow: 'heavy' },
      { kind: 'runTo', x: 1623 },
      { kind: 'jumpTo', x: 1600 },
      { kind: 'jumpTo', x: 1480 },
      { kind: 'jumpTo', x: 1300, maxTicks: 50 },
    ];
    // Splice it in before the runner's near-mark measure.
    const at = runner.findIndex((a) => a.kind === 'jumpTo' && a.x === 1150);
    const v = solve([...runner.slice(0, at), ...gold, ...runner.slice(at + 1)]);
    assert.ok(v.escaped, v.failReason);
    assert.ok(v.goldFragmentCollected, 'the gold');
  });
});
