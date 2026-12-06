import { BOULDER_SIZE } from '../../shared/boulders';
import { moverTopLeft } from '../../shared/fields';
import {
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type LevelDef,
  type MechanicId,
  type MoverDef,
} from '../../shared/levels';
import { MITE_HEIGHT, MITE_WIDTH } from '../../shared/mites';
import { ROOK_H, ROOK_W } from '../../shared/rooks';
import type { SimulationState } from '../../shared/simulation';

/** A rectangle of the world (px). */
export type WorldBox = {
  x: number;
  y: number;
  w: number;
  h: number;
  /**
   * A lesson's frame on a thing that moves (a clock hand, a sentinel on its
   * beat): the frame where the running chamber has it now, or null.
   */
  now?: (sim: SimulationState) => WorldBox | null;
};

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
  'clock-hand': 'movers.mode=orbit|movers',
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
 * Bodies placed by a point without a size of their own: by their top-left
 * corner, or (`feet`) by their centre x and the floor they stand on.
 */
const BODIES: Partial<
  Record<string, { w: number; h: number; feet?: boolean }>
> = {
  boulders: { w: BOULDER_SIZE, h: BOULDER_SIZE },
  rooks: { w: ROOK_W, h: ROOK_H, feet: true },
  mites: { w: MITE_WIDTH, h: MITE_HEIGHT, feet: true },
};

/**
 * Lists whose things move, with run state under the same id whose x/y
 * start where the level's do: their pictures follow them.
 */
const MOVING = new Set(['sentinels', 'mites', 'rooks', 'boulders', 'crates']);

const union = (a: WorldBox, b: WorldBox): WorldBox => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    w: Math.max(a.x + a.w, b.x + b.w) - x,
    h: Math.max(a.y + a.h, b.y + b.h) - y,
  };
};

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
  // A pendulum: the low part of its swing, where the blade sweeps.
  const pivot = o['pivot'];
  const length = o['length'];
  if (bag(pivot) && num(pivot['x']) && num(pivot['y']) && num(length)) {
    const amp = num(o['amplitude']) ? o['amplitude'] : 45;
    const reach = length * Math.sin((amp * Math.PI) / 180);
    const top = pivot['y'] + length * Math.cos((amp * Math.PI) / 180) - 30;
    return {
      x: pivot['x'] - reach - 30,
      y: top,
      w: 2 * reach + 60,
      h: pivot['y'] + length + 30 - top,
    };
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

/** A gear platform's deck at a point, and a clock hand's hub with it. */
const moverBox = (def: MoverDef, at: { x: number; y: number }): WorldBox => {
  const deck = { x: at.x, y: at.y, w: def.width, h: def.height };
  const hub = def.mode === 'orbit' ? def.center : undefined;
  return hub ? union(deck, { x: hub.x - 8, y: hub.y - 8, w: 16, h: 16 }) : deck;
};

/** A spec's thing: its box at the start, and where it is in a run. */
type Spot = { box: WorldBox; live?: (sim: SimulationState) => WorldBox | null };

const still = (b: WorldBox | null): Spot | null => (b ? { box: b } : null);

/** One spec alternative: `field[.prop[=value]][>sub]`. */
const resolve = (level: LevelDef, spec: string): Spot | null => {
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
  if (sub) return bag(value) ? still(boxOf(value[sub])) : null;
  // A gear platform or clock hand: where it is on its path or lap (a clock
  // hand on the chamber's smallest lap, so its hub fits in the picture).
  const first = field === 'movers' && level.movers?.find((m) => m === value);
  const mover =
    first && first.mode === 'orbit'
      ? (level.movers ?? []).reduce(
          (a, m) =>
            m.mode === 'orbit' && (m.radius ?? 0) < (a.radius ?? 0) ? m : a,
          first
        )
      : first;
  if (mover) {
    return {
      box: moverBox(mover, moverTopLeft(mover, 0)),
      live: (sim) => {
        const at = sim.movers[mover.id];
        return at ? moverBox(mover, at) : null;
      },
    };
  }
  if (!bag(value)) return still(boxOf(value));
  const body = BODIES[field];
  const { id, x, y } = value;
  const start =
    body && num(x) && num(y)
      ? body.feet
        ? { x: x - body.w / 2, y: y - body.h, w: body.w, h: body.h }
        : { x, y, w: body.w, h: body.h }
      : boxOf(value);
  if (!start) return null;
  if (!MOVING.has(field) || typeof id !== 'string' || !num(x) || !num(y)) {
    return { box: start };
  }
  // A thing that moves is framed where it is now.
  return {
    box: start,
    live: (sim) => {
      const list = (sim as unknown as Bag)[field];
      const now = Array.isArray(list)
        ? list.find((e) => bag(e) && e['id'] === id)
        : null;
      if (!bag(now) || !num(now['x']) || !num(now['y'])) return null;
      return { ...start, x: start.x + now['x'] - x, y: start.y + now['y'] - y };
    },
  };
};

/**
 * The picture's usual aspect (width / height) and its smallest and largest
 * width at that aspect; a wider picture keeps those heights.
 */
const ASPECT = 5 / 3;
const MIN_W = 220;
const MAX_W = 520;

/** A thing's box with some room around it, at the aspect, inside the world. */
const frameAround = (
  level: LevelDef,
  box: WorldBox,
  aspect: number
): WorldBox => {
  const worldW = level.width ?? WORLD_WIDTH;
  const worldH = level.height ?? WORLD_HEIGHT;
  const minW = Math.max(MIN_W, (MIN_W / ASPECT) * aspect);
  const maxW = Math.max(MAX_W, (MAX_W / ASPECT) * aspect);
  let w = Math.max(minW, box.w + 80, (box.h + 60) * aspect);
  w = Math.min(w, maxW, worldW);
  const h = Math.min(w / aspect, worldH);
  w = h * aspect;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return {
    x: Math.max(0, Math.min(worldW - w, cx - w / 2)),
    y: Math.max(0, Math.min(worldH - h, cy - h / 2)),
    w,
    h,
  };
};

/**
 * The world rectangle to picture for a lesson in this chamber, for a
 * picture of this aspect: its thing with some room around it, inside the
 * world (with `now` when the thing moves). Null when the lesson has no
 * thing to show, or the chamber hasn't got one.
 */
export const lessonFrame = (
  level: LevelDef,
  id: MechanicId,
  aspect = ASPECT
): WorldBox | null => {
  const spec = SPOTS[id];
  if (!spec) return null;
  let spot: Spot | null = null;
  for (const alt of spec.split('|')) {
    spot = resolve(level, alt);
    if (spot) break;
  }
  if (!spot) return null;
  const frame = frameAround(level, spot.box, aspect);
  const { live } = spot;
  if (!live) return frame;
  return {
    ...frame,
    now: (sim) => {
      const at = live(sim);
      return at ? frameAround(level, at, aspect) : null;
    },
  };
};
