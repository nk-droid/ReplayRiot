import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CHAIN_TIER_LENGTH } from '../shared/chain';
import { DAILY_076, DAILY_076_SOLUTION } from '../shared/chambers/daily076';
import type { LevelDef } from '../shared/levels';
import {
  solveLevelWithScript,
  type LevelSolutionScript,
  type WaypointAction,
} from '../shared/presets';
import { findRook } from '../shared/rooks';
import {
  createInitialSimulation,
  stepSimulation,
  verifyRun,
  type SimulationState,
} from '../shared/simulation';

/**
 * daily-076 · Frozen Menagerie places no gold or other secret. These checks
 * pin the three skating deliveries (H1 into PT1, the toppled rook onto the
 * sledge plate against echo 1, H2 into the iron block on the keeper's
 * plate) and keep the shortcuts found in the build closed: one echo
 * reeling with you (the doc's alternative), you as the stop, a reeler
 * racing the sledge to the stop or carrying its chain there, two bodies
 * on the doc's plain heavy plate, a jump or an anchor over PT2, and a
 * Stun Arrow or a body on the door plate.
 */

type Part = Pick<LevelSolutionScript, 'clones' | 'finalPlayer'>;

const [STOPPER, FIRST_CHAIN] = DAILY_076_SOLUTION.clones;
const RUNNER = DAILY_076_SOLUTION.finalPlayer;

type Run = {
  sim: SimulationState;
  /** The first tick each event fired. */
  at: Record<string, number>;
  escaped: boolean;
  verified: boolean;
};

/** Solves a part, replays its final run (plus `extra` idle ticks). */
const run = (level: LevelDef, part: Part, extra = 0): Run => {
  const sol = solveLevelWithScript(level, part);
  const sim = createInitialSimulation(level, sol.ghostRuns);
  const at: Record<string, number> = {};
  const step = (input: number): void => {
    stepSimulation(sim, input);
    for (const e of sim.events) at[e] ??= sim.tick;
  };
  for (const inp of sol.winningInputs) {
    if (sim.status !== 'running') break;
    step(inp);
  }
  for (let i = 0; i < extra && sim.status === 'running'; i += 1) step(0);
  const verified = verifyRun(level, sol.ghostRuns, sol.winningInputs).escaped;
  return { sim, at, escaped: sol.escaped, verified };
};

/** Every actor: across PT1 once H1 is gone, then onto the catwalk. */
const toCatwalk: WaypointAction[] = [
  { kind: 'runTo', x: 160 },
  { kind: 'waitForSentinel', sentinelId: 'h1', gone: true, maxTicks: 300 },
  { kind: 'jumpTo', x: 320 },
  { kind: 'runTo', x: 440 },
  { kind: 'jumpTo', x: 540 },
];

/** A reeler on the catwalk (as the solution's), reeling `ticks`. */
const reel = (x: number, ticks: number, at = 540): WaypointAction[] => [
  ...toCatwalk,
  { kind: 'runTo', x },
  { kind: 'face', dir: 1 },
  { kind: 'waitUntil', tick: at },
  { kind: 'waitForRook', id: 'r', dir: 1, x: 1120, maxTicks: 300 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks },
  { kind: 'chain', action: 'release' },
];

/** The solution's runner after its reel: across BH, H2, the exit. */
const crossing = RUNNER.slice(
  RUNNER.findIndex((a) => a.kind === 'chain' && a.action === 'release') + 1
);

const switchedOn = (r: Run, id: string): boolean => `switch-on:${id}` in r.at;

