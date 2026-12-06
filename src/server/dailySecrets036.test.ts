import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_036, DAILY_036_SOLUTION } from '../shared/chambers/daily036';
import type { LevelDef } from '../shared/levels';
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
 * daily-036 · Collapse: no secrets (the doc places no gold). These checks pin
 * the design instead: in each segment the melter turns to stone on its
 * barricade's thorns and the statue melts the stack top-down, the archer
 * lights the gate's bullseye through the gallery slit, and you leave the
 * start inside the six-second shadow. They also keep the cheeses found in
 * the build closed: the doc's plain barricade (you jump it from its step),
 * and a gallery that let you drop past the barricade.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const segments = DAILY_036_SOLUTION.segments ?? [];
const part = (i: number): Part => {
  const seg = segments[i];
  assert.ok(seg, `segment ${i} is scripted`);
  return { clones: seg.clones, finalPlayer: seg.finalPlayer };
};

const verified = (level: LevelDef, p: Part, segment = 0): boolean => {
  const sol = solveLevelWithScript(level, p, segment);
  return verifyRun(level, sol.ghostRuns, sol.winningInputs, { segment })
    .escaped;
};

/** Runs a part and collects the events it raised, with their ticks. */
const eventsOf = (p: Part, segment: number) => {
  const sol = solveLevelWithScript(DAILY_036, p, segment);
  const sim = createInitialSimulation(
    DAILY_036,
    sol.ghostRuns,
    'hooded-runner',
    {
      segment,
    }
  );
  const seen: Array<[number, string]> = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) seen.push([sim.tick, e]);
  }
  return { sol, sim, seen };
};

const firstTick = (seen: Array<[number, string]>, event: string): number =>
  seen.find(([, e]) => e === event)?.[0] ?? -1;

/** The archer alone (segment 1): it lights TB1 through the slit. */
const archerOnly = (): Part['clones'] => [part(0).clones[0]!];

void describe('Daily 36 · Collapse', () => {
  void it('melts each barricade under a statue, top block first', () => {
    const bars = ['b1', 'b2', 'b3'];
    const targets = ['tb1', 'tb2', 'tb3'];
    let total = 0;
    segments.forEach((_, i) => {
      const { sol, sim, seen } = eventsOf(part(i), i);
      assert.equal(
        sol.escaped,
        true,
        `segment ${i + 1}: ${sol.failReason ?? ''}`
      );
      assert.equal(sim.status, 'escaped');
      total += sim.tick;
      // The melter (echo 2) turns to stone on the thorns: never the archer.
      const stone = seen.find(([, e]) => e.startsWith('clone-petrified:'));
      assert.equal(stone?.[1], `clone-petrified:1:${bars[i]}-thorns`);
      assert.equal(sim.ghosts[0]!.alive, true, 'the archer lives');
      const top = firstTick(seen, `crumble-fall:${bars[i]}-top`);
      const mid = firstTick(seen, `crumble-fall:${bars[i]}-mid`);
      const low = firstTick(seen, `crumble-fall:${bars[i]}-low`);
      assert.ok(stone![0] < top && top < mid && mid < low);
      // The archer's arrow lights the bullseye; you pass while it's lit.
      assert.ok(firstTick(seen, `target-lit:${targets[i]}`) > low);
      // Nobody but the melter ever touches the thorns.
      assert.equal(
        seen.filter(([, e]) => e.startsWith('clone-petrified:')).length,
        1
      );
    });
    assert.equal(total, 820 + 994 + 590);
  });

  void it('opens only inside the six-second shadow', () => {
    const withStart = (start: number): Part => ({
      ...part(0),
      finalPlayer: part(0).finalPlayer.map((a, i) =>
        i === 0 ? { kind: 'waitUntil', tick: start } : a
      ),
    });
    // The melter leaves at once. Five seconds behind, its tiles are holes.
    const early = solveLevelWithScript(DAILY_036, withStart(300), 0);
    assert.equal(early.escaped, false);
    assert.match(early.failReason ?? '', /Abyss/);
    assert.equal(verified(DAILY_036, withStart(340)), true);
    // Nearly seven seconds behind, the barricade has grown back.
    assert.equal(verified(DAILY_036, withStart(400)), false);
  });

  void it('kills you on the thorns, so only an echo can melt a barricade', () => {
    // No melter: you hop step K1 and try to jump the barricade.
    const vault: Part = {
      clones: archerOnly(),
      finalPlayer: [
        { kind: 'runTo', x: 1330, maxTicks: 400 },
        { kind: 'jumpTo', x: 1400 },
        { kind: 'jumpTo', x: 1520 },
        { kind: 'runTo', x: 1650 },
        { kind: 'waitForSwitch', switchId: 'tb1', maxTicks: 600 },
        { kind: 'runTo', x: 1840 },
      ],
    };
    const sol = solveLevelWithScript(DAILY_036, vault, 0);
    assert.equal(sol.escaped, false);
    assert.match(sol.failReason ?? '', /spike|thorn|impal/i);
    // The doc's barricade had no lintel and no thorns: you jumped it.
    const plain: LevelDef = {
      ...DAILY_036,
      platforms: DAILY_036.platforms.filter((p) => p.id !== 'b1-lintel'),
      spikes: DAILY_036.spikes.filter((s) => s.id !== 'b1-thorns'),
    };
    assert.equal(verified(plain, vault), true);
  });

  void it('closes the gallery, so you cannot drop past the barricade', () => {
    // No melter: you walk the archer's gallery and drop off its east end.
    const gallery: Part = {
      clones: archerOnly(),
      finalPlayer: [
        { kind: 'jumpTo', x: 80 },
        { kind: 'jumpTo', x: 80 },
        { kind: 'jumpTo', x: 150 },
        { kind: 'runTo', x: 1650, maxTicks: 500 },
        { kind: 'waitForSwitch', switchId: 'tb1', maxTicks: 600 },
        { kind: 'runTo', x: 1840 },
      ],
    };
    assert.equal(verified(DAILY_036, gallery), false);
    const open: LevelDef = {
      ...DAILY_036,
      platforms: DAILY_036.platforms.filter((p) => p.id !== 'g1-end'),
    };
    assert.equal(verified(open, gallery), true);
  });

  void it('needs the archer: from the slit you cannot make the gate', () => {
    // No archer: you light TB1 through the slit yourself, then come back
    // down and follow the melter. The gate is shut again long before.
    const self: Part = {
      clones: [part(0).clones[1]!],
      finalPlayer: [
        { kind: 'jumpTo', x: 80 },
        { kind: 'jumpTo', x: 80 },
        { kind: 'jumpTo', x: 150 },
        { kind: 'runTo', x: 1580, maxTicks: 500 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'runTo', x: 160, maxTicks: 500 },
        { kind: 'runTo', x: 1400, maxTicks: 400 },
        { kind: 'jumpTo', x: 1520 },
        { kind: 'runTo', x: 1840 },
      ],
    };
    const { sol, seen } = eventsOf(self, 0);
    assert.ok(firstTick(seen, 'target-lit:tb1') > 0, 'your arrow lights it');
    assert.equal(sol.escaped, false);
  });
});
