import { sanctumBell } from '../bells';
import { coneLamp } from '../corruption';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** A gallery pane of glass whose top is the floor line (y 420). */
const pane = (id: string, x: number, width: number): PlatformDef => ({
  id,
  x,
  y: 420,
  width,
  height: 20,
  style: 'glass',
});

/**
 * Stage 101 · The Silent Bell (plans/campaign/stages/stage_101.md), a vault
 * (14 gold fragments from the Drowned Works). A large sanctum bell hangs
 * over a glass gallery, and any ring fails the attempt (`failOnRing`,
 * `bells.ts`): the chime bat flying west rings it at tick 199 unless it
 * dies first, and a jump under it or a 45° shot near it rings it too.
 *
 * - Echo 1 walks onto the Lamp plate PC and, from it, puts a level Stun
 *   Arrow into the bat's dip as it crosses the gallery's seam (fire 132–
 *   143): the bat drops through the seam into the live water and fizzes
 *   out for good. It stays on PC: the exit portal only opens while PC is
 *   held (lamp LC burns from then on).
 * - Echo 2 waits 1.5 s, hops echo 1, walks the gallery and the low
 *   corridor, and waits by the beat laser LZ for its dark beat. As an echo
 *   it freezes in the static FX 60 ticks after it entered (436), with 34
 *   ticks of its wait still to play.
 * - You dash through the corridor ahead of it (you're immune to static),
 *   slip LZ in its dark beat, turn at x 1614 and put a Resonance Arrow into
 *   frozen echo 2 at 437–462: it wakes, finishes its wait, crosses LZ in
 *   the next dark beat and holds PX (gate GX opens). Exit at ≈ 9.1 s.
 *
 * Changes from the doc (each found in the build or the cheese hunt):
 * - The stunned bat falls through a 20 px seam (x 1027–1047, carved from
 *   the doc's third pane) into live water at the bottom of the pit. In the
 *   engine a stunned bat lands on whatever is under it (the doc's gallery
 *   has no gap) and flies again 4 s later, or re-forms 4 s after falling
 *   out of the world; either way it was back to ring the bell at tick 600.
 *   Only live water ends a bat for good (`electricWater.ts`). A shot that
 *   misses the seam still knocks it onto the glass for 4 s, so the fuse
 *   only relights (next ring at 600). The bat's bob is phased (264°) so
 *   its dip is over the seam at ≈ 181, on its way to the bell.
 * - Static FX fills the low corridor (x 1180–1430, 250 px; doc 120) and LZ
 *   stands at its east end (x 1445; doc 1320) under a longer slab (to
 *   1460): with the doc's field an echo waited outside it and walked
 *   through in 31 ticks, so it never froze and the beat puzzle vanished. A
 *   walk through 250 px takes 64 ticks, so every echo freezes before LZ.
 * - LZ's brass housing hangs from the top of the world onto the slab, and
 *   GX runs from the top of the world to the floor (doc 200 px): an Echo
 *   Vault onto the slab used to cross over the static and the laser, and
 *   one beside GX cleared it. The slab top is now a dead end.
 * - The exit portal opens only while PC is held. Without it one echo did
 *   both jobs (shot the bat on its way, then froze and held PX) and you
 *   woke it with a point-blank Resonance Arrow: the second echo was never
 *   needed. Now three bodies must be placed at the end (PC, PX, you).
 * - LZ's phase is offset 90 (dark in ticks 350–389, 470–509, …) and PX is
 *   at x 1500 (doc 1460) to fit the corridor's new east end; the doc's
 *   numbers (purify at 506–538) shift with it. Echo 2's wait after it
 *   freezes must stay under ~55 ticks or it re-freezes in FX after waking.
 * - You purify from the far side, not from x 760 (both work, and so does
 *   echo 2 freezing under the lit lamp, which wakes it 30 ticks later).
 * - GX and the housing are iron (Anchor Arrows snap); no gold (vault).
 */
