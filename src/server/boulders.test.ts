import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOULDER_SPEED,
  boulderState,
  type BoulderDef,
} from '../shared/boulders';
import { STAGE_113, STAGE_113_SOLUTION } from '../shared/chambers/stage113';
import type { LevelDef, PlatformDef } from '../shared/levels';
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

const stone = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({ id, x, y, width, height, style: 'stone' });

/**
 * A cornice in steps: the start floor (y 260, x 0–600) with boulder b1 on
 * a shelf over it (x 120–200, top 180), the wire tw1 at x 440–480, floor 2
 * (y 300, x 600–1500) with plate p1 (x 1180–1220) and gate g1 (x 1240,
 * retract: open while p1 is held), floor 3 (y 340) beyond, and a perch
 * 100 px over floor 2 (x 860–940, y 200). You spawn at x 60 on the start
 * floor. Each test patches what it needs.
 */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'boulder-lab',
  dayLabel: 'Lab',
  title: 'Boulder Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  width: 1920,
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 60, y: 222 },
  platforms: [
    stone('start', 0, 260, 600, 280),
    stone('shelf', 120, 180, 80, 20),
    stone('floor2', 600, 300, 900, 240),
    {
      ...stone('g1', 1240, 180, 20, 120),
      style: 'bridge',
      controlledBySwitchId: 'p1',
      behavior: 'retract',
    },
    stone('floor3', 1500, 340, 420, 200),
    // A perch 100 px over floor 2: out of a rolling boulder's reach.
    { id: 'perch', x: 860, y: 200, width: 80, height: 10, style: 'ledge' },
  ],
  switches: [
    {
      id: 'p1',
      x: 1180,
      y: 300,
      width: 40,
      color: 'amber',
      label: 'p1',
      wirePoints: [],
    },
  ],
  tripwires: [{ id: 'tw1', x1: 440, x2: 480, y: 250, trapIds: ['b1'] }],
  boulders: [{ id: 'b1', x: 120, y: 100, dir: 1 }],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 3000,
    y: 340,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  ...patch,
});

type Frame = {
  tick: number;
  bx: number;
  by: number;
  mode: string;
  alive: boolean;
  ghosts: string[];
  events: string[];
};

/** Plays a script's final run and records boulder `id` every tick. */
const play = (
  level: LevelDef,
  script: LevelSolutionScript,
  id = 'b1',
  extra = 0
): { frames: Frame[]; sim: SimulationState } => {
  const sol = solveLevelWithScript(level, script);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const frames: Frame[] = [];
  for (const input of [...sol.winningInputs, ...Array<number>(extra).fill(0)]) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
    const b = boulderState(sim, id);
    frames.push({
      tick: sim.tick,
      bx: b?.x ?? NaN,
      by: b?.y ?? NaN,
      mode: b?.mode ?? '',
      alive: sim.player.alive,
      ghosts: sim.ghosts.map((g) => (g.alive ? 'alive' : g.fate)),
      events: [...sim.events],
    });
  }
  return { frames, sim };
};

const has = (frames: Frame[], event: string): boolean =>
  frames.some((f) => f.events.some((e) => e.startsWith(event)));

const tickOf = (frames: Frame[], event: string): number =>
  frames.find((f) => f.events.some((e) => e.startsWith(event)))?.tick ?? -1;

const wait = (ticks: number): WaypointAction => ({ kind: 'wait', ticks });
/** Trip the wire, run to the perch and hop up onto it. */
const toPerch: WaypointAction[] = [
  { kind: 'runTo', x: 900 },
  { kind: 'jump' },
  { kind: 'wait', ticks: 500 },
];
const runTo = (x: number, maxTicks?: number): WaypointAction =>
  maxTicks === undefined
    ? { kind: 'runTo', x }
    : { kind: 'runTo', x, maxTicks };

