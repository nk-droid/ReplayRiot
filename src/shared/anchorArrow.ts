import type { LevelDef, PlatformDef, Point } from './levels';
import type {
  ArrowKind,
  BowState,
  ShotState,
  SimulationState,
} from './simulation';

/**
 * The Anchor Arrow (stage 83, `plans/mechanics/bow_and_arrow.md` §7,
 * `chain_system.md` §3.3): a third arrow beside Stun and Resonance. It
 * flies like any bow arrow, and where it strikes wood or stone it embeds
 * and becomes a chain ring for 6 s (360 ticks). Metal and glass snap it.
 *
 * - **A ring like any other.** Every actor's hook bites it, ties at it,
 *   hauls, hangs and swings on it (`chain.ts` reads `liveAnchorRings`):
 *   rings are shared, so an older echo's anchor is yours while it lasts.
 * - **It rusts.** 360 ticks after the impact tick the head rusts through
 *   and the shaft falls (`anchor-rusted`). If its wood goes away first
 *   (a gate retracts, a crumbling slab falls) it falls with it
 *   (`anchor-fell`). Either way, every chain hooked on it or tied at it
 *   zips back to its owner (no break, no reforge).
 * - **Not recoverable.** A spent Anchor Arrow never drops as a pickup
 *   (`dropPickup` skips it), and racks don't refill it: each actor gets
 *   the chamber's `quiver.anchor` per attempt.
 * - **SWAP cycles** Stun → Resonance → Anchor through the kinds the actor
 *   still holds (`nextArrowKind`).
 * - It hosts only in the chamber's own platforms (`LevelDef.platforms`,
 *   by `PlatformDef.material`, default stone; glass style is glass, a
 *   portcullis is metal) and wooden panels (a ring, not a step). Moving
 *   decks, lifts, stalled echoes, breakable walls and the like snap it.
 * - daily-053: an ironwood panel (`PanelDef.minFlight`) takes an Anchor
 *   only from a long shot, like any arrow; a close one snaps.
 *
 * Pure state, stepped once a tick with + − × ÷ only, so the server replays
 * it exactly.
 */

/** An Anchor Arrow's ring lasts this long (6 s) from its impact tick. */
export const ANCHOR_TICKS = 360;
/** Anchor rings are chain rings with ids `anchor-<n>`. */
export const ANCHOR_ID_PREFIX = 'anchor-';

/**
 * What a platform is made of. `crystal` (stage 106): smooth geode wall, a
 * chain hook clanks off it (`chain-smooth`) and an Anchor Arrow snaps.
 */
export type PlatformMaterial = 'wood' | 'stone' | 'metal' | 'glass' | 'crystal';

/** A live Anchor Arrow ring. */
export type AnchorRing = {
  /** `anchor-<n>`: its chain ring id. */
  id: string;
  /** -1 for you, else the echo who shot it. */
  owner: number;
  /** The ring: where the head bit the surface. */
  x: number;
  y: number;
  /** Its flight direction (unit), for drawing the shaft. */
  dx: number;
  dy: number;
  /** The platform (or `panel:<id>`) it is embedded in. */
  hostId: string;
  /** The tick it struck. */
  born: number;
  /** Ticks until it rusts through. */
  ticksLeft: number;
};

export type AnchorState = {
  rings: AnchorRing[];
  next: number;
};

/** The order SWAP cycles in (Heavy: stage 111, `heavyArrow.ts`). */
export const ARROW_CYCLE: readonly ArrowKind[] = [
  'stun',
  'resonance',
  'anchor',
  'heavy',
];

/**
 * What SWAP nocks next: the next kind in the cycle that the actor still
 * holds, or the nocked kind if it holds no other. With no Anchor Arrows
 * this is the old Stun ↔ Resonance toggle.
 */
export const nextArrowKind = (bow: BowState): ArrowKind => {
  const at = ARROW_CYCLE.indexOf(bow.nocked);
  for (let k = 1; k < ARROW_CYCLE.length; k += 1) {
    const kind = ARROW_CYCLE[(at + k) % ARROW_CYCLE.length]!;
    if (bow[kind] > 0) return kind;
  }
  return bow.nocked;
};

/** Whether a chamber hands out Anchor Arrows. */
export const levelUsesAnchors = (level: LevelDef): boolean =>
  (level.quiver?.anchor ?? 0) > 0;

/** What a platform is made of (default stone). */
export const platformMaterial = (p: PlatformDef): PlatformMaterial =>
  p.material ??
  (p.style === 'glass' || p.skin === 'glass-case'
    ? 'glass'
    : p.skin === 'portcullis'
      ? 'metal'
      : 'stone');

/** Whether an Anchor Arrow embeds in this material (crystal snaps it). */
export const anchorBites = (material: PlatformMaterial): boolean =>
  material === 'wood' || material === 'stone';

/** Smooth crystal (stage 106): no hook bites it, no anchor embeds in it. */
export const isCrystal = (p: PlatformDef): boolean => p.material === 'crystal';

export const isAnchorRingId = (id: string): boolean =>
  id.startsWith(ANCHOR_ID_PREFIX);

/** The live Anchor Arrow rings (none until one strikes). */
export const liveAnchorRings = (
  state: SimulationState
): readonly AnchorRing[] => state.anchors?.rings ?? [];

