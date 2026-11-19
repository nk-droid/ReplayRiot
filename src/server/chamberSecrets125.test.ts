import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_125, STAGE_125_SOLUTION } from '../shared/chambers/stage125';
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

const [TWENTY, FORTY] = STAGE_125_SOLUTION.clones.map((c) => c.actions);
const RUNNER = STAGE_125_SOLUTION.finalPlayer;
const T2 = 320;
const T3 = 500;

const clones = (...actions: WaypointAction[][]) =>
  actions.map((a, i) => ({ roleLabel: `echo ${i + 1}`, actions: a }));

/** Solves a script and replays it like the server. */
const run = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_125, script);
  const v = verifyRun(STAGE_125, sol.ghostRuns, sol.winningInputs);
  return { sol, v };
};

const DEATH = /clone-died|clone-shot|clone-shattered|player-died/;

/** Echo 2's crossing without touching the bat: lip, echo 1's head, MB2. */
const HOP_TO_MB2: WaypointAction[] = [
  { kind: 'runTo', x: 576 },
  { kind: 'waitUntil', tick: T2 - 75 },
  { kind: 'jumpTo', x: 720 },
  { kind: 'jumpTo', x: 910 },
  { kind: 'wait', ticks: 62 },
];

/** Echo 2 stuns BT from the raised step (level) at tick `t` instead. */
const stunFromStep = (t: number): WaypointAction[] => [
  { kind: 'runTo', x: 400 },
  { kind: 'jumpTo', x: 460 },
  { kind: 'face', dir: 1 },
  { kind: 'waitUntil', tick: t },
  { kind: 'fire' },
  ...HOP_TO_MB2,
];

/** You, with a later hop off echo 2's head and off MB3. */
const runnerTimed = (onto2: number, toMb3: number, off: number) => [
  { kind: 'runTo', x: 576 } as const,
  { kind: 'waitUntil', tick: T2 - 40 } as const,
  { kind: 'jumpTo', x: 720 } as const,
  { kind: 'waitUntil', tick: onto2 } as const,
  { kind: 'jumpTo', x: 910 } as const,
  { kind: 'waitUntil', tick: toMb3 } as const,
  { kind: 'jumpTo', x: 1150 } as const,
  { kind: 'waitUntil', tick: off } as const,
  { kind: 'jumpTo', x: 1330 } as const,
  { kind: 'runTo', x: 1604 } as const,
];

