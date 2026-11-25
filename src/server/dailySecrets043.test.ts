import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_043, DAILY_043_SOLUTION } from '../shared/chambers/daily043';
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
 * Daily 43 · Copycat Duel: no secrets (the doc places no gold). These checks
 * pin the copy thread (oldest echo still playing, then you; the face opens
 * only when the thread jumps on a standing Automaton), the four seals in
 * order, the mirrored bolt, and the one-echo route the doc's plain bellows
 * plate allowed (you work the bellows yourself after walking it round the
 * gallery).
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

/** Plays a scripted part, returning the final sim and every event by tick. */
const play = (level: LevelDef, part: Part) => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: Array<[number, string]> = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push([sim.tick, e]);
  }
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sol, sim, events, verified };
};

const ticksOf = (events: Array<[number, string]>, re: RegExp): number[] =>
  events.filter(([, e]) => re.test(e)).map(([t]) => t);

const echo1 = DAILY_043_SOLUTION.clones[0]!;
const echo2 = DAILY_043_SOLUTION.clones[1]!;

/** Your run up to the gallery, firing at `fireAt`. */
const toGallery = (fireAt: number): WaypointAction[] => [
  { kind: 'runTo', x: 170 },
  { kind: 'jumpTo', x: 320 },
  { kind: 'runTo', x: 530 },
  { kind: 'jumpTo', x: 660 },
  { kind: 'waitUntil', tick: fireAt },
  { kind: 'fire' },
];

/** The doc's bellows: a plain plate on solid floor, no chute, no glass. */
const plainBellows: LevelDef = {
  ...DAILY_043,
  platforms: [
    ...DAILY_043.platforms.filter(
      (p) => !['cd-bellows-glass', 'cd-floor-l1', 'cd-floor-l2'].includes(p.id)
    ),
    {
      id: 'cd-floor-l',
      x: 25,
      y: 420,
      width: 675,
      height: 120,
      style: 'stone',
    },
  ],
};