/** Where an anchor ring is, or null once it has rusted or fallen. */
export const anchorRingPoint = (
  state: SimulationState,
  id: string
): Point | null => {
  const r = state.anchors?.rings.find((a) => a.id === id);
  return r ? { x: r.x, y: r.y } : null;
};

/**
 * Whether a chain hangs on (or is tied at) an anchor ring that is gone:
 * `stepChains` sends it back to its owner.
 */
export const chainOnLostAnchor = (
  state: SimulationState,
  c: {
    target: { kind: string; id: string } | null;
    tie: { kind: string; id: string } | null;
  }
): boolean => {
  const lost = (end: { kind: string; id: string } | null): boolean =>
    end !== null &&
    end.kind === 'ring' &&
    isAnchorRingId(end.id) &&
    !anchorRingPoint(state, end.id);
  return lost(c.target) || lost(c.tie);
};

type Box = { x: number; y: number; width: number; height: number };

const inside = (b: Box, x: number, y: number): boolean =>
  x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height;

/** Where the segment (px, py) → (x, y) enters box b (the struck face). */
const entryPoint = (b: Box, px: number, py: number, x: number, y: number) => {
  const dx = x - px;
  const dy = y - py;
  let t = 0;
  if (dx > 0) t = Math.max(t, (b.x - px) / dx);
  else if (dx < 0) t = Math.max(t, (b.x + b.width - px) / dx);
  if (dy > 0) t = Math.max(t, (b.y - py) / dy);
  else if (dy < 0) t = Math.max(t, (b.y + b.height - py) / dy);
  t = Math.min(1, t);
  return { x: px + dx * t, y: py + dy * t };
};

const embed = (
  state: SimulationState,
  shot: ShotState,
  hostId: string,
  at: Point
): void => {
  const st = (state.anchors ??= { rings: [], next: 1 });
  const id = `${ANCHOR_ID_PREFIX}${st.next}`;
  st.next += 1;
  const speed = Math.sqrt(shot.vx * shot.vx + shot.vy * shot.vy) || 1;
  st.rings.push({
    id,
    owner: shot.owner,
    x: at.x,
    y: at.y,
    dx: shot.vx / speed,
    dy: shot.vy / speed,
    hostId,
    born: state.tick,
    ticksLeft: ANCHOR_TICKS,
  });
  state.events.push(
    `anchor-embedded:${id}:${shot.owner}:${Math.round(at.x)}:${Math.round(at.y)}:${hostId}`
  );
};

/**
 * An Anchor Arrow's tip at (x, y) (it was at (px, py) a substep ago) in a
 * wooden panel: it bites as a ring, not a step. True when it embedded.
 */
export const anchorPanelHit = (
  state: SimulationState,
  shot: ShotState,
  px: number,
  py: number
): boolean => {
  if (shot.kind !== 'anchor') return false;
  const panel = (state.level.panels ?? []).find((pn) =>
    inside(pn, shot.x, shot.y)
  );
  if (!panel) return false;
  // daily-053: ironwood (`PanelDef.minFlight`) takes an anchor only from a
  // long shot too; a close one falls through to the ironwood snap.
  if (panel.minFlight !== undefined && shot.travelled < panel.minFlight) {
    return false;
  }
  embed(
    state,
    shot,
    `panel:${panel.id}`,
    entryPoint(panel, px, py, shot.x, shot.y)
  );
  return true;
};

/**
 * An Anchor Arrow's tip in a solid platform: wood or stone takes it (true:
 * it embedded); metal or glass snaps it (`anchor-snapped`, false: the
 * caller snaps the arrow as usual). Only the chamber's own platforms host
 * one; anything else (a moving deck, a stall, a wall that breaks) is left
 * to the caller, which snaps it.
 */
export const anchorPlatformHit = (
  state: SimulationState,
  shot: ShotState,
  px: number,
  py: number,
  solidPlatforms: readonly PlatformDef[]
): boolean => {
  if (shot.kind !== 'anchor') return false;
  const own = state.level.platforms;
  const host = solidPlatforms.find(
    (p) => p.style !== 'ledge' && own.includes(p) && inside(p, shot.x, shot.y)
  );
  if (!host) return false;
  if (!anchorBites(platformMaterial(host))) {
    state.events.push(
      `anchor-snapped:${shot.owner}:${Math.round(shot.x)}:${Math.round(shot.y)}`
    );
    return false;
  }
  embed(state, shot, host.id, entryPoint(host, px, py, shot.x, shot.y));
  return true;
};

/**
 * Anchor rings age; one whose 6 s are up rusts through, and one whose wood
 * stopped being solid falls. Call once a tick before `stepChains`, which
 * then sends home every chain on (or tied at) a ring that went.
 */
export const stepAnchors = (
  state: SimulationState,
  solidPlatforms: readonly PlatformDef[]
): void => {
  const st = state.anchors;
  if (!st || st.rings.length === 0) return;
  st.rings = st.rings.filter((r) => {
    r.ticksLeft -= 1;
    if (r.ticksLeft <= 0) {
      state.events.push(`anchor-rusted:${r.id}`);
      return false;
    }
    if (
      !r.hostId.startsWith('panel:') &&
      !solidPlatforms.some((p) => p.id === r.hostId)
    ) {
      state.events.push(`anchor-fell:${r.id}`);
      return false;
    }
    return true;
  });
};
