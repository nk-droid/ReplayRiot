import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_039, DAILY_039_SOLUTION } from '../shared/chambers/daily039';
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
} from '../shared/simulation';

/**
 * Daily 39 · Long Haul: four segments, four sundials. No secrets (the doc
 * places no gold). These checks pin the timed-beacon rule and the design:
 * each segment's slow road reaches its beacon only after the sand runs out
 * (and would make it without the clock), and the shortcuts found while
 * building it that skip an echo stay closed.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const SEGMENTS = DAILY_039_SOLUTION.segments!;

/** The chamber with no clocks: every road reaches its beacon in time. */
const unclocked: LevelDef = {
  ...DAILY_039,
  segments: DAILY_039.segments!.map(({ budgetTicks: _b, ...seg }) => seg),
};

const play = (level: LevelDef, segment: number, part: Part) => {
  const sol = solveLevelWithScript(level, part, segment);
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs, { segment });
  return { sol, v };
};

const escapes = (level: LevelDef, segment: number, part: Part): boolean =>
  play(level, segment, part).v.escaped;

/** How far east the runner got (centre x) before the run ended or stalled. */
const furthest = (level: LevelDef, segment: number, part: Part): number => {
  const { sol } = play(level, segment, part);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment,
  });
  let x = 0;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    x = Math.max(x, sim.player.x + 14);
  }
  return x;
};

