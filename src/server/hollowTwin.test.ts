import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HOLLOW_TWIN } from '../shared/bosses';
import { STAGE_062, STAGE_062_SOLUTION } from '../shared/chambers/stage062';
import {
  TWIN_ANKLE,
  twinBar,
  twinSealCount,
  twinSealsIntact,
} from '../shared/hollowTwin';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 62 · The Hollow Twin', () => {
  const level = STAGE_062;
  const power = HOLLOW_TWIN.power;
  const parts = STAGE_062_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];
  const runnerOf = (segment: number): WaypointAction[] =>
    parts[segment]?.finalPlayer ?? [];

  /** Solves one phase with these clones and runner script, then replays it. */
  const playP = (
    segment: number,
    clones: Clone[],
    finalPlayer: WaypointAction[],
    onTick: (sim: SimulationState) => void = () => {}
  ): { sim: SimulationState; events: string[] } => {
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
    return { sim, events };
  };
  const body = (e: string): string => e.split(':').slice(1).join(':');
  const has = (events: string[], prefix: string): boolean =>
    events.some((x) => body(x).startsWith(prefix));
  const tickOf = (events: string[], prefix: string): number => {
    const e = events.find((x) => body(x).startsWith(prefix));
    return e ? Number(e.split(':')[0]) : -1;
  };

  // Shared bits of script.
  const galleryPlate: WaypointAction[] = [
    { kind: 'runTo', x: 110 },
    { kind: 'jumpTo', x: 270 },
    { kind: 'runTo', x: 270 },
  ];
  const overGallery: WaypointAction[] = [
    { kind: 'runTo', x: 110 },
    { kind: 'jumpTo', x: 250 },
  ];
  const pinAndShoot: WaypointAction[] = [
    { kind: 'face', dir: -1 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
    { kind: 'jump' },
    { kind: 'face', dir: -1 },
    { kind: 'fire' },
    { kind: 'wait', ticks: 30 },
  ];
  const highRoadToR: WaypointAction[] = [
    { kind: 'runTo', x: 470 },
    { kind: 'jumpTo', x: 600 },
    { kind: 'runTo', x: 1170, maxTicks: 400 },
  ];

  void it('clears both phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(level, STAGE_062_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason);
    const segs = sol.segments ?? [];
    assert.equal(segs.length, 2);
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

  void it('no echo dies in the intended solution (echo 2 is stalled on its plate)', () => {
    for (let segment = 0; segment < 2; segment += 1) {
      const { sim, events } = playP(
        segment,
        clonesOf(segment),
        runnerOf(segment)
      );
      assert.equal(sim.status, 'escaped', `phase ${segment + 1}`);
      assert.ok(sim.ghosts.every((g) => g.alive && g.fate === 'active'));
      assert.equal(has(events, 'clone-shot'), false);
      assert.equal(has(events, 'player-died'), false);
    }
    // P2: the stomp turns echo 2 to stone on plate R, and lamp R stays lit.
    const { sim, events } = playP(1, clonesOf(1), runnerOf(1));
    assert.ok(has(events, 'twin-hex:1'));
    assert.equal(sim.ghosts[1]?.strain, 'stall');
    assert.equal(sim.activeSwitches['p2-lamp-r'], true);
    assert.ok(has(events, 'twin-kneel:lamp-r2+lamp-l2'));
  });

  void it('it hunts echoes first: the nearest clean echo, else you', () => {
    // P1: the gallery echo is its only quarry; it never turns to you.
    const p1 = playP(0, clonesOf(0), runnerOf(0));
    const p1Targets = p1.events
      .filter((e) => body(e).startsWith('twin-target:'))
      .map((e) => body(e));
    assert.deepEqual(p1Targets, ['twin-target:0']);
    // P2: echo 2 (nearer, crossing), then echo 1 once echo 2 is stone.
    const p2 = playP(1, clonesOf(1), runnerOf(1));
    const p2Targets = p2.events
      .filter((e) => body(e).startsWith('twin-target:'))
      .map((e) => body(e));
    assert.deepEqual(p2Targets, ['twin-target:1', 'twin-target:0']);
    assert.ok(
      tickOf(p2.events, 'twin-target:0') > tickOf(p2.events, 'twin-hex:1')
    );
    // No echoes at all: it hunts you, and stomps you on the floor.
    const alone = playP(0, [], [...overGallery, { kind: 'runTo', x: 540 }]);
    assert.ok(has(alone.events, 'twin-target:-1'));
    assert.equal(alone.sim.failCause, 'twin');
  });

  void it('it can’t reach anything 60+ px up: the gallery echo is never stomped', () => {
    const { events } = playP(0, clonesOf(0), runnerOf(0));
    assert.equal(has(events, 'twin-windup'), false);
    // An echo on the floor in front of the gallery gets a wind-up.
    const floor = playP(
      0,
      [{ actions: [...overGallery, { kind: 'runTo', x: 350 }] }],
      [{ kind: 'wait', ticks: 400 }]
    );
    assert.ok(has(floor.events, 'twin-windup'));
    assert.ok(has(floor.events, 'twin-hex:0'));
    // Behind the gallery's stone it can't get within reach at all.
    const behind = playP(
      0,
      [{ actions: [{ kind: 'runTo', x: 130 }] }],
      [{ kind: 'wait', ticks: 400 }]
    );
    assert.equal(has(behind.events, 'twin-windup'), false);
    assert.equal(behind.sim.hollowTwin?.x, 160 + 160 + power.bodyW / 2);
  });

  void it('the stomp: 48 ticks of ring, then you die and echoes stall inside it', () => {
    const { events } = playP(
      0,
      [],
      [...overGallery, { kind: 'runTo', x: 540 }]
    );
    assert.ok(has(events, 'player-died:twin'));
    // An echo inside the ring fractures to Stall (boss hex).
    const p2 = playP(1, clonesOf(1), runnerOf(1));
    const winds = p2.events
      .filter((e) => body(e).startsWith('twin-windup'))
      .map((e) => Number(e.split(':')[0]));
    const hex = tickOf(p2.events, 'twin-hex:1');
    assert.equal(hex - (winds[1] ?? 0), power.stomp.windup);
    assert.equal(tickOf(p2.events, 'clone-fractured:1:stall'), hex);
    assert.equal(tickOf(p2.events, 'twin-stomp'), hex);
  });

  void it('puddles: dripped as it walks, Stall fields for echoes only, never in lamplight', () => {
    const { sim, events } = playP(0, clonesOf(0), runnerOf(0));
    // The first drip comes after 120 walking ticks (from 60).
    assert.equal(tickOf(events, 'twin-puddle:'), 180);
    // A stomp in lamp R's lit pool leaves no puddle (P2's handoff).
    const p2 = playP(1, clonesOf(1), runnerOf(1));
    assert.ok(has(p2.events, 'twin-puddle-quenched:1028'));
    // The runner stood in the first puddle at post L (immune).
    assert.ok(sim.player.alive);
    // An echo that lingers in a puddle stalls (ring 60 ticks), and it is a
    // puddle, not a stomp, that does it.
    const lingerer: Clone = {
      actions: [
        { kind: 'wait', ticks: 300 },
        ...overGallery,
        { kind: 'runTo', x: 560 },
      ],
    };
    const lab = playP(
      0,
      [clonesOf(0)[0]!, lingerer],
      [{ kind: 'wait', ticks: 520 }]
    );
    assert.ok(has(lab.events, 'rift-fracture:puddle-'));
    // Its puddles' nodes are shielded: a level arrow along the floor through
    // a fresh puddle neither darkens nor dries it.
    const shot = playP(0, clonesOf(0), [
      ...overGallery,
      { kind: 'runTo', x: 470 },
      { kind: 'waitUntil', tick: 200 },
      { kind: 'face', dir: 1 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 40 },
    ]);
    assert.ok(has(shot.events, 'shot-fired'));
    assert.equal(has(shot.events, 'rift-node-hit'), false);
    assert.equal(shot.sim.hollowTwin?.puddles.length, 1);
    assert.equal(lab.sim.ghosts[1]?.strain, 'stall');
    assert.equal(has(lab.events, 'twin-hex'), false);
  });

  void it('lamplight: P1 kneels after 30 ticks; P2 scorches first and kneels on the other lamp', () => {
    const p1 = playP(0, clonesOf(0), runnerOf(0));
    assert.ok(has(p1.events, 'twin-kneel:lamp-l'));
    const p2 = playP(1, clonesOf(1), runnerOf(1));
    const flinch = tickOf(p2.events, 'twin-flinch:lamp-r2');
    const kneel = tickOf(p2.events, 'twin-kneel:lamp-r2+lamp-l2');
    assert.ok(flinch > 0 && kneel > flinch);
    assert.ok(kneel - flinch < power.scorchTicks);
    // The burn during the wind-up cancelled that stomp.
    const firstWind = tickOf(p2.events, 'twin-windup');
    assert.ok(flinch - firstWind < power.stomp.windup);
  });

  void it('it kneels only while its lamps shine: you can’t be the bait and the pin', () => {
    // P1, no echo: you light lamp L from the gallery, then leave for the post.
    const p1 = playP(
      0,
      [],
      [
        ...galleryPlate,
        { kind: 'waitForTwin', until: 'kneel' },
        { kind: 'runTo', x: 540 },
        ...pinAndShoot,
      ]
    );
    assert.ok(has(p1.events, 'twin-rise:dark'));
    assert.notEqual(p1.sim.status, 'escaped');
    // P2 with only echo 2: you bait lamp L, then go to pin it.
    const p2 = playP(
      1,
      [{ actions: highRoadToR }],
      [
        { kind: 'runTo', x: 270 },
        { kind: 'waitForTwin', until: 'kneel', maxTicks: 1500 },
        { kind: 'runTo', x: 540 },
        ...pinAndShoot,
      ]
    );
    assert.ok(has(p2.events, 'twin-rise:dark'));
    assert.notEqual(p2.sim.status, 'escaped');
    // P2 with only echo 1: you hold plate R for the first burn and leave; the
    // scorch fades with its lamp, so lamp L only scorches it again.
    const p2b = playP(
      1,
      [],
      [
        ...highRoadToR,
        { kind: 'waitForTwin', until: 'flinch', maxTicks: 900 },
        { kind: 'runTo', x: 1225 },
        { kind: 'jumpTo', x: 1000 },
        { kind: 'runTo', x: 270, maxTicks: 400 },
        { kind: 'wait', ticks: 400 },
      ]
    );
    assert.ok(has(p2b.events, 'twin-scorch-faded:lamp-r2'));
    assert.equal(has(p2b.events, 'twin-kneel'), false);
  });

  void it('the ankle pin: hookable only while it kneels; tied, a seal and a gold crack', () => {
    let hookableOutsideKneel = false;
    const { events } = playP(0, clonesOf(0), runnerOf(0), (sim) => {
      const ankle = sim.shackles?.find((s) => s.id === TWIN_ANKLE);
      if (ankle?.hookable && sim.hollowTwin?.mode !== 'kneel') {
        hookableOutsideKneel = true;
      }
    });
    assert.equal(hookableOutsideKneel, false);
    assert.ok(has(events, 'chain-hooked:-1:shackle:twin-ankle'));
    assert.ok(has(events, 'twin-pinned:-1:1'));
    assert.ok(has(events, 'twin-crack:-1:2'));
    assert.ok(has(events, 'phase-cleared:0'));
  });

  void it('arrows pass through it until the crack is gold', () => {
    // Shoot from the bridge while it kneels (not pinned): nothing.
    const { sim, events } = playP(0, clonesOf(0), [
      ...overGallery,
      { kind: 'runTo', x: 540 },
      { kind: 'jump' },
      { kind: 'waitForTwin', until: 'kneel' },
      { kind: 'face', dir: -1 },
      { kind: 'fire' },
      { kind: 'wait', ticks: 40 },
    ]);
    assert.ok(has(events, 'shot-fired'));
    assert.equal(has(events, 'twin-crack'), false);
    assert.equal(sim.hollowTwin?.sealsBroken, 0);
  });

  void it('an unshot pin rips free after 180 ticks; then a white shell stops burns', () => {
    const { events, sim } = playP(0, clonesOf(0), [
      ...overGallery,
      { kind: 'runTo', x: 540 },
      { kind: 'waitForTwin', until: 'kneel' },
      { kind: 'face', dir: -1 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'tie' },
      { kind: 'jump' },
      { kind: 'wait', ticks: 520 },
    ]);
    const pinned = tickOf(events, 'twin-pinned');
    const ripped = tickOf(events, 'twin-ripped');
    assert.equal(ripped - pinned, power.tetherTicks);
    const shell = tickOf(events, 'twin-shell');
    assert.equal(shell - ripped, power.riseTicks);
    // Still in lamp L's pool, it can't burn again until the shell fades.
    const kneels = events
      .filter((e) => body(e).startsWith('twin-kneel'))
      .map((e) => Number(e.split(':')[0]));
    assert.equal(kneels.length, 2);
    assert.ok((kneels[1] ?? 0) >= shell + power.lampProofTicks);
    assert.equal(sim.hollowTwin?.sealsBroken, 1);
  });

  void it('the boss bar: 4 seals over two phases', () => {
    assert.equal(twinSealCount(level), 4);
    const seen = new Set<string>();
    let intactAtPin: boolean[] = [];
    playP(1, clonesOf(1), runnerOf(1), (sim) => {
      seen.add(twinBar(sim).state);
      if (sim.events.some((e) => e.startsWith('twin-pinned'))) {
        intactAtPin = twinSealsIntact(sim);
      }
    });
    assert.deepEqual(intactAtPin, [false, false, false, true]);
    for (const state of ['opening', 'calm', 'windup', 'vulnerable']) {
      assert.ok(seen.has(state), state);
    }
  });
});
