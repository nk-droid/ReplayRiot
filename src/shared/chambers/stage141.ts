import type { RiftZoneDef } from '../corruption';
import { fixedLamp } from '../eclipse';
import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Grey Stall static with its node behind a grille (nothing smothers it). */
const stall = (
  id: string,
  x: number,
  y: number,
  w: number,
  h: number
): RiftZoneDef => ({
  id,
  rect: { x, y, w, h },
  strain: 'stall',
  mode: 'static',
  nodeAt: { x: x + w / 2, y },
  nodeCoverable: false,
  nodeShielded: true,
});

/** An iron grate in the top row's hall, up while its plate is held. */
const grate = (id: string, x: number, plate: string): PlatformDef => ({
  id,
  x,
  y: 300,
  width: 20,
  height: 160,
  style: 'bridge',
  controlledBySwitchId: plate,
  behavior: 'retract',
  skin: 'portcullis',
});

/**
 * Vault 141 · The Dark Side (plans/campaign/stages/stage_141.md), a vault
 * (9 gold fragments from the Eclipse Crown). The eclipse is the only clock:
 * light 0–6 s, dark 6–10 s, light 10–16 s… In the dark the static fills an
 * echo's ring twice as fast and the lamps go out.
 *
 * Segment 1, the Umbral Stair (bottom row):
 * - Echo B crosses G1 and G2 in the first light, waits at the lip and hops
 *   into the pit in the dark: C-B freezes it mid-hop, the stair's low step.
 * - Echo A crosses in the light too, leaps over C-B onto echo B's grey head
 *   and jumps again at once: C-A freezes it higher and further out.
 * - You climb B, A and onto the far floor and stand on the lift deck. At
 *   the light both lamps purify their echo 30 ticks in; each finishes its
 *   fall onto the heavy plate HP-lift on the catch ledge (two bodies), and
 *   the lift carries you up to the beacon.
 *
 * Segment 2, the Crawl (top row, from the beacon):
 * - Echo D holds PW (grate GW) while echo C and you pass, then steps east
 *   onto PL: lamp L-C lights over the 300 px band GB.
 * - Echo C walks into GB, freezes after a second, is purified by L-C half a
 *   second later with its ring restarted, walks out of the band and stops
 *   on PX under the cloud cx: a frozen, permanent weight. DX opens.
 * - You walk through the band (immune) and out of the exit.
 *
 * Timing (reference run 13.0 s + 7.1 s = 20.1 s, par 26 s): B hops at
 * 6.0 s and freezes at 6.65 s, A leaps at 6.2 s and freezes at 7.7 s, the
 * stair holds until the release at 10.5 s (you have 2.8 s on it), both land
 * on HP-lift at 10.8 s and the lift tops out at 13.0 s. In segment 2 echo C
 * freezes in GB at 3.7 s, is purified at 4.2 s and reaches PX at 5.4 s;
 * you never wait at DX. Longest stretch without input: you 2.3 s (boarding
 * the deck at 10.3 s and the ride), echo B 1.3 s, echo A 1.5 s, echo D
 * 1.1 s, echo C 0.5 s (stalls aside).
 *
 * Changes from the doc:
 * - The lift rises at 200 px/s (doc 110): its 440 px ride takes 2.2 s, not
 *   4 s, so you never stand idle over ~3 s.
 * - Echo B hops (a short jump, held 5–11 ticks) and echo A leaps (full
 *   jump): C-B is x 1220–1370, y 885–1020 (doc 1240–1400, 860–1000), below
 *   the top of a full jump. With the doc's cloud echo A's whole hop onto
 *   B's head lay in it, so its ring filled on the way and it froze on top
 *   of B. Now A's leap clears the cloud's top, drops onto B's head and
 *   leaves through the top again (its ring peaks at 30 of 60). The stair
 *   is lower than the doc's: B's head ≈ 939, A's ≈ 867 (doc 916 / 832),
 *   and C-A is x 1400–1560, y 760–930: lip → B 61 px up, B → A 72 up,
 *   A → far floor 33 down (≤ 191 px across).
 * - Segment 2's holders: an echo on PW can't follow you through GW (the
 *   grate drops the tick it steps off), so echo D holds PW while echo C
 *   and you pass and then steps onto PL; echo C is the crawler (doc: D on
 *   PL throughout, C on PW then the crawl).
 * - The beacon's plate counts its echoes while the lift it raised stands
 *   at the top (`vault.ts`): a beacon keeps the world, and the raised lift
 *   is the world. Only echoes can hold HP-lift (nobody climbs out of the
 *   catch ledge).
 * - Sealing for the Echo Vault: a wall above GW (y 0–300) and above DX, so
 *   nothing vaults over a grate or onto the hall's roof. The pit's ceiling
 *   and its two walls are iron (no Anchor ring). The shaft's top is a
 *   one-way ledge: you ride up through it and segment 2 starts on it.
 * - Vaults hide no gold fragment. Left out: the moon-rock dressing, the
 *   inverted sky mural, the first-clear Spirit Ink and silver map fragment.
 */
