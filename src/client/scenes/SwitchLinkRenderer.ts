import * as Phaser from 'phaser';
import type { LevelDef, SwitchDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';

type Point = { x: number; y: number };

/**
 * Something that drives a circuit: a pressure plate, or a lever (its id is
 * its circuit; armed right is on). Where its glyph sits, and where a spark
 * leaves it.
 */
type Source = {
  id: string;
  kind: 'plate' | 'lever';
  color: number;
  glyphAt: Point;
  sparkFrom: Point;
};

/**
 * One plaque: where it sits and the plates it answers to (in order). A
 * `badge` plaque is not drawn: an upright button wall wears its own plate
 * badge there (`Game.drawBadgeWall`), and sparks still land on it.
 */
type Plaque = {
  at: Point;
  switchIds: string[];
  flash: number;
  badge?: boolean;
};

/**
 * A spark running from a pressed plate to a plaque it lights. A toured one
 * (its plaque off-screen, first press of the plate) flies slower, eased, for
 * the camera to follow.
 */
type Pulse = {
  from: Point;
  to: Point;
  color: number;
  age: number;
  dur: number;
  tour: boolean;
};

/** The part of the world on screen. */
type ViewRect = { x: number; y: number; width: number; height: number };

const SWITCH_COLOR: Record<SwitchDef['color'], number> = {
  amber: 0xffbe0b,
  cyan: 0x00f5d4,
  magenta: 0xff2a85,
};
const PLAQUE_FILL = 0x0d0820;
const PLAQUE_RIM = 0xb8893a;
const LAMP_DARK = 0x140d26;
/** World px a plaque's lamp takes, and the lamp's radius. */
const LAMP_STEP = 18;
const LAMP_R = 7;
/** Seconds a pulse takes from plate to plaque, and a plaque's flash. */
const PULSE_SEC = 0.35;
const FLASH_SEC = 0.3;
/** A toured spark's speed (world px/s) and its shortest and longest flight. */
const TOUR_SPEED = 650;
const TOUR_MIN_SEC = 0.6;
const TOUR_MAX_SEC = 1.6;
/** At most this many plaques are toured for one press. */
const TOUR_MAX = 2;

/**
 * Plates whose link the camera has shown, per chamber, for this session:
 * each plate's connection is toured on its first press only.
 */
const TOURED = new Map<string, Set<string>>();
/** World y under the HUD: plaques stay below it. */
const HUD_CLEAR_Y = 72;

/** Fields that name the plates an object answers to. */
const SINGLE_REFS = [
  'controlledBySwitchId',
  'switchId',
  'triggerSwitchId',
  'liftSwitchId',
];
const LIST_REFS = ['controlledBySwitchIds', 'switchIds', 'requiredSwitchIds'];

const num = (v: unknown): v is number => typeof v === 'number';

/** The plate ids an object names, in its own order, without repeats. */
const refsOf = (o: Record<string, unknown>, plates: Set<string>): string[] => {
  const ids: string[] = [];
  for (const k of SINGLE_REFS) {
    const v = o[k];
    if (typeof v === 'string') ids.push(v);
  }
  for (const k of LIST_REFS) {
    const v = o[k];
    if (Array.isArray(v)) {
      for (const id of v) if (typeof id === 'string') ids.push(id);
    }
  }
  return [...new Set(ids.filter((id) => plates.has(id)))];
};

/**
 * Whether a platform is an upright button wall of the default skin, which
 * wears a plate badge instead of a plaque.
 */
export const isBadgeWall = (o: Record<string, unknown>): boolean =>
  o['style'] === 'bridge' &&
  o['skin'] !== 'portcullis' &&
  num(o['width']) &&
  num(o['height']) &&
  o['height'] > o['width'] &&
  (typeof o['controlledBySwitchId'] === 'string' ||
    Array.isArray(o['controlledBySwitchIds']));

/**
 * Where an upright button wall's badge sits (the spot its plaque would
 * take): near its top, under the HUD, above its foot.
 */
export const badgeWallAnchorY = (wall: { y: number; height: number }): number =>
  Math.min(Math.max(wall.y + 22, HUD_CLEAR_Y), wall.y + wall.height - 14);

/**
 * Where an object's plaque goes: on the face of a tall gate near its top,
 * above anything wide (a bridge, a field, a box), beside a laser's emitter,
 * over a point. Always under the HUD.
 */
const anchorOf = (o: Record<string, unknown>): Point | null => {
  const rect = o['rect'] as Record<string, unknown> | undefined;
  let x: number | null = null;
  let y: number | null = null;
  let w = 0;
  let h = 0;
  if (num(o['x']) && num(o['y']) && num(o['width']) && num(o['height'])) {
    x = o['x'];
    y = o['y'];
    w = o['width'];
    h = o['height'];
  } else if (rect && num(rect['x']) && num(rect['y'])) {
    x = rect['x'];
    y = rect['y'];
    w = num(rect['w']) ? rect['w'] : 0;
    h = num(rect['h']) ? rect['h'] : 0;
  } else if (num(o['x1']) && num(o['y1'])) {
    return { x: o['x1'] + 20, y: Math.max(HUD_CLEAR_Y, o['y1'] + 12) };
  } else if (num(o['x']) && num(o['y'])) {
    return { x: o['x'], y: Math.max(HUD_CLEAR_Y, o['y'] - 26) };
  }
  if (x === null || y === null) return null;
  if (h > w * 1.5) {
    const top = Math.max(y + 22, HUD_CLEAR_Y);
    return { x: x + w / 2, y: Math.min(top, y + h - 14) };
  }
  const above = y - 16;
  return { x: x + w / 2, y: above >= HUD_CLEAR_Y ? above : y + h + 16 };
};

/** Distinct small glyphs, one per plate in a chamber (they repeat after 10). */
const GLYPH_COUNT = 10;

/** Draws glyph `i` centred on (cx, cy), about 2r across. */
const drawGlyph = (
  g: Phaser.GameObjects.Graphics,
  i: number,
  cx: number,
  cy: number,
  r: number,
  color: number,
  alpha: number
): void => {
  const poly = (pts: Array<[number, number]>): void => {
    g.fillPoints(
      pts.map(([px, py]) => new Phaser.Math.Vector2(cx + px * r, cy + py * r)),
      true
    );
  };
  g.fillStyle(color, alpha);
  g.lineStyle(1.5, color, alpha);
  switch (i % GLYPH_COUNT) {
    case 0: // diamond
      poly([
        [0, -1.2],
        [1, 0],
        [0, 1.2],
        [-1, 0],
      ]);
      break;
    case 1: // triangle
      poly([
        [0, -1.1],
        [1.05, 0.85],
        [-1.05, 0.85],
      ]);
      break;
    case 2: // disc
      g.fillCircle(cx, cy, r);
      break;
    case 3: // square
      g.fillRect(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7);
      break;
    case 4: {
      // star
      const pts: Array<[number, number]> = [];
      for (let k = 0; k < 10; k += 1) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const rr = k % 2 === 0 ? 1.2 : 0.5;
        pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      poly(pts);
      break;
    }
    case 5: // plus
      g.fillRect(cx - r * 0.3, cy - r, r * 0.6, r * 2);
      g.fillRect(cx - r, cy - r * 0.3, r * 2, r * 0.6);
      break;
    case 6: {
      // hexagon
      const pts: Array<[number, number]> = [];
      for (let k = 0; k < 6; k += 1) {
        const a = (k * Math.PI) / 3;
        pts.push([Math.cos(a), Math.sin(a)]);
      }
      poly(pts);
      break;
    }
    case 7: // ring
      g.strokeCircle(cx, cy, r * 0.85);
      break;
    case 8: // down triangle
      poly([
        [0, 1.1],
        [1.05, -0.85],
        [-1.05, -0.85],
      ]);
      break;
    default: // two bars
      g.fillRect(cx - r, cy - r * 0.75, r * 2, r * 0.5);
      g.fillRect(cx - r, cy + r * 0.25, r * 2, r * 0.5);
      break;
  }
};

/**
 * Plates, levers and what they drive, without wires: each plate or lever
 * carries a glyph in its colour, and everything it controls wears a small
 * brass plaque with one lamp per plate or lever it needs, marked with that
 * glyph and lit while its circuit is on. Pressing a plate (or flipping a
 * lever either way) sends a spark to each of its plaques. Presentation
 * only: the engine owns every rule.
 */
export class SwitchLinkRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly sources = new Map<string, Source>();
  private readonly glyphOf = new Map<string, number>();
  private readonly plaques: Plaque[] = [];
  /** Plates that open something (the others carry no glyph). */
  private readonly linked = new Set<string>();
  private readonly wasOn = new Map<string, boolean>();
  private pulses: Pulse[] = [];
  /** Toured sparks still to show, in order (the camera's queue). */
  private tours: Pulse[] = [];
  private clock = 0;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return level.switches.length > 0 || (level.levers?.length ?? 0) > 0;
  }

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.g = scene.add.graphics().setDepth(13.5);
    this.fx = scene.add.graphics().setDepth(21);
    for (const sw of level.switches) {
      // Daily 80: a ceiling plate's glyph hangs under it.
      const face = sw.ceiling ? 16 : 0;
      this.sources.set(sw.id, {
        id: sw.id,
        kind: 'plate',
        color: SWITCH_COLOR[sw.color],
        glyphAt: { x: sw.x + sw.width / 2, y: sw.y - 7 + face },
        sparkFrom: { x: sw.x + sw.width / 2, y: sw.y - 8 + face },
      });
    }
    for (const lv of level.levers ?? []) {
      this.sources.set(lv.id, {
        id: lv.id,
        kind: 'lever',
        color: SWITCH_COLOR.amber,
        glyphAt: { x: lv.x + 18, y: lv.y - 5 },
        sparkFrom: { x: lv.x, y: lv.y - 30 },
      });
    }
    [...this.sources.keys()].forEach((id, i) => {
      this.glyphOf.set(id, i % GLYPH_COUNT);
    });
    this.collectPlaques();
  }

  /** Every object in the level that names a plate or lever gets a plaque. */
  private collectPlaques(): void {
    const plates = new Set(this.sources.keys());
    const addIds = (ids: string[], at: Point | null, badge = false): void => {
      if (ids.length === 0 || !at) return;
      // A door built of several pieces wears one plaque.
      const twin = this.plaques.find(
        (p) =>
          p.switchIds.join() === ids.join() &&
          Math.hypot(p.at.x - at.x, p.at.y - at.y) < 60
      );
      if (twin) return;
      this.plaques.push({ at, switchIds: ids, flash: -1, badge });
      for (const id of ids) this.linked.add(id);
    };
    const add = (o: Record<string, unknown>, at: Point | null): void => {
      if (isBadgeWall(o)) {
        const wall = o as {
          x: number;
          y: number;
          width: number;
          height: number;
        };
        addIds(
          refsOf(o, plates),
          { x: wall.x + wall.width / 2, y: badgeWallAnchorY(wall) },
          true
        );
        return;
      }
      addIds(refsOf(o, plates), at);
    };
    for (const [key, value] of Object.entries(this.level)) {
      if (key === 'switches' || key === 'levers' || !Array.isArray(value)) {
        continue;
      }
      for (const item of value) {
        if (item && typeof item === 'object') {
          const o = item as Record<string, unknown>;
          add(o, anchorOf(o));
        }
      }
    }
    const exit = this.level.exit as unknown as Record<string, unknown>;
    add(exit, anchorOf(exit));
    // A lever's own target list (what its old wires ran to).
    const platformById = new Map(this.level.platforms.map((pl) => [pl.id, pl]));
    for (const lv of this.level.levers ?? []) {
      for (const id of lv.targets ?? []) {
        const p = platformById.get(id);
        if (p)
          addIds([lv.id], anchorOf(p as unknown as Record<string, unknown>));
      }
    }
    // A beacon that lights only while plates are held.
    for (const seg of this.level.segments ?? []) {
      if (!seg.beacon || !seg.requires) continue;
      add(seg.requires as Record<string, unknown>, {
        x: seg.beacon.x,
        y: Math.max(HUD_CLEAR_Y, seg.beacon.y - 84),
      });
    }
  }

  /**
   * `view` is what's on screen; with `allowTours`, a plate's first press
   * queues a tour of each of its plaques that is off-screen.
   */
  public update(
    sim: SimulationState,
    dtSec: number,
    view: ViewRect | null = null,
    allowTours = false
  ): void {
    this.clock += dtSec;
    const g = this.g;
    const fx = this.fx;
    g.clear();
    fx.clear();

    // Presses since last frame: a spark runs to each plaque it lights.
    const toured = TOURED.get(this.level.id) ?? new Set<string>();
    TOURED.set(this.level.id, toured);
    for (const [id, src] of this.sources) {
      const on = Boolean(sim.activeSwitches[id]);
      const prev = this.wasOn.get(id);
      this.wasOn.set(id, on);
      // A plate's press, or a lever's flip either way (not its start).
      const fired =
        prev !== undefined &&
        this.linked.has(id) &&
        (src.kind === 'lever' ? on !== prev : on && !prev);
      if (fired) {
        const from = src.sparkFrom;
        const firstPress = allowTours && !toured.has(id);
        for (const p of this.plaques) {
          if (!p.switchIds.includes(id)) continue;
          const offScreen = view !== null && !inView(view, p.at);
          const tour = firstPress && offScreen && this.tours.length < TOUR_MAX;
          const dist = Math.hypot(p.at.x - from.x, p.at.y - from.y);
          const pulse: Pulse = {
            from,
            to: p.at,
            color: src.color,
            age: 0,
            dur: tour
              ? Math.min(
                  TOUR_MAX_SEC,
                  Math.max(TOUR_MIN_SEC, dist / TOUR_SPEED)
                )
              : PULSE_SEC,
            tour,
          };
          this.pulses.push(pulse);
          if (tour) this.tours.push(pulse);
        }
        if (firstPress) toured.add(id);
      }
    }

    for (const [id, src] of this.sources) {
      if (!this.linked.has(id)) continue;
      if (view !== null && !inMarginView(view, src.glyphAt, 24)) continue;
      this.drawSourceGlyph(src, Boolean(sim.activeSwitches[id]));
    }
    for (const p of this.plaques) {
      if (view !== null && !inMarginView(view, p.at, 48)) {
        if (p.flash >= 0) {
          p.flash += dtSec;
          if (p.flash > FLASH_SEC) p.flash = -1;
        }
        continue;
      }
      this.drawPlaque(sim, p, dtSec);
    }
    this.drawPulses(dtSec);
  }

  /** A plate's or lever's glyph, bright while its circuit is on. */
  private drawSourceGlyph(src: Source, on: boolean): void {
    const g = this.g;
    const { x: cx, y: cy } = src.glyphAt;
    g.fillStyle(LAMP_DARK, 0.75);
    g.fillCircle(cx, cy, 6);
    drawGlyph(
      g,
      this.glyphOf.get(src.id) ?? 0,
      cx,
      cy,
      4,
      src.color,
      on ? 1 : 0.7
    );
  }

  private drawPlaque(sim: SimulationState, p: Plaque, dtSec: number): void {
    if (p.badge) {
      // The wall's own badge stands here: only flash where a pulse lands.
      if (p.flash >= 0) {
        const t = p.flash / FLASH_SEC;
        this.fx.lineStyle(2, 0xffffff, 0.8 * (1 - t));
        this.fx.strokeRoundedRect(
          p.at.x - 12 - 3 * t,
          p.at.y - 12 - 3 * t,
          24 + 6 * t,
          24 + 6 * t,
          6
        );
        p.flash += dtSec;
        if (p.flash > FLASH_SEC) p.flash = -1;
      }
      return;
    }
    const g = this.g;
    const n = p.switchIds.length;
    const w = n * LAMP_STEP + 4;
    const x0 = p.at.x - w / 2;
    const y0 = p.at.y - 10;
    g.fillStyle(PLAQUE_FILL, 0.88);
    g.fillRoundedRect(x0, y0, w, 20, 5);
    g.lineStyle(1, PLAQUE_RIM, 0.85);
    g.strokeRoundedRect(x0, y0, w, 20, 5);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 4);
    p.switchIds.forEach((id, k) => {
      const src = this.sources.get(id);
      if (!src) return;
      const color = src.color;
      const on = Boolean(sim.activeSwitches[id]);
      const cx = x0 + 2 + LAMP_STEP * k + LAMP_STEP / 2;
      const cy = p.at.y;
      if (on) {
        g.fillStyle(color, 0.18 + 0.12 * pulse);
        g.fillCircle(cx, cy, LAMP_R + 4);
        g.fillStyle(color, 0.95);
        g.fillCircle(cx, cy, LAMP_R);
      } else {
        g.fillStyle(LAMP_DARK, 1);
        g.fillCircle(cx, cy, LAMP_R);
        g.lineStyle(1, color, 0.55);
        g.strokeCircle(cx, cy, LAMP_R);
      }
      const glyph = this.glyphOf.get(id) ?? 0;
      drawGlyph(g, glyph, cx, cy, 4, on ? LAMP_DARK : color, on ? 1 : 0.8);
    });
    // The flash where a pulse lands.
    if (p.flash >= 0) {
      const t = p.flash / FLASH_SEC;
      this.fx.lineStyle(2, 0xffffff, 0.8 * (1 - t));
      this.fx.strokeRoundedRect(
        x0 - 3 * t,
        y0 - 3 * t,
        w + 6 * t,
        20 + 6 * t,
        6
      );
      p.flash += dtSec;
      if (p.flash > FLASH_SEC) p.flash = -1;
    }
  }

  /** Sparks arc from plate to plaque, then the plaque flashes. */
  private drawPulses(dtSec: number): void {
    const fx = this.fx;
    for (let i = this.pulses.length - 1; i >= 0; i -= 1) {
      const s = this.pulses[i]!;
      s.age += dtSec;
      const u = Math.min(1, s.age / s.dur);
      for (let k = 4; k >= 0; k -= 1) {
        const p = pulseAt(s, Math.max(0, u - k * 0.05));
        fx.fillStyle(s.color, 0.9 - k * 0.17);
        fx.fillCircle(p.x, p.y, 3.5 - k * 0.5);
      }
      if (u >= 1) {
        const plaque = this.plaques.find((p) => p.at === s.to);
        if (plaque) plaque.flash = 0;
        this.pulses.splice(i, 1);
      }
    }
  }

  /**
   * The toured spark the camera should show now: where it is, and whether
   * it has landed on its plaque. Null when nothing is queued.
   */
  public tourTarget(): { at: Point; arrived: boolean } | null {
    const head = this.tours[0];
    if (!head) return null;
    const u = Math.min(1, head.age / head.dur);
    return { at: pulseAt(head, u), arrived: u >= 1 };
  }

  /** The camera is done with the current tour. */
  public finishTour(): void {
    this.tours.shift();
  }

  public destroy(): void {
    this.g.destroy();
    this.fx.destroy();
  }
}