export const STAGE_101: LevelDef = {
  id: 'the-silent-bell',
  dayLabel: 'Lv 101 • Vault • Sanctum',
  title: 'The Silent Bell',
  subtitle: 'What it would mend, mend by hand.',
  bgKey: 'bg-bell-sanctum',
  bgAssetUrl: 'assets/backgrounds/bell-sanctum.jpg',
  width: 1920,
  maxClones: 2,
  vaultUnlock: { region: 5, goldFragments: 14 },
  parAttempts: 3,
  parTimeMs: 13000,
  parMoves: 22,
  echoVault: true,
  corruption: true,
  quiver: { stun: 1, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(80, 420),
  platforms: [
    block('sb-left', 25, 420, 735),
    // The glass gallery over the pit, with the seam at x 1027–1047.
    pane('sb-g1', 760, 133),
    pane('sb-g2', 893, 134),
    pane('sb-g3', 1047, 113),
    block('sb-right', 1160, 420, 735),
    // The low corridor's slab (60 px of headroom) and LZ's housing.
    block('sb-ceiling', 1180, 300, 280, 60),
    {
      id: 'sb-housing',
      x: 1433,
      y: 0,
      width: 24,
      height: 300,
      style: 'stone',
      material: 'metal',
    },
    {
      id: 'sb-gx',
      x: 1700,
      y: 0,
      width: 40,
      height: 420,
      style: 'bridge',
      controlledBySwitchId: 'sb-px',
      behavior: 'retract',
      skin: 'portcullis',
      material: 'metal',
    },
  ],
  switches: [
    {
      id: 'sb-pc',
      x: 560,
      y: 420,
      width: 80,
      color: 'cyan',
      label: 'Lamp',
      wirePoints: [],
    },
    {
      id: 'sb-px',
      x: 1500,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Exit',
      wirePoints: [
        { x: 1540, y: 430 },
        { x: 1720, y: 430 },
      ],
    },
  ],
  lasers: [
    {
      id: 'sb-lz',
      x1: 1445,
      y1: 360,
      x2: 1445,
      y2: 420,
      controlledBySwitchIds: [],
      pulse: { onTicks: 80, offTicks: 40, offsetTicks: 90 },
    },
  ],
  bells: [sanctumBell('silent', 960, 300, { size: 'large', failOnRing: true })],
  bats: [
    {
      id: 'bat-s',
      minX: 1000,
      maxX: 1400,
      y: 370,
      startX: 1400,
      dir: -1,
      phaseDeg: 264,
    },
  ],
  riftFields: [
    {
      id: 'sb-fx',
      rect: { x: 1180, y: 360, w: 250, h: 60 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1186, y: 400 },
      nodeCoverable: false,
    },
  ],
  lamps: [
    coneLamp({
      id: 'sb-lc',
      x: 1240,
      y: 360,
      halfWidthAtFloor: 70,
      floorY: 420,
      switchId: 'sb-pc',
    }),
  ],
  water: [
    {
      id: 'sb-pit',
      x: 760,
      y: 470,
      width: 400,
      height: 70,
      lethal: 'electric',
    },
  ],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 1800,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['sb-pc'],
    requiresKey: false,
  },
  hints: [
    'The Silent Bell must never ring: no arrow, chain, jump or bat may touch it. Cross the gallery at a walk.',
    'Shoot the bat level as it dips over the gallery’s seam: it drops into the live water. Anywhere else it’s back in 4 s.',
    'Every echo freezes in the static. Woken, it plays the rest of its wait, so wake it a wait before the laser’s dark beat.',
    'The portal opens only while the cyan plate is held. It lights the lamp too.',
  ],
};

export const STAGE_101_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel:
        'Shoots the bat into the seam from the Lamp plate; stays on it',
      actions: [
        { kind: 'runTo', x: 586 },
        { kind: 'face', dir: 1 },
        { kind: 'waitUntil', tick: 136 },
        { kind: 'fire' },
      ],
    },
    {
      roleLabel:
        'Freezes in the static by the laser; woken, holds the Exit plate',
      actions: [
        { kind: 'wait', ticks: 90 },
        { kind: 'runTo', x: 520 },
        { kind: 'jumpTo', x: 680 },
        { kind: 'runTo', x: 1411 },
        { kind: 'waitForLaser', laserId: 'sb-lz', on: false, maxTicks: 200 },
        { kind: 'runTo', x: 1540 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 500 },
    { kind: 'jumpTo', x: 660 },
    { kind: 'runTo', x: 1405 },
    { kind: 'waitForLaser', laserId: 'sb-lz', on: false, maxTicks: 200 },
    { kind: 'runTo', x: 1620 },
    { kind: 'face', dir: -1 },
    // Echo 2 freezes at 436; the arrow wakes it at ≈ 447 (window 437–462).
    { kind: 'waitUntil', tick: 425 },
    { kind: 'fire', arrow: 'resonance' },
    { kind: 'waitForSwitch', switchId: 'sb-px', maxTicks: 200 },
    { kind: 'runTo', x: 1834, maxTicks: 300 },
  ],
};
