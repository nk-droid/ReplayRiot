import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_LEFT, INPUT_RIGHT, type GhostRun } from '../shared/api';
import { DAILY_067, DAILY_067_SOLUTION } from '../shared/chambers/daily067';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * daily-067 · Looking-Glass Ferals: no secrets (the doc places no gold).
 * These checks pin the design instead: echo A holds the clean plate for
 * your climb and turns feral, echo B breaks Mirror on the dais and walks
 * the exact reflection of its west recording through the crimson hall
 * untouched, and your catwalk walk leads the feral into the beam inside a
 * 1.9 s window. The cheeses found in the build stay closed: two Mirror
 * echoes sharing the work, a clean echo walking the doc's catwalk to QE,
 * and the doc's echo-glass shelf snagging echo A.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const verified = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
};

/** Replays a solved part, calling `each` after every tick. */
const replay = (
  level: LevelDef,
  ghostRuns: GhostRun[],
  inputs: number[],
  each: (sim: SimulationState) => void
): SimulationState => {
  const sim = createInitialSimulation(level, ghostRuns);
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    each(sim);
  }
  return sim;
};

/** Every event of a part's final run, as `tick event`. */
const eventLog = (level: LevelDef, part: Part): string[] => {
  const sol = solveLevelWithScript(level, part);
  const out: string[] = [];
  replay(level, sol.ghostRuns, sol.winningInputs, (sim) => {
    for (const e of sim.events) out.push(`${sim.tick} ${e}`);
  });
  return out;
};

/** The inputs a Mirror echo needs to walk `run`'s path: Left ↔ Right. */
const mirrored = (run: GhostRun): GhostRun => ({
  ...run,
  inputs: run.inputs.map((i) => {
    const swapped =
      ((i & INPUT_LEFT) !== 0 ? INPUT_RIGHT : 0) |
      ((i & INPUT_RIGHT) !== 0 ? INPUT_LEFT : 0);
    return (i & ~(INPUT_LEFT | INPUT_RIGHT)) | swapped;
  }),
});

/** Down the west stair, then up E4w, WH and the glass stair. */
const climb: WaypointAction[] = DAILY_067_SOLUTION.finalPlayer.slice(0, 7);

/** Echo A's job on PW (it leaves the dais at once). */
const toPW: WaypointAction[] = [
  { kind: 'runTo', x: 840 },
  { kind: 'runTo', x: 700 },
  { kind: 'jumpTo', x: 510 },
];

/** The solution with your catwalk walk starting at `tick`. */
const walkAt = (tick: number): LevelSolutionScript => ({
  ...DAILY_067_SOLUTION,
  finalPlayer: DAILY_067_SOLUTION.finalPlayer.map((a) =>
    a.kind === 'waitUntil' ? { ...a, tick } : a
  ),
});

const centreX = (a: { x: number }) => a.x + ACTOR_WIDTH / 2;
const feet = (a: { y: number }) => a.y + ACTOR_HEIGHT;

