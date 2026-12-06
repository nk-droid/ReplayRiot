import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_090, DAILY_090_SOLUTION } from '../shared/chambers/daily090';
import {
  createCrownState,
  crownBeaconReady,
  crownPointsCarriedInto,
} from '../shared/crownPoints';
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
  verifySegmentedRun,
} from '../shared/simulation';

/**
 * daily-090 · The Rift Crown places no gold or other secret. These checks
 * pin both segments (the Undercroft's three points kept by the world: the
 * sunk iron crate, the tied counterweight, the latch behind the regrowing
 * pane; then the Crown's two momentary points, a Stall on the node and a
 * timer, lined up with your walk through the Gate) and keep the shortcuts
 * found in the build shut: held points at the beacon, one echo for the
 * Undercroft (the gallery needs a step; whoever ties W2 is stuck in the
 * well, and Quick-Release undoes it), anchors, the decoy crate, Stun
 * before Heavy, one echo for the Crown (with the doc's node by the shaft
 * it worked), you lighting Hours yourself, and stopping in the Hall. The
 * daily-090 engine piece (`crownPoints.ts`: held vs kept, the beacon's
 * `requires.kept`, kept points carried into the next segment) gets checks
 * of its own.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const SEG = DAILY_090_SOLUTION.segments!;
const seg = (i: number): Part => SEG[i]!;

/** Solves one segment's script and replays it, stamping each event's tick. */
const run = (part: Part, s: number, level: LevelDef = DAILY_090) => {
  const sol = solveLevelWithScript(level, part, s);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment: s,
  });
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs, {
    segment: s,
  }).escaped;
  return { sol, sim, at, verified };
};

const wait = (ticks: number): WaypointAction => ({ kind: 'wait', ticks });

const echo1 = seg(0).clones[0]!.actions;
const echo2 = seg(0).clones[1]!.actions;
const runner0 = seg(0).finalPlayer;
const echoA = seg(1).clones[0]!.actions;

const overSump: WaypointAction[] = [
  { kind: 'runTo', x: 440 },
  { kind: 'jumpTo', x: 640 },
  { kind: 'runTo', x: 760 },
  { kind: 'jumpTo', x: 840 },
];
/** Into the well by R2, hook W2 at 45°, reel it onto the plate. */
const drawW2: WaypointAction[] = [
  ...overSump,
  { kind: 'runTo', x: 1150, maxTicks: 400 },
  { kind: 'runTo', x: 1214, maxTicks: 60 },
  wait(30),
  { kind: 'runTo', x: 1204, maxTicks: 60 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 16 },
];
/** The runner's way to the Reliquary floor (the scripted run's opening). */
const toReliquary = runner0.slice(0, 13);
/** Up the shaft, west over the Crown floor to the lip. */
const toLip: WaypointAction[] = [
  { kind: 'rideVent', x: 2660, feetY: 440, maxTicks: 400 },
  { kind: 'runTo', x: 2560, maxTicks: 100 },
  { kind: 'runTo', x: 1836, maxTicks: 400 },
];
const bloomHop: WaypointAction[] = [
  { kind: 'jumpTo', x: 1690 },
  { kind: 'jumpTo', x: 1480 },
];

