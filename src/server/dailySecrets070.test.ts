import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_070, DAILY_070_SOLUTION } from '../shared/chambers/daily070';
import { ledge } from '../shared/chambers/build';
import type { LevelDef } from '../shared/levels';
import { portalLit } from '../shared/portals';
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
 * daily-070 · Hall of Glass: no secrets (the doc places no gold). These
 * checks pin the capstone instead: one recording does two jobs (P1 as
 * written, P3 written backwards through the Mirror and ρ), the gallery
 * ring π lights only with the beam, P2 and P3, and the range carries
 * through it. Then every cheese found in the build stays closed: one echo
 * on the doc's wiring, a clean echo on a plain P3, a jump-shot at an open
 * vitrine, a shot from short of the lip, a dark ring, the doc's high shelf
 * and a lone anchor climb.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const [ECHO_1, ECHO_2] = DAILY_070_SOLUTION.clones;

/** Echo 1 as scripted, up to and including its walk into the arch. */
const toArch = ECHO_1!.actions.slice(0, -2);

/** Hold a direction for exactly n ticks. */
const hold = (dir: -1 | 1, ticks: number): WaypointAction => ({
  kind: 'runTo',
  x: dir * 9999,
  maxTicks: ticks,
});

/** Over both sorting pits on the echo-glass stones, onto EG3. */
const stones: WaypointAction[] = [
  { kind: 'runTo', x: 330 },
  { kind: 'jumpTo', x: 460 },
  { kind: 'jumpTo', x: 570 },
  { kind: 'jumpTo', x: 680 },
  { kind: 'runTo', x: 740 },
  { kind: 'jumpTo', x: 889 },
];

/** Echo 2's walk to P2 without shooting. */
const toP2: WaypointAction[] = [
  ...stones,
  { kind: 'jumpTo', x: 1040 },
  { kind: 'runTo', x: 1470, maxTicks: 400 },
  { kind: 'wait', ticks: 10 },
];

/** You: up GB and GL while P1 is held, to a stance on GL. */
const climb = (stance: number): WaypointAction[] => [
  { kind: 'runTo', x: 1280, maxTicks: 400 },
  { kind: 'waitForSwitch', switchId: 'p1', maxTicks: 400 },
  { kind: 'jumpTo', x: 1370 },
  { kind: 'jumpTo', x: 1450 },
  { kind: 'runTo', x: stance },
];

/** You turn Q2 yourself: two 45° shots from the now glass at x 850. */
const turnQ2: WaypointAction[] = [
  { kind: 'runTo', x: 850, maxTicks: 400 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true },
  { kind: 'wait', ticks: 30 },
  { kind: 'fire', up: true },
];

/** The shot once π glows, then out through ρ to the exit. */
const shotAndOut: WaypointAction[] = [
  { kind: 'waitForSwitch', switchId: 'p3', maxTicks: 800 },
  { kind: 'face', dir: 1 },
  { kind: 'fire' },
  { kind: 'wait', ticks: 60 },
  { kind: 'runTo', x: 2420, maxTicks: 600 },
  { kind: 'runTo', x: 2540, maxTicks: 200 },
];

const verified = (level: LevelDef, part: Part): boolean => {
  const sol = solveLevelWithScript(level, part);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
};

type Replay = { sim: SimulationState; log: Array<[number, string]> };

/** Records the part's clones and replays your inputs, logging events. */
const replay = (
  level: LevelDef,
  part: Part,
  each?: (sim: SimulationState) => void
): Replay => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const log: Array<[number, string]> = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) log.push([sim.tick, e]);
    each?.(sim);
  }
  return { sim, log };
};

const tickOf = (log: Replay['log'], event: string): number =>
  log.find(([, e]) => e === event)?.[0] ?? -1;

const ungated = (level: LevelDef): LevelDef => ({
  ...level,
  portals: (level.portals ?? []).map((p) => ({ id: p.id, a: p.a, b: p.b })),
});

