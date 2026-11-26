import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type GhostRun,
} from '../shared/api';
import { DAILY_089, DAILY_089_SOLUTION } from '../shared/chambers/daily089';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import {
  sovereignBar,
  sovereignSealCount,
  sovereignSealsIntact,
  type SovereignRemixDef,
} from '../shared/sovereign';

/**
 * Daily 89 · Sovereign's Rehearsal: no secrets (the doc places no gold).
 * These checks pin the rehearsal instead: each phase's intended run
 * (the freeze-synced volley, the arrow that breaks seal 3 and comes back
 * for seal 4, three archers in the Stopped Hour), the remix's rules (a
 * drawn bow looses on the thaw, twins through the hasted catch, the rewind
 * erasing the present, the Stopped Hour holding his throwbacks), its traps
 * (the throwback, the hex, the sweep), and the cheeses found in the build
 * staying closed, each shown working on a variant without its fix.
 */

type Clone = { roleLabel?: string; actions: WaypointAction[] };

const parts = DAILY_089_SOLUTION.segments ?? [];
const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
const runnerOf = (segment: number): WaypointAction[] =>
  parts[segment]?.finalPlayer ?? [];

const replay = (
  level: LevelDef,
  segment: number,
  ghostRuns: GhostRun[],
  input: (t: number, sim: SimulationState) => number,
  ticks: number
) => {
  const sim = createInitialSimulation(level, ghostRuns, 'hooded-runner', {
    segment,
  });
  const events: string[] = [];
  for (let k = 0; k < ticks && sim.status === 'running'; k += 1) {
    stepSimulation(sim, input(sim.tick, sim));
    for (const e of sim.events) events.push(`${sim.tick - 1}:${e}`);
  }
  return { sim, events };
};

/** Solves one phase with these clones and runner, then replays it. */
const play = (
  segment: number,
  clones: Clone[],
  finalPlayer: WaypointAction[],
  level: LevelDef = DAILY_089
) => {
  const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
  const inputs = sol.winningInputs;
  const r = replay(
    level,
    segment,
    sol.ghostRuns,
    (t) => inputs[t] ?? INPUT_NONE,
    inputs.length
  );
  return { ...r, sol };
};

/** The rehearsal with one phase's remix changed. */
const variant = (
  segment: number,
  patch: (remix: SovereignRemixDef) => SovereignRemixDef
): LevelDef => {
  const fight = DAILY_089.sovereign!;
  return {
    ...DAILY_089,
    sovereign: {
      ...fight,
      phases: fight.phases.map((p, i) =>
        i === segment && p.remix ? { ...p, remix: patch(p.remix) } : p
      ),
    },
  };
};

const body = (e: string): string => e.slice(e.indexOf(':') + 1);
const at = (events: string[], event: string): number => {
  const e = events.find((x) => body(x) === event);
  return e ? Number(e.slice(0, e.indexOf(':'))) : -1;
};
const has = (events: string[], prefix: string): boolean =>
  events.some((x) => body(x).startsWith(prefix));
const count = (events: string[], prefix: string): number =>
  events.filter((x) => body(x).startsWith(prefix)).length;
const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });

/** Walk to (about) a mark's centre x, face the keyhole, wait for a tick. */
const onMark = (x: number, tick: number): WaypointAction[] => [
  { kind: 'runTo', x },
  { kind: 'face', dir: x < 960 ? 1 : -1 },
  wait(tick),
];
/** A 45° arrow let go at `tick` (FIRE held the 16 ticks before). */
const looseAt = (tick: number): WaypointAction[] => [
  wait(tick - 16),
  { kind: 'fire', up: true },
];

/** Raw runner: walk to centre x, then the given input from `from` on. */
const walkThen =
  (x: number, from: number, then: (t: number) => number) =>
  (t: number, sim: SimulationState): number => {
    if (t >= from) return then(t);
    const cx = sim.player.x + 14;
    if (Math.abs(cx - x) <= 2) return INPUT_NONE;
    return cx < x ? INPUT_RIGHT : INPUT_LEFT;
  };

