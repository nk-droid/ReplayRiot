import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MAGNET_PRIOR } from '../shared/bosses';
import { STAGE_051, STAGE_051_SOLUTION } from '../shared/chambers/stage051';
import {
  magnetPriorBar,
  magnetPriorPhase,
  magnetPriorSealCount,
  magnetPriorSealsIntact,
  magnetTelegraph,
  nextMagnetPulse,
  scheduledPolarity,
} from '../shared/magnetPrior';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 51 · The Magnet Prior', () => {
  const level = STAGE_051;
  const power = MAGNET_PRIOR.power;
  const parts = STAGE_051_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner script, then replays it. */
  const playP = (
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
      const t = sim.tick;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${t}:${e}`));
      onTick(sim);
    }
    return { sim, events, escaped: sol.escaped };
  };
  const at = (events: string[], prefix: string): number => {
    const e = events.find((x) =>
      x.split(':').slice(1).join(':').startsWith(prefix)
    );
    return e ? Number(e.split(':')[0]) : -1;
  };
  const has = (events: string[], prefix: string): boolean =>
    at(events, prefix) >= 0;
  /** Walks to x, faces `dir`, holds and looses a 45° arrow at `release`. */
  const shoot = (
    x: number,
    release: number,
    dir: 1 | -1 = 1
  ): WaypointAction[] => [
    { kind: 'runTo', x, maxTicks: 300 },
    { kind: 'face', dir },
    { kind: 'waitUntil', tick: release - 17 },
    { kind: 'fire', up: true },
  ];

  void it('clears all three phases, the server verifies, every echo is needed, no echo dies', () => {
    const solution = solveLevelWithScript(level, STAGE_051_SOLUTION);
    assert.equal(solution.escaped, true, solution.failReason);
    const solved = solution.segments ?? [];
    assert.equal(solved.length, 3);
    const verified = verifySegmentedRun(level, solved);
    assert.equal(verified.escaped, true, verified.failReason);
    solved.forEach((part, segment) => {
      part.ghostRuns.forEach((_, drop) => {
        const fewer = part.ghostRuns.filter((__, i) => i !== drop);
        const still = verifyRun(level, fewer, part.winningInputs, { segment });
        assert.equal(
          still.escaped,
          false,
          `phase ${segment + 1}, echo ${drop + 1}`
        );
      });
      const { events } = playP(segment, clonesOf(segment), runnerOf(segment));
      assert.equal(has(events, 'clone-shot'), false, `phase ${segment + 1}`);
    });
    assert.equal(magnetPriorSealCount(level), 7);
  });

  void it('his schedule: P1–P2 breathe in and out on 480 ticks, P3 on 600, each warned 45 ahead', () => {
    const p1 = magnetPriorPhase(level, 0)!;
    assert.equal(scheduledPolarity(p1, 179), 'neutral');
    assert.equal(scheduledPolarity(p1, 180), 'attract');
    assert.equal(scheduledPolarity(p1, 360), 'repel');
    assert.equal(scheduledPolarity(p1, 660), 'attract');
    assert.deepEqual(nextMagnetPulse(p1, 0), { at: 180, polarity: 'attract' });
    const p2 = magnetPriorPhase(level, 1)!;
    // P2: the out-breath runs straight into the in-breath.
    assert.equal(scheduledPolarity(p2, 239), 'repel');
    assert.equal(scheduledPolarity(p2, 240), 'attract');
    const p3 = magnetPriorPhase(level, 2)!;
    assert.deepEqual(nextMagnetPulse(p3, 0), { at: 360, polarity: 'repel' });
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 0,
    });
    for (let i = 0; i < 135; i += 1) stepSimulation(sim, 0);
    assert.equal(magnetTelegraph(sim)?.polarity, 'attract');
    assert.equal(magnetTelegraph(sim)?.ticksLeft, power.telegraph);
    assert.match(magnetPriorBar(sim).status, /In-breath in 0\.8s/);
  });

  void it('P1: arrows curve over the grille only in the in-breath; one archer cracks the keeper, a second breaks it', () => {
    // The intended phase: echo 1 cracks the keeper, you break it.
    const { events } = playP(0, clonesOf(0), runnerOf(0));
    assert.equal(at(events, 'magnet-stagger:0:1'), 238);
    assert.equal(at(events, 'magnet-strike:-1:0'), 252);
    // A 45° shot from the mark in the stillness sails over him.
    const still = playP(
      0,
      [],
      [...shoot(1120, 100), { kind: 'wait', ticks: 90 }]
    );
    assert.equal(has(still.events, 'magnet-stagger'), false);
    // A straight shot snaps on the grille.
    const flat = playP(
      0,
      [],
      [
        { kind: 'runTo', x: 1300, maxTicks: 200 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 200 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ]
    );
    assert.equal(has(flat.events, 'arrow-snap:14'), true);
    assert.equal(has(flat.events, 'magnet-stagger'), false);
    // One archer alone: the second arrow snaps, the phase holds (and the
    // next in-breath only cracks it again).
    const lone = playP(
      0,
      [],
      [
        ...shoot(1120, 185),
        ...shoot(1120, 216),
        ...shoot(1120, 665),
        { kind: 'wait', ticks: 90 },
      ]
    );
    assert.equal(lone.escaped, false);
    assert.equal(has(lone.events, 'magnet-snap:staggered:-1'), true);
    assert.equal(lone.sim.magnetPrior?.sealsBroken, 1);
    // P1's out-breath: every nail line ends on the grille, pulpit or floor
    // east of x 1400, so the marks stay safe.
    const nails = playP(
      0,
      [],
      [
        { kind: 'runTo', x: 1120 },
        { kind: 'wait', ticks: 440 },
      ]
    );
    assert.equal(has(nails.events, 'player-died'), false);
  });

  void it('P2: the crate counts only if it crossed his line while he was staggered', () => {
    const { events, sim } = playP(1, clonesOf(1), runnerOf(1));
    assert.equal(sim.status, 'escaped');
    const hit = at(events, 'magnet-stagger:-1:1');
    const cross = at(events, 'magnet-crate-in:ic:1');
    const slam = at(events, 'magnet-slam:ic');
    assert.ok(
      hit > 0 && hit < cross && cross < slam,
      `${hit} ${cross} ${slam}`
    );
    assert.deepEqual(magnetPriorSealsIntact(sim).slice(2, 5), [
      false,
      false,
      false,
    ]);
    // The echoes push it over before he's staggered: it clangs, no seals.
    const early = (start: number): Clone => ({
      actions: [
        { kind: 'runTo', x: 826, maxTicks: 240 },
        { kind: 'waitUntil', tick: start },
        { kind: 'runTo', x: 1100, maxTicks: 24 },
      ],
    });
    const clang = playP(
      1,
      [early(222), early(222)],
      [
        { kind: 'runTo', x: 790, maxTicks: 240 },
        { kind: 'jumpTo', x: 940 },
        { kind: 'runTo', x: 1300, maxTicks: 240 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 240 },
        { kind: 'fire', up: true },
        { kind: 'waitUntil', tick: 296 },
        { kind: 'jump' },
        { kind: 'wait', ticks: 80 },
      ]
    );
    assert.equal(clang.escaped, false);
    assert.equal(has(clang.events, 'magnet-crate-in:ic:0'), true);
    assert.equal(has(clang.events, 'magnet-clang:ic'), true);
    // Pushed in during the out-breath, it's flung back at the pushers.
    const flung = playP(
      1,
      [early(70), early(70)],
      [{ kind: 'wait', ticks: 200 }]
    );
    assert.equal(has(flung.events, 'clone-shot:0:magnet-prior'), true);
  });

  void it('P2: one echo and you can’t both stagger him and push the crate over in time', () => {
    // You and echo 1 push it to just short of his line, you hop it, shoot
    // from the nearest spot an arrow curves in, hop back and push it over.
    const echo: Clone = {
      actions: [
        { kind: 'runTo', x: 826, maxTicks: 240 },
        { kind: 'waitUntil', tick: 80 },
        { kind: 'runTo', x: 1100, maxTicks: 19 },
        { kind: 'waitUntil', tick: 150 },
        { kind: 'runTo', x: 1100, maxTicks: 300 },
      ],
    };
    for (const release of [222, 232, 242]) {
      const { escaped, events } = playP(
        1,
        [echo],
        [
          { kind: 'runTo', x: 826, maxTicks: 240 },
          { kind: 'waitUntil', tick: 80 },
          { kind: 'runTo', x: 1100, maxTicks: 19 },
          { kind: 'jumpTo', x: 975 },
          ...shoot(1225, release),
          { kind: 'runTo', x: 945, maxTicks: 240 },
          { kind: 'jumpTo', x: 830 },
          { kind: 'runTo', x: 1100, maxTicks: 200 },
        ]
      );
      assert.equal(escaped, false, `release ${release}`);
      assert.equal(has(events, 'magnet-slam'), false);
    }
  });

  void it('P3: both plates in a pulse ground him after 30 ticks of arcs; the tied crate holds; he falls to one arrow', () => {
    const ice: number[] = [];
    const { events, sim } = playP(2, clonesOf(2), runnerOf(2), (s) => {
      const c = s.crates.find((x) => x.id === 'ice');
      if (c) ice.push(c.x);
    });
    assert.equal(sim.status, 'escaped');
    // The rods were held from ≈ 345, but copper only shorts a live field.
    assert.equal(at(events, 'magnet-arcing'), 360);
    assert.equal(at(events, 'magnet-grounded'), 390);
    assert.ok(
      ice.every((x) => x === 1160),
      'the tied east crate never moved'
    );
    assert.equal(has(events, 'magnet-defeated'), true);
    assert.equal(has(events, 'exit-unlocked'), true);
  });

  void it('P3: untied, the east crate is thrown into the east cage', () => {
    const toEast: WaypointAction[] = [
      { kind: 'runTo', x: 468, maxTicks: 300 },
      { kind: 'jumpTo', x: 610 },
      { kind: 'jumpTo', x: 870 },
      { kind: 'runTo', x: 1046, maxTicks: 300 },
      { kind: 'jumpTo', x: 1290 },
    ];
    const west = clonesOf(2)[0]!;
    // In the cage before the out-breath: the crate crushes it.
    const early = playP(
      2,
      [
        west,
        { actions: [...toEast, { kind: 'runTo', x: 1380, maxTicks: 120 }] },
      ],
      [{ kind: 'wait', ticks: 450 }]
    );
    assert.equal(has(early.events, 'clone-shot:1:magnet-prior'), true);
    // Waiting outside: the crate lies on the plate; nobody can ground him.
    // Where the crate lies once the out-breath is over.
    let lateIce = 0;
    const late = playP(
      2,
      [
        west,
        {
          actions: [
            ...toEast.slice(0, 4),
            { kind: 'waitUntil', tick: 470 },
            { kind: 'jumpTo', x: 1290 },
            { kind: 'runTo', x: 1380, maxTicks: 120 },
          ],
        },
      ],
      [{ kind: 'wait', ticks: 640 }],
      (s) => {
        if (s.tick === 480) lateIce = s.crates.find((c) => c.id === 'ice')!.x;
      }
    );
    assert.equal(has(late.events, 'magnet-grounded'), false);
    assert.ok(lateIce > 1320, `crate at ${lateIce}`);
  });

  void it('P3: one echo and you: an arrow loosed before you step on the plate meets his nails', () => {
    const west = clonesOf(2)[0]!;
    for (const release of [318, 330, 342]) {
      const { escaped, events } = playP(
        2,
        [west],
        [
          { kind: 'runTo', x: 468, maxTicks: 300 },
          { kind: 'jumpTo', x: 610 },
          { kind: 'jumpTo', x: 870 },
          { kind: 'runTo', x: 1046, maxTicks: 300 },
          { kind: 'jumpTo', x: 1260 },
          { kind: 'face', dir: -1 },
          { kind: 'chain', action: 'fire' },
          { kind: 'chain', action: 'tie' },
          ...shoot(1241, release, -1),
          { kind: 'runTo', x: 1380, maxTicks: 120 },
          { kind: 'wait', ticks: 300 },
        ]
      );
      assert.equal(escaped, false, `release ${release}`);
      assert.equal(has(events, 'magnet-stagger'), false);
    }
  });
});