void describe('Vault 125: The Midnight Bloom', () => {
  void it('the scripted solution escapes, needs both echoes and binds BT to RB', () => {
    const { sol, v } = run(STAGE_125_SOLUTION);
    assert.equal(v.escaped, true);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_125, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
    const sim = createInitialSimulation(STAGE_125, sol.ghostRuns);
    let boundAt = -1;
    let hooked = false;
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      for (const e of sim.events) {
        assert.doesNotMatch(e, DEATH, `tick ${sim.tick}: ${e}`);
        if (e === 'chain-hooked:1:bat:bt') hooked = true;
        if (e.startsWith('chain-bound:1:bat:bt:ring:rb:')) boundAt = sim.tick;
      }
      // Once awake on its link, BT flutters in the porch under the clock
      // case: west of the lip's take-off, above everyone walking under it.
      const bt = sim.bats[0]!;
      if (boundAt > 0 && sim.tick > boundAt + 30) {
        assert.ok(bt.x >= 480 && bt.x <= 540, `tick ${sim.tick}: bt x ${bt.x}`);
        assert.ok(bt.y >= 240 && bt.y <= 290, `tick ${sim.tick}: bt y ${bt.y}`);
      }
    }
    assert.equal(hooked, true, 'echo 2 hooks the bat');
    assert.ok(boundAt > 0, 'echo 2 binds the bat to RB');
    assert.equal(sim.status, 'escaped');
  });

  void it('nobody stands still for more than 3 s', () => {
    const { sol } = run(STAGE_125_SOLUTION);
    const sim = createInitialSimulation(STAGE_125, sol.ghostRuns);
    const still = [0, 0, 0];
    const best = [0, 0, 0];
    const prev = ['', '', ''];
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      const actors = [sim.player, ...sim.ghosts];
      actors.forEach((a, i) => {
        // Echoes count while they play their recording, not once frozen.
        const playing =
          i === 0 ||
          (a.alive &&
            a.strain !== 'stall' &&
            sim.ghostClocks[i - 1]! < sol.ghostRuns[i - 1]!.inputs.length);
        const pos = `${a.x.toFixed(2)},${a.y.toFixed(2)}`;
        still[i] = playing && pos === prev[i] ? still[i]! + 1 : 0;
        best[i] = Math.max(best[i]!, still[i]!);
        prev[i] = pos;
      });
    }
    for (const [i, b] of best.entries()) {
      assert.ok(b <= 180, `${i === 0 ? 'you' : `echo ${i}`}: ${b} ticks`);
    }
  });

  void it('left free, BT dives at echo 2 on its hop to MB2', () => {
    const { sol, v } = run({
      clones: clones(TWENTY!, HOP_TO_MB2),
      finalPlayer: RUNNER,
    });
    assert.equal(v.escaped, false);
    const sim = createInitialSimulation(STAGE_125, sol.ghostRuns.slice(0, 1));
    for (const inp of sol.ghostRuns[1]!.inputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
    }
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'bat');
  });

  void it('one Stun Arrow is no fix: BT re-forms before your last hop', () => {
    let tried = 0;
    for (let t = 112; t <= 300; t += 2) {
      const forty = stunFromStep(t);
      const rec = solveLevelWithScript(STAGE_125, {
        clones: clones(TWENTY!, forty),
        finalPlayer: [{ kind: 'wait', ticks: 1 }],
      });
      // Only the shots that drop BT and still land echo 2 on MB2.
      const sim = createInitialSimulation(STAGE_125, rec.ghostRuns.slice(0, 1));
      let stunned = false;
      for (const inp of rec.ghostRuns[1]!.inputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, inp);
        if (sim.events.some((e) => e.startsWith('bat-stunned'))) stunned = true;
      }
      if (!stunned || sim.player.groundId !== 'bloom-petals-mb2') continue;
      tried += 1;
      for (const onto2 of [T2 + 35, T2 + 90]) {
        for (const wait of [0, 40, 80]) {
          for (const off of [T3, T3 + 60, T3 + 110]) {
            const { v } = run({
              clones: clones(TWENTY!, forty),
              finalPlayer: runnerTimed(onto2, T3 - 45 + wait, off),
            });
            assert.equal(
              v.escaped,
              false,
              `stun at ${t}, you ${onto2}/${wait}/${off}`
            );
          }
        }
      }
    }
    assert.ok(tried >= 10, `${tried} stuns tried`);
  });

  void it('one echo is not enough, even with BT dropped onto a bloom as a step', () => {
    // You alone: shoot BG yourself, then try the steps.
    assert.equal(
      run({
        clones: [],
        finalPlayer: [
          { kind: 'face', dir: -1 },
          { kind: 'fire', up: true },
          ...RUNNER,
        ],
      }).v.escaped,
      false
    );
    // Echo 1 only: from its frozen head, stun BT (level or 45°) at every
    // moment so it lies on a bloom, then step across on it.
    for (let t = 150; t <= 900; t += 6) {
      for (const up of [false, true]) {
        const { v } = run({
          clones: clones(TWENTY!),
          finalPlayer: [
            { kind: 'runTo', x: 576 },
            { kind: 'waitUntil', tick: 205 },
            { kind: 'jumpTo', x: 720 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: t - (up ? 16 : 0) },
            { kind: 'fire', up },
            { kind: 'waitForBat', id: 'bt', awake: false, maxTicks: 60 },
            { kind: 'jumpTo', x: 910 },
            { kind: 'waitUntil', tick: T3 - 45 },
            { kind: 'jumpTo', x: 1150 },
            { kind: 'jumpTo', x: 1330 },
            { kind: 'runTo', x: 1604 },
          ],
        });
        assert.equal(v.escaped, false, `stun at ${t} ${up ? '45°' : 'level'}`);
      }
    }
    // Echo 2's job without echo 1: shoot BG, bind the bat, leap for MB2.
    assert.equal(
      run({
        clones: clones([
          { kind: 'face', dir: -1 },
          { kind: 'fire', up: true },
          ...FORTY!,
        ]),
        finalPlayer: RUNNER,
      }).v.escaped,
      false
    );
  });
});
