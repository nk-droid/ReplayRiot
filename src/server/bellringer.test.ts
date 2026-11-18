import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_NONE, INPUT_RIGHT } from '../shared/api';
import {
  BELL_CLAPPER,
  BELL_CROWN,
  bellringerBar,
  bellringerSealCount,
  bellringerSealsIntact,
} from '../shared/bellringer';
import { BELLRINGER_OF_REVERSAL } from '../shared/bosses';
import { STAGE_102, STAGE_102_SOLUTION } from '../shared/chambers/stage102';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 102 · The Bellringer of Reversal', () => {
  const level = STAGE_102;
  const power = BELLRINGER_OF_REVERSAL.power;
  const parts = STAGE_102_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner script, then replays it. */
  const play = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    onTick: (sim: SimulationState) => void = () => {}
  ): { sim: SimulationState; events: string[]; escaped: boolean } => {
    const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
    const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
      segment,
    });
    const events: string[] = [];
    for (const input of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${sim.tick}:${e}`));
      onTick(sim);
    }
    return { sim, events, escaped: sol.escaped };
  };
  const body = (e: string): string => e.split(':').slice(1).join(':');
  const has = (events: string[], prefix: string): boolean =>
    events.some((e) => body(e).startsWith(prefix));
  const firstAt = (events: string[], prefix: string): number => {
    const hit = events.find((e) => body(e).startsWith(prefix));
    return hit ? Number(hit.split(':')[0]) : -1;
  };
  const crownTier: WaypointAction[] = [
    { kind: 'runTo', x: 390 },
    { kind: 'jumpTo', x: 440 },
    { kind: 'jumpTo', x: 520 },
    { kind: 'jumpTo', x: 600 },
    { kind: 'runTo', x: 776 },
    {
      kind: 'waitForShackle',
      id: BELL_CROWN,
      until: 'hookable',
      maxTicks: 400,
    },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
  ];
  const clapperTier: WaypointAction[] = [
    { kind: 'runTo', x: 778 },
    {
      kind: 'waitForShackle',
      id: BELL_CLAPPER,
      until: 'hookable',
      maxTicks: 400,
    },
    { kind: 'face', dir: 1 },
    { kind: 'chain', action: 'fire', up: true },
    { kind: 'chain', action: 'tie' },
  ];

  void it('clears all three phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(level, STAGE_102_SOLUTION);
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
    assert.equal(bellringerSealCount(level), 9);
  });

  void it('no echo dies, snags or corrupts in the intended solution', () => {
    for (let s = 0; s < 3; s += 1) {
      const { events, escaped } = play(s, clonesOf(s), runnerOf(s));
      assert.equal(escaped, true);
      for (const bad of ['clone-shot', 'clone-died', 'clone-shattered']) {
        assert.equal(has(events, bad), false, `phase ${s + 1}: ${bad}`);
      }
      assert.equal(has(events, 'clone-fractured'), false, `phase ${s + 1}`);
      assert.equal(has(events, 'snag-drift'), false, `phase ${s + 1}`);
    }
  });

  void it('Turnabout swaps Left and Right for you after the peal (raw keys)', () => {
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    const xs: number[] = [];
    for (let t = 0; t < 160; t += 1) {
      stepSimulation(sim, INPUT_RIGHT);
      xs.push(sim.player.x);
    }
    assert.equal(sim.bellringer?.turnabout, true);
    // Holding Right walks east until the peal, then west.
    assert.ok(xs[110]! > xs[60]!);
    assert.ok(xs[159]! < xs[130]!);
  });

  void it('an echo recorded under Turnabout replays exactly (recording = replay)', () => {
    const sol = solveLevelWithScript(
      level,
      { clones: clonesOf(0), finalPlayer: runnerOf(0) },
      0
    );
    const run = sol.ghostRuns[0]!;
    // Its recording, played as the live runner.
    const rec = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    const recPath: string[] = [];
    for (const input of run.inputs) {
      stepSimulation(rec, input);
      recPath.push(`${rec.player.x.toFixed(2)},${rec.player.y.toFixed(2)}`);
    }
    // The same inputs replayed as echo 1 (no runner input).
    const rep = createInitialSimulation(level, [run], 'hooded-runner', {
      segment: 0,
    });
    const repPath: string[] = [];
    for (let t = 0; t < run.inputs.length; t += 1) {
      stepSimulation(rep, INPUT_NONE);
      const g = rep.ghosts[0]!;
      repPath.push(`${g.x.toFixed(2)},${g.y.toFixed(2)}`);
    }
    assert.deepEqual(repPath, recPath);
  });

  void it('a lone tie strains red and snaps 60 ticks after the ring, and the reversal applies', () => {
    // P1 with the crown tied alone: ring 1 (360) is unhushed: Counterlever.
    const { events, sim } = play(
      0,
      [],
      [...crownTier, { kind: 'wait', ticks: 150 }]
    );
    const ring = firstAt(events, 'bellringer-ring:1:counterlever');
    assert.equal(ring, 361);
    assert.ok(has(events, 'bellringer-lone:-1'));
    assert.equal(firstAt(events, 'chain-break:'), ring + 60);
    assert.equal(sim.levers['lever-E']?.state, 'left');
    assert.equal(has(events, 'bellringer-hush'), false);
  });

  void it('a Hush: both tied at the strike, no reversal, seal, chains hold 120', () => {
    const { events, sim } = play(
      0,
      [{ actions: crownTier }],
      [...clapperTier, { kind: 'wait', ticks: 140 }]
    );
    const hush = firstAt(events, 'bellringer-hush');
    assert.equal(hush, 361);
    assert.ok(has(events, 'bellringer-seal:hush:-1:1'));
    assert.equal(sim.levers['lever-E']?.state, 'right');
    assert.equal(firstAt(events, 'bellringer-hush-snap'), hush + 120);
    assert.equal(sim.bellringer?.sealsBroken, 1);
  });

  void it('Upfall: an untied crate falls up off pG and the cage drops; a tied one stays', () => {
    const loose = play(1, [], [{ kind: 'wait', ticks: 200 }]);
    const crate = loose.sim.crates.find((c) => c.id === 'br-crate')!;
    assert.equal(crate.y, 0);
    assert.ok(has(loose.events, 'switch-off:pG'));
    assert.equal(loose.sim.activeSwitches['pG'], false);
    const tied = play(1, [clonesOf(1)[0]!], [{ kind: 'wait', ticks: 200 }]);
    const kept = tied.sim.crates.find((c) => c.id === 'br-crate')!;
    assert.equal(kept.y, 680);
    assert.equal(tied.sim.activeSwitches['pG'], true);
    assert.equal(tied.sim.bellringer?.upfall, true);
  });

  void it('P2 without the crate keeper: the cage blocks the clapper, no Hush', () => {
    const { events, escaped } = play(
      1,
      [{ actions: crownTier }],
      [...clapperTier, { kind: 'wait', ticks: 120 }]
    );
    assert.equal(escaped, false);
    assert.equal(has(events, 'chain-hooked:-1:shackle'), false);
    assert.equal(has(events, 'bellringer-hush'), false);
  });

  void it('Unring Loops echoes within 320 px of his bell; farther ones stay clean', () => {
    const near: Clone = {
      actions: [
        { kind: 'runTo', x: 700 },
        { kind: 'wait', ticks: 40 },
        { kind: 'runTo', x: 690 },
        { kind: 'wait', ticks: 40 },
      ],
    };
    const far: Clone = { actions: [{ kind: 'wait', ticks: 200 }] };
    const { events } = play(2, [near, far], [{ kind: 'wait', ticks: 160 }]);
    assert.equal(firstAt(events, 'clone-fractured:0:loop'), 121);
    assert.equal(has(events, 'clone-fractured:1'), false);
  });

  void it('an unhushed ring purifies a corrupted echo within 160 px', () => {
    // An echo walks to post GW (P1, no tie). Lab: it is Looped at 300 by
    // hand; the Counterlever ring at 360 (unhushed) cleans it.
    const sol = solveLevelWithScript(
      level,
      { clones: [{ actions: crownTier.slice(0, 5) }], finalPlayer: [] },
      0
    );
    const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
      segment: 0,
    });
    const events: string[] = [];
    for (let t = 0; t < 380; t += 1) {
      if (sim.tick === 300) {
        const g = sim.ghosts[0]!;
        g.strain = 'loop';
        g.strainClock = sim.ghostClocks[0] ?? 0;
        g.strainTicks = 0;
      }
      stepSimulation(sim, INPUT_NONE);
      events.push(...sim.events.map((e) => `${sim.tick}:${e}`));
    }
    assert.ok(has(events, 'bellringer-ring:1:counterlever'));
    assert.equal(firstAt(events, 'clone-purified:0'), 361);
  });

  void it('the crack clangs outside the window and takes only the next kind in it', () => {
    // Shot before any Hush: the crack is shut.
    const early = play(
      0,
      [],
      [
        { kind: 'runTo', x: 721 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ]
    );
    assert.ok(has(early.events, 'bellringer-clang:'));
    assert.equal(early.sim.bellringer?.sealsBroken, 0);
    // P2: Resonance first clangs (the Stun is next).
    const wrong = play(1, clonesOf(1), [
      ...clapperTier,
      { kind: 'runTo', x: 721 },
      { kind: 'face', dir: 1 },
      { kind: 'waitForBellringer', until: 'exposed', maxTicks: 200 },
      { kind: 'fire', up: true, arrow: 'resonance' },
      { kind: 'wait', ticks: 40 },
    ]);
    assert.ok(has(wrong.events, 'bellringer-clang:kind:-1'));
    assert.equal(wrong.sim.bellringer?.sealsBroken, 1);
  });

  void it('P3: a cut outside the Hush wastes the weight; one runner cannot tie and cut', () => {
    // The runner ties the clapper (echo 1 the crown), then runs to gallery-E.
    const crown3 = clonesOf(2)[0]!;
    const { events, escaped } = play(
      2,
      [crown3],
      [
        ...clapperTier,
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 1300 },
        { kind: 'runTo', x: 1500 },
        { kind: 'jumpTo', x: 1520 },
        { kind: 'jumpTo', x: 1460 },
        { kind: 'jumpTo', x: 1400 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 120 },
      ]
    );
    assert.equal(escaped, false);
    assert.ok(has(events, 'bellringer-rope-cut:-1'));
    assert.ok(has(events, 'bellringer-weight-wasted'));
    assert.equal(has(events, 'bellringer-defeated'), false);
    // From the floor east of him a 45° shot is too late too.
    const floor = play(
      2,
      [crown3],
      [
        ...clapperTier,
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 1300 },
        { kind: 'runTo', x: 1660 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 120 },
      ]
    );
    assert.equal(floor.escaped, false);
    assert.ok(has(floor.events, 'bellringer-weight-wasted'));
  });

  void it('the weight falls in 0.3 s onto the hushed bell (two seals) and opens the door', () => {
    const { events, sim } = play(2, clonesOf(2), runnerOf(2));
    const cut = firstAt(events, 'bellringer-rope-cut');
    const smash = firstAt(events, 'bellringer-weight-smash');
    assert.ok(cut > 0 && smash > cut);
    assert.ok(smash - cut <= 20, `fall ${smash - cut}`);
    assert.ok(has(events, 'bellringer-seal:weight:-1:2'));
    assert.ok(has(events, 'bellringer-seal:weight:-1:3'));
    assert.ok(has(events, 'exit-unlocked'));
    assert.equal(sim.status, 'escaped');
    // The reversals snapped back at the defeat.
    assert.equal(sim.bellringer?.turnabout, false);
    assert.equal(sim.bellringer?.upfall, false);
  });

  void it('the Mallet Sweep kills whoever loiters in front of him; a crossing survives', () => {
    const loiter = play(
      0,
      [],
      [
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 1020 },
        { kind: 'wait', ticks: 80 },
      ]
    );
    assert.equal(loiter.sim.status, 'failed');
    assert.equal(loiter.sim.failCause, 'bellringer');
    const cross = play(
      2,
      [],
      [
        { kind: 'runTo', x: 860 },
        { kind: 'jumpTo', x: 1300 },
        { kind: 'runTo', x: 1400 },
        { kind: 'wait', ticks: 60 },
      ]
    );
    assert.ok(has(cross.events, 'bellringer-sweep'));
    assert.equal(cross.sim.status, 'running');
    assert.ok(power.mallet.telegraph >= 36);
  });

  void it('the boss bar counts 9 seals and reads the ring clock', () => {
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    assert.equal(bellringerSealsIntact(sim).filter(Boolean).length, 9);
    for (let t = 0; t < 280; t += 1) stepSimulation(sim, INPUT_NONE);
    const bar = bellringerBar(sim);
    assert.equal(bar.state, 'windup');
    assert.match(bar.status, /Counterlever/);
    assert.match(bar.status, /Turnabout on/);
  });
});