void describe('Daily 76 · Frozen Menagerie', () => {
  void it('skates H1 into PT1, the sledge onto PH against echo 1, H2 into IC', () => {
    const r = run(DAILY_076, DAILY_076_SOLUTION);
    assert.equal(r.escaped, true);
    assert.equal(r.verified, true);
    // H1 sees the bait across PT1 and its charge carries it into the pit.
    assert.equal(r.at['hound-growl:h1'], 23);
    assert.equal(r.at['hound-charge:h1:-1'], 52);
    assert.equal(r.at['hound-off-edge:h1'], 74);
    // Two chains from the catwalk: it tilts as the second reel joins and
    // topples 15 ticks later, then skates west under the catwalk.
    assert.equal(r.at['rook-tilt:r'], 562);
    assert.equal(r.at['rook-topple:r:1120'], 576);
    assert.equal(r.at['rook-skate:r'], 576);
    assert.equal(r.at['switch-on:ph'], 682);
    // Echo 1 (x 630) stops it: block 658–738, centre 698 on PH (660–740).
    assert.equal(r.at['rook-skate-stop:r:658'], 692);
    assert.equal(Math.round(r.sim.ghosts[0]!.x), 630);
    // H2 growls at you on BH; the Heavy Arrow lands in the growl, stuns it
    // and throws it skating east into IC, on PB.
    assert.equal(r.at['hound-growl:h2'], 754);
    assert.equal(r.at['heavy-knock:sentinel:h2'], 781);
    assert.equal(r.at['hound-charge:h2:-1'], undefined);
    assert.equal(r.at['switch-on:pb'], 783);
    assert.equal(r.at['hound-skate-stop:h2'], 788);
    assert.equal(r.at['level-escaped'], 876);
    // Echo 2 replayed unhauled (its recording reeled alone and was dragged
    // toward the ring), drifted, and stalled on the catwalk after its job.
    assert.equal(r.at['clone-fractured:1:stall'], 629);
  });

  void it('pins the sledge under the catwalk: it never stands, so BH stays out', () => {
    const part: Part = {
      clones: [STOPPER!, FIRST_CHAIN!],
      finalPlayer: [
        ...RUNNER.slice(
          0,
          RUNNER.findIndex((a) => a.kind === 'chain' && a.action === 'release')
        ),
        { kind: 'wait', ticks: 60 },
      ],
    };
    const r = run(DAILY_076, part, 900);
    const rook = findRook(r.sim, 'r')!;
    assert.ok(r.sim.tick > r.at['rook-topple:r:1120']! + 900);
    assert.equal(rook.mode, 'down');
    assert.equal(Math.round(rook.blockX!), 658);
    assert.equal(r.at['rook-rise:r'], undefined);
    assert.equal(r.sim.activeSwitches.ph, true);
  });

  void it('needs a stop: one echo reeling with you sends it to the pillar', () => {
    // The doc's "runner as H1's decoy" alternative: echo 1 baits H1 and
    // reels, you reel and cross. Nobody stops the sledge: it skates over PH
    // (BH out for 19 ticks) to the pillar, block 520–600, centre 560.
    const oneEcho: Part = {
      clones: [{ actions: [...reel(918, 40), { kind: 'wait', ticks: 30 }] }],
      finalPlayer: [...reel(965, 30), ...crossing],
    };
    const r = run(DAILY_076, oneEcho);
    assert.equal(r.at['rook-topple:r:1120'], 576);
    assert.equal(r.at['switch-on:ph'], 682);
    assert.equal(r.at['switch-off:ph'], 701);
    assert.equal(r.at['rook-skate-stop:r:520'], 727);
    assert.equal(r.escaped, false);
    assert.equal(r.sim.failReason, 'Fell into the Clocktower Abyss!');
  });

  void it('the stop must be an echo: you, stopping it, are pinned in the pocket', () => {
    // Both echoes reel; you stand in echo 1's place. The sledge lands on PH
    // and BH is out for good, but the pillar, the catwalk and the sledge
    // box you in.
    const runnerStops: Part = {
      clones: [
        { actions: [...reel(918, 40), { kind: 'wait', ticks: 30 }] },
        { actions: [...reel(965, 40), { kind: 'wait', ticks: 30 }] },
      ],
      finalPlayer: [
        ...STOPPER!.actions,
        { kind: 'wait', ticks: 200 },
        { kind: 'runTo', x: 1860, maxTicks: 300 },
        { kind: 'jumpTo', x: 1860, maxTicks: 300 },
      ],
    };
    const r = run(DAILY_076, runnerStops);
    assert.equal(r.at['rook-skate-stop:r:658'], 692);
    assert.equal(r.sim.activeSwitches.ph, true);
    assert.equal(r.escaped, false);
    assert.ok(r.sim.player.alive && r.sim.player.x <= 630);
  });

  void it('a reeler can’t race the sledge to the stop', () => {
    // Echo 2 reels with you; at the topple you run off the catwalk's east
    // end and slide for the stop. The sledge passes under you first.
    const race: Part = {
      clones: [{ actions: [...reel(918, 40), { kind: 'wait', ticks: 30 }] }],
      finalPlayer: [
        ...reel(990, 22),
        { kind: 'runTo', x: 9999, maxTicks: 28 },
        { kind: 'slideTo', x: 646, maxTicks: 300 },
        { kind: 'wait', ticks: 100 },
      ],
    };
    const r = run(DAILY_076, race);
    assert.equal(r.at['rook-skate-stop:r:520'], 727);
    assert.equal(r.at['rook-skate-stop:r:658'], undefined);
    assert.equal(r.sim.activeSwitches.ph, false);
  });

  void it('the stop is out of chain reach of every ring the catwalk can hook', () => {
    // Any body whose block lands on PH stands with x in (PH − 68, PH + 12);
    // the rook's ring (facing east, its back to the catwalk) is never
    // nearer than its band's west end − 24. Hand to ring is always longer
    // than Chain III, even thrown mid-jump at ring height.
    const ph = DAILY_076.switches.find((s) => s.id === 'ph')!;
    const rook = DAILY_076.rooks![0]!;
    const hand = ph.x + 12 + 14;
    const ring = rook.minX! - 24;
    assert.ok(ring - hand > CHAIN_TIER_LENGTH[3] + 30);
    // A chain hooked from the catwalk holds its holder: walked off the east
    // end and toward the pocket, you hang at its length until it snaps.
    const carry: Part = {
      clones: [],
      finalPlayer: [
        ...toCatwalk,
        { kind: 'runTo', x: 1040 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForRook', id: 'r', dir: 1, x: 1110, maxTicks: 300 },
        { kind: 'chain', action: 'fire' },
        { kind: 'slideTo', x: 646, maxTicks: 120 },
      ],
    };
    const r = run(DAILY_076, carry);
    assert.ok(r.at['chain-hooked:-1:rook:r'] !== undefined);
    assert.ok(r.sim.player.x > 1000);
  });

  void it('the second reel may join 26 ticks late: echo 2 is hauled but stays up', () => {
    // Echo 2 reels alone from its recorded tick and is dragged 138 px along
    // the catwalk toward the ring (never off its east end); your reel
    // joins late and the topple still lands the sledge on PH.
    const late: Part = {
      clones: [
        STOPPER!,
        { actions: [...reel(918, 60), { kind: 'wait', ticks: 30 }] },
      ],
      finalPlayer: [
        ...toCatwalk,
        { kind: 'runTo', x: 965 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 540 },
        { kind: 'waitForRook', id: 'r', dir: 1, x: 1120, maxTicks: 300 },
        { kind: 'wait', ticks: 26 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 30 },
        { kind: 'wait', ticks: 200 },
      ],
    };
    const r = run(DAILY_076, late);
    assert.equal(r.at['chain-heavy:1:rook:r'], 562);
    assert.equal(r.at['rook-tilt:r'], 585);
    assert.equal(r.at['rook-skate-stop:r:658'], 715);
    assert.equal(r.sim.activeSwitches.ph, true);
  });

  void it('PH takes only the sledge (the doc’s weight-2 plate took two echoes)', () => {
    const onPlate: Part = {
      clones: [
        {
          actions: [
            ...STOPPER!.actions.slice(0, -1),
            { kind: 'slideTo', x: 690, maxTicks: 400 },
          ],
        },
        {
          actions: [
            ...STOPPER!.actions.slice(0, -1),
            { kind: 'slideTo', x: 715, maxTicks: 400 },
          ],
        },
      ],
      finalPlayer: [
        ...toCatwalk,
        { kind: 'runTo', x: 960 },
        { kind: 'wait', ticks: 300 },
      ],
    };
    const plain: LevelDef = {
      ...DAILY_076,
      switches: DAILY_076.switches.map((s) =>
        s.id === 'ph' ? { ...s, blocksOnly: false } : s
      ),
    };
    assert.equal(switchedOn(run(plain, onPlate), 'ph'), true);
    assert.equal(switchedOn(run(DAILY_076, onPlate), 'ph'), false);
  });

  void it('PT2 can’t be jumped under the arch, and anchors snap on the far side', () => {
    // From the rink east of the rook's band (spawned there, rook and
    // hounds left out, so only the pit decides), at full speed on ice.
    const near: LevelDef = {
      ...DAILY_076,
      spawn: { x: 1150, y: 442 },
      rooks: [],
      sentinels: [],
    };
    const jump: Part = {
      clones: [],
      finalPlayer: [
        { kind: 'runTo', x: 1405 },
        { kind: 'jumpTo', x: 1700, holdJumpTicks: 14 },
        { kind: 'runTo', x: 1700, maxTicks: 60 },
      ],
    };
    assert.equal(
      run(near, jump).sim.failReason,
      'Fell into the Clocktower Abyss!'
    );
    // Without the arch a running jump clears the 200 px pit.
    const open: LevelDef = {
      ...near,
      platforms: near.platforms.filter((p) => p.id !== 'fm-arch'),
    };
    const cleared = run(open, jump);
    assert.equal(cleared.sim.player.alive, true);
    assert.ok(cleared.sim.player.x > 1600);
    // Anchor Arrows level and 45° up meet metal (IC, the arch): no ring.
    const anchors: Part = {
      clones: [],
      finalPlayer: [
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'anchor' },
        { kind: 'wait', ticks: 40 },
        { kind: 'fire', arrow: 'anchor', up: true },
        { kind: 'wait', ticks: 90 },
      ],
    };
    const a = run(near, anchors);
    const snaps = Object.keys(a.at).filter((e) =>
      e.startsWith('anchor-snapped')
    );
    assert.equal(snaps.length, 2);
    assert.equal(a.sim.anchors?.rings.length ?? 0, 0);
  });

  void it('PB takes only a restrained beast: a Stun Arrow or a body holds nothing', () => {
    const stun = run(DAILY_076, {
      clones: DAILY_076_SOLUTION.clones,
      finalPlayer: RUNNER.map((a) =>
        a.kind === 'fire' ? { ...a, arrow: 'stun' as const } : a
      ),
    });
    assert.ok(stun.at['sentinel-stunned:h2'] !== undefined);
    assert.equal(switchedOn(stun, 'pb'), false);
    assert.equal(stun.escaped, false);
    // Stunned in its band (x ≤ 1700), then you stand on PB.
    const stand: Part = {
      clones: DAILY_076_SOLUTION.clones,
      finalPlayer: [
        ...RUNNER.map((a) =>
          a.kind === 'fire' ? { ...a, arrow: 'stun' as const } : a
        ).slice(0, RUNNER.findIndex((a) => a.kind === 'fire') + 1),
        { kind: 'runTo', x: 1736 },
        { kind: 'wait', ticks: 20 },
      ],
    };
    const plain: LevelDef = {
      ...DAILY_076,
      switches: DAILY_076.switches.map((s) =>
        s.id === 'pb' ? { ...s, tetherPlate: false } : s
      ),
    };
    assert.equal(switchedOn(run(plain, stand), 'pb'), true);
    assert.equal(switchedOn(run(DAILY_076, stand), 'pb'), false);
  });

  void it('the reel must come from behind: facing west, the hook clanks on its shield', () => {
    const front: Part = {
      clones: [],
      finalPlayer: [
        ...toCatwalk,
        { kind: 'runTo', x: 965 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForRook', id: 'r', dir: -1, x: 1160, maxTicks: 300 },
        { kind: 'chain', action: 'fire' },
        { kind: 'wait', ticks: 30 },
      ],
    };
    const r = run(DAILY_076, front);
    assert.equal(r.at['chain-hooked:-1:rook:r'], undefined);
    assert.ok(Object.keys(r.at).some((e) => e.startsWith('chain-clank:-1')));
  });
});
