import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_FIRE, type InputBitmask } from '../shared/api';
import {
  BLOOM_SNAP_TICKS,
  bloomCycleOpen,
  bloomTrembles,
  ticksUntilBloom,
  type BloomDef,
} from '../shared/blooms';
import { STAGE_119, STAGE_119_SOLUTION } from '../shared/chambers/stage119';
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

/** A floor at y 420; you spawn at x 60 (centre 74). Patched per test. */
const lab = (patch: Partial<LevelDef> = {}): LevelDef => ({
  id: 'bloom-lab',
  dayLabel: 'Lab',
  title: 'Bloom Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 60, y: 382 },
  platforms: [
    { id: 'floor', x: 0, y: 420, width: 960, height: 120, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 940,
    y: 0,
    width: 10,
    height: 10,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  quiver: { stun: 5, resonance: 0 },
  ...patch,
});

/** Steps a sim; returns every event with the step (1-based) it came on. */
const play = (
  sim: SimulationState,
  inputs: InputBitmask[]
): Array<[number, string]> => {
  const out: Array<[number, string]> = [];
  inputs.forEach((inp, i) => {
    if (sim.status !== 'running') return;
    stepSimulation(sim, inp);
    for (const e of sim.events) out.push([i + 1, e]);
  });
  return out;
};

const idle = (n: number): InputBitmask[] => Array(n).fill(0);

/** Runs a scripted runner (no echoes) and replays it, keeping the sim. */
const scripted = (
  level: LevelDef,
  actions: WaypointAction[],
  clones: LevelSolutionScript['clones'] = []
): { sim: SimulationState; events: Array<[number, string]> } => {
  const sol = solveLevelWithScript(level, { clones, finalPlayer: actions });
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner');
  const events = play(sim, sol.winningInputs);
  return { sim, events };
};

const has = (events: Array<[number, string]>, prefix: string): boolean =>
  events.some(([, e]) => e.startsWith(prefix));

const at = (events: Array<[number, string]>, prefix: string): number =>
  events.find(([, e]) => e.startsWith(prefix))?.[0] ?? -1;

void describe('bloom clock', () => {
  const b: BloomDef = { id: 'b', x: 0, y: 0, cycle: 240, phase: 80 };
  void it('opens for half its cycle from its phase, trembling the last 30', () => {
    assert.equal(bloomCycleOpen(b, 79), false);
    assert.equal(bloomCycleOpen(b, 80), true);
    assert.equal(bloomCycleOpen(b, 199), true);
    assert.equal(bloomCycleOpen(b, 200), false);
    assert.equal(bloomCycleOpen(b, 320), true);
    assert.equal(bloomTrembles(b, 169), false);
    assert.equal(bloomTrembles(b, 170), true);
    assert.equal(bloomTrembles(b, 199), true);
    assert.equal(ticksUntilBloom(b, 200, true), 120);
    assert.equal(ticksUntilBloom(b, 100, false), 100);
  });
  void it('openTicks = cycle: always open, never trembles', () => {
    const always: BloomDef = {
      id: 'a',
      x: 0,
      y: 0,
      cycle: 240,
      openTicks: 240,
    };
    for (const t of [0, 119, 239, 240, 1000]) {
      assert.equal(bloomCycleOpen(always, t), true);
      assert.equal(bloomTrembles(always, t), false);
    }
    assert.equal(ticksUntilBloom(always, 5, false), Infinity);
  });
  void it('a shy bloom: 60 open ticks in 360, the last 30 trembling', () => {
    const shy: BloomDef = { id: 's', x: 0, y: 0, cycle: 360, openTicks: 60 };
    assert.equal(bloomCycleOpen(shy, 59), true);
    assert.equal(bloomCycleOpen(shy, 60), false);
    assert.equal(bloomTrembles(shy, 29), false);
    assert.equal(bloomTrembles(shy, 30), true);
  });
});

void describe('bloom platforms', () => {
  void it('open petals are a floor; it drops you when it closes', () => {
    // A bloom over a pit: you stand on its petals from the start.
    const level = lab({
      platforms: [],
      spawn: { x: 466, y: 300 - 38 },
      blooms: [{ id: 'b', x: 480, y: 300, cycle: 240 }],
    });
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    play(sim, idle(60));
    assert.equal(sim.player.groundId, 'bloom-petals-b');
    assert.equal(sim.player.y + 38, 300);
    const ev = play(sim, idle(70));
    // Trembling from tick 90 (step 91 = 31 steps on), shut at tick 120.
    assert.equal(at(ev, 'bloom-tremble:b'), 31);
    assert.equal(at(ev, 'bloom-close:b'), 61);
    // Closed at tick 120 (step 121): you fell (off the bud's tip, the pit).
    assert.ok(sim.player.y + 38 > 300);
    assert.equal(sim.blooms?.b?.open, false);
  });

  void it('an arrow snaps an open bloom shut for 2 s; it then rejoins its cycle', () => {
    // Always open: it reopens 120 ticks after the snap.
    const level = lab({
      blooms: [{ id: 'b', x: 400, y: 380, cycle: 240, openTicks: 240 }],
    });
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    // Your chest is at y 401, under the petals (380–392) but inside the
    // head (380–440): a level shot at the head snaps it.
    const ev = play(sim, [INPUT_FIRE, 0, ...idle(160)]);
    const snap = at(ev, 'bloom-snap:b');
    assert.ok(snap > 0, 'snapped');
    const reopen = at(ev, 'bloom-open:b');
    assert.equal(reopen - snap, BLOOM_SNAP_TICKS + 1);
    // The arrow is caught: no pickup, nothing else hit.
    assert.equal(sim.pickups.length, 0);
    assert.equal(sim.player.bow?.stun, 4);
  });

  void it('a snapped cycling bloom stays shut until its next opening', () => {
    // Open 0–120 of every 240: snapped at ~tick 10, it would reopen at 240.
    const level = lab({
      blooms: [{ id: 'b', x: 400, y: 380, cycle: 240 }],
    });
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    const ev = play(sim, [...idle(4), INPUT_FIRE, 0, ...idle(260)]);
    const snap = at(ev, 'bloom-snap:b');
    assert.ok(snap > 0);
    assert.equal(at(ev, 'bloom-open:b'), 241);
    assert.equal(has(ev, 'bloom-close:b'), false, 'no second close');
  });

  void it('a closed bud catches arrows: nothing behind it is hit', () => {
    // Closed from tick 0 (phase 120): the bullseye behind it stays dark.
    const level = lab({
      blooms: [{ id: 'b', x: 400, y: 380, cycle: 240, phase: 120 }],
      targets: [{ id: 't', x: 600, y: 401, ticks: 240 }],
    });
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    const ev = play(sim, [INPUT_FIRE, 0, ...idle(60)]);
    assert.ok(has(ev, 'bloom-catch:b'));
    assert.equal(has(ev, 'target-lit:t'), false);
    assert.equal(sim.blooms?.b?.open, false);
  });

  void it('a closed bud is a wall you cannot stand on: you slide off its tip', () => {
    // Bud x 380–420, y 300–360 over the floor; you drop onto its tip
    // right of centre and slide east, off it, to the floor.
    const level = lab({
      spawn: { x: 390, y: 150 },
      blooms: [{ id: 'b', x: 400, y: 300, cycle: 240, phase: 120 }],
    });
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    play(sim, idle(90));
    assert.equal(sim.player.y + 38, 420);
    assert.ok(sim.player.x >= 420, `east of the bud (x ${sim.player.x})`);
    // Walking into it from the floor: it stops you like a wall.
    const walker = createInitialSimulation(
      lab({
        spawn: { x: 300, y: 382 },
        blooms: [{ id: 'b', x: 400, y: 380, cycle: 240, phase: 120 }],
      }),
      [],
      'hooded-runner'
    );
    play(walker, Array(60).fill(2));
    assert.equal(walker.player.x + 28, 380);
  });

  void it('holding into the bud does not keep you on its tip', () => {
    const level = lab({
      spawn: { x: 352, y: 150 },
      blooms: [{ id: 'b', x: 400, y: 300, cycle: 240, phase: 120 }],
    });
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    // Fall west of centre while holding right (into the bud).
    play(sim, Array(120).fill(2));
    assert.ok(sim.player.y + 38 > 340, 'not held on the tip');
  });

  void it('a stack on petals splits over the bud when it shuts', () => {
    // Petals at y 380 (head 380–440): echo 1 stands east of centre, echo 2
    // on its head west of centre; you shoot the head from the floor.
    const level = lab({
      blooms: [{ id: 'b', x: 400, y: 380, cycle: 240, openTicks: 240 }],
    });
    const sol = solveLevelWithScript(level, {
      clones: [
        {
          actions: [
            { kind: 'runTo', x: 300 },
            { kind: 'jumpTo', x: 406 },
          ],
        },
        {
          actions: [
            { kind: 'wait', ticks: 60 },
            { kind: 'runTo', x: 300 },
            { kind: 'jumpTo', x: 392 },
          ],
        },
      ],
      finalPlayer: [{ kind: 'wait', ticks: 10 }],
    });
    const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner');
    play(sim, idle(200));
    const [e1, e2] = sim.ghosts;
    assert.ok(e1 && e2);
    assert.equal(e1.y + 38, 380);
    assert.equal(e2.y + 38, 342);
    play(sim, [INPUT_FIRE, 0, ...idle(90)]);
    assert.equal(sim.blooms?.b?.open, false);
    assert.equal(e1.y + 38, 420);
    assert.equal(e2.y + 38, 420);
    assert.ok(e1.x >= 420, `echo 1 east (x ${e1.x})`);
    assert.ok(e2.x + 28 <= 380, `echo 2 west (x ${e2.x})`);
  });

  void it('a crate on the tip slides off; one beside the bud drops straight', () => {
    const level = lab({
      blooms: [{ id: 'b', x: 400, y: 360, cycle: 240, openTicks: 240 }],
      crates: [
        { id: 'mid', x: 384, y: 320, size: 40 },
        { id: 'side', x: 330, y: 320, size: 40 },
      ],
    });
    const sim = createInitialSimulation(level, [], 'hooded-runner');
    play(sim, [INPUT_FIRE, 0, ...idle(80)]);
    const mid = sim.crates.find((c) => c.id === 'mid')!;
    const side = sim.crates.find((c) => c.id === 'side')!;
    assert.equal(mid.y + 40, 420);
    assert.ok(mid.x >= 420, `slid east (x ${mid.x})`);
    assert.equal(side.y + 40, 420);
  });
});

void describe('blooms and other systems', () => {
  void it('a turret sees through open petals but not a closed bud', () => {
    // Turret at (700, 268); you on a shelf at y 144 (centre y 125). The
    // bloom at x 520 sits on the line: petals y 175–187, bud y 175–235.
    const mk = (phase: number): LevelDef =>
      lab({
        spawn: { x: 446, y: 144 - 38 },
        platforms: [
          {
            id: 'floor',
            x: 0,
            y: 420,
            width: 960,
            height: 120,
            style: 'stone',
          },
          {
            id: 'shelf',
            x: 420,
            y: 144,
            width: 100,
            height: 20,
            style: 'ledge',
          },
        ],
        turrets: [{ id: 't', x: 800, y: 268, mount: 'pedestal', range: 400 }],
        blooms: [{ id: 'b', x: 620, y: 175, cycle: 240, phase }],
      });
    const open = createInitialSimulation(mk(0), [], 'hooded-runner');
    const evOpen = play(open, idle(10));
    assert.ok(has(evOpen, 'turret-aim:t:-1'), 'sees you');
    const shut = createInitialSimulation(mk(120), [], 'hooded-runner');
    const evShut = play(shut, idle(10));
    assert.equal(has(evShut, 'turret-aim:t'), false, 'the bud hides you');
  });

  void it('a chain hook clanks off a closed bud and passes an open head', () => {
    const mk = (phase: number): LevelDef =>
      lab({
        spawn: { x: 300, y: 382 },
        chain: { tier: 3, ratchet: true },
        rings: [{ id: 'r', x: 600, y: 401 }],
        blooms: [{ id: 'b', x: 400, y: 380, cycle: 240, phase }],
      });
    const hook: WaypointAction[] = [
      { kind: 'face', dir: 1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'wait', ticks: 30 },
    ];
    const shut = scripted(mk(120), hook);
    assert.ok(has(shut.events, 'chain-clank'));
    assert.equal(has(shut.events, 'chain-hooked'), false);
    // Open: the head under the petals lets it through to the ring.
    const open = scripted(mk(0), hook);
    assert.ok(has(open.events, 'chain-hooked:-1:ring:r'));
  });
});

void describe('stage 119: Night Blooms', () => {
  const sol = solveLevelWithScript(STAGE_119, STAGE_119_SOLUTION);

  void it('the scripted solution clears and needs both echoes', () => {
    assert.ok(sol.escaped, sol.failReason);
    assert.ok(verifyRun(STAGE_119, sol.ghostRuns, sol.winningInputs).escaped);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_119, fewer, sol.winningInputs).escaped,
        false
      );
    }
  });

  void it('nobody dies, the gold is left, and the tower lands as two bodies', () => {
    const sim = createInitialSimulation(
      STAGE_119,
      sol.ghostRuns,
      'hooded-runner'
    );
    const ev = play(sim, sol.winningInputs);
    assert.equal(sim.status, 'escaped');
    assert.ok(
      !ev.some(([, e]) => /clone-(died|shot|shattered|fell)/.test(e)),
      'no echo dies'
    );
    assert.equal(has(ev, 'gold-fragment-collected'), false);
    assert.equal(has(ev, 'turret-aim:t5'), false, 'T5 never sees anyone');
    assert.equal(sim.switchLoad.pG, 2);
  });

  void it('without the B6 snap, T5 shoots you on the shelf', () => {
    // No shot at B6: you go for the key as B6 opens (its natural closing
    // is cover too, so wait it out). Keep the fold.
    const first = STAGE_119_SOLUTION.finalPlayer.findIndex(
      (a) => a.kind === 'fire'
    );
    const noCover = STAGE_119_SOLUTION.finalPlayer.map(
      (a, i): WaypointAction =>
        i === first ? { kind: 'waitForBloom', id: 'b6', until: 'opens' } : a
    );
    const sim = createInitialSimulation(
      STAGE_119,
      sol.ghostRuns,
      'hooded-runner'
    );
    const route = solveLevelWithScript(STAGE_119, {
      clones: STAGE_119_SOLUTION.clones,
      finalPlayer: noCover,
    });
    const ev = play(sim, route.winningInputs);
    assert.ok(has(ev, 'turret-aim:t5:-1'));
    assert.notEqual(sim.status, 'escaped');
  });

  void it('one echo on B5 is no tower: you cannot reach the shelf from it', () => {
    // Echo 1 alone, then you jump from its head toward HL.
    const one = solveLevelWithScript(STAGE_119, {
      clones: [STAGE_119_SOLUTION.clones[0]!],
      finalPlayer: [
        ...STAGE_119_SOLUTION.clones[1]!.actions.slice(0, -1),
        { kind: 'jumpTo', x: 1520 },
        { kind: 'wait', ticks: 40 },
      ],
    });
    const sim = createInitialSimulation(
      STAGE_119,
      one.ghostRuns,
      'hooded-runner'
    );
    const ev = play(sim, one.winningInputs);
    assert.equal(has(ev, 'key-collected'), false);
    assert.ok(sim.player.y + 38 > 144, 'not on HL');
  });

  void it('the gold is reachable from B-shy during its one second', () => {
    // Ride the first wave, hop from B3 onto Bc (left unshot), wait about
    // 2 s for B-shy, hop onto it and up into the alcove.
    const route: WaypointAction[] = [
      ...STAGE_119_SOLUTION.clones[0]!.actions.slice(0, 6),
      { kind: 'jumpTo', x: 700 },
      { kind: 'waitForBloom', id: 'b-shy', until: 'opens', maxTicks: 400 },
      { kind: 'jumpTo', x: 830 },
      { kind: 'jumpTo', x: 920 },
      { kind: 'wait', ticks: 10 },
    ];
    const { events } = scripted(STAGE_119, route);
    assert.ok(has(events, 'gold-fragment-collected'), 'gold taken');
  });
});