void describe('Daily 67 · Looking-Glass Ferals', () => {
  void it('plays as designed: A holds PW, turns feral and dies in LE under B', () => {
    const sol = solveLevelWithScript(DAILY_067, DAILY_067_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const log: string[] = [];
    let upAt = -1;
    let feralMinX = Infinity;
    let feralMinFeet = Infinity;
    let feralAtGlass = -1;
    let bInField = 0;
    let bExposure = 0;
    const cf = DAILY_067.riftFields?.find((f) => f.id === 'cf')?.rect;
    assert.ok(cf);
    const sim = replay(DAILY_067, sol.ghostRuns, sol.winningInputs, (s) => {
      for (const e of s.events) {
        if (
          /^(rift-fracture|switch-o\w+:(pw|qe)|clone-shorted|laser-restored)/.test(
            e
          )
        ) {
          log.push(`${s.tick} ${e}`);
        }
      }
      // You stand on the catwalk while PW still holds the stair out.
      if (upAt < 0 && s.player.onGround && feet(s.player) === 100) {
        upAt = s.tick;
        assert.equal(s.activeSwitches['pw'], true);
      }
      const a = s.ghosts[0]!;
      if (a.alive && a.strain === 'feral') {
        feralMinX = Math.min(feralMinX, a.x);
        feralMinFeet = Math.min(feralMinFeet, feet(a));
        if (feralAtGlass < 0 && a.onGround && a.x === 980)
          feralAtGlass = s.tick;
      }
      // The rule spotlight: already Mirror, B builds no crimson exposure.
      const b = s.ghosts[1]!;
      const by = b.y + ACTOR_HEIGHT / 2;
      if (
        centreX(b) >= cf.x &&
        centreX(b) <= cf.x + cf.w &&
        by >= cf.y &&
        by <= cf.y + cf.h
      ) {
        bInField += 1;
        bExposure = Math.max(bExposure, s.corruption?.exposure[1] ?? 0);
      }
    });
    assert.equal(sim.status, 'escaped');
    assert.equal(sim.tick, 1171);
    assert.deepEqual(log, [
      '60 rift-fracture:cy:1',
      '122 switch-on:pw',
      '423 switch-off:pw',
      '634 rift-fracture:cf:0',
      '1044 clone-shorted:0:le',
      '1164 laser-restored:le',
      '1171 switch-on:qe',
    ]);
    assert.ok(upAt > 0 && upAt < 423, `on the catwalk at ${upAt}`);
    // The feral never gets past the glass or up to the dais: it waits
    // against EP (from 794) until you walk, and follows you east.
    assert.equal(feralMinX, 980);
    assert.ok(feralMinFeet > 200);
    assert.equal(feralAtGlass, 794);
    assert.ok(bInField > 800, `B spends ${bInField} ticks in the crimson hall`);
    assert.equal(bExposure, 0);
    assert.deepEqual(
      sim.ghosts.map((g) => [g.alive, g.strain]),
      [
        [false, 'feral'],
        [true, 'mirror'],
      ]
    );
  });

  void it('walks B on the exact reflection of its west recording', () => {
    const sol = solveLevelWithScript(DAILY_067, DAILY_067_SOLUTION);
    // B's recording, replayed as the recorder (echo A behind it).
    const rec = createInitialSimulation(DAILY_067, sol.ghostRuns.slice(0, 1));
    const path = [{ x: rec.player.x, y: rec.player.y }];
    for (const inp of sol.ghostRuns[1]!.inputs) {
      stepSimulation(rec, inp);
      path.push({ x: rec.player.x, y: rec.player.y });
    }
    // It ends on the unwired Rehearsal plate, QE's reflection.
    const end = path[path.length - 1]!;
    assert.ok(Math.abs(centreX(end) - 120) <= 6 && feet(end) === 320);
    let worst = 0;
    replay(DAILY_067, sol.ghostRuns, sol.winningInputs, (s) => {
      if (s.tick < 60) return;
      const b = s.ghosts[1]!;
      const r = path[Math.min(s.tick, path.length - 1)]!;
      worst = Math.max(worst, Math.abs(centreX(b) - (1920 - centreX(r))));
      assert.equal(b.y, r.y);
    });
    assert.ok(worst < 1e-6, `off its reflection by ${worst} px`);
  });

  void it('is mirror-symmetric about x 960 except the west-only shelf and stair', () => {
    const only = new Set(['lg-sw', 'lg-gb1', 'lg-gb2', 'lg-catwalk']);
    const key = (p: {
      x: number;
      y: number;
      width: number;
      height: number;
      style: string;
    }) => `${p.x},${p.y},${p.width},${p.height},${p.style}`;
    const rest = DAILY_067.platforms.filter((p) => !only.has(p.id));
    const keys = new Set(rest.map(key));
    for (const p of rest) {
      const m = { ...p, x: 1920 - p.x - p.width };
      assert.ok(keys.has(key(m)), `${p.id} has no reflection`);
    }
  });

  void it('leaves a 1.9 s window to start the catwalk walk (756–868)', () => {
    const escapes = (tick: number) => {
      const sol = solveLevelWithScript(DAILY_067, walkAt(tick));
      return verifyRun(DAILY_067, sol.ghostRuns, sol.winningInputs).escaped;
    };
    // Too early and LE is back on as B steps off BL; too late, it's live.
    assert.equal(escapes(755), false);
    assert.equal(escapes(756), true);
    assert.equal(escapes(868), true);
    assert.equal(escapes(869), false);
  });

  void it('turns a clean echo feral on B route: only a Mirror crosses', () => {
    // B written unmirrored, off the dais at once: a clean echo walking east.
    const clean: Part = {
      clones: [
        DAILY_067_SOLUTION.clones[0]!,
        {
          actions: [
            { kind: 'runTo', x: 1540, maxTicks: 400 },
            { kind: 'jumpTo', x: 1540 },
            { kind: 'waitUntil', tick: 1080 },
            { kind: 'runTo', x: 1680 },
            { kind: 'jumpTo', x: 1720 },
            { kind: 'jumpTo', x: 1800 },
          ],
        },
      ],
      finalPlayer: DAILY_067_SOLUTION.finalPlayer,
    };
    const log = eventLog(DAILY_067, clean);
    assert.ok(log.some((e) => / rift-fracture:cf:1$/.test(e)));
    assert.equal(verified(DAILY_067, clean), false);
  });

  void it('weighs PW only with a clean echo: two Mirror echoes fail', () => {
    // Echo 1 breaks Mirror, holds PW while you climb, walks back over the
    // dais, through the crimson hall and into LE as echo 2 crosses. The
    // inputs are written in the mirror (recorded straight with no fields,
    // then Left ↔ Right).
    const noFields: LevelDef = { ...DAILY_067, riftFields: [] };
    const part: Part = {
      clones: [
        {
          actions: [
            { kind: 'waitUntil', tick: 62 },
            ...toPW,
            { kind: 'waitUntil', tick: 520 },
            { kind: 'jumpTo', x: 720 },
            { kind: 'jumpTo', x: 800 },
            { kind: 'jumpTo', x: 930 },
            { kind: 'runTo', x: 1540, maxTicks: 400 },
            { kind: 'waitUntil', tick: 1000 },
            { kind: 'runTo', x: 1640, maxTicks: 60 },
          ],
        },
        {
          actions: [
            { kind: 'waitUntil', tick: 100 },
            { kind: 'runTo', x: 1440, maxTicks: 400 },
            { kind: 'jumpTo', x: 1540 },
            { kind: 'waitUntil', tick: 1020 },
            { kind: 'runTo', x: 1680 },
            { kind: 'jumpTo', x: 1720 },
            { kind: 'jumpTo', x: 1800 },
            { kind: 'wait', ticks: 20 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 840 },
        { kind: 'waitUntil', tick: 150 },
        ...climb,
        { kind: 'runTo', x: 1790, maxTicks: 600 },
        { kind: 'wait', ticks: 600 },
      ],
    };
    const sol = solveLevelWithScript(noFields, part);
    assert.equal(sol.escaped, true, sol.failReason);
    const runs = sol.ghostRuns.map(mirrored);
    // The doc's plain PW: both Mirror, no feral, out at 1111.
    const plainPW: LevelDef = {
      ...DAILY_067,
      switches: DAILY_067.switches.map((s) => ({ ...s, cleanOnly: false })),
    };
    const doc = verifyRun(plainPW, runs, sol.winningInputs);
    assert.equal(doc.escaped, true);
    assert.equal(doc.ticks, 1111);
    // The clean plate: the Mirror echo stands on PW and it stays up.
    let mirrorOnPW = 0;
    replay(DAILY_067, runs, sol.winningInputs, (s) => {
      const g = s.ghosts[0]!;
      if (
        g.strain === 'mirror' &&
        g.onGround &&
        feet(g) === 280 &&
        Math.abs(centreX(g) - 510) <= 30
      ) {
        mirrorOnPW += 1;
        assert.equal(s.activeSwitches['pw'], false);
      }
    });
    assert.ok(mirrorOnPW > 200);
    assert.equal(verifyRun(DAILY_067, runs, sol.winningInputs).escaped, false);
  });

  void it('runs the catwalk to the wall: no clean echo walks it down to QE', () => {
    // A holds PW; a clean echo climbs the stair behind you, walks the
    // catwalk over the crimson hall and drops off its end onto QE.
    const part: Part = {
      clones: [
        { actions: [...toPW, { kind: 'wait', ticks: 900 }] },
        {
          actions: [
            { kind: 'runTo', x: 840 },
            { kind: 'waitUntil', tick: 130 },
            ...climb,
            { kind: 'runTo', x: 1850, maxTicks: 600 },
            { kind: 'runTo', x: 1800 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 840 },
        { kind: 'waitUntil', tick: 160 },
        ...climb,
        { kind: 'runTo', x: 1790, maxTicks: 600 },
        { kind: 'wait', ticks: 300 },
      ],
    };
    assert.equal(verified(DAILY_067, part), false);
    // The doc's catwalk ended at x 1800: no Mirror, no feral, 928 ticks.
    const docCatwalk: LevelDef = {
      ...DAILY_067,
      platforms: DAILY_067.platforms.map((p) =>
        p.id === 'lg-catwalk' ? { ...p, width: 1620 } : p
      ),
    };
    const sol = solveLevelWithScript(docCatwalk, part);
    assert.equal(
      verifyRun(docCatwalk, sol.ghostRuns, sol.winningInputs).escaped,
      true
    );
    assert.equal(sol.ticks, 928);
  });

  void it('keeps echo A off the paradox snag: the doc echo-glass shelf stalls it', () => {
    // Replayed as you, A's recording falls through echo glass: on the
    // doc's shelf (and plain plate) A snags into Stall on PW for good.
    const glassShelf: LevelDef = {
      ...DAILY_067,
      platforms: DAILY_067.platforms.map((p) =>
        p.id === 'lg-sw'
          ? { ...p, style: 'stone', height: 20, solidFor: 'echoes' }
          : p
      ),
      switches: DAILY_067.switches.map((s) => ({ ...s, cleanOnly: false })),
    };
    const log = eventLog(glassShelf, DAILY_067_SOLUTION);
    assert.ok(log.includes('189 paradox-snag:0'));
    assert.ok(!log.some((e) => / rift-fracture:cf:0$/.test(e)));
    assert.equal(verified(glassShelf, DAILY_067_SOLUTION), false);
  });

  void it('takes the glass stair to reach the catwalk: no stair, no anchor swing', () => {
    const highest = (part: Part) => {
      const sol = solveLevelWithScript(DAILY_067, part);
      let top = Infinity;
      const events: string[] = [];
      replay(DAILY_067, sol.ghostRuns, sol.winningInputs, (s) => {
        top = Math.min(top, feet(s.player));
        events.push(...s.events);
      });
      return { top, events };
    };
    // No echo on PW: the stair stays in.
    const alone = highest({
      clones: [],
      finalPlayer: [...climb, { kind: 'runTo', x: 900 }],
    });
    assert.ok(alone.top > 150, `feet up to ${alone.top}`);
    // An Anchor Arrow in the catwalk's underside from the WH corner, the
    // chain reeled in and pumped: the swing tops out under the catwalk.
    const swing = highest({
      clones: [],
      finalPlayer: [
        ...climb.slice(0, 4),
        { kind: 'runTo', x: 140 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true, arrow: 'anchor' },
        { kind: 'wait', ticks: 30 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'pump', times: 4, dir: -1 },
        { kind: 'waitForSwing', dir: -1, angleDeg: 30 },
        { kind: 'chain', action: 'release' },
        { kind: 'wait', ticks: 60 },
      ],
    });
    assert.ok(
      swing.events.some((e) => /^anchor-embedded:.*:lg-catwalk$/.test(e))
    );
    assert.ok(swing.events.some((e) => e.startsWith('swing-launch:-1')));
    assert.ok(swing.top > 150, `feet up to ${swing.top}`);
  });

  void it('leaves QE to the Mirror: a feral past the beam waits under EH', () => {
    // Both echoes feral: B walks east at once. The first one through
    // shorts LE, the second runs under the dark beam after you and waits
    // on the floor under you; you are out of its reach, so it never hops
    // up onto EH and QE.
    const twoFerals: Part = {
      clones: [
        DAILY_067_SOLUTION.clones[0]!,
        {
          actions: [
            { kind: 'runTo', x: 1300, maxTicks: 200 },
            { kind: 'wait', ticks: 200 },
          ],
        },
      ],
      finalPlayer: [
        ...DAILY_067_SOLUTION.finalPlayer.slice(0, -1),
        { kind: 'wait', ticks: 900 },
      ],
    };
    const sol = solveLevelWithScript(DAILY_067, twoFerals);
    let pastBeam = 0;
    const sim = replay(DAILY_067, sol.ghostRuns, sol.winningInputs, (s) => {
      for (const g of s.ghosts) {
        if (!g.alive || g.strain !== 'feral' || g.x <= 1610) continue;
        pastBeam += 1;
        assert.equal(feet(g), 480);
        assert.equal(s.activeSwitches['qe'], false);
      }
    });
    assert.ok(pastBeam > 600, `a feral past the beam for ${pastBeam} ticks`);
    assert.equal(sim.status, 'running');
  });
});
