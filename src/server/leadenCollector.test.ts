import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { LEADEN_COLLECTOR } from '../shared/bosses';
import { ringPoint } from '../shared/chain';
import { STAGE_095, STAGE_095_SOLUTION } from '../shared/chambers/stage095';
import {
  collectorBar,
  collectorSealCount,
  collectorSealsIntact,
} from '../shared/leadenCollector';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';
import { sluiceLocked } from '../shared/sluices';
import { waterSurfaceY } from '../shared/water';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 95 · The Leaden Collector', () => {
  const level = STAGE_095;
  const power = LEADEN_COLLECTOR.power;
  const parts = STAGE_095_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner script, then replays it. */
  const play = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    onTick: (sim: SimulationState) => void = () => {}
  ): { sim: SimulationState; events: string[]; escaped: boolean } => {
    const sol = solveLevelWithScript(level, { clones, finalPlayer }, segment);
    const sim = createInitialSimulation(level, sol.ghostRuns, 'hooded-runner', {
      segment,
    });
    const events: string[] = [];
    for (const input of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${sim.tick}:${e}`));
      onTick(sim);
    }
    return { sim, events, escaped: sol.escaped };
  };
  const body = (e: string): string => e.split(':').slice(1).join(':');
  const has = (events: string[], prefix: string): boolean =>
    events.some((e) => body(e).startsWith(prefix));
  const firstAt = (events: string[], prefix: string): number => {
    const hit = events.find((e) => body(e).startsWith(prefix));
    return hit ? Number(hit.split(':')[0]) : -1;
  };
  /** P1's bait and tie, then the given steps. */
  const baitAndTie: WaypointAction[] = [
    { kind: 'waitForCollector', until: 'windup', maxTicks: 240 },
    { kind: 'runTo', x: 418 },
    { kind: 'face', dir: 1 },
    { kind: 'waitForCollector', until: 'landed', maxTicks: 120 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
  ];
  /** Over lock W onto plate-W. */
  const toPlate: WaypointAction[] = [
    { kind: 'runTo', x: 412 },
    { kind: 'jumpTo', x: 200 },
    { kind: 'runTo', x: 110 },
  ];

  void it('clears all three phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(level, STAGE_095_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const segs = sol.segments ?? [];
    assert.equal(segs.length, 3);
    const v = verifySegmentedRun(level, segs);
    assert.equal(v.escaped, true, v.failReason);
    segs.forEach((part, segment) => {
      part.ghostRuns.forEach((_, drop) => {
        const fewer = part.ghostRuns.filter((__, i) => i !== drop);
        const still = verifyRun(level, fewer, part.winningInputs, { segment });
        assert.equal(
          still.escaped,
          false,
          `phase ${segment + 1} echo ${drop + 1}`
        );
      });
    });
  });

  void it('no echo dies in the solution; 8 seals in order', () => {
    assert.equal(collectorSealCount(level), 8);
    for (let seg = 0; seg < 3; seg += 1) {
      const { events, sim } = play(seg, clonesOf(seg), runnerOf(seg));
      assert.equal(has(events, 'clone-shot'), false, `phase ${seg + 1}`);
      assert.equal(has(events, 'clone-died'), false, `phase ${seg + 1}`);
      assert.ok(
        sim.ghosts.every((g) => g.alive),
        `phase ${seg + 1}`
      );
      const seals = events
        .filter((e) => body(e).startsWith('collector-seal:'))
        .map((e) => body(e).split(':')[1]);
      assert.deepEqual(seals, level.collector![seg]!.seals);
    }
  });

  void it('in his water he catches arrows flying into his reach (you and echoes alike)', () => {
    const shoot: WaypointAction[] = [
      { kind: 'runTo', x: 560 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 60 },
    ];
    const solo = play(0, [], shoot);
    assert.ok(has(solo.events, 'collector-took:arrow:-1:stun'));
    assert.equal(solo.sim.collector!.loot.arrows.length, 1);
    // The same recording as an echo: its arrow is taken too.
    const echo = play(0, [{ actions: shoot }], [{ kind: 'wait', ticks: 120 }]);
    assert.ok(has(echo.events, 'collector-took:arrow:0:stun'));
  });

  void it('a body standing in his reach for 30 ticks loses an arrow', () => {
    // He wades in from 720; standing at 640 you're within 160 of his chest.
    let lost = -1;
    const { events, sim } = play(
      0,
      [],
      [
        { kind: 'runTo', x: 626 },
        { kind: 'wait', ticks: 40 },
      ],
      (s) => {
        if (lost < 0 && s.player.bow && s.player.bow.stun < 4) lost = s.tick;
      }
    );
    const at = firstAt(events, 'collector-took:pocket:-1:stun');
    assert.ok(at > 0);
    assert.equal(lost, at);
    assert.equal(sim.player.bow?.stun, 3);
    assert.equal(sim.collector!.loot.arrows[0], 'stun');
  });

  void it('an Anchor Cast lands on the nearest body on a bank: crushed in 40 px', () => {
    const still = play(0, [], [{ kind: 'wait', ticks: 260 }]);
    assert.ok(has(still.events, 'collector-cast:collector-anchor-0:-1:534'));
    assert.equal(still.sim.status, 'failed');
    assert.equal(still.sim.failReason, 'Crushed under his anchor!');
    // An echo standing there is shot the same way.
    const echo = play(
      0,
      [{ actions: [{ kind: 'wait', ticks: 260 }] }],
      [
        { kind: 'runTo', x: 300 },
        { kind: 'wait', ticks: 240 },
      ]
    );
    assert.ok(has(echo.events, 'clone-shot:0:collector'));
  });

  void it('a buoy ring rides its lock and a knot tied there rides with it', () => {
    let tieAt = -1;
    let checked = false;
    play(0, clonesOf(0), [...baitAndTie, { kind: 'wait', ticks: 40 }], (s) => {
      const ring = (s.level.rings ?? []).find((r) => r.id === 'buoy-W')!;
      const p = ringPoint(s, ring);
      assert.equal(p.y, (waterSurfaceY(s, 'lockW') ?? 0) - 116);
      const c = (s.chain?.chains ?? []).find((x) => x.phase === 'tied');
      if (c && tieAt < 0) tieAt = s.tick;
      if (c && s.tick > tieAt + 20) {
        assert.equal(c.tie?.y, p.y);
        checked = true;
      }
    });
    assert.ok(tieAt > 0 && checked);
  });

  void it('P1: one echo is needed; you alone run out of buoy and watch', () => {
    const { escaped, events } = play(
      0,
      [],
      [
        ...baitAndTie,
        ...toPlate,
        { kind: 'waitForCollector', until: 'hauled', maxTicks: 300 },
        { kind: 'runTo', x: 200 },
        { kind: 'jumpTo', x: 420 },
        { kind: 'runTo', x: 454 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 60 },
      ]
    );
    assert.equal(escaped, false);
    assert.ok(has(events, 'collector-hauled'));
    assert.equal(has(events, 'collector-stagger'), false);
  });

  void it('P2: the padlock holds lock W shut until the key touches it', () => {
    const { events } = play(1, clonesOf(1), runnerOf(1), (s) => {
      if (s.tick === 300) {
        assert.equal(sluiceLocked(s, 's-W'), true);
        assert.equal(s.activeSwitches['plate-W'], true);
        assert.equal(waterSurfaceY(s, 'lockW'), 520);
      }
    });
    const open = firstAt(events, 'sluice-unlocked:s-W:-1');
    assert.ok(open > 300);
    assert.ok(firstAt(events, 'collector-hauled') > open);
  });

  void it('P2: a key carrier swimming his channel loses the key to his ledger', () => {
    const swim: WaypointAction[] = [
      { kind: 'waitUntil', tick: 50 },
      { kind: 'runTo', x: 640 },
      { kind: 'jumpTo', x: 650 },
      { kind: 'jumpTo', x: 710 },
      { kind: 'jumpTo', x: 760 },
      { kind: 'runTo', x: 1190 },
      { kind: 'runTo', x: 1300 },
      { kind: 'runTo', x: 1700, maxTicks: 400 },
      { kind: 'runTo', x: 1290 },
      { kind: 'swimTo', x: 620, maxTicks: 600 },
      { kind: 'wait', ticks: 30 },
    ];
    const { events, sim } = play(1, clonesOf(1), swim);
    assert.ok(has(events, 'key-collected'));
    assert.ok(has(events, 'collector-took:key:-1'));
    assert.equal(sim.keyCollected, false);
    assert.equal(sim.collector!.loot.key, true);
    assert.equal(has(events, 'sluice-unlocked'), false);
  });

  void it('P2: a tie only holds while its tier keeps watch (one echo fails)', () => {
    const { events, escaped } = play(
      1,
      [{ actions: [...baitAndTie, ...toPlate] }],
      runnerOf(1)
    );
    assert.equal(escaped, false);
    assert.ok(has(events, 'collector-hauled'));
    assert.ok(has(events, 'collector-slipped:0'));
    assert.equal(has(events, 'collector-yank'), false);
  });

  void it('P2: a held chain whose line enters his reach is taken; it reforges in 180', () => {
    let broken = -1;
    const { events } = play(
      1,
      [],
      [
        { kind: 'runTo', x: 600 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'wait', ticks: 200 },
      ],
      (s) => {
        if (broken < 0 && s.chain?.owners[0]?.status === 'broken') {
          broken = s.tick;
        }
      }
    );
    const at = firstAt(events, 'collector-took:chain:-1');
    assert.ok(at > 0);
    assert.equal(broken, at);
    assert.equal(firstAt(events, 'chain-reforged:-1') - at, 180);
  });

  void it('P3: one tie alone makes him resist (red, snapped); no haul', () => {
    const { events, escaped } = play(2, [clonesOf(2)[0]!], runnerOf(2));
    assert.equal(escaped, false);
    assert.ok(has(events, 'collector-resist'));
    assert.ok(
      firstAt(events, 'chain-break:') > firstAt(events, 'collector-resist')
    );
    assert.equal(has(events, 'collector-hauled'), false);
  });

  void it('P3: Resonance before the stagger snaps; the stagger spills the ledger', () => {
    const early = play(2, clonesOf(2), [
      { kind: 'runTo', x: 620 },
      { kind: 'jumpTo', x: 734 },
      { kind: 'face', dir: 1 },
      { kind: 'waitForCollector', until: 'exposed', maxTicks: 600 },
      { kind: 'fire', up: true, arrow: 'resonance' },
      { kind: 'wait', ticks: 40 },
    ]);
    assert.ok(has(early.events, 'collector-snap:kind:-1'));
    assert.equal(has(early.events, 'collector-defeated'), false);
    const win = play(2, clonesOf(2), runnerOf(2));
    // Echo 2 crossed his channel and lost two Stuns; the stagger drops them.
    assert.ok(has(win.events, 'collector-took:pocket:1:stun'));
    assert.ok(has(win.events, 'collector-dropped:2:0:0'));
    assert.ok(has(win.events, 'collector-defeated'));
    assert.equal(win.sim.status, 'escaped');
  });

  void it('the boss bar counts 8 seals and reads the haul', () => {
    let hauled = '';
    play(0, clonesOf(0), runnerOf(0), (s) => {
      if (!hauled && s.collector?.mode === 'hauled') {
        hauled = collectorBar(s).status;
      }
      assert.equal(collectorSealsIntact(s).length, 8);
    });
    assert.match(hauled, /Hauled/);
    assert.equal(power.kind, 'collector');
  });
});
