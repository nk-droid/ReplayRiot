import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
} from '../shared/api';
import { campaignRegionOf, CAMPAIGN_CHAMBERS } from '../shared/campaign';
import { STAGE_078, STAGE_078_SOLUTION } from '../shared/chambers/stage078';
import { STAGE_079, STAGE_079_SOLUTION } from '../shared/chambers/stage079';
import {
  HOUND_CHARGE_TICKS,
  HOUND_DAZE_TICKS,
  HOUND_GROWL_TICKS,
  HOUND_RECOVER_TICKS,
  gearHound,
  houndSees,
} from '../shared/hounds';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * Gear hounds (`hounds.ts`, stage 78): the forward sight wedge, the growl
 * and charge, smashing wood, dazing on iron, stone and stalled echoes, the
 * pin, ignoring corrupted echoes, leaps only ahead, tethers that stop a
 * charge and a gnaw that runs only while it strains; then stages 78 and 79.
 */

const stone = (
  id: string,
  x: number,
  y: number,
  width: number,
  height = 540 - y
): PlatformDef => ({ id, x, y, width, height, style: 'stone' });

/** A floor at y 420 and one hound at x 900 (band 700–1100) facing west. */
const lab = (patch: Partial<LevelDef> = {}, spawnX = 60): LevelDef => ({
  id: 'hound-lab',
  dayLabel: 'Lab',
  title: 'Hound Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  width: 1920,
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: spawnX, y: 382 },
  platforms: [stone('floor', 0, 420, 1920)],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [gearHound({ id: 'h', x: 900, y: 420, minX: 700, maxX: 1100 })],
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
  ...patch,
});

/** Steps idle, collecting each tick's events. */
const run = (
  sim: SimulationState,
  ticks: number,
  input = INPUT_NONE
): string[][] => {
  const log: string[][] = [];
  for (let t = 0; t < ticks && sim.status === 'running'; t += 1) {
    stepSimulation(sim, input);
    log.push([...sim.events]);
  }
  return log;
};

/** The first tick (1-based, as `sim.tick`) an event starting `prefix` fired. */
const firstTick = (log: string[][], prefix: string): number =>
  log.findIndex((evs) => evs.some((e) => e.startsWith(prefix))) + 1;

