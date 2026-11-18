import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { STAGE_124, STAGE_124_SOLUTION } from '../shared/chambers/stage124';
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

const [GARDENER, WEIGHT] = STAGE_124_SOLUTION.clones.map((c) => c.actions);

/** The weight, breaking the ice wall itself first (no gardener before it). */
const WEIGHT_SOLO: WaypointAction[] = [
  { kind: 'runTo', x: 207 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true, arrow: 'heavy' },
  ...WEIGHT!,
];

/** Solves a script and replays it like the server; also returns the events. */
const run = (script: LevelSolutionScript) => {
  const sol = solveLevelWithScript(STAGE_124, script);
  const v = verifyRun(STAGE_124, sol.ghostRuns, sol.winningInputs);
  return { sol, v };
};

const clones = (...actions: WaypointAction[][]) =>
  actions.map((a, i) => ({ roleLabel: `echo ${i + 1}`, actions: a }));

/** Every event of a solved script's replay. */
const replayEvents = (sol: ReturnType<typeof solveLevelWithScript>) => {
  const sim = createInitialSimulation(STAGE_124, sol.ghostRuns);
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    events.push(...sim.events);
  }
  return events;
};

/** The gardener with its stool shot moved (or dropped). */
const gardenerShootingAt = (tick: number | null): WaypointAction[] =>
  GARDENER!.flatMap((a): WaypointAction[] => {
    if (a.kind === 'waitUntil') return tick === null ? [] : [{ ...a, tick }];
    if (a.kind === 'fire' && !a.up && tick === null) return [];
    return [a];
  });

/** From the spawn, over IB's top and the bridge into V, up under BL. */
const TO_THE_THROAT: WaypointAction[] = [
  { kind: 'runTo', x: 175 },
  { kind: 'jumpTo', x: 372 },
  { kind: 'jumpTo', x: 600 },
  { kind: 'runTo', x: 630 },
  { kind: 'rideVent', x: 745, feetY: 230, maxTicks: 200 },
];

const HOOD_AND_DOOR: WaypointAction[] = [
  { kind: 'face', dir: -1 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 924 },
];

