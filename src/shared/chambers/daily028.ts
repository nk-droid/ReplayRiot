import type { LevelDef, PlatformDef, SwitchDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { gearHound } from '../hounds';
import { block, ledge, spawnOn } from './build';

/** A bridge or door switched by a plate. */
const bridge = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  switchId: string,
  behavior: 'extend' | 'retract'
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height,
  style: 'bridge',
  controlledBySwitchId: switchId,
  behavior,
});

/** A plate-pit pin: only the wooden crate seated in the cup weighs it. */
const pinPlate = (
  id: string,
  x: number,
  label: string,
  wirePoints: SwitchDef['wirePoints']
): SwitchDef => ({
  id,
  x,
  y: 460,
  width: 40,
  color: 'amber',
  label,
  blocksOnly: true,
  enemyWeight: 'none',
  wirePoints,
});

/**
 * Daily 28 · Hunting Grounds (plans/daily/challenges/daily_028.md), Week 4
 * day 7, the Hunting Season capstone: a food chain in two beacon segments.
 * Every creature, used, hands you the next one; none is fought.
 *
 * The Warren (segment 1):
 * - Echo 1 drops through the shelf's hole onto perch P1 and stands: hound
 *   H1 sees it from 232 px, charges 300 px, smashes pin A in its cup and
 *   falls into gutter 1. Bridge br-a appears. The decoy stays in the pen.
 * - Echo 2 crosses br-a, hooks the tick mite as it walks off over p-m,
 *   reels it in short and ties it at post TM: the tethered mite holds p-m
 *   (6 s until it chews free) and bridge BM spans chasm C1. Echo 2 crosses,
 *   drops under the kennel wall, stuns the chime bat at L's foot and stands
 *   on it: bat (20) plus echo (38) is the step to ledge L.
 * - You trail echo 2 over br-a and BM (hop the tethered mite), climb the
 *   stack onto L, stun sentinel S as it crosses p-s (it sleeps on its plate
 *   2 s), walk through it and the open gate GS to Beacon B1.
 * The Keep (segment 2):
 * - Echo 1 walks out from under the baffle into the bolt turret's sight,
 *   stuns it with a 45° arrow inside its 1 s aim-hold, throws its hook 45°
 *   into the tail ring on T's bracket, walks to PT2 and ties: locked on the
 *   PT2 line, T fires up through bullseye TB every 2.5 s for good.
 * - Echo 2 hooks the iron rook's back ring from brace BR as it walks east
 *   and reels; you add the second chain and it topples onto HP: bridge BC
 *   spans chasm C2 for 5 s.
 * - You hop the rook's block, cross BC and jump onto nub K. Hound H2 sees
 *   you, charges under the nub, smashes exit pin X (the door opens) and runs
 *   off into C2 when BC drops. Walk out with TB lit.
 *
 * Changes from the doc (each keeps an echo needed, alive, or a route fair):
 * - Echo 1 only baits H1 (doc: it then leashes the mite): P1 is 140 px
 *   under br-a and nothing lifts you out of the pen, so echo 2 leashes.
 * - No echo is fed to S (doc: echo 2 walks into it): eaten is dead. You stun
 *   S over p-s instead (a sleeping sentinel weighs its plate). p-s and p-m
 *   are tether plates (only a restrained beast weighs them: a body standing
 *   there would hold GS or BM by itself); HP, p-a and p-x are block plates
 *   (only the lying rook or a seated pin weighs them).
 * - Echo 2 is the step on the bat and L sits at y 278 (doc: everyone climbs
 *   from the bat, 20 + 100 ≥ 120). A jump reaches 114 px with the landing
 *   snap, so the doc's L was a plain jump from the bat. From the bat alone
 *   or an echo on the floor you fall 28 / 10 px short; on echo-on-bat you
 *   clear it by 10. The kennel wall hangs between C1's landing and the bat
 *   room: in the doc's layout L was a jump down from the landing.
 * - C1 and C2 are 280 px (doc 200 and 240): a running jump carries 251 px
 *   (267 off an echo's head). Screen 2 is re-laid west to fit; the mite
 *   ledge (980–1200) ends at a 20 px crack where the mite turns, and p-m is
 *   56 px wide (doc 40) centred on TM: a reeled mite stops 30 px from your
 *   hand, so the shortest leash is 30 px.
 * - T uses daily 24's bracket turret (`tailRing` + `freeSwivel`, D024's
 *   fields: the ring stays put while T aims or droops, and a tie locks at
 *   any angle). PT1 is at 1990, PT2 at 2100 and TB at (2254, 112) (doc
 *   2000 / 2060 / (2270, 122)): with the doc's numbers the PT1 line clipped
 *   TB's 40 px board too, so both posts lit it.
 * - Pins A and X are daily 22's bolted crates (CUP_API); a bolted crate is
 *   a Fixed chain point, so a hook thrown at X while falling into C2 made a
 *   swing out onto the exit platform (no rook needed). A beam laced across
 *   C2 just under BC stops that; nothing on the intended route goes there.
 * - H1 spawns at x 140 (doc 500) so the strike comes as echo 1 lands; the
 *   rook patrols 2500–2696 (doc: unbounded, it walked back and slammed echo
 *   1 at PT2); the baffle is at 1960–2000, the exit at 3720.
 */
