import {
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type LevelDef,
  type MechanicId,
} from '../../shared/levels';

/** A rectangle of the world (px). */
export type WorldBox = { x: number; y: number; w: number; h: number };

/**
 * Where a lesson's thing sits in the chamber that teaches it, for the
 * picture on its briefing card. Each spec is a level field (its first
 * entry), optionally `.prop` (the first entry with that prop set) or
 * `.prop=value`, and `>sub` to frame a nested point; `|` lists fallbacks.
 * Lessons about an idea rather than a thing (echo timing, vaults) have no
 * picture.
 */
const SPOTS: Partial<Record<MechanicId, string>> = {
  'chrono-key': 'key',
  'crate-push': 'crates',
  crumble: 'platforms.crumble',
  'heavy-plate': 'switches.weight',
  lever: 'levers',
  'spring-pad': 'springs',
  'laser-short': 'lasers',
  'sentinel-feed': 'sentinels',
  tripwire: 'tripwires|arrowTraps',
  'arrow-steps': 'panels',
  statue: 'spikes',
  glass: 'platforms.style=glass',
  'pulse-laser': 'lasers.pulse',
  bow: 'targets',
  'quiver-rack': 'racks',
  'chime-bat': 'bats',
  pendulum: 'pendulums',
  'gear-platform': 'movers',
  'clock-hand': 'movers',
  conveyor: 'conveyors',
  crusher: 'crushers',
  'crusher-jam': 'crushers',
  'chain-acquired': 'crates|key',
  'chain-hook': 'rings|crates|levers',
  'chain-reel': 'crates',
  'chain-lever': 'levers',
  'chain-ring': 'rings',
  haul: 'rings',
  hang: 'rings',
  'chain-swing': 'rings',
  'chain-post': 'posts',
  'tie-off': 'posts',
  'one-chain-per-actor': 'posts',
  'enemy-tether': 'shacklejaw',
  'escape-timer': 'shacklejaw',
  'chain-enemy-pull': 'mites',
  'enemy-weight': 'mites',
  'stun-then-reel': 'mites',
  pulley: 'pulleys',
  counterweight: 'counterweights|pulleys',
  'iron-crate': 'crates.material=iron|crates',
  'combined-strength': 'crates.material=iron|crates',
  'brace-plate': 'braces',
  'arc-node': 'arcNodes',
  'chain-socket': 'sockets',
  conduction: 'arcNodes',
  'brass-cannon': 'cannons',
  'clock-bomb': 'bombs',
  'breakable-wall': 'breakables',
  brazier: 'braziers',
  'hot-chain': 'braziers',
  magnetism: 'magnetPrior',
  'grounding-rod': 'groundRods',
  'timer-switch': 'timerSwitches',
  'recording-drain': 'leech',
  lurch: 'leech',
  'sucker-muzzle': 'leech',
  corruption: 'riftFields',
  'rift-field': 'riftFields',
  'strain-stall': 'riftFields',
  'clarity-lamp': 'lamps',
  'smother-rift-node': 'riftFields>nodeAt|riftFields',
  'resume-late': 'lamps',
  'hunts-echoes': 'hollowTwin',
  'rift-puddle': 'hollowTwin',
  'lamplight-burn': 'hollowTwin',
  'ankle-pin': 'hollowTwin',
  'strain-loop': 'riftFields.strain=loop|riftFields',
  'rift-mote': 'motes',
  'arrow-on-rift-node': 'riftFields>nodeAt|motes',
  'blessed-still': 'bishop',
  'censer-pin': 'bishop',
  'loop-smoke': 'bishop',
  'strain-mirror': 'riftFields.strain=mirror|riftFields',
  'mirror-reflector': 'mirrors',
  'portal-ring': 'portals',
  'strain-feral': 'riftFields.strain=feral|riftFields',
  'feral-spread': 'riftFields.strain=feral|riftFields',
  'resonance-arrow': 'resonanceShrine|racks',
  reflections: 'matron',
  'shard-volley': 'matron',
  waltz: 'matron',
  'looking-pool': 'matron',
  'chain-bridge': 'chainBridges',
  'gear-hound': 'sentinels.hound',
  hijack: 'echoThief',
  water: 'water',
  tide: 'water',
  buoyancy: 'crates|water',
  'chain-ii-strength': 'crates.material=iron|crates|water',
  'water-current': 'currents',
  'anchor-arrow': 'platforms.material=wood|panels|targets',
  'electrified-water': 'water',
  'sweeping-lamp': 'lamps.sweep|lamps',
  'slow-field': 'abbot|sluices',
  'sluice-gate': 'sluices',
  'rising-water-escape': 'water.rise|water',
  'item-theft': 'collector',
  bell: 'bells',
  'winch-post': 'winches',
  reversal: 'bellringer',
  'crystal-prism': 'prisms',
  'beam-receiver': 'receivers',
  gloom: 'gloom',
  'lantern-crystal': 'lanterns',
  'iron-rook': 'rooks',
  'bolt-turret': 'turrets',
  'feral-beam': 'shepherd',
  'ice-floor': 'platforms.surface=ice',
  'ice-block': 'iceBlocks',
  curling: 'iceBlocks',
  'heavy-arrow': 'arrowShrines|iceWalls',
  'chain-bind': 'bindMarks',
  'rolling-boulder': 'boulders',
  swap: 'jesters',
  'coordinated-strike': 'jesters',
  stutter: 'choir',
  'hymn-order': 'choir',
  'hymn-staff': 'choir',
  'bloom-platform': 'blooms',
  'updraft-vent': 'vents',
  'phase-layers': 'duchess',
  'layer-matched-hits': 'duchess',
  'torn-state': 'duchess',
  'bell-ring-out': 'duchess',
  'quick-release': 'duchess',
  'echo-glass': 'platforms.solidFor=echoes',
  'now-glass': 'platforms.solidFor=runner',
  'haste-field': 'hasteFields',
  'drifting-rift-field': 'riftFields.mode=pingpong|riftFields',
  'rift-wake': 'rifts',
  lift: 'lifts',
  'drive-gear': 'driveGears',
  'arrow-catch': 'quickhand',
  'lag-hex': 'quickhand',
  'eclipse-cycle': 'eclipse',
  prophecy: 'seer',
  'broken-prophecy': 'seer',
  'multi-boss': 'reprise',
  encore: 'reprise',
  'the-four-hours': 'sovereign',
};

