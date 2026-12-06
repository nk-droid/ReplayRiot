import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INPUT_CHAIN,
  INPUT_JUMP,
  INPUT_LEFT,
  INPUT_NONE,
  INPUT_RIGHT,
  type InputBitmask,
} from '../shared/api';
import { postKnot } from '../shared/chain';
import { DAILY_024, DAILY_024_SOLUTION } from '../shared/chambers/daily024';
import type { LevelDef } from '../shared/levels';
import { solveLevelWithScript } from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';
import { turretRingPoint } from '../shared/turrets';

/**
 * daily-024 · Turret Puppetry: the bracket-turret hooks in `turrets.ts`
 * (`tailRing`, `freeSwivel`, bolts cutting drawbridge ropes) and the
 * chamber's own guarantees (no echo dies, the three hourglasses stay lit,
 * the decoy posts miss, no bow arrow threads a port, pit 1 can't be
 * jumped, T2 needs the decoy and T3 the rook).
 */

const solved = solveLevelWithScript(DAILY_024, DAILY_024_SOLUTION, 0);

const replay = (
  level: LevelDef,
  inputs: readonly InputBitmask[],
  ghosts = solved.ghostRuns
): { sim: SimulationState; events: string[] } => {
  const sim = createInitialSimulation(level, ghosts, 'hooded-runner');
  const events: string[] = [];
  for (const inp of inputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) events.push(`${sim.tick} ${e}`);
  }
  return { sim, events };
};

/** Fires a bolt from a turret along the line from a post's knot through it. */
const boltFrom = (turretId: string, postId: string): string[] => {
  const sim = createInitialSimulation(DAILY_024, [], 'hooded-runner');
  const t = DAILY_024.turrets!.find((d) => d.id === turretId)!;
  const k = postKnot(DAILY_024.posts!.find((p) => p.id === postId)!);
  const d = Math.hypot(t.x - k.x, t.y - k.y);
  const ax = (t.x - k.x) / d;
  const ay = (t.y - k.y) / d;
  sim.turrets!.bolts.push({
    id: 9999,
    turretId,
    x: t.x + ax * 22,
    y: t.y + ay * 22,
    vx: (ax * 520) / 60,
    vy: (ay * 520) / 60,
    mark: null,
    age: 0,
  });
  const events: string[] = [];
  for (let i = 0; i < 120 && sim.turrets!.bolts.length; i += 1) {
    stepSimulation(sim, INPUT_NONE);
    events.push(
      ...sim.events.filter((e) => /bolt|target-lit|rope-cut/.test(e))
    );
  }
  return events;
};

