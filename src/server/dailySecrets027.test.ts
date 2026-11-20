import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { batSpikeHit } from '../shared/bats';
import { DAILY_027, DAILY_027_SOLUTION } from '../shared/chambers/daily027';
import { sentinelOffLane } from '../shared/enemyChain';
import type { SpikeStripDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/** Replays a solved script, collecting the first tick of every event. */
const replay = (
  script: LevelSolutionScript
): { sim: SimulationState; at: Record<string, number> } => {
  const sol = solveLevelWithScript(DAILY_027, script);
  const sim = createInitialSimulation(DAILY_027, sol.ghostRuns);
  const at: Record<string, number> = {};
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    stepSimulation(sim, inp);
    for (const e of sim.events) at[e] ??= sim.tick;
  }
  return { sim, at };
};

const ECHO_1 = DAILY_027_SOLUTION.clones[0]!;
const RUNNER = DAILY_027_SOLUTION.finalPlayer;
/** The runner's walk to the kennel apron (bats already dead), facing east. */
const TO_APRON = RUNNER.slice(
  0,
  RUNNER.findIndex((a) => a.kind === 'face') + 1
);
/** Echo 1 up to its first reel (B1 hooked level at hand height). */
const B1_LEVEL = ECHO_1.actions.slice(0, 5);

