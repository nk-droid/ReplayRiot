import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAGE_099,
  STAGE_099_ROUTES,
  STAGE_099_SECRET_ROUTES,
  STAGE_099_SOLUTION,
} from '../shared/chambers/stage099';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

type Segment = NonNullable<(typeof STAGE_099_SOLUTION)['segments']>[number];

const GOLD = { x: 960, y: 18 };
const INK: Record<string, { x: number; y: number }> = Object.fromEntries(
  (STAGE_099.inkCaches ?? []).map((c) => [c.id, { x: c.x, y: c.y }])
);

/** Solves one segment's script and replays it, noting who took what. */
const play = (segment: number, script: Segment) => {
  const sol = solveLevelWithScript(
    STAGE_099,
    { clones: script.clones, finalPlayer: script.finalPlayer },
    segment
  );
  const opts = { segment };
  const sim = createInitialSimulation(
    STAGE_099,
    sol.ghostRuns,
    'hooded-runner',
    opts
  );
  const log: string[] = [];
  const takers: string[] = [];
  const near = (a: { x: number; y: number }, p: { x: number; y: number }) =>
    Math.hypot(a.x + 14 - p.x, a.y + 19 - p.y) <= 30;
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    log.push(...sim.events.map((e) => `${sim.tick} ${e}`));
    for (const e of sim.events) {
      const at =
        e === 'gold-fragment-collected'
          ? GOLD
          : e.startsWith('ink-cache-collected:')
            ? INK[e.split(':')[1] ?? '']
            : undefined;
      if (!at) continue;
      takers.push(
        sim.ghosts.some((g) => g.alive && near(g, at)) ? 'echo' : 'runner'
      );
    }
  }
  const v = verifyRun(STAGE_099, sol.ghostRuns, sol.winningInputs, opts);
  const needed = sol.ghostRuns.map(
    (_, drop) =>
      !verifyRun(
        STAGE_099,
        sol.ghostRuns.filter((__, i) => i !== drop),
        sol.winningInputs,
        opts
      ).escaped
  );
  return { sol, log, takers, v, needed };
};

/** No echo dies, is shot or shattered in a run. */
const noEchoDeaths = (log: string[]) =>
  assert.ok(
    !log.some((e) => /clone-(died|shot|shattered|lost)|player-died/.test(e)),
    log.filter((e) => /died|shot|shattered|lost/.test(e)).join(', ')
  );

/** A solo attempt (no echo) in a segment. */
const solo = (segment: number, finalPlayer: WaypointAction[]) =>
  play(segment, { clones: [], finalPlayer });

void describe('stage 99 Belfry Ascent: routes', () => {
  const routes: Array<[string, number, Segment]> = [
    ['nave west', 0, STAGE_099_ROUTES.naveWest],
    ['nave east', 0, STAGE_099_ROUTES.naveEast],
    ['loft west', 1, STAGE_099_ROUTES.loftWest],
    ['loft east', 1, STAGE_099_ROUTES.loftEast],
    ['gallery west', 2, STAGE_099_ROUTES.galleryWest],
    ['gallery east', 2, STAGE_099_ROUTES.galleryEast],
  ];
  for (const [name, segment, script] of routes) {
    void it(`${name} verifies, and needs every echo`, () => {
      const { sol, v, needed, log } = play(segment, script);
      assert.ok(sol.escaped, sol.failReason);
      assert.ok(v.escaped, v.failReason);
      assert.ok(sol.ghostRuns.length >= 1);
      assert.deepEqual(
        needed,
        sol.ghostRuns.map(() => true)
      );
      noEchoDeaths(log);
    });
  }
});

void describe('stage 99 Belfry Ascent: secrets', () => {
  void it('the main solution takes no gold and no ink', () => {
    STAGE_099_SOLUTION.segments!.forEach((script, segment) => {
      const { v, log } = play(segment, script);
      assert.ok(v.escaped, v.failReason);
      assert.ok(!v.goldFragmentCollected, `gold in segment ${segment}`);
      assert.equal(v.collectedInkCaches, undefined);
      noEchoDeaths(log);
    });
  });

  void it('gold: the runner takes it off echo 2’s head on the loft', () => {
    const { v, takers, needed, log } = play(2, STAGE_099_SECRET_ROUTES.gold);
    assert.ok(v.escaped, v.failReason);
    assert.ok(v.goldFragmentCollected);
    assert.deepEqual(takers, ['runner']);
    assert.deepEqual(needed, [true, true]);
    noEchoDeaths(log);
  });

  void it('ink 1: under bell BA while the winch holds it up', () => {
    const { v, takers, log } = play(0, STAGE_099_SECRET_ROUTES.inkUnderBell);
    assert.ok(v.escaped, v.failReason);
    assert.deepEqual(v.collectedInkCaches, ['ba-ink-1']);
    assert.deepEqual(takers, ['runner']);
    noEchoDeaths(log);
  });

  void it('ink 2: a dive in the full cistern', () => {
    const { v, takers, log } = play(1, STAGE_099_SECRET_ROUTES.inkInCistern);
    assert.ok(v.escaped, v.failReason);
    assert.deepEqual(v.collectedInkCaches, ['ba-ink-2']);
    assert.deepEqual(takers, ['runner']);
    noEchoDeaths(log);
  });

  void it('a plain jump across the loft doesn’t reach the gold', () => {
    const route = STAGE_099_ROUTES.galleryWest;
    const { v, log } = play(2, {
      clones: route.clones,
      finalPlayer: [
        ...route.finalPlayer.slice(0, -2),
        { kind: 'jumpTo', x: 910 },
        { kind: 'jumpTo', x: 960 },
      ],
    });
    assert.ok(v.escaped, v.failReason);
    assert.ok(!log.some((e) => e.includes('gold-fragment-collected')));
  });
});