/** Whether a point is on screen, with an outer cull margin. */
const inMarginView = (v: ViewRect, p: Point, margin: number): boolean =>
  p.x + margin >= v.x &&
  p.x - margin <= v.x + v.width &&
  p.y + margin >= v.y &&
  p.y - margin <= v.y + v.height;

/** Whether a point is on screen, with a small inset margin. */
const inView = (v: ViewRect, p: Point): boolean =>
  p.x > v.x + 24 &&
  p.x < v.x + v.width - 24 &&
  p.y > v.y + 24 &&
  p.y < v.y + v.height - 24;

/**
 * Where a spark is at progress u (0..1): an arc from plate to plaque. A
 * toured spark eases in and out so the camera can follow it smoothly.
 */
const pulseAt = (s: Pulse, u: number): Point => {
  const t = s.tour
    ? u < 0.5
      ? 4 * u * u * u
      : 1 - Math.pow(-2 * u + 2, 3) / 2
    : u;
  const lift = Math.min(
    90,
    Math.hypot(s.to.x - s.from.x, s.to.y - s.from.y) * 0.25
  );
  return {
    x: s.from.x + (s.to.x - s.from.x) * t,
    y: s.from.y + (s.to.y - s.from.y) * t - Math.sin(Math.PI * t) * lift,
  };
};