export const DAILY_028: LevelDef = {
  id: 'daily-028-hunting-grounds',
  dayLabel: 'Daily 87 • Hunting Season',
  title: 'Hunting Grounds',
  subtitle: 'Nothing here is fought. Everything here is used.',
  bgKey: 'bg-moonlit-rooftops',
  bgAssetUrl: 'assets/backgrounds/moonlit-rooftops.jpg',
  width: 3840,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 52000,
  parMoves: 70,
  echoVault: false,
  quiver: { stun: 4, resonance: 2 },
  chain: { tier: 2, ratchet: true, showArc: true },
  spawn: spawnOn(80, 240),
  segments: [
    {
      id: 'warren',
      title: 'The Warren',
      spawn: spawnOn(80, 240),
      maxClones: 2,
      beacon: { x: 1912, y: 278 },
    },
    {
      id: 'keep',
      title: 'The Keep',
      spawn: spawnOn(1898, 278),
      maxClones: 2,
    },
  ],
  platforms: [
    block('wall-w', 0, 0, 40),
    // Screen 1, the Hound Pen: the shelf, the pen, pin A's cup, gutter 1.
    block('shelf', 40, 240, 440, 20),
    block('pen', 40, 440, 560),
    ledge('p1', 560, 380, 80),
    block('cup-a', 600, 460, 40),
    block('lip-a', 640, 440, 20),
    block('gutter-1', 660, 520, 120),
    bridge('br-a', 600, 240, 240, 20, 'p-a', 'retract'),
    // Screen 2: the high floor, the crack where the mite turns, its ledge,
    // chasm C1 and bridge BM, the landing.
    block('high', 780, 240, 180),
    block('tick-ledge', 980, 240, 220),
    bridge('bm', 1200, 240, 280, 20, 'p-m', 'extend'),
    block('landing', 1480, 240, 40),
    block('low', 1520, 440, 240),
    // The kennel wall: you drop from the landing and duck under it into the
    // bat room. L and the sentinel's walk are 162 px up.
    block('kennel-wall', 1560, 0, 20, 360),
    ledge('l-perch', 1700, 278, 60),
    block('walk', 1760, 278, 160),
    block('lintel-gs', 1876, 0, 20, 160),
    bridge('gs', 1876, 160, 20, 118, 'p-s', 'retract'),
    // Screen 3, the Keep. The turret hangs from a ceiling stub.
    block('keep', 1920, 440, 800),
    block('baffle', 1960, 0, 40, 400),
    block('turret-stub', 2192, 0, 16, 204),
    bridge('bc', 2720, 440, 280, 20, 'hp', 'extend'),
    // Screen 4: the exit platform, pin X's cup, the exit door.
    block('exit-w', 3000, 440, 40),
    block('cup-x', 3040, 460, 40),
    block('exit-e', 3080, 440, 720),
    ledge('nub-k', 3000, 380, 40),
    block('lintel-ex', 3640, 0, 20, 300),
    // The exit door stands while pin X does.
    bridge('ex-door', 3640, 300, 20, 140, 'p-x', 'extend'),
    block('wall-e', 3800, 0, 40),
  ],
  switches: [
    pinPlate('p-a', 600, 'Pin A', [
      { x: 620, y: 460 },
      { x: 620, y: 300 },
      { x: 720, y: 300 },
      { x: 720, y: 260 },
    ]),
    {
      id: 'p-m',
      x: 1062,
      y: 240,
      width: 56,
      color: 'cyan',
      label: 'Mite plate',
      tetherPlate: true,
      enemyWeight: 'restrained',
      wirePoints: [
        { x: 1090, y: 240 },
        { x: 1090, y: 280 },
        { x: 1200, y: 280 },
      ],
    },
    {
      id: 'p-s',
      x: 1816,
      y: 278,
      width: 40,
      color: 'amber',
      label: 'Sentinel plate',
      tetherPlate: true,
      wirePoints: [
        { x: 1836, y: 278 },
        { x: 1836, y: 150 },
        { x: 1886, y: 150 },
      ],
    },
    {
      id: 'hp',
      x: 2600,
      y: 440,
      width: 120,
      color: 'magenta',
      label: 'Heavy plate',
      weight: 2,
      blocksOnly: true,
      wirePoints: [
        { x: 2660, y: 440 },
        { x: 2660, y: 470 },
        { x: 2730, y: 470 },
      ],
    },
    pinPlate('p-x', 3040, 'Pin X', [
      { x: 3060, y: 460 },
      { x: 3060, y: 290 },
      { x: 3650, y: 290 },
    ]),
  ],
  lasers: [
    // A beam laced across chasm C2 just under BC: nobody hangs from bolted
    // pin X (a Fixed chain point) and swings out of the chasm onto the exit
    // platform without the rook's bridge.
    {
      id: 'c2-beam',
      x1: 2720,
      y1: 462,
      x2: 3000,
      y2: 462,
      controlledBySwitchIds: [],
    },
  ],
  spikes: [],
  crates: [
    // The pins: bolted wooden crates seated in their cups (daily 22's
    // recipe): only a hound's charge breaks them.
    { id: 'pin-a', x: 600, y: 420, size: 40, fixed: true },
    { id: 'pin-x', x: 3040, y: 420, size: 40, fixed: true },
  ],
  sentinels: [
    gearHound({ id: 'h1', x: 140, y: 440, minX: 80, maxX: 560, dir: -1 }),
    {
      id: 's',
      x: 1820,
      y: 256,
      minX: 1790,
      maxX: 1850,
      speed: 90,
      radius: 22,
    },
    gearHound({ id: 'h2', x: 3300, y: 440, minX: 3120, maxX: 3400, dir: 1 }),
  ],
  mites: [{ id: 'm', x: 1038, y: 240, dir: -1 }],
  bats: [
    {
      id: 'bt',
      minX: 1600,
      maxX: 1690,
      y: 345,
      startX: 1678,
      dir: 1,
      phaseDeg: 156,
    },
  ],
  posts: [
    { id: 'tm', x: 1090, y: 240 },
    { id: 'pt1', x: 1990, y: 440 },
    { id: 'pt2', x: 2100, y: 440 },
  ],
  braces: [{ id: 'br', x: 2320, y: 440, width: 80 }],
  turrets: [
    {
      id: 't',
      x: 2200,
      y: 220,
      mount: 'ceiling',
      tailRing: { x: 2196, y: 226 },
      freeSwivel: true,
    },
  ],
  targets: [{ id: 'tb', x: 2254, y: 112, ticks: 240 }],
  rooks: [{ id: 'r', x: 2500, y: 440, dir: 1, minX: 2500, maxX: 2696 }],
  key: null,
  exit: {
    x: 3720,
    y: 440,
    width: 68,
    height: 86,
    requiredSwitchIds: ['tb'],
    requiresKey: false,
  },
  hints: [
    'A still decoy on the perch bowls the hound through the first pin. Tie the mite short on its plate, then stack: an echo on the stunned bat is your step.',
    'Stun the turret inside its aim, hook the ring on its bracket and tie it where the line runs on through the bullseye.',
    'Two chains reeling from behind topple the rook. Bait the last hound from the nub.',
  ],
};