void describe('Daily 24 · Turret Puppetry', () => {
  void it('escapes with both echoes needed and no echo dying', () => {
    assert.equal(solved.escaped, true, solved.failReason);
    const v = verifyRun(DAILY_024, solved.ghostRuns, solved.winningInputs);
    assert.equal(v.escaped, true, v.failReason ?? '');
    for (let drop = 0; drop < solved.ghostRuns.length; drop += 1) {
      const fewer = solved.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(DAILY_024, fewer, solved.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
    solved.ghostRuns.forEach((g, i) => {
      const rec = replay(DAILY_024, g.inputs, solved.ghostRuns.slice(0, i));
      assert.equal(rec.sim.status, 'running', `echo ${i + 1} recording lives`);
    });
    const { events } = replay(DAILY_024, solved.winningInputs);
    assert.ok(!events.some((e) => /clone-(shot|died|shattered|lost)/.test(e)));
    for (const want of [
      'turret-locked:t1',
      'rope-cut:db1',
      'drawbridge-down:db1',
      'turret-locked:t2',
      'turret-locked:t3',
      'target-lit:tb1',
      'target-lit:tb2',
      'target-lit:tb3',
    ]) {
      assert.ok(
        events.some((e) => e.endsWith(` ${want}`)),
        want
      );
    }
  });

  void it('keeps all three hourglasses lit for 10 s after the last tie', () => {
    const away: LevelDef = {
      ...DAILY_024,
      exit: { ...DAILY_024.exit, x: 60 },
    };
    const sim = createInitialSimulation(
      away,
      solved.ghostRuns,
      'hooded-runner'
    );
    let tieTick = -1;
    for (const inp of solved.winningInputs) {
      stepSimulation(sim, inp);
      if (sim.events.includes('turret-locked:t3')) {
        tieTick = sim.tick;
        break;
      }
    }
    assert.ok(tieTick > 0, 'you tie T3');
    // Back out of the rook's band and T3's sight, then wait.
    while (sim.player.x + 14 > 1250) stepSimulation(sim, INPUT_LEFT);
    while (sim.tick < tieTick + 200) stepSimulation(sim, INPUT_NONE);
    for (let i = 0; i < 600; i += 1) {
      stepSimulation(sim, INPUT_NONE);
      for (const id of ['tb1', 'tb2', 'tb3']) {
        assert.ok((sim.targetsLit[id] ?? 0) > 0, `${id} lit at ${sim.tick}`);
      }
    }
    assert.equal(sim.status, 'running');
    assert.ok(sim.ghosts.every((g) => g.alive));
  });

  void it('threads each port only from its own post', () => {
    assert.deepEqual(
      boltFrom('t1', 'P1a').map((e) => e.split(':')[0]),
      ['rope-cut', 'target-lit']
    );
    assert.ok(boltFrom('t2', 'P2b').includes('target-lit:tb2'));
    assert.ok(boltFrom('t3', 'P3').includes('target-lit:tb3'));
    for (const [t, p] of [
      ['t1', 'P1c'],
      ['t2', 'P2a'],
      ['t3', 'P3d'],
    ] as const) {
      const ev = boltFrom(t, p);
      assert.ok(
        ev.length === 1 && ev[0]!.startsWith('bolt-snap'),
        `${t} tied at ${p}: ${ev.join(' ')}`
      );
    }
  });

  void it('lets no bow arrow light a bullseye or cut the rope', () => {
    const solid = DAILY_024.platforms.filter((p) => p.style !== 'ledge');
    const housings = [
      [510, 110, 760, 250],
      [1300, 46, 1400, 160],
      [1800, 160, 1880, 280],
    ] as const;
    const blocked = (x: number, y: number): boolean =>
      y < 0 ||
      y > 438 ||
      x > 1918 ||
      solid.some(
        (p) => x >= p.x && x <= p.x + p.width && y >= p.y && y <= p.y + p.height
      ) ||
      housings.some(([a, b, c, d]) => x >= a && x <= c && y >= b && y <= d);
    const D = 600 * Math.SQRT1_2;
    const shots: Array<[number, number, number, number]> = [];
    for (const [x0, y0, x1, y1] of housings) {
      for (let c = x0 + y0 - 10; c <= x1 + y1 + 10; c += 1) {
        for (let x = x0 - 300; x <= x1; x += 15) {
          if (!blocked(x, c - x)) shots.push([x, c - x, D, -D]);
        }
      }
      for (let c = x0 - y1 - 10; c <= x1 - y0 + 10; c += 1) {
        for (let x = x0; x <= x1 + 300; x += 15) {
          if (!blocked(x, x - c)) shots.push([x, x - c, -D, -D]);
        }
      }
      for (let y = y0 - 4; y <= y1 + 4; y += 1) {
        for (const x of [x0 - 30, x0 - 300, x1 + 30, x1 + 300]) {
          if (blocked(x, y)) continue;
          shots.push([x, y, x < x0 ? 600 : -600, 0]);
        }
      }
    }
    for (let i = 0; i < shots.length; i += 2000) {
      const sim = createInitialSimulation(DAILY_024, [], 'hooded-runner');
      shots.slice(i, i + 2000).forEach(([x, y, vx, vy], k) => {
        sim.shots.push({
          id: 50000 + k,
          owner: -1,
          kind: 'resonance',
          x,
          y,
          vx,
          vy,
          travelled: 0,
        });
      });
      for (let t = 0; t < 90; t += 1) {
        stepSimulation(sim, INPUT_NONE);
        assert.ok(!sim.events.some((e) => e.startsWith('rope-cut')));
      }
      for (const id of ['tb1', 'tb2', 'tb3']) {
        assert.equal(sim.targetsLit[id] ?? 0, 0, `${id} lit by an arrow`);
      }
    }
  });

  void it("has a pit 1 that a running jump can't clear", () => {
    for (let take = 690; take <= 770; take += 2) {
      const sim = createInitialSimulation(DAILY_024, [], 'hooded-runner');
      sim.player.x = take - 214;
      let t0 = -1;
      for (let i = 0; i < 400 && sim.status === 'running'; i += 1) {
        if (t0 < 0 && sim.player.x + 14 >= take) t0 = i;
        const jump = t0 >= 0 && i - t0 < 20 ? INPUT_JUMP : 0;
        stepSimulation(sim, INPUT_RIGHT | jump);
        assert.ok(
          !(sim.player.onGround && sim.player.x > 960),
          `take-off ${take}`
        );
      }
    }
  });

  void it('needs the decoy at T2 and the rook at T3', () => {
    // Echo 1 that only ties T1: a solo rush at T2 is shot.
    const t1Only = solveLevelWithScript(
      DAILY_024,
      {
        clones: [],
        finalPlayer: [
          ...DAILY_024_SOLUTION.clones[0]!.actions.slice(0, 4),
          { kind: 'wait', ticks: 5 },
        ],
      },
      0
    );
    const e1 = { ...solved.ghostRuns[0]!, inputs: t1Only.winningInputs };
    for (let h = 1040; h <= 1072; h += 8) {
      const sim = createInitialSimulation(DAILY_024, [e1], 'hooded-runner');
      const cx = (): number => sim.player.x + 14;
      const step = (i: InputBitmask): void => stepSimulation(sim, i);
      while (sim.status === 'running' && cx() < 726) step(INPUT_RIGHT);
      while (sim.drawbridges.db1?.phase !== 'down') step(INPUT_NONE);
      while (sim.status === 'running' && cx() < h) step(INPUT_RIGHT);
      step(INPUT_RIGHT | INPUT_CHAIN | INPUT_JUMP);
      for (let i = 0; i < 80 && sim.status === 'running'; i += 1) {
        const held = (sim.chain?.chains ?? []).some(
          (c) => c.owner === -1 && c.phase === 'attached'
        );
        if (held && cx() >= 1087) {
          step(INPUT_CHAIN);
          break;
        }
        step(cx() < 1090 ? INPUT_RIGHT : INPUT_NONE);
      }
      for (let i = 0; i < 120 && sim.status === 'running'; i += 1) {
        step(INPUT_NONE);
      }
      assert.equal(sim.status, 'failed', `rush thrown at ${h}`);
    }
    // No rook: walking up to T3 in the open gets you shot.
    const open: LevelDef = { ...DAILY_024, rooks: [] };
    const rushed = solveLevelWithScript(
      open,
      {
        clones: DAILY_024_SOLUTION.clones,
        finalPlayer: [
          ...DAILY_024_SOLUTION.finalPlayer.slice(0, 3),
          { kind: 'runTo', x: 1667 },
          { kind: 'chain', action: 'fire', up: true },
          { kind: 'runTo', x: 1678 },
          { kind: 'chain', action: 'tie' },
        ],
      },
      0
    );
    assert.match(rushed.failReason ?? '', /bolt turret/);
  });

  void it('fixes a bracket ring and frees a bracket swivel (turrets.ts)', () => {
    const sim = createInitialSimulation(DAILY_024, [], 'hooded-runner');
    const ring = DAILY_024.turrets![0]!.tailRing!;
    assert.deepEqual(turretRingPoint(sim, 't1'), ring);
    sim.turrets!.units.t1!.ax = 1;
    sim.turrets!.units.t1!.ay = 0;
    sim.turrets!.units.t1!.stun = 50;
    assert.deepEqual(turretRingPoint(sim, 't1'), ring);
    // Without freeSwivel a ceiling mount clamps the upward tie flat: no cut.
    const clamped: LevelDef = {
      ...DAILY_024,
      turrets: DAILY_024.turrets!.map((t) =>
        t.id === 't1' ? { ...t, freeSwivel: false } : t
      ),
    };
    const { events, sim: s2 } = replay(
      clamped,
      solved.ghostRuns[0]!.inputs,
      []
    );
    assert.ok(events.some((e) => e.endsWith('turret-locked:t1')));
    assert.ok(!events.some((e) => e.endsWith('rope-cut:db1')));
    assert.equal(s2.turrets!.units.t1!.ay, 0);
  });
});
