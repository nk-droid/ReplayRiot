import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { MIRROR_MATRON } from '../shared/bosses';
import { STAGE_073, STAGE_073_SOLUTION } from '../shared/chambers/stage073';
import {
  matronBar,
  matronSealCount,
  matronSealsIntact,
  reflectionOf,
  watchedBody,
} from '../shared/mirrorMatron';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 73 · The Mirror Matron', () => {
  const level = STAGE_073;
  const power = MIRROR_MATRON.power;
  const parts = STAGE_073_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner script, then replays it. */
  const playP = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    onTick: (sim: SimulationState) => void = () => {}
  ): { sim: SimulationState; events: string[]; runs: GhostRun[] } => {
    const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
    const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
      segment,
    });
    const events: string[] = [];
    for (const input of sol.winningInputs) {
      if (sim.status !== 'running') break;
      const t = sim.tick;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${t}:${e}`));
      onTick(sim);
    }
    return { sim, events, runs: sol.ghostRuns };
  };
  /** Plays raw inputs (a policy per tick) with these echoes. */
  const playRaw = (
    segment: number,
    ghosts: GhostRun[],
    policy: (t: number, sim: SimulationState) => InputBitmask,
    ticks: number
  ): { sim: SimulationState; events: string[] } => {
    const sim = createInitialSimulation(level, ghosts, 'hooded-runner', {
      segment,
    });
    const events: string[] = [];
    for (let t = 0; t < ticks && sim.status === 'running'; t += 1) {
      stepSimulation(sim, policy(t, sim));
      events.push(...sim.events.map((e) => `${t}:${e}`));
    }
    return { sim, events };
  };
  const has = (events: string[], prefix: string): boolean =>
    events.some((x) => x.split(':').slice(1).join(':').startsWith(prefix));
  const cx = (a: { x: number }): number => a.x + 14;

  void it('clears all three phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(level, STAGE_073_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const segs = sol.segments ?? [];
    assert.equal(segs.length, 3);
    const v = verifySegmentedRun(level, segs);
    assert.equal(v.escaped, true, v.failReason);
    segs.forEach((part, segment) => {
      part.ghostRuns.forEach((_, drop) => {
        const fewer = part.ghostRuns.filter((__, i) => i !== drop);
        const still = verifyRun(level, fewer, part.winningInputs, { segment });
        assert.equal(
          still.escaped,
          false,
          `phase ${segment + 1} echo ${drop + 1}`
        );
      });
    });
    assert.equal(matronSealCount(level), 9);
  });

  void it('no echo dies or is hexed in the intended solution', () => {
    for (let segment = 0; segment < 3; segment += 1) {
      const { sim, events } = playP(
        segment,
        clonesOf(segment),
        runnerOf(segment)
      );
      assert.equal(sim.status, 'escaped', `phase ${segment + 1}`);
      for (const bad of [
        'clone-shattered',
        'clone-shot',
        'matron-hex',
        'matron-shard-hit',
      ]) {
        assert.equal(has(events, bad), false, `phase ${segment + 1}: ${bad}`);
      }
      assert.ok(sim.ghosts.every((g) => g.alive && g.strain === 'none'));
      // Every recording ends with its recorder alive.
      const sol = solveLevelWithScript(
        level,
        { clones: clonesOf(segment), finalPlayer: runnerOf(segment) },
        segment
      );
      sol.ghostRuns.forEach((run, i) => {
        const rec = createInitialSimulation(
          level,
          sol.ghostRuns.slice(0, i),
          'hooded-runner',
          { segment }
        );
        for (const inp of run.inputs) stepSimulation(rec, inp);
        assert.equal(
          rec.status,
          'running',
          `phase ${segment + 1} recording ${i + 1}`
        );
      });
    }
  });

  void it('each phase breaks the way the doc says', () => {
    const p1 = playP(0, clonesOf(0), runnerOf(0));
    assert.ok(has(p1.events, 'lever-flipped:lever-L:right'));
    assert.ok(has(p1.events, 'matron-stagger:-1'));
    assert.ok(has(p1.events, 'matron-pool-shattered:pool-L:beam'));
    const p2 = playP(1, clonesOf(1), runnerOf(1));
    assert.ok(has(p2.events, 'matron-waltz:1'));
    assert.ok(has(p2.events, 'mirror-bounce:refl-R'));
    assert.ok(has(p2.events, 'matron-pool-shattered:pool-R:arrow:0'));
    const p3 = playP(2, clonesOf(2), runnerOf(2));
    assert.ok(has(p3.events, 'matron-heart:0'));
    assert.ok(has(p3.events, 'matron-defeated'));
    assert.equal(p3.sim.status, 'escaped');
    assert.deepEqual(matronSealsIntact(p3.sim), Array(9).fill(false));
  });

  void it('recording matches replay: every echo walks its recorded path tick for tick', () => {
    for (let segment = 0; segment < 3; segment += 1) {
      const sol = solveLevelWithScript(
        level,
        { clones: clonesOf(segment), finalPlayer: runnerOf(segment) },
        segment
      );
      const run = sol.ghostRuns[0]!;
      const rec = createInitialSimulation(level, [], 'hooded-runner', {
        segment,
      });
      const rep = createInitialSimulation(
        level,
        sol.ghostRuns,
        'hooded-runner',
        { segment }
      );
      for (let t = 0; t < run.inputs.length; t += 1) {
        stepSimulation(rec, run.inputs[t]!);
        stepSimulation(rep, sol.winningInputs[t] ?? INPUT_NONE);
        if (rep.status !== 'running') break;
        const g = rep.ghosts[0]!;
        assert.equal(g.x, rec.player.x, `phase ${segment + 1} tick ${t} x`);
        assert.equal(g.y, rec.player.y, `phase ${segment + 1} tick ${t} y`);
      }
    }
    // P2: the recorder itself is delivered to balc-R by the Waltz.
    const p2 = solveLevelWithScript(
      level,
      { clones: clonesOf(1), finalPlayer: [{ kind: 'wait', ticks: 1 }] },
      1
    );
    const rec = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    for (const inp of p2.ghostRuns[0]!.inputs) stepSimulation(rec, inp);
    assert.equal(rec.player.groundId, 'balc-R');
  });

  void it('every body has a Reflection; touching another body’s kills, your own never does', () => {
    // You alone cross her axis (and your own Reflection) unharmed.
    const solo = playP(
      0,
      [],
      [
        { kind: 'runTo', x: 850 },
        { kind: 'jumpTo', x: 1000, holdJumpTicks: 8 },
        { kind: 'runTo', x: 1300 },
        { kind: 'wait', ticks: 10 },
      ]
    );
    assert.equal(has(solo.events, 'matron-reflected'), false);
    // An echo standing at 600: walking onto its Reflection (1292) kills you.
    const post: Clone = { actions: [{ kind: 'runTo', x: 614 }] };
    const touched = playP(
      0,
      [post],
      [
        { kind: 'runTo', x: 850 },
        { kind: 'jumpTo', x: 1000, holdJumpTicks: 8 },
        { kind: 'runTo', x: 1300 },
      ]
    );
    assert.equal(touched.sim.status, 'failed');
    assert.equal(touched.sim.failCause, 'matron');
    assert.ok(has(touched.events, 'matron-reflected:-1:0'));
    // Two echoes meeting each other's Reflections both shatter.
    const meet = playP(
      0,
      [
        post,
        {
          actions: [
            { kind: 'runTo', x: 850 },
            { kind: 'jumpTo', x: 1000, holdJumpTicks: 8 },
            { kind: 'runTo', x: 1300 },
          ],
        },
      ],
      [{ kind: 'wait', ticks: 280 }]
    );
    assert.ok(has(meet.events, 'clone-shattered:0:reflection'));
    assert.ok(has(meet.events, 'clone-shattered:1:reflection'));
    const r = reflectionOf({ x: 600, y: 382 }, power);
    assert.deepEqual(r, { x: 1292, y: 382 });
  });

  void it('an arrow shatters a Reflection for 4 s; you walk through it', () => {
    const post: Clone = { actions: [{ kind: 'runTo', x: 614 }] };
    const shot = playP(
      0,
      [post],
      [
        { kind: 'runTo', x: 850 },
        { kind: 'jumpTo', x: 1000, holdJumpTicks: 8 },
        { kind: 'runTo', x: 1100 },
        { kind: 'fire' },
        { kind: 'runTo', x: 1400 },
      ]
    );
    assert.ok(has(shot.events, 'matron-reflection-shattered:0:arrow'));
    assert.equal(has(shot.events, 'matron-reflected'), false);
    assert.equal(shot.sim.player.alive, true);
  });

  void it('she watches the oldest clean body, a balcony first; her back faces away', () => {
    const p1 = playP(0, clonesOf(0), [{ kind: 'wait', ticks: 120 }]);
    assert.equal(p1.sim.matron!.watched, 0);
    assert.equal(p1.sim.matron!.facing, -1);
    // P2 recording alone: the climber is watched (you are the only body).
    const climber = playP(1, [], clonesOf(1)[0]!.actions.slice(0, 6));
    assert.equal(climber.sim.player.groundId, 'balc-L');
    assert.equal(watchedBody(climber.sim, level.matron![1]!), -1);
    // An echo on the floor east and you on balc-L: she watches you.
    const east: Clone = {
      actions: [
        { kind: 'runTo', x: 850 },
        { kind: 'jumpTo', x: 1000, holdJumpTicks: 8 },
        { kind: 'runTo', x: 1176 },
      ],
    };
    const up = playP(1, [east], clonesOf(1)[0]!.actions.slice(1, 6));
    assert.equal(up.sim.matron!.watched, -1);
    assert.equal(up.sim.matron!.facing, -1);
  });

  void it('the body she watches never staggers her, not even mid-turn', () => {
    // You alone: lever, onto the dais, then a running jump across her axis
    // loosing 45° back at her before her 30-tick turn ends.
    let stage = 0;
    let hop = -1;
    let jumpAt = -1;
    const solo = playRaw(
      0,
      [],
      (t, sim) => {
        const p = sim.player;
        const x = cx(p);
        if (stage === 0) {
          if (x > 200) return INPUT_LEFT;
          stage = 1;
        }
        if (stage === 1) {
          if (x < 330) return INPUT_RIGHT | (x < 260 ? INPUT_JUMP : 0);
          stage = 2;
        }
        if (stage === 2) {
          if (x < 845) return INPUT_RIGHT;
          if (hop < 0) hop = t;
          if (t - hop < 12) return INPUT_RIGHT | INPUT_JUMP;
          if (!p.onGround) return INPUT_RIGHT;
          stage = 3;
        }
        if (stage === 3) {
          if (!p.onGround) return INPUT_RIGHT;
          if (t < 260)
            return x < 875 ? INPUT_RIGHT : x > 880 ? INPUT_LEFT : INPUT_NONE;
          stage = 4;
        }
        if (stage === 4) {
          if (x < 920) return INPUT_RIGHT | INPUT_FIRE;
          stage = 5;
          jumpAt = t;
        }
        const k = t - jumpAt;
        return (
          (k === 30 ? INPUT_LEFT : INPUT_RIGHT) |
          (k < 18 ? INPUT_JUMP : 0) |
          (k < 30 ? INPUT_FIRE : 0)
        );
      },
      340
    );
    assert.ok(has(solo.events, 'matron-snap:watched:-1'));
    assert.equal(has(solo.events, 'matron-stagger'), false);
  });

  void it('her Shard Volley hexes the watched echo Mirror and kills you', () => {
    // Nobody staggers her: the volley flies at echo 1 at 324.
    const hexed = playP(0, clonesOf(0), [
      { kind: 'runTo', x: 600 },
      { kind: 'wait', ticks: 300 },
    ]);
    assert.ok(has(hexed.events, 'matron-volley:0'));
    assert.ok(has(hexed.events, 'matron-hex:0'));
    assert.equal(hexed.sim.ghosts[0]!.strain, 'mirror');
    assert.equal(hexed.sim.ghosts[0]!.alive, true);
    // Alone, you are the one she watches.
    const alone = playP(
      0,
      [],
      [
        { kind: 'runTo', x: 214 },
        { kind: 'wait', ticks: 400 },
      ]
    );
    assert.equal(alone.sim.status, 'failed');
    assert.equal(alone.sim.failCause, 'matron');
    // A stagger cancels the volley.
    const cancelled = playP(0, clonesOf(0), runnerOf(0));
    assert.equal(has(cancelled.events, 'matron-volley'), false);
    // P3: two fans, at echo 1 and at you.
    const two = playP(2, clonesOf(2), [
      { kind: 'runTo', x: 600 },
      { kind: 'wait', ticks: 200 },
    ]);
    assert.ok(has(two.events, 'matron-windup:0,-1'));
  });

  void it('the Waltz swaps every body with its Reflection, you included', () => {
    const at: Record<string, number> = {};
    playP(1, clonesOf(1), runnerOf(1), (sim) => {
      if (sim.events.includes('matron-waltz:1')) {
        at.echo = cx(sim.ghosts[0]!);
        at.you = cx(sim.player);
      }
    });
    // The echo from balc-L (594) to balc-R; you from the rose tile to 748.
    assert.ok(Math.abs(at.echo! - (1920 - 594)) <= 6, String(at.echo));
    assert.ok(Math.abs(at.you! - (1920 - 1172)) <= 1, String(at.you));
  });

  void it('her pools break only while clouded; only Resonance cracks the heartglass', () => {
    // P2 without a stagger: the bank shot ripples on the pool.
    const noStagger = playP(1, clonesOf(1), [{ kind: 'wait', ticks: 420 }]);
    assert.ok(has(noStagger.events, 'matron-pool-ripple:pool-R'));
    assert.equal(has(noStagger.events, 'matron-pool-shattered'), false);
    // P1 without the lever: the clouded pool has no beam.
    const noBeam = playP(
      0,
      [
        {
          actions: [
            { kind: 'runTo', x: 280 },
            { kind: 'runTo', x: 400 },
          ],
        },
      ],
      runnerOf(0)
    );
    assert.ok(has(noBeam.events, 'matron-stagger:-1'));
    assert.equal(has(noBeam.events, 'matron-pool-shattered'), false);
    // P3: a Resonance Arrow before the stagger snaps on the shut heartglass.
    const early = playP(
      2,
      [
        {
          actions: [
            { kind: 'wait', ticks: 60 },
            { kind: 'runTo', x: 819 },
            { kind: 'waitUntil', tick: 230 },
            { kind: 'fire', up: true, arrow: 'resonance' },
          ],
        },
      ],
      runnerOf(2)
    );
    assert.ok(has(early.events, 'matron-snap:heart-shut:0'));
    assert.equal(early.sim.matron!.defeated, false);
    // A Stun Arrow into the heartglass while she reels snaps too.
    const stun = playP(
      2,
      [
        {
          actions: [
            { kind: 'wait', ticks: 60 },
            { kind: 'runTo', x: 819 },
            { kind: 'waitUntil', tick: 300 },
            { kind: 'fire', up: true },
          ],
        },
      ],
      runnerOf(2)
    );
    assert.ok(has(stun.events, 'matron-snap:heart-kind:0'));
  });

  void it('the echo she watches is no launch pad (Echo Vault)', () => {
    // Echo 1 jumps at 60; you ride its head and jump at its apex.
    const rec = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    for (let t = 0; t < 120; t += 1)
      stepSimulation(rec, t >= 60 && t < 78 ? INPUT_JUMP : INPUT_NONE);
    const mount = buildGhostRunFromState(rec, 'test', 1);
    const topOf = (
      ghosts: GhostRun[]
    ): { top: number; sim: SimulationState } => {
      let top = 999;
      const ride = playRaw(
        1,
        ghosts,
        (t, sim) => {
          top = Math.min(top, sim.player.y);
          return (t >= 2 && t < 20) || (t >= 85 && t < 103)
            ? INPUT_JUMP
            : INPUT_NONE;
        },
        140
      );
      return { top, sim: ride.sim };
    };
    // It is the echo she watches: no vault, a plain jump off its head.
    const watched = topOf([mount]);
    assert.equal(watched.sim.matron!.watched, 0);
    assert.ok(watched.top > 382 - 38 - 120, `top ${watched.top}`);
    // An older decoy draws her gaze: the same mount vaults you 100 px higher.
    const pre = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    for (let t = 0; t < 30; t += 1)
      stepSimulation(pre, t < 20 ? INPUT_LEFT : INPUT_NONE);
    const decoy = buildGhostRunFromState(pre, 'test', 1);
    const free = topOf([decoy, mount]);
    assert.equal(free.sim.matron!.watched, 0);
    assert.ok(
      free.top < watched.top - 80,
      `free ${free.top} vs ${watched.top}`
    );
  });

  void it('the boss bar reads her state', () => {
    const { sim } = playP(1, clonesOf(1), [{ kind: 'wait', ticks: 250 }]);
    const bar = matronBar(sim);
    assert.match(bar.status, /The Waltz/);
    assert.equal(bar.state, 'windup');
  });
});