void describe('Daily 27 (No Arrows Left): the chain as stun, pull and finisher', () => {
  void it('solves with both echoes alive, each one needed', () => {
    const sol = solveLevelWithScript(DAILY_027, DAILY_027_SOLUTION);
    assert.equal(
      verifyRun(DAILY_027, sol.ghostRuns, sol.winningInputs).escaped,
      true
    );
    const { sim, at } = replay(DAILY_027_SOLUTION);
    assert.equal(sim.status, 'escaped');
    // Both bats die in the spikes they're reeled over; both hounds in SP3.
    assert.ok(at['bat-destroyed:b1:spikes'] !== undefined);
    assert.ok(at['bat-destroyed:b2:spikes'] !== undefined);
    assert.ok(at['sentinel-destroyed:h1:spikes'] !== undefined);
    assert.ok(at['sentinel-destroyed:h2:spikes'] !== undefined);
    // The fence is echo 1's tie at K on node N; H1 drops on it before H2.
    assert.ok(at['chain-tied:0:post:K'] !== undefined);
    assert.ok(at['sentinel-stunned:h1']! < at['sentinel-stunned:h2']!);
    assert.ok(sim.ghosts.every((g) => g.alive));
    assert.equal(
      Object.keys(at).some((e) => e.startsWith('clone-')),
      false
    );
    for (let drop = 0; drop < sol.ghostRuns.length; drop += 1) {
      const fewer = sol.ghostRuns.filter((_, i) => i !== drop);
      assert.equal(
        verifyRun(DAILY_027, fewer, sol.winningInputs).escaped,
        false,
        `echo ${drop + 1} is needed`
      );
    }
  });

  void it('a reel drags a bat into spikes: destroyed; flying over them it is not', () => {
    const strip: SpikeStripDef = {
      id: 's',
      x: 160,
      y: 440,
      width: 40,
      orientation: 'up',
    };
    const at = (x: number, y: number) => ({
      ...createInitialSimulation(DAILY_027, []).bats[0]!,
      x,
      y,
    });
    // Its 28 × 20 box in the strip's reach (the strip and 14 px above).
    assert.equal(batSpikeHit(at(180, 417), [strip])?.id, 's');
    assert.equal(batSpikeHit(at(180, 415), [strip]), null);
    assert.equal(batSpikeHit(at(215, 420), [strip]), null);
    // B1, hooked level as it dips to hand height and reeled: it dies on SP1
    // before it reaches you.
    const { sim, at: ev } = replay({ clones: [], finalPlayer: B1_LEVEL });
    assert.ok(ev['bat-destroyed:b1:spikes'] !== undefined);
    assert.equal(ev['bat-dazed:b1'], undefined);
    assert.equal(sim.status, 'running');
    const b1 = sim.bats.find((b) => b.id === 'b1')!;
    assert.ok(b1.destroyed && b1.mode === 'gone');
    // Its chain comes home once it's gone.
    assert.equal(sim.chain?.chains.length ?? 0, 0);
  });

  void it('hooked at its crest (45°), a bat arrives dazed above the spikes', () => {
    const crest: WaypointAction[] = [
      { kind: 'runTo', x: 128 },
      { kind: 'face', dir: 1 },
      { kind: 'waitUntil', tick: 340 },
      { kind: 'waitForBat', id: 'b1', maxX: 215, dir: -1 },
      { kind: 'chain', action: 'fire', up: true },
      { kind: 'chain', action: 'reel', ticks: 30 },
      { kind: 'wait', ticks: 60 },
    ];
    const { sim, at } = replay({ clones: [], finalPlayer: crest });
    assert.ok(at['chain-hooked:-1:bat:b1'] !== undefined);
    assert.ok(at['bat-dazed:b1'] !== undefined);
    assert.equal(at['bat-destroyed:b1:spikes'], undefined);
    // Held at the end of its 40 px link it flutters over SP1, unharmed:
    // only a reel's drag kills.
    const b1 = sim.bats.find((b) => b.id === 'b1')!;
    assert.ok(!b1.destroyed && b1.mode === 'fly');
  });

  void it('the bats swoop: a live runner never reaches the pillar past B1', () => {
    for (let t = 0; t <= 400; t += 8) {
      const { sim } = replay({
        clones: [],
        finalPlayer: [
          { kind: 'runTo', x: 140 },
          { kind: 'waitUntil', tick: t },
          { kind: 'jumpTo', x: 240 },
          { kind: 'jumpTo', x: 456 },
          { kind: 'wait', ticks: 1 },
        ],
      });
      assert.notEqual(sim.status, 'running', `hop at ${t} got through`);
    }
  });

  void it('reeled awake (no fence), a hound lands alive in the pit and the door stays shut', () => {
    const level = { ...DAILY_027, bats: [] };
    const script: LevelSolutionScript = {
      clones: [],
      finalPlayer: [
        ...TO_APRON,
        { kind: 'waitForSentinel', sentinelId: 'h1', x: 1390, dir: -1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'wait', ticks: 60 },
      ],
    };
    const sol = solveLevelWithScript(level, script);
    const sim = createInitialSimulation(level, sol.ghostRuns);
    const seen = new Set<string>();
    for (const inp of sol.winningInputs) {
      if (sim.status !== 'running') break;
      stepSimulation(sim, inp);
      for (const e of sim.events) seen.add(e);
    }
    assert.ok(seen.has('chain-hooked:-1:sentinel:h1'));
    assert.ok(seen.has('sentinel-landed:h1'));
    assert.ok(!seen.has('sentinel-destroyed:h1:spikes'));
    // Still in play (the door counts it), prowling the pit floor.
    const h1 = sim.sentinels.find((s) => s.id === 'h1')!;
    assert.ok(h1.y > 440);
    assert.equal(sentinelOffLane(h1), false);
  });

  void it('one echo is not enough: you can finish both hounds, but the latch holds the door', () => {
    const script: LevelSolutionScript = {
      clones: [ECHO_1],
      finalPlayer: [
        ...TO_APRON,
        { kind: 'waitForSentinel', sentinelId: 'h1', asleep: true },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 30 },
        { kind: 'waitForChain', until: 'stowed' },
        { kind: 'waitForSentinel', sentinelId: 'h2', asleep: true },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 30 },
        { kind: 'jumpTo', x: 1312 },
        { kind: 'jumpTo', x: 1440 },
        { kind: 'runTo', x: 1820, maxTicks: 300 },
        { kind: 'wait', ticks: 30 },
      ],
    };
    const { sim, at } = replay(script);
    assert.ok(at['sentinel-destroyed:h1:spikes'] !== undefined);
    assert.ok(at['sentinel-destroyed:h2:spikes'] !== undefined);
    assert.ok(!sim.activeSwitches['L']);
    assert.equal(sim.exitUnlocked, false);
    assert.notEqual(sim.status, 'escaped');
  });
});
