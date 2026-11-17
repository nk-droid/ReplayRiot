import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
  type InputBitmask,
} from '../shared/api';
import { STAGE_021, STAGE_021_SOLUTION } from '../shared/chambers/stage021';
import { STAGE_022, STAGE_022_SOLUTION } from '../shared/chambers/stage022';
import {
  GLASS_BREAK_TICKS,
  GLASS_CRACK_TICKS,
  GLASS_REGROW_TICKS,
} from '../shared/glass';
import type { LevelDef, PlatformDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

const PANE: PlatformDef = {
  id: 'p',
  x: 300,
  y: 420,
  width: 120,
  height: 20,
  style: 'glass',
};

/**
 * A floor at y 420 with a glass pane (x 300–420) over a trench whose floor
 * is `trenchY` (80 px deep by default). You spawn on the pane.
 */
const lab = (patch: Partial<LevelDef> = {}, trenchY = 500): LevelDef => ({
  id: 'glass-lab',
  dayLabel: 'Lab',
  title: 'Lab',
  subtitle: '',
  bgKey: '',
  bgAssetUrl: '',
  maxClones: 2,
  parAttempts: 1,
  parTimeMs: 1,
  parMoves: 1,
  spawn: { x: 346, y: 382 },
  platforms: [
    { id: 'left', x: 0, y: 420, width: 300, height: 120, style: 'stone' },
    PANE,
    {
      id: 'trench',
      x: 300,
      y: trenchY,
      width: 120,
      height: 540 - trenchY,
      style: 'stone',
    },
    { id: 'right', x: 420, y: 420, width: 540, height: 120, style: 'stone' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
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

type Steps = Array<[InputBitmask, number]>;

/** Plays steps; returns the sim and every glass event as `tick:event`. */
const play = (
  level: LevelDef,
  steps: Steps,
  ghosts: GhostRun[] = [],
  onTick: (sim: SimulationState) => void = () => {}
): { sim: SimulationState; events: string[] } => {
  const sim = createInitialSimulation(level, ghosts);
  const events: string[] = [];
  for (const [input, ticks] of steps) {
    for (let i = 0; i < ticks && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
      for (const e of sim.events) {
        if (e.startsWith('glass-')) events.push(`${sim.tick}:${e}`);
      }
      onTick(sim);
    }
  }
  return { sim, events };
};

const record = (level: LevelDef, steps: Steps): GhostRun => {
  const { sim } = play(level, steps);
  return buildGhostRunFromState(sim, '[BOT] Lab', 1);
};

void describe('Cracking glass', () => {
  void it('cracks at 1.5 s of weight, breaks at 2.5 s and drops you', () => {
    const { sim, events } = play(lab(), [[INPUT_NONE, 200]]);
    assert.equal(GLASS_CRACK_TICKS, 90);
    assert.equal(GLASS_BREAK_TICKS, 150);
    // You land on it on tick 1, so its 90th and 150th ticks of weight.
    assert.deepEqual(events, ['90:glass-crack:p', '150:glass-break:p']);
    assert.equal(sim.glass.p!.phase, 'broken');
    assert.equal(sim.player.groundId, 'trench', 'You fell into the trench');
    assert.equal(sim.status, 'running');
  });

  void it('is solid stone to walk over: a quick crossing never cracks it', () => {
    const level = lab({ spawn: { x: 200, y: 382 } });
    const { sim, events } = play(level, [[INPUT_RIGHT, 80]]);
    assert.deepEqual(events, []);
    assert.equal(sim.glass.p!.phase, 'intact');
    assert.equal(sim.player.groundId, 'right');
  });

  void it('resets its timer once it is empty (a cracked pane mends)', () => {
    let peak = 0;
    let afterJump = -1;
    const { events } = play(
      lab(),
      [
        [INPUT_NONE, 100],
        [INPUT_JUMP, 1],
        [INPUT_NONE, 220],
      ],
      [],
      (s) => {
        const g = s.glass.p!;
        if (s.tick <= 100) peak = Math.max(peak, g.ticks);
        if (s.tick > 100 && afterJump < 0 && g.ticks === 0) afterJump = s.tick;
      }
    );
    assert.equal(peak, 100, 'Weighed for 100 ticks');
    assert.ok(afterJump > 100, 'Empty for a tick: back to 0');
    const crack = events.filter((e) => e.endsWith('glass-crack:p'));
    const brk = events.find((e) => e.endsWith('glass-break:p'));
    assert.equal(crack.length, 2, 'Cracked, mended, cracked again');
    assert.ok(brk, 'Breaks after 150 fresh ticks');
    const breakTick = Number(brk.split(':')[0]);
    assert.ok(breakTick >= afterJump + GLASS_BREAK_TICKS - 1);
  });

  void it('belongs to the pane: a second body does not restart it', () => {
    // An echo stands on the pane from tick 1; you step off, then back on.
    const level = lab();
    const echo = record(level, [[INPUT_NONE, 300]]);
    const ground: Record<number, string> = {};
    const { sim, events } = play(
      level,
      [
        [INPUT_RIGHT, 30],
        [INPUT_NONE, 10],
        [INPUT_LEFT, 20],
        [INPUT_NONE, 200],
      ],
      [echo],
      (s) => {
        ground[s.tick] = s.player.groundId;
      }
    );
    assert.equal(ground[40], 'right', 'You stepped off onto stone');
    assert.equal(ground[100], 'p', 'And back onto the pane');
    assert.deepEqual(events, ['90:glass-crack:p', '150:glass-break:p']);
    assert.equal(sim.ghosts[0]!.groundId, 'trench', 'The echo fell');
    assert.equal(sim.player.groundId, 'trench', 'And you with it');
  });

  void it('regrows 6 s after breaking', () => {
    const { events, sim } = play(lab(), [[INPUT_NONE, 150 + 400]]);
    assert.equal(GLASS_REGROW_TICKS, 360);
    assert.deepEqual(events, [
      '90:glass-crack:p',
      '150:glass-break:p',
      `${150 + GLASS_REGROW_TICKS}:glass-regrow:p`,
    ]);
    assert.equal(sim.glass.p!.phase, 'intact');
    assert.equal(
      sim.player.groundId,
      'trench',
      'It grew back over your head (it waits only for its own space)'
    );
  });

  void it('waits to regrow while anything is inside its space', () => {
    // A 30 px trench: standing in it, you fill the pane's space.
    const level = lab({}, 450);
    const { events } = play(level, [
      [INPUT_NONE, 600],
      [INPUT_RIGHT | INPUT_JUMP, 30],
      [INPUT_NONE, 30],
    ]);
    const regrow = events.find((e) => e.endsWith('glass-regrow:p'));
    assert.ok(regrow, 'It grows back once you leave');
    assert.ok(Number(regrow.split(':')[0]) > 600, 'Not while you were in it');
  });

  void it('counts a resting crate as weight', () => {
    const level = lab({
      spawn: { x: 100, y: 382 },
      crates: [{ id: 'c', x: 340, y: 382, size: 38 }],
    });
    const { sim, events } = play(level, [[INPUT_NONE, 200]]);
    assert.ok(events.some((e) => e.endsWith('glass-break:p')));
    assert.equal(sim.crates[0]!.y + 38, 500, 'The crate fell into the trench');
  });

  void it('stage 22 · Glass Sky: one echo breaks the drop pane onto the plate', () => {
    const sol = solveLevelWithScript(STAGE_022, STAGE_022_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    assert.ok(sol.ticks <= STAGE_022.parTimeMs / (1000 / 60));
    const v = verifyRun(STAGE_022, sol.ghostRuns, sol.winningInputs);
    assert.equal(v.escaped, true);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      const still = verifyRun(STAGE_022, fewer, sol.winningInputs).escaped;
      assert.equal(still, false, `Echo ${drop + 1} is needed`);
    }
    // Echo 1 ends on the plate under the broken drop pane.
    const { sim, events } = play(
      STAGE_022,
      sol.winningInputs.map((i): [InputBitmask, number] => [i, 1]),
      sol.ghostRuns
    );
    assert.equal(sim.status, 'escaped');
    assert.ok(events.some((e) => e.endsWith('glass-break:gA')));
    assert.equal(sim.ghosts[0]!.groundId, 'room');
    assert.equal(sim.activeSwitches.S, true);
  });

  void it('stage 21 · the raised ceiling leaves no pass over the sentinel', () => {
    const sol = solveLevelWithScript(STAGE_021, STAGE_021_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const ceiling = STAGE_021.platforms.find((p) => p.id === 'ob-ceiling')!;
    const floor3 = STAGE_021.platforms.find((p) => p.id === 'ob-floor3')!;
    assert.equal(floor3.y - ceiling.y, 160);
    assert.equal(ceiling.y + ceiling.height, 280, 'The tunnel stays 60 px');
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      const still = verifyRun(STAGE_021, fewer, sol.winningInputs).escaped;
      assert.equal(still, false, `Echo ${drop + 1} is needed`);
    }
  });
});