void describe('Stage 124: The Gardener’s Riddle', () => {
  void it('the scripted solution escapes, needs both echoes, and leaves the loft gold alone', () => {
    const { sol, v } = run(STAGE_124_SOLUTION);
    assert.equal(v.escaped, true);
    assert.notEqual(v.goldFragmentCollected, true);
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(STAGE_124, fewer, sol.winningInputs).escaped,
        false,
        `clone ${drop + 1} is needed`
      );
    }
  });

  void it('the loft gold: walk the stool’s tripwire, the boulder rolls off the gap, jump up through it', () => {
    // The gardener lights the lantern a little later and shoots later.
    const gardener: WaypointAction[] = GARDENER!.flatMap(
      (a, i): WaypointAction[] => {
        if (a.kind === 'waitUntil') return [{ ...a, tick: 420 }];
        if (i === 3) return [{ kind: 'wait', ticks: 100 }, a];
        return [a];
      }
    );
    const { v } = run({
      clones: clones(gardener, WEIGHT!),
      finalPlayer: [
        { kind: 'runTo', x: 66 },
        { kind: 'jump' },
        { kind: 'jump' },
        { kind: 'jumpTo', x: 114 },
        { kind: 'runTo', x: 160 },
        { kind: 'waitForBoulder', id: 'gr-gb', pastX: 260 },
        { kind: 'runTo', x: 156 },
        { kind: 'jumpTo', x: 156, maxTicks: 14 },
        { kind: 'walk', dir: 1, ticks: 14 },
        { kind: 'runTo', x: 156, maxTicks: 200 },
        { kind: 'runTo', x: 80 },
        ...TO_THE_THROAT,
        { kind: 'waitForBloom', id: 'gr-bl', until: 'closed', maxTicks: 900 },
        { kind: 'wait', ticks: 4 },
        ...HOOD_AND_DOOR,
      ],
    });
    assert.equal(v.escaped, true);
    assert.equal(v.goldFragmentCollected, true);
  });

  void it('while the boulder sits on the gap, the same climb can’t reach the loft', () => {
    const plugged = { ...STAGE_124, tripwires: [] };
    const sol = solveLevelWithScript(plugged, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 66 },
        { kind: 'jump' },
        { kind: 'jump' },
        { kind: 'jumpTo', x: 114 },
        { kind: 'runTo', x: 156 },
        { kind: 'jumpTo', x: 156, maxTicks: 14 },
        { kind: 'walk', dir: 1, ticks: 14 },
        { kind: 'wait', ticks: 30 },
      ],
    });
    const v = verifyRun(plugged, sol.ghostRuns, sol.winningInputs);
    assert.notEqual(v.goldFragmentCollected, true);
    const sim = createInitialSimulation(plugged, sol.ghostRuns);
    let highest = Infinity;
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      highest = Math.min(highest, sim.player.y + 38);
    }
    assert.ok(highest > 140, `feet reached ${highest}`);
  });

  void it('one echo can’t hold the moon plate and fetch the stool shot too', () => {
    // The weight's job, then off the plate, up to the stool, shoot the lid,
    // and back onto gr-pb as fast as it can.
    const swap: WaypointAction[] = [
      ...WEIGHT_SOLO,
      { kind: 'walk', dir: -1, ticks: 18 },
      { kind: 'jumpTo', x: 280 },
      { kind: 'runTo', x: 66 },
      { kind: 'jump' },
      { kind: 'jump' },
      { kind: 'jumpTo', x: 116 },
      { kind: 'runTo', x: 116 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'runTo', x: 80 },
      { kind: 'runTo', x: 175 },
      { kind: 'jumpTo', x: 372 },
      { kind: 'walk', dir: 1, ticks: 8 },
      { kind: 'wait', ticks: 20 },
      { kind: 'slideTo', x: 455 },
    ];
    // The echo really does both jobs: the lid shot, and back on the plate.
    const alone = run({
      clones: clones(swap),
      finalPlayer: [
        { kind: 'runTo', x: 175 },
        { kind: 'wait', ticks: 800 },
      ],
    });
    const events = replayEvents(alone.sol);
    assert.ok(events.some((e) => e.startsWith('bloom-snap:gr-bl')));
    assert.equal(events.filter((e) => e === 'switch-on:gr-pb').length, 2);
    for (let start = 440; start <= 700; start += 10) {
      const { v } = run({
        clones: clones(swap),
        finalPlayer: [
          // Out of the echo’s way (it climbs over the spawn), then wait.
          { kind: 'runTo', x: 175 },
          { kind: 'waitUntil', tick: start },
          ...TO_THE_THROAT,
          ...HOOD_AND_DOOR,
        ],
      });
      assert.equal(v.escaped, false, `runner leaving at ${start}`);
    }
  });

  void it('a vault off the weight’s head can’t reach the slit’s chest band', () => {
    // The weight hops on its plate as a launch pad; you stand on its head,
    // jump as it rises, and fire level east mid-flight on the way into V.
    // The shelf hangs to y 178 over the whole room, so the band where an
    // arrow passes the slit (chest y 179–190) is out of reach east of the
    // stool's alcove (with the shelf at 140 this cleared on one echo).
    const pad: WaypointAction[] = [
      ...WEIGHT_SOLO,
      { kind: 'waitUntil', tick: 420 },
      { kind: 'jump' },
      { kind: 'wait', ticks: 10 },
    ];
    for (const delay of [0, 4, 8, 12, 16]) {
      for (const flight of [12, 20, 28]) {
        const { sol, v } = run({
          clones: clones(pad),
          finalPlayer: [
            { kind: 'waitUntil', tick: 250 },
            { kind: 'runTo', x: 175 },
            { kind: 'jumpTo', x: 372 },
            { kind: 'jumpTo', x: 460 },
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 420 + delay },
            { kind: 'jumpTo', x: 700, maxTicks: flight },
            { kind: 'fire' },
            { kind: 'runTo', x: 680, maxTicks: 60 },
            { kind: 'rideVent', x: 745, feetY: 230, maxTicks: 200 },
            ...HOOD_AND_DOOR,
          ],
        });
        const tag = `delay ${delay}, flight ${flight}`;
        assert.equal(v.escaped, false, tag);
        const events = replayEvents(sol);
        assert.ok(!events.some((e) => e.startsWith('bloom-snap:gr-bl')), tag);
      }
    }
  });

  void it('the lid can’t be shot from under it', () => {
    const shots: WaypointAction[] = [
      { kind: 'face', dir: -1 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 30 },
      { kind: 'fire', up: true },
      { kind: 'wait', ticks: 30 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 30 },
      { kind: 'fire', up: true },
      { kind: 'wait', ticks: 60 },
    ];
    const { sol } = run({
      clones: clones(gardenerShootingAt(null), WEIGHT!),
      finalPlayer: [
        { kind: 'waitUntil', tick: 170 },
        ...TO_THE_THROAT,
        ...shots,
      ],
    });
    assert.equal(sol.escaped, false);
    const events = replayEvents(sol);
    assert.equal(events.filter((e) => e.startsWith('shot-fired:-1')).length, 4);
    assert.ok(!events.some((e) => e.startsWith('bloom-snap:gr-bl')));
  });

  void it('unbound, the stone slides into the rook’s shield and the brake plate stays off', () => {
    const unbound = WEIGHT!.filter(
      (a) => a.kind !== 'chain' && a.kind !== 'waitForChain'
    );
    const { v } = run({
      clones: clones(GARDENER!, unbound),
      finalPlayer: STAGE_124_SOLUTION.finalPlayer,
    });
    assert.equal(v.escaped, false);
  });

  void it('unhooded, the turret shoots you on the gallery', () => {
    const { v } = run({
      clones: STAGE_124_SOLUTION.clones,
      finalPlayer: [
        { kind: 'waitUntil', tick: 170 },
        ...TO_THE_THROAT,
        { kind: 'waitForBloom', id: 'gr-bl', until: 'closed' },
        { kind: 'runTo', x: 924 },
      ],
    });
    assert.equal(v.escaped, false);
    assert.match(v.failReason ?? '', /turret/i);
  });

  void it('shooting the lid from the stool yourself is too slow to ride it', () => {
    for (const shot of [360, 420, 480]) {
      const { sol, v } = run({
        clones: clones(WEIGHT_SOLO),
        finalPlayer: [
          { kind: 'runTo', x: 66 },
          { kind: 'jump' },
          { kind: 'jump' },
          { kind: 'jumpTo', x: 114 },
          { kind: 'runTo', x: 114 },
          { kind: 'face', dir: 1 },
          { kind: 'waitUntil', tick: shot },
          { kind: 'fire' },
          { kind: 'runTo', x: 80 },
          ...TO_THE_THROAT,
          ...HOOD_AND_DOOR,
        ],
      });
      assert.equal(v.escaped, false, `shot at ${shot}`);
      const events = replayEvents(sol);
      assert.ok(events.includes('switch-on:gr-pa'), 'the stone is parked');
      assert.ok(events.some((e) => e.startsWith('bloom-snap:gr-bl')));
    }
  });
});
