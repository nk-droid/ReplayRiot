import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAGE_121,
  STAGE_121_ROUTES as R,
  STAGE_121_SOLUTION,
} from '../shared/chambers/stage121';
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

const GOLD = { x: 1800, y: 280 };

/** Solves a script and replays it, logging events and who took the gold. */
const play = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_121, script);
  const sim = createInitialSimulation(
    STAGE_121,
    sol.ghostRuns,
    'hooded-runner'
  );
  const log: string[] = [];
  const takers: string[] = [];
  const near = (a: { x: number; y: number }) =>
    Math.hypot(a.x + 14 - GOLD.x, a.y + 19 - GOLD.y) <= 30;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    log.push(...sim.events.map((e) => `${sim.tick} ${e}`));
    if (sim.events.includes('gold-fragment-collected')) {
      takers.push(
        sim.ghosts.some((g) => g.alive && near(g)) ? 'echo' : 'runner'
      );
    }
  }
  return { sol, sim, log, takers };
};

/** No echo dies, is shot or shattered, and you live. */
const noDeaths = (log: string[]) =>
  assert.ok(
    !log.some((e) => /clone-(died|shot|shattered|lost)|player-died/.test(e)),
    log.filter((e) => /died|shot|shattered|lost/.test(e)).join(', ')
  );

const ticksOf = (log: string[], event: RegExp): number[] =>
  log.filter((e) => event.test(e)).map((e) => Number(e.split(' ')[0]));

/** After the courier and the ringer: east past the shaft to stun BT2. */
const GOLD_RUN: WaypointAction[] = [
  ...R.toShaft,
  { kind: 'runTo', x: 1560 },
  { kind: 'face', dir: 1 },
  { kind: 'waitUntil', tick: 520 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 1700 },
  { kind: 'wait', ticks: 40 },
  { kind: 'jumpTo', x: 1720 },
  { kind: 'wait', ticks: 4 },
  { kind: 'jumpTo', x: 1800 },
  { kind: 'wait', ticks: 4 },
  { kind: 'runTo', x: 1745 },
  { kind: 'runTo', x: 1230 },
  ...R.ride,
];

void describe('stage 121 Pollinators', () => {
  void it('the main solution: a lured bat wakes the courier, a baited one clears the shaft', () => {
    const { sol, log, takers } = play(STAGE_121_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    noDeaths(log);
    const v = verifyRun(STAGE_121, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped, v.failReason);
    sol.ghostRuns.forEach((_, drop) => {
      const fewer = sol.ghostRuns.filter((__, i) => i !== drop);
      assert.ok(
        !verifyRun(STAGE_121, fewer, sol.winningInputs).escaped,
        `echo ${drop + 1} is needed`
      );
    });
    // BT1's dive rings BL1, which wakes the stalled courier; it holds TS1.
    const [ring1] = ticksOf(log, /bell-ring:bl1$/);
    const [stall] = ticksOf(log, /clone-fractured:0:stall/);
    assert.ok(stall !== undefined && ring1 !== undefined && stall < ring1);
    assert.ok(log.includes(`${ring1} clone-purified:0`));
    assert.ok(log.some((e) => /bell-pulse:bl1:160:bat-bt1/.test(e)));
    // BL2 breaks all three panes before the runner reaches GP1.
    assert.ok(log.some((e) => /bell-pulse:bl2:160:bat-bt2/.test(e)));
    assert.ok(log.some((e) => / glass-break:gp3$/.test(e)));
    // The gold isn't free on the main path.
    assert.deepEqual(takers, []);
  });

  void it('the gold: a stunned BT2 is a stool up to the bouquet shelf', () => {
    const { sol, log, takers } = play({
      clones: STAGE_121_SOLUTION.clones.slice(0, 1).concat([
        {
          actions: [...R.lure, ...R.toBasket, ...R.bellPulls(12)],
        },
      ]),
      finalPlayer: GOLD_RUN,
    });
    assert.deepEqual(takers, ['runner']);
    assert.ok(log.some((e) => /bat-stunned:bt2/.test(e)));
    assert.ok(log.some((e) => /bat-landed:bt2/.test(e)));
    noDeaths(log);
    // Echo 2's hops keep BL2 ringing every 90 ticks, so the next lift is
    // clear too: the panes' 360-tick regrow lands on a ring.
    assert.ok(sol.escaped, sol.failReason);
    const rings = ticksOf(log, /bell-ring:bl2$/);
    rings.slice(1).forEach((t, i) => assert.equal(t - rings[i]!, 90));
  });

  void it('the gold is no plain jump from the floor beside the shelf', () => {
    const hops = (from: number, dir: -1 | 1): WaypointAction[] => [
      { kind: 'runTo', x: from },
      { kind: 'jumpTo', x: from + dir * 40 },
      { kind: 'jump' },
    ];
    const { log, takers } = play({
      clones: STAGE_121_SOLUTION.clones,
      finalPlayer: [
        ...R.toShaft,
        ...hops(1740, 1),
        ...hops(1745, 1),
        ...hops(1860, -1),
        ...hops(1855, -1),
        ...hops(1800, 1),
      ],
    });
    assert.deepEqual(takers, []);
    noDeaths(log);
  });

  void it('no echo: the runner can press TS1 but not reach G1 in time', () => {
    const { sol, sim, log } = play({
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 600 },
        { kind: 'jumpTo', x: 650 },
        { kind: 'runTo', x: 897 },
        { kind: 'runTo', x: 620 },
        { kind: 'runTo', x: 690, maxTicks: 120 },
        { kind: 'runTo', x: 1300, maxTicks: 300 },
      ],
    });
    assert.ok(log.some((e) => /timer-on:ts1/.test(e)));
    assert.ok(!sol.escaped);
    assert.ok(sim.player.x + 14 < 700);
  });

  void it('one echo: the runner can lure BT1, but the basket is a trap', () => {
    const { sol, sim, log } = play({
      clones: STAGE_121_SOLUTION.clones.slice(0, 1),
      finalPlayer: [
        ...R.lure,
        ...R.toBasket,
        { kind: 'wait', ticks: 30 },
        { kind: 'jumpTo', x: 1150 },
        { kind: 'jumpTo', x: 1130 },
        { kind: 'runTo', x: 1230 },
        ...R.ride,
      ],
    });
    assert.ok(log.some((e) => /bell-ring:bl2$/.test(e)));
    assert.ok(!sol.escaped);
    const p = sim.player;
    assert.ok(p.x + 14 > 1150 && p.x + 14 < 1240 && p.y + 38 === 330);
  });
});
