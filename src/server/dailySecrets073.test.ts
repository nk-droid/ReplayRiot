import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_JUMP, INPUT_NONE, INPUT_RIGHT } from '../shared/api';
import { bloomCycleOpen, type BloomDef } from '../shared/blooms';
import { block, spawnOn } from '../shared/chambers/build';
import { DAILY_073, DAILY_073_SOLUTION } from '../shared/chambers/daily073';
import type { LevelDef, PlatformDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
} from '../shared/simulation';

/**
 * daily-073 · Bloom Rhythm: no secrets (the doc places no gold). These checks
 * pin the design: two frozen beats in the static and a statue on the spikes
 * carry you over the off-beats, an arrow drops the crate that holds the
 * bridge, and the cheese routes found in the build stay shut (hopping an
 * off-beat, leaping past a bloom, jumping the pit, shoving the crate off
 * its plate).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;
const segment = (i: number): Part => DAILY_073_SOLUTION.segments![i]!;

/** Solves a segment's script and has the server verify it. */
const run = (level: LevelDef, seg: number, part: Part) => {
  const sol = solveLevelWithScript(level, part, seg);
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs, {
    segment: seg,
  });
  return { sol, escaped: sol.escaped && v.escaped };
};

/** The final run's events (tick-stamped) and who rode whom. */
const events = (seg: number) => {
  const { sol } = run(DAILY_073, seg, segment(seg));
  const sim = createInitialSimulation(
    DAILY_073,
    sol.ghostRuns,
    'hooded-runner',
    { segment: seg }
  );
  const out: string[] = [];
  const rodeEcho1 = new Set<string>();
  for (const inp of sol.winningInputs) {
    stepSimulation(sim, inp);
    for (const e of sim.events) out.push(`${sim.tick}:${e}`);
    if (sim.player.rideIdx === 0) rodeEcho1.add('runner');
    if (sim.ghosts[1]?.rideIdx === 0) rodeEcho1.add('echo 2');
  }
  return { sol, sim, out, rodeEcho1 };
};

const tickOf = (out: string[], event: string): number => {
  const hit = out.find((e) => e.endsWith(`:${event}`));
  return hit ? Number(hit.split(':')[0]) : -1;
};

const blooms = (
  level: LevelDef,
  f: (b: BloomDef) => BloomDef | null
): LevelDef => ({
  ...level,
  blooms: (level.blooms ?? []).flatMap((b) => {
    const next = f(b);
    return next ? [next] : [];
  }),
});

const bloomById = (level: LevelDef, id: string): BloomDef =>
  (level.blooms ?? []).find((b) => b.id === id)!;

/** A bloom's east lip (petals are 80 px). */
const lip = (level: LevelDef, id: string): number => {
  const b = bloomById(level, id);
  return b.x + (b.width ?? 120) / 2;
};

/** The world as it stands at tick t0, the runner spawned at (x, feet y). */
const at = (
  level: LevelDef,
  seg: number,
  t0: number,
  x: number,
  feet = 480,
  extra: PlatformDef[] = []
): LevelDef => ({
  ...level,
  platforms: [...level.platforms, ...extra],
  blooms: (level.blooms ?? []).map((b) => ({
    ...b,
    phase: (b.phase ?? 0) - t0,
  })),
  segments: level.segments!.map((s, i) =>
    i === seg ? { ...s, spawn: spawnOn(x, feet) } : s
  ),
});

/**
 * Every jump east: idle d ticks, walk a, then jump held h (Right held all
 * the while, so the longest reach for its airtime). The first that lands
 * on `target` (a platform id), or ''.
 */
const leap = (
  level: LevelDef,
  seg: number,
  target: string,
  ds: number[],
  as: number[],
  hs: number[]
): string => {
  for (const d of ds) {
    for (const a of as) {
      for (const h of hs) {
        const sim = createInitialSimulation(level, [], 'hooded-runner', {
          segment: seg,
        });
        for (let t = 0; t < d + a + 140 && sim.status === 'running'; t += 1) {
          let inp = t >= d ? INPUT_RIGHT : INPUT_NONE;
          if (t >= d + a && t < d + a + h) inp |= INPUT_JUMP;
          stepSimulation(sim, inp);
          if (sim.player.onGround && sim.player.groundId === target) {
            return `d ${d} a ${a} h ${h}`;
          }
        }
      }
    }
  }
  return '';
};

const range = (lo: number, hi: number): number[] =>
  Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

/** The first tick a bloom opens. */
const firstOpening = (def: BloomDef): number => {
  let t = 1;
  while (!(bloomCycleOpen(def, t) && !bloomCycleOpen(def, t - 1))) t += 1;
  return t;
};

/**
 * Standing on `from`'s east lip as it opens: every jump from its last open
 * ticks (and coyote time after) for `to`.
 */