void describe('Gear hounds', () => {
  void it('sees ahead in a 240 px ±20° wedge; never behind, never 90 px up; stone blocks it, crates do not', () => {
    const level = lab({
      platforms: [stone('floor', 0, 420, 1920), stone('pillar', 600, 300, 20)],
      crates: [{ id: 'c', x: 820, y: 380, size: 40, material: 'iron' }],
    });
    const sim = createInitialSimulation(level, []);
    const h = sim.sentinels[0]!;
    const me = sim.player;
    const at = (cx: number, feet: number) => {
      me.x = cx - 14;
      me.y = feet - 38;
      return houndSees(h, me, -1, level.platforms);
    };
    assert.equal(at(720, 420), true, 'ahead on its floor, past a crate');
    assert.equal(at(670, 420), true, '230 px ahead');
    assert.equal(at(640, 420), false, '260 px ahead: out of reach');
    assert.equal(at(1000, 420), false, 'behind it');
    assert.equal(at(700, 330), false, 'a walkway 90 px up is above the wedge');
    assert.equal(at(580, 420), false, 'behind the stone pillar');
  });

  void it('growls 0.5 s, charges 300 px/s for 1 s, then rests 1 s', () => {
    // You stand 200 px ahead and run away west: the charge can't catch you.
    const sim = createInitialSimulation(lab({}, 686), []);
    const modes: string[] = [];
    const xs: number[] = [];
    const log: string[][] = [];
    for (let t = 0; t < 160; t += 1) {
      stepSimulation(sim, INPUT_LEFT);
      log.push([...sim.events]);
      modes.push(sim.sentinels[0]!.hound!.mode);
      xs.push(sim.sentinels[0]!.x);
    }
    const growl = firstTick(log, 'hound-growl:h');
    const charge = firstTick(log, 'hound-charge:h:-1');
    assert.equal(growl, 1);
    // Growling ticks 1–30; the charge is called on the 30th and runs from 31.
    assert.equal(charge, growl + HOUND_GROWL_TICKS - 1);
    assert.equal(modes[charge - 1], 'charge');
    assert.equal(modes[charge - 1 + HOUND_CHARGE_TICKS], 'recover');
    assert.equal(
      modes[charge - 1 + HOUND_CHARGE_TICKS + HOUND_RECOVER_TICKS],
      'patrol'
    );
    assert.equal(sim.status, 'running', 'outran it');
    // 300 px/s × 1 s from x 900, then it rests where it stopped.
    assert.ok(Math.abs(xs[charge - 1 + HOUND_CHARGE_TICKS]! - 600) <= 1);
  });

  void it('smashes a stack of wooden crates and runs on, then dazes itself 1.5 s on iron', () => {
    const level = lab(
      {
        crates: [
          { id: 'w1', x: 780, y: 380, size: 40 },
          { id: 'w2', x: 780, y: 340, size: 40 },
          {
            id: 'iron',
            x: 700,
            y: 380,
            size: 40,
            material: 'iron',
            fixed: true,
          },
        ],
      },
      640
    );
    const sim = createInitialSimulation(level, []);
    const log = run(sim, 100);
    const smash = log.flat().filter((e) => e.startsWith('crate-smashed:'));
    assert.deepEqual(
      smash.map((e) => e.split(':')[1]).sort(),
      ['w1', 'w2'],
      'both crates of the stack'
    );
    const daze = firstTick(log, 'hound-dazed:h:iron');
    assert.ok(daze > 0);
    const h = sim.sentinels[0]!;
    assert.equal(h.x, 762, 'stopped flush against the desk');
    assert.equal(sim.status, 'running', 'you are safe behind iron');
    // Dazed: asleep (harmless, Light) for 90 ticks, then it sees you again
    // through the desk and slams it at once: the pin.
    const more = run(sim, HOUND_DAZE_TICKS + 60);
    const second =
      100 + more.findIndex((e) => e.includes('hound-dazed:h:iron')) + 1;
    // Asleep 90 ticks, wakes, growls 30, then slams the desk at once.
    assert.equal(second - daze, HOUND_DAZE_TICKS + HOUND_GROWL_TICKS + 1);
    assert.equal(sim.sentinels[0]!.x, 762);
  });

  void it('stone stops a charge too, and a patrol turns at a crate it never smashes', () => {
    // A 20 px curb: it sees you over it, charges, and dazes on the stone.
    const curb = createInitialSimulation(
      lab(
        {
          platforms: [
            stone('floor', 0, 420, 1920),
            stone('curb', 760, 400, 20, 20),
          ],
        },
        686
      ),
      []
    );
    const log = run(curb, 60);
    assert.ok(firstTick(log, 'hound-dazed:h:wall') > 0);
    assert.equal(curb.sentinels[0]!.x, 780 + 22);
    assert.equal(curb.status, 'running');
    // East it walks into a wooden crate on its patrol and turns round.
    const patrol = createInitialSimulation(
      lab({ crates: [{ id: 'w', x: 1000, y: 380, size: 40 }] }, 20),
      []
    );
    patrol.sentinels[0]!.hound!.facing = 1;
    run(patrol, 120);
    assert.equal(patrol.crates[0]!.y, 380, 'not smashed');
    assert.equal(patrol.sentinels[0]!.hound!.facing, -1, 'turned at it');
    assert.ok(patrol.sentinels[0]!.x < 1000 - 22);
  });

  void it('ignores corrupted echoes: a stalled echo is stone to it, not prey', () => {
    // Echo 0 walks into grey static in front of the hound and stalls there.
    const level = lab(
      {
        riftFields: [
          {
            id: 'g',
            rect: { x: 500, y: 300, w: 120, h: 120 },
            strain: 'stall',
            mode: 'static',
            nodeAt: { x: 560, y: 300 },
            nodeCoverable: false,
          },
        ],
        sentinels: [
          gearHound({ id: 'h', x: 1300, y: 420, minX: 600, maxX: 1300 }),
        ],
      },
      400
    );
    const walk: GhostRun = {
      inputs: [...Array(40).fill(INPUT_RIGHT), ...Array(400).fill(INPUT_NONE)],
      keyframes: [],
      label: 'e',
    } as unknown as GhostRun;
    const sim = createInitialSimulation(level, [walk]);
    sim.player.x = 20; // you, far behind it all
    const log = run(sim, 420);
    assert.ok(firstTick(log, 'clone-fractured:0:stall') > 0);
    const devoured = log.flat().some((e) => e.startsWith('clone-devoured'));
    assert.equal(devoured, false, 'never bitten');
    // Stall is stone: the patrolling hound turns at it (no growl at it).
    const stallTick = firstTick(log, 'clone-fractured:0:stall');
    const growls = log
      .slice(stallTick)
      .flat()
      .filter((e) => e === 'hound-growl:h');
    assert.equal(growls.length, 0);
  });

  void it('leaps only at someone ahead on a pass above it; tied short of the pass, it cannot leap', () => {
    const perch = {
      id: 'perch',
      x: 700,
      y: 330,
      width: 400,
      height: 24,
      style: 'ledge',
    } as const;
    // You on the perch behind it (east, it faces west): no growl.
    const behind = createInitialSimulation(
      lab({ platforms: [stone('floor', 0, 420, 1920), perch] }, 1000),
      []
    );
    behind.player.y = 292;
    const lb = run(behind, 20);
    assert.equal(firstTick(lb, 'hound-growl:h'), 0);
    // Ahead of it (west): growl, then a leap.
    const ahead = createInitialSimulation(
      lab({ platforms: [stone('floor', 0, 420, 1920), perch] }, 780),
      []
    );
    ahead.player.y = 292;
    const la = run(ahead, 40);
    assert.ok(firstTick(la, 'hound-leap:h') > 0);
  });

  void it('stage 78: H2 tied at T2 strains at the chain, gnaws only while it strains, and stops short of the perch', () => {
    const sol = solveLevelWithScript(STAGE_078, STAGE_078_SOLUTION);
    assert.ok(sol.escaped);
    const sim = createInitialSimulation(STAGE_078, sol.ghostRuns);
    let tied = -1;
    let woke = -1;
    let chewAtWake = -1;
    let freed = -1;
    let leashed = -1;
    let maxX = 0;
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      const evs = sim.events;
      const h2 = sim.sentinels.find((s) => s.id === 'h2')!;
      if (evs.some((e) => e.startsWith('chain-tied:1:post:t2')))
        tied = sim.tick;
      if (tied > 0 && woke < 0 && evs.includes('sentinel-woke:h2')) {
        woke = sim.tick;
        chewAtWake = sim.chain!.chains.find(
          (c) => c.phase === 'tied'
        )!.chewTicks;
      }
      if (evs.includes('hound-leashed:h2')) leashed = sim.tick;
      if (evs.includes('hound-gnawed-free:h2')) freed = sim.tick;
      if (tied > 0 && freed < 0) maxX = Math.max(maxX, h2.x);
      assert.ok(!evs.some((e) => e.startsWith('hound-leap:h2')), 'no leap');
    }
    assert.ok(tied > 0 && woke > tied && leashed > woke);
    assert.equal(chewAtWake, 0, 'no gnawing while dazed');
    assert.ok(freed - leashed >= 240, 'gnaws 4 s of straining');
    assert.ok(maxX < 1600 - 22, 'its chain stops it short of the perch');
  });

  void it('stage 78: clears, every echo is needed, no echo dies, H3 dazes itself on the stone echo', () => {
    const sol = solveLevelWithScript(STAGE_078, STAGE_078_SOLUTION);
    const v = verifyRun(STAGE_078, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_078, fewer, sol.winningInputs).escaped,
        false
      );
    }
    const sim = createInitialSimulation(STAGE_078, sol.ghostRuns);
    const all: string[] = [];
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      all.push(...sim.events);
    }
    assert.ok(!all.some((e) => /clone-(devoured|shot|shattered)/.test(e)));
    assert.ok(all.includes('crate-smashed:ww1:h2:1420:400'));
    assert.ok(all.includes('hound-dazed:h3:stall'));
    assert.equal(
      sim.goldFragmentCollected,
      false,
      'the gold is off the main path'
    );
  });

  void it('stage 78 secret: the gold on the ceiling shelf is a perch-end jump while H2 strains, and you still escape', () => {
    const fp = STAGE_078_SOLUTION.finalPlayer;
    const at = fp.findIndex((a) => a.kind === 'jumpTo' && a.x === 1660);
    const detour: WaypointAction[] = [
      { kind: 'runTo', x: 1614 },
      { kind: 'jumpTo', x: 1470 },
      { kind: 'jumpTo', x: 1660 },
    ];
    const sol = solveLevelWithScript(STAGE_078, {
      clones: STAGE_078_SOLUTION.clones,
      finalPlayer: [...fp.slice(0, at + 1), ...detour, ...fp.slice(at + 1)],
    });
    const v = verifyRun(STAGE_078, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped);
    const sim = createInitialSimulation(STAGE_078, sol.ghostRuns);
    for (const inp of sol.winningInputs) stepSimulation(sim, inp);
    assert.equal(sim.goldFragmentCollected, true);

    // Not free: from the floor beside the slab a full jump falls short.
    const floor = createInitialSimulation(STAGE_078, []);
    floor.player.x = 1515 - 14;
    floor.player.y = 382;
    floor.sentinels.forEach((s) => (s.y = 5000));
    run(floor, 60, INPUT_JUMP);
    assert.equal(floor.goldFragmentCollected, false);
  });

  void it('stage 78 needs both echoes: P1 (the bait) and the stone on P3 lock the door, and the one-echo route fails', () => {
    assert.deepEqual(STAGE_078.exit.requiredSwitchIds, ['p1', 'p3']);
    const p1 = STAGE_078.switches.find((w) => w.id === 'p1')!;
    const p3 = STAGE_078.switches.find((w) => w.id === 'p3')!;
    assert.equal(p3.stoneOnly, true, 'only a stalled echo holds P3');
    assert.equal(p1.enemyWeight, 'none', 'a sleeping hound never holds P1');
    // No statue (no spikes), and no crate can reach P1: the desks are
    // bolted and the barricade sits east of the bolted IC2.
    assert.equal(STAGE_078.spikes.length, 0);
    for (const c of STAGE_078.crates) {
      if (c.material === 'iron') assert.equal(c.fixed, true);
      else assert.ok(c.x > 1340, `${c.id} is east of IC2`);
    }
    // The worker makes echo 1's overtaking run itself, then does aisles 2
    // and 3; you stun H1 head-on and H3 yourself (spare Stun Arrows).
    const e2 = STAGE_078_SOLUTION.clones[1]!.actions;
    const from = e2.findIndex((a) => a.kind === 'runTo' && a.x === 1270);
    const worker: WaypointAction[] = [
      { kind: 'jumpTo', x: 150 },
      { kind: 'runTo', x: 260 },
      { kind: 'waitForHound', id: 'h1', x: 402, dir: 1 },
      { kind: 'runTo', x: 720, maxTicks: 200 },
      { kind: 'jumpTo', x: 1000 },
      ...e2.slice(from),
    ];
    const you: WaypointAction[] = [
      { kind: 'waitForHound', id: 'h1', mode: 'dazed' },
      { kind: 'jumpTo', x: 220, holdJumpTicks: 5 },
      { kind: 'runTo', x: 400 },
      { kind: 'face', dir: 1 },
      { kind: 'waitForHound', id: 'h1', mode: 'growl', maxTicks: 900 },
      { kind: 'fire' },
      { kind: 'runTo', x: 740, maxTicks: 300 },
      { kind: 'jumpTo', x: 900 },
      { kind: 'runTo', x: 1250, maxTicks: 400 },
      { kind: 'waitForHound', id: 'h2', mode: 'charge', dir: 1, maxTicks: 900 },
      { kind: 'jumpTo', x: 1420 },
      { kind: 'jumpTo', x: 1640 },
      { kind: 'jumpTo', x: 1700 },
      { kind: 'runTo', x: 2150, maxTicks: 400 },
      {
        kind: 'waitForHound',
        id: 'h3',
        mode: 'patrol',
        dir: -1,
        maxTicks: 900,
      },
      { kind: 'runTo', x: 2215 },
      { kind: 'face', dir: 1 },
      { kind: 'waitForHound', id: 'h3', mode: 'growl', maxTicks: 900 },
      { kind: 'fire' },
      { kind: 'runTo', x: 2400 },
      { kind: 'jumpTo', x: 2540 },
      { kind: 'runTo', x: 2814, maxTicks: 400 },
    ];
    const one = solveLevelWithScript(STAGE_078, {
      clones: [{ actions: worker }],
      finalPlayer: you,
    });
    assert.equal(
      verifyRun(STAGE_078, one.ghostRuns, one.winningInputs).escaped,
      false
    );
    // It reaches the door: the lock is what stops it.
    const sim = createInitialSimulation(STAGE_078, one.ghostRuns);
    for (const inp of one.winningInputs) stepSimulation(sim, inp);
    assert.ok(sim.player.x + 14 > 2700, 'got to the door');
    assert.equal(sim.activeSwitches['p1'], false);
  });

  void it('stage 79: echo 2 turns feral in the red pit, is calmed on PB and pins H; the vault opens at 9 Region-4 fragments', () => {
    const sol = solveLevelWithScript(STAGE_079, STAGE_079_SOLUTION);
    const v = verifyRun(STAGE_079, sol.ghostRuns, sol.winningInputs);
    assert.ok(v.escaped);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_079, fewer, sol.winningInputs).escaped,
        false
      );
    }
    const sim = createInitialSimulation(STAGE_079, sol.ghostRuns);
    const all: string[] = [];
    let calmed = -1;
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      all.push(...sim.events);
      if (sim.events.includes('clone-purified:1')) calmed = sim.tick;
      // Calm on PB, it holds PB and the hound never leaves the desk.
      if (calmed > 0 && sim.tick > calmed + 120) {
        assert.ok(sim.activeSwitches['pb']);
        assert.ok(sim.sentinels[0]!.x < 1100);
      }
    }
    assert.ok(all.includes('clone-fractured:0:mirror'));
    assert.ok(all.includes('clone-fractured:1:feral'));
    assert.ok(calmed > 0);
    assert.ok(!all.some((e) => /clone-(devoured|shot|shattered)/.test(e)));
    assert.deepEqual(STAGE_079.vaultUnlock, { region: 4, goldFragments: 9 });
    // Region 4 runs 59–80; count the fragments before the vault.
    const region4 = [...CAMPAIGN_CHAMBERS, STAGE_078].filter((lvl, i, arr) => {
      if (arr.findIndex((o) => o.id === lvl.id) !== i) return false;
      const n = Number(/^Lv (\d+)/.exec(lvl.dayLabel)?.[1] ?? 0);
      const region = lvl === STAGE_078 ? 4 : campaignRegionOf(lvl.id);
      return region === 4 && n >= 59 && n < 79 && lvl.goldFragment;
    });
    assert.ok(region4.length >= 9, `only ${region4.length} fragments`);
  });

  void it('stage 79 needs its feral loop: a clean echo never stands on PB, and an uncalmed feral leaves it', () => {
    const e1 = STAGE_079_SOLUTION.clones[0]!;
    const toSpot: WaypointAction[] = [
      { kind: 'wait', ticks: 4 },
      { kind: 'runTo', x: 570, maxTicks: 400 },
      { kind: 'jumpTo', x: 740 },
      { kind: 'runTo', x: 800 },
      { kind: 'jumpTo', x: 860 },
      { kind: 'runTo', x: 1000 },
    ];
    const out: WaypointAction[] = [
      { kind: 'waitForHound', id: 'h', mode: 'dazed', maxTicks: 900 },
      { kind: 'jumpTo', x: 1040 },
      { kind: 'jumpTo', x: 1160 },
      { kind: 'runTo', x: 1834, maxTicks: 400 },
    ];
    const clears = (echo2: WaypointAction[], you: WaypointAction[]) => {
      const sol = solveLevelWithScript(STAGE_079, {
        clones: [e1, { actions: echo2 }],
        finalPlayer: you,
      });
      return verifyRun(STAGE_079, sol.ghostRuns, sol.winningInputs).escaped;
    };
    // Walking (or hopping) straight to PB: 260 px of red static take 66
    // ticks, so it arrives feral and hunts you.
    for (const echo2 of [
      [{ kind: 'runTo', x: 900, maxTicks: 400 }],
      [
        { kind: 'runTo', x: 540, maxTicks: 400 },
        { kind: 'jumpTo', x: 700 },
        { kind: 'jumpTo', x: 860 },
        { kind: 'runTo', x: 900 },
      ],
    ] as WaypointAction[][]) {
      assert.equal(
        clears(echo2, [{ kind: 'wait', ticks: 200 }, ...toSpot, ...out]),
        false
      );
    }
    const feral = STAGE_079_SOLUTION.clones[1]!.actions;
    // The feral uncalmed, or only stunned: it leaves PB to hunt you.
    assert.equal(
      clears(feral, [
        ...toSpot,
        { kind: 'waitForSwitch', switchId: 'pb', maxTicks: 600 },
        ...out,
      ]),
      false
    );
    assert.equal(
      clears(feral, [
        ...toSpot,
        { kind: 'face', dir: -1 },
        { kind: 'waitForSwitch', switchId: 'pb', maxTicks: 600 },
        { kind: 'fire' },
        ...out,
      ]),
      false
    );
  });

  void it('stage 79: a Loop- or Mirror-struck echo never gets past the lamp and the sealed balcony', () => {
    const e1 = STAGE_079_SOLUTION.clones[0]!;
    const furthestCorrupted = (echo2: WaypointAction[]): number => {
      const sol = solveLevelWithScript(STAGE_079, {
        clones: [e1, { actions: echo2 }],
        finalPlayer: [{ kind: 'wait', ticks: 1500 }],
      });
      const sim = createInitialSimulation(STAGE_079, sol.ghostRuns);
      let far = 0;
      for (const inp of sol.winningInputs) {
        stepSimulation(sim, inp);
        const g = sim.ghosts[1]!;
        if (g.strain === 'loop' || g.strain === 'mirror') {
          far = Math.max(far, g.x + 14);
        }
      }
      return far;
    };
    // Hops into the Loop mote at the door: it would creep east for ever.
    for (const w of [60, 90]) {
      const far = furthestCorrupted([
        { kind: 'wait', ticks: w },
        { kind: 'jumpTo', x: 182 },
        { kind: 'wait', ticks: 2 },
      ]);
      assert.ok(far > 0 && far < 560, `loop reached ${far}`);
    }
    // Mirrored on the lift, then holding left (east, mirrored).
    for (const after of [50, 110]) {
      const far = furthestCorrupted([
        { kind: 'wait', ticks: 300 },
        { kind: 'runTo', x: 290 },
        { kind: 'waitForMover', moverId: 'lift', at: 'start', within: 6 },
        { kind: 'jumpTo', x: 320 },
        { kind: 'wait', ticks: after },
        { kind: 'walk', dir: -1, ticks: 400 },
      ]);
      assert.ok(far > 0 && far < 560, `mirror reached ${far}`);
    }
  });

  void it('stages 78 and 79: you never stand idle for more than 3 s', () => {
    for (const [level, script] of [
      [STAGE_078, STAGE_078_SOLUTION],
      [STAGE_079, STAGE_079_SOLUTION],
    ] as const) {
      const sol = solveLevelWithScript(level, script);
      const sim = createInitialSimulation(level, sol.ghostRuns);
      let still = 0;
      let longest = 0;
      let last = { x: sim.player.x, y: sim.player.y };
      for (const inp of sol.winningInputs) {
        stepSimulation(sim, inp);
        const moved = sim.player.x !== last.x || sim.player.y !== last.y;
        still = moved ? 0 : still + 1;
        longest = Math.max(longest, still);
        last = { x: sim.player.x, y: sim.player.y };
      }
      assert.ok(longest <= 180, `${level.id}: idle ${longest} ticks`);
    }
  });

  // Daily 55: the braced hound (`HoundDef.minFlight`).
  void it('a braced hound shrugs off a close Stun or Heavy Arrow; a long one stuns or throws it', () => {
    const braced = (spawnX: number): LevelDef =>
      lab(
        {
          quiver: { stun: 1, resonance: 0, heavy: 1 },
          sentinels: [
            {
              // Ambling away from you at 10 px/s: it never turns to look.
              ...gearHound({
                id: 'h',
                x: 900,
                y: 420,
                minX: 700,
                maxX: 1100,
                speed: 10,
              }),
              hound: { dir: 1, minFlight: 400 },
            },
          ],
        },
        spawnX
      );
    const shoot = (spawnX: number, arrow: 'stun' | 'heavy'): string[] => {
      const level = braced(spawnX);
      const sol = solveLevelWithScript(level, {
        clones: [],
        finalPlayer: [
          { kind: 'face', dir: 1 },
          { kind: 'fire', arrow },
          { kind: 'wait', ticks: 70 },
        ],
      });
      const sim = createInitialSimulation(level, []);
      const evs: string[] = [];
      for (const inp of sol.winningInputs) {
        stepSimulation(sim, inp);
        evs.push(...sim.events);
      }
      return evs;
    };
    // ~480 px of flight from x 380; ~300 from x 560 (out of its sight both).
    assert.ok(shoot(380, 'heavy').includes('heavy-knock:sentinel:h'));
    assert.ok(shoot(380, 'stun').includes('sentinel-stunned:h'));
    for (const arrow of ['heavy', 'stun'] as const) {
      const close = shoot(560, arrow);
      assert.ok(close.includes('hound-glance:h'), arrow);
      assert.ok(
        close.some((e) => e.startsWith('arrow-snap:')),
        arrow
      );
      assert.ok(!close.includes('heavy-knock:sentinel:h'), arrow);
      assert.ok(!close.includes('sentinel-stunned:h'), arrow);
    }
  });
});
