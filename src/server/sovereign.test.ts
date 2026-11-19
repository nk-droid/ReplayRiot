import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { GhostRun, InputBitmask } from '../shared/api';
import { STAGE_149, STAGE_149_SOLUTION } from '../shared/chambers/stage149';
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
  sovereignChimeAt,
  sovereignGearStrike,
  sovereignHastePhase,
  sovereignPhase,
  sovereignSealCount,
  sovereignSealsIntact,
} from '../shared/sovereign';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 149 · The Sovereign of Hours', () => {
  const level = STAGE_149;
  const parts = STAGE_149_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner, then replays it. */
  const play = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    watch?: (sim: SimulationState) => void,
    at: LevelDef = level
  ): {
    sim: SimulationState;
    events: string[];
    escaped: boolean;
    failReason: string;
    ghostRuns: GhostRun[];
    inputs: InputBitmask[];
  } => {
    const sol = solveLevelWithScript(at, { clones, finalPlayer }, segment);
    const sim = createInitialSimulation(at, sol.ghostRuns, 'hooded-runner', {
      segment,
    });
    const events: string[] = [];
    for (const input of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${sim.tick - 1}:${e}`));
      watch?.(sim);
    }
    return {
      sim,
      events,
      escaped: sol.escaped,
      failReason: sol.failReason,
      ghostRuns: sol.ghostRuns,
      inputs: sol.winningInputs,
    };
  };
  const body = (e: string): string => e.split(':').slice(1).join(':');
  const has = (events: string[], prefix: string): boolean =>
    events.some((e) => body(e).startsWith(prefix));
  const tickOf = (events: string[], prefix: string): number => {
    const e = events.find((x) => body(x).startsWith(prefix));
    return e ? Number(e.split(':')[0]) : -1;
  };
  const count = (events: string[], prefix: string): number =>
    events.filter((e) => body(e).startsWith(prefix)).length;
  const wait = (tick: number): WaypointAction => ({ kind: 'waitUntil', tick });
  const west = (at: number): WaypointAction[] => [
    { kind: 'runTo', x: 609 },
    { kind: 'face', dir: 1 },
    wait(at),
    { kind: 'fire', up: true },
  ];

  void it('every phase clears, the server verifies it, and both echoes are needed', () => {
    for (let seg = 0; seg < 4; seg += 1) {
      const r = play(seg, clonesOf(seg), runnerOf(seg));
      assert.equal(r.escaped, true, `phase ${seg + 1}: ${r.failReason}`);
      assert.equal(
        verifyRun(level, r.ghostRuns, r.inputs, { segment: seg }).escaped,
        true
      );
      for (let drop = 0; drop < r.ghostRuns.length; drop += 1) {
        const fewer = r.ghostRuns.filter((_, i) => i !== drop);
        assert.equal(
          verifyRun(level, fewer, r.inputs, { segment: seg }).escaped,
          false,
          `phase ${seg + 1} clears without echo ${drop + 1}`
        );
      }
      assert.equal(has(r.events, 'clone-shot'), false, `phase ${seg + 1}`);
    }
  });

  void it('his last seal opens the well: the heart stops for good, harmless', () => {
    const r = play(3, clonesOf(3), runnerOf(3));
    assert.equal(has(r.events, 'sovereign-defeated'), true);
    const heart = r.sim.pendulums.find((p) => p.id === 'pd-heart');
    assert.equal(heart?.still, true);
    assert.equal(r.sim.status, 'escaped');
    // You walked through the blade's resting place into the open well.
    assert.ok(r.sim.player.y + 38 >= 719);
  });

  void it('the HUD counts twelve seals, three a phase', () => {
    assert.equal(sovereignSealCount(level), 12);
    const sim = createInitialSimulation(level, [], 'hooded-runner', {
      segment: 2,
    });
    const pips = sovereignSealsIntact(sim);
    assert.deepEqual(pips.map(Number).join(''), '000000111111');
    assert.match(sovereignBar(sim).status, /Hasted Hour/);
  });

  void describe('the Frozen Hour', () => {
    void it('holds echoes 90 ticks, then freezes them 120 every 420 (clocks paused)', () => {
      const clocks: Array<[number, number]> = [];
      const r = play(
        0,
        [{ actions: [{ kind: 'runTo', x: 450 }, wait(700)] }],
        [{ kind: 'runTo', x: 60 }, wait(760)],
        (sim) => clocks.push([sim.tick - 1, sim.ghostClocks[0] ?? 0])
      );
      assert.equal(r.failReason, '');
      const at = (t: number): number =>
        clocks.find((c) => c[0] === t)?.[1] ?? -1;
      assert.equal(at(89), 0);
      assert.equal(at(329), 240);
      assert.equal(at(449), 240);
      assert.equal(at(450), 241);
      assert.equal(at(749), 540);
      assert.equal(at(760), 540);
    });

    void it('a frozen echo in the arc jams his heart: the Break window, pinned, then the blade swings away', () => {
      const r = play(0, clonesOf(0).slice(0, 1), [
        { kind: 'runTo', x: 60 },
        wait(560),
      ]);
      const jam = tickOf(r.events, 'sovereign-jam:g0');
      assert.ok(jam > 330 && jam < 370, `jam ${jam}`);
      const restart = tickOf(r.events, 'sovereign-heart-restart');
      assert.equal(restart, jam + 150);
      assert.equal(has(r.events, 'clone-shot'), false);
      assert.equal(r.sim.ghosts[0]?.alive, true);
    });

    void it('no body in the arc: no jam, no Break', () => {
      const r = play(
        0,
        [
          {
            actions: [
              { kind: 'runTo', x: 700 },
              { kind: 'wait', ticks: 5 },
            ],
          },
          clonesOf(0)[1]!,
        ],
        runnerOf(0)
      );
      assert.equal(has(r.events, 'sovereign-jam'), false);
      assert.equal(r.escaped, false);
    });

    void it('the jamming echo is held until the window closes: it can’t shoot its own Break', () => {
      // Echo 1 jams, then (in its recording) walks out to the east mark and
      // fires; pinned until the window ends, its arrow comes too late.
      const jammer: Clone = {
        actions: [
          ...(clonesOf(0)[0]!.actions.slice(0, 2) ?? []),
          { kind: 'jumpTo', x: 1110 },
          { kind: 'jumpTo', x: 1250 },
          { kind: 'runTo', x: 1311 },
          { kind: 'face', dir: -1 },
          { kind: 'fire', up: true },
          { kind: 'runTo', x: 1250 },
        ],
      };
      const r = play(0, [jammer], [{ kind: 'runTo', x: 60 }, wait(700)]);
      assert.equal(has(r.events, 'sovereign-jam:g0'), true);
      assert.equal(has(r.events, 'sovereign-seal:break'), false);
    });

    void it('one arrow each: with one echo you can’t take both the Break and the opening', () => {
      // The runner takes the Break itself, then has nothing left.
      const r = play(0, clonesOf(0).slice(0, 1), [
        { kind: 'runTo', x: 609 },
        { kind: 'face', dir: 1 },
        wait(360),
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 470 },
        wait(800),
        ...west(820),
        { kind: 'wait', ticks: 60 },
      ]);
      assert.equal(count(r.events, 'sovereign-seal:break'), 2);
      assert.equal(has(r.events, 'shot-dry:-1'), true);
      assert.equal(r.escaped, false);
    });

    void it('an echo can’t reach the opening after a freeze: it is frozen, the opening is yours', () => {
      // An echo's arrow loosed the tick before the second freeze lands
      // arrives while the chest is shut; one loosed after it, too late.
      const r = play(
        0,
        [
          {
            actions: [
              { kind: 'runTo', x: 609 },
              { kind: 'face', dir: 1 },
              // Loosed at rec 539, the tick before the second freeze
              // lands (pt 749): it arrives while the chest is shut.
              wait(523),
              { kind: 'fire', up: true },
            ],
          },
        ],
        [{ kind: 'runTo', x: 60 }, wait(960)]
      );
      assert.equal(has(r.events, 'sovereign-seal'), false);
      assert.equal(has(r.events, 'sovereign-snap:closed:0'), true);
    });

    void it('gear rain strikes three spots per volley, shown 45 ticks ahead', () => {
      const fight = level.sovereign!;
      assert.deepEqual(sovereignGearStrike(fight, 120), [360, 1360, 1760]);
      assert.deepEqual(sovereignGearStrike(fight, 330), [160, 1360, 1560]);
      assert.equal(sovereignGearStrike(fight, 331), null);
      const r = play(0, [], [{ kind: 'runTo', x: 360 }, wait(200)]);
      assert.equal(r.failReason, 'Crushed by falling gears!');
      assert.equal(r.sim.tick, 120);
    });
  });

  void describe('the Rewound Hour', () => {
    void it('an arrow in flight 3 s before the rewind flies again', () => {
      const r = play(
        1,
        [],
        [...west(214), wait(251), { kind: 'jump' }, wait(470)]
      );
      assert.equal(has(r.events, 'sovereign-snap:closed:-1'), true);
      assert.equal(tickOf(r.events, 'sovereign-rewind:450'), 450);
      assert.equal(has(r.events, 'sovereign-rewound:-1'), true);
      const hit = tickOf(r.events, 'sovereign-window:rewind:1:-1');
      assert.ok(hit >= 450 && hit < 474, `hit ${hit}`);
    });

    void it('arrows in flight now fly on through the rewind', () => {
      const r = play(
        1,
        [],
        [
          { kind: 'runTo', x: 609 },
          { kind: 'face', dir: 1 },
          wait(232),
          { kind: 'jump' },
          ...west(394),
          wait(470),
        ]
      );
      const hit = tickOf(r.events, 'sovereign-window:rewind:1:-1');
      assert.ok(hit >= 450 && hit < 474, `hit ${hit}`);
    });

    void it('only live arrows can’t make four: the Break needs rewound ones', () => {
      const live = (x: number, at: number): Clone => ({
        actions: [
          { kind: 'runTo', x },
          { kind: 'face', dir: 1 },
          wait(232),
          { kind: 'jump' },
          wait(at),
          { kind: 'fire', up: true },
          { kind: 'runTo', x: 690 },
        ],
      });
      const r = play(
        1,
        [live(609, 394), live(581, 398)],
        [
          { kind: 'runTo', x: 595 },
          { kind: 'face', dir: 1 },
          wait(232),
          { kind: 'jump' },
          wait(402),
          { kind: 'fire', up: true },
          { kind: 'runTo', x: 715 },
          wait(480),
        ]
      );
      assert.equal(has(r.events, 'sovereign-seal:break'), false);
      assert.equal(has(r.events, 'sovereign-seal:ordinary'), true);
    });

    void it('two arrows each: one echo and you make the Break but leave no arrow for the seal', () => {
      const r = play(1, clonesOf(1).slice(0, 1), [
        { kind: 'runTo', x: 581 },
        { kind: 'face', dir: 1 },
        wait(218),
        { kind: 'fire', up: true },
        wait(251),
        { kind: 'jump' },
        wait(398),
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 690 },
        wait(597),
        { kind: 'jump' },
        wait(752),
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ]);
      assert.equal(count(r.events, 'sovereign-seal:break'), 2);
      assert.equal(has(r.events, 'shot-dry:-1'), true);
      assert.equal(r.escaped, false);
    });

    void it('scythe waves cut the main floor both ways; the well is under them', () => {
      const r = play(1, [], [{ kind: 'runTo', x: 400 }, wait(400)]);
      assert.equal(r.failReason, 'Cut down by a scythe wave!');
      assert.equal(tickOf(r.events, 'sovereign-scythe'), 230);
    });
  });

  void describe('the Hasted Hour', () => {
    void it('a lone arrow is caught and thrown back at where its archer stood', () => {
      const r = play(2, [], [...west(329), { kind: 'wait', ticks: 120 }]);
      assert.equal(has(r.events, 'sovereign-catch:-1'), true);
      assert.equal(has(r.events, 'sovereign-throw:-1'), true);
      assert.equal(r.failReason, 'Struck by your own arrow, thrown back');
    });

    void it('tied after the wind-up, the staff isn’t anchored', () => {
      const late: Clone = {
        actions: [
          { kind: 'runTo', x: 684 },
          { kind: 'face', dir: 1 },
          wait(612),
          { kind: 'chain', action: 'fire', up: true, maxTicks: 30 },
          { kind: 'chain', action: 'tie' },
          { kind: 'runTo', x: 470 },
        ],
      };
      const r = play(2, [late], [{ kind: 'runTo', x: 60 }, wait(700)]);
      assert.equal(has(r.events, 'sovereign-anchored'), false);
      const sim = createInitialSimulation(level, [], 'hooded-runner', {
        segment: 2,
      });
      const def = sovereignPhase(level, 2)!;
      assert.equal(sovereignHastePhase(sim.sovereign!, def, 600), 'windup');
      assert.equal(sovereignHastePhase(sim.sovereign!, def, 615), 'hasted');
    });

    void it('the anchored king fails his haste and his chest is open: any arrow is the Break', () => {
      const r = play(2, clonesOf(2), runnerOf(2));
      const anchored = tickOf(r.events, 'sovereign-anchored');
      assert.ok(anchored >= 570 && anchored < 615, `anchored ${anchored}`);
      const brk = tickOf(r.events, 'sovereign-seal:break');
      assert.ok(brk > anchored && brk < anchored + 180);
    });

    void it('Lag Hex: the nearest echo within 400 px is slowed for 240 ticks', () => {
      // (No blade here: the rim is in its reach at the swing's ends.)
      const noBlade: LevelDef = { ...level, pendulums: [] };
      const rests: number[] = [];
      const r = play(
        2,
        [{ actions: [{ kind: 'runTo', x: 780 }, wait(500)] }],
        [{ kind: 'runTo', x: 60 }, wait(480)],
        (sim) => {
          if (sim.sovereign?.rests[0]) rests.push(sim.tick - 1);
        },
        noBlade
      );
      assert.equal(tickOf(r.events, 'sovereign-hex-mark:0'), 190);
      assert.equal(tickOf(r.events, 'sovereign-hex:0'), 235);
      assert.equal(tickOf(r.events, 'sovereign-hex-end:0'), 475);
      assert.equal(rests.length, 120);
    });

    void it('one arrow each: a volley and the Break take three bows', () => {
      const r = play(2, clonesOf(2).slice(1), [
        { kind: 'runTo', x: 400 },
        wait(170),
        ...west(329),
        wait(382),
        { kind: 'runTo', x: 470 },
        wait(500),
        { kind: 'runTo', x: 684 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForSovereign', until: 'ring', maxTicks: 120 },
        { kind: 'chain', action: 'fire', up: true, maxTicks: 30 },
        { kind: 'chain', action: 'tie' },
        ...west(600),
        { kind: 'wait', ticks: 60 },
      ]);
      assert.equal(count(r.events, 'sovereign-seal:ordinary'), 1);
      assert.equal(has(r.events, 'sovereign-anchored'), true);
      assert.equal(has(r.events, 'sovereign-seal:break'), false);
    });
  });

  void describe('the Last Hour', () => {
    void it('chimes at 210, 330, 450, then the Last Hour at 570–660, every 600', () => {
      const def = sovereignPhase(level, 3)!;
      const at = (t: number) => sovereignChimeAt(def, t);
      assert.equal(at(210), 'single');
      assert.equal(at(450), 'single');
      assert.equal(at(570), 'last');
      assert.equal(at(660), 'last');
      assert.equal(at(690), null);
      assert.equal(at(810), 'single');
      assert.equal(at(1260), 'last');
    });

    void it('an arrow loosed just before the Last Hour flies on three chimes', () => {
      const r = play(3, clonesOf(3).slice(0, 1), [
        { kind: 'runTo', x: 60 },
        wait(700),
      ]);
      // Loosed at 560, again at 590, 620, 650 and 680: three land in time.
      assert.equal(count(r.events, 'shot-fired:0'), 5);
      assert.equal(count(r.events, 'sovereign-window:last-hour'), 3);
    });

    void it('fired after the first chime, it is replayed fewer times', () => {
      const late = clonesOf(3)[0]!.actions.map((a) =>
        a.kind === 'waitUntil' && a.tick === 454 ? wait(480) : a
      );
      const r = play(
        3,
        [{ actions: late }],
        [{ kind: 'runTo', x: 60 }, wait(700)]
      );
      assert.ok(count(r.events, 'sovereign-window:last-hour') < 3);
    });

    void it('one echo and you make four but leave the opening without an arrow', () => {
      const r = play(3, clonesOf(3).slice(0, 1), [
        { kind: 'runTo', x: 715 },
        wait(165),
        { kind: 'jumpTo', x: 960 },
        { kind: 'jumpTo', x: 1100 },
        { kind: 'jumpTo', x: 1250 },
        wait(560),
        { kind: 'runTo', x: 1311 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 1250 },
        wait(760),
      ]);
      assert.equal(count(r.events, 'sovereign-seal:break'), 2);
      assert.equal(has(r.events, 'sovereign-seal:ordinary'), false);
      assert.equal(r.escaped, false);
    });
  });
});