void describe('Daily 90 · The Rift Crown', () => {
  void it('escapes in 2238 ticks, verified, and every echo is needed', () => {
    const sol = solveLevelWithScript(DAILY_090, DAILY_090_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.deepEqual(
      sol.segments?.map((r) => r.winningInputs.length),
      [1066, 1172]
    );
    const v = verifySegmentedRun(DAILY_090, sol.segments ?? []);
    assert.equal(v.escaped, true, v.failReason);
    assert.equal(v.ticks, 2238);
    SEG.forEach((part, s) => {
      part.clones.forEach((_, c) => {
        const short = {
          ...part,
          clones: part.clones.filter((__, j) => j !== c),
        };
        assert.equal(
          run(short, s).sol.escaped,
          false,
          `segment ${s} echo ${c}`
        );
      });
    });
  });

  void it('B1 wants three kept points; the Crown starts with them kept', () => {
    assert.deepEqual(crownPointsCarriedInto(DAILY_090, 1), [
      'cp-tide',
      'cp-iron',
      'cp-glass',
    ]);
    assert.deepEqual(createCrownState(DAILY_090, 1)?.lamps, {
      'cp-tide': 'kept',
      'cp-iron': 'kept',
      'cp-glass': 'kept',
      'cp-static': 'dark',
      'cp-hours': 'dark',
    });
    const sim = createInitialSimulation(DAILY_090, [], 'hooded-runner', {
      segment: 0,
    });
    assert.equal(crownBeaconReady(sim), false);
  });
});

void describe('Daily 90 · The Undercroft', () => {
  void it('the crate sinks on Tide, W2 is tied down, the latch holds: B1', () => {
    const { at, sim, verified } = run(seg(0), 0);
    assert.equal(verified, true);
    assert.equal(at['chain-hooked:0:crate:ic1'], 212);
    assert.equal(at['crown-kept:cp-tide'], 264);
    assert.equal(at['chain-tied:1:ring:r2'], 422);
    assert.equal(at['crown-kept:cp-iron'], 422);
    assert.equal(at['glass-break:pane'], 831);
    assert.equal(at['target-lit:l-g'], 871);
    assert.equal(at['crown-kept:cp-glass'], 871);
    assert.equal(at['beacon-lit:0'], 1066);
    assert.equal(sim.crates.find((c) => c.id === 'ic1')?.y, 880);
  });

  void it('held is not kept: an echo on the plate, a timer, a chain in hand', () => {
    // Echo 1 stands on P-T, echo 2 ties W2, you light the timer T-G and
    // stand on B1: three lit lamps, two of them only held. B1 stays dark.
    const timerRun: WaypointAction[] = [
      ...toReliquary,
      { kind: 'runTo', x: 2420, maxTicks: 300 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'runTo', x: 2560, maxTicks: 200 },
      wait(30),
    ];
    const held = run(
      {
        clones: [
          {
            actions: [
              { kind: 'runTo', x: 440 },
              { kind: 'jumpTo', x: 600 },
            ],
          },
          { actions: echo2 },
        ],
        finalPlayer: timerRun,
      },
      0
    );
    assert.equal(held.at['target-lit:t-g'], 854);
    assert.equal(Math.round(held.sim.player.x + 14), 2560);
    assert.deepEqual(held.sim.crown?.lamps, {
      'cp-tide': 'held',
      'cp-iron': 'kept',
      'cp-glass': 'held',
      'cp-static': 'dark',
      'cp-hours': 'dark',
    });
    assert.equal(held.at['beacon-lit:0'], undefined);
    // Echo 2 holds W2 down and never ties it: Iron held, B1 dark.
    const hand = run(
      {
        clones: [{ actions: echo1 }, { actions: [...drawW2, wait(10)] }],
        finalPlayer: runner0,
      },
      0
    );
    assert.equal(hand.at['crown-held:cp-iron'], 373);
    assert.equal(hand.at['crown-kept:cp-iron'], undefined);
    assert.equal(hand.at['crown-kept:cp-glass'], 871);
    assert.equal(hand.at['beacon-lit:0'], undefined);
    assert.equal(hand.sol.escaped, false);
  });

  void it('one echo: no step to the gallery, and from the floor no fold', () => {
    // You sink the crate on your way, echo 2 ties W2: nobody is left to
    // be the step. A jump under the gallery never reaches M-a's face,
    // whenever the Heavy Arrow leaves the bow.
    for (const k of [0, 6, 12, 18, 24, 30]) {
      const solo: WaypointAction[] = [
        ...overSump,
        { kind: 'runTo', x: 840 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 22 },
        { kind: 'chain', action: 'release' },
        wait(20),
        ...toReliquary.slice(5),
        { kind: 'runTo', x: 2150, maxTicks: 400 },
        { kind: 'face', dir: 1 },
        { kind: 'jumpTo', x: 2150, maxTicks: 1 },
        wait(k),
        { kind: 'fire', arrow: 'heavy' },
        wait(90),
      ];
      const r = run({ clones: [{ actions: echo2 }], finalPlayer: solo }, 0);
      assert.ok(
        Object.keys(r.at).some((e) => e.startsWith('shot-fired:-1:heavy')),
        `fired ${k}`
      );
      assert.equal(r.at['mirror-bounce:ma'], undefined, `jump ${k}`);
      assert.equal(r.at['glass-break:pane'], undefined, `jump ${k}`);
    }
    // The floor's highest jump is 18 px short of the gallery (feet 777.6).
    const jump = run(
      {
        clones: [],
        finalPlayer: [
          ...toReliquary,
          { kind: 'runTo', x: 2100, maxTicks: 400 },
          { kind: 'jump' },
          wait(5),
        ],
      },
      0
    );
    assert.equal(jump.sim.player.y + 38, 880);
  });

  void it('whoever ties W2 is stuck in the well; Quick-Release undoes Iron', () => {
    const stuck = run(
      {
        clones: [{ actions: echo1 }],
        finalPlayer: [
          ...drawW2,
          { kind: 'chain', action: 'tie' },
          wait(10),
          { kind: 'jumpTo', x: 1265 },
          { kind: 'jumpTo', x: 1320 },
          { kind: 'jumpTo', x: 1180 },
          wait(30),
        ],
      },
      0
    );
    assert.equal(stuck.at['crown-kept:cp-iron'], 382);
    assert.equal(stuck.sim.player.y + 38, 1070);
    assert.equal(stuck.sim.crown?.lamps['cp-iron'], 'kept');
    const recall = run(
      {
        clones: [{ actions: echo1 }],
        finalPlayer: [
          ...drawW2,
          { kind: 'chain', action: 'tie' },
          wait(10),
          { kind: 'chain', action: 'recall' },
          wait(60),
          { kind: 'jumpTo', x: 1250 },
          { kind: 'jumpTo', x: 1320 },
          wait(30),
        ],
      },
      0
    );
    assert.equal(recall.at['chain-untied:-1:-1'], 393);
    assert.equal(recall.at['crown-dark:cp-iron'], 394);
    assert.equal(recall.sim.player.y + 38, 880);
  });

  void it('anchors snap on iron; Stun before Heavy snaps on the pane', () => {
    const anchor = run(
      {
        clones: [],
        finalPlayer: [
          ...toReliquary,
          { kind: 'runTo', x: 2000, maxTicks: 400 },
          { kind: 'face', dir: 1 },
          { kind: 'fire', up: true, arrow: 'anchor' },
          wait(40),
          { kind: 'chain', action: 'fire', up: true },
          wait(30),
        ],
      },
      0
    );
    assert.equal(anchor.at['arrow-snap:2206:659'], 789);
    assert.equal(anchor.at['chain-clank:-1:2205:660'], 819);
    const stun = run(
      {
        clones: seg(0).clones,
        finalPlayer: runner0.map((a): WaypointAction =>
          a.kind === 'fire' && a.arrow === 'heavy' ? { kind: 'fire' } : a
        ),
      },
      0
    );
    assert.equal(stun.at['arrow-snap:2362:640'], 825);
    assert.equal(stun.at['target-lit:l-g'], undefined);
    assert.equal(stun.at['beacon-lit:0'], undefined);
  });

  void it('the wooden decoy floats: never on Tide, never fished out', () => {
    // After echo 1 sinks the iron crate, push the wooden one into the sump.
    const r = run(
      {
        clones: [{ actions: echo1 }],
        finalPlayer: [
          { kind: 'waitUntil', tick: 300 },
          { kind: 'runTo', x: 165 },
          { kind: 'jumpTo', x: 65 },
          { kind: 'runTo', x: 60 },
          { kind: 'runTo', x: 700, maxTicks: 400 },
          wait(30),
        ],
      },
      0
    );
    const wc = r.sim.crates.find((c) => c.id === 'wc')!;
    // It floats 16 px proud of the bank: a hook from the bank flies over.
    assert.equal(wc.y, 864);
    assert.ok(wc.x > 560 && wc.x < 800);
    assert.equal(r.sim.crates.find((c) => c.id === 'ic1')?.y, 880);
  });
});

void describe('Daily 90 · The Crown', () => {
  void it('echo A stalls past bloom 2, echo B rings Hours, the Gate opens', () => {
    const { at, verified } = run(seg(1), 1);
    assert.equal(verified, true);
    assert.equal(at['clone-fractured:0:stall'], 650);
    assert.equal(at['crown-held:cp-static'], 651);
    assert.equal(at['clone-purified:0'], 733);
    assert.equal(at['shot-fired:1:stun:0'], 722);
    assert.equal(at['crown-held:cp-hours'], 791);
    assert.equal(at['crown-dark:cp-hours'], 1030);
    assert.equal(at['level-escaped'], 1172);
  });

  void it('one echo for both: the doc’s node by the shaft let it; here not', () => {
    const lone = (fireAt: number, start: number, toNode: WaypointAction[]) => [
      { kind: 'waitUntil', tick: start } as WaypointAction,
      { kind: 'rideVent', x: 2660, maxTicks: 400 } as WaypointAction,
      { kind: 'runTo', x: 2545, maxTicks: 100 } as WaypointAction,
      { kind: 'face', dir: -1 } as WaypointAction,
      { kind: 'waitUntil', tick: fireAt } as WaypointAction,
      { kind: 'fire' } as WaypointAction,
      ...toNode,
      wait(10),
    ];
    const hall: WaypointAction[] = [
      { kind: 'runTo', x: 1000, maxTicks: 300 },
      { kind: 'waitForCrusher', id: 'kh1', phase: 'slam' },
      { kind: 'waitForCrusher', id: 'kh1', phase: 'up' },
      { kind: 'runTo', x: 600, maxTicks: 300 },
      { kind: 'waitForCrusher', id: 'kh2', phase: 'slam' },
      { kind: 'waitForCrusher', id: 'kh2', phase: 'up' },
      { kind: 'runTo', x: 160, maxTicks: 900 },
    ];
    const runner: WaypointAction[] = [
      ...toLip,
      { kind: 'waitForBloom', id: 'bl', until: 'opens', maxTicks: 600 },
      ...bloomHop,
      ...hall,
    ];
    // The doc's node (2280) a short walk from the perch: one echo lights
    // Hours, stalls while it still rings, and you walk through.
    const docNode: LevelDef = {
      ...DAILY_090,
      riftFields: (DAILY_090.riftFields ?? []).map((f) => ({
        ...f,
        rect: { ...f.rect, x: 2200 },
        nodeAt: { x: 2280, y: f.nodeAt.y },
      })),
      lamps: (DAILY_090.lamps ?? []).map((l) => ({ ...l, x: 2280 })),
    };
    const doc = run(
      {
        clones: [
          {
            actions: lone(400, 200, [
              { kind: 'runTo', x: 2280, maxTicks: 200 },
            ]),
          },
        ],
        finalPlayer: runner,
      },
      1,
      docNode
    );
    assert.equal(doc.at['crown-held:cp-hours'], 493);
    assert.equal(doc.at['crown-held:cp-static'], 534);
    assert.equal(doc.at['level-escaped'], 975);
    // Here the node is past the pit: a lone echo must wait for a bloom,
    // and Hours (240 ticks) is out before it stalls (best tried: 49 short).
    const toNode: WaypointAction[] = [
      { kind: 'runTo', x: 1836, maxTicks: 400 },
      { kind: 'waitForBloom', id: 'bl', until: 'opens', maxTicks: 600 },
      ...bloomHop,
      { kind: 'runTo', x: 1380, maxTicks: 100 },
    ];
    for (const [start, fireAt] of [
      [230, 520],
      [170, 520],
      [90, 520],
    ] as const) {
      const r = run(
        {
          clones: [{ actions: lone(fireAt, start, toNode) }],
          finalPlayer: [wait(1300)],
        },
        1
      );
      const off = r.at['crown-dark:cp-hours'] ?? 0;
      const on = r.at['crown-held:cp-static'] ?? 0;
      assert.ok(off > 0 && on - off >= 49, `${start}/${fireAt}: ${off} ${on}`);
    }
  });

  void it('you can’t light Hours yourself: out of reach, or out of time', () => {
    // From the perch, Hours is out long before you reach the Gate.
    for (const w of [0, 60, 120]) {
      const r = run(
        {
          clones: [{ actions: echoA }],
          finalPlayer: [
            { kind: 'rideVent', x: 2660, maxTicks: 400 },
            { kind: 'runTo', x: 2545, maxTicks: 100 },
            { kind: 'face', dir: -1 },
            wait(w),
            { kind: 'fire' },
            ...toLip.slice(2),
            { kind: 'waitForBloom', id: 'bl', until: 'opens', maxTicks: 600 },
            ...bloomHop,
            { kind: 'runTo', x: 1440, maxTicks: 100 },
            { kind: 'jumpTo', x: 1310 },
            { kind: 'runTo', x: 1250, maxTicks: 100 },
          ],
        },
        1
      );
      const off = r.at['crown-dark:cp-hours'] ?? 0;
      assert.ok(off > 0 && r.sim.tick - off >= 150, `${w}: ${off}`);
      assert.equal(r.sim.status, 'running');
    }
    // From the draft the bullseye is out of range.
    const draft = run(
      {
        clones: [],
        finalPlayer: [
          { kind: 'rideVent', x: 2645, feetY: 280, maxTicks: 400 },
          { kind: 'face', dir: -1 },
          { kind: 'fire' },
          wait(90),
        ],
      },
      1
    );
    assert.equal(draft.at['shot-fired:-1:stun:0'], 197);
    assert.equal(draft.at['target-lit:th'], undefined);
  });

  void it('Hours lit too early, or a stop in the Hall, fails', () => {
    const early = run(
      {
        clones: [
          seg(1).clones[0]!,
          {
            actions: seg(1).clones[1]!.actions.map((a): WaypointAction =>
              a.kind === 'waitUntil' && a.tick === 720
                ? { kind: 'waitUntil', tick: 560 }
                : a
            ),
          },
        ],
        finalPlayer: seg(1).finalPlayer,
      },
      1
    );
    assert.equal(early.at['crown-dark:cp-hours'], 870);
    assert.equal(early.sol.escaped, false);
    const stop = run(
      {
        clones: seg(1).clones,
        finalPlayer: [
          ...seg(1).finalPlayer.slice(0, -1),
          { kind: 'runTo', x: 1100, maxTicks: 200 },
          wait(60),
          { kind: 'runTo', x: 160, maxTicks: 900 },
        ],
      },
      1
    );
    assert.equal(stop.sim.failCause, 'crusher');
  });
});
