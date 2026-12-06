import { driftingRiftField, type RiftZoneDef } from '../corruption';
import { fixedLamp } from '../eclipse';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { spawnOn } from './build';

/** Gilded iron: Anchor Arrows snap on it. */
const iron = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'stone',
  material: 'metal',
});

/** The Mirror Stacks fold about this x. */
const SEAM = 2400;

/** One step of the stacks' stairs: now glass (west) or echo glass (east). */
const step = (
  id: string,
  x: number,
  y: number,
  solidFor: 'runner' | 'echoes'
): PlatformDef => ({
  id,
  x,
  y,
  width: 80,
  height: 12,
  style: 'ledge',
  solidFor,
});

/** The west stair (you), and its echo-glass reflection (echoes only). */
const STAIRS: PlatformDef[] = [1, 2, 3, 4, 5].flatMap((k) => {
  const x = 2260 - 80 * (k - 1);
  const y = 920 - 80 * (k - 1);
  return [
    step(`NS${k}`, x, y, 'runner'),
    step(`ES${k}`, 2 * SEAM - x - 80, y, 'echoes'),
  ];
});

/** Grey or amber static with its node behind a grille. */
const staticField = (
  id: string,
  strain: RiftZoneDef['strain'],
  x: number,
  y: number,
  w: number,
  h: number
): RiftZoneDef => ({
  id,
  rect: { x, y, w, h },
  strain,
  mode: 'static',
  nodeAt: { x: x + w / 2, y: y + h },
  nodeCoverable: false,
  nodeShielded: true,
});