/** A minimal beacon lab: walk 300 px to a beacon on a budget. */
const lab = (budgetTicks: number | undefined, beacon = true): LevelDef => ({
  id: 'lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 86, y: 402 },
  segments: [
    {
      id: 'a',
      spawn: { x: 86, y: 402 },
      maxClones: 2,
      ...(beacon ? { beacon: { x: 400, y: 440 } } : {}),
      ...(budgetTicks === undefined ? {} : { budgetTicks }),
    },
  ],
  platforms: [
    { id: 'floor', x: 0, y: 440, width: 960, height: 100, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 400,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
});

/** Run right from the spawn until the run ends; its last tick and cause. */
const walkRight = (level: LevelDef) => {
  const sim = createInitialSimulation(level, []);
  while (sim.status === 'running' && sim.tick < 600) stepSimulation(sim, 2);
  return sim;
};

void describe('Timed beacons (daily 39)', () => {
  void it('lights a beacon reached inside its budget, and fails the run at the budget', () => {
    const free = walkRight(lab(undefined));
    assert.equal(free.status, 'escaped');
    const reach = free.tick;
    // Exactly on the budget still counts; one tick short of it fails.
    assert.equal(walkRight(lab(reach)).status, 'escaped');
    const late = walkRight(lab(reach - 1));
    assert.equal(late.status, 'failed');
    assert.equal(late.failCause, 'sundial');
    assert.equal(late.tick, reach - 2);
    assert.ok(late.events.includes('player-died:sundial'));
  });

  void it('times the exit of a last segment without a beacon the same way', () => {
    const free = walkRight(lab(undefined, false));
    assert.equal(free.status, 'escaped');
    assert.equal(walkRight(lab(free.tick, false)).status, 'escaped');
    assert.equal(walkRight(lab(free.tick - 1, false)).failCause, 'sundial');
  });

  void it('fails an idle run at its budget, and never without one', () => {
    const sim = createInitialSimulation(lab(90), []);
    while (sim.status === 'running' && sim.tick < 600) stepSimulation(sim, 0);
    assert.equal(sim.failCause, 'sundial');
    assert.equal(sim.tick, 89);
    const free = createInitialSimulation(lab(undefined), []);
    for (let i = 0; i < 600; i += 1) stepSimulation(free, 0);
    assert.equal(free.status, 'running');
  });
});

void describe('Daily 39 · Long Haul', () => {
  void it('clears all four segments inside their sundials with the scripted echoes', () => {
    const budgets = DAILY_039.segments!.map((s) => s.budgetTicks);
    assert.deepEqual(budgets, [1080, 960, 840, 900]);
    const ticks = SEGMENTS.map((seg, i) => {
      const { sol, v } = play(DAILY_039, i, seg);
      assert.equal(sol.escaped, true, `segment ${i + 1}: ${sol.failReason}`);
      assert.equal(v.escaped, true, `segment ${i + 1} verifies`);
      return sol.ticks;
    });
    assert.deepEqual(ticks, [457, 703, 710, 544]);
    // Segment 4 is the one-echo stretch the doc calls for.
    assert.deepEqual(
      SEGMENTS.map((s) => s.clones.length),
      [2, 2, 2, 1]
    );
  });

  void describe('the slow roads miss every sundial', () => {
    const lockLaser = (id: string): WaypointAction[] => [
      { kind: 'waitForLaser', laserId: id, on: false, maxTicks: 900 },
    ];
    const roads: Array<[string, number, WaypointAction[], number]> = [
      [
        'the sluice catwalk',
        0,
        [
          { kind: 'jumpTo', x: 100 },
          { kind: 'jumpTo', x: 220 },
          { kind: 'runTo', x: 570 },
          ...lockLaser('su1'),
          { kind: 'runTo', x: 1070, maxTicks: 600 },
          ...lockLaser('su2'),
          { kind: 'runTo', x: 1570, maxTicks: 600 },
          ...lockLaser('su3'),
          { kind: 'runTo', x: 1860, maxTicks: 600 },
          { kind: 'wait', ticks: 5 },
        ],
        1230,
      ],
      [
        'the span catwalk',
        1,
        [
          { kind: 'runTo', x: 1880 },
          { kind: 'jumpTo', x: 1940 },
          { kind: 'jumpTo', x: 2030 },
          { kind: 'jumpTo', x: 1940 },
          { kind: 'jumpTo', x: 2030 },
          { kind: 'runTo', x: 2370 },
          ...lockLaser('sv1'),
          { kind: 'runTo', x: 2870, maxTicks: 600 },
          ...lockLaser('sv2'),
          { kind: 'runTo', x: 3370, maxTicks: 600 },
          ...lockLaser('sv3'),
          { kind: 'runTo', x: 3780, maxTicks: 600 },
          { kind: 'wait', ticks: 5 },
        ],
        1276,
      ],
      [
        'the maintenance lift',
        2,
        [
          { kind: 'runTo', x: 4080 },
          ...lockLaser('lc1'),
          { kind: 'runTo', x: 5530, maxTicks: 600 },
          {
            kind: 'waitForMover',
            moverId: 'gl',
            at: { x: 5530, y: 240 },
            within: 2,
            maxTicks: 1200,
          },
          { kind: 'jumpTo', x: 5640 },
          { kind: 'runTo', x: 5700 },
          { kind: 'wait', ticks: 5 },
        ],
        1075,
      ],
      [
        'the clock walkway',
        3,
        [
          { kind: 'runTo', x: 5750 },
          { kind: 'jumpTo', x: 5880 },
          { kind: 'runTo', x: 6270, maxTicks: 600 },
          ...lockLaser('lp1'),
          { kind: 'runTo', x: 6770, maxTicks: 600 },
          ...lockLaser('lp2'),
          { kind: 'runTo', x: 7270, maxTicks: 600 },
          ...lockLaser('lp3'),
          { kind: 'runTo', x: 7600, maxTicks: 600 },
          { kind: 'wait', ticks: 5 },
        ],
        1218,
      ],
    ];
    for (const [name, segment, road, ticks] of roads) {
      void it(`${name} (segment ${segment + 1})`, () => {
        const part: Part = { clones: [], finalPlayer: road };
        // Without its clock the road is a clean (if slow) escape...
        const free = play(unclocked, segment, part);
        assert.equal(free.v.escaped, true, free.sol.failReason);
        assert.equal(free.sol.ticks, ticks);
        // ...and with it the sand runs out on the way.
        const timed = play(DAILY_039, segment, part);
        assert.equal(timed.v.escaped, false);
        assert.equal(timed.sol.failReason, "The sundial's sand ran out!");
      });
    }
  });

  void describe('segment 1 · the sluice tunnel', () => {
    const holdPA = {
      actions: [
        { kind: 'runTo', x: 480 },
        { kind: 'wait', ticks: 10 },
      ] satisfies WaypointAction[],
    };
    const toBeacon: WaypointAction[] = [
      { kind: 'runTo', x: 1700, maxTicks: 600 },
      // Cross LA at the start of a dark beat.
      { kind: 'waitForLaser', laserId: 'la', on: true },
      { kind: 'waitForLaser', laserId: 'la', on: false },
      { kind: 'runTo', x: 1860 },
      { kind: 'wait', ticks: 5 },
    ];

    void it('has no Stun Arrows: with the doc’s, one echo on PA was enough', () => {
      const stun: Part = {
        clones: [holdPA],
        finalPlayer: [
          { kind: 'wait', ticks: 20 },
          { kind: 'runTo', x: 900 },
          { kind: 'face', dir: 1 },
          {
            kind: 'waitForSentinel',
            sentinelId: 'sa',
            x: 1100,
            dir: -1,
            maxTicks: 900,
          },
          { kind: 'fire' },
          ...toBeacon,
        ],
      };
      assert.equal(escapes(DAILY_039, 0, stun), false);
      const docKit: LevelDef = {
        ...DAILY_039,
        quiver: { stun: 4, resonance: 2 },
      };
      assert.equal(escapes(docKit, 0, stun), true);
    });

    void it('keeps the tunnel too low to hurdle the sentinel', () => {
      for (const d of [20, 60, 100, 140, 180]) {
        for (const w of [0, 200]) {
          const hurdle: Part = {
            clones: [holdPA],
            finalPlayer: [
              { kind: 'wait', ticks: w },
              { kind: 'runTo', x: 940 },
              {
                kind: 'waitForSentinel',
                sentinelId: 'sa',
                x: 1000 + d,
                dir: -1,
                maxTicks: 900,
              },
              { kind: 'jumpTo', x: 1500, maxTicks: 200 },
              ...toBeacon,
            ],
          };
          assert.equal(escapes(unclocked, 0, hurdle), false, `d ${d} w ${w}`);
        }
      }
    });

    void it('needs the gate held: a fed sentinel alone leaves GA shut', () => {
      const fedOnly: Part = {
        clones: [{ actions: [{ kind: 'runTo', x: 1300, maxTicks: 400 }] }],
        finalPlayer: [{ kind: 'wait', ticks: 20 }, ...toBeacon],
      };
      assert.equal(escapes(unclocked, 0, fedOnly), false);
    });
  });

  void describe('segment 2 · the swing span', () => {
    const span = SEGMENTS[1]!;
    const hanger = span.clones[0]!;
    const noGate: LevelDef = {
      ...unclocked,
      platforms: unclocked.platforms.filter((p) => p.id !== 'gb'),
    };

    void it('never lets you cross the chasm on the rings alone', () => {
      for (const reel1 of [0, 12, 24]) {
        for (const a1 of [10, 40]) {
          for (const up of [true, false]) {
            for (const reel2 of [0, 10, 24]) {
              for (const a2 of [20, 45, 70]) {
                const solo: Part = {
                  clones: [],
                  finalPlayer: [
                    { kind: 'runTo', x: 2190 },
                    { kind: 'face', dir: 1 },
                    { kind: 'chain', action: 'fire', up: true },
                    { kind: 'chain', action: 'reel', ticks: reel1 },
                    { kind: 'waitForSwing', dir: 1, angleDeg: a1 },
                    { kind: 'chain', action: 'release' },
                    { kind: 'chain', action: 'fire', up },
                    ...(reel2 > 0
                      ? [
                          {
                            kind: 'chain' as const,
                            action: 'reel' as const,
                            ticks: reel2,
                          },
                        ]
                      : []),
                    { kind: 'pump', times: 3, dir: 1 },
                    { kind: 'waitForSwing', dir: 1, angleDeg: a2 },
                    { kind: 'chain', action: 'release' },
                    { kind: 'wait', ticks: 40 },
                    { kind: 'runTo', x: 3780, maxTicks: 600 },
                  ],
                };
                assert.equal(
                  escapes(noGate, 1, solo),
                  false,
                  `R1 ${reel1}/${a1}°, R2 ${up ? '45°' : 'level'} ${reel2}/${a2}°`
                );
              }
            }
          }
        }
      }
    });

    void it('closes GB before you can bring your own shot at TBB across', () => {
      // You light TBB from echo 2's spot (or level from the stair) as late
      // as you can, then swing across on the hanging echo the moment it's
      // ready: GB has shut by the time you reach it.
      const crossing = span.finalPlayer.slice(1);
      for (const shot of [
        [
          { kind: 'runTo', x: 2009 },
          { kind: 'face', dir: 1 },
          { kind: 'waitUntil', tick: 240 },
          { kind: 'fire', up: true, arrow: 'resonance' },
        ],
        [
          { kind: 'runTo', x: 1880 },
          { kind: 'jumpTo', x: 1940 },
          { kind: 'jumpTo', x: 2030 },
          { kind: 'face', dir: 1 },
          { kind: 'waitUntil', tick: 220 },
          { kind: 'fire', arrow: 'resonance' },
          { kind: 'runTo', x: 2080 },
        ],
      ] satisfies WaypointAction[][]) {
        const own: Part = {
          clones: [hanger],
          finalPlayer: [...shot, ...crossing],
        };
        assert.equal(escapes(unclocked, 1, own), false);
        // You do cross the chasm, and stall at the shut gate.
        const x = furthest(unclocked, 1, own);
        assert.ok(x > 3300 && x < 3400, `stopped at ${x}`);
      }
    });

    void it('needs two echoes: one can’t light TBB and then hang in time', () => {
      for (const t of [0, 60, 120]) {
        const both: Part = {
          clones: [
            {
              actions: [
                { kind: 'runTo', x: 2009 },
                { kind: 'face', dir: 1 },
                { kind: 'waitUntil', tick: t },
                { kind: 'fire', up: true, arrow: 'resonance' },
                ...hanger.actions,
              ],
            },
          ],
          finalPlayer: [
            { kind: 'waitUntil', tick: t + 200 },
            ...span.finalPlayer.slice(1),
          ],
        };
        assert.equal(escapes(unclocked, 1, both), false, `shot at ${t}`);
        const x = furthest(unclocked, 1, both);
        assert.ok(x > 3300 && x < 3400, `shot at ${t}: stopped at ${x}`);
      }
    });

    void it('boxes the catwalk stair in echo glass, so echoes stay off it', () => {
      const climber: Part = {
        clones: [
          {
            actions: [
              { kind: 'runTo', x: 1870 },
              { kind: 'jumpTo', x: 1940 },
              { kind: 'jumpTo', x: 2030 },
              { kind: 'jumpTo', x: 1940 },
              { kind: 'jumpTo', x: 2030 },
              { kind: 'runTo', x: 2420 },
            ],
          },
        ],
        finalPlayer: [{ kind: 'wait', ticks: 300 }],
      };
      const highest = (level: LevelDef): number => {
        const { sol } = play(level, 1, climber);
        const sim = createInitialSimulation(
          level,
          sol.ghostRuns,
          'hooded-runner',
          {
            segment: 1,
          }
        );
        let feet = 999;
        for (const inp of sol.winningInputs) {
          if (sim.status !== 'running') break;
          stepSimulation(sim, inp);
          const echo = sim.ghosts[0]!;
          if (echo.onGround) feet = Math.min(feet, echo.y + 38);
        }
        return feet;
      };
      assert.equal(highest(unclocked), 440);
      // With only the sheet under the first step it hopped on from the side.
      const sheetOnly: LevelDef = {
        ...unclocked,
        platforms: unclocked.platforms.filter(
          (p) => p.id !== 'lh-glass-2w' && p.id !== 'lh-glass-2e'
        ),
      };
      assert.ok(highest(sheetOnly) <= 120);
    });
  });

  void describe('segment 3 · the lock ladder', () => {
    const lock: WaypointAction[] = [
      { kind: 'runTo', x: 4080 },
      { kind: 'waitForLaser', laserId: 'lc1', on: false },
    ];
    const footEcho = {
      actions: [
        ...lock,
        { kind: 'runTo', x: 4568 },
        { kind: 'wait', ticks: 10 },
      ] satisfies WaypointAction[],
    };
    const toB3: WaypointAction[] = [
      { kind: 'jumpTo', x: 4840 },
      { kind: 'runTo', x: 5090 },
      { kind: 'jumpTo', x: 5300 },
      { kind: 'runTo', x: 5440 },
      { kind: 'jumpTo', x: 5620 },
      { kind: 'runTo', x: 5700 },
      { kind: 'wait', ticks: 5 },
    ];

    void it('keeps the arrow step out of reach from W3 without the second echo', () => {
      for (const sx of [4620, 4660, 4700]) {
        for (const jx of [4720, 4760]) {
          const ownStep: Part = {
            clones: [footEcho],
            finalPlayer: [
              { kind: 'wait', ticks: 60 },
              ...lock,
              { kind: 'runTo', x: 4510 },
              { kind: 'jumpTo', x: 4568 },
              { kind: 'jumpTo', x: 4620 },
              { kind: 'runTo', x: sx },
              { kind: 'face', dir: 1 },
              { kind: 'fire', up: true, arrow: 'resonance' },
              { kind: 'runTo', x: jx - 40 },
              { kind: 'jumpTo', x: jx },
              ...toB3,
            ],
          };
          assert.equal(escapes(unclocked, 2, ownStep), false, `${sx} ${jx}`);
        }
      }
    });

    void it('needs the step on top of W3: two echoes stacked at its foot fall short', () => {
      const stack: Part = {
        clones: [
          footEcho,
          {
            actions: [
              { kind: 'wait', ticks: 15 },
              ...lock,
              { kind: 'runTo', x: 4510 },
              { kind: 'jumpTo', x: 4568 },
              { kind: 'wait', ticks: 10 },
            ],
          },
        ],
        finalPlayer: [
          { kind: 'wait', ticks: 60 },
          ...lock,
          { kind: 'runTo', x: 4470 },
          { kind: 'jumpTo', x: 4530 },
          { kind: 'jumpTo', x: 4568 },
          { kind: 'jumpTo', x: 4760 },
          ...toB3,
        ],
      };
      assert.equal(escapes(unclocked, 2, stack), false);
    });
  });

  void describe('segment 4 · the clock reach', () => {
    void it('is too wide to jump without the frozen echo', () => {
      const leap: Part = {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 6150, maxTicks: 400 },
          { kind: 'runTo', x: 6206 },
          { kind: 'jumpTo', x: 6600 },
          { kind: 'runTo', x: 7600, maxTicks: 600 },
        ],
      };
      const { sol } = play(unclocked, 3, leap);
      assert.equal(sol.escaped, false);
      assert.match(sol.failReason, /Fell/);
    });

    void it('freezes echo 1 mid-jump over the pit as world geometry', () => {
      const reach = SEGMENTS[3]!;
      const { sol } = play(DAILY_039, 3, reach);
      const sim = createInitialSimulation(
        DAILY_039,
        sol.ghostRuns,
        'hooded-runner',
        {
          segment: 3,
        }
      );
      let frozeAt = -1;
      for (const inp of sol.winningInputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, inp);
        if (sim.events.includes('clone-fractured:0:stall')) frozeAt = sim.tick;
      }
      assert.equal(sim.status, 'escaped');
      assert.equal(frozeAt, 181);
      const stone = sim.ghosts[0]!;
      assert.equal(stone.strain, 'stall');
      // Over the pit (x 6200–6560), its head well above the lips.
      assert.ok(stone.x > 6300 && stone.x + 28 < 6420);
      assert.ok(stone.y + 38 < 400);
    });
  });
});
