import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HOURGLASS_LEECH } from '../shared/bosses';
import { STAGE_058, STAGE_058_SOLUTION } from '../shared/chambers/stage058';
import {
  LEECH_RING,
  leechBar,
  leechPhase,
  leechSealCount,
  leechSealsIntact,
} from '../shared/hourglassLeech';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 58 · The Hourglass Leech', () => {
  const level = STAGE_058;
  const power = HOURGLASS_LEECH.power;
  const parts = STAGE_058_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner script, then replays it. */
  const playP = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    onTick: (sim: SimulationState) => void = () => {}
  ): { sim: SimulationState; events: string[] } => {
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
    return { sim, events };
  };
  const has = (events: string[], prefix: string): boolean =>
    events.some((x) => x.split(':').slice(1).join(':').startsWith(prefix));
  const westUp: WaypointAction[] = [
    { kind: 'runTo', x: 160 },
    { kind: 'jumpTo', x: 225 },
    { kind: 'jumpTo', x: 305 },
  ];

  void it('clears all three phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(level, STAGE_058_SOLUTION);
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
  });

  void it('no echo is drained, shot or killed in the intended solution', () => {
    for (let segment = 0; segment < 3; segment += 1) {
      const { sim, events } = playP(
        segment,
        clonesOf(segment),
        runnerOf(segment)
      );
      assert.equal(sim.status, 'escaped', `phase ${segment + 1}`);
      assert.equal(has(events, 'clone-drained'), false);
      assert.equal(has(events, 'clone-shot'), false);
      assert.ok(sim.ghosts.every((g) => g.alive));
    }
  });

  void it('a drink lurches every recording a second ahead of a frozen world', () => {
    const lurchTicks: number[] = [];
    let plateAtDrink: boolean | null = null;
    const clocks: number[] = [];
    const runnerX: number[] = [];
    const { events } = playP(0, clonesOf(0), runnerOf(0), (sim) => {
      if (
        (sim.leech?.lurch ?? 0) > 0 ||
        sim.events.includes('leech-lurch-end')
      ) {
        lurchTicks.push(sim.tick);
        clocks.push(sim.leech?.clock ?? -1);
        runnerX.push(sim.player.x);
        plateAtDrink ??= Boolean(sim.activeSwitches['p-bridge']);
      }
    });
    assert.ok(has(events, 'leech-drink:2'), 'it drank from echo 1 and you');
    // The drink tick, then the lurch ticks.
    assert.equal(lurchTicks.length, power.lurchTicks + 1);
    // The Leech's clock (the world's) stands still through the lurch...
    assert.equal(new Set(clocks).size, 1);
    // ...while you keep moving.
    assert.ok(Math.max(...runnerX) - Math.min(...runnerX) > 100);
    assert.equal(plateAtDrink, true);
  });

  void it('the lurch is the same while recording as in replay', () => {
    // Record a run that walks through the drink, then replay it as an echo.
    const script: WaypointAction[] = [
      { kind: 'runTo', x: 160 },
      { kind: 'jumpTo', x: 225 },
      { kind: 'wait', ticks: 150 },
      { kind: 'jumpTo', x: 305 },
      { kind: 'runTo', x: 340 },
      { kind: 'jumpTo', x: 160, maxTicks: 120 },
      { kind: 'runTo', x: 60, maxTicks: 200 },
    ];
    const rec = solveLevelWithScript(
      level,
      { clones: [], finalPlayer: script },
      0
    );
    const live = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    const seen: Array<[number, number]> = [];
    for (const input of rec.winningInputs) {
      stepSimulation(live, input);
      seen.push([live.player.x, live.player.y]);
    }
    assert.ok(live.leech && live.leech.drinks >= 1, 'it drank while recording');
    const run = {
      id: 'g',
      author: 't',
      levelId: level.id,
      attemptNumber: 1,
      inputs: rec.winningInputs,
      keyframes: [],
      durationTicks: rec.winningInputs.length,
      moves: 1,
      roleLabel: '',
      skinId: 'hooded-runner' as const,
    };
    const replay = createInitialSimulation(level, [run], 'hooded-runner', {
      segment: 0,
    });
    for (let i = 0; i < seen.length; i += 1) {
      stepSimulation(replay, 0);
      const g = replay.ghosts[0]!;
      assert.deepEqual([g.x, g.y], seen[i], `tick ${i}`);
    }
  });

  void it('a spent echo is drained to sand at the drink; its plate lets go', () => {
    const short: Clone = {
      actions: [...westUp, { kind: 'runTo', x: 600 }],
    };
    const { sim, events } = playP(
      0,
      [short],
      [
        ...westUp,
        { kind: 'waitForSwitch', switchId: 'p-bridge' },
        { kind: 'jumpTo', x: 400 },
        { kind: 'jumpTo', x: 500 },
        { kind: 'runTo', x: 720 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForLeech', until: 'bloated' },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
      ]
    );
    assert.ok(has(events, 'clone-drained:0'));
    assert.equal(sim.ghosts[0]?.fate, 'drained');
    assert.ok(has(events, 'switch-off:p-bridge'));
    // Only you were drunk: one gulp, one seal, then it reels.
    assert.ok(has(events, 'leech-drink:1'));
    assert.ok(has(events, 'leech-burst:-1:1:0'));
    assert.ok(
      has(events, 'leech-snap:staggered') || has(events, 'leech-snap:rim')
    );
    assert.equal(sim.status, 'running');
  });

  void it('the sucker reaches for the nearest body and stops short of it', () => {
    const def = leechPhase(level, 1)!;
    let ring: { x: number; y: number } | null = null;
    playP(1, clonesOf(1), runnerOf(1), (sim) => {
      const s = sim.shackles?.find((p) => p.id === LEECH_RING);
      if (s?.hookable && !ring && sim.leech?.target === 1)
        ring = { x: s.x, y: s.y };
    });
    assert.ok(ring, 'the ring reached for echo 2 at R-E');
    const r = ring as { x: number; y: number };
    const reach = Math.hypot(r.x - def.mouth.x, r.y - def.mouth.y);
    assert.ok(reach <= power.suckerReachPx + 0.01);
    assert.ok(
      reach > power.suckerReachPx - 1,
      'echo 2 stands beyond its reach'
    );
  });

  void it('a muzzle cancels the drink; the bound muzzler can’t shoot', () => {
    const { events } = playP(1, clonesOf(1), runnerOf(1));
    assert.ok(has(events, 'leech-muzzled:1'));
    // One drink only (the first): the muzzled one never lands.
    assert.equal(events.filter((e) => e.includes(':leech-drink:')).length, 1);
    // P2 with echo 2 muzzling and then shooting: its arrow snaps (bound).
    const [plate, muzzler] = clonesOf(1);
    const shooter: Clone = {
      actions: [
        ...(muzzler?.actions ?? []).slice(0, -1),
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ],
    };
    const bound = playP(1, [plate!, shooter], [{ kind: 'wait', ticks: 400 }]);
    assert.ok(has(bound.events, 'leech-snap:bound:1'));
    assert.equal(bound.sim.status, 'running');
  });

  void it('P2: muzzled before it has drunk, its sac stays shut', () => {
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    const g = sim.leech!;
    g.mode = 'muzzled';
    g.modeAt = 0;
    g.drankThisPhase = false;
    const def = leechPhase(level, 1)!;
    sim.shots.push({
      id: 1,
      owner: -1,
      kind: 'stun',
      x: def.sac.x + 30,
      y: def.sac.y,
      vx: -600,
      vy: 0,
      travelled: 0,
    });
    for (let i = 0; i < 6; i += 1) stepSimulation(sim, 0);
    assert.equal(g.sealsBroken, 0);
  });

  void it('P3: a lone archer staggers it but only two archers strike', () => {
    const [muzzler, archer] = clonesOf(2);
    const twice = playP(
      2,
      [muzzler!],
      [
        ...westUp,
        { kind: 'jumpTo', x: 400 },
        { kind: 'jumpTo', x: 500 },
        { kind: 'runTo', x: 590 },
        { kind: 'waitForLeech', until: 'muzzled' },
        { kind: 'runTo', x: 769 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 14 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ]
    );
    assert.ok(has(twice.events, 'leech-stagger:-1:0'));
    assert.equal(has(twice.events, 'leech-strike'), false);
    assert.equal(twice.sim.leech?.sealsBroken, 0);
    const full = playP(2, [muzzler!, archer!], runnerOf(2));
    assert.ok(has(full.events, 'leech-strike:-1:1'));
    assert.ok(has(full.events, 'leech-defeated'));
  });

  void it('the boss bar counts seven seals over three phases', () => {
    assert.equal(leechSealCount(level), 7);
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 1,
    });
    const intact = leechSealsIntact(sim);
    assert.deepEqual(intact, [false, false, true, true, true, true, true]);
    assert.match(leechBar(sim).status, /Muzzle · Next drink in/);
  });
});