void describe('stage 99 Belfry Ascent: no storey without an echo', () => {
  const hopBell: WaypointAction[] = [{ kind: 'jumpTo', x: 230 }];

  for (const wait of [0, 4]) {
    void it(`nave: work the winch alone, untie and run for the cage (+${wait})`, () => {
      const { sol, log } = solo(0, [
        ...hopBell,
        { kind: 'runTo', x: 605 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'runTo', x: 618 },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 540 },
        { kind: 'waitForLift', id: 'ba-lift', min: 260 },
        { kind: 'runTo', x: 640 },
        { kind: 'chain', action: 'untie' },
        { kind: 'wait', ticks: wait },
        { kind: 'jumpTo', x: 760 },
        { kind: 'jumpTo', x: 760 },
        { kind: 'jumpTo', x: 660 },
      ]);
      assert.ok(log.some((e) => e.includes('chain-untied')));
      assert.ok(!sol.escaped);
    });
  }

  void it('nave: four arrow steps and two anchors don’t reach GR', () => {
    const shot = (x: number): WaypointAction[] => [
      { kind: 'runTo', x, maxTicks: 500 },
      { kind: 'face', dir: 1 },
      { kind: 'fire', up: true },
    ];
    const { sol, log } = solo(0, [
      ...hopBell,
      ...shot(1539),
      ...shot(1619),
      ...shot(1699),
      ...shot(1779),
      { kind: 'runTo', x: 1820 },
      { kind: 'jump' },
      { kind: 'jump' },
      { kind: 'jump' },
      { kind: 'jump' },
      { kind: 'face', dir: -1 },
      { kind: 'fire', arrow: 'anchor', up: true },
      { kind: 'wait', ticks: 30 },
      { kind: 'face', dir: 1 },
      { kind: 'fire', arrow: 'anchor', up: true },
      { kind: 'wait', ticks: 30 },
      { kind: 'jump' },
      { kind: 'jump' },
      ...STAGE_099_ROUTES.naveEast.finalPlayer.slice(-5),
    ]);
    assert.equal(log.filter((e) => e.includes('arrow-stuck')).length, 4);
    assert.ok(!sol.escaped);
    // The only ring either anchor makes is on the panel face.
    for (const e of log.filter((x) => x.includes('anchor-embedded'))) {
      assert.match(e, /panel:ba-panel/);
    }
  });

  void it('loft: tie the sluice yourself and you are shut out', () => {
    const { sol, log } = solo(1, [
      { kind: 'runTo', x: 1082 },
      { kind: 'face', dir: 1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 7 },
      { kind: 'chain', action: 'tie' },
      { kind: 'runTo', x: 1216, maxTicks: 60 },
      { kind: 'jumpTo', x: 1262 },
      { kind: 'waitForWater', id: 'w-cis', above: 660 },
      ...STAGE_099_ROUTES.loftEast.finalPlayer.slice(-5),
    ]);
    assert.ok(log.some((e) => e.includes('sluice-open:ba-sb')));
    assert.ok(!sol.escaped);
  });

  void it('loft: no anchor from the walkways bites anything', () => {
    for (const [x, dir] of [
      [640, -1],
      [860, -1],
      [900, -1],
      [1060, 1],
    ] as const) {
      const { log } = solo(1, [
        { kind: 'runTo', x },
        { kind: 'face', dir },
        { kind: 'fire', arrow: 'anchor', up: true },
        { kind: 'wait', ticks: 50 },
      ]);
      assert.ok(!log.some((e) => e.includes('anchor-embedded')), `${x}`);
    }
  });

  void it('gallery: one chain can’t slide the stone', () => {
    const { sol, log } = solo(2, [
      { kind: 'runTo', x: 712 },
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 60 },
      { kind: 'chain', action: 'release' },
      ...STAGE_099_ROUTES.galleryWest.finalPlayer.slice(-8),
    ]);
    assert.ok(log.some((e) => e.includes('chain-heavy')));
    assert.ok(!sol.escaped);
    assert.ok(!log.some((e) => e.includes('switch-on:ba-hpa')));
  });

  for (const [name, moves] of [
    [
      'walk',
      [
        { kind: 'runTo', x: 1330 },
        { kind: 'runTo', x: 1440, maxTicks: 100 },
      ],
    ],
    [
      'run',
      [
        { kind: 'runTo', x: 1200 },
        { kind: 'runTo', x: 1440, maxTicks: 100 },
      ],
    ],
    [
      'jump',
      [
        { kind: 'runTo', x: 1320 },
        { kind: 'jumpTo', x: 1440 },
      ],
    ],
  ] as Array<[string, WaypointAction[]]>) {
    void it(`gallery: off plate PPB you can't ${name} through GPB`, () => {
      const { sol, log } = solo(2, [
        ...moves,
        ...STAGE_099_ROUTES.galleryEast.finalPlayer.slice(2),
      ]);
      assert.ok(log.some((e) => e.includes('switch-on:ba-ppb')));
      assert.ok(!sol.escaped);
    });
  }
});