export const STAGE_141: LevelDef = {
  id: 'eclipse-dark-side',
  dayLabel: 'Lv 141 • Vault • Eclipse Gate',
  title: 'The Dark Side',
  subtitle: 'The dark builds the stair. The light lets it fall.',
  bgKey: 'bg-eclipse-gate',
  bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
  width: 1920,
  height: 1080,
  maxClones: 2,
  vaultUnlock: { region: 7, goldFragments: 9 },
  parAttempts: 6,
  parTimeMs: 26000,
  parMoves: 40,
  echoVault: true,
  corruption: true,
  eclipse: { period: 600, darkTicks: 240, phaseOffset: 0 },
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(60, 1000),
  segments: [
    {
      id: 'umbral-stair',
      title: 'The Umbral Stair',
      spawn: spawnOn(60, 1000),
      maxClones: 2,
      beacon: { x: 1820, y: 460 },
      requires: { switchIds: ['HP-lift'] },
    },
    {
      id: 'the-crawl',
      title: 'The Crawl',
      spawn: spawnOn(1806, 460),
      maxClones: 2,
    },
  ],
  platforms: [
    block('ds-wall-w', 0, 0, 25, 1080),
    // Top row: the floor, over an iron ceiling for the bottom row (no
    // Anchor bites anywhere below), the lift shaft's iron collar and its
    // one-way cap, the hall's roof and the walls over the grates.
    block('ds-top', 25, 460, 1695, 60),
    { ...block('ds-ceiling', 25, 520, 1695, 20), material: 'metal' },
    { ...block('ds-collar-w', 1720, 460, 60, 80), material: 'metal' },
    { ...ledge('ds-shaft-cap', 1780, 460, 80), material: 'metal' },
    { ...block('ds-collar-e', 1860, 460, 60, 80), material: 'metal' },
    block('ds-roof', 600, 290, 900, 10),
    block('ds-gw-wall', 1500, 0, 20, 300),
    grate('GW', 1500, 'PW'),
    block('ds-dx-wall', 200, 0, 20, 300),
    grate('DX', 200, 'PX'),
    // Bottom row: the near floor, the pit's iron walls, the catch ledge,
    // the far floor.
    block('ds-near', 25, 1000, 1155, 80),
    { ...block('ds-lip', 1180, 1000, 20, 80), material: 'metal' },
    block('ds-catch', 1280, 1070, 420, 10),
    { ...block('ds-far-face', 1720, 900, 20, 180), material: 'metal' },
    block('ds-far', 1740, 900, 180, 180),
  ],
  movers: [
    {
      id: 'lift-E',
      width: 80,
      height: 20,
      mode: 'onSwitch',
      switchId: 'HP-lift',
      path: [
        { x: 1820, y: 910 },
        { x: 1820, y: 470 },
      ],
      speed: 200,
    },
  ],
  riftFields: [
    stall('G1', 400, 760, 160, 240),
    stall('G2', 800, 760, 120, 240),
    stall('C-B', 1220, 885, 150, 135),
    stall('C-A', 1400, 760, 160, 170),
    stall('GB', 1000, 300, 300, 160),
    stall('cx', 680, 340, 120, 120),
  ],
  lamps: [
    fixedLamp({
      id: 'L-B',
      x: 1320,
      y: 560,
      deg: 90,
      halfAngleDeg: 25,
      lengthPx: 480,
    }),
    fixedLamp({
      id: 'L-A',
      x: 1520,
      y: 560,
      deg: 90,
      halfAngleDeg: 25,
      lengthPx: 480,
    }),
    fixedLamp({
      id: 'L-C',
      x: 1150,
      y: 310,
      deg: 90,
      halfAngleDeg: 60,
      lengthPx: 220,
      switchId: 'PL',
    }),
  ],
  switches: [
    {
      id: 'HP-lift',
      x: 1280,
      y: 1070,
      width: 420,
      color: 'magenta',
      label: 'Heavy plate',
      weight: 2,
      wirePoints: [
        { x: 1700, y: 1076 },
        { x: 1760, y: 1076 },
        { x: 1760, y: 920 },
      ],
    },
    {
      id: 'PL',
      x: 1680,
      y: 460,
      width: 80,
      color: 'cyan',
      label: 'Lamp',
      wirePoints: [
        { x: 1720, y: 476 },
        { x: 1150, y: 476 },
        { x: 1150, y: 300 },
      ],
    },
    {
      id: 'PW',
      x: 1560,
      y: 460,
      width: 80,
      color: 'amber',
      label: 'Gate',
      wirePoints: [
        { x: 1600, y: 476 },
        { x: 1510, y: 476 },
        { x: 1510, y: 460 },
      ],
    },
    {
      id: 'PX',
      x: 700,
      y: 460,
      width: 80,
      color: 'amber',
      label: 'Exit',
      wirePoints: [
        { x: 740, y: 476 },
        { x: 210, y: 476 },
        { x: 210, y: 460 },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  exit: {
    x: 120,
    y: 460,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Cross the grey bands in the light. In the dark, a short hop off the lip freezes an echo in the low cloud; leap over the cloud onto its head and jump again to freeze the next.',
    'Hold the grate while your crawler passes, then light the lamp. Purified in the static, an echo walks another second before it freezes again.',
    'When the light returns, the lamps release your stair: be on the lift by then. The two echoes land on its plate.',
  ],
};

export const STAGE_141_SOLUTION: LevelSolutionScript = {
  clones: [],
  finalPlayer: [],
  segments: [
    {
      clones: [
        {
          roleLabel: 'Echo B: frozen mid-hop in C-B, then the plate',
          actions: [
            { kind: 'runTo', x: 1190 },
            { kind: 'waitUntil', tick: 362 },
            { kind: 'jumpTo', x: 1420, holdJumpTicks: 8, maxTicks: 120 },
          ],
        },
        {
          roleLabel: 'Echo A: leaps onto B, frozen in C-A, then the plate',
          actions: [
            { kind: 'runTo', x: 1180 },
            { kind: 'waitUntil', tick: 372 },
            { kind: 'jumpTo', x: 1335, maxTicks: 120 },
            { kind: 'jumpTo', x: 1620, maxTicks: 120 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'wait', ticks: 100 },
        { kind: 'runTo', x: 1180 },
        { kind: 'waitUntil', tick: 414 },
        { kind: 'jumpTo', x: 1335 },
        { kind: 'waitForClone', clone: 1, strain: 'stall' },
        { kind: 'jumpTo', x: 1511 },
        { kind: 'jumpTo', x: 1750 },
        // Board the deck as the light purifies the stair.
        { kind: 'waitUntil', tick: 620 },
        { kind: 'runTo', x: 1820 },
        { kind: 'wait', ticks: 300 },
      ],
    },
    {
      clones: [
        {
          roleLabel: 'Echo D: holds PW while you and C pass, then PL',
          actions: [
            { kind: 'runTo', x: 1600 },
            { kind: 'waitUntil', tick: 120 },
            { kind: 'runTo', x: 1720 },
          ],
        },
        {
          roleLabel: 'Echo C: crawls through GB under the lamp onto PX',
          actions: [
            { kind: 'wait', ticks: 30 },
            { kind: 'runTo', x: 740, maxTicks: 600 },
          ],
        },
      ],
      finalPlayer: [
        { kind: 'runTo', x: 240, maxTicks: 600 },
        { kind: 'waitForSwitch', switchId: 'PX', maxTicks: 400 },
        { kind: 'runTo', x: 120 },
      ],
    },
  ],
};