type Bag = Record<string, unknown>;
const num = (v: unknown): v is number => typeof v === 'number';
const bag = (v: unknown): v is Bag => typeof v === 'object' && v !== null;

/**
 * The box an object occupies: x/y with width/height, size, r or w/h (a
 * rect), a line's ends, or a bare point; else the first such thing one
 * level inside it (a boss phase's start, a pool…).
 */
const boxOf = (o: unknown, depth = 0): WorldBox | null => {
  if (Array.isArray(o)) return o.length > 0 ? boxOf(o[0], depth) : null;
  if (!bag(o)) return null;
  const { x, y } = o;
  if (num(x) && num(y)) {
    if (num(o['width']) && num(o['height'])) {
      return { x, y, w: o['width'], h: o['height'] };
    }
    if (num(o['w']) && num(o['h'])) return { x, y, w: o['w'], h: o['h'] };
    if (num(o['size'])) return { x, y, w: o['size'], h: o['size'] };
    const r = num(o['r']) ? o['r'] : num(o['radius']) ? o['radius'] : null;
    if (r !== null) return { x: x - r, y: y - r, w: 2 * r, h: 2 * r };
    return { x, y, w: 0, h: 0 };
  }
  // A column (a crusher's head and its slam).
  if (num(x) && num(o['topY']) && num(o['bottomY'])) {
    const w = num(o['width']) ? o['width'] : 40;
    return { x, y: o['topY'], w, h: o['bottomY'] - o['topY'] };
  }
  // A drifting box (a rift wake) at its first stop.
  if (num(o['fromX']) && num(y) && num(o['width']) && num(o['height'])) {
    return { x: o['fromX'], y, w: o['width'], h: o['height'] };
  }
  // A patrol (a bat's beat).
  if (num(o['minX']) && num(o['maxX']) && num(y)) {
    return { x: o['minX'], y: y - 20, w: o['maxX'] - o['minX'], h: 40 };
  }
  if (num(o['x1']) && num(o['y1']) && num(o['x2']) && num(o['y2'])) {
    const x0 = Math.min(o['x1'], o['x2']);
    const y0 = Math.min(o['y1'], o['y2']);
    return {
      x: x0,
      y: y0,
      w: Math.abs(o['x2'] - o['x1']),
      h: Math.abs(o['y2'] - o['y1']),
    };
  }
  if (bag(o['rect'])) return boxOf(o['rect'], depth);
  if (depth >= 2) return null;
  for (const v of Object.values(o)) {
    const b = boxOf(v, depth + 1);
    if (b) return b;
  }
  return null;
};

/** One spec alternative: `field[.prop[=value]][>sub]`. */
const resolve = (level: LevelDef, spec: string): WorldBox | null => {
  const [path = '', sub] = spec.split('>');
  const [field = '', filter] = path.split('.');
  let value: unknown = (level as unknown as Bag)[field];
  if (filter) {
    const [prop = '', want] = filter.split('=');
    const list = Array.isArray(value) ? value : [];
    value = list.find(
      (e) =>
        bag(e) &&
        (want === undefined ? Boolean(e[prop]) : String(e[prop]) === want)
    );
  } else if (Array.isArray(value)) {
    value = value[0];
  }
  if (sub && bag(value)) value = value[sub];
  return boxOf(value);
};

/** The picture's aspect (width / height) and its smallest and largest width. */
const ASPECT = 5 / 3;
const MIN_W = 220;
const MAX_W = 520;

/**
 * The world rectangle to picture for a lesson in this chamber: its thing
 * with some room around it, inside the world. Null when the lesson has no
 * thing to show, or the chamber hasn't got one.
 */
export const lessonFrame = (
  level: LevelDef,
  id: MechanicId
): WorldBox | null => {
  const spec = SPOTS[id];
  if (!spec) return null;
  let box: WorldBox | null = null;
  for (const alt of spec.split('|')) {
    box = resolve(level, alt);
    if (box) break;
  }
  if (!box) return null;
  const worldW = level.width ?? WORLD_WIDTH;
  const worldH = level.height ?? WORLD_HEIGHT;
  let w = Math.max(MIN_W, box.w + 80, (box.h + 60) * ASPECT);
  w = Math.min(w, MAX_W, worldW);
  const h = Math.min(w / ASPECT, worldH);
  w = h * ASPECT;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return {
    x: Math.max(0, Math.min(worldW - w, cx - w / 2)),
    y: Math.max(0, Math.min(worldH - h, cy - h / 2)),
    w,
    h,
  };
};
