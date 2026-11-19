import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import {
  STAGE_136,
  STAGE_136_SECRET_SOLUTION,
  STAGE_136_SOLUTION,
} from '../shared/chambers/stage136';
import { latticeShotClear, latticeWindows } from '../shared/lattices';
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

/** Solves a script and replays it like the server. */
const run = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_136, script);
  const v = verifyRun(STAGE_136, sol.ghostRuns, sol.winningInputs);
  const sim = createInitialSimulation(STAGE_136, sol.ghostRuns);
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    events.push(...sim.events);
  }
  return { sol, v, sim, events };
};

const [METRONOME, TOTALITY] = STAGE_136_SOLUTION.clones.map((c) => c.actions);
const SECRET_RUNNER = STAGE_136_SECRET_SOLUTION.finalPlayer;

void describe('Stage 136 · Totality', () => {
  void it('clears on the main route without the gold', () => {
    const { v, sim, events } = run(STAGE_136_SOLUTION);
    assert.ok(v.escaped, v.failReason ?? '');
    assert.ok(!sim.goldFragmentCollected, 'the gold is off the main path');
    // Echo 1 fractures Loop in the cellar and keeps T-A burning.
    assert.ok(events.includes('clone-fractured:0:loop'));
    assert.ok(events.filter((e) => e === 'target-lit:T-A').length >= 2);
    // Echo 2 fires before the grey field stalls it, in totality.
    const shot = events.indexOf('shot-fired:1:stun:45');
    const stall = events.indexOf('clone-fractured:1:stall');
    assert.ok(shot >= 0 && stall > shot, 'fires, then stalls');
    assert.ok(!events.some((e) => e.startsWith('clone-died')));
    assert.ok(!events.some((e) => e.startsWith('clone-shot')));
  });

  void it('takes the gold when echo 2 latches T-g through Lg', () => {
    const { v, sim, events } = run(STAGE_136_SECRET_SOLUTION);
    assert.ok(v.escaped, v.failReason ?? '');
    assert.ok(sim.goldFragmentCollected, 'gold collected');
    assert.ok(events.includes('target-lit:T-g'));
    assert.ok(events.includes('gold-fragment-collected'));
  });

  void it('keeps the alcove shut without T-g', () => {
    // The secret runner's hop into the alcove, with echo 2 not stopping at Lg.
    const runner = SECRET_RUNNER.filter(
      (a) => !(a.kind === 'waitForSwitch' && a.switchId === 'T-g')
    );
    const { sim } = run({
      clones: [
        { roleLabel: 'Metronome', actions: METRONOME! },
        { roleLabel: 'Totality', actions: TOTALITY! },
      ],
      finalPlayer: runner,
    });
    assert.ok(!sim.goldFragmentCollected, 'S-g shut: no gold');
  });

  void it("refills T-A on every Loop repeat: LA's gap comes every 120 ticks", () => {
    const wins = latticeWindows(STAGE_136, 'LA', 100, 940);
    assert.ok(wins.length >= 6);
    for (let i = 1; i < wins.length; i += 1) {
      assert.equal(wins[i]!.start - wins[i - 1]!.start, 120);
    }
  });

  void it('opens LB inside LC, once per 300 ticks, in totality', () => {
    const lb = latticeWindows(STAGE_136, 'LB', 400, 700);
    const lc = latticeWindows(STAGE_136, 'LC', 400, 700);
    assert.equal(lb.length, 1);
    assert.equal(lc.length, 1);
    assert.ok(lb[0]!.end - lb[0]!.start >= 15, 'echo 2 has ~18 ticks');
    assert.ok(lc[0]!.end - lc[0]!.start >= 30, 'you have ~0.6 s');
    for (const w of [lb[0]!, lc[0]!]) {
      assert.ok(w.start >= 360 && w.end <= 600, 'in the first totality');
    }
  });

  void it('lets no single actor fire both T-B and T-C', () => {
    // Every release point on each line (the slits fix the line to a few px;
    // mid-air up to a jump's height) and tick, then any pair one actor could
    // make: ≥ 30 ticks apart (bow cooldown), time to run between, and the
    // first lock still burning when it reaches the Gate after the second.
    const run = 235 / 60;
    type Release = { t: number; x: number; flight: number };
    const opens = (
      k0: number,
      k1: number,
      to: { x: number; y: number }
    ): Release[] => {
      const out: Release[] = [];
      for (let k = k0; k <= k1; k += 2) {
        for (let h = 0; h <= 102; h += 3) {
          for (let t = 400; t < 1000; t += 1) {
            const from = { x: k - (401 - h), y: 401 - h };
            if (!latticeShotClear(STAGE_136, from, to, t)) continue;
            out.push({ t, x: from.x, flight: ((to.x - from.x) * Math.SQRT2) / 10 });
          }
        }
      }
      return out;
    };
    const b = opens(1777, 1783, { x: 1640, y: 140 });
    const c = opens(2058, 2064, { x: 1895, y: 166 });
    assert.ok(b.length > 0 && c.length > 0);
    /** Slack (ticks) of firing `first` then `last`; negative: impossible. */
    const slack = (first: Release, last: Release): number => {
      const move = Math.max(30, Math.abs(last.x - first.x) / run);
      const gate = last.t + Math.max(last.flight, (1766 - last.x) / run);
      return Math.min(
        last.t - first.t - move,
        first.t + first.flight + 240 - (gate + 12)
      );
    };
    let best = -Infinity;
    for (const p of b) {
      for (const q of c) {
        best = Math.max(best, q.t >= p.t ? slack(p, q) : slack(q, p));
      }
    }
    assert.ok(best < -5, `closest pair is ${best.toFixed(1)} ticks short`);
  });

  void it('traps whoever goes down to stand A: no hook or jump out', () => {
    // You drop into the cellar (T0 first) while an echo waits right above
    // the roof slit, then throw up and level, standing and at a jump's top.
    const intoCellar: WaypointAction[] = [
      { kind: 'runTo', x: 360 },
      { kind: 'waitUntil', tick: 80 },
      { kind: 'fire', up: true },
      { kind: 'runTo', x: 776, maxTicks: 300 },
      { kind: 'jumpTo', x: 840, holdJumpTicks: 8 },
      { kind: 'runTo', x: 1050 },
      { kind: 'walk', dir: 1, ticks: 7 },
      { kind: 'wait', ticks: 40 },
    ];
    const watcher: WaypointAction[] = [
      { kind: 'runTo', x: 360 },
      { kind: 'waitUntil', tick: 80 },
      { kind: 'fire', up: true },
      { kind: 'runTo', x: 776, maxTicks: 300 },
      { kind: 'jumpTo', x: 840, holdJumpTicks: 8 },
      { kind: 'runTo', x: 1186, maxTicks: 300 },
    ];
    const sol = solveLevelWithScript(STAGE_136, {
      clones: [{ roleLabel: 'watcher', actions: watcher }],
      finalPlayer: intoCellar,
    });
    for (const walk of [0, 6, 12, 24]) {
      for (const up of [false, true]) {
        for (const apex of [false, true]) {
          const inputs: InputBitmask[] = [...sol.winningInputs];
          for (let i = 0; i < walk; i += 1) inputs.push(INPUT_RIGHT);
          if (apex) for (let i = 0; i < 24; i += 1) inputs.push(INPUT_JUMP);
          inputs.push(INPUT_CHAIN | (up ? INPUT_JUMP : 0));
          for (let i = 0; i < 25; i += 1) inputs.push(INPUT_NONE);
          for (let i = 0; i < 120; i += 1) inputs.push(INPUT_CHAIN);
          for (let i = 0; i < 40; i += 1) inputs.push(INPUT_JUMP);
          const sim = createInitialSimulation(STAGE_136, sol.ghostRuns);
          let hooked = false;
          let out = false;
          inputs.forEach((inp, t) => {
            if (sim.status !== 'running') return;
            stepSimulation(sim, inp);
            if (sim.events.some((e) => e.startsWith('chain-hooked:-1'))) {
              hooked = true;
            }
            // Feet at floor height or above: out of the cellar.
            if (t > sol.winningInputs.length && sim.player.y + 38 <= 421) {
              out = true;
            }
          });
          assert.ok(!hooked, `hooked (walk ${walk}, up ${up}, apex ${apex})`);
          assert.ok(!out, `climbed out (walk ${walk}, up ${up}, apex ${apex})`);
        }
      }
    }
  });
});