/**
 * Vault 147 · The Sovereign's Archive (plans/campaign/stages/stage_147.md),
 * a vault behind 14 Eclipse Crown gold fragments (`vaultUnlock`; vaults
 * hide no gold of their own). 3 × 2 screens, three segments, two beacons;
 * the eclipse (480 / 180: dark 300–479 of each segment) runs throughout.
 *
 * Segment 1, the Ledger (bottom row, west → east):
 * - Echo 1, recorded first: walks onto HP-A's grey west end (gf-A) while
 *   the rook R-A is out east and stalls there at 3.4 s. Stone: a plate
 *   body, a wall the rook now turns at (its patrol ends at x 968, clear of
 *   the plinth) and the stone that halts and smothers the crimson wake
 *   dw-A's carriage.
 * - Echo 2: hops onto the brace plinth (br-A, plate PB-A) and, braced,
 *   hooks the rook's back ring as it walks east past x 990 (5.7 s).
 * - You: hook it from the plinth too; two reels topple it at 6.3 s onto
 *   HP-A (block x 960–1040): rook 2 + stalled echo 1 = 3. G-A rises while
 *   HP-A is held **and** echo 2 stays on PB-A; walk through to B1.
 *
 * Segment 2, the Mirror Stacks (east column, bottom):
 * - Echo 1: hops onto the low echo-glass shelf and plate PK (1.2 s): the
 *   reading lamp lamp-S goes dark for good (`offWhileHeld`).
 * - Echo 2: stands in the Mirror seam ms-B 1 s (mirrored at 3.0 s), then
 *   plays your rehearsal up the amber stair NS1–NS5 onto PL-B as the
 *   reflected climb up the cyan stair ES1–ES5 onto PR-B: hatch H-B opens
 *   at 6.0 s.
 * - You: climb the amber stair, Anchor 45° from NS5 through the hatch into
 *   the stone outcrop ao-B, haul up, hop the open hatch to B2 (9.7 s).
 *
 * Segment 3, the Clock of Clocks (top row, east → west):
 * - Everyone leaves B2 at once and passes the archive pendulum PD-C.
 * - You: a 45° arrow from x 1557 cuts the rope: the stone block drops on
 *   the crimson band's node (cf-C smothered at 3.3 s). Hop the block.
 * - Echo 1: on the winch brace, hooks a rim ring at the wheel's bottom and
 *   ties it to W (gear held, 5.2 s), walks through the dead band onto
 *   PW-C: the winch line counts 4.
 * - Echo 2: from x 790, just outside the Loop static, throws west at P-A,
 *   turns and binds the same ring (6.3 s): 4 + 2 = 6, GG halts at 6.8 s.
 * - You: wait east of the archive door AD (it guards the pit's lip and
 *   R-x's hook line), step to the lip as it lifts, hook R-x at 45°, swing
 *   over the sand, and reach the exit while the gear is still halted.
 *
 * Reference run 648 + 582 + 520 ticks = 29.2 s (par 70 s). Longest still
 * stretch: segment 1 you 2.0 s (start), echo 2 2.0 s (start; 1.75 s on the
 * plinth); segment 2 you 1.2 s (on NS5 for the hatch), echo 2 0.8 s (the
 * seam); segment 3 you 0.4 s, echo 2 0.85 s (waiting to bind), echo 1
 * 0.3 s. No echo dies; stalls and the mirror are the only corruption.
 *
 * Rules used (all already in the engine, no new code): a rook turns at a
 * stalled echo (stall bodies are in its wall check); `offWhileHeld` is the
 * doc's `switchMode: 'offWhileHeld'`; `controlledBySwitchIds` for G-A; a
 * drive gear publishes its id while halted (AD, the exit). AD, G-A and H-B
 * are bridges, so the client draws them opening and closing.
 *
 * Changes from the doc:
 * - The brace is a 40 px plinth (top y 960) and the rook's ring is at
 *   y 941: a level hook from the floor bites the stalled echo first (a
 *   hook bites any older echo), so the reelers throw from the plinth over
 *   its head.
 * - G-A needs PB-A as well as HP-A (`controlledBySwitchIds`). Otherwise
 *   one echo did it all: reel with you, then walk into gf-A and stall
 *   after the topple. Now the reeler must stay on the brace.
 * - The Mirror seam pulses (on 0–239 of each 480: the first four seconds
 *   of each light) and the lamp floods the stacks from (2400, 500)
 *   (straight down, 70° either side, 620 px). The doc's alternative (one
 *   echo climbing in the dark, no PK) made echo 1 optional: now a lone
 *   mirrored echo is purified 30 lit ticks later wherever it can walk,
 *   and the seam sleeps through the dark. PK sits on a low echo-glass
 *   shelf by B1 (an echo hops onto it; the doc's high shelf by PR-B is
 *   unreachable under this lamp).
 * - The hatch is over the amber stair's top (x 2060–2160) and ao-B at
 *   (2226–2266, 300–340): the doc's hatch over PR-B is 640 px from NS5,
 *   not a 45° shot. B2 is at x 2000 (doc 2160), west of the hatch.
 * - The gear turns counterclockwise (−30°/s; stage 132's finding) with its
 *   bottom ring at hand height (centre y 281, doc 240), and the bind runs
 *   from P-A, made from outside the Loop static (as in 132): the doc's
 *   P-B bind is slack on either rotation (P-B is kept at 1380 as the
 *   wrong post). Echo 1 ties W and treads PW-C; echo 2 binds.
 * - The treadle's wake is a static crimson band (x 1060–1275) whose node
 *   the dropped block smothers, and PW-C is 20 px wide at its east end:
 *   any holder walks 40+ ticks of band, so without the block it turns
 *   feral before (or just after) the halt. With the doc's drifting rail a
 *   holder raced the carriage and the rope shot was optional. The block
 *   is stone (unpushable, so it can't become a step into the pit).
 * - AD stands on the pit's east lip (x 580) instead of x 200, and the
 *   exit needs GG halted: the swing starts only after the halt and the
 *   halt must still hold at the exit. Before, you swung early and waited
 *   at a closed AD. The pit is time-sand (x 280–580, the doc's 340 px is
 *   300 here, still past any running jump) and the far floor is 60 px
 *   lower (y 520): an arc hooked at floor height can't clear a lip at
 *   its own height. R-x is at (383, 241), 45° from the lip.
 * - The pendulum runs at phase 4 (doc 0) and the gear at startDeg 65, so
 *   everyone leaves B2 at once and crosses the band in the first light.
 * - Left out (vault rewards/dressing): the visitors' ledger and its name
 *   entry, the ledger mural, hourglass shelves, the first-clear Spirit Ink
 *   and silver map fragment.
 */
