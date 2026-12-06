import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_055, DAILY_055_SOLUTION } from '../shared/chambers/daily055';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import { riseTickAt } from '../shared/water';

/**
 * daily-055 · Tidal Clock places no gold or other secret. These checks pin
 * the tide's timetable and the intended run (the road crew's long shot, the
 * pathfinder's rings and tied winch), and the shortcuts found in the build
 * stay closed: one echo throwing the hound point-blank (the doc's hound),
 * a close Stun, a long shooter who then heads for the lip, a winder who
 * holds instead of tying, climbing out of the pit, dragging the hound off
 * the jetty while the bridge is up, and jumping over the hound.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const [ROAD_CREW, PATHFINDER] = DAILY_055_SOLUTION.clones;
const ROAD = ROAD_CREW?.actions ?? [];
const PATH = PATHFINDER?.actions ?? [];
const RUNNER = DAILY_055_SOLUTION.finalPlayer;

type Trace = {
  sim: SimulationState;
  at: Record<string, number>;
  verified: boolean;
  /** The runner's box at chosen ticks. */
  you: Record<number, { x: number; y: number }>;
};

const run = (level: LevelDef, part: Part, watch: number[] = []): Trace => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  const you: Record<number, { x: number; y: number }> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
    if (watch.includes(sim.tick)) you[sim.tick] = { ...sim.player };
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, verified, you };
};

const tide = DAILY_055.water?.[0];

/** The doc's hound: any arrow throws or stuns it. */
const unbraced: LevelDef = {
  ...DAILY_055,
  sentinels: DAILY_055.sentinels.map((s) => ({ ...s, hound: { dir: -1 } })),
};

/** One echo cuts the rope, follows the hound and shoots it point-blank. */
const pointBlank = (arrow: 'heavy' | 'stun'): WaypointAction[] => {
  const follow = PATH.findIndex((a) => a.kind === 'waitForSentinel');
  return [
    ...ROAD.slice(0, 3),
    ...PATH.slice(0, 3),
    { kind: 'runTo', x: 1000 },
    { kind: 'waitForHound', id: 'tc-hound', dir: 1, x: 1090 },
    { kind: 'fire', arrow },
    ...PATH.slice(follow),
  ];
};

/** Your run, re-timed to that echo's later rings. */
const retimed: WaypointAction[] = RUNNER.map((a) => {
  if (a.kind !== 'waitUntil') return a;
  return { ...a, tick: a.tick === 397 ? 412 : 588 };
});

