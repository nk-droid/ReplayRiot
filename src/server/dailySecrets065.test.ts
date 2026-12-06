import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_FIRE,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { DAILY_065, DAILY_065_SOLUTION } from '../shared/chambers/daily065';
import type { LevelDef } from '../shared/levels';
import { rayLaser } from '../shared/prisms';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  LASER_SHORT_TICKS,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * daily-065 · Prism Lock: no secrets (the doc places no gold). These checks
 * pin the design (the order of turns, the fuse's blackout, the key last)
 * and keep the cheese routes found in the build closed: the doc's floor
 * lamp (one arrow into P1 opened the shaft), one echo keying P1 and then
 * shattering, P5 reeled from anywhere but B5, the east side reaching P1–P4,
 * and you turning P1 yourself and crossing the lit lock.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const SOL = DAILY_065_SOLUTION;
const RUNNER = SOL.finalPlayer;
const KEY = SOL.clones[0]!.actions;
const FUSE = SOL.clones[1]!.actions;
/** Your script up to standing on CL, waiting for the blackout. */
const TO_CL = RUNNER.slice(
  0,
  RUNNER.findIndex((a) => a.kind === 'waitForLaser')
);
/** Your script from the blackout on (the crossing, B5, X, the exit). */
const FROM_CL = RUNNER.slice(TO_CL.length);
/** Your script up to the fifth arrow into P4 (on L10). */
const TO_P4 = TO_CL.slice(
  0,
  TO_CL.findIndex((a) => a.kind === 'runTo' && a.x === 166)
);

type Played = {
  sim: SimulationState;
  events: string[];
  escaped: boolean;
  verified: boolean;
};

const play = (level: LevelDef, part: Part): Played => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const events: string[] = [];
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push(`${sim.tick}:${e}`);
  }
  const v = verifyRun(level, sol.ghostRuns, sol.winningInputs);
  return { sim, events, escaped: sol.escaped, verified: v.escaped };
};

/** Ticks of the events of a kind (`prism-turn:p4` → its four ticks). */
const at = (events: string[], prefix: string): number[] =>
  events
    .filter((e) => e.slice(e.indexOf(':') + 1).startsWith(prefix))
    .map((e) => Number(e.split(':')[0]));

/** The lit lock up to P5 (still NE): P1 NW, P2 NE, P3 NW, P4 N. */
const lightLock = (sim: SimulationState): void => {
  sim.prisms!.angles.p1 = 225;
  sim.prisms!.angles.p2 = 315;
  sim.prisms!.angles.p3 = 225;
  sim.prisms!.angles.p4 = 270;
};

/** Stand someone on a spot (centre x, feet) and settle. */
const standAt = (
  level: LevelDef,
  cx: number,
  feet: number,
  lit: boolean
): SimulationState => {
  const sim = createInitialSimulation(
    { ...level, spawn: { x: cx - 14, y: feet - 38 } },
    []
  );
  if (lit) lightLock(sim);
  for (let i = 0; i < 3; i += 1) stepSimulation(sim, INPUT_NONE);
  return sim;
};

