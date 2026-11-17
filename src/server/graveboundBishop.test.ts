import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_NONE } from '../shared/api';
import { GRAVEBOUND_BISHOP } from '../shared/bosses';
import { STAGE_066, STAGE_066_SOLUTION } from '../shared/chambers/stage066';
import {
  BISHOP_CENSER,
  bishopBar,
  bishopPhase,
  bishopSealCount,
  bishopSealsIntact,
  pendulumRing,
  type PendulumPhaseDef,
} from '../shared/graveboundBishop';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 66 · The Gravebound Bishop', () => {
  const level = STAGE_066;
  const power = GRAVEBOUND_BISHOP.power;
  const parts = STAGE_066_SOLUTION.segments ?? [];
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
      const t = sim.tick;
      stepSimulation(sim, input);
      events.push(...sim.events.map((e) => `${t}:${e}`));
      onTick(sim);
    }
    return { sim, events };
  };
  const has = (events: string[], prefix: string): boolean =>
    events.some((x) => x.split(':').slice(1).join(':').startsWith(prefix));
  const firstAt = (events: string[], prefix: string): number => {
    const hit = events.find((x) =>
      x.split(':').slice(1).join(':').startsWith(prefix)
    );
    return hit ? Number(hit.split(':')[0]) : -1;
  };
  const bait: Clone = {
    actions: [
      { kind: 'runTo', x: 380 },
      { kind: 'jumpTo', x: 444 },
    ],
  };
  /** To post W1 the long way (over the west balcony), still from ~163. */
  const westBalcony: WaypointAction[] = [
    { kind: 'runTo', x: 205 },
    { kind: 'jumpTo', x: 250 },
    { kind: 'jumpTo', x: 320 },
    { kind: 'runTo', x: 400 },
    { kind: 'runTo', x: 380 },
  ];
  const pinAtW1: WaypointAction[] = [
    ...westBalcony,
    { kind: 'face', dir: 1 },
    { kind: 'waitForBishop', until: 'hookable', maxTicks: 700 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
  ];
  /** Pacing by the west wall: never still, so never blessed. */
  const pacing: WaypointAction[] = Array.from({ length: 12 }, (_, i) => ({
    kind: 'runTo' as const,
    x: i % 2 === 0 ? 300 : 120,
  }));
  const pinFromPewW: WaypointAction[] = [
    { kind: 'runTo', x: 580 },
    { kind: 'jumpTo', x: 690 },
    { kind: 'face', dir: 1 },
    { kind: 'waitForBishop', until: 'hookable', maxTicks: 700 },
    { kind: 'chain', action: 'fire' },
    { kind: 'chain', action: 'tie' },
  ];

  void it('clears all three phases with the scripted solution, every echo needed', () => {
    const sol = solveLevelWithScript(level, STAGE_066_SOLUTION);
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
    assert.equal(bishopSealCount(level), 6);
  });

  void it('no echo is shot, killed or Looped in the intended solution', () => {
    for (let segment = 0; segment < 3; segment += 1) {
      const { sim, events } = playP(
        segment,
        clonesOf(segment),
        runnerOf(segment)
      );
      assert.equal(sim.status, 'escaped', `phase ${segment + 1}`);
      assert.equal(has(events, 'clone-shot'), false);
      assert.equal(has(events, 'bishop-loop'), false);
      assert.ok(sim.ghosts.every((g) => g.alive && g.strain === 'none'));
    }
  });

  void it('he blesses the stillest body: a perched echo draws the Low Mass', () => {
    // The bait is still from 111; you keep moving until ~163.
    const blessed = playP(0, [bait], pinAtW1);
    assert.ok(has(blessed.events, 'bishop-telegraph:0:560:mass'));
    assert.ok(has(blessed.events, 'bishop-rest:0'));
    assert.ok(has(blessed.events, `chain-hooked:-1:shackle:${BISHOP_CENSER}`));
    assert.ok(has(blessed.events, 'bishop-pinned:-1:-1'));
  });

  void it('you are blessed like an echo: alone and still, your own pin stirs you', () => {
    // Standing at W1 from ~75 you are the stillest body: Low Mass on you.
    const still = playP(
      0,
      [],
      [
        { kind: 'runTo', x: 380 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForBishop', until: 'hookable', maxTicks: 700 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 60 },
      ]
    );
    assert.ok(has(still.events, 'bishop-telegraph:-1:560:mass'));
    assert.ok(has(still.events, 'bishop-rest:-1'));
    // Throwing the hook stirs you: he hauls up before you can tie.
    assert.ok(has(still.events, 'bishop-stirred:-1'));
    assert.equal(has(still.events, 'bishop-pinned'), false);
    // Alone and never still: he swipes at you (the least still body).
    const moving = playP(0, [], pacing);
    assert.ok(has(moving.events, 'bishop-telegraph:-1:'));
    assert.ok(
      moving.events.some((e) => /bishop-telegraph:-1:\d+:swipe/.test(e))
    );
    assert.equal(has(moving.events, 'bishop-rest'), false);
  });

  void it('recording the bait alone gives the same Low Mass as its replay', () => {
    const SELF = [
      'bishop-telegraph',
      'bishop-sanctus',
      'bishop-rest',
      'bishop-stirred',
    ];
    // Its events and his state, with the bait's own id written as "B".
    const norm = (sim: SimulationState, self: number): string => {
      const g = sim.bishop!;
      // His Loop smoke is corruption, which you are immune to (engine-wide):
      // a spent bait loops nothing and stays still, so the Mass is the same.
      const events = sim.events
        .filter((e) => e.startsWith('bishop-') && !e.startsWith('bishop-loop'))
        .map((e) => {
          const p = e.split(':');
          if (SELF.includes(p[0]!) && p[1] === String(self)) p[1] = 'B';
          return p.join(':');
        });
      return JSON.stringify({
        events,
        mode: g.mode,
        modeAt: g.modeAt,
        x: g.x,
        aimX: g.aimX,
        swipe: g.swipe,
        target: g.target === self ? 'B' : g.target,
        censer: g.censer,
        hookable: g.hookable,
        smoke: g.smoke,
        still: self === -1 ? g.runnerStill : g.still[0],
      });
    };
    for (const [segment, ticks, kind] of [
      [0, 420, 'bishop-telegraph:B:560:mass'],
      [2, 480, 'bishop-sanctus:B:483:mass'],
    ] as const) {
      const run = solveLevelWithScript(
        level,
        { clones: [bait], finalPlayer: [{ kind: 'wait', ticks: 1 }] },
        segment
      ).ghostRuns[0]!;
      // Recording: the bait is you, alone in the nave.
      const rec = createInitialSimulation(level, [], 'hooded-runner', {
        segment,
      });
      // Replay: the bait is echo 1, and nobody else is there.
      const rep = createInitialSimulation(level, [run], 'hooded-runner', {
        segment,
      });
      rep.player.alive = false;
      const seen: string[] = [];
      for (let t = 0; t < ticks; t += 1) {
        stepSimulation(rec, run.inputs[t] ?? INPUT_NONE);
        stepSimulation(rep, INPUT_NONE);
        const a = norm(rec, -1);
        assert.equal(norm(rep, 0), a, `phase ${segment + 1} tick ${t}`);
        seen.push(a);
      }
      assert.equal(rec.status, 'running');
      assert.equal(rep.status, 'running');
      const all = seen.join(' ');
      assert.ok(all.includes(kind), `phase ${segment + 1}: ${kind}`);
      assert.ok(all.includes('bishop-rest:B'), `phase ${segment + 1} rests`);
    }
  });

  void it('a pin turns his face away: an arrow from the pin side snaps on his mitre', () => {
    let pinnedBar = '';
    const wrongSide = playP(
      0,
      [bait],
      [
        ...pinAtW1,
        { kind: 'runTo', x: 470 },
        { kind: 'jumpTo', x: 460 },
        { kind: 'face', dir: 1 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 40 },
      ],
      (sim) => {
        if (sim.bishop?.pinned && !pinnedBar) {
          pinnedBar = bishopBar(sim).status;
          assert.deepEqual(
            bishopSealsIntact(sim).map(Number),
            [0, 1, 1, 1, 1, 1]
          );
        }
      }
    );
    assert.ok(has(wrongSide.events, 'bishop-snap:mitre:-1'));
    assert.equal(wrongSide.sim.status, 'running');
    assert.match(pinnedBar, /Pinned/);
  });

  void it('the tether runs out: the chain snaps and the face is rimmed white', () => {
    const { events } = playP(
      0,
      [bait],
      [...pinAtW1, { kind: 'wait', ticks: 200 }]
    );
    const pinned = firstAt(events, 'bishop-pinned');
    const ripped = firstAt(events, 'bishop-ripped:-1');
    assert.ok(pinned > 0);
    assert.equal(ripped - pinned, 150);
    assert.ok(has(events, 'bishop-unpinned'));
    assert.ok(has(events, 'bishop-haul'));
  });

  void it('bound: whoever’s chain holds the censer can’t shoot (P2 alone fails)', () => {
    const { sim, events } = playP(
      1,
      [],
      [
        ...pinFromPewW,
        { kind: 'runTo', x: 980 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ]
    );
    assert.ok(has(events, 'bishop-pinned:-1:-1'));
    assert.ok(has(events, 'bishop-snap:bound:-1'));
    assert.equal(sim.status, 'running');
  });

  void it('his blessing holds only while the still one stays still', () => {
    // P3: the bait steps down to pin: it stirred, so he hauls the censer up.
    const doubled = playP(
      2,
      [
        {
          actions: [
            ...bait.actions,
            { kind: 'waitUntil', tick: 252 },
            { kind: 'runTo', x: 380 },
          ],
        },
      ],
      // You pace by the west wall (never still, so never blessed).
      pacing
    );
    assert.ok(has(doubled.events, 'bishop-stirred:0'));
    assert.equal(has(doubled.events, 'bishop-pinned'), false);
    // P1: the still bait draws its bow after you pin from W2: the arrow snaps.
    const shooting = playP(
      0,
      [
        {
          actions: [
            ...bait.actions,
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 240 },
            { kind: 'fire' },
            { kind: 'wait', ticks: 20 },
          ],
        },
      ],
      [
        { kind: 'runTo', x: 760 },
        { kind: 'runTo', x: 745 },
        { kind: 'face', dir: -1 },
        { kind: 'waitForBishop', until: 'hookable', maxTicks: 700 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'wait', ticks: 60 },
      ]
    );
    assert.ok(has(shooting.events, 'bishop-pinned:-1:1'));
    assert.ok(has(shooting.events, 'bishop-snap:stirred:0'));
  });

  void it('Loop smoke: a pinner that lingers at the ring unties its own pin', () => {
    const { events } = playP(
      1,
      [
        {
          actions: [
            { kind: 'runTo', x: 580 },
            { kind: 'jumpTo', x: 690 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForBishop', until: 'hookable', maxTicks: 700 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 150 },
          ],
        },
      ],
      [
        { kind: 'runTo', x: 300 },
        { kind: 'wait', ticks: 300 },
      ]
    );
    const pinned = firstAt(events, 'bishop-pinned:0');
    const looped = firstAt(events, 'bishop-loop:0');
    const untied = firstAt(events, 'chain-untied:0:0');
    assert.ok(pinned > 0, 'echo 1 pinned');
    // The apex puff pours at 251: 60 ticks inside Loops it.
    assert.equal(looped, 251 + power.loopExposureTicks - 1);
    assert.ok(has(events, 'clone-fractured:0:loop'));
    assert.ok(untied > looped, 'its looped CHAIN press unties the pin');
    assert.ok(firstAt(events, 'bishop-unpinned') >= untied);
  });

  void it('the pendulum: apex pauses on schedule, the floor sweep kills', () => {
    const def = bishopPhase(level, 1) as PendulumPhaseDef;
    assert.equal(def.mode, 'pendulum');
    const at = (t: number) => pendulumRing(def, t);
    assert.equal(at(110).paused && at(110).apex, 1);
    assert.equal(at(139).paused, true);
    assert.equal(at(140).paused, false);
    assert.equal(at(251).paused && at(251).apex, -1);
    assert.ok(Math.abs(at(251).ring.x - 751) <= 1);
    assert.ok(Math.abs(at(251).ring.y - 621) <= 1);
    // Bottom of the swing between the apexes: the ring at (960, 680).
    const bottom = at(140 + 55.5);
    assert.ok(Math.abs(bottom.ring.x - 960) < 8);
    assert.ok(bottom.ring.y > 676);
    // Standing in the middle of the nave, you are swept.
    const swept = playP(
      1,
      [],
      [
        { kind: 'runTo', x: 960 },
        { kind: 'wait', ticks: 300 },
      ]
    );
    assert.equal(swept.sim.status, 'failed');
    assert.equal(swept.sim.failCause, 'censer');
  });

  void it('P3: one echo is never enough (bound, and the bait must stay still)', () => {
    const { sim, events } = playP(
      2,
      [bait],
      [
        ...pinAtW1,
        { kind: 'runTo', x: 815 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ]
    );
    assert.ok(has(events, 'bishop-sanctus:0:'));
    assert.ok(has(events, 'bishop-snap:bound:-1'));
    assert.equal(sim.bishop?.defeated, false);
  });

  void it('P3: a runner bait can’t do a second job either', () => {
    // You perch as the bait; echo 1 pins from W1 at the slam; then you run
    // to the rosette and shoot: you stirred, so his face is dark.
    const { sim, events } = playP(
      2,
      [
        {
          actions: [
            ...westBalcony,
            { kind: 'face', dir: 1 },
            { kind: 'waitUntil', tick: 249 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            // Out of the smoke (W1 is at its edge), or it unties its pin.
            { kind: 'runTo', x: 330 },
          ],
        },
      ],
      [
        ...bait.actions,
        { kind: 'waitForBishop', until: 'pinned', maxTicks: 600 },
        { kind: 'runTo', x: 815 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        { kind: 'wait', ticks: 40 },
      ]
    );
    assert.ok(has(events, 'bishop-sanctus:-1:483:mass'));
    assert.ok(has(events, 'bishop-pinned:0:-1'));
    assert.ok(has(events, 'bishop-snap:stirred:-1'));
    assert.equal(sim.bishop?.defeated, false);
  });

  void it('recording matches replay: each echo replays its recording exactly', () => {
    for (let segment = 0; segment < 3; segment += 1) {
      const sol = solveLevelWithScript(
        level,
        { clones: clonesOf(segment), finalPlayer: runnerOf(segment) },
        segment
      );
      sol.ghostRuns.forEach((run, i) => {
        // Record echo i as the runner, with the echoes before it present...
        const rec = createInitialSimulation(
          level,
          sol.ghostRuns.slice(0, i),
          'hooded-runner',
          { segment }
        );
        const recorded: string[] = [];
        for (const input of run.inputs) {
          if (rec.status !== 'running') break;
          stepSimulation(rec, input);
          recorded.push(
            `${Math.round(rec.player.x)},${Math.round(rec.player.y)}`
          );
        }
        // ...then watch it in the final run.
        const fin = createInitialSimulation(
          level,
          sol.ghostRuns,
          'hooded-runner',
          {
            segment,
          }
        );
        const replayed: string[] = [];
        for (const input of sol.winningInputs.slice(0, recorded.length)) {
          if (fin.status !== 'running') break;
          stepSimulation(fin, input);
          const g = fin.ghosts[i]!;
          replayed.push(`${Math.round(g.x)},${Math.round(g.y)}`);
        }
        const n = Math.min(recorded.length, replayed.length);
        assert.deepEqual(
          replayed.slice(0, n),
          recorded.slice(0, n),
          `phase ${segment + 1} echo ${i + 1}`
        );
      });
    }
  });
});