const hopOffBeat = (level: LevelDef, seg: number, from: string, to: string) => {
  const def = bloomById(level, from);
  const open = def.openTicks ?? def.cycle / 2;
  const lvl = at(level, seg, firstOpening(def), lip(level, from) - 28);
  return leap(
    lvl,
    seg,
    `bloom-petals-${to}`,
    range(open - 10, open + 6),
    range(0, 9),
    [14, 17, 20]
  );
};

/**
 * From `from`'s east lip, or off a body-sized step overhanging it as far as
 * an echo can stand (25 px: a body needs 3 px of floor), with the bloom in
 * between gone and both always open: the best leap.
 */
const skip = (
  level: LevelDef,
  seg: number,
  from: string,
  over: string,
  target: string,
  step: boolean
) => {
  const edge = lip(level, from);
  const open = blooms(level, (b) =>
    b.id === over ? null : { ...b, openTicks: b.cycle }
  );
  const lvl = step
    ? at(open, seg, 0, edge - 3, 442, [block('step', edge - 3, 442, 28, 38)])
    : at(open, seg, 0, edge - 28);
  return leap(lvl, seg, target, [0], range(0, 16), [20]);
};

void describe('Daily 73 · Bloom Rhythm', () => {
  void it('clears both segments on two frozen beats each, and needs every echo', () => {
    const all = solveLevelWithScript(DAILY_073, DAILY_073_SOLUTION);
    assert.equal(all.escaped, true, all.failReason);
    assert.equal(all.ticks, 2256);

    const s1 = events(0);
    assert.equal(s1.sim.status, 'escaped');
    assert.deepEqual(
      s1.out.filter((e) => e.includes('rift-fracture')),
      ['455:rift-fracture:grey-b2:0', '733:rift-fracture:grey-b4:1']
    );
    assert.equal(tickOf(s1.out, 'beacon-lit:0'), 1146);
    // Echo 2 and you both cross B2 on echo 1's head; it doesn't stall there.
    assert.deepEqual([...s1.rodeEcho1].sort(), ['echo 2', 'runner']);
    // Both stalls outlive their blooms: still in the air at the beacon.
    assert.deepEqual(
      s1.sim.ghosts.map((g) => [g.alive, g.strain, g.y]),
      [
        [true, 'stall', 442],
        [true, 'stall', 442],
      ]
    );

    const s2 = events(1);
    assert.equal(s2.sim.status, 'escaped');
    assert.equal(tickOf(s2.out, 'switch-on:p3'), 98);
    assert.ok(s2.out.some((e) => /^62:bloom-snap:h1:/.test(e)));
    assert.equal(tickOf(s2.out, 'rift-fracture:grey-d2:0'), 435);
    assert.equal(tickOf(s2.out, 'clone-petrified:1:sp-s'), 690);
    assert.equal(s2.sim.tick, 1110);
    assert.deepEqual([...s2.rodeEcho1].sort(), ['echo 2', 'runner']);

    for (const seg of [0, 1]) {
      const { sol } = run(DAILY_073, seg, segment(seg));
      for (let drop = 0; drop < 2; drop += 1) {
        const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
        assert.equal(
          verifyRun(DAILY_073, fewer, sol.winningInputs, { segment: seg })
            .escaped,
          false,
          `segment ${seg + 1} without echo ${drop + 1}`
        );
      }
    }
  });

  void it('has no hop over an off-beat at any moment; the doc’s 30-tick ones did', () => {
    // Each pair shares a cycle, so one opening covers every moment.
    for (const [seg, from, to] of [
      [0, 'b2', 'b3'],
      [0, 'b4', 'b5'],
      [1, 'd2', 'd3'],
      [1, 'd4', 'd5'],
    ] as const) {
      assert.equal(hopOffBeat(DAILY_073, seg, from, to), '', `${from} → ${to}`);
    }
    // The doc's clocks: B2 shuts at c 180, B3 opens at 210; B4 at 120, B5 150.
    const doc = blooms(DAILY_073, (b) =>
      b.id === 'b2'
        ? { ...b, cycle: 240, openTicks: 120, phase: 60 }
        : b.id === 'b3'
          ? { ...b, cycle: 240, openTicks: 72, phase: 210 }
          : b.id === 'b4'
            ? { ...b, cycle: 180, openTicks: 90, phase: 30 }
            : b.id === 'b5'
              ? { ...b, cycle: 180, openTicks: 60, phase: 150 }
              : b
    );
    assert.notEqual(hopOffBeat(doc, 0, 'b2', 'b3'), '');
    assert.notEqual(hopOffBeat(doc, 0, 'b4', 'b5'), '');
  });

  void it('lets no leap skip a bloom, even off an echo on the lip; at the doc’s 160 px one did', () => {
    for (const [seg, from, over, target] of [
      [0, 'b1', 'b2', 'bloom-petals-b3'],
      [0, 'b3', 'b4', 'bloom-petals-b5'],
      [0, 'b4', 'b5', 'br-g2'],
      [1, 'd1', 'd2', 'bloom-petals-d3'],
      [1, 'd3', 'd4', 'bloom-petals-d5'],
      [1, 'd4', 'd5', 'br-g5'],
    ] as const) {
      for (const step of [false, true]) {
        assert.equal(
          skip(DAILY_073, seg, from, over, target, step),
          '',
          `${from} past ${over}${step ? ' off a step' : ''}`
        );
      }
    }
    const spacing = (gap: number) =>
      blooms(DAILY_073, (b) => {
        const i = ['b1', 'b2', 'b3', 'b4', 'b5'].indexOf(b.id);
        return i < 0 ? b : { ...b, x: 1140 + gap * i };
      });
    // The doc's 160 px: a coyote leap from B1 skips B2. At 180, off a step.
    assert.notEqual(
      skip(spacing(160), 0, 'b1', 'b2', 'bloom-petals-b3', false),
      ''
    );
    assert.equal(
      skip(spacing(180), 0, 'b1', 'b2', 'bloom-petals-b3', false),
      ''
    );
    assert.notEqual(
      skip(spacing(180), 0, 'b1', 'b2', 'bloom-petals-b3', true),
      ''
    );
    // Nor does a statue anywhere on SP's spikes reach G5: you ride D5.
    const sp = DAILY_073.platforms.find((p) => p.id === 'br-sp')!;
    const noD5 = blooms(DAILY_073, (b) => (b.id === 'd5' ? null : b));
    for (const sx of [sp.x - 25, sp.x + 12, sp.x + 37]) {
      const lvl = at(noD5, 1, 0, sx, 442, [block('statue', sx, 442, 28, 38)]);
      assert.equal(leap(lvl, 1, 'br-g5', [0], range(0, 16), [20]), '');
    }
  });

  void it('crosses the pit only on bridge G3; the doc’s 200 px pit was a running jump', () => {
    const noBridge = (level: LevelDef): LevelDef => ({
      ...level,
      platforms: level.platforms.filter((p) => p.id !== 'g3'),
    });
    const g4 = DAILY_073.platforms.find((p) => p.id === 'br-g4')!;
    const pitX = g4.x - 300;
    // Off the lip, or off a crate pushed out over it as far as it holds.
    const fromLip = at(noBridge(DAILY_073), 1, 0, pitX - 28);
    assert.equal(leap(fromLip, 1, 'br-g4', [0], range(0, 16), [20]), '');
    const offCrate: LevelDef = {
      ...at(noBridge(DAILY_073), 1, 0, pitX - 3, 440),
      crates: [{ id: 'cr', x: pitX - 3, y: 440, size: 40 }],
    };
    assert.equal(leap(offCrate, 1, 'br-g4', [0], range(0, 16), [20]), '');
    // The doc's pit: G4 200 px from the lip.
    const docPit: LevelDef = {
      ...fromLip,
      platforms: fromLip.platforms.map((p) =>
        p.id === 'br-g4' ? { ...p, x: pitX + 200, width: 200 } : p
      ),
    };
    assert.notEqual(leap(docPit, 1, 'br-g4', [0], range(0, 16), [20]), '');
  });

  void it('wedges the crate on P3 in its cup; on the doc’s floor plate walkers shoved it off', () => {
    // The cup filled in, P3 on the floor under H1 as the doc has it.
    const cup = DAILY_073.platforms.find((p) => p.id === 'br-cup')!;
    const floorPlate: LevelDef = {
      ...DAILY_073,
      platforms: DAILY_073.platforms.map((p) =>
        p.id === 'br-cup' ? { ...p, y: cup.y - 40, height: p.height + 40 } : p
      ),
      switches: DAILY_073.switches.map((sw) =>
        sw.id === 'p3' ? { ...sw, y: sw.y - 40 } : sw
      ),
    };
    assert.equal(run(DAILY_073, 1, segment(1)).escaped, true);
    const shoved = run(floorPlate, 1, segment(1));
    assert.equal(shoved.escaped, false);
    // CR still lands on P3 there: it's the walkers who push it off.
    const sim = createInitialSimulation(
      floorPlate,
      shoved.sol.ghostRuns.slice(0, 1),
      'hooded-runner',
      { segment: 1 }
    );
    const offs: number[] = [];
    for (let t = 0; t < 400 && sim.status === 'running'; t += 1) {
      stepSimulation(sim, INPUT_NONE);
      if (sim.events.includes('switch-off:p3')) offs.push(sim.tick);
    }
    assert.ok(offs.length > 0, 'echo 1 shoved CR off the floor plate');
  });
});