void describe('Daily 55 · Tidal Clock', () => {
  void it('floods the harbor floor by floor on one clock', () => {
    assert.ok(tide);
    // Jetty, quay, crane deck, winch pit, breakwater.
    const floods = [436, 416, 360, 350, 260].map((y) => riseTickAt(tide, y));
    assert.deepEqual(floods, [446, 532, 772, 815, 1200]);
  });

  void it('needs both echoes: the long shot, the rings and the tied winch', () => {
    const { sim, at, verified } = run(DAILY_055, DAILY_055_SOLUTION);
    assert.equal(sim.status, 'escaped');
    assert.equal(at['level-escaped'], 913);
    assert.ok(verified);
    // The road crew: the rope, then the Heavy down the jetty.
    assert.equal(at['rope-cut:tc-bridge'], 107);
    assert.equal(at['drawbridge-down:tc-bridge'], 179);
    assert.equal(at['shot-fired:0:heavy:0'], 273);
    assert.equal(at['heavy-knock:sentinel:tc-hound'], 338);
    assert.equal(at['hound-off-edge:tc-hound'], 348);
    assert.equal(at['hound-glance:tc-hound'], undefined);
    assert.equal(at['clone-shocked:0:tc-tide'], 532, 'drowns on the quay');
    // The pathfinder's ring 1; you hook it before the jetty floods (446).
    assert.equal(at['anchor-embedded:anchor-1:1:1377:180:tc-jib-low'], 415);
    assert.equal(at['chain-hooked:-1:ring:anchor-1'], 418);
    assert.equal(at['chain-hooked:-1:ring:anchor-2'], 593);
    // The winch, tied off in the pit; the winder drowns, the gate stays up.
    assert.equal(at['chain-hooked:1:pulley:gate-winch'], 745);
    assert.equal(at['gate-lift:sea-gate'], 754);
    assert.equal(at['chain-tied:1:post:pit-post'], 770);
    assert.equal(at['clone-shocked:1:tc-tide'], 815);
    assert.equal(at['gate-shut:sea-gate'], undefined);
  });

  void it('braces the hound: only a long shot throws or stuns it', () => {
    // The doc's hound: one echo throws it point-blank and you escape.
    const part = (arrow: 'heavy' | 'stun'): Part => ({
      clones: [{ actions: pointBlank(arrow) }],
      finalPlayer: retimed,
    });
    const doc = run(unbraced, part('heavy'));
    assert.equal(doc.at['heavy-knock:sentinel:tc-hound'], 329);
    assert.equal(doc.at['level-escaped'], 929);
    assert.ok(doc.verified, 'one echo cleared the doc hound');
    // Braced, the Heavy glances and the hound eats the echo.
    const heavy = run(DAILY_055, part('heavy'));
    assert.equal(heavy.at['hound-glance:tc-hound'], 329);
    assert.equal(heavy.at['heavy-knock:sentinel:tc-hound'], undefined);
    assert.equal(heavy.at['clone-devoured:0:tc-hound'], 426);
    assert.equal(heavy.verified, false);
    // So does a Stun: no nap to walk past it in.
    const stun = run(DAILY_055, part('stun'));
    assert.equal(stun.at['hound-glance:tc-hound'], 322);
    assert.equal(stun.at['sentinel-stunned:tc-hound'], undefined);
    assert.equal(stun.verified, false);
    const napped = run(unbraced, part('stun'));
    assert.equal(napped.at['sentinel-stunned:tc-hound'], 322);
  });

  void it('drowns whoever makes the long shot before it reaches the lip', () => {
    // The road crew shoots, then heads for ring 1's lip itself.
    const late: WaypointAction[] = [
      ...ROAD.slice(0, -1),
      { kind: 'runTo', x: 1124 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'chain', action: 'reel', ticks: 50 },
    ];
    const echo = run(DAILY_055, {
      clones: [{ actions: late }],
      finalPlayer: [{ kind: 'wait', ticks: 500 }],
    });
    assert.equal(echo.at['heavy-knock:sentinel:tc-hound'], 338);
    assert.equal(echo.at['clone-shocked:0:tc-tide'], 446, 'on the jetty');
    // Its centre is still short of the lip (1124).
    assert.equal(Math.round((echo.sim.ghosts[0]?.x ?? 0) + 14), 1124);
    // You, the same: at the lip, but still on the planks when they flood
    // (no ring 1 yet: your hook bites nothing in time).
    const you = run(DAILY_055, { clones: [], finalPlayer: late });
    assert.equal(you.at['player-died:arc'], 445);
    assert.equal(Math.round(you.sim.player.y + 38), 436);
  });

  void it('lets a held winch go when its winder drowns', () => {
    const hold = PATH.filter(
      (a) => !(a.kind === 'chain' && a.action === 'tie')
    );
    const { at, verified } = run(DAILY_055, {
      clones: [{ actions: ROAD }, { actions: hold }],
      finalPlayer: RUNNER,
    });
    assert.equal(at['gate-lift:sea-gate'], 754);
    assert.equal(at['clone-shocked:1:tc-tide'], 815);
    assert.equal(at['gate-shut:sea-gate'], 827, 'before you get there');
    assert.equal(at['level-escaped'], undefined);
    assert.equal(verified, false);
  });

  void it('keeps whoever drops into the winch pit there', () => {
    const jumpIdx = RUNNER.findIndex((a) => a.kind === 'jumpTo');
    const fall: WaypointAction[] = [
      ...RUNNER.slice(0, jumpIdx),
      { kind: 'runTo', x: 2050 },
      { kind: 'jump' },
      { kind: 'jumpTo', x: 2150 },
      { kind: 'wait', ticks: 200 },
    ];
    const { at } = run(DAILY_055, {
      clones: DAILY_055_SOLUTION.clones,
      finalPlayer: fall,
    });
    assert.equal(at['grate-bump:-1:tc-grate'], 746);
    assert.equal(at['player-died:arc'], 814);
  });

  void it('keeps the hound out of reach while the bridge is up', () => {
    // From the quay's end, a hook at the hound's west turn falls short.
    const hook: WaypointAction[] = [
      { kind: 'runTo', x: 486 },
      { kind: 'face', dir: 1 },
      { kind: 'waitUntil', tick: 150 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 120 },
      { kind: 'wait', ticks: 60 },
    ];
    const part: Part = { clones: [], finalPlayer: hook };
    const real = run(DAILY_055, part);
    assert.equal(real.at['chain-short:-1'], 172);
    assert.equal(real.at['sentinel-fell:tc-hound'], undefined);
    // With its band reaching x 800, the hook bites and the reel drags it
    // off the jetty's open end.
    const near: LevelDef = {
      ...DAILY_055,
      sentinels: DAILY_055.sentinels.map((s) => ({ ...s, x: 1008, minX: 800 })),
    };
    const dragged = run(near, part);
    assert.equal(dragged.at['chain-hooked:-1:sentinel:tc-hound'], 169);
    assert.equal(dragged.at['sentinel-lost:tc-hound'], 226);
  });

  void it('stops a jump over the hound under the net shed', () => {
    const jump: WaypointAction[] = [
      ...ROAD.slice(0, 3),
      ...PATH.slice(0, 3),
      { kind: 'runTo', x: 1060 },
      { kind: 'jumpTo', x: 1180 },
      { kind: 'wait', ticks: 40 },
    ];
    const part: Part = { clones: [], finalPlayer: jump };
    const shed = run(DAILY_055, part);
    assert.equal(shed.at['player-died:sentinel'], 339);
    // In the open you sail right over it.
    const open: LevelDef = {
      ...DAILY_055,
      platforms: DAILY_055.platforms.filter((p) => p.id !== 'tc-shed'),
    };
    const over = run(open, part, [360]);
    assert.ok((over.you[360]?.y ?? 999) < 310, 'over the hound at 360');
    assert.equal(over.at['player-died:sentinel'], 372);
  });
});