void describe('rolling boulders', () => {
  void it('a walk through the wire lets it go: it rolls off the shelf, steps down and stops flush at the shut gate', () => {
    const { frames } = play(lab(), { clones: [], finalPlayer: toPerch });
    const released = tickOf(frames, 'boulder-released:b1');
    assert.ok(released > 0);
    assert.ok(has(frames, 'boulder-landed:b1'));
    // 200 px/s on the flat: 10/3 px a tick.
    const flat = frames.filter(
      (f) =>
        f.mode === 'rolling' && f.by === 300 - 80 && f.bx > 700 && f.bx < 1000
    );
    assert.ok(flat.length > 30);
    for (let i = 1; i < flat.length; i += 1) {
      const step = flat[i]!.bx - flat[i - 1]!.bx;
      assert.ok(Math.abs(step - BOULDER_SPEED / 60) < 1e-6, `step ${step}`);
    }
    // It stops flush against g1 (x 1240): its left edge at 1160, exactly.
    assert.ok(has(frames, 'boulder-stopped:b1:gate:g1'));
    const last = frames[frames.length - 1]!;
    assert.equal(last.bx, 1160);
    assert.equal(last.by, 220);
    assert.equal(last.mode, 'stopped');
    // It passed under you on the perch.
    assert.equal(last.alive, true);
  });

  void it('jumping the wire leaves it on its shelf', () => {
    const { frames } = play(lab(), {
      clones: [],
      finalPlayer: [
        runTo(400),
        { kind: 'jumpTo', x: 560 },
        runTo(900),
        wait(120),
      ],
    });
    assert.ok(!has(frames, 'boulder-released'));
    assert.ok(!has(frames, 'tripwire:tw1'));
    assert.equal(frames[frames.length - 1]!.mode, 'rest');
  });

  void it('crushes the runner it catches (player-died:boulder) and an echo alike', () => {
    const level = lab();
    // You trip the wire and stand still on floor 2.
    const { frames, sim } = play(level, {
      clones: [],
      finalPlayer: [runTo(700), wait(300)],
    });
    assert.ok(has(frames, 'player-died:boulder'));
    assert.equal(sim.failCause, 'boulder');
    // An echo that trips it and waits on floor 2 is shattered.
    const echo = play(level, {
      clones: [{ actions: [runTo(700), wait(300)] }],
      finalPlayer: [wait(400)],
    });
    assert.ok(has(echo.frames, 'clone-crushed:0:b1'));
    assert.equal(echo.frames[echo.frames.length - 1]!.ghosts[0], 'shattered');
  });

  void it('rolls over a 38 px pit and the body in it; a 100 px perch is safe', () => {
    const level = lab({
      platforms: [
        stone('start', 0, 260, 300, 280),
        stone('pit-floor', 300, 298, 40, 242),
        stone('start-b', 340, 260, 260, 280),
        stone('shelf', 120, 180, 80, 20),
        stone('floor2', 600, 300, 900, 240),
        { id: 'perch', x: 860, y: 200, width: 140, height: 10, style: 'ledge' },
        stone('floor3', 1500, 340, 420, 200),
      ],
      switches: [],
    });
    const { frames } = play(level, {
      clones: [
        // Echo 1 drops into the pit (centre 320) and stays.
        { actions: [runTo(320), wait(500)] },
        // Echo 2 jumps the wire and up onto the perch.
        {
          actions: [
            runTo(400),
            { kind: 'jumpTo', x: 560 },
            runTo(970),
            { kind: 'jump' },
            wait(400),
          ],
        },
      ],
      // You trip the wire late and hop onto the perch too.
      finalPlayer: [wait(200), runTo(880), { kind: 'jump' }, wait(400)],
    });
    assert.ok(has(frames, 'boulder-released:b1'));
    assert.ok(!has(frames, 'clone-crushed'));
    // It went over the pit (didn't stop there) and on east.
    const last = frames[frames.length - 1]!;
    assert.ok(last.bx > 1100, `bx ${last.bx}`);
    assert.deepEqual(last.ghosts, ['alive', 'alive']);
    assert.equal(last.alive, true);
  });

  void it('statues, stalled echoes, iron crates and a stopped boulder stop it; wood is crushed', () => {
    // A wooden crate at x 1000 on floor 2, an iron one at 1100 beyond it.
    const crates = lab({
      crates: [
        { id: 'w', x: 1000, y: 260, size: 40 },
        { id: 'ic', x: 1100, y: 260, size: 40, material: 'iron' },
      ],
    });
    const c = play(crates, { clones: [], finalPlayer: toPerch });
    assert.ok(has(c.frames, 'boulder-crushed-crate:w:b1'));
    assert.ok(has(c.frames, 'boulder-stopped:b1:crate:ic'));
    assert.equal(c.frames[c.frames.length - 1]!.bx, 1020);

    // A statue: echo 1 jumps the wire and walks into spikes on floor 2.
    const statue = lab({
      spikes: [{ id: 'sp', x: 1040, y: 300, width: 40, orientation: 'up' }],
    });
    const s = play(statue, {
      clones: [
        {
          actions: [
            runTo(400),
            { kind: 'jumpTo', x: 560 },
            runTo(1060),
            wait(20),
          ],
        },
      ],
      finalPlayer: [wait(60), ...toPerch],
    });
    assert.ok(has(s.frames, 'clone-petrified:0'), 'petrified');
    assert.ok(has(s.frames, 'boulder-stopped:b1:statue:0'), 'statue');

    // A stalled echo, mid-air: echo 1 hops in a static stall field.
    const stall = lab({
      corruption: true,
      riftFields: [
        {
          id: 'rf',
          rect: { x: 1000, y: 140, w: 80, h: 160 },
          strain: 'stall',
          mode: 'static',
          nodeAt: { x: 1400, y: 120 },
        },
      ],
    });
    const st = play(stall, {
      clones: [
        {
          actions: [
            runTo(400),
            { kind: 'jumpTo', x: 560 },
            runTo(1040),
            wait(40),
            { kind: 'jump' },
            wait(60),
          ],
        },
      ],
      finalPlayer: [wait(60), ...toPerch],
    });
    assert.ok(has(st.frames, 'clone-fractured:0:stall'), 'stalled');
    assert.ok(has(st.frames, 'boulder-stopped:b1:stall:0'), 'stall stop');
    assert.ok(!has(st.frames, 'clone-crushed'));

    // A second boulder stops against the first, which stopped at g1.
    const two = lab({
      platforms: [...lab().platforms, stone('shelf2', 300, 80, 80, 20)],
      boulders: [
        { id: 'b1', x: 120, y: 100, dir: 1 },
        { id: 'b2', x: 300, y: 0, dir: 1, trigger: { tick: 400 } },
      ],
    });
    const t = play(two, { clones: [], finalPlayer: toPerch }, 'b2');
    assert.ok(has(t.frames, 'boulder-stopped:b2:boulder:b1'));
    assert.equal(t.frames[t.frames.length - 1]!.bx, 1080);
  });

  void it('climbs a step under 40 px and stops at one of 40 px', () => {
    const low = lab({
      platforms: [...lab().platforms, stone('kerb', 800, 270, 100, 30)],
      tripwires: [],
      boulders: [{ id: 'b1', x: 640, y: 220, dir: 1, trigger: { tick: 1 } }],
    });
    const a = play(low, { clones: [], finalPlayer: [wait(200)] });
    assert.ok(has(a.frames, 'boulder-climbed:b1'));
    assert.ok(!has(a.frames, 'boulder-stopped:b1:wall:kerb'));
    const high = lab({
      platforms: [...lab().platforms, stone('kerb', 800, 260, 100, 40)],
      tripwires: [],
      boulders: [{ id: 'b1', x: 640, y: 220, dir: 1, trigger: { tick: 1 } }],
    });
    const b = play(high, { clones: [], finalPlayer: [wait(200)] });
    assert.ok(has(b.frames, 'boulder-stopped:b1:wall:kerb'));
    assert.equal(b.frames[b.frames.length - 1]!.bx, 720);
  });

  void it('clock, plate and segment triggers', () => {
    // {tick: 30}: released on tick 30 of segment 0.
    const clock = lab({
      tripwires: [],
      boulders: [{ id: 'b1', x: 120, y: 100, dir: 1, trigger: { tick: 30 } }],
    });
    const c = play(clock, { clones: [], finalPlayer: [wait(60)] });
    assert.equal(tickOf(c.frames, 'boulder-released:b1'), 31);

    // A plate's rising edge.
    const plate = lab({
      tripwires: [],
      boulders: [{ id: 'b1', x: 120, y: 100, dir: 1, trigger: 'p0' }],
      switches: [
        {
          id: 'p0',
          x: 300,
          y: 260,
          width: 40,
          color: 'cyan',
          label: '',
          wirePoints: [],
        },
      ],
    });
    const p = play(plate, {
      clones: [],
      finalPlayer: [wait(20), runTo(320), wait(5)],
    });
    assert.ok(tickOf(p.frames, 'boulder-released:b1') > 20);

    // Segment gating: a boulder live only in segment 1 never goes in 0.
    const seg = (segment: number, bd: Partial<BoulderDef>): LevelDef =>
      lab({
        segments: [
          {
            id: 's0',
            spawn: { x: 60, y: 222 },
            maxClones: 2,
            beacon: { x: 1880, y: 340 },
          },
          { id: 's1', spawn: { x: 60, y: 222 }, maxClones: 2 },
        ],
        boulders: [{ id: 'b1', x: 120, y: 100, dir: 1, segment, ...bd }],
      });
    const s0 = createInitialSimulation(
      seg(1, { trigger: { segmentTick: 5 } }),
      [],
      'hooded-runner',
      { segment: 0 }
    );
    for (let i = 0; i < 30; i += 1) stepSimulation(s0, 0);
    assert.equal(boulderState(s0, 'b1')!.mode, 'rest');
    const s1 = createInitialSimulation(
      seg(1, { trigger: { segmentTick: 5 } }),
      [],
      'hooded-runner',
      { segment: 1 }
    );
    for (let i = 0; i < 30; i += 1) stepSimulation(s1, 0);
    assert.equal(boulderState(s1, 'b1')!.mode, 'rolling');
    // {tick} is the run's clock: segment 0 only.
    const t1 = createInitialSimulation(
      seg(1, { segment: undefined, trigger: { tick: 5 } }),
      [],
      'hooded-runner',
      { segment: 1 }
    );
    for (let i = 0; i < 30; i += 1) stepSimulation(t1, 0);
    assert.equal(boulderState(t1, 'b1')!.mode, 'rest');
  });

  void it('bridges a 40 px gap and falls into an 80 px one', () => {
    const gap = (w: number): LevelDef =>
      lab({
        platforms: [
          stone('start', 0, 260, 600, 280),
          stone('shelf', 120, 180, 80, 20),
          stone('floor2a', 600, 300, 400, 240),
          stone('floor2b', 1000 + w, 300, 500 - w, 240),
          stone('floor3', 1500, 340, 420, 200),
          {
            id: 'perch',
            x: 860,
            y: 200,
            width: 80,
            height: 10,
            style: 'ledge',
          },
        ],
        switches: [],
      });
    const a = play(gap(40), { clones: [], finalPlayer: toPerch });
    assert.ok(a.frames[a.frames.length - 1]!.bx > 1100);
    const b = play(gap(80), { clones: [], finalPlayer: toPerch });
    const last = b.frames[b.frames.length - 1]!;
    assert.ok(last.by > 300, `fell: by ${last.by}`);
  });

  void it('recording matches replay: an echo that trips the wire is crushed on the same tick it crushed you', () => {
    const level = lab();
    // Recorded: you trip the wire and wait at the shut gate (crushed).
    const script: LevelSolutionScript = {
      clones: [{ actions: [runTo(1100), wait(300)] }],
      finalPlayer: [wait(400)],
    };
    const sol = solveLevelWithScript(level, script);
    const rec = createInitialSimulation(level, []);
    let recSteps = 0;
    let recReleased = -1;
    for (const input of sol.ghostRuns[0]!.inputs) {
      if (rec.status !== 'running') break;
      stepSimulation(rec, input);
      recSteps += 1;
      if (rec.events.includes('boulder-released:b1')) recReleased = recSteps;
    }
    assert.equal(rec.failCause, 'boulder');
    // Replayed: the echo does it again, step for step.
    const rep = createInitialSimulation(level, sol.ghostRuns);
    let steps = 0;
    let released = -1;
    let crushed = -1;
    while (rep.status === 'running' && steps < 600) {
      stepSimulation(rep, 0);
      steps += 1;
      if (rep.events.includes('boulder-released:b1')) released = steps;
      if (rep.events.includes('clone-crushed:0:b1')) crushed = steps;
    }
    assert.equal(released, recReleased);
    assert.equal(crushed, recSteps);
    assert.equal(rep.ghosts[0]!.fate, 'shattered');
    assert.equal(
      verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped,
      false
    );
  });
});

