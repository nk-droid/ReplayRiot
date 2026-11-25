import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_JUMP, INPUT_RIGHT, type InputBitmask } from '../shared/api';
import { arcNodeLive } from '../shared/belfry';
import { DAILY_052, DAILY_052_SOLUTION } from '../shared/chambers/daily052';
import { waterLive } from '../shared/electricWater';
import { gearHound } from '../shared/hounds';
import type { LevelDef, WaterDef } from '../shared/levels';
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

/**
 * Daily 52 · Live Current places no gold or other secret. These checks pin
 * the circuit (three links, each relay passing on only what it is fed), the
 * order (both hounds fried in the live canal, then the last link), and the
 * shortcuts found in the build stay closed: tying early and swimming past
 * hounds in the dead canal (the doc's deep canal let you), breaching over a
 * hound with no glass lip, feeding an echo to a hound in the mouth, Stun
 * Arrows, and jumping P2 to E without the drawbridge. Last, the engine
 * field it adds: `WaterDef.killsMedium`.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;
type Run = {
  sim: SimulationState;
  at: Record<string, number>;
  escaped: boolean;
};

const [LINK1, LINK2] = DAILY_052_SOLUTION.clones;
const ECHO1 = LINK1?.actions ?? [];
const ECHO2 = LINK2?.actions ?? [];
const RUNNER = DAILY_052_SOLUTION.finalPlayer;

/** You on the deck's east end at ES, facing R2 (before any waiting). */
const AT_ES = RUNNER.slice(
  0,
  RUNNER.findIndex((a) => a.kind === 'waitForSentinel')
);
const TIE: WaypointAction[] = [
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'tie' },
];
/** Through the grate, the swim, the quay and the exit. */
const SWIM_OUT = RUNNER.slice(
  RUNNER.findIndex((a) => a.kind === 'runTo' && a.x === 1525)
);
/** Echo 2 without the bait: it stays on P2 after cutting the rope. */
const ECHO2_HOME: WaypointAction[] = [
  ...ECHO2.slice(
    0,
    ECHO2.findIndex((a) => a.kind === 'waitForDrawbridge')
  ),
  { kind: 'wait', ticks: 900 },
];

const run = (level: LevelDef, part: Part): Run => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  const escaped = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, escaped };
};

const withCanal = (patch: (w: WaterDef) => WaterDef): Partial<LevelDef> => ({
  water: (DAILY_052.water ?? []).map(patch),
});

/** The doc's canal: 120 px deep (bed 500) and no glass lip. */
const deepCanal: LevelDef = {
  ...DAILY_052,
  platforms: DAILY_052.platforms.map((p) =>
    p.id === 'lc-bed' ? { ...p, y: 500, height: 40 } : p
  ),
  ...withCanal((w) => ({ ...w, height: 120 })),
  currents: (DAILY_052.currents ?? []).map((c) => ({ ...c, height: 120 })),
};
const noLip: LevelDef = {
  ...DAILY_052,
  platforms: DAILY_052.platforms.filter((p) => p.id !== 'lc-lip'),
};
const noPane: LevelDef = {
  ...DAILY_052,
  platforms: DAILY_052.platforms.filter((p) => p.id !== 'lc-echo-pane'),
};
const docQuiver: LevelDef = { ...DAILY_052, quiver: { stun: 4, resonance: 2 } };
const asleepOnly: LevelDef = {
  ...DAILY_052,
  ...withCanal((w) => ({ ...w, killsMedium: false })),
};

/** You tie link 3 at once (or once H2 is gone), wait, then swim for it. */
const early = (wait: number, bait: boolean, afterH2 = false): Part => ({
  clones: [{ actions: ECHO1 }, { actions: bait ? ECHO2 : ECHO2_HOME }],
  finalPlayer: [
    ...AT_ES,
    ...(afterH2
      ? [
          {
            kind: 'waitForSentinel' as const,
            sentinelId: 'H2',
            gone: true,
            maxTicks: 900,
          },
          { kind: 'wait' as const, ticks: 12 },
        ]
      : []),
    ...TIE,
    { kind: 'wait', ticks: wait },
    ...SWIM_OUT,
  ],
});