export const STAGE_147: LevelDef = {
  id: 'throne-sovereigns-archive',
  dayLabel: 'Lv 147 • Vault • Sovereign Throne',
  title: "The Sovereign's Archive",
  subtitle: 'Three locks. The order you record in is the key.',
  bgKey: 'bg-sovereign-throne',
  bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
  width: 2880,
  height: 1080,
  maxClones: 2,
  vaultUnlock: { region: 7, goldFragments: 14 },
  parAttempts: 12,
  parTimeMs: 70000,
  parMoves: 130,
  echoVault: true,
  corruption: true,
  eclipse: { period: 480, darkTicks: 180, phaseOffset: 0 },
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(380, 1000),
  segments: [
    {
      id: 'the-ledger',
      title: 'The Ledger',
      spawn: spawnOn(380, 1000),
      maxClones: 2,
      beacon: { x: 1860, y: 1000 },
    },
    {
      id: 'the-mirror-stacks',
      title: 'The Mirror Stacks',
      spawn: spawnOn(1846, 1000),
      maxClones: 2,
      beacon: { x: 2000, y: 460 },
    },
    {
      id: 'the-clock-of-clocks',
      title: 'The Clock of Clocks',
      spawn: spawnOn(1986, 460),
      maxClones: 2,
    },
  ],
  platforms: [
    iron('sa-wall-w', 0, 0, 25, 1080),
    iron('sa-wall-e', 2860, 0, 20, 1080),
    iron('sa-ceiling', 25, 0, 2835, 40),
    // The Clock (top row): the floor west of the sand pit, the floor east
    // of it, and the sand pit's box hanging into the hall below.
    iron('sa-top-w', 25, 520, 255, 20),
    iron('sa-top-e', 580, 460, 1340, 80),
    iron('sa-pit-wall-w', 270, 540, 10, 60),
    iron('sa-pit-wall-e', 580, 540, 10, 60),
    iron('sa-pit-floor', 270, 600, 320, 20),
    {
      id: 'AD',
      x: 580,
      y: 40,
      width: 20,
      height: 420,
      style: 'bridge',
      skin: 'portcullis',
      material: 'metal',
      controlledBySwitchId: 'GG',
      behavior: 'retract',
    },
    // The Ledger (bottom row) and the stacks share one floor.
    iron('sa-floor', 25, 1000, 2835, 80),
    iron('sa-plinth', 760, 960, 80, 40),
    {
      id: 'G-A',
      x: 1380,
      y: 540,
      width: 20,
      height: 460,
      style: 'bridge',
      skin: 'portcullis',
      material: 'metal',
      controlledBySwitchId: 'HP-A',
      controlledBySwitchIds: ['HP-A', 'PB-A'],
      behavior: 'retract',
    },
    // The Mirror Stacks: the reading-room ceiling with its hatch, the
    // stone outcrop over it, the two stairs and the lamp plate's shelf.
    iron('sa-slab-w', 1920, 460, 140, 20),
    iron('sa-slab-e', 2160, 460, 700, 20),
    {
      id: 'H-B',
      x: 2060,
      y: 460,
      width: 100,
      height: 20,
      style: 'bridge',
      material: 'metal',
      controlledBySwitchId: 'PR-B',
      behavior: 'retract',
    },
    { id: 'ao-B', x: 2226, y: 300, width: 40, height: 40, style: 'stone' },
    ...STAIRS,
    {
      id: 'PK-shelf',
      x: 2040,
      y: 960,
      width: 80,
      height: 12,
      style: 'ledge',
      solidFor: 'echoes',
    },
  ],
  switches: [
    {
      id: 'HP-A',
      x: 900,
      y: 1000,
      width: 200,
      color: 'magenta',
      label: 'Ledger',
      weight: 3,
      wirePoints: [
        { x: 1100, y: 1008 },
        { x: 1390, y: 1008 },
        { x: 1390, y: 1000 },
      ],
    },
    {
      id: 'PB-A',
      x: 760,
      y: 960,
      width: 80,
      color: 'amber',
      label: 'Brace',
      wirePoints: [
        { x: 800, y: 968 },
        { x: 800, y: 1012 },
        { x: 1390, y: 1012 },
        { x: 1390, y: 1000 },
      ],
    },
    {
      id: 'PR-B',
      x: 2790,
      y: 600,
      width: 60,
      color: 'cyan',
      label: 'Hatch',
      wirePoints: [
        { x: 2820, y: 600 },
        { x: 2820, y: 490 },
        { x: 2110, y: 490 },
        { x: 2110, y: 480 },
      ],
    },
    {
      id: 'PL-B',
      x: 1950,
      y: 600,
      width: 60,
      color: 'amber',
      label: 'Reflection',
      wirePoints: [],
    },
    {
      id: 'PK',
      x: 2050,
      y: 960,
      width: 60,
      color: 'cyan',
      label: 'Lamp',
      wirePoints: [
        { x: 2080, y: 960 },
        { x: 2080, y: 500 },
        { x: 2400, y: 500 },
      ],
    },
    {
      id: 'PW-C',
      x: 1240,
      y: 460,
      width: 20,
      color: 'amber',
      label: 'Winch',
      wirePoints: [
        { x: 1250, y: 468 },
        { x: 840, y: 468 },
        { x: 840, y: 460 },
      ],
    },
  ],
  braces: [
    { id: 'br-A', x: 760, y: 960, width: 80 },
    { id: 'br-W', x: 800, y: 460, width: 80 },
  ],
  rooks: [
    {
      id: 'R-A',
      x: 1200,
      y: 1000,
      dir: 1,
      speed: 60,
      minX: 860,
      maxX: 1240,
      ringY: 941,
    },
  ],
  driveGears: [
    {
      id: 'GG',
      center: { x: 1000, y: 281 },
      radius: 160,
      degPerSec: -30,
      strain: 6,
      rimRings: [0, 90, 180, 270],
      startDeg: 65,
      controls: ['AD'],
    },
  ],
  winches: [{ id: 'W', x: 840, y: 460, plateId: 'PW-C' }],
  posts: [
    { id: 'P-A', x: 720, y: 460 },
    { id: 'P-B', x: 1380, y: 460 },
  ],
  rings: [{ id: 'R-x', x: 383, y: 241 }],
  pendulums: [
    {
      id: 'PD-C',
      pivot: { x: 1780, y: 140 },
      length: 260,
      amplitude: 45,
      period: 240,
      phase: 4,
    },
  ],
  water: [
    {
      id: 'sand-C',
      x: 280,
      y: 560,
      width: 300,
      height: 40,
      lethal: 'timesand',
    },
  ],
  riftFields: [
    staticField('gf-A', 'stall', 900, 880, 60, 120),
    driftingRiftField({
      id: 'dw-A',
      size: { w: 120, h: 140 },
      strain: 'feral',
      rail: {
        from: { x: 820, y: 1000 },
        to: { x: 1180, y: 1000 },
        speed: 100,
        mode: 'pingpong',
        dwellTicks: 30,
        startAt: 'from',
      },
    }),
    {
      ...staticField('ms-B', 'mirror', 2340, 820, 120, 180),
      mode: 'pulse',
      pulse: { onTicks: 240, offTicks: 240 },
    },
    staticField('lp-C', 'loop', 660, 340, 120, 120),
    {
      id: 'cf-C',
      rect: { x: 1060, y: 320, w: 215, h: 140 },
      strain: 'feral',
      mode: 'static',
      nodeAt: { x: 1310, y: 452 },
      nodeCoverable: true,
      nodeShielded: true,
    },
  ],
  lamps: [
    fixedLamp({
      id: 'lamp-S',
      x: SEAM,
      y: 500,
      deg: 90,
      halfAngleDeg: 70,
      lengthPx: 620,
      switchId: 'PK',
      offWhileHeld: true,
    }),
  ],
  lasers: [],
  spikes: [],
  crates: [
    {
      id: 'sc-C',
      x: 1290,
      y: 260,
      size: 40,
      hangFrom: { x: 1310, y: 120 },
      material: 'stone',
    },
  ],
  sentinels: [],
  key: null,
  exit: {
    x: 80,
    y: 520,
    width: 68,
    height: 86,
    requiredSwitchIds: ['GG'],
    requiresKey: false,
  },
  hints: [
    'Record the still body first: grey on the Ledger, it turns the rook and stops the wake. Then two chains from the plinth topple the rook as it walks away, and your reeler keeps the brace while you pass.',
    'The lamp undoes any mirror, and the seam mirrors only in the early light. Hold the lamp plate first, then rehearse the climb on the amber stair.',
    'Drop the block on the crimson band before anyone treads the winch. A winch line and a bind make six: bind at range, never inside the amber static, and keep your own chain for the ring.',
  ],
};

