import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { block } from '../shared/chambers/build';
import { DAILY_063, DAILY_063_SOLUTION } from '../shared/chambers/daily063';
import { enemyLoad } from '../shared/enemyChain';
import type { LevelDef, PlatformDef, SwitchDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import { rookLoad } from '../shared/rooks';
import type { TurretDef } from '../shared/turrets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

/**
 * daily-063 · Scarcity: no secrets (the doc places no gold). These checks
 * pin the design (one echo tethers the mite, baits the hound, crosses the
 * rook, locks the turret with its reforged chain and is eaten on P3; you
 * draw the rook's second swing and spend one arrow on the bat) and keep
 * the build's cheeses closed, each shown working on the variant without
 * its fix.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** Solves a part; replays the run, returning its events (`tick:event`). */
const play = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: string[] = [];
  let maxX = 0;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    events.push(...sim.events.map((e) => `${sim.tick}:${e}`));
    maxX = Math.max(maxX, sim.player.x);
  }
  const escaped =
    sol.escaped && verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sol, sim, events, escaped, maxX };
};

/** The first tick an event happened (-1 if never). */
const at = (events: string[], event: string): number => {
  const hit = events.find((e) => e.slice(e.indexOf(':') + 1) === event);
  return hit ? Number(hit.slice(0, hit.indexOf(':'))) : -1;
};

const [HOLDER, LEAD] = DAILY_063_SOLUTION.clones;
const holder = HOLDER!;
const lead = LEAD!.actions;
const runner = DAILY_063_SOLUTION.finalPlayer;
/** Echo 2's 45° throw at T3 (and the tie after it). */
const t3Throw = lead.findIndex((a) => a.kind === 'chain' && a.up === true);
/** Echo 2 without the turret lock, and without the mite tether. */
const noLock = [...lead.slice(0, t3Throw), ...lead.slice(t3Throw + 2)];
const noTether = lead.filter((a) => !(a.kind === 'chain' && a.up !== true));
/** The runner up to the bat at the pit's lip. */
const toLip = runner.slice(
  0,
  runner.findIndex((a) => a.kind === 'waitForBat')
);

/** The same lead with its meal route onto a stone shelf (from its side). */
const stoneMeal = (actions: WaypointAction[]): WaypointAction[] => {
  const m = actions.findIndex((a) => a.kind === 'waitUntil');
  return [
    ...actions.slice(0, m + 1),
    { kind: 'runTo', x: 2350 },
    { kind: 'jumpTo', x: 2450 },
    { kind: 'runTo', x: 2480 },
    { kind: 'wait', ticks: 200 },
  ];
};

const withPlate = (id: string, rule: SwitchDef['enemyWeight']): LevelDef => ({
  ...DAILY_063,
  switches: DAILY_063.switches.map((s): SwitchDef =>
    s.id === id ? { ...s, enemyWeight: rule } : s
  ),
});

const stoneShelf = (p: PlatformDef): PlatformDef =>
  p.id === 'sc-ld3' ? { ...p, style: 'stone' } : p;

