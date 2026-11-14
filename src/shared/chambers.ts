import type {
  CrateDef,
  LaserDef,
  LevelDef,
  PlatformDef,
  Point,
  SentinelDef,
  SpikeStripDef,
  SwitchDef,
} from './levels';

/**
 * Campaign chambers built around what clones can do: hold plates, be
 * stepped on (and stacked), weigh down heavy plates, and die usefully (a
 * laser shorts out, spikes leave a stone step, a sentinel falls asleep).
 * Each early chamber introduces one idea; later ones combine them.
 */

const BOTTOM = 540;

const block = (
  id: string,
  x: number,
  y: number,
  width: number,
  height = BOTTOM - y
): PlatformDef => ({ id, x, y, width, height, style: 'stone' });

const ledge = (
  id: string,
  x: number,
  y: number,
  width: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height: 24,
  style: 'ledge',
});

/** Gives way 0.5s after anyone stands on it, grows back 5s later. */
const crumbling = (
  id: string,
  x: number,
  y: number,
  width: number
): PlatformDef => ({
  id,
  x,
  y,
  width,
  height: 24,
  style: 'ledge',
  crumble: true,
});

/** Switch-driven bridge (extend) or gate (retract). */
const phase = (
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

const wire = (...pts: Array<[number, number]>): Point[] =>
  pts.map(([x, y]) => ({ x, y }));

const plate = (
  id: string,
  x: number,
  y: number,
  color: SwitchDef['color'],
  label: string,
  wirePoints: Point[],
  weight = 1
): SwitchDef => ({
  id,
  x,
  y,
  width: weight > 1 ? 76 : 48,
  color,
  label,
  wirePoints,
  ...(weight > 1 ? { weight } : {}),
});

/** A ceiling-mounted beam down to the floor. No switches: only a short stops it. */
const beam = (
  id: string,
  x: number,
  top: number,
  bottom: number,
  switchIds: string[] = [],
  pulse?: LaserDef['pulse']
): LaserDef => ({
  id,
  x1: x,
  y1: top,
  x2: x,
  y2: bottom,
  controlledBySwitchIds: switchIds,
  ...(pulse ? { pulse } : {}),
});

const spikes = (
  id: string,
  x: number,
  y: number,
  width: number
): SpikeStripDef => ({ id, x, y, width, orientation: 'up' });

const crate = (id: string, x: number, floorY: number): CrateDef => ({
  id,
  x,
  y: floorY - 38,
  size: 38,
});

/** A sentinel walking on a surface at `floorY`. */
const sentinel = (
  id: string,
  x: number,
  floorY: number,
  minX: number,
  maxX: number,
  speed = 110
): SentinelDef => ({ id, x, y: floorY - 26, minX, maxX, speed, radius: 22 });

const exitAt = (
  x: number,
  y: number,
  requiredSwitchIds: string[] = [],
  requiresKey = false
): LevelDef['exit'] => ({
  x,
  y,
  width: 68,
  height: 86,
  requiredSwitchIds,
  requiresKey,
});

const spawnOn = (x: number, floorY: number): Point => ({ x, y: floorY - 38 });

type Chamber = Omit<
  LevelDef,
  'switches' | 'lasers' | 'spikes' | 'crates' | 'sentinels' | 'key'
> &
  Partial<
    Pick<
      LevelDef,
      'switches' | 'lasers' | 'spikes' | 'crates' | 'sentinels' | 'key'
    >
  >;

const chamber = (def: Chamber): LevelDef => ({
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  ...def,
});

export const CLONE_POWER_CHAMBERS: LevelDef[] = [
  // ── Echo step: clones are solid ─────────────────────────────────────────
  chamber({
    id: 'bell-chasm',
    dayLabel: 'Bell Sanctum',
    title: 'The Echo Step',
    subtitle: 'The bell tower is too tall to jump. Your clone is solid.',
    bgKey: 'bg-bell-sanctum',
    bgAssetUrl: 'assets/backgrounds/bell-sanctum.jpg',
    maxClones: 1,
    parAttempts: 2,
    parTimeMs: 7000,
    parMoves: 8,
    rewardRelicId: 'time-shard',
    teaches: 'echo-step',
    spawn: spawnOn(70, 430),
    platforms: [
      block('es-floor', 25, 430, 535),
      ledge('es-perch', 150, 345, 110),
      block('es-tower', 560, 305, 375),
    ],
    exit: exitAt(840, 305),
    hints: [
      "Your clone doesn't have to press anything.",
      'Park it at the foot of the tower, then climb on its head.',
    ],
  }),

  // ── Statue: spikes turn clones to stone ─────────────────────────────────
  chamber({
    id: 'crystal-caverns',
    dayLabel: 'Crystal Caverns',
    title: 'Echo Crystal Caverns',
    subtitle: 'Too wide to jump. Spikes turn clones into stone.',
    bgKey: 'bg-crystal-caverns',
    bgAssetUrl: 'assets/backgrounds/crystal-caverns.jpg',
    maxClones: 1,
    parAttempts: 2,
    parTimeMs: 6000,
    parMoves: 8,
    rewardRelicId: 'clockwork-key',
    teaches: 'statue',
    spawn: spawnOn(70, 400),
    platforms: [
      block('cc-start', 25, 400, 260),
      block('cc-pit', 285, 470, 360),
      block('cc-far', 645, 400, 290),
    ],
    spikes: [spikes('cc-spikes', 290, 470, 350)],
    exit: exitAt(830, 400),
    hints: [
      'Failed runs become clones too.',
      'Jump into the middle of the pit on purpose, then cross on the statue.',
    ],
  }),

  // ── Laser short: clones short out beams ────────────────────────────────
  chamber({
    id: 'clocktower-day1',
    dayLabel: 'Storm Belfry',
    title: 'The Clocktower Exit',
    subtitle: 'No plate controls this laser. Grab the key, then get through.',
    bgKey: 'bg-storm-engine-belfry',
    bgAssetUrl: 'assets/backgrounds/storm-engine-belfry.jpg',
    maxClones: 1,
    parAttempts: 2,
    parTimeMs: 10000,
    parMoves: 12,
    rewardRelicId: 'time-shard',
    rewardSkinId: 'cyber-cat',
    teaches: 'laser-short',
    spawn: spawnOn(300, 440),
    platforms: [
      block('ce-floor', 25, 440, 910),
      ledge('ce-step', 130, 350, 110),
      ledge('ce-key-ledge', 30, 262, 110),
      ledge('ce-mount', 390, 110, 80),
    ],
    lasers: [beam('ce-laser', 430, 136, 440)],
    key: { id: 'ce-key', x: 85, y: 238 },
    exit: exitAt(840, 440, [], true),
    hints: [
      'The beam only stays down for 2 seconds.',
      'Have your clone wait before it runs in, so the short lines up with you coming back with the key.',
    ],
  }),

  // ── Crumbling ledges ───────────────────────────────────────────────────
  chamber({
    id: 'rift-bridge',
    dayLabel: 'Void Causeway',
    title: 'Shattered Rift Causeway',
    subtitle: 'The causeway crumbles under anyone, your clones included.',
    bgKey: 'bg-rift-bridge',
    bgAssetUrl: 'assets/backgrounds/rift-bridge.jpg',
    maxClones: 1,
    parAttempts: 2,
    parTimeMs: 8000,
    parMoves: 10,
    rewardRelicId: 'starlight-lens',
    teaches: 'crumble',
    spawn: spawnOn(70, 380),
    platforms: [
      block('rc-start', 25, 380, 185),
      crumbling('rc-c1', 270, 380, 80),
      crumbling('rc-c2', 410, 380, 80),
      crumbling('rc-c3', 550, 380, 80),
      block('rc-far', 690, 380, 245),
    ],
    switches: [
      plate(
        'rc-plate',
        740,
        380,
        'cyan',
        'Holds the causeway seal',
        wire([764, 384], [764, 470], [870, 470], [870, 384])
      ),
    ],
    exit: exitAt(870, 380, ['rc-plate']),
    hints: [
      'Your clone breaks the causeway too.',
      'Cross right behind it, or wait for the ledges to grow back.',
    ],
  }),

  // ── Heavy plate ────────────────────────────────────────────────────────
  chamber({
    id: 'neon-aqueduct',
    dayLabel: 'Spirit Cistern',
    title: 'The Spirit Ink Cistern',
    subtitle: 'The cistern gate needs two bodies on its plate.',
    bgKey: 'bg-neon-aqueduct',
    bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
    maxClones: 2,
    parAttempts: 2,
    parTimeMs: 10500,
    parMoves: 10,
    rewardRelicId: 'alchemical-vial',
    teaches: 'heavy-plate',
    spawn: spawnOn(70, 420),
    platforms: [
      block('sc-left', 25, 420, 275),
      block('sc-basin', 300, 500, 280),
      block('sc-right', 580, 420, 355),
      block('sc-lintel', 700, 120, 90, 60),
      phase('sc-gate', 730, 180, 26, 240, 'sc-heavy', 'retract'),
    ],
    switches: [
      plate(
        'sc-heavy',
        470,
        500,
        'magenta',
        'Weighs down the cistern gate',
        wire(
          [508, 504],
          [508, 524],
          [743, 524],
          [743, 470],
          [870, 470],
          [870, 424]
        ),
        2
      ),
    ],
    crates: [crate('sc-crate', 400, 500)],
    exit: exitAt(870, 420, ['sc-heavy']),
    hints: [
      'The crate counts as a body.',
      'Push it onto the plate and stand beside it: one clone is enough.',
    ],
  }),

  // ── Clone stack ────────────────────────────────────────────────────────
  chamber({
    id: 'relay-tower',
    dayLabel: 'Gearwork Foundry',
    title: 'The Relay Tower',
    subtitle: 'Too tall for one clone. Clones can stand on clones.',
    bgKey: 'bg-gearwork-foundry',
    bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 8000,
    parMoves: 12,
    rewardRelicId: 'arcane-grimoire',
    rewardSkinId: 'chrono-mage',
    teaches: 'clone-stack',
    spawn: spawnOn(70, 450),
    platforms: [
      block('rt-floor', 25, 450, 575),
      ledge('rt-perch', 130, 365, 120),
      block('rt-tower', 600, 285, 335),
    ],
    switches: [
      plate(
        'rt-plate',
        548,
        450,
        'amber',
        'Anchors the relay tower',
        wire([572, 454], [572, 500], [840, 500], [840, 289])
      ),
    ],
    exit: exitAt(840, 285, ['rt-plate']),
    hints: [
      'One clone is a step. Two make a tower.',
      'Start the stack on the plate at the foot of the tower.',
    ],
  }),

  // ── Sentinel feed ──────────────────────────────────────────────────────
  chamber({
    id: 'starlight-observatory',
    dayLabel: 'Observatory',
    title: 'The Celestial Observatory',
    subtitle: 'A sentinel guards the dome. It sleeps after it eats.',
    bgKey: 'bg-starlight-observatory',
    bgAssetUrl: 'assets/backgrounds/starlight-observatory.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 11500,
    parMoves: 14,
    rewardRelicId: 'astral-compass',
    teaches: 'sentinel-feed',
    spawn: spawnOn(70, 360),
    platforms: [
      block('co-upper-left', 25, 360, 175, 40),
      block('co-lower', 25, 470, 395),
      block('co-walk1', 260, 360, 160, 40),
      phase('co-bridge', 420, 360, 120, 22, 'co-plate', 'extend'),
      block('co-walk2', 540, 360, 200, 40),
      block('co-ceiling', 540, 250, 200, 50),
      block('co-exit', 740, 360, 195),
    ],
    switches: [
      plate(
        'co-plate',
        206,
        470,
        'cyan',
        'Extends the star bridge',
        wire([230, 474], [230, 500], [480, 500], [480, 384])
      ),
    ],
    sentinels: [sentinel('co-sentinel', 640, 360, 560, 720)],
    key: { id: 'co-key', x: 90, y: 450 },
    exit: exitAt(850, 360, [], true),
    hints: [
      'The clone on the plate below is also your way back up.',
      'Send the second clone to the sentinel a little late, so it sleeps when you get there with the key.',
    ],
  }),

  // ── Combos ─────────────────────────────────────────────────────────────
  chamber({
    id: 'foundry-crate-lift',
    dayLabel: "Clockmaker's Workshop",
    title: 'Foundry Crate Lift',
    subtitle:
      'The heavy gate wants two. The crate is stuck up on a brittle shelf.',
    bgKey: 'bg-clockmakers-workshop',
    bgAssetUrl: 'assets/backgrounds/clockmakers-workshop.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 10500,
    parMoves: 12,
    rewardRelicId: 'foundry-core',
    spawn: spawnOn(70, 430),
    platforms: [
      block('fc-floor', 25, 430, 335),
      block('fc-pocket', 360, 468, 100),
      block('fc-floor-r', 460, 430, 475),
      crumbling('fc-shelf', 360, 340, 100),
      block('fc-lintel', 640, 120, 80, 60),
      phase('fc-gate', 668, 180, 26, 250, 'fc-heavy', 'retract'),
      ledge('fc-mount', 760, 110, 80),
    ],
    switches: [
      plate(
        'fc-heavy',
        372,
        468,
        'amber',
        'Lifts the foundry gate',
        wire(
          [410, 472],
          [410, 500],
          [681, 500],
          [681, 470],
          [880, 470],
          [880, 434]
        ),
        2
      ),
    ],
    crates: [crate('fc-crate', 405, 340)],
    lasers: [beam('fc-laser', 800, 136, 430)],
    exit: exitAt(880, 430, ['fc-heavy']),
    hints: [
      'The shelf over the plate is a trapdoor.',
      'Past the gate, the laser has no plate. Someone has to break it.',
    ],
  }),

  chamber({
    id: 'twin-crypt-bridges',
    dayLabel: 'Pendulum Gallery',
    title: 'Twin Crypt Bridges',
    subtitle: 'Two bridges, one clone, and a pulsing beam between them.',
    bgKey: 'bg-pendulum-gallery',
    bgAssetUrl: 'assets/backgrounds/pendulum-gallery.jpg',
    maxClones: 1,
    parAttempts: 2,
    parTimeMs: 7500,
    parMoves: 14,
    rewardRelicId: 'phantom-lantern',
    teaches: 'pulse-laser',
    spawn: spawnOn(70, 420),
    platforms: [
      block('tc-start', 25, 420, 225),
      block('tc-pit1', 250, 500, 150),
      phase('tc-bridge1', 250, 420, 150, 22, 'tc-plate-a', 'extend'),
      block('tc-mid', 400, 420, 200),
      ledge('tc-mount', 470, 110, 60),
      block('tc-pit2', 600, 500, 150),
      phase('tc-bridge2', 600, 420, 150, 22, 'tc-plate-b', 'extend'),
      block('tc-far', 750, 420, 185),
    ],
    switches: [
      plate(
        'tc-plate-a',
        176,
        420,
        'cyan',
        'Extends the first bridge',
        wire([200, 424], [200, 470], [325, 470], [325, 444])
      ),
      plate(
        'tc-plate-b',
        536,
        420,
        'amber',
        'Extends the second bridge',
        wire([560, 424], [560, 470], [675, 470], [675, 444])
      ),
    ],
    lasers: [
      beam('tc-pulse', 500, 136, 420, [], {
        onTicks: 50,
        offTicks: 50,
      }),
    ],
    spikes: [
      spikes('tc-spikes1', 255, 500, 140),
      spikes('tc-spikes2', 605, 500, 140),
    ],
    crates: [crate('tc-crate', 100, 420)],
    exit: exitAt(860, 420),
    hints: [
      'Pulsing lasers switch on and off by themselves. Watch the rhythm.',
      'One clone can only stand on one plate, but a crate can hold the other.',
    ],
  }),

  chamber({
    id: 'clocktower-vault',
    dayLabel: 'Hourglass Vault',
    title: 'Clocktower Clone Puzzle',
    subtitle: 'A spike pit, a key, and a sentinel between you and the exit.',
    bgKey: 'bg-shattered-hourglass-vault',
    bgAssetUrl: 'assets/backgrounds/shattered-hourglass-vault.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 14000,
    parMoves: 16,
    rewardRelicId: 'foundry-core',
    rewardSkinId: 'void-knight',
    spawn: spawnOn(70, 420),
    platforms: [
      block('vt-start', 25, 420, 275),
      block('vt-pit', 300, 490, 340),
      block('vt-key-side', 640, 420, 295),
      ledge('vt-step', 770, 335, 110),
      ledge('vt-walk', 300, 255, 400),
      block('vt-ceiling', 330, 150, 380, 45),
      block('vt-exit', 25, 255, 275, 45),
    ],
    spikes: [spikes('vt-spikes', 305, 490, 330)],
    sentinels: [sentinel('vt-sentinel', 500, 255, 340, 660)],
    key: { id: 'vt-key', x: 880, y: 395 },
    exit: exitAt(120, 255, [], true),
    hints: [
      'Your first clone can be a bridge. Your second can be dinner.',
      'Grabbing the key takes time, so the sentinel should eat a little later.',
    ],
  }),

  chamber({
    id: 'crystal-key-vault',
    dayLabel: 'Frozen Spire',
    title: 'Crystal Key Vault',
    subtitle: 'The key hangs high above the crystals.',
    bgKey: 'bg-frozen-spire',
    bgAssetUrl: 'assets/backgrounds/frozen-spire.jpg',
    maxClones: 2,
    parAttempts: 3,
    parTimeMs: 11000,
    parMoves: 12,
    rewardRelicId: 'clockwork-key',
    spawn: spawnOn(70, 440),
    platforms: [
      block('kv-floor', 25, 440, 535),
      ledge('kv-key-ledge', 400, 275, 110),
      block('kv-tower', 560, 290, 375),
    ],
    spikes: [spikes('kv-spikes', 440, 440, 120)],
    key: { id: 'kv-key', x: 455, y: 251 },
    exit: exitAt(840, 290, [], true),
    hints: [
      'Two bodies tall is enough to reach the key.',
      'Nobody can stand in the crystals… alive.',
    ],
  }),

  chamber({
    id: 'phantom-catacombs',
    dayLabel: 'Catacombs',
    title: 'The Phantom Catacombs',
    subtitle: 'Three pulsing beams, a key between them, a sentinel at the end.',
    bgKey: 'bg-phantom-catacombs',
    bgAssetUrl: 'assets/backgrounds/phantom-catacombs.jpg',
    maxClones: 2,
    parAttempts: 2,
    parTimeMs: 7000,
    parMoves: 14,
    rewardRelicId: 'phantom-lantern',
    spawn: spawnOn(60, 400),
    platforms: [
      block('pc-hall', 25, 400, 595),
      ledge('pc-key-ledge', 300, 305, 80),
      ledge('pc-mount1', 250, 110, 60),
      ledge('pc-mount2', 370, 110, 60),
      ledge('pc-mount3', 490, 110, 60),
      block('pc-walk', 620, 400, 140, 40),
      block('pc-ceiling', 620, 300, 140, 40),
      block('pc-exit', 760, 400, 175),
    ],
    lasers: [
      beam('pc-pulse1', 280, 136, 400, [], { onTicks: 45, offTicks: 55 }),
      beam('pc-pulse2', 400, 136, 400, [], {
        onTicks: 45,
        offTicks: 55,
        offsetTicks: 69,
      }),
      beam('pc-pulse3', 520, 136, 400, [], {
        onTicks: 45,
        offTicks: 55,
        offsetTicks: 38,
      }),
    ],
    sentinels: [sentinel('pc-sentinel', 700, 400, 640, 740)],
    key: { id: 'pc-key', x: 340, y: 281 },
    exit: exitAt(860, 400, [], true),
    hints: [
      'The beams pulse in a wave. Move with it.',
      'Whoever takes the key, someone has to feed the sentinel.',
    ],
  }),

  chamber({
    id: 'sentinel-observatory',
    dayLabel: 'Moonlit Rooftops',
    title: 'Sentinel Observatory',
    subtitle: 'Two sentinels, a heavy gate and a crate. Three clones.',
    bgKey: 'bg-moonlit-rooftops',
    bgAssetUrl: 'assets/backgrounds/moonlit-rooftops.jpg',
    maxClones: 3,
    parAttempts: 4,
    parTimeMs: 7000,
    parMoves: 16,
    rewardRelicId: 'astral-compass',
    spawn: spawnOn(60, 380),
    platforms: [
      block('so-start', 25, 380, 175),
      block('so-walk1', 200, 380, 240, 40),
      block('so-pocket', 440, 418, 80, 40),
      block('so-walk1b', 520, 380, 40, 40),
      block('so-ceiling1', 200, 280, 360, 40),
      block('so-walk2', 560, 380, 200, 40),
      block('so-ceiling2', 600, 280, 160, 40),
      phase('so-gate', 620, 320, 24, 60, 'so-heavy', 'retract'),
      block('so-exit', 760, 380, 175),
    ],
    switches: [
      plate(
        'so-heavy',
        442,
        418,
        'magenta',
        'Opens the rooftop gate',
        wire(
          [480, 422],
          [480, 450],
          [632, 450],
          [632, 420],
          [860, 420],
          [860, 384]
        ),
        2
      ),
    ],
    crates: [crate('so-crate', 360, 380)],
    sentinels: [
      sentinel('so-s1', 300, 380, 230, 380),
      sentinel('so-s2', 710, 380, 680, 740),
    ],
    exit: exitAt(860, 380, ['so-heavy']),
    hints: [
      'A sleeping sentinel is harmless, but not for long.',
      'Clones on the heavy plate are out of reach of the first sentinel.',
    ],
  }),

  chamber({
    id: 'triple-aqueduct-relay',
    dayLabel: 'Sunken Harbor',
    title: 'Triple Aqueduct Relay',
    subtitle: 'Weigh the gate, build the stack, break the beam.',
    bgKey: 'bg-sunken-clock-harbor',
    bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
    maxClones: 3,
    parAttempts: 4,
    parTimeMs: 8500,
    parMoves: 16,
    rewardRelicId: 'alchemical-vial',
    spawn: spawnOn(60, 450),
    platforms: [
      block('ta-floor', 25, 450, 535),
      block('ta-tower', 560, 285, 375),
      block('ta-lintel', 670, 150, 60, 40),
      phase('ta-gate', 688, 190, 24, 95, 'ta-heavy', 'retract'),
      ledge('ta-mount', 770, 110, 60),
    ],
    switches: [
      plate(
        'ta-heavy',
        470,
        450,
        'cyan',
        'Opens the summit gate',
        wire([508, 454], [508, 500], [700, 500], [700, 289]),
        2
      ),
    ],
    crates: [crate('ta-crate', 380, 450)],
    lasers: [beam('ta-beam', 800, 136, 285)],
    exit: exitAt(880, 285),
    hints: [
      'The heavy plate is at the foot of the tower. So is your ladder.',
      'The summit beam has no plate.',
    ],
  }),

  chamber({
    id: 'sovereign-throne',
    dayLabel: 'Sovereign Throne',
    title: "The Sovereign's Hourglass",
    subtitle: 'Every trick you know, in the right order.',
    bgKey: 'bg-sovereign-throne',
    bgAssetUrl: 'assets/backgrounds/sovereign-throne.jpg',
    maxClones: 3,
    parAttempts: 4,
    parTimeMs: 11000,
    parMoves: 18,
    rewardRelicId: 'sovereign-crown',
    rewardSkinId: 'void-knight',
    spawn: spawnOn(60, 420),
    platforms: [
      block('st-start', 25, 420, 225),
      block('st-pit', 250, 490, 340),
      block('st-mid', 590, 420, 40),
      block('st-pocket', 630, 458, 100),
      block('st-mid-r', 730, 420, 30),
      crumbling('st-shelf', 630, 330, 100),
      block('st-lintel', 750, 120, 46, 60),
      phase('st-gate', 760, 180, 26, 240, 'st-heavy', 'retract'),
      block('st-end', 786, 420, 149),
      ledge('st-mount', 800, 110, 60),
    ],
    switches: [
      plate(
        'st-heavy',
        642,
        458,
        'amber',
        'Opens the throne gate',
        wire(
          [680, 462],
          [680, 500],
          [773, 500],
          [773, 470],
          [895, 470],
          [895, 424]
        ),
        2
      ),
    ],
    spikes: [spikes('st-spikes', 255, 490, 330)],
    crates: [crate('st-crate', 680, 330)],
    lasers: [beam('st-beam', 830, 136, 420)],
    exit: exitAt(895, 420, ['st-heavy']),
    hints: [
      'Bridge the pit, drop the crate, break the beam.',
      'Every clone after the first crosses on the first one.',
    ],
  }),

  chamber({
    id: 'sovereign-singularity',
    dayLabel: 'Eclipse Gate',
    title: 'The Sovereign Singularity',
    subtitle: 'Bridge the pit, build the tower, outrun the crumbling sky.',
    bgKey: 'bg-eclipse-gate',
    bgAssetUrl: 'assets/backgrounds/eclipse-gate.jpg',
    maxClones: 3,
    parAttempts: 4,
    parTimeMs: 19000,
    parMoves: 20,
    rewardRelicId: 'sovereign-crown',
    spawn: spawnOn(60, 440),
    platforms: [
      block('ss-start', 25, 440, 225),
      block('ss-pit', 250, 510, 340),
      block('ss-mid', 590, 440, 110),
      block('ss-tower', 700, 275, 235),
      ledge('ss-u1', 560, 195, 140),
      phase('ss-bridge', 460, 195, 100, 22, 'ss-plate', 'extend'),
      crumbling('ss-c1', 380, 195, 80),
      crumbling('ss-c2', 300, 195, 80),
      ledge('ss-u3', 120, 195, 180),
      ledge('ss-mount', 400, 30, 60),
    ],
    switches: [
      plate(
        'ss-plate',
        648,
        440,
        'amber',
        'Extends the sky bridge',
        wire(
          [672, 444],
          [672, 480],
          [720, 480],
          [720, 300],
          [510, 300],
          [510, 219]
        )
      ),
    ],
    spikes: [spikes('ss-spikes', 255, 510, 330)],
    lasers: [beam('ss-pulse', 430, 56, 195, [], { onTicks: 40, offTicks: 50 })],
    exit: exitAt(200, 195),
    hints: [
      'Three clones, three jobs: a stone, a plate, a step.',
      "The sky path crumbles. Don't stop on it.",
    ],
  }),
];