void describe('Daily 43 · Copycat Duel', () => {
  void it('breaks its four seals in order and walks out with two echoes', () => {
    const { sol, sim, events, verified } = play(DAILY_043, DAILY_043_SOLUTION);
    assert.equal(sol.escaped, true, sol.failReason ?? '');
    assert.equal(verified, true);
    assert.equal(sim.status, 'escaped');
    assert.equal(sol.ticks, 672);
    // Echo 1 walks it into the cold furnace: seals 1–2.
    assert.deepEqual(ticksOf(events, /^copycat-fall:c1-lid:cold$/), [141]);
    assert.deepEqual(ticksOf(events, /^copycat-takedown:c1-lid:2$/), [171]);
    // Your arrow, loosed before the face opened, breaks seal 3.
    assert.deepEqual(ticksOf(events, /^shot-fired:-1:/), [282]);
    assert.deepEqual(ticksOf(events, /^copycat-face-hit:-1$/), [348]);
    // You walk it onto the regrown lid; it falls into the lit furnace.
    assert.deepEqual(ticksOf(events, /^copycat-fall:c1-lid:lit$/), [564]);
    assert.deepEqual(ticksOf(events, /^copycat-defeated$/), [594]);
    // Nobody copied a shot: the only arrow flew while echo 1 held the thread.
    assert.deepEqual(ticksOf(events, /^copycat-bolt:/), []);
  });

  void it('threads echo 1 first, then you; echo 2 stops before it is its turn', () => {
    const { sol, events } = play(DAILY_043, DAILY_043_SOLUTION);
    assert.deepEqual(
      sol.ghostRuns.map((r) => r.inputs.length),
      [310, 65]
    );
    assert.deepEqual(
      events
        .filter(([, e]) => e.startsWith('copycat-leader:'))
        .map(([t, e]) => [t, e]),
      [
        [1, 'copycat-leader:0'],
        [311, 'copycat-leader:-1'],
      ]
    );
    // The face opens once: the tick after echo 1's 310 inputs run out.
    assert.deepEqual(ticksOf(events, /^copycat-rethread:/), [311]);
  });

  void it('stands echo 2 on the echo glass you fell through recording it', () => {
    const { sol, sim } = play(DAILY_043, DAILY_043_SOLUTION);
    // You fell into the coal chute (the recording ended at your death)...
    assert.equal(sol.ghostRuns[1]!.inputs.length, 65);
    // ...but the echo is light enough: it stands on the bellows all run.
    const e2 = sim.ghosts[1]!;
    assert.equal(e2.alive, true);
    assert.equal(Math.round(e2.y + 38), 420);
    assert.equal(sim.activeSwitches['p-bellows'], true);
    // You can't: walking onto the glass drops you down the chute.
    const you = play(DAILY_043, {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 240 },
        { kind: 'wait', ticks: 60 },
      ],
    });
    assert.equal(you.sim.status, 'failed');
  });

  void it('snaps an arrow that reaches a shut face', () => {
    for (const fireAt of [200, 380]) {
      const { sim, events } = play(DAILY_043, {
        clones: [echo1, echo2],
        finalPlayer: [
          ...toGallery(fireAt),
          { kind: 'waitUntil', tick: 401 },
          { kind: 'runTo', x: 600 },
          { kind: 'face', dir: 1 },
          { kind: 'wait', ticks: 200 },
        ],
      });
      assert.deepEqual(ticksOf(events, /^copycat-face-hit:/), [], `${fireAt}`);
      assert.ok(
        events.some(([, e]) => e.startsWith('arrow-snap:')),
        `${fireAt} snaps on its body`
      );
      assert.notEqual(sim.status, 'escaped');
    }
  });

  void it('absorbs a thread jump into its reassembly: the face stays shut', () => {
    // Echo 1 ends at tick 230, while it is still reassembling (171–261).
    const short: Part = {
      clones: [
        {
          actions: [
            ...echo1.actions.slice(0, -1),
            { kind: 'waitUntil', tick: 230 },
          ],
        },
        echo2,
      ],
      finalPlayer: [...toGallery(200), { kind: 'wait', ticks: 200 }],
    };
    const { events } = play(DAILY_043, short);
    assert.deepEqual(ticksOf(events, /^copycat-takedown:c1-lid:2$/), [171]);
    assert.deepEqual(ticksOf(events, /^copycat-leader:-1$/), [231]);
    assert.deepEqual(ticksOf(events, /^copycat-rethread:/), []);
    assert.deepEqual(ticksOf(events, /^copycat-face-hit:/), []);
  });

  void it('copies your shot as a mirrored bolt once you hold the thread', () => {
    const { sim, events } = play(DAILY_043, {
      clones: [echo1, echo2],
      finalPlayer: [
        ...toGallery(280),
        // The face is broken; now you hold the thread. Shoot again.
        { kind: 'waitUntil', tick: 410 },
        { kind: 'runTo', x: 640 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 120 },
      ],
    });
    assert.deepEqual(ticksOf(events, /^copycat-face-hit:-1$/), [348]);
    assert.equal(ticksOf(events, /^copycat-bolt:/).length, 1);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failReason, 'Shot by its mirrored bolt!');
  });

  void it('needs the bellows on echo glass: on a plain plate one echo is enough', () => {
    // Echo 1 as built. You shoot the face, then walk it round: pin it on its
    // wall, hop it over its step, stand against the gallery while it walks
    // on through the shutter to the gallery's far face, and walk back onto
    // the bellows as it walks east onto the regrown lid.
    const oneEcho: Part = {
      clones: [echo1],
      finalPlayer: [
        ...toGallery(280),
        { kind: 'waitUntil', tick: 401 },
        { kind: 'runTo', x: 46, maxTicks: 400 },
        { kind: 'walk', dir: 1, ticks: 28 },
        { kind: 'jumpTo', x: 330 },
        { kind: 'runTo', x: 560, maxTicks: 200 },
        { kind: 'walk', dir: 1, ticks: 60 },
        { kind: 'waitUntil', tick: 1000 },
        { kind: 'runTo', x: 210, maxTicks: 400 },
        { kind: 'wait', ticks: 60 },
        { kind: 'runTo', x: 530 },
        { kind: 'jumpTo', x: 660 },
        { kind: 'runTo', x: 985, maxTicks: 400 },
        { kind: 'jumpTo', x: 1160 },
        { kind: 'runTo', x: 1346, maxTicks: 300 },
      ],
    };
    const plain = play(plainBellows, oneEcho);
    assert.equal(plain.verified, true);
    // You stood on the plate as it fell into the furnace.
    assert.deepEqual(
      ticksOf(plain.events, /^copycat-fall:c1-lid:lit$/),
      [1124]
    );
    // On the glass you drop down the chute on the way to the wall.
    const real = play(DAILY_043, oneEcho);
    assert.equal(real.verified, false);
    assert.equal(real.sim.failReason, 'Fell into the Clocktower Abyss!');
  });

  void it('opens its portal only while the shutter plate is held', () => {
    assert.deepEqual(DAILY_043.exit.requiredSwitchIds, ['p-shutter']);
    const { sim } = play(DAILY_043, DAILY_043_SOLUTION);
    assert.equal(sim.copycat?.mode, 'defeated');
    assert.equal(sim.activeSwitches['p-shutter'], true);
  });
});
