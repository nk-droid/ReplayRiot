import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import {
  STAGE_121,
  STAGE_121_ROUTES as R,
  STAGE_121_SOLUTION,
} from '../shared/chambers/stage121';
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

const GOLD = { x: 455, y: 255 };

/** Solves a script and replays it, logging events and who took the gold. */
const play = (script: LevelSolutionScript, level: LevelDef = STAGE_121) => {
  const sol = solveLevelWithScript(level, script);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner');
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

/** No echo dies, is shot or shattered. */
const noEchoDeaths = (log: string[]) =>
  assert.ok(
    !log.some((e) => /clone-(died|shot|shattered|lost)/.test(e)),
    log.filter((e) => /died|shot|shattered|lost/.test(e)).join(', ')
  );

const ticksOf = (log: string[], event: RegExp): number[] =>
  log.filter((e) => event.test(e)).map((e) => Number(e.split(' ')[0]));

const COURIER = STAGE_121_SOLUTION.clones.slice(0, 1);
/** The ringer's screen-1 drag, then on through G1 (courier replaying). */
const DRAG_THROUGH: WaypointAction[] = [
  ...R.drag,
  { kind: 'waitForSwitch', switchId: 'ts1' },
  ...R.toPulpit,
];

void describe('stage 121 Pollinators', () => {
  void it('the main solution: a dragged bat wakes the courier, a bound one clears the shaft', () => {
    const { sol, log, takers } = play(STAGE_121_SOLUTION);
    assert.ok(sol.escaped, sol.failReason);
    noEchoDeaths(log);
    const v = verifyRun(STAGE_121, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped, v.failReason);
    sol.ghostRuns.forEach((_, drop) => {
      const fewer = sol.ghostRuns.filter((__, i) => i !== drop);
      assert.ok(
        !verifyRun(STAGE_121, fewer, sol.winningInputs).escaped,
        `echo ${drop + 1} is needed`
      );
    });
    // Echo 2 hooks BT1 and reels it down through BL1's grille: the dragged
    // bat rings the bell after the courier has stalled, and wakes it.
    assert.ok(log.some((e) => / chain-hooked:1:bat:bt1$/.test(e)));
    const [stall] = ticksOf(log, /clone-fractured:0:stall/);
    const [ring1] = ticksOf(log, /bell-pulse:bl1:160:bat-bt1$/);
    assert.ok(stall !== undefined && ring1 !== undefined && stall < ring1);
    assert.ok(log.includes(`${ring1} clone-purified:0`));
    assert.ok(log.some((e) => /timer-pressed:ts1/.test(e)));
    // Then it binds BT2 to BL2 from the pulpit: a ring every 90 ticks.
    assert.ok(log.some((e) => / chain-bound:1:bat:bt2:bell:bl2:/.test(e)));
    const rings = ticksOf(log, /bell-pulse:bl2:160:bat-bt2$/);
    assert.ok(rings.length >= 3, rings.join(','));
    rings.slice(1).forEach((t, i) => assert.equal(t - rings[i]!, 90));
    assert.ok(log.includes(`${rings[0]} glass-break:gp3`));
    // No bell rings by any other striker.
    assert.ok(
      !log.some((e) => /bell-pulse:bl\d:\d+:(?!bat-)/.test(e)),
      'only bats ring the bells'
    );
    // The gold isn't taken on the main path.
    assert.deepEqual(takers, []);
  });

  void it('the gold: a stunned BT1 is a stool under the fragment', () => {
    const { sol, log, takers } = play({
      clones: STAGE_121_SOLUTION.clones,
      finalPlayer: [...R.gold, ...R.throughG1, ...R.ride],
    });
    assert.deepEqual(takers, ['runner']);
    assert.ok(log.some((e) => / bat-stunned:bt1$/.test(e)));
    assert.ok(log.some((e) => / bat-landed:bt1$/.test(e)));
    noEchoDeaths(log);
    assert.ok(sol.escaped, sol.failReason);
  });

  void it('the gold is no plain jump from the floor', () => {
    const hops: WaypointAction[] = [];
    for (let x = 380; x <= 470; x += 6) {
      hops.push({ kind: 'runTo', x }, { kind: 'jump' });
    }
    hops.push(
      { kind: 'runTo', x: 360 },
      { kind: 'jumpTo', x: 470 },
      { kind: 'runTo', x: 476 },
      { kind: 'jumpTo', x: 380 }
    );
    const { log, takers } = play({
      clones: STAGE_121_SOLUTION.clones,
      finalPlayer: hops,
    });
    assert.deepEqual(takers, []);
    noEchoDeaths(log);
  });

  void it('no echo: you can press TS1 but not reach G1 before it shuts', () => {
    const { sol, sim, log } = play({
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 626 },
        { kind: 'jumpTo', x: 655 },
        { kind: 'runTo', x: 897 },
        { kind: 'runTo', x: 620 },
        { kind: 'runTo', x: 690, maxTicks: 120 },
        { kind: 'runTo', x: 1334, maxTicks: 300 },
      ],
    });
    assert.ok(log.some((e) => /timer-on:ts1/.test(e)));
    assert.ok(!sol.escaped);
    assert.ok(sim.player.x + 14 < 700);
  });

  void it('one echo: the binder is trapped in the pulpit, chain spent', () => {
    const { sol, sim, log } = play({
      clones: COURIER,
      finalPlayer: [
        ...DRAG_THROUGH,
        ...R.bind,
        { kind: 'runTo', x: 1080 },
        { kind: 'jump' },
        { kind: 'jumpTo', x: 1200 },
        { kind: 'jumpTo', x: 1000 },
        ...R.ride,
      ],
    });
    assert.ok(log.some((e) => / chain-bound:-1:bat:bt2:bell:bl2:/.test(e)));
    assert.ok(log.some((e) => / glass-break:gp3$/.test(e)));
    assert.ok(!sol.escaped);
    const p = sim.player;
    assert.ok(p.x + 14 > 1070 && p.x + 14 < 1166 && p.y + 38 <= 290);
  });

  void it('one echo: a yank on BL2 from the pulpit leaves you stuck there', () => {
    for (const reel of [10, 60, 120]) {
      const { sol, sim, log } = play({
        clones: COURIER,
        finalPlayer: [
          ...DRAG_THROUGH,
          { kind: 'face', dir: 1 },
          { kind: 'chain', action: 'fire' },
          { kind: 'chain', action: 'reel', ticks: reel },
          { kind: 'wait', ticks: 30 },
          { kind: 'jumpTo', x: 1250 },
          { kind: 'runTo', x: 1334, maxTicks: 200 },
        ],
      });
      assert.ok(log.some((e) => / bell-pulse:bl2:160:chain$/.test(e)));
      assert.ok(!sol.escaped);
      assert.ok(sim.player.x + 14 < 1166 && sim.player.y + 38 <= 290);
    }
  });

  void it('one echo: BT2 reeled into the pulpit and stunned is no way out', () => {
    for (const t of [581, 623]) {
      const { sol, sim, log } = play({
        clones: COURIER,
        finalPlayer: [
          ...DRAG_THROUGH,
          { kind: 'waitUntil', tick: t },
          { kind: 'chain', action: 'fire' },
          { kind: 'chain', action: 'reel', ticks: 40 },
          { kind: 'chain', action: 'bind', up: true },
          { kind: 'fire' },
          { kind: 'wait', ticks: 30 },
          { kind: 'runTo', x: 1060 },
          { kind: 'jumpTo', x: 1090 },
          { kind: 'jumpTo', x: 1150 },
          { kind: 'jumpTo', x: 1190 },
        ],
      });
      assert.ok(log.some((e) => / chain-hooked:-1:bat:bt2$/.test(e)));
      assert.ok(
        log.some((e) => / bat-landed:bt2$/.test(e)),
        'a 20 px step'
      );
      assert.ok(!sol.escaped);
      assert.ok(sim.player.y + 38 <= 290 && sim.player.x + 14 < 1166);
    }
  });

  void it('one echo: BT1 led to the shaft on its chain never rings BL2', () => {
    const holdBt1 = R.drag.slice(0, -1);
    for (const x of [1100, 1220, 1260, 1334]) {
      const { sol, log } = play({
        clones: COURIER,
        finalPlayer: [
          ...holdBt1,
          { kind: 'waitForSwitch', switchId: 'ts1' },
          { kind: 'runTo', x },
          { kind: 'jump' },
          { kind: 'wait', ticks: 40 },
          { kind: 'jump' },
          ...R.ride,
        ],
      });
      assert.ok(!log.some((e) => /bell-ring:bl2/.test(e)), `at ${x}`);
      assert.ok(!sol.escaped);
    }
  });

  void it('one echo: two Heavy Arrows break two panes, and GP3 stops the ride', () => {
    const { sol, sim, log } = play({
      clones: COURIER,
      finalPlayer: [
        ...R.drag,
        { kind: 'waitForSwitch', switchId: 'ts1' },
        { kind: 'runTo', x: 1314 },
        { kind: 'waitForMover', moverId: 'm2', at: 'start' },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true, arrow: 'heavy' },
        { kind: 'wait', ticks: 150 },
        { kind: 'fire', up: true, arrow: 'heavy' },
        { kind: 'waitForMover', moverId: 'm2', at: 'end', maxTicks: 500 },
        { kind: 'runTo', x: 1590, maxTicks: 200 },
      ],
    });
    assert.ok(log.some((e) => / glass-break:gp1$/.test(e)));
    assert.ok(log.some((e) => / glass-break:gp2$/.test(e)));
    assert.ok(!log.some((e) => / glass-break:gp3$/.test(e)));
    assert.ok(!sol.escaped);
    assert.ok(sim.player.y + 38 > 120, 'never on the gallery');
  });

  void it('the bound bat keeps the panes broken for good', () => {
    // A ring every 90 ticks: the 360-tick regrow always lands on a ring.
    const { sim, log } = play({
      clones: STAGE_121_SOLUTION.clones,
      finalPlayer: [{ kind: 'wait', ticks: 1700 }],
    });
    const rings = ticksOf(log, /bell-pulse:bl2:160:bat-bt2$/);
    assert.ok(rings.length >= 12, rings.join(','));
    rings.slice(1).forEach((t, i) => assert.equal(t - rings[i]!, 90));
    for (const t of ticksOf(log, /glass-regrow:gp\d$/)) {
      assert.ok(rings.includes(t), `regrow at ${t} is rung down at once`);
    }
    assert.ok(
      Object.values(sim.glass).every((g) => g.phase === 'broken'),
      'all three panes gone at the end'
    );
  });

  void it('a rider held under an intact pane never gets past it', () => {
    // Anywhere on the deck, with no, one or two Heavy Arrows: the pane
    // squeezes you out into the air beside the shaft, never back above it.
    for (const x of [1302, 1318, 1334, 1350, 1364]) {
      for (const heavy of [0, 1, 2]) {
        for (const w of heavy === 2 ? [40, 100, 150, 220] : [0]) {
          const shots: WaypointAction[] = [];
          if (heavy > 0) {
            shots.push(
              { kind: 'face', dir: 1 },
              { kind: 'fire', up: true, arrow: 'heavy' }
            );
          }
          if (heavy > 1) {
            shots.push(
              { kind: 'wait', ticks: w },
              { kind: 'fire', up: true, arrow: 'heavy' }
            );
          }
          const { sol, log } = play({
            clones: COURIER,
            finalPlayer: [
              ...R.drag,
              { kind: 'waitForSwitch', switchId: 'ts1' },
              { kind: 'runTo', x },
              { kind: 'waitForMover', moverId: 'm2', at: 'start' },
              ...shots,
              { kind: 'waitForMover', moverId: 'm2', at: 'end', maxTicks: 600 },
              { kind: 'runTo', x: 1590, maxTicks: 200 },
            ],
          });
          assert.ok(!sol.escaped, `deck x ${x}, heavy ${heavy}, wait ${w}`);
          assert.ok(!log.some((e) => / glass-break:gp3$/.test(e)) || heavy > 1);
        }
      }
    }
  });

  void it('the bells are sealed: arrows and hooks from the floor never ring them', () => {
    // G1 open and no echoes: shots from every floor spot and jump height.
    // (With the cup's west wall and the massif's base taken away, the same
    // scan rings both bells.)
    const open: LevelDef = {
      ...STAGE_121,
      platforms: STAGE_121.platforms.filter((p) => p.id !== 'g1'),
    };
    const shots: Array<[string, InputBitmask, number]> = [
      ['arrow level', INPUT_FIRE, 1],
      ['arrow 45', INPUT_FIRE, 16],
      ['hook level', INPUT_CHAIN, 1],
      ['hook 45', INPUT_CHAIN | INPUT_JUMP, 1],
    ];
    let thrown = 0;
    for (let x = 300; x <= 1226; x += 22) {
      for (const dir of [INPUT_LEFT, INPUT_RIGHT]) {
        for (const lift of [0, 12, 24]) {
          for (const [name, bits, hold] of shots) {
            const sim = createInitialSimulation(open, [], 'hooded-runner');
            sim.player.x = x - 14;
            stepSimulation(sim, dir);
            for (let i = 0; i < lift; i += 1) stepSimulation(sim, INPUT_JUMP);
            const events: string[] = [];
            for (let i = 0; i < hold; i += 1) {
              stepSimulation(sim, bits);
              events.push(...sim.events);
            }
            for (let i = 0; i < 90 && sim.status === 'running'; i += 1) {
              stepSimulation(sim, INPUT_NONE);
              events.push(...sim.events);
            }
            if (events.some((e) => /^(shot|chain)-fired:-1:/.test(e))) {
              thrown += 1;
            }
            assert.ok(
              !events.some((e) => /bell-ring|chain-hooked:-1:bell/.test(e)),
              `${name} from x ${x} (${dir === INPUT_LEFT ? 'west' : 'east'}, jump ${lift})`
            );
          }
        }
      }
    }
    assert.ok(thrown > 1000, `thrown ${thrown}`);
  });
});