/** One segment of stage 113 solved from its own script. */
const seg113 = (
  segment: number,
  clones: WaypointAction[][],
  finalPlayer: WaypointAction[]
): { escaped: boolean; gold: boolean; events: string[] } => {
  const sol = solveLevelWithScript(
    STAGE_113,
    { clones: clones.map((actions) => ({ actions })), finalPlayer },
    segment
  );
  const sim = createInitialSimulation(
    STAGE_113,
    sol.ghostRuns,
    'hooded-runner',
    {
      segment,
    }
  );
  const events: string[] = [];
  for (const input of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, input);
    events.push(...sim.events);
  }
  const v = verifyRun(STAGE_113, sol.ghostRuns, sol.winningInputs, { segment });
  return { escaped: v.escaped, gold: Boolean(v.goldFragmentCollected), events };
};

const part = (i: number) => STAGE_113_SOLUTION.segments![i]!;
const actionsOf = (i: number): WaypointAction[][] =>
  part(i).clones.map((c) => c.actions);

void describe('stage 113 · Avalanche Run', () => {
  void it('each segment clears with its one echo, which never dies, and fails without it', () => {
    for (let i = 0; i < 3; i += 1) {
      const run = seg113(i, actionsOf(i), part(i).finalPlayer);
      assert.ok(run.escaped, `segment ${i}`);
      assert.ok(
        !run.events.some(
          (e) =>
            e.startsWith('clone-crushed') ||
            e.startsWith('clone-petrified') ||
            e.startsWith('clone-shot') ||
            e.startsWith('player-died')
        ),
        `segment ${i}: no deaths`
      );
      assert.ok(!run.gold, `segment ${i}: gold is off the main path`);
      assert.ok(
        !seg113(i, [], part(i).finalPlayer).escaped,
        `segment ${i} solo`
      );
    }
  });

  void it('stops each boulder a different way: the shut gate, the frozen echo, the iron crate', () => {
    assert.ok(
      seg113(0, actionsOf(0), part(0).finalPlayer).events.includes(
        'boulder-stopped:b1:gate:ar-g1'
      )
    );
    const icefall = seg113(1, actionsOf(1), part(1).finalPlayer).events;
    assert.ok(icefall.includes('clone-fractured:0:stall'));
    assert.ok(icefall.includes('boulder-stopped:b2:stall:0'));
    assert.ok(
      seg113(2, actionsOf(2), part(2).finalPlayer).events.includes(
        'boulder-stopped:b3:crate:ic3'
      )
    );
  });

  void it('the warden’s clock lets a boulder go when nobody walks its wire', () => {
    const r = seg113(0, actionsOf(0), [wait(200)]);
    assert.ok(r.events.includes('boulder-released:b1'));
    assert.ok(!r.events.includes('tripwire:tw1'));
  });

  void it('IC3 reeled onto pG3 doesn’t open G3 (bodies only), and hiding behind B3 costs the gate', () => {
    const reel: WaypointAction[] = [
      runTo(4710, 600),
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'chain', action: 'reel', ticks: 20 },
      { kind: 'chain', action: 'release' },
      runTo(4890),
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 60 },
      { kind: 'chain', action: 'release' },
    ];
    // (You switch it on yourself as you walk over it; the crate never does.)
    const solo = seg113(2, [], [...reel, wait(30)]);
    const pg3 = solo.events.filter((e) => e.endsWith(':pg3'));
    assert.equal(pg3[pg3.length - 1], 'switch-off:pg3');
    assert.ok(solo.events.includes('boulder-stopped:b3:crate:ic3'));
    const hide = seg113(2, actionsOf(2), [
      runTo(3600),
      wait(150),
      ...part(2).finalPlayer.slice(-6),
    ]);
    assert.ok(hide.events.some((e) => e.startsWith('clone-crushed:0:b3')));
    assert.ok(!hide.escaped);
  });

  void it('gold: up the stopped boulder, IC3’s empty shelf and onto the gold ledge', () => {
    const fin = part(2).finalPlayer;
    const run = seg113(2, actionsOf(2), [
      ...fin.slice(0, 5),
      { kind: 'waitForBoulder', id: 'b3', until: 'stopped' },
      { kind: 'jumpTo', x: 4635 },
      { kind: 'jumpTo', x: 4580 },
      { kind: 'jumpTo', x: 4530 },
      wait(4),
      runTo(4585),
      runTo(4645),
      runTo(4700),
      ...fin.slice(5),
    ]);
    assert.ok(run.gold);
    assert.ok(run.escaped);
  });
});