export const STAGE_147_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Stalls on the Ledger: a plate body, a wall, a shield',
          actions: [
            { kind: 'runTo', x: 740 },
            { kind: 'jumpTo', x: 870 },
            { kind: 'runTo', x: 930 },
          ],
        },
        {
          roleLabel: 'Braced on the plinth: the first chain on the rook',
          actions: [
            { kind: 'wait', ticks: 120 },
            { kind: 'runTo', x: 740 },
            { kind: 'jumpTo', x: 800, holdJumpTicks: 6 },
            { kind: 'waitForRook', id: 'R-A', x: 990, dir: 1, maxTicks: 400 },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 60 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 120 },
        { kind: 'runTo', x: 740 },
        { kind: 'jumpTo', x: 810, holdJumpTicks: 6 },
        { kind: 'waitForRook', id: 'R-A', parked: true, maxTicks: 400 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 20 },
        { kind: 'waitForRook', id: 'R-A', mode: 'down', maxTicks: 60 },
        { kind: 'chain', action: 'release' },
        { kind: 'jumpTo', x: 1060 },
        { kind: 'runTo', x: 1860, maxTicks: 400 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Hops onto the lamp plate PK: the lamp goes dark',
          actions: [
            { kind: 'runTo', x: 2040 },
            { kind: 'jumpTo', x: 2080, holdJumpTicks: 6 },
          ],
        },
        {
          roleLabel: 'Mirrored in the seam, climbs the cyan stair to PR-B',
          actions: [
            { kind: 'runTo', x: SEAM },
            { kind: 'wait', ticks: 50 },
            { kind: 'runTo', x: 2360 },
            { kind: 'jumpTo', x: 2300 },
            { kind: 'jumpTo', x: 2220 },
            { kind: 'jumpTo', x: 2140 },
            { kind: 'jumpTo', x: 2060 },
            { kind: 'jumpTo', x: 1980 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 2360 },
        { kind: 'jumpTo', x: 2300 },
        { kind: 'jumpTo', x: 2220 },
        { kind: 'jumpTo', x: 2140 },
        { kind: 'jumpTo', x: 2060 },
        { kind: 'jumpTo', x: 2000 },
        { kind: 'waitForSwitch', switchId: 'PR-B', maxTicks: 400 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', arrow: 'anchor', up: true },
        { kind: 'wait', ticks: 22 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 60 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 2178, maxTicks: 60 },
        { kind: 'jumpTo', x: 2000 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Ties a rim ring to the winch, then treads its plate',
          actions: [
            { kind: 'runTo', x: 850, maxTicks: 600 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForGear', id: 'GG', until: 'ring', deg: 95 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'tie' },
            { kind: 'runTo', x: 1250, maxTicks: 300 },
          ],
        },
        {
          roleLabel: 'Binds the same ring to P-A from outside the Loop static',
          actions: [
            { kind: 'runTo', x: 790, maxTicks: 600 },
            { kind: 'waitForGear', id: 'GG', until: 'stopped', maxTicks: 600 },
            // Echo 1 walks east under the line first: a hook bites it.
            { kind: 'wait', ticks: 50 },
            { kind: 'face', dir: -1 },
            { kind: 'chain', action: 'fire' },
            { kind: 'face', dir: 1 },
            { kind: 'chain', action: 'bind' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 1560, maxTicks: 600 },
        { kind: 'face', dir: -1 },
        { kind: 'fire', up: true },
        // The block lands at 195: hop it once it rests.
        { kind: 'wait', ticks: 18 },
        { kind: 'runTo', x: 1380, maxTicks: 100 },
        { kind: 'jumpTo', x: 1250 },
        { kind: 'runTo', x: 614, maxTicks: 600 },
        { kind: 'waitForGear', id: 'GG', until: 'halted', maxTicks: 600 },
        { kind: 'runTo', x: 583, maxTicks: 60 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 4 },
        { kind: 'waitForChain', until: 'swinging' },
        { kind: 'pump', times: 1, dir: -1 },
        { kind: 'waitForSwing', dir: -1, angleDeg: 30 },
        { kind: 'chain', action: 'release' },
        { kind: 'runTo', x: 80, maxTicks: 300 },
      ],
    },
  ],
};