void describe('Daily 70 · Hall of Glass', () => {
  void it('plays the capstone: one recording, both hands', () => {
    let maxPane = 0;
    let onGlWhileP1 = false;
    const { sim, log } = replay(DAILY_070, DAILY_070_SOLUTION, (s) => {
      maxPane = Math.max(maxPane, s.glass['hg-gp']?.ticks ?? 0);
      if (s.player.groundId === 'hg-gl' && s.activeSwitches.p1) {
        onGlWhileP1 = true;
      }
    });
    assert.equal(sim.status, 'escaped');
    assert.equal(sim.tick, 1133);
    const sol = solveLevelWithScript(DAILY_070, DAILY_070_SOLUTION);
    assert.equal(
      verifyRun(DAILY_070, sol.ghostRuns, sol.winningInputs).escaped,
      true
    );
    // Echo 2 turns Q2 twice from EG3; the beam reaches RX.
    assert.equal(tickOf(log, 'prism-turn:q2:315:arrow'), 354);
    assert.equal(tickOf(log, 'prism-turn:q2:0:arrow'), 401);
    assert.equal(tickOf(log, 'receiver-lit:rx'), 401);
    // Echo 1 holds P1 for your climb (a 128-tick window), you're up in it.
    assert.equal(tickOf(log, 'switch-on:p1'), 543);
    assert.equal(tickOf(log, 'switch-off:p1'), 671);
    assert.ok(onGlWhileP1);
    // Echo 2 holds P2 from 504 to the end (echo 1 crossed it at 439).
    assert.deepEqual(log.filter(([, e]) => e.endsWith(':p2')).at(-1), [
      504,
      'switch-on:p2',
    ]);
    // The arch: Mirror 60 ticks in, off the pane before it breaks.
    assert.equal(tickOf(log, 'clone-fractured:0:mirror'), 756);
    assert.equal(tickOf(log, 'glass-crack:hg-gp'), 783);
    assert.equal(tickOf(log, 'glass-break:hg-gp'), -1);
    assert.ok(maxPane < 150);
    // Written backwards: it walks east into ρ and onto P3; π lights.
    assert.equal(tickOf(log, 'portal-pass:rho:a:g0'), 859);
    assert.equal(tickOf(log, 'switch-on:p3'), 864);
    assert.equal(tickOf(log, 'portal-pass:pi:a:shot'), 875);
    assert.equal(tickOf(log, 'mirror-bounce:m3'), 893);
    assert.equal(tickOf(log, 'mirror-bounce:m4'), 927);
    assert.equal(tickOf(log, 'target-lit:t3'), 934);
    // Only the arrow goes through π (you walk off GL under it).
    assert.deepEqual(
      log.filter(([, e]) => e.startsWith('portal-pass:pi')).map(([, e]) => e),
      ['portal-pass:pi:a:shot']
    );
    assert.equal(tickOf(log, 'portal-pass:rho:a:p'), 1103);
    // Nobody snagged; echo 1 is a Mirror on P3, echo 2 clean on P2.
    assert.ok(!log.some(([, e]) => e.startsWith('paradox-snag')));
    assert.deepEqual(
      sim.ghosts.map((g) => [g.alive, g.strain]),
      [
        [true, 'mirror'],
        [true, 'none'],
      ]
    );
  });

  void it('pins both echoes at the shot (on the doc wiring one did it all)', () => {
    // One echo: P1 for your climb, then the arch and P3. You turn Q2.
    const oneEcho: Part = {
      clones: [ECHO_1!],
      finalPlayer: [...turnQ2, ...climb(1550), ...shotAndOut],
    };
    assert.equal(verified(DAILY_070, oneEcho), false);
    const docWiring: LevelDef = {
      ...DAILY_070,
      portals: (DAILY_070.portals ?? []).map((p) =>
        p.id === 'pi' ? { ...p, requiredSwitchIds: ['rx', 'p3'] } : p
      ),
    };
    assert.equal(verified(docWiring, oneEcho), true);
  });

  void it('needs a Mirror on P3: a clean echo walks straight there', () => {
    const clean: Part = {
      clones: [
        {
          actions: [
            ...toArch.slice(0, -1),
            { kind: 'runTo', x: 2450, maxTicks: 600 },
            { kind: 'wait', ticks: 10 },
          ],
        },
        ECHO_2!,
      ],
      finalPlayer: DAILY_070_SOLUTION.finalPlayer,
    };
    assert.equal(verified(DAILY_070, clean), false);
    const plainP3: LevelDef = {
      ...DAILY_070,
      switches: DAILY_070.switches.map((s) => ({ ...s, mirrorOnly: false })),
    };
    assert.equal(verified(plainP3, clean), true);
  });

  void it('seals πb, M3, M4 and T3 in the vitrine', () => {
    const open: LevelDef = {
      ...DAILY_070,
      platforms: DAILY_070.platforms.filter((p) => !p.id.startsWith('hg-case')),
    };
    // Alone: through ρ to IL's east end, jump and fire at M3's band.
    const jumpShot = (delay: number): Part => ({
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 2585, maxTicks: 800 },
        { kind: 'face', dir: 1 },
        // Still rising after `delay` ticks: loose a level shot.
        { kind: 'jumpTo', x: 2589, maxTicks: delay },
        { kind: 'fire' },
        { kind: 'wait', ticks: 120 },
      ],
    });
    const lit = (level: LevelDef, part: Part): boolean =>
      Boolean(replay(level, part).sim.targetsLit.t3);
    const delays = [20, 22, 24, 26];
    assert.ok(delays.some((d) => lit(open, jumpShot(d))));
    assert.ok(delays.every((d) => !lit(DAILY_070, jumpShot(d))));
  });

  void it('limits the range: only GL’s eastern third reaches T3', () => {
    // GB always out and π always lit: only your stance matters.
    const free: LevelDef = {
      ...ungated(DAILY_070),
      platforms: DAILY_070.platforms.map((p) =>
        p.id === 'hg-gb'
          ? {
              id: p.id,
              x: p.x,
              y: p.y,
              width: p.width,
              height: 20,
              style: 'stone',
            }
          : p
      ),
    };
    const shootFrom = (stance: number): boolean =>
      Boolean(
        replay(free, {
          clones: [],
          finalPlayer: [
            ...climb(stance).filter((a) => a.kind !== 'waitForSwitch'),
            { kind: 'face', dir: 1 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 100 },
          ],
        }).sim.targetsLit.t3
      );
    assert.equal(shootFrom(1450), false);
    assert.equal(shootFrom(1500), false);
    assert.equal(shootFrom(1515), true);
    assert.equal(shootFrom(1560), true);
  });

  void it('keeps π dark until P3 holds: an early shot flies past', () => {
    let darkAtShot = false;
    const { log, sim } = replay(
      DAILY_070,
      {
        clones: DAILY_070_SOLUTION.clones,
        finalPlayer: [
          ...climb(1550),
          { kind: 'waitUntil', tick: 700 },
          { kind: 'face', dir: 1 },
          { kind: 'fire' },
          { kind: 'wait', ticks: 100 },
        ],
      },
      (s) => {
        if (s.tick === 702) {
          darkAtShot = !portalLit(DAILY_070.portals![0]!, s.activeSwitches);
        }
      }
    );
    assert.ok(darkAtShot);
    assert.ok(log.some(([t, e]) => t >= 700 && e.startsWith('shot-fired:-1')));
    assert.ok(!log.some(([, e]) => e.startsWith('portal-pass:pi')));
    assert.equal(sim.targetsLit.t3 ?? 0, 0);
  });

  void it('sorts the echoes onto the cyan stones', () => {
    // Recorded walking the amber floor, an echo falls through it.
    const { sim } = replay(DAILY_070, {
      clones: [{ actions: [{ kind: 'runTo', x: 1100, maxTicks: 400 }] }],
      finalPlayer: [{ kind: 'wait', ticks: 400 }],
    });
    assert.equal(sim.ghosts[0]!.alive, false);
    // Recorded hopping, it crosses both pits with no drift.
    const { log } = replay(DAILY_070, {
      clones: [{ actions: toP2 }],
      finalPlayer: [{ kind: 'wait', ticks: 600 }],
    });
    assert.ok(!log.some(([, e]) => e.startsWith('snag-drift')));
    assert.ok(log.some(([, e]) => e === 'switch-on:p2'));
  });

  void it('keeps P1 low enough that its echo never snags', () => {
    const onP1: Part = {
      clones: [
        {
          actions: [
            ...stones,
            { kind: 'jumpTo', x: 1040 },
            { kind: 'runTo', x: 1610, maxTicks: 400 },
            { kind: 'jumpTo', x: 1670 },
            { kind: 'jumpTo', x: 1740 },
            { kind: 'wait', ticks: 150 },
          ],
        },
      ],
      finalPlayer: [{ kind: 'wait', ticks: 700 }],
    };
    const real = replay(DAILY_070, onP1).log;
    assert.ok(real.some(([, e]) => e === 'switch-on:p1'));
    assert.ok(!real.some(([, e]) => e.startsWith('clone-fractured')));
    // The doc's shelf: 120 px up, over a 60 px step. Its echo stalls.
    const docShelf: LevelDef = {
      ...DAILY_070,
      platforms: [
        ...DAILY_070.platforms.filter((p) => p.id !== 'hg-sh'),
        {
          id: 'doc-sh',
          x: 1700,
          y: 360,
          width: 80,
          height: 20,
          style: 'stone',
          solidFor: 'echoes',
        },
        ledge('doc-st', 1640, 420, 60),
      ],
      switches: DAILY_070.switches.map((s) =>
        s.id === 'p1' ? { ...s, y: 360 } : s
      ),
    };
    const doc = replay(docShelf, onP1).log;
    assert.ok(doc.some(([, e]) => e === 'switch-on:p1'));
    assert.ok(doc.some(([, e]) => e === 'clone-fractured:0:stall'));
  });

  void it('wants 60 ≤ the arch wait < 150, and the rest written backwards', () => {
    const withTail = (tail: WaypointAction[]): Part => ({
      clones: [{ actions: [...toArch, ...tail] }, ECHO_2!],
      finalPlayer: DAILY_070_SOLUTION.finalPlayer,
    });
    // 150 ticks on the pane: it breaks under echo 1.
    const late = replay(
      DAILY_070,
      withTail([{ kind: 'wait', ticks: 150 }, hold(-1, 97)])
    );
    assert.ok(late.log.some(([, e]) => e === 'glass-break:hg-gp'));
    assert.equal(late.sim.ghosts[0]!.alive, false);
    assert.notEqual(late.sim.status, 'escaped');
    // Gone before the ring fills: still clean, it walks west (into SH).
    const early = replay(
      DAILY_070,
      withTail([{ kind: 'wait', ticks: 20 }, hold(-1, 97)])
    );
    assert.ok(!early.log.some(([, e]) => e === 'clone-fractured:0:mirror'));
    assert.ok(early.sim.ghosts[0]!.x < 1880);
    assert.notEqual(early.sim.status, 'escaped');
    // Recorded pressing right: the reflection walks back west.
    const right = replay(
      DAILY_070,
      withTail([{ kind: 'wait', ticks: 70 }, hold(1, 97)])
    );
    assert.equal(right.sim.ghosts[0]!.strain, 'mirror');
    assert.ok(right.sim.ghosts[0]!.x < 1880);
    assert.notEqual(right.sim.status, 'escaped');
  });

  void it('counts Q2’s hits across actors: three send the beam off RX', () => {
    const three: Part = {
      clones: [
        ECHO_1!,
        {
          actions: [
            ...stones,
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 30 },
            { kind: 'fire', up: true },
            { kind: 'wait', ticks: 30 },
            { kind: 'fire', up: true },
            ...toP2.slice(stones.length),
          ],
        },
      ],
      finalPlayer: DAILY_070_SOLUTION.finalPlayer,
    };
    const { sim, log } = replay(DAILY_070, three);
    assert.ok(log.some(([, e]) => e === 'prism-turn:q2:45:arrow'));
    assert.ok(log.some(([, e]) => e === 'receiver-out:rx'));
    assert.notEqual(sim.status, 'escaped');
  });

  void it('lets you turn Q2 yourself from the now glass (equal)', () => {
    const yours: Part = {
      clones: [ECHO_1!, { actions: toP2 }],
      finalPlayer: [...turnQ2, ...climb(1550), ...shotAndOut],
    };
    assert.equal(verified(DAILY_070, yours), true);
  });

  void it('gives a lone anchor climb no way onto GL', () => {
    // Anchor into GL's underside or end faces, hook it, swing, let go.
    let highest = 999;
    const stances: Array<[number, -1 | 1]> = [
      [1270, 1],
      [1290, 1],
      [1690, -1],
    ];
    for (const [hand, dir] of stances) {
      for (const reel of [20, 45]) {
        for (const pumps of [1, 3]) {
          replay(
            DAILY_070,
            {
              clones: [],
              finalPlayer: [
                { kind: 'runTo', x: hand, maxTicks: 600 },
                { kind: 'face', dir },
                { kind: 'fire', up: true, arrow: 'anchor' },
                { kind: 'wait', ticks: 30 },
                { kind: 'chain', action: 'fire', up: true },
                { kind: 'chain', action: 'reel', ticks: reel },
                { kind: 'pump', times: pumps, dir },
                { kind: 'waitForSwing', dir, angleDeg: 10 },
                { kind: 'chain', action: 'release' },
                { kind: 'wait', ticks: 60 },
              ],
            },
            (s) => {
              if (s.player.onGround) {
                highest = Math.min(highest, s.player.y + 38);
              }
            }
          );
        }
      }
    }
    assert.equal(highest, 480);
  });
});
