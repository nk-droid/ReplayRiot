import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_CHAIN, INPUT_NONE, type InputBitmask } from '../shared/api';
import { SHACKLEJAW } from '../shared/bosses';
import {
  CHAIN_OVER_TICKS,
  shackleChains,
  strainChain,
  type ShacklePoint,
} from '../shared/chain';
import { STAGE_041, STAGE_041_SOLUTION } from '../shared/chambers/stage041';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript, type WaypointAction } from '../shared/presets';
import {
  SHACKLEJAW_COLLAR,
  shacklejawBar,
  shacklejawCollar,
  shacklejawSealCount,
  shacklejawSealsIntact,
} from '../shared/shacklejaw';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  verifySegmentedRun,
  type SimulationState,
} from '../shared/simulation';

type Clone = { roleLabel?: string; actions: WaypointAction[] };

void describe('Stage 41 · Shacklejaw', () => {
  const level = STAGE_041;
  const power = SHACKLEJAW.power;
  const parts = STAGE_041_SOLUTION.segments ?? [];
  const clonesOf = (segment: number): Clone[] => parts[segment]?.clones ?? [];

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
  const at = (events: string[], prefix: string): number => {
    const e = events.find((x) =>
      x.split(':').slice(1).join(':').startsWith(prefix)
    );
    return e ? Number(e.split(':')[0]) : -1;
  };
  /** Stand at x 200 facing the yard, loose a level arrow at `tick`, wait. */
  const shootAt = (tick: number, wait = 200): WaypointAction[] => [
    { kind: 'runTo', x: 200 },
    { kind: 'face', dir: 1 },
    { kind: 'waitUntil', tick },
    { kind: 'fire' },
    { kind: 'wait', ticks: wait },
  ];
  /** Stand at x 200 and do nothing. */
  const idle = (ticks: number): WaypointAction[] => [
    { kind: 'runTo', x: 200 },
    { kind: 'wait', ticks },
  ];

  void it('clears all three phases, the server verifies, every echo is needed', () => {
    const solution = solveLevelWithScript(level, STAGE_041_SOLUTION);
    assert.equal(solution.escaped, true, solution.failReason);
    const solved = solution.segments ?? [];
    assert.equal(solved.length, 3);
    const verified = verifySegmentedRun(level, solved);
    assert.equal(verified.escaped, true, verified.failReason);
    solved.forEach((part, segment) => {
      part.ghostRuns.forEach((_, drop) => {
        const fewer = part.ghostRuns.filter((__, i) => i !== drop);
        const still = verifyRun(level, fewer, part.winningInputs, { segment });
        assert.equal(
          still.escaped,
          false,
          `phase ${segment + 1}, echo ${drop + 1}`
        );
      });
    });
    assert.equal(shacklejawSealCount(level), 6);
    // No echo is sacrificed: every one is alive when its phase ends.
    solved.forEach((part, segment) => {
      const sim = createInitialSimulation(
        level,
        part.ghostRuns,
        'hooded-runner',
        {
          segment,
        }
      );
      for (const input of part.winningInputs) {
        if (sim.status !== 'running') break;
        stepSimulation(sim, input);
        assert.ok(
          !sim.events.some((e) => /^clone-(shot|died|crushed|lost)/.test(e)),
          `phase ${segment + 1}: ${sim.events.join(' ')}`
        );
      }
      assert.ok(
        sim.ghosts.every((g) => g.alive),
        `phase ${segment + 1}`
      );
    });
  });

  void it('P1: a crate stops the charge, the collar ties, the leash end strains and the latch staggers', () => {
    let L = 0;
    let gap = 0;
    const { sim, events } = playP(0, clonesOf(0), shootAt(240), (s) => {
      const sj = s.shacklejaw;
      const c = shackleChains(s, SHACKLEJAW_COLLAR)[0];
      if (sj?.mode === 'strain' && c?.tie) {
        L = c.length;
        const collar = shacklejawCollar(sj, power);
        gap = Math.hypot(collar.x - c.tie.x, collar.y - c.tie.y);
      }
    });
    assert.equal(sim.status, 'escaped');
    // Its first charge stops on C1, dazed.
    assert.equal(at(events, 'shacklejaw-growl'), 15);
    assert.equal(at(events, 'shacklejaw-smash:c1'), 108);
    // Echo 1 (now the nearest, up on the perch) is its next target; it
    // ties it to R1 and guards the knot.
    assert.equal(at(events, 'shacklejaw-growl:0'), 168);
    assert.ok(at(events, 'chain-hooked:0:shackle:collar') > 168);
    assert.ok(at(events, 'chain-tied:0:ring:r1') > 168);
    // Its second charge runs under the guard, who lives.
    assert.equal(at(events, 'clone-shot'), -1);
    assert.equal(at(events, 'shacklejaw-unguarded'), -1);
    assert.ok(sim.ghosts[0]?.alive);
    assert.ok(at(events, 'shacklejaw-strain') > at(events, 'clone-shot:0'));
    assert.ok(Math.abs(gap - L) < 0.01, `strains at L (${gap} vs ${L})`);
    assert.ok(at(events, 'shacklejaw-stagger:-1:1') > 0);
    assert.ok(at(events, 'phase-cleared:0') > 0);
  });

  void it('P1: shooting before the strain snaps on the shut hasp; unstaggered, the chain goes red and snaps after 60 ticks', () => {
    let red = 0;
    const { events } = playP(0, clonesOf(0), shootAt(205, 140), (s) => {
      if (s.chain?.chains.some((c) => c.tension === 'over')) red += 1;
    });
    assert.ok(at(events, 'shacklejaw-snap:closed:-1') > 0);
    const strain = at(events, 'shacklejaw-strain');
    const snap = at(events, 'chain-break');
    assert.ok(strain > 0 && snap > 0);
    assert.equal(snap - strain, CHAIN_OVER_TICKS);
    assert.ok(red >= CHAIN_OVER_TICKS - 1, `red ${red} ticks`);
    assert.ok(events.some((e) => e.endsWith(':tension')));
  });

  void it('a leash nobody guards is bitten through: whoever ties it can’t walk off and shoot', () => {
    // Alone: tie at R1, run clear of the charge, shoot. The knot is left
    // unguarded, so the chain is gone before it can strain.
    const solo = playP(
      0,
      [],
      [
        { kind: 'runTo', x: 650 },
        { kind: 'jumpTo', x: 720 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForShackle', id: 'collar', until: 'hookable' },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'tie' },
        { kind: 'runTo', x: 440 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 255 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 120 },
      ]
    );
    const tied = at(solo.events, 'chain-tied:-1:ring:r1');
    const lost = at(solo.events, 'shacklejaw-unguarded');
    assert.ok(tied > 0 && lost > tied);
    assert.ok(lost - tied <= power.unguardedTicks + 12, `${tied} → ${lost}`);
    assert.equal(at(solo.events, 'shacklejaw-strain'), -1);
    assert.equal(at(solo.events, 'shacklejaw-stagger'), -1);
    // The same for an echo that ties and walks off: same inputs, same fate.
    const [tier] = clonesOf(0);
    const walker = playP(
      0,
      [{ actions: [...tier!.actions, { kind: 'runTo', x: 300 }] }],
      shootAt(225)
    );
    assert.ok(at(walker.events, 'shacklejaw-unguarded:') > 0);
    assert.equal(at(walker.events, 'shacklejaw-stagger'), -1);
    // P3: a tier who leaves its knot (to shoot) loses its leash in 20 ticks.
    const [west, east] = clonesOf(2);
    const leaver = playP(
      2,
      [west!, { actions: [...east!.actions, { kind: 'runTo', x: 960 }] }],
      [
        { kind: 'runTo', x: 380 },
        { kind: 'wait', ticks: 300 },
      ]
    );
    const gone = at(leaver.events, 'shacklejaw-unguarded:');
    assert.ok(gone > 0 && gone < 270, `east leash lost at ${gone}`);
    assert.equal(at(leaver.events, 'shacklejaw-pinned'), -1);
  });

  void it('straining, it lunges: its bite reaches 40 px ahead', () => {
    // A runner 30 px short of where its front stops (519.5) is mauled as
    // it strains; at x 440 (the solution's spot) it is out of reach.
    const close = playP(0, clonesOf(0), [
      { kind: 'runTo', x: 476 },
      { kind: 'wait', ticks: 300 },
    ]);
    assert.equal(close.sim.failCause, 'shacklejaw');
    assert.equal(
      at(close.events, 'player-died'),
      at(close.events, 'shacklejaw-strain')
    );
    const clear = playP(0, clonesOf(0), idle(60));
    assert.notEqual(clear.sim.failCause, 'shacklejaw');
    assert.equal(power.lungePx, 40);
  });

  void it('the collar takes a hook only while exposed; a held chain is torn away', () => {
    // Its collar is published as a chain target, hookable only while it
    // growls, lies dazed or recovers (its body clanks hooks off otherwise).
    const seen: Record<string, boolean[]> = { charge: [], dazed: [] };
    playP(0, clonesOf(0), idle(260), (s) => {
      const mode = s.shacklejaw?.mode ?? '';
      const pt = s.shackles?.[0];
      if (pt?.catchBox && seen[mode]) seen[mode]!.push(pt.hookable);
    });
    assert.ok(seen.charge!.length > 0 && seen.charge!.every((h) => !h));
    assert.ok(seen.dazed!.length > 0 && seen.dazed!.every((h) => h));
    // P3: hooked from pillar E but held, not tied; tied from pillar W. Its
    // lunge west tears the held chain away.
    const [west, east] = clonesOf(2);
    const held = playP(
      2,
      [
        west!,
        {
          actions: east!.actions.filter(
            (a) => !(a.kind === 'chain' && a.action === 'tie')
          ),
        },
      ],
      idle(400)
    );
    assert.ok(at(held.events, 'chain-hooked:1:shackle:collar') > 0);
    assert.equal(at(held.events, 'shacklejaw-tore:1'), 310);
    assert.equal(at(held.events, 'shacklejaw-pinned'), -1);
  });

  void it('P2: staggered under crusher K before it slams, it is taken down (3 seals); unstaggered it leaps clear', () => {
    const { sim, events } = playP(1, clonesOf(1), shootAt(235));
    assert.equal(sim.status, 'escaped');
    const stagger = at(events, 'shacklejaw-stagger:-1:1');
    assert.ok(stagger > at(events, 'shacklejaw-strain') && stagger < 280);
    assert.equal(at(events, 'crusher-slam:k'), 280);
    assert.equal(at(events, 'shacklejaw-takedown:k'), 280);
    // Without the arrow it reads the glow and leaps out on its last tick.
    const free = playP(1, clonesOf(1), idle(300));
    assert.equal(at(free.events, 'shacklejaw-leap:k'), 279);
    assert.equal(at(free.events, 'shacklejaw-takedown'), -1);
    const sj = free.sim.shacklejaw;
    assert.ok(sj && sj.sealsBroken === 0);
  });

  void it('P2: a stagger after the strain window misses the slam (one seal, no takedown)', () => {
    const { events } = playP(1, clonesOf(1), shootAt(265, 120));
    assert.equal(at(events, 'shacklejaw-takedown'), -1);
    assert.equal(at(events, 'phase-cleared'), -1);
  });

  void it('P3: tied from both pillars it is pinned (no strain), its latch opens at 270, and it gnaws the west chain through in 90', () => {
    let moved = false;
    let x0 = -1;
    const { events } = playP(2, clonesOf(2), idle(440), (s) => {
      const sj = s.shacklejaw;
      if (!sj || s.tick < 271 || s.tick > 358) return;
      if (x0 < 0) x0 = sj.x;
      if (Math.abs(sj.x - x0) > 0.001) moved = true;
      assert.ok(sj.pinned, `pinned at ${s.tick}`);
    });
    assert.equal(moved, false);
    assert.ok(at(events, 'chain-tied:0:ring:rw') > 0);
    assert.ok(at(events, 'chain-tied:1:ring:re') > 0);
    assert.equal(at(events, 'shacklejaw-pinned'), 310);
    assert.equal(at(events, 'shacklejaw-strain'), 360);
    // The escape timer: 90 ticks from 270, the chain on its facing (west) side.
    assert.equal(at(events, 'shacklejaw-gnawed'), 359);
    assert.ok(
      events.some(
        (e) => e.startsWith('359:shacklejaw-gnawed:') && e.endsWith(':0')
      )
    );
  });

  void it('P3: one leash is not enough; the latch stays shut', () => {
    const { events } = playP(
      2,
      [clonesOf(2)[0]!],
      [
        ...shootAt(240, 0),
        { kind: 'wait', ticks: 40 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 200 },
      ]
    );
    assert.ok(at(events, 'shacklejaw-snap:closed') > 0);
    assert.equal(at(events, 'shacklejaw-defeated'), -1);
  });

  void it('P3: the latch shot defeats it, opens the kennel gate and re-arms both crushers', () => {
    const { sim, events } = playP(2, clonesOf(2), parts[2]?.finalPlayer ?? []);
    assert.equal(sim.status, 'escaped');
    const d = at(events, 'shacklejaw-defeated');
    assert.ok(d >= 270 && d < 360);
    assert.equal(at(events, 'crusher-slam:k'), d + 40);
    assert.equal(at(events, 'crusher-slam:k2'), d + 220);
    assert.ok(sim.activeSwitches['sj-gate']);
    assert.deepEqual(shacklejawSealsIntact(sim), [
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  void it('the boss bar follows the fight', () => {
    const seen = new Set<string>();
    playP(0, clonesOf(0), shootAt(240), (s) => {
      seen.add(shacklejawBar(s).status.split(' · ')[1] ?? '');
    });
    for (const s of ['Growling', 'Charging!', 'Dazed', 'Straining']) {
      assert.ok(seen.has(s), `${s} in ${[...seen].join(', ')}`);
    }
  });
});

void describe('Gaol Chain · boss shackle points', () => {
  /** A bare yard: floor at 500, a ring at hand height by the spawn. */
  const lab: LevelDef = {
    id: 'shackle-lab',
    dayLabel: 'Lab',
    title: 'Shackle Lab',
    subtitle: '',
    bgKey: '',
    bgAssetUrl: '',
    maxClones: 2,
    parAttempts: 1,
    parTimeMs: 1,
    parMoves: 1,
    spawn: { x: 100, y: 462 },
    platforms: [
      { id: 'floor', x: 0, y: 500, width: 960, height: 40, style: 'stone' },
    ],
    rings: [{ id: 'r', x: 114, y: 481 }],
    switches: [],
    lasers: [],
    spikes: [],
    crates: [],
    sentinels: [],
    key: null,
    exit: {
      x: -500,
      y: -500,
      width: 68,
      height: 86,
      requiredSwitchIds: [],
      requiresKey: false,
    },
    hints: [],
    chain: { tier: 1 },
  };
  const step = (sim: SimulationState, input: InputBitmask, n: number) => {
    for (let i = 0; i < n && sim.status === 'running'; i += 1) {
      stepSimulation(sim, input);
    }
  };

  void it('a published point is a Fixed hook target; tied, a boss can strain it until it snaps', () => {
    const sim = createInitialSimulation(lab, []);
    const point: ShacklePoint = {
      id: 'ring-1',
      x: 260,
      y: 481,
      hookable: true,
    };
    sim.shackles = [point];
    sim.player.facing = 1;
    step(sim, INPUT_CHAIN, 1);
    step(sim, INPUT_NONE, 15);
    const [c] = shackleChains(sim, 'ring-1');
    assert.equal(c?.phase, 'attached');
    assert.equal(c?.target?.kind, 'shackle');
    // Tie at the ring by the hand.
    step(sim, INPUT_CHAIN, 1);
    step(sim, INPUT_NONE, 1);
    assert.equal(c?.phase, 'tied');
    // Reeling a Fixed point hauls the reeler; a boss pulling marks it red.
    let ticks = 0;
    while (shackleChains(sim, 'ring-1').length > 0 && ticks < 200) {
      strainChain(c!);
      step(sim, INPUT_NONE, 1);
      ticks += 1;
    }
    assert.equal(ticks, CHAIN_OVER_TICKS);
    assert.ok(sim.events.some((e) => e.endsWith(':tension')));
  });

  void it('an unexposed point with a catch box clanks hooks off; a point that goes away breaks its chains', () => {
    const sim = createInitialSimulation(lab, []);
    sim.shackles = [
      {
        id: 'flail',
        x: 260,
        y: 470,
        hookable: false,
        catchBox: { x: 240, y: 440, w: 60, h: 60 },
      },
    ];
    sim.player.facing = 1;
    step(sim, INPUT_CHAIN, 1);
    const clanked: string[] = [];
    for (let i = 0; i < 15; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      clanked.push(...sim.events.filter((e) => e.startsWith('chain-clank')));
    }
    assert.equal(clanked.length, 1);
    step(sim, INPUT_NONE, 30);
    sim.shackles[0]!.hookable = true;
    step(sim, INPUT_CHAIN, 1);
    step(sim, INPUT_NONE, 15);
    assert.equal(shackleChains(sim, 'flail').length, 1);
    sim.shackles = [];
    stepSimulation(sim, INPUT_NONE);
    assert.equal(shackleChains(sim, 'flail').length, 0);
  });
});
