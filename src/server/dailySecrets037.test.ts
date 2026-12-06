import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { DAILY_037, DAILY_037_SOLUTION } from '../shared/chambers/daily037';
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

/**
 * daily-037 · Rising Sand: no secrets (the doc places no gold). These checks
 * pin the design instead: the sump archer builds the P1 ladder and the sand
 * swallows it, echo 2 is your step to L3, and two statues are your steps to
 * L7 and L8. They also keep the cheeses found in the build closed: building
 * P1 yourself with shots loosed mid-jump (ironwood), and an archer that
 * climbs out of the sump to be your step as well.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const segments = DAILY_037_SOLUTION.segments ?? [];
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
const play = (level: LevelDef, p: Part, segment: number) => {
  const sol = solveLevelWithScript(level, p, segment);
  const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
    segment,
  });
  const seen: Array<[number, string]> = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) seen.push([sim.tick, e]);
  }
  return { sol, sim, seen };
};

const tickOf = (seen: Array<[number, string]>, event: string): number =>
  seen.find(([, e]) => e === event)?.[0] ?? -1;

/**
 * You alone, building P1 from F0: at the wall, draw, jump, loose the 45°
 * shot 10 ticks into the jump (the rung lands under your apex), land on
 * it; three times, then a last jump. Returns your highest feet.
 */
const midairClimb = (level: LevelDef): { top: number; rungs: number } => {
  const inputs: InputBitmask[] = [];
  const hold = (inp: InputBitmask, n: number) => {
    for (let i = 0; i < n; i += 1) inputs.push(inp);
  };
  hold(INPUT_RIGHT, 12);
  hold(INPUT_NONE, 40);
  for (let r = 0; r < 4; r += 1) {
    hold(INPUT_RIGHT, 1);
    hold(INPUT_FIRE, 14);
    hold(INPUT_FIRE | INPUT_JUMP, 10);
    hold(INPUT_JUMP | INPUT_RIGHT, 8);
    hold(INPUT_RIGHT, 60);
    hold(INPUT_NONE, 32);
  }
  const sim = createInitialSimulation(level, [], 'hooded-runner', {
    segment: 0,
  });
  let top = Infinity;
  let stuck = 0;
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    top = Math.min(top, sim.player.y + 38);
    stuck += sim.events.filter((e) => e.startsWith('arrow-stuck:p1:')).length;
  }
  return { top, rungs: stuck };
};

void describe('Daily 37 · Rising Sand', () => {
  void it('lets the sand take the archer once the ladder is in', () => {
    const { sol, sim, seen } = play(DAILY_037, part(0), 0);
    assert.equal(sol.escaped, true, sol.failReason ?? '');
    assert.equal(sim.tick, 911);
    const stuck = seen.filter(([, e]) => e.startsWith('arrow-stuck:p1:'));
    assert.equal(stuck.length, 4);
    // Echo 1 is swallowed after its last shot, before that arrow lands.
    const drowned = tickOf(seen, 'clone-drowned:0');
    assert.ok(drowned > 0 && drowned < stuck[3]![0]);
    // Echo 2 stands on L2, still there when you've gone.
    assert.equal(sim.ghosts[1]!.alive, true);
    assert.equal(sim.ghosts[1]!.y + 38, 1540);
  });

  void it('turns both upper echoes to stone as your steps', () => {
    const { sol, sim, seen } = play(DAILY_037, part(1), 1);
    assert.equal(sol.escaped, true, sol.failReason ?? '');
    assert.equal(sim.tick, 513);
    assert.ok(tickOf(seen, 'clone-petrified:0:sp-a') > 0);
    assert.ok(tickOf(seen, 'clone-petrified:1:sp-b') > 0);
  });

  void it('holds only long shots in the ironwood, so you cannot build P1', () => {
    const real = midairClimb(DAILY_037);
    assert.equal(real.rungs, 0, 'every close shot snaps');
    assert.ok(real.top > 1900, `highest feet ${real.top}`);
    // Plain wood: three rungs loosed mid-jump and you're up on L1.
    const plainWood: LevelDef = {
      ...DAILY_037,
      panels: (DAILY_037.panels ?? []).map(({ minFlight: _, ...pn }) => pn),
    };
    const plain = midairClimb(plainWood);
    assert.ok(plain.rungs >= 3);
    assert.ok(plain.top <= 1620, `highest feet ${plain.top}`);
  });

  void it('traps the archer in the sump, so one echo cannot be both', () => {
    // One echo fires the ladder, climbs back out of the sump, climbs the
    // ladder and stands on L2 for you.
    const archer = part(0).clones[0]!.actions.slice(0, -1);
    const up = (x = 880): WaypointAction => ({ kind: 'jumpTo', x });
    const one: Part = {
      clones: [
        {
          roleLabel: 'fires P1, climbs out, stands on L2',
          actions: [
            ...archer,
            { kind: 'runTo', x: 620 },
            up(640),
            up(790),
            up(),
            up(),
            up(),
            up(),
            up(860),
            { kind: 'jumpTo', x: 600 },
            { kind: 'wait', ticks: 300 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'waitUntil', tick: 300 },
        ...part(0).finalPlayer.slice(1),
      ],
    };
    assert.equal(verified(DAILY_037, one), false);
    // A step out of the sump (60 px under F0) and one echo was enough.
    const escape: LevelDef = {
      ...DAILY_037,
      platforms: [
        ...DAILY_037.platforms,
        {
          id: 'escape',
          x: 600,
          y: 2080,
          width: 80,
          height: 24,
          style: 'ledge',
        },
      ],
    };
    assert.equal(verified(escape, one), true);
  });
});
