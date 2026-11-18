import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  type GhostRun,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  type InputBitmask,
} from '../shared/api';
import type { ChainState } from '../shared/chain';
import { STAGE_110, STAGE_110_SOLUTION } from '../shared/chambers/stage110';
import { gloomFlag } from '../shared/gloom';
import {
  SHEPHERD_DARK_FLAG,
  shepherdBar,
  shepherdBeamBand,
  shepherdBindHolds,
  shepherdSealCount,
  shepherdSealsIntact,
} from '../shared/lanternShepherd';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 110 · The Lantern Shepherd', () => {
  const level = STAGE_110;
  const parts = STAGE_110_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner script, then replays it. */
  const play = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    lvl: LevelDef = level
  ): {
    sim: SimulationState;
    events: string[];
    escaped: boolean;
    ghostRuns: GhostRun[];
    inputs: InputBitmask[];
  } => {
    const sol = solveLevelWithScript(lvl, { clones, finalPlayer }, segment);
    const sim = createInitialSimulation(lvl, sol.ghostRuns, 'hooded-runner', {
      segment,
    });
    const events: string[] = [];
    for (const input of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${sim.tick}:${e}`));
    }
    return {
      sim,
      events,
      escaped: sol.escaped,
      ghostRuns: sol.ghostRuns,
      inputs: sol.winningInputs,
    };
  };
  const body = (e: string): string => e.split(':').slice(1).join(':');
  const has = (events: string[], prefix: string): boolean =>
    events.some((e) => body(e).startsWith(prefix));
  const firstAt = (events: string[], prefix: string): number => {
    const hit = events.find((e) => body(e).startsWith(prefix));
    return hit ? Number(hit.split(':')[0]) : -1;
  };
  /** Steps a sim with raw inputs, collecting events. */
  const feed = (
    sim: SimulationState,
    inputs: InputBitmask[],
    events: string[]
  ): void => {
    for (const input of inputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${sim.tick}:${e}`));
    }
  };
  /** Over blocker-W and under the pillar, into the west band. */
  const intoBand = (x: number): WaypointAction[] => [
    { kind: 'runTo', x: 500 },
    { kind: 'jumpTo', x: 700 },
    { kind: 'runTo', x },
  ];

  void it('clears all three phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(level, STAGE_110_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const segs = sol.segments ?? [];
    assert.equal(segs.length, 3);
    assert.equal(verifySegmentedRun(level, segs).escaped, true);
    segs.forEach((seg, s) => {
      seg.ghostRuns.forEach((_, drop) => {
        const fewer = seg.ghostRuns.filter((__, i) => i !== drop);
        const v = verifyRun(level, fewer, seg.winningInputs, { segment: s });
        assert.equal(
          v.escaped,
          false,
          `phase ${s + 1} without echo ${drop + 1}`
        );
      });
    });
    assert.equal(shepherdSealCount(level), 9);
  });

  void it('no echo dies in the solution; P3 turns echo 1 Feral on purpose', () => {
    const deaths = /^(clone-died|clone-shot|clone-shattered|player-died)/;
    for (let s = 0; s < 3; s += 1) {
      const { events, escaped } = play(s, clonesOf(s), runnerOf(s));
      assert.equal(escaped, true, `phase ${s + 1}`);
      assert.ok(!events.some((e) => deaths.test(body(e))), `phase ${s + 1}`);
      if (s === 2) assert.ok(has(events, 'clone-fractured:0:feral'));
      else assert.ok(!has(events, 'clone-fractured'), `phase ${s + 1}`);
    }
  });

  void it('the beam takes the runner like an echo: recording matches replay', () => {
    // You stand in the west band (P1, 0–240): taken after 45 ticks.
    const taken = play(0, [], [...intoBand(900), { kind: 'wait', ticks: 120 }]);
    assert.equal(taken.sim.status, 'failed');
    assert.equal(taken.sim.failCause, 'shepherd');
    const at = firstAt(taken.events, 'shepherd-took:-1');
    assert.ok(at > 0 && at < 240);
    // The failed tick isn't counted: the attempt's last input is `at + 1`.
    assert.equal(taken.inputs.length, at + 1);
    // That attempt, as echo 1, turns Feral on the same tick.
    const echo = play(
      0,
      [{ actions: [...intoBand(900), { kind: 'wait', ticks: 120 }] }],
      [{ kind: 'wait', ticks: 260 }]
    );
    assert.equal(echo.ghostRuns[0]?.inputs.length, at + 1);
    assert.equal(firstAt(echo.events, 'clone-fractured:0:feral'), at + 1);
  });

  void it('the pillar shades the west and the band ends at blockers; the perch is over it', () => {
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    stepSimulation(sim, INPUT_NONE);
    const west = shepherdBeamBand(sim);
    assert.ok(west);
    assert.equal(west.x, 780); // the pillar's east face
    assert.equal(west.y, 340);
    assert.equal(west.h, 80);
    // On the perch (feet 340) a body is above the band: never exposed.
    const perch = play(
      1,
      [],
      [
        { kind: 'runTo', x: 500 },
        { kind: 'jumpTo', x: 655 },
        { kind: 'wait', ticks: 200 },
      ]
    );
    assert.ok(!has(perch.events, 'shepherd-took'));
    // East (P1 240–480) the band stops at blocker-E.
    for (let t = 0; t < 270; t += 1) stepSimulation(sim, INPUT_NONE);
    const east = shepherdBeamBand(sim);
    assert.ok(east);
    assert.equal(east.x, 1130);
    assert.equal(east.x + east.w, 1300);
  });

  void it('a Stun in the raised lantern brings Darkness and the gloom; elsewhere it snaps', () => {
    const { events, sim } = play(0, clonesOf(0), runnerOf(0));
    const out = firstAt(events, 'shepherd-lantern-out:0');
    assert.ok(out > firstAt(events, 'shepherd-kindle'));
    assert.ok(has(events, 'shepherd-seal:darkness:0:1'));
    assert.equal(sim.status, 'escaped');
    // A Stun at the held lantern outside the Kindle snaps on the iron.
    const early = play(
      0,
      [],
      [
        { kind: 'runTo', x: 500 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'runTo', x: 1000 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
      ]
    );
    assert.ok(!has(early.events, 'shepherd-lantern-out'));
  });

  void it('in Darkness he walks to the lit crystal at 90 px/s and his antlers take the hook', () => {
    const { events } = play(0, clonesOf(0), runnerOf(0));
    const lit = firstAt(events, 'lantern-lit:C1');
    const arrive = firstAt(events, 'shepherd-arrive:');
    assert.ok(lit > 0 && arrive > lit);
    assert.ok(Math.abs(arrive - lit - 200 / 1.5) <= 2);
    assert.ok(has(events, 'chain-hooked:-1:shackle:shepherd-antler-front'));
    assert.ok(has(events, 'shepherd-bound:-1'));
  });

  void it('an unkept knot is wrenched off; the keeper can’t Stun the skull from the post', () => {
    const runner = runnerOf(0).slice(0, -1);
    // Tie, then walk off to shoot him from the east: wrenched.
    const leave = play(
      0,
      [clonesOf(0)[0]!],
      [...runner, { kind: 'runTo', x: 1081 }, { kind: 'wait', ticks: 30 }]
    );
    // (echo 1 Stuns the skull anyway in the solution; check order.)
    const wrench = firstAt(leave.events, 'shepherd-wrench:');
    const tied = firstAt(leave.events, 'shepherd-bound:');
    assert.ok(tied > 0);
    assert.ok(wrench > tied && wrench - tied <= 12, `wrench ${wrench}`);
    // Solo: tie, keep the knot, fire 45° at the skull: it faces away.
    const solo = play(
      0,
      [],
      [
        { kind: 'waitUntil', tick: 73 },
        ...intoBand(949),
        { kind: 'face', dir: 1 },
        { kind: 'waitForShepherd', until: 'kindle', maxTicks: 200 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 799 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 739 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForShepherd', until: 'arrived', maxTicks: 400 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 10 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ]
    );
    assert.ok(has(solo.events, 'shepherd-bound:-1'));
    assert.ok(has(solo.events, 'shepherd-snap:hood:-1'));
    assert.equal(solo.escaped, false);
  });

  void it('P2: both antlers, each at its own post; a keeper hopping for the tip loses the knot', () => {
    const c = (id: number, post: string): ChainState =>
      ({ id, tie: { kind: 'post', id: post, x: 0, y: 0 } }) as ChainState;
    const ok = new Map<string, ChainState[]>([
      ['shepherd-antler-front', [c(1, 'mooring-post')]],
      ['shepherd-antler-rear', [c(2, 'mooring-post')]],
    ]);
    assert.equal(shepherdBindHolds(ok, 2), false);
    ok.set('shepherd-antler-rear', [c(2, 'east-post')]);
    assert.equal(shepherdBindHolds(ok, 2), true);
    assert.equal(shepherdBindHolds(new Map([...ok].slice(0, 1)), 2), false);
    // The solution's bind, then you (the front keeper) hop and loose level
    // west at the tip crystal from the post: the knot is wrenched first.
    const { ghostRuns, inputs } = play(1, clonesOf(1), runnerOf(1));
    // Echo 1 (the perch) never shoots here: the flare can only be yours.
    const sim = createInitialSimulation(
      level,
      [
        { ...ghostRuns[0]!, inputs: ghostRuns[0]!.inputs.slice(0, 200) },
        ghostRuns[1]!,
      ],
      'hooded-runner',
      { segment: 1 }
    );
    const events: string[] = [];
    let k = 0;
    while (sim.status === 'running' && sim.shepherd?.mode !== 'bound') {
      feed(sim, [inputs[k] ?? INPUT_NONE], events);
      k += 1;
    }
    assert.equal(sim.shepherd?.mode, 'bound');
    // Under the pillar a hop bonks at 26 px; from the post's west side
    // (hand 18 px from the knot) it clears, and the knot goes unkept.
    const hop: InputBitmask[] = [
      ...Array<InputBitmask>(5).fill(INPUT_LEFT),
      INPUT_NONE,
      INPUT_NONE,
      ...Array<InputBitmask>(10).fill(INPUT_JUMP),
      INPUT_FIRE | INPUT_JUMP,
      ...Array<InputBitmask>(40).fill(INPUT_NONE),
    ];
    feed(sim, hop, events);
    assert.ok(has(events, 'shepherd-wrench:'));
    assert.ok(!has(events, 'shepherd-flare'));
  });

  void it('P3: in his Darkness a feral senses only what is near or lit; he walks to it', () => {
    const { events, sim } = play(2, clonesOf(2), runnerOf(2));
    const dark = firstAt(events, 'shepherd-lantern-out');
    assert.ok(dark > 0);
    assert.ok(has(events, 'shepherd-seek:893'));
    assert.ok(has(events, 'shepherd-seal:resonance:-1:3'));
    assert.ok(has(events, 'clone-purified:0'));
    assert.equal(sim.status, 'escaped');
    // Between its last stun and the bind the feral holds still in the dark.
    const bound = firstAt(events, 'shepherd-bound:');
    assert.ok(bound > dark);
    assert.ok(!has(events, 'feral-spread'));
  });

  void it('the Herd Call: a loose feral charges the spot its quarry stood on', () => {
    // Echo 1 turns Feral in the band; you stand west of the pillar.
    const { events, sim } = play(
      2,
      [clonesOf(2)[0]!],
      [
        { kind: 'runTo', x: 500 },
        { kind: 'jumpTo', x: 600, holdJumpTicks: 5 },
        { kind: 'waitUntil', tick: 296 },
        { kind: 'runTo', x: 300 },
        { kind: 'wait', ticks: 60 },
      ]
    );
    const call = firstAt(events, 'shepherd-herd-call:0');
    assert.equal(call, 301);
    assert.equal(firstAt(events, 'shepherd-herd-charge:1'), 346);
    assert.ok(sim.ghosts[0]?.strain === 'feral');
  });

  void it('the boss bar: nine pips, Darkness, Bound and the gloom flag', () => {
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    stepSimulation(sim, INPUT_NONE);
    assert.equal(shepherdSealsIntact(sim).length, 9);
    assert.match(shepherdBar(sim).status, /Lamplight · The beam swings/);
    const { ghostRuns, inputs } = play(0, clonesOf(0), runnerOf(0));
    const replay = createInitialSimulation(level, ghostRuns, 'hooded-runner', {
      segment: 0,
    });
    let sawDark = false;
    let sawBound = false;
    for (const input of inputs) {
      if (replay.status !== 'running') break;
      stepSimulation(replay, input);
      const bar = shepherdBar(replay).status;
      if (/Darkness/.test(bar)) {
        sawDark = true;
        assert.equal(gloomFlag(replay, SHEPHERD_DARK_FLAG), true);
      }
      if (/Bound/.test(bar)) sawBound = true;
    }
    assert.ok(sawDark && sawBound);
    assert.deepEqual(shepherdSealsIntact(replay).slice(0, 3), [
      false,
      false,
      false,
    ]);
  });
});