/** How many of the tie-early timings (21 waits, bait or not) escape. */
const earlyEscapes = (level: LevelDef): number => {
  let n = 0;
  for (let wait = 0; wait <= 400; wait += 20) {
    if (run(level, early(wait, true)).escaped) n += 1;
    if (run(level, early(wait, false)).escaped) n += 1;
  }
  return n;
};

void describe('Daily 52 · Live Current', () => {
  void it('wires three links, fries both hounds, then closes the circuit', () => {
    const { sim, at, escaped } = run(DAILY_052, DAILY_052_SOLUTION);
    assert.equal(escaped, true);
    assert.equal(at['level-escaped'], 744);
    // Link 1 (N to R1), link 2 (R1's node to R2): each relay lights in turn.
    assert.equal(at['chain-tied:0:socket:R1s'], 145);
    assert.equal(at['socket-on:R1s'], 143);
    assert.equal(at['chain-tied:1:socket:R2s'], 206);
    assert.equal(at['socket-on:R2s'], 204);
    // The rope, a Resonance Arrow from P2 at 45°; the bridge falls 1.2 s.
    assert.equal(at['shot-fired:1:resonance:45'], 226);
    assert.equal(at['rope-cut:DB'], 268);
    assert.equal(at['drawbridge-down:DB'], 340);
    // Both hounds charge off the quay at E and fry in the live canal.
    assert.equal(at['sentinel-destroyed:H2:water'], 496);
    assert.equal(at['sentinel-destroyed:H1:water'], 551);
    // Then link 3: the water dies and the gate opens.
    assert.equal(at['socket-on:ES'], 568);
    assert.equal(at['chain-tied:-1:socket:ES'], 570);
    assert.ok(sim.activeSwitches['ES']);
    assert.equal(arcNodeLive(sim, 'N-dip'), false, 'the dip is cut');
    assert.equal(arcNodeLive(sim, 'N'), true, 'N still feeds link 1');
    const canal = (DAILY_052.water ?? [])[0]!;
    assert.equal(waterLive(sim, canal), false);
    assert.ok(sim.sentinels.every((s) => s.chained?.gone));
  });

  void it('passes on only what a relay is fed: link 2 alone lights nothing', () => {
    // Echo 2 ties R1's dead node at R2's socket; no link 1 behind it.
    const { at, escaped } = run(DAILY_052, {
      clones: [{ actions: ECHO2_HOME }],
      finalPlayer: [{ kind: 'wait', ticks: 400 }],
    });
    assert.equal(escaped, false);
    assert.ok(at['chain-tied:0:socket:R2s'] !== undefined);
    assert.equal(at['socket-on:R2s'], undefined);
  });

  void it('catches you in the mouth if you tie early, as the deep canal did not', () => {
    // Tie at once (bait or no bait) and swim after 0–400 ticks: the hounds
    // land in the dead mouth and catch you. In the doc's 120 px canal they
    // stand on the bed under you, and every timing escaped.
    assert.equal(earlyEscapes(DAILY_052), 0);
    assert.equal(earlyEscapes(deepCanal), 42);
    const caught = run(DAILY_052, early(0, true));
    assert.ok(caught.at['sentinel-landed:H2'] !== undefined, 'in dead water');
    assert.equal(caught.at['player-died:sentinel'], 537);
  });

  void it('is not enough to fry one hound', () => {
    for (let wait = 0; wait <= 400; wait += 20) {
      const r = run(DAILY_052, early(wait, true, true));
      assert.equal(r.escaped, false, `wait ${wait}`);
      assert.ok(r.at['sentinel-destroyed:H2:water'] !== undefined);
      assert.equal(r.at['sentinel-destroyed:H1:water'], undefined);
    }
  });

  void it('roofs the mouth: with no glass lip you breach over the hounds', () => {
    assert.equal(earlyEscapes(noLip), 40);
  });

  void it('keeps echoes out of the mouth: none is fed to a hound', () => {
    // You tie early; echo 2 baits, then steps onto the grate (it dies in
    // the live canal in its own take). In the final run it lands in dead
    // water, H1 eats it and dozes 3 s, and you follow it in.
    const fed = (level: LevelDef, at: number, lag: number): Run =>
      run(level, {
        clones: [
          { actions: ECHO1 },
          {
            actions: [
              ...ECHO2.slice(0, -1),
              { kind: 'waitUntil', tick: at },
              { kind: 'runTo', x: 1525 },
              { kind: 'wait', ticks: 300 },
            ],
          },
        ],
        finalPlayer: [
          ...AT_ES,
          ...TIE,
          { kind: 'waitUntil', tick: at + lag },
          ...SWIM_OUT,
        ],
      });
    let open = 0;
    for (const at of [580, 620, 660, 700]) {
      for (let lag = 32; lag <= 80; lag += 16) {
        assert.equal(fed(DAILY_052, at, lag).escaped, false);
        if (fed(noPane, at, lag).escaped) open += 1;
      }
    }
    assert.equal(open, 16, 'every timing escaped with no echo glass');
    const doc = fed(noPane, 580, 40);
    assert.equal(doc.at['clone-devoured:1:H1'], 643);
  });

  void it('hands out no Stun Arrows: stunning each hound as it lands fails', () => {
    // No bait: the quay hounds charge you in the water one at a time, and
    // you stun each as it growls in the dead mouth.
    const stun = (wait: number): Part => ({
      clones: [{ actions: ECHO1 }, { actions: ECHO2_HOME }],
      finalPlayer: [
        ...AT_ES,
        ...TIE,
        { kind: 'wait', ticks: wait },
        { kind: 'runTo', x: 1525 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForHound', id: 'H2', mode: 'growl', maxTicks: 300 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 30 },
        { kind: 'waitForHound', id: 'H1', mode: 'growl', maxTicks: 300 },
        { kind: 'fire' },
        ...SWIM_OUT.slice(1),
      ],
    });
    let doc = 0;
    for (let wait = 0; wait <= 160; wait += 8) {
      assert.equal(run(DAILY_052, stun(wait)).escaped, false);
      if (run(docQuiver, stun(wait)).escaped) doc += 1;
    }
    assert.equal(doc, 8, "the doc's four Stun Arrows let you through");
  });

  void it('needs the drawbridge: no jump reaches E from P2', () => {
    // Echoes stand at P2's lip (R2 still dead), one or two high; you climb
    // on top and jump with every run-up and hold.
    let best = 0;
    for (const tower of [false, true]) {
      for (const lip of [1130, 1140, 1150]) {
        const stand: WaypointAction[] = [
          ...ECHO1.slice(0, 2),
          { kind: 'runTo', x: 860 },
          { kind: 'jumpTo', x: 1074 },
          { kind: 'runTo', x: lip },
          { kind: 'wait', ticks: 1200 },
        ];
        const climb: WaypointAction[] = [
          ...stand.slice(0, 4),
          { kind: 'wait', ticks: 60 },
          { kind: 'runTo', x: lip - 40 },
          { kind: 'jumpTo', x: lip, maxTicks: 120 },
          { kind: 'wait', ticks: 1200 },
        ];
        const pre: WaypointAction[] = [
          ...stand.slice(0, 4),
          { kind: 'wait', ticks: 160 },
          { kind: 'runTo', x: lip - 40 },
          { kind: 'jumpTo', x: lip, maxTicks: 120 },
          ...(tower
            ? [{ kind: 'jumpTo' as const, x: lip, maxTicks: 120 }]
            : []),
        ];
        const sol = solveLevelWithScript(DAILY_052, {
          clones: tower
            ? [{ actions: stand }, { actions: climb }]
            : [{ actions: stand }],
          finalPlayer: pre,
        });
        for (let k = 0; k < 12; k += 1) {
          const tail: InputBitmask[] = [];
          for (let i = 0; i < k; i += 1) tail.push(INPUT_RIGHT);
          for (let i = 0; i < 30; i += 1) tail.push(INPUT_RIGHT | INPUT_JUMP);
          for (let i = 0; i < 90; i += 1) tail.push(INPUT_RIGHT);
          const sim = createInitialSimulation(DAILY_052, sol.ghostRuns);
          for (const inp of [...sol.winningInputs, ...tail]) {
            if (sim.status !== 'running') break;
            stepSimulation(sim, inp);
            const p = sim.player;
            // Feet at or above E's top: how far east?
            if (p.alive && p.y + 38 <= 340) best = Math.max(best, p.x + 28);
            if (p.y > 345) break;
          }
        }
      }
    }
    assert.ok(best > 1400 && best < 1450, `${best}`);
  });

  void it('fries hounds only with killsMedium: without it they sleep and wake', () => {
    // Plain electric water puts a hound to sleep on the bed; 2 s after the
    // last link it wakes in the dead mouth.
    const { at } = run(asleepOnly, DAILY_052_SOLUTION);
    assert.equal(at['sentinel-destroyed:H2:water'], undefined);
    assert.equal(at['sentinel-stunned:H2'], 496);
    assert.equal(at['sentinel-woke:H2'], at['socket-on:ES']! + 119);
  });
});

/**
 * `WaterDef.killsMedium` in a lab: a floor (top 400) west of a pool x
 * 400–560 (surface 420, bed 520) charged by node n on its bed, which a
 * crate on plate P cuts. A gear hound patrols the floor's east end and
 * charges you, standing on the far floor, off the edge into the pool.
 */
const lab = (killsMedium: boolean, cut: boolean): LevelDef => ({
  id: 'fry-lab',
  dayLabel: 'Lab',
  title: 'Fry Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  width: 960,
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 580, y: 362 },
  platforms: [
    { id: 'west', x: 0, y: 400, width: 400, height: 140, style: 'stone' },
    { id: 'bed', x: 400, y: 520, width: 160, height: 20, style: 'stone' },
    { id: 'east', x: 560, y: 400, width: 400, height: 140, style: 'stone' },
  ],
  switches: [
    {
      id: 'p',
      x: 100,
      y: 400,
      width: 60,
      color: 'amber',
      label: 'P',
      wirePoints: [],
    },
  ],
  lasers: [],
  spikes: [],
  crates: cut ? [{ id: 'k', x: 110, y: 360, size: 40 }] : [],
  sentinels: [
    gearHound({ id: 'h', x: 300, y: 400, minX: 260, maxX: 380, dir: 1 }),
  ],
  key: null,
  exit: {
    x: -500,
    y: -500,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  water: [
    {
      id: 'w',
      x: 400,
      y: 420,
      width: 160,
      height: 100,
      lethal: 'electric',
      chargedBy: 'n',
      ...(killsMedium ? { killsMedium: true } : {}),
    },
  ],
  arcNodes: [{ id: 'n', x: 540, y: 505, r: 12, cutBySwitchIds: ['p'] }],
});

const charge = (
  level: LevelDef
): { sim: SimulationState; at: Record<string, number> } => {
  const sim = createInitialSimulation(level, []);
  const at: Record<string, number> = {};
  for (let t = 0; t < 300 && sim.status === 'running'; t += 1) {
    stepSimulation(sim, 0);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  return { sim, at };
};

void describe('Electric water · killsMedium (daily 52)', () => {
  void it('a hound charging off the floor into live water is destroyed', () => {
    const { sim, at } = charge(lab(true, false));
    assert.ok(at['hound-off-edge:h'] !== undefined);
    const fried = Object.keys(at).find((e) =>
      e.startsWith('sentinel-fried:h:')
    );
    assert.ok(fried, 'fried');
    assert.equal(at['sentinel-destroyed:h:water'], at[fried]);
    assert.equal(sim.sentinels[0]!.chained?.gone, true);
    assert.ok(sim.sentinels[0]!.y > 540, 'out of play');
  });

  void it('without the field it only sleeps on the bed', () => {
    const { sim, at } = charge(lab(false, false));
    assert.ok(at['sentinel-stunned:h'] !== undefined);
    assert.equal(at['sentinel-destroyed:h:water'], undefined);
    assert.equal(sim.sentinels[0]!.chained?.gone, false);
  });

  void it('dead (cut) water is just water: the hound lands on the bed', () => {
    const { sim, at } = charge(lab(true, true));
    assert.ok(at['sentinel-landed:h'] !== undefined);
    assert.equal(at['sentinel-destroyed:h:water'], undefined);
    assert.equal(sim.sentinels[0]!.y, 520 - 22);
  });
});