export const DAILY_028_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Decoy on the perch: the hound smashes pin A',
          actions: [
            { kind: 'runTo', x: 470 },
            { kind: 'runTo', x: 620, maxTicks: 60 },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'Leashes the mite, stuns the bat, stands on it',
          actions: [
            { kind: 'runTo', x: 470 },
            { kind: 'waitForHound', id: 'h1', mode: 'charge', maxTicks: 600 },
            { kind: 'wait', ticks: 40 },
            { kind: 'jumpTo', x: 660 },
            { kind: 'runTo', x: 1090 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForMite', id: 'm', x: 1130, dir: 1, maxTicks: 400 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 12 },
            { kind: 'chain', action: 'tie' },
            { kind: 'jumpTo', x: 1180 },
            { kind: 'runTo', x: 1500 },
            { kind: 'runTo', x: 1610 },
            { kind: 'face', dir: 1 },
            {
              kind: 'waitForBat',
              id: 'bt',
              minX: 1634,
              maxX: 1640,
              dir: 1,
              maxTicks: 200,
            },
            { kind: 'fire', up: true },
            { kind: 'runTo', x: 1650 },
            { kind: 'waitForBat', id: 'bt', minY: 428, maxTicks: 60 },
            { kind: 'jumpTo', x: 1684, holdJumpTicks: 4 },
            { kind: 'wait', ticks: 30 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 470 },
        { kind: 'waitForHound', id: 'h1', mode: 'charge', maxTicks: 600 },
        { kind: 'wait', ticks: 40 },
        { kind: 'jumpTo', x: 660 },
        { kind: 'runTo', x: 940 },
        { kind: 'waitForSwitch', switchId: 'p-m', maxTicks: 300 },
        { kind: 'runTo', x: 1080 },
        { kind: 'jumpTo', x: 1170 },
        { kind: 'runTo', x: 1500 },
        { kind: 'runTo', x: 1600 },
        { kind: 'waitForBat', id: 'bt', minY: 428, maxTicks: 200 },
        { kind: 'wait', ticks: 20 },
        { kind: 'jumpTo', x: 1684 },
        { kind: 'jumpTo', x: 1726 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForSentinel', sentinelId: 's', x: 1800, dir: 1 },
        { kind: 'fire' },
        { kind: 'waitForSwitch', switchId: 'p-s', maxTicks: 60 },
        { kind: 'runTo', x: 1912 },
        { kind: 'wait', ticks: 5 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Stuns the turret, hooks its tail ring, ties it at PT2',
          actions: [
            { kind: 'runTo', x: 2000 },
            { kind: 'face', dir: 1 },
            { kind: 'fire', up: true },
            { kind: 'chain', action: 'fire', up: true },
            { kind: 'runTo', x: 2100 },
            { kind: 'chain', action: 'tie' },
            { kind: 'wait', ticks: 10 },
          ],
        },
        {
          roleLabel: 'First chain on the rook, braced',
          actions: [
            { kind: 'runTo', x: 2370 },
            { kind: 'face', dir: 1 },
            { kind: 'waitForRook', id: 'r', x: 2640, dir: 1, maxTicks: 600 },
            { kind: 'chain', action: 'fire' },
            { kind: 'chain', action: 'reel', ticks: 40 },
            { kind: 'chain', action: 'release' },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 2470 },
        { kind: 'face', dir: 1 },
        { kind: 'waitForRook', id: 'r', parked: true, maxTicks: 600 },
        { kind: 'chain', action: 'fire' },
        { kind: 'chain', action: 'reel', ticks: 24 },
        { kind: 'chain', action: 'release' },
        { kind: 'waitForRook', id: 'r', mode: 'down', maxTicks: 60 },
        { kind: 'runTo', x: 2580 },
        { kind: 'jumpTo', x: 2730 },
        { kind: 'runTo', x: 2985 },
        { kind: 'jumpTo', x: 3020 },
        {
          kind: 'waitForSentinel',
          sentinelId: 'h2',
          gone: true,
          maxTicks: 600,
        },
        { kind: 'runTo', x: 3720 },
        { kind: 'wait', ticks: 5 },
      ],
    },
  ],
};