void describe('Daily 63 · Scarcity', () => {
  void it('plays the doc: one echo does every lead job on one chain', () => {
    const { events, escaped, sol, sim } = play(DAILY_063, DAILY_063_SOLUTION);
    assert.ok(escaped, sol.failReason ?? '');
    assert.equal(sol.ticks, 1277);
    // The tether: hooked as the mite walks onto H1, tied at once.
    assert.equal(at(events, 'chain-hooked:1:mite:M'), 111);
    assert.equal(at(events, 'chain-tied:1:post:T1'), 113);
    // H1 holds two (the tied mite and echo 1) until the mite chews free.
    assert.equal(at(events, 'switch-on:H1') > 0, true);
    assert.equal(at(events, 'mite-chewed-free:M'), 472);
    assert.ok(
      events.includes('210:switch-on:H1') &&
        events.includes('472:switch-off:H1')
    );
    // The hound charges off its own floor at echo 2 on the lip.
    assert.equal(at(events, 'hound-growl:H'), 405);
    assert.equal(at(events, 'hound-off-edge:H'), 451);
    // Two overhead swings, each at nobody: echo 2's, then yours.
    assert.deepEqual(
      events.filter((e) => /rook-(windup|swing)/.test(e)),
      [
        '756:rook-windup:R:over',
        '801:rook-swing:R',
        '906:rook-windup:R:over',
        '951:rook-swing:R',
      ]
    );
    assert.ok(!events.some((e) => e.includes('rook-R')), 'nobody swatted');
    // One chain, thrown twice: it reforges before the turret lock.
    assert.deepEqual(
      events.filter((e) => /chain-(fired|reforged|break):1/.test(e)),
      [
        '108:chain-fired:1:0',
        '472:chain-break:1:395:384:chew',
        '652:chain-reforged:1',
        '894:chain-fired:1:45',
      ]
    );
    assert.equal(at(events, 'chain-tied:1:post:T3'), 903);
    assert.equal(at(events, 'turret-locked:TU'), 903);
    // Locked, it fires into the roof stone, never at anyone.
    assert.ok(events.some((e) => e.endsWith('bolt-snap:2397:80')));
    assert.ok(!events.some((e) => e.includes('bolt-hit')));
    // Echo 2 steps onto P3 and is eaten there; the doze holds G3.
    assert.equal(at(events, 'switch-on:P3'), 1137);
    assert.equal(at(events, 'clone-devoured:1:S3'), 1155);
    assert.equal(at(events, 'switch-off:P3'), -1);
    // Your one arrow, at the bat.
    assert.deepEqual(
      events.filter((e) => /shot-fired|bat-stunned/.test(e)),
      ['1221:shot-fired:-1:stun:0', '1228:bat-stunned:B']
    );
    assert.equal(sim.player.bow?.stun, 1, 'one arrow left');
  });

  void it('counts only a tied mite on H1: a stunned one skipped the chain', () => {
    // Echo 1 shoots the mite on H1 from the plinth and stands by it;
    // echo 2 never throws at the mite.
    const stunner: WaypointAction[] = [
      { kind: 'runTo', x: 300 },
      { kind: 'jumpTo', x: 350 },
      { kind: 'runTo', x: 360 },
      { kind: 'face', dir: 1 },
      { kind: 'waitForMite', id: 'M', x: 470, dir: -1 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 12 },
      { kind: 'runTo', x: 375 },
      { kind: 'jumpTo', x: 520 },
      { kind: 'runTo', x: 530 },
      { kind: 'wait', ticks: 30 },
    ];
    const part: Part = {
      clones: [{ actions: stunner }, { actions: noTether }],
      finalPlayer: runner,
    };
    const loose = play(withPlate('H1', 'restrained'), part);
    assert.ok(loose.escaped, 'a stunned mite held H1 on a restrained plate');
    assert.equal(at(loose.events, 'mite-stunned:M'), 112);
    assert.equal(at(loose.events, 'mite-woke:M'), 292);
    assert.ok(!loose.events.some((e) => e.includes('chain-tied:1:post:T1')));
    const tight = play(DAILY_063, part);
    assert.equal(tight.escaped, false);
    assert.ok(tight.maxX < 760, 'G1 stays shut in front of you');
  });

  void it('weighs a tethered plate only with an enemy a tied chain holds', () => {
    const h1 = DAILY_063.switches.find((s) => s.id === 'H1')!;
    const p3 = DAILY_063.switches.find((s) => s.id === 'P3')!;
    const sim = createInitialSimulation(DAILY_063, []);
    const mite = sim.mites[0]!;
    mite.x = 430;
    assert.equal(enemyLoad(sim, h1), 0, 'a walking mite');
    assert.equal(enemyLoad(sim, { ...h1, enemyWeight: undefined }), 1);
    mite.mode = 'stunned';
    mite.stunTicks = 100;
    assert.equal(enemyLoad(sim, h1), 0, 'a stunned mite');
    assert.equal(enemyLoad(sim, { ...h1, enemyWeight: 'restrained' }), 1);
    // A stunned sentinel over a tethered plate is no body either.
    const s3 = sim.sentinels.find((s) => s.id === 'S3')!;
    s3.x = 2480;
    s3.stunTicks = 100;
    assert.equal(enemyLoad(sim, { ...p3, enemyWeight: 'tethered' }), 0);
    assert.equal(enemyLoad(sim, { ...p3, enemyWeight: undefined }), 1);
    // Nor a lying rook.
    const rook = sim.rooks![0]!;
    rook.mode = 'down';
    rook.blockX = 1600;
    const under: SwitchDef = {
      ...h1,
      x: 1600,
      y: 420,
      width: 80,
      enemyWeight: undefined,
    };
    assert.equal(rookLoad(sim, under), 2);
    assert.equal(rookLoad(sim, { ...under, enemyWeight: 'tethered' }), 0);
    // The tie makes the mite count.
    const run = createInitialSimulation(
      DAILY_063,
      solveLevelWithScript(DAILY_063, DAILY_063_SOLUTION).ghostRuns
    );
    for (let i = 0; i < 113; i += 1) stepSimulation(run, 0);
    assert.equal(enemyLoad(run, h1), 1);
  });

  void it('puts T1 on a plinth: from the floor the hook clanks on the dais', () => {
    const floorPost: LevelDef = {
      ...DAILY_063,
      platforms: DAILY_063.platforms.filter((p) => p.id !== 'sc-plinth'),
      posts: [{ id: 'T1', x: 380, y: 420 }, ...DAILY_063.posts!.slice(1)],
    };
    for (const x of [470, 450, 430, 416]) {
      const { events } = play(floorPost, {
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 380 },
          { kind: 'face', dir: 1 },
          { kind: 'waitForMite', id: 'M', x, dir: -1 },
          { kind: 'chain', action: 'fire' },
          { kind: 'wait', ticks: 30 },
        ],
      });
      assert.ok(events.some((e) => e.endsWith('chain-clank:-1:400:401')));
      assert.ok(!events.some((e) => e.includes('chain-hooked:-1:mite')));
    }
  });

  void it('needs the lock: the doc’s west-facing turret and stone shelf did not', () => {
    const unlocked: Part = {
      clones: [holder, { actions: noLock }],
      finalPlayer: runner,
    };
    const shot = play(DAILY_063, unlocked);
    assert.equal(shot.escaped, false);
    assert.equal(shot.sol.failReason, 'Shot by a bolt turret!');
    const onStone: Part = {
      clones: [holder, { actions: stoneMeal(noLock) }],
      finalPlayer: runner,
    };
    // The doc's turret faces west over the approach, the pillar shades it.
    const docTurret: LevelDef = {
      ...DAILY_063,
      platforms: [
        ...DAILY_063.platforms.map(stoneShelf),
        block('sc-pillar', 2120, 200, 40, 180),
      ],
      turrets: DAILY_063.turrets!.map((t): TurretDef => ({ ...t, face: -1 })),
    };
    assert.ok(play(docTurret, onStone).escaped, 'no chain at T3, facing west');
    // Facing east, a stone shelf hid the pit's lip from it.
    const stone: LevelDef = {
      ...DAILY_063,
      platforms: DAILY_063.platforms.map(stoneShelf),
    };
    assert.ok(play(stone, onStone).escaped, 'no chain at T3, stone shelf');
  });

  void it('feeds P3 only a meal: a stunned sentinel let one echo clear it', () => {
    // You tie the mite (echo 1 on H1), bait the hound, cross the rook, lock
    // the turret, shoot the sentinel over P3 and then the bat.
    const solo: Part = {
      clones: [holder],
      finalPlayer: [
        ...lead.slice(0, t3Throw + 2),
        { kind: 'runTo', x: 2400 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForSentinel', sentinelId: 'S3', x: 2520, dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 2604 },
        { kind: 'waitForBat', id: 'B', minY: 390, maxX: 2700 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 10 },
        { kind: 'jumpTo', x: 2800 },
        { kind: 'runTo', x: 2830, maxTicks: 200 },
      ],
    };
    const plain = play(withPlate('P3', undefined), solo);
    assert.ok(plain.escaped, 'one echo on a plain plate');
    assert.equal(plain.sol.ticks, 1100);
    assert.equal(play(DAILY_063, solo).escaped, false);
  });

  void it('makes the bat an arrow’s job: it swoops and shrugs off hooks', () => {
    const jumpAfter = (ticks: number): Part => ({
      clones: DAILY_063_SOLUTION.clones,
      finalPlayer: [
        ...toLip,
        { kind: 'wait', ticks },
        { kind: 'jumpTo', x: 2800 },
        { kind: 'runTo', x: 2830, maxTicks: 200 },
      ],
    });
    const plainBat: LevelDef = {
      ...DAILY_063,
      bats: DAILY_063.bats!.map((b) => ({ ...b, swoop: undefined })),
    };
    for (const ticks of [5, 60]) {
      assert.ok(play(plainBat, jumpAfter(ticks)).escaped, `plain, ${ticks}`);
      assert.equal(play(DAILY_063, jumpAfter(ticks)).escaped, false);
    }
    // A hook-able bat: reel it in (dazed), let go, jump.
    const hooked: Part = {
      clones: DAILY_063_SOLUTION.clones,
      finalPlayer: [
        ...toLip,
        { kind: 'waitForBat', id: 'B', minY: 400, maxY: 412, maxX: 2720 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 20 },
        { kind: 'chain', action: 'release' },
        { kind: 'jumpTo', x: 2800 },
        { kind: 'runTo', x: 2830, maxTicks: 200 },
      ],
    };
    const hookable: LevelDef = {
      ...DAILY_063,
      bats: DAILY_063.bats!.map((b) => ({ ...b, hookProof: false })),
    };
    assert.ok(play(hookable, hooked).escaped, 'a hooked bat was passed');
    assert.equal(play(DAILY_063, hooked).escaped, false);
  });

  void it('closes the doorway over G1: an echo by the gate was a step over it', () => {
    const step: WaypointAction[] = [
      { kind: 'runTo', x: 300 },
      { kind: 'jumpTo', x: 350 },
      { kind: 'waitForMite', id: 'M', x: 440, dir: -1 },
      { kind: 'jumpTo', x: 520 },
      { kind: 'runTo', x: 738 },
      { kind: 'wait', ticks: 30 },
    ];
    const hop: WaypointAction[] = [
      { kind: 'waitUntil', tick: 300 },
      { kind: 'runTo', x: 300 },
      { kind: 'jumpTo', x: 350 },
      { kind: 'waitForMite', id: 'M', x: 440, dir: -1 },
      { kind: 'jumpTo', x: 520 },
      { kind: 'runTo', x: 700 },
      { kind: 'jumpTo', x: 735 },
      { kind: 'jumpTo', x: 860, holdJumpTicks: 30 },
      { kind: 'runTo', x: 1000 },
      { kind: 'wait', ticks: 30 },
    ];
    const part: Part = { clones: [{ actions: step }], finalPlayer: hop };
    const open: LevelDef = {
      ...DAILY_063,
      platforms: DAILY_063.platforms.filter((p) => p.id !== 'sc-lintel-g1'),
    };
    const over = play(open, part);
    assert.ok(over.maxX > 950, 'over the open-topped gate');
    assert.equal(at(over.events, 'switch-on:H1'), -1, 'H1 never held');
    assert.ok(play(DAILY_063, part).maxX < 760, 'the lintel stops it');
  });

  void it('makes the hound charge off: crossing its run with it up fails', () => {
    // Leave the lip out of its sight at tick t: run straight on, or hop it
    // as it growls; then AL and the rook's tell. Without the hound the same
    // routes reach the turret.
    const lip = lead.findIndex((a) => a.kind === 'runTo' && a.x === 1040);
    const routes: WaypointAction[][] = [
      [
        { kind: 'jumpTo', x: 1260 },
        { kind: 'runTo', x: 1580 },
      ],
      [
        { kind: 'jumpTo', x: 1260 },
        { kind: 'waitForHound', id: 'H', mode: 'growl', maxTicks: 120 },
        { kind: 'jumpTo', x: 1400 },
        { kind: 'runTo', x: 1580 },
      ],
    ];
    const noHound: LevelDef = {
      ...DAILY_063,
      sentinels: DAILY_063.sentinels.filter((s) => s.id !== 'H'),
    };
    let freePasses = 0;
    for (const t of [340, 420, 500, 580, 660]) {
      for (const route of routes) {
        const part: Part = {
          clones: [holder],
          finalPlayer: [
            ...lead.slice(0, lip),
            { kind: 'runTo', x: 940 },
            { kind: 'waitUntil', tick: t },
            { kind: 'runTo', x: 1044 },
            ...route,
            { kind: 'jumpTo', x: 1640 },
            { kind: 'runTo', x: 1704 },
            { kind: 'waitForRook', id: 'R', mode: 'windup', dir: -1 },
            { kind: 'runTo', x: 1900 },
            { kind: 'runTo', x: 2238 },
          ],
        };
        const up = play(DAILY_063, part);
        const fell = up.events.some((e) => e.includes('hound-off-edge'));
        assert.ok(fell || up.maxX < 2150, `past the standing hound at ${t}`);
        if (play(noHound, part).maxX > 2150) freePasses += 1;
      }
    }
    assert.ok(freePasses >= 5, 'the routes work with no hound');
  });

  void it('shuts G3 when the doze ends: a late runner is locked out', () => {
    const late: Part = {
      clones: DAILY_063_SOLUTION.clones,
      finalPlayer: [
        ...toLip,
        { kind: 'waitUntil', tick: 1340 },
        ...runner.slice(toLip.length),
      ],
    };
    const { escaped, events } = play(DAILY_063, late);
    assert.equal(escaped, false);
    assert.equal(at(events, 'switch-off:P3'), 1336);
  });
});
