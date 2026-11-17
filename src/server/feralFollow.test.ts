import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_071, STAGE_071_SOLUTION } from '../shared/chambers/stage071';
import { FERAL_FOLLOW_TICKS, feralTrailRing } from '../shared/feral';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  ACTOR_HEIGHT,
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

const FLOOR = 420;

const floor = (x: number, w: number): PlatformDef => ({
  id: `floor-${x}`,
  x,
  y: FLOOR,
  width: w,
  height: 540 - FLOOR,
  style: 'stone',
});

/**
 * A long hall: a crimson mote parked at x 300 turns a walking echo feral; a
 * wall at x 900–920 splits the hall; ring A hangs at (700, 340) (a walker
 * passes under it) and its twin B at (1100, 340), past the wall.
 */
const hall = (): LevelDef => ({
  id: 'feral-follow-test',
  dayLabel: 'Test',
  title: 'Test',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1000,
  parMoves: 1,
  width: 1600,
  spawn: { x: 60, y: FLOOR - ACTOR_HEIGHT },
  platforms: [
    floor(0, 1600),
    { id: 'wall', x: 900, y: 0, width: 20, height: FLOOR, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1500,
    y: FLOOR,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [],
  motes: [
    {
      id: 'red',
      strain: 'feral',
      path: [
        { x: 300, y: 400 },
        { x: 300, y: 400 },
      ],
      speed: 60,
    },
  ],
  portals: [{ id: 'ab', a: { x: 700, y: 340 }, b: { x: 1100, y: 340 } }],
});

/** An echo that waits `delay` ticks, then walks right into the mote. */
const feralEcho = (level: LevelDef, delay: number): GhostRun => {
  const sim = createInitialSimulation(level, []);
  for (let t = 0; t < delay; t += 1) stepSimulation(sim, INPUT_NONE);
  for (let t = 0; t < 80; t += 1) stepSimulation(sim, INPUT_RIGHT);
  return buildGhostRunFromState(sim, 'feral', 1);
};

/**
 * You start at x 360, walk right, hop into ring A (out of B past the wall)
 * and stop at x 1200. Returns the run's events by tick.
 */
const lure = (
  level: LevelDef,
  echo: GhostRun
): { sim: SimulationState; log: string[] } => {
  const sim = createInitialSimulation(level, [echo]);
  sim.player.x = 360;
  const log: string[] = [];
  for (let t = 0; t < 700 && sim.status === 'running'; t += 1) {
    const cx = sim.player.x + 14;
    let inp: InputBitmask = cx < 1200 ? INPUT_RIGHT : INPUT_NONE;
    if (cx > 640 && cx < 700) inp |= INPUT_JUMP;
    stepSimulation(sim, inp);
    for (const e of sim.events) log.push(`${sim.tick}:${e}`);
  }
  return { sim, log };
};

const tickOf = (log: string[], event: string): number => {
  const hit = log.find((e) => e.slice(e.indexOf(':') + 1) === event);
  return hit ? Number(hit.split(':')[0]) : -1;
};

void describe('Feral follows its target through a ring (stage 71)', () => {
  void it('hops into a hanging ring its target used under 3 s ago and comes out past the wall', () => {
    const level = hall();
    const { sim, log } = lure(level, feralEcho(level, 0));
    const mine = tickOf(log, 'portal-pass:ab:a:p');
    const its = tickOf(log, 'portal-pass:ab:a:g0');
    assert.ok(mine > 0, 'you went through ring A');
    assert.ok(its > mine, 'the feral went through after you');
    assert.ok(its - mine <= FERAL_FOLLOW_TICKS);
    // It came out of B, past the wall, and caught you there.
    assert.equal(sim.failReason, 'Caught by a feral echo!');
  });

  void it('a ring used more than 3 s before it gets there is forgotten: it walks under it to the wall', () => {
    const level = hall();
    // The echo sets off 2.5 s late: it reaches A long after the 3 s.
    const { sim, log } = lure(level, feralEcho(level, 150));
    assert.ok(tickOf(log, 'portal-pass:ab:a:p') > 0);
    assert.equal(tickOf(log, 'portal-pass:ab:a:g0'), -1);
    assert.equal(sim.status, 'running');
    const g = sim.ghosts[0]!;
    assert.equal(g.strain, 'feral');
    // Stopped against the wall's near face (x 900), under no ring.
    assert.ok(g.x + 28 <= 900 && g.x + 28 >= 880, `feral at ${g.x}`);
  });

  void it('feralTrailRing names the ring and the time left, then clears once it has been through', () => {
    const level = hall();
    const sim = createInitialSimulation(level, [feralEcho(level, 0)]);
    sim.player.x = 360;
    let seen: { ticksLeft: number } | null = null;
    for (let t = 0; t < 400 && sim.status === 'running'; t += 1) {
      const cx = sim.player.x + 14;
      let inp: InputBitmask = cx < 1200 ? INPUT_RIGHT : INPUT_NONE;
      if (cx > 640 && cx < 700) inp |= INPUT_JUMP;
      stepSimulation(sim, inp);
      const g = sim.ghosts[0]!;
      const trail = g.strain === 'feral' ? feralTrailRing(sim, g) : null;
      if (trail && !seen) {
        assert.deepEqual(trail.ring, { x: 700, y: 340 });
        seen = trail;
      }
      if (sim.events.includes('portal-pass:ab:a:g0')) {
        assert.equal(feralTrailRing(sim, g), null);
      }
    }
    assert.ok(seen && seen.ticksLeft <= FERAL_FOLLOW_TICKS);
  });

  void it('replays exactly: the server sees the same chase', () => {
    const level = hall();
    const echo = feralEcho(level, 0);
    const { sim } = lure(level, echo);
    const v = verifyRun(level, [echo], sim.recordedInputs);
    assert.equal(v.escaped, false);
    assert.equal(v.failReason, sim.failReason);
  });

  void it('stage 71: the feral follows you into A2 and is shut in the glass pit on PC', () => {
    const sol = solveLevelWithScript(STAGE_071, STAGE_071_SOLUTION);
    assert.equal(sol.escaped, true);
    const sim = createInitialSimulation(STAGE_071, sol.ghostRuns);
    const log: string[] = [];
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      for (const e of sim.events) log.push(`${sim.tick}:${e}`);
    }
    assert.ok(tickOf(log, 'portal-pass:a2b2:a:g1') > 0);
    assert.ok(!log.some((e) => /clone-died|clone-shot/.test(e)));
    const feral = sim.ghosts[1]!;
    assert.equal(feral.strain, 'feral');
    assert.ok(feral.alive);
    assert.ok(sim.activeSwitches['pc']);
    assert.equal(
      verifyRun(STAGE_071, sol.ghostRuns, sol.winningInputs).escaped,
      true
    );
  });

  void it('stage 71: lead it by more than 3 s and it never takes A2: PC stays empty and G3 shut', () => {
    const late = solveLevelWithScript(STAGE_071, {
      clones: [
        STAGE_071_SOLUTION.clones[0]!,
        {
          actions: [
            { kind: 'wait', ticks: 400 },
            { kind: 'walk', dir: 1, ticks: 200 },
          ],
        },
      ],
      finalPlayer: STAGE_071_SOLUTION.finalPlayer,
    });
    assert.equal(late.escaped, false);
    const sim = createInitialSimulation(STAGE_071, late.ghostRuns);
    for (const inp of late.winningInputs) stepSimulation(sim, inp);
    assert.equal(sim.ghosts[1]!.strain, 'feral');
    assert.ok(sim.ghosts[1]!.x + 28 <= 1620, 'stopped outside the glass');
    assert.equal(sim.activeSwitches['pc'] ?? false, false);
  });
});