void describe('Daily 89 · Sovereign’s Rehearsal', () => {
  void it('every phase clears, the server verifies it, and every echo it scripts is needed', () => {
    for (let seg = 0; seg < 3; seg += 1) {
      const { sol } = play(seg, clonesOf(seg), runnerOf(seg));
      assert.equal(sol.escaped, true, `phase ${seg + 1}: ${sol.failReason}`);
      const v = verifyRun(DAILY_089, sol.ghostRuns, sol.winningInputs, {
        segment: seg,
      });
      assert.equal(v.escaped, true, `phase ${seg + 1} verifies`);
      for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
        const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
        assert.equal(
          verifyRun(DAILY_089, fewer, sol.winningInputs, { segment: seg })
            .escaped,
          false,
          `phase ${seg + 1} clears without echo ${drop + 1}`
        );
      }
    }
    // 694 + 728 + 679 ticks: ≈ 35 s.
    const ticks = [0, 1, 2].map(
      (seg) => play(seg, clonesOf(seg), runnerOf(seg)).sol.winningInputs.length
    );
    assert.deepEqual(ticks, [694, 728, 679]);
  });

  void it('the HUD counts five seals (2, 2, 1) and names each pairing', () => {
    assert.equal(sovereignSealCount(DAILY_089), 5);
    const sim = createInitialSimulation(DAILY_089, [], 'hooded-runner', {
      segment: 1,
    });
    assert.equal(sovereignSealsIntact(sim).map(Number).join(''), '00111');
    assert.match(sovereignBar(sim).status, /^Stutter × Rewind/);
  });

  void describe('Phase 1 · Freeze × Haste', () => {
    void it('the intended run: your overheat seal, then two echoes drawn into the freeze loose on the thaw: a volley', () => {
      const r = play(0, clonesOf(0), runnerOf(0));
      assert.equal(at(r.events, 'sovereign-seal:ordinary:haste:-1:1'), 411);
      assert.equal(at(r.events, 'sovereign-loose:0'), 660);
      assert.equal(at(r.events, 'sovereign-loose:1'), 660);
      // Their own releases (rec 550) find the bows cooling.
      assert.equal(count(r.events, 'shot-dry:'), 2);
      assert.equal(at(r.events, 'sovereign-catch:0:-1'), 681);
      assert.equal(at(r.events, 'sovereign-through:reset:1'), 681);
      assert.equal(at(r.events, 'sovereign-seal:break:haste:1:2'), 693);
      assert.equal(at(r.events, 'phase-cleared:0'), 693);
    });

    void it('hasted, he catches a lone arrow and throws it back at where its archer stood', () => {
      const r = play(0, [], [...onMark(1211, 0), ...looseAt(300), wait(420)]);
      assert.equal(has(r.events, 'sovereign-catch:-1'), true);
      assert.equal(has(r.events, 'sovereign-throw:-1'), true);
      assert.equal(r.sim.failReason, 'Struck by your own arrow, thrown back');
    });

    void it('the freeze is the synchroniser: echoes drawn for different lengths still loose together (doc’s pause-and-resume splits them)', () => {
      const longer: Clone[] = [
        clonesOf(0)[0]!,
        {
          actions: clonesOf(0)[1]!.actions.map((a) =>
            a.kind === 'fire' ? { ...a, holdTicks: 40 } : a
          ),
        },
      ];
      const real = play(0, longer, runnerOf(0));
      assert.equal(real.sol.escaped, true);
      assert.equal(at(real.events, 'sovereign-loose:1'), 660);
      // Without the rule the bows resume their hold: 670 and 680, both caught.
      const resumed = play(
        0,
        longer,
        runnerOf(0),
        variant(0, (rx) => ({ ...rx, pausesNock: false }))
      );
      assert.equal(resumed.sol.escaped, false);
      assert.equal(at(resumed.events, 'shot-fired:0:stun:45'), 670);
      assert.equal(at(resumed.events, 'shot-fired:1:stun:45'), 680);
      assert.equal(at(resumed.events, 'sovereign-catch:1:1'), 701);
    });

    void it('cheese closed: you as the volley’s second arrow need the thaw tick exactly (the doc’s 8-tick reset gave a 17-tick band)', () => {
      const runner = (d: number): WaypointAction[] => [
        ...onMark(1208, 0),
        ...looseAt(378),
        ...looseAt(660 + d),
        wait(760),
      ];
      const echoA = clonesOf(0).slice(0, 1);
      const twinsOff = variant(0, (rx) => ({ ...rx, twins: false }));
      for (const d of [-1, 1, -8, 8]) {
        assert.equal(play(0, echoA, runner(d)).sol.escaped, false, `d ${d}`);
        assert.equal(play(0, echoA, runner(d), twinsOff).sol.escaped, true);
      }
      assert.equal(play(0, echoA, runner(9), twinsOff).sol.escaped, false);
      // Only the very tick of the thaw (a one-tick live window) is a twin.
      assert.equal(play(0, echoA, runner(0)).sol.escaped, true);
    });
  });

  void describe('Phase 2 · Stutter × Rewind', () => {
    void it('the intended run: echo 1’s seal-3 arrow and your partner arrow, flying at the rewind’s target tick, come back together', () => {
      const r = play(1, clonesOf(1), runnerOf(1));
      assert.equal(at(r.events, 'sovereign-chime:single'), 100);
      assert.equal(at(r.events, 'shot-fired:0:stun:45'), 510);
      assert.equal(at(r.events, 'shot-fired:-1:stun:45'), 514);
      assert.equal(at(r.events, 'sovereign-seal:ordinary:rewind:0:3'), 543);
      // The chime at 520 replays echo 1's loose: a harmless arrow at 540.
      assert.equal(count(r.events, 'shot-fired:0:'), 2);
      assert.equal(at(r.events, 'sovereign-rewind:720'), 720);
      assert.equal(at(r.events, 'sovereign-mark:1:2:0'), 723);
      assert.equal(at(r.events, 'sovereign-mark:2:2:-1'), 727);
      assert.equal(at(r.events, 'sovereign-seal:break:rewind:-1:4'), 727);
    });

    void it('the rewind erases arrows loosed in the 3 s before it', () => {
      const r = play(1, [], [...onMark(1208, 0), ...looseAt(700), wait(760)]);
      assert.equal(at(r.events, 'shot-fired:-1:stun:45'), 700);
      assert.equal(has(r.events, 'sovereign-erased:-1'), true);
      assert.equal(has(r.events, 'sovereign-snap'), false);
    });

    void it('a partner arrow loosed after the target tick (545) doesn’t come back: one ghost arrow, no Break', () => {
      const r = play(1, clonesOf(1), [
        ...onMark(1208, 0),
        ...looseAt(545),
        wait(800),
      ]);
      assert.equal(r.sol.escaped, false);
      assert.equal(count(r.events, 'sovereign-mark:'), 1);
    });

    void it('cheese closed: a fresh jump-shot lands in the window (323) but only the past hits him', () => {
      // Jump at 815 with FIRE held, let go near the apex: a 20-tick flight.
      const jumpShot = walkThen(815, 262, (t) =>
        t < 304 ? INPUT_FIRE | (t >= 280 ? INPUT_JUMP : 0) : INPUT_NONE
      );
      const real = replay(DAILY_089, 1, [], jumpShot, 420);
      assert.equal(at(real.events, 'shot-fired:-1:stun:45'), 304);
      assert.equal(at(real.events, 'sovereign-snap:present:-1'), 323);
      const anyArrow = variant(1, (rx) => ({
        ...rx,
        seals: rx.seals.map((s) =>
          s.kind === 'hits' ? { ...s, rewound: false } : s
        ),
      }));
      const open = replay(anyArrow, 1, [], jumpShot, 420);
      assert.equal(at(open.events, 'sovereign-mark:1:2:-1'), 323);
    });

    void it('cheese closed: you alone send two arrows back (a mark shot, then a mid-air one), but the Break takes two archers', () => {
      // Loose at 506 from E; walk west and jump at 510 with FIRE held, and
      // let go at 536 where your centre crosses the line near the apex.
      const alone = walkThen(1213, 470, (t) => {
        if (t === 470) return INPUT_LEFT;
        if (t >= 490 && t < 506) return INPUT_FIRE;
        if (t < 507) return INPUT_NONE;
        const fire = t < 536 ? INPUT_FIRE : 0;
        const move = t >= 510 && t < 536 ? INPUT_LEFT | INPUT_JUMP : 0;
        return fire | move;
      });
      const r = replay(DAILY_089, 1, [], alone, 800);
      assert.equal(count(r.events, 'shot-fired:-1:stun:45'), 2);
      // Both come back into the window: the second is a stagger, not a mark.
      assert.equal(at(r.events, 'sovereign-mark:1:2:-1'), 720);
      assert.equal(at(r.events, 'sovereign-chest:stagger:stun:-1'), 735);
      assert.equal(has(r.events, 'sovereign-seal:break'), false);
    });

    void it('one echo’s chime double flies exactly 30 ticks apart: never both in the 30-tick window', () => {
      const r = play(
        1,
        [{ actions: [...onMark(709, 0), ...looseAt(476)] }],
        [wait(800)]
      );
      assert.equal(at(r.events, 'sovereign-mark:1:2:0'), 720);
      assert.equal(at(r.events, 'sovereign-snap:closed:0'), 750);
    });
  });

  void describe('Phase 3 · The Stopped Hour', () => {
    void it('the intended run: three archers in the hour (echo 1’s chime double counts once)', () => {
      const r = play(2, clonesOf(2), runnerOf(2));
      assert.equal(at(r.events, 'sovereign-rewind:240'), 240);
      assert.equal(has(r.events, 'sovereign-hex-mark'), false);
      assert.equal(at(r.events, 'sovereign-stopped'), 460);
      assert.equal(at(r.events, 'sovereign-mark:1:3:0'), 468);
      assert.equal(at(r.events, 'sovereign-chest:stagger:stun:0'), 498);
      assert.equal(at(r.events, 'sovereign-mark:2:3:-1'), 503);
      assert.equal(at(r.events, 'sovereign-mark:3:3:1'), 523);
      assert.equal(at(r.events, 'sovereign-defeated'), 523);
      assert.equal(r.sim.status, 'escaped');
    });

    void it('an echo on its mark when he points the Lag Hex crawls through the hour', () => {
      const early: Clone = {
        actions: [...onMark(712, 0), ...looseAt(375)],
      };
      const r = play(2, [early, clonesOf(2)[1]!], runnerOf(2));
      assert.equal(at(r.events, 'sovereign-hex-mark:0'), 255);
      assert.equal(at(r.events, 'sovereign-hex:0'), 300);
      assert.equal(at(r.events, 'shot-fired:0:stun:45'), 570);
      assert.equal(r.sim.failReason, 'Cut down by a scythe wave!');
    });

    void it('two archers aren’t enough, and a wasted hour brings the sweep (you can jump it)', () => {
      const two = play(2, clonesOf(2).slice(0, 1), runnerOf(2));
      assert.equal(at(two.events, 'sovereign-mark:2:3:-1'), 503);
      assert.equal(has(two.events, 'sovereign-seal'), false);
      const stay = play(2, [], [...onMark(1208, 0), wait(700)]);
      assert.equal(at(stay.events, 'sovereign-scythe:550'), 550);
      assert.equal(stay.sim.failReason, 'Cut down by a scythe wave!');
      const hop = play(
        2,
        [],
        [...onMark(1208, 580), { kind: 'jump' }, wait(700)]
      );
      assert.equal(hop.sim.failReason, '');
    });

    void it('he catches into the haste, and the Stopped Hour holds his throwback still until 550', () => {
      const r = play(2, [], [...onMark(1208, 0), ...looseAt(382), wait(700)]);
      assert.equal(at(r.events, 'sovereign-catch:-1:1'), 403);
      assert.equal(at(r.events, 'sovereign-throw:-1:1'), 439);
      assert.equal(at(r.events, 'sovereign-hit:-1:throwback'), 550);
    });
  });
});