void describe('Daily 65 · Prism Lock', () => {
  const run = play(DAILY_065, SOL);

  void it('sets the lock from the far end and turns the key last', () => {
    assert.equal(run.escaped, true);
    assert.equal(run.verified, true);
    const ev = run.events;
    // Echo 2 turns P2 W → NE with three 45° arrows, from its SW side.
    assert.deepEqual(at(ev, 'prism-turn:p2'), [142, 179, 216]);
    assert.ok(ev.includes('216:prism-turn:p2:315:arrow'));
    // You reel P3 from B3, then five arrows turn P4 SE → N, all dark.
    assert.deepEqual(at(ev, 'prism-turn:p3'), [300]);
    assert.deepEqual(at(ev, 'prism-turn:p4'), [456, 488, 520, 552, 584]);
    assert.ok(ev.includes('584:prism-turn:p4:270:arrow'));
    // Echo 2 shatters in the column: dark 668–788; you cross inside it.
    assert.deepEqual(at(ev, 'clone-shorted'), [668]);
    assert.ok(ev.includes('668:clone-shorted:1:beam'));
    assert.deepEqual(at(ev, 'laser-restored'), [788]);
    // You reel P5 NE → E from B5, still dark: P1 points N.
    assert.ok(ev.includes('882:prism-turn:p5:0:chain'));
    // Echo 1 turns the key: the beam runs the lock and rx opens the exit.
    assert.ok(ev.includes('1120:prism-turn:p1:225:chain'));
    assert.ok(ev.includes('1120:receiver-lit:rx'));
    assert.deepEqual(at(ev, 'level-escaped'), [1123]);
    assert.equal(at(ev, 'prism-turn').length, 11, 'no turn wasted');
    assert.deepEqual(
      run.sim.ghosts.map((g) => [g.alive, g.fate]),
      [
        [true, 'active'],
        [false, 'shattered'],
      ]
    );
  });

  void it('stands you east of the lens when the key turns', () => {
    const sol = solveLevelWithScript(DAILY_065, SOL);
    const sim = createInitialSimulation(DAILY_065, sol.ghostRuns);
    for (const inp of sol.winningInputs) {
      stepSimulation(sim, inp);
      if (sim.events.includes('prism-turn:p1:225:chain')) break;
    }
    assert.ok(sim.player.x > 724, `x ${sim.player.x}`);
    assert.equal(sim.player.y + 38, 162);
  });

  void it('kills whoever stands in a lit prism’s path: B5 at the key, L10 at P4', () => {
    // Echo 1 keys at 900, while you stand on B5 in the final beam.
    const early = (tick: number): Part => ({
      clones: [
        {
          actions: KEY.map((a) =>
            a.kind === 'waitUntil' ? { kind: 'waitUntil', tick } : a
          ),
        },
        SOL.clones[1]!,
      ],
      finalPlayer: RUNNER,
    });
    const onB5 = play(DAILY_065, early(900));
    assert.equal(onB5.sim.status, 'failed');
    assert.equal(onB5.sim.failCause, 'laser');
    assert.ok(onB5.events.includes('919:prism-turn:p1:225:chain'));
    assert.deepEqual(at(onB5.events, 'player-died'), [919]);
    // P4 lit (P1–P3 set): from L10 its third arrow turns it W, back down
    // the shot's line into you.
    const sim = createInitialSimulation(
      { ...DAILY_065, spawn: { x: 46, y: 292 } },
      []
    );
    lightLock(sim);
    sim.prisms!.angles.p4 = 45;
    const turns: string[] = [];
    stepSimulation(sim, INPUT_RIGHT);
    for (let k = 0; k < 3 && sim.status === 'running'; k += 1) {
      stepSimulation(sim, INPUT_FIRE);
      for (let i = 0; i < 32 && sim.status === 'running'; i += 1) {
        stepSimulation(sim, INPUT_NONE);
        turns.push(...sim.events.filter((e) => e.startsWith('prism-turn')));
      }
    }
    assert.deepEqual(turns, [
      'prism-turn:p4:90:arrow',
      'prism-turn:p4:135:arrow',
      'prism-turn:p4:180:arrow',
    ]);
    assert.equal(sim.status, 'failed');
    assert.equal(sim.failCause, 'laser');
  });

  void it('keeps the column whatever P1 does (the doc’s floor lamp did not)', () => {
    // One 45° arrow from the floor turns P1 N → NE; then climb and jump
    // from CL to the east bulk with no echo shattered.
    const arrowFirst: Part = {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 319 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        ...TO_CL.filter(
          (a) => a.kind !== 'fire' && !(a.kind === 'wait' && a.ticks === 30)
        ),
        { kind: 'jumpTo', x: 530 },
        { kind: 'wait', ticks: 30 },
      ],
    };
    const docLamp: LevelDef = {
      ...DAILY_065,
      lasers: [rayLaser('beam', 480, 1040, 270)],
    };
    const doc = play(docLamp, arrowFirst);
    assert.ok(doc.events.some((e) => e.endsWith('prism-turn:p1:315:arrow')));
    assert.equal(doc.sim.status, 'running');
    assert.ok(doc.sim.player.x >= 484 && doc.sim.player.y + 38 === 270);
    assert.deepEqual(at(doc.events, 'clone-shorted'), []);
    // The roof lamp's column still stands between P1 and the roof.
    const ours = play(DAILY_065, arrowFirst);
    assert.ok(ours.events.some((e) => e.endsWith('prism-turn:p1:315:arrow')));
    assert.equal(ours.sim.status, 'failed');
    assert.equal(ours.sim.failCause, 'laser');
  });

  void it('needs two echoes: one that keys P1 and then shatters is not enough', () => {
    // The echo turns P2, keys P1 at 700 and jumps into the P1→P2 beam; you
    // cross in its blackout, but P5's turn on B5 lights the beam through you.
    const oneEcho: WaypointAction[] = [
      ...FUSE.slice(
        0,
        FUSE.findIndex((a) => a.kind === 'jumpTo' && a.x === 180)
      ),
      { kind: 'runTo', x: 280 },
      { kind: 'face', dir: 1 },
      { kind: 'waitUntil', tick: 700 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 2 },
      { kind: 'wait', ticks: 5 },
      { kind: 'jumpTo', x: 460 },
    ];
    const r = play(DAILY_065, {
      clones: [{ actions: oneEcho }],
      finalPlayer: RUNNER,
    });
    assert.ok(r.events.includes('720:prism-turn:p1:225:chain'));
    assert.deepEqual(at(r.events, 'clone-shorted'), [742]);
    const back = at(r.events, 'laser-restored')[0]!;
    const p5 = at(r.events, 'prism-turn:p5')[0]!;
    assert.ok(p5 > back, `P5 at ${p5}, light back at ${back}`);
    assert.equal(r.sim.status, 'failed');
    assert.equal(r.sim.failCause, 'laser');
    assert.deepEqual(at(r.events, 'player-died'), [p5]);
  });

  void it('…and a flat-out dash still reaches the B5 brace after the light is back', () => {
    // You wait on CL (echo 2 only shatters); from the blackout you run east,
    // hop R1, jump up-left onto the B5 brace. Every start and hop timing.
    const pre = solveLevelWithScript(DAILY_065, {
      clones: [SOL.clones[1]!],
      finalPlayer: [...TO_CL, { kind: 'wait', ticks: 1 }],
    });
    let earliest = Infinity;
    for (const lead of [0, 8, 16, 24]) {
      for (const hop of [0, 4]) {
        const sim = createInitialSimulation(DAILY_065, pre.ghostRuns);
        for (const inp of pre.winningInputs) {
          if (sim.tick >= 656) break;
          stepSimulation(sim, inp);
        }
        let phase = 0;
        let k = 0;
        let brace = Infinity;
        for (let i = 0; i < 400 && sim.status === 'running'; i += 1) {
          const g = sim.ghosts[0]!;
          const feet = sim.player.y + 38;
          const cx = sim.player.x + 14;
          const ground = sim.player.onGround;
          let inp: InputBitmask = INPUT_NONE;
          if (phase === 0 && (!g.alive || g.x + lead * 3.92 >= 449)) phase = 1;
          if (phase === 1) {
            // A running jump over the column onto the east bulk.
            inp = INPUT_RIGHT | (ground && feet > 300 ? INPUT_JUMP : 0);
            if (!ground && sim.player.vy < 0) inp |= INPUT_JUMP;
            if (ground && feet === 270) phase = 2;
          } else if (phase === 2) {
            // Run to R1's west end and jump onto it.
            if (sim.player.x < 625) inp = INPUT_RIGHT;
            else {
              inp = INPUT_JUMP;
              phase = 3;
              k = 0;
            }
          } else if (phase === 3) {
            inp = k < 18 ? INPUT_JUMP : INPUT_NONE;
            k += 1;
            if (ground && feet === 210) {
              phase = 4;
              k = 0;
            }
          } else if (phase === 4) {
            // Up and left onto B5, then walk onto the brace.
            if (k < hop) inp = INPUT_NONE;
            else {
              inp = INPUT_LEFT;
              if (k === hop || sim.player.vy < 0) inp |= INPUT_JUMP;
            }
            k += 1;
            if (cx <= 530) inp &= ~INPUT_LEFT;
            if (ground && feet === 150 && k > 2) phase = 5;
          } else if (phase === 5) {
            if (cx <= 542) {
              brace = sim.tick;
              break;
            }
            inp = INPUT_LEFT;
          }
          stepSimulation(sim, inp);
        }
        earliest = Math.min(earliest, brace);
      }
    }
    // Shattered at 668, so the light is back at 788.
    assert.equal(earliest, 807);
    assert.ok(earliest - 668 > LASER_SHORT_TICKS);
  });

  void it('turns P5 only from B5, in the final beam; the east never reaches P1–P4', () => {
    const tries = (
      sim0: () => SimulationState,
      want: RegExp
    ): Array<{ ev: string; feet: number; x: number }> => {
      const hits: Array<{ ev: string; feet: number; x: number }> = [];
      for (const face of [INPUT_LEFT, INPUT_RIGHT]) {
        for (const tool of [
          INPUT_CHAIN,
          INPUT_CHAIN | INPUT_JUMP,
          INPUT_FIRE,
        ]) {
          for (const j of [-1, 0, 8, 16, 24, 32]) {
            const sim = sim0();
            const seq: InputBitmask[] = [face];
            for (let i = 0; i < j; i += 1) seq.push(INPUT_JUMP);
            seq.push(tool);
            for (let i = 0; i < 24; i += 1) seq.push(INPUT_NONE);
            for (let i = 0; i < 20; i += 1) seq.push(INPUT_CHAIN);
            for (let i = 0; i < 20; i += 1) seq.push(INPUT_NONE);
            for (const inp of seq) {
              if (sim.status !== 'running') break;
              stepSimulation(sim, inp);
              for (const e of sim.events) {
                if (want.test(e)) {
                  hits.push({
                    ev: e,
                    feet: sim.player.y + 38,
                    x: sim.player.x,
                  });
                }
              }
            }
          }
        }
      }
      return hits;
    };
    const east: Array<[number, number]> = [];
    for (let cx = 500; cx <= 900; cx += 40) east.push([cx, 270]);
    for (let cx = 660; cx <= 790; cx += 40) east.push([cx, 210]);
    for (let cx = 500; cx <= 670; cx += 24) east.push([cx, 150]);
    for (let cx = 760; cx <= 900; cx += 40) east.push([cx, 162]);
    let p5 = 0;
    for (const [cx, feet] of east) {
      const hits = tries(
        () => standAt(DAILY_065, cx, feet, false),
        /prism-turn|chain-hooked:-1:prism/
      );
      for (const h of hits) {
        assert.match(h.ev, /p5/, `${cx},${feet}: ${h.ev}`);
        if (h.ev.startsWith('prism-turn')) {
          p5 += 1;
          assert.equal(h.feet, 150, `${cx},${feet}: off B5`);
        }
      }
    }
    assert.ok(p5 > 0, 'B5 turns P5');
    // The west never hooks P5's collar: the shelves and the low roof.
    const west: Array<[number, number]> = [
      [100, 950],
      [230, 860],
      [120, 790],
      [270, 720],
      [150, 600],
      [320, 650],
      [140, 540],
      [300, 500],
      [120, 430],
      [160, 380],
      [60, 330],
      [170, 330],
      [300, 330],
    ];
    for (const [cx, feet] of west) {
      const hits = tries(
        () => standAt(DAILY_065, cx, feet, false),
        /prism:p5|prism-turn:p5/
      );
      assert.deepEqual(hits, [], `${cx},${feet}`);
    }
  });

  void it('shuts whoever turns P1 below the throat', () => {
    // Lit, the lock can be crossed from L9 in one short (74 ticks): that is
    // why P1's turner must not reach L9.
    const l9 = standAt(DAILY_065, 204, 380, true);
    l9.laserShorts.beam = LASER_SHORT_TICKS;
    l9.activeLasers.beam = false;
    const t0 = l9.tick;
    const steps: Array<[InputBitmask, number]> = [
      [INPUT_RIGHT | INPUT_JUMP, 6],
      [INPUT_RIGHT, 1],
    ];
    for (const [inp, n] of steps) {
      for (let i = 0; i < n; i += 1) stepSimulation(l9, inp);
    }
    while (!l9.player.onGround) stepSimulation(l9, INPUT_RIGHT);
    for (let i = 0; i < 6; i += 1) stepSimulation(l9, INPUT_RIGHT);
    for (let i = 0; i < 14; i += 1)
      stepSimulation(l9, INPUT_RIGHT | INPUT_JUMP);
    while (!l9.player.onGround) stepSimulation(l9, INPUT_RIGHT);
    assert.deepEqual([l9.player.y + 38, l9.tick - t0], [270, 74]);
    while (l9.player.x < 484) stepSimulation(l9, INPUT_RIGHT);
    assert.ok(l9.tick - t0 < LASER_SHORT_TICKS, `east at ${l9.tick - t0}`);
    for (let i = 0; i < LASER_SHORT_TICKS; i += 1) {
      stepSimulation(l9, INPUT_NONE);
    }
    assert.equal(l9.status, 'running', 'alive on the east bulk, lit');
    // Lit, nobody climbs from L4 past P2's vertex (every hop timing).
    for (const cx of [264, 272, 280, 290]) {
      for (const hold of [8, 12, 18]) {
        for (const drift of [INPUT_NONE, INPUT_RIGHT, INPUT_LEFT]) {
          const sim = standAt(DAILY_065, cx, 720, true);
          for (let i = 0; i < 60 && sim.status === 'running'; i += 1) {
            stepSimulation(sim, drift | (i < hold ? INPUT_JUMP : INPUT_NONE));
          }
          const feet = sim.player.y + 38;
          assert.ok(
            sim.status === 'failed' || feet >= 720,
            `${cx} ${hold} ${drift}: feet ${feet}`
          );
        }
      }
    }
    // Dark, the climb from L4 to the east bulk takes 293 ticks, over two shorts.
    const dark: LevelDef = {
      ...DAILY_065,
      spawn: { x: 258, y: 682 },
      lasers: [
        rayLaser('beam', 480, 100, 90, {
          controlledBySwitchIds: ['nobody'],
          onWhileHeld: true,
        }),
      ],
    };
    const climb = solveLevelWithScript(dark, {
      clones: [],
      finalPlayer: [
        { kind: 'jumpTo', x: 310 },
        { kind: 'jumpTo', x: 160 },
        { kind: 'jumpTo', x: 260 },
        { kind: 'jumpTo', x: 160 },
        { kind: 'jumpTo', x: 160 },
        { kind: 'runTo', x: 166 },
        { kind: 'jumpTo', x: 316 },
        { kind: 'runTo', x: 330 },
        { kind: 'jumpTo', x: 530 },
      ],
    });
    const sim = createInitialSimulation(dark, []);
    let landed = -1;
    for (const inp of climb.winningInputs) {
      stepSimulation(sim, inp);
      if (sim.player.onGround && sim.player.y + 38 === 270) {
        landed = sim.tick;
        break;
      }
    }
    assert.ok(landed > 2 * LASER_SHORT_TICKS, `landed at ${landed}`);
  });

  void it('allows the two-shard order: echo 1 keys early, then shatters too', () => {
    // You wait on CL's east end, out of the lit lock; echo 2's short takes
    // you across, echo 1's lets you reel P5 and leave B5. Both still needed.
    const keyEarly: WaypointAction[] = [
      ...KEY.slice(
        0,
        KEY.findIndex((a) => a.kind === 'waitUntil')
      ),
      { kind: 'waitUntil', tick: 600 },
      { kind: 'chain', action: 'fire' },
      { kind: 'chain', action: 'reel', ticks: 2 },
      { kind: 'waitUntil', tick: 1000 },
      { kind: 'jumpTo', x: 420 },
    ];
    const part: Part = {
      clones: [{ actions: keyEarly }, SOL.clones[1]!],
      finalPlayer: [
        ...TO_P4,
        { kind: 'runTo', x: 166 },
        { kind: 'jumpTo', x: 330 },
        { kind: 'runTo', x: 330 },
        { kind: 'waitForLaser', laserId: 'beam', on: false, maxTicks: 900 },
        { kind: 'jumpTo', x: 530 },
        { kind: 'runTo', x: 668 },
        { kind: 'jumpTo', x: 668 },
        { kind: 'jumpTo', x: 668 },
        { kind: 'runTo', x: 515 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForLaser', laserId: 'beam', on: false, maxTicks: 900 },
        ...FROM_CL.slice(
          FROM_CL.findIndex((a) => a.kind === 'chain'),
          FROM_CL.length
        ),
      ],
    };
    const sol = solveLevelWithScript(DAILY_065, part);
    assert.equal(sol.escaped, true, sol.failReason ?? '');
    assert.equal(
      verifyRun(DAILY_065, sol.ghostRuns, sol.winningInputs).escaped,
      true
    );
    for (let drop = 0; drop < 2; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(DAILY_065, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
  });
});
