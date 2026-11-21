import * as Phaser from 'phaser';
import {
  LANTERN_LIGHT_RADIUS,
  LANTERN_LIT_TICKS,
  gloomZoneActive,
  inGloom,
  lanternActive,
  lanternTicksLeft,
  levelUsesGloom,
  lightSources,
  type GloomZoneDef,
  type LanternDef,
  type LightSource,
} from '../../shared/gloom';
import type { LevelDef, Point } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  isPlatformSolid,
  type SimulationState,
} from '../../shared/simulation';

type ViewRect = { x: number; y: number; width: number; height: number };

/** A lantern's strike: a warm ring sweeping out to its light radius. */
type Flare = { x: number; y: number; radius: number; age: number };

// Gloom #0c0818 at 95 % (the spec says 92 %, which let bright beams show
// through); moonlit outlines; frost-chalk; lantern gold.
const DARK = 0x0c0818;
const DARK_ALPHA = 0.95;
const FEATHER = 24;
const MOON = 0xb8c8ff;
const MOON_DIM = 0x7f8fd0;
const CHALK = 0xe8f0ff;
const EYE = 0xff2a4a;
const CAGE = 0x2e2a44;
const CRYSTAL_DARK = 0x4f417e;
const LANTERN_CORE = 0xfff1c4;
const LANTERN_RIM = 0xffd27a;
const PLATE = 0xffbe0b;

/** Darkness sits over the whole world (fx is 25); its outlines above it. */
const DARK_DEPTH = 26;
const ABOVE_DEPTH = 26.5;
const FLARE_SECONDS = 0.35;

/**
 * Frost-chalk memory: hazards seen in a light, per chamber, for the rest of
 * the session (never in the run payload).
 */
const chalked = new Map<string, Set<string>>();

const chalkFor = (levelId: string): Set<string> => {
  let set = chalked.get(levelId);
  if (!set) {
    set = new Set();
    chalked.set(levelId, set);
  }
  return set;
};

/** Render gloom mask at half resolution and scale 2x (4x fewer pixel fills). */
const DARK_RES_SCALE = 0.5;

/** A soft round brush the size of a light (solid core, feathered edge). */
const brushKey = (
  scene: Phaser.Scene,
  radius: number,
  feather: number
): string => {
  const r = Math.max(4, Math.round(radius));
  const f = Math.max(2, Math.round(feather));
  const key = `gloom-light-hr-${r}-${f}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, r * 2, r * 2);
  if (!tex) return key;
  const ctx = tex.getContext();
  const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
  const core = Math.max(0, (r - f) / r);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(core, 'rgba(255,255,255,1)');
  grad.addColorStop(core + (1 - core) * 0.5, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, r * 2, r * 2);
  tex.refresh();
  return key;
};

const near = (lights: LightSource[], x: number, y: number, inset: number) =>
  lights.some((l) => {
    const r = Math.max(0, l.radius - inset);
    return (x - l.x) ** 2 + (y - l.y) ** 2 <= r * r;
  });

/**
 * Gloom zones and lantern crystals (`shared/gloom.ts`), presentation only.
 * Inside an active zone a darkness mask covers the world, with soft holes
 * at every light: each live actor (80 px), each lit lantern (200 px), each
 * lit brazier (120 px). Over the darkness it draws what always reads in the
 * dark: the terrain as moonlit outlines, plates and live wires, the exit,
 * the lantern crystals, a sentinel's red eye (shut while it sleeps), a
 * humming glint on a live laser's emitter, and frost-chalk outlines of every
 * spike strip and beam that has once been in a light.
 */
export class GloomRenderer {
  private readonly scene: Phaser.Scene;
  private readonly level: LevelDef;
  private readonly dark: Phaser.GameObjects.RenderTexture;
  private readonly above: Phaser.GameObjects.Graphics;
  private readonly seen: Set<string>;
  private flares: Flare[] = [];
  private clock = 0;
  private rtW = 0;
  private rtH = 0;

  constructor(scene: Phaser.Scene, level: LevelDef) {
    this.scene = scene;
    this.level = level;
    this.seen = chalkFor(level.id);
    this.dark = scene.add
      .renderTexture(0, 0, 64, 64)
      .setOrigin(0, 0)
      .setScale(1 / DARK_RES_SCALE)
      .setDepth(DARK_DEPTH);
    this.above = scene.add.graphics().setDepth(ABOVE_DEPTH);
  }

  public static wanted(level: LevelDef): boolean {
    return levelUsesGloom(level);
  }

  /** A struck lantern flares. */
  public onEvent(ev: string): void {
    const [kind, id] = ev.split(':');
    if (kind !== 'lantern-lit') return;
    const def = this.level.lanterns?.find((l) => l.id === id);
    if (!def) return;
    this.flares.push({
      x: def.x,
      y: def.y,
      radius: def.lightRadius ?? LANTERN_LIGHT_RADIUS,
      age: 0,
    });
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const lights = lightSources(sim);
    const zones = (sim.level.gloom ?? []).filter((z) =>
      gloomZoneActive(sim, z)
    );
    this.drawDarkness(zones, lights, view, sim);
    this.rememberChalk(sim, lights);

    const g = this.above;
    g.clear();
    if (zones.length > 0) {
      this.drawTerrain(g, sim, view);
      this.drawChalk(g, sim);
      this.drawEyes(g, sim, lights);
      this.drawHums(g, sim, lights);
    }
    this.drawLanterns(g, sim);
    this.drawFlares(g, dtSec);
  }

  public destroy(): void {
    this.dark.destroy();
    this.above.destroy();
    this.flares = [];
  }

  // ---------------------------------------------------------------------------
  // The darkness mask

  private drawDarkness(
    zones: GloomZoneDef[],
    lights: LightSource[],
    view: ViewRect,
    sim: SimulationState
  ): void {
    const rt = this.dark;
    if (zones.length === 0) {
      rt.setVisible(false);
      return;
    }
    rt.setVisible(true);
    const ox = Math.floor(view.x);
    const oy = Math.floor(view.y);
    const w = Math.ceil(view.width * DARK_RES_SCALE) + 2;
    const h = Math.ceil(view.height * DARK_RES_SCALE) + 2;
    if (w !== this.rtW || h !== this.rtH) {
      rt.resize(w, h);
      this.rtW = w;
      this.rtH = h;
    }
    rt.setPosition(ox, oy);
    rt.clear();
    const worldW = Math.max(sim.level.width ?? 960, 960);
    const worldH = Math.max(sim.level.height ?? 540, 540);
    for (const z of zones) {
      this.fillClipped(z.x - ox, z.y - oy, z.w, z.h, DARK_ALPHA);
      // A soft edge where the zone meets light (not at the world's edge).
      const steps = 6;
      const s = FEATHER / steps;
      for (let i = 0; i < steps; i += 1) {
        const a = DARK_ALPHA * (1 - (i + 1) / (steps + 1));
        const d = s * i;
        if (z.x > 0) this.fillClipped(z.x - d - s - ox, z.y - oy, s, z.h, a);
        if (z.x + z.w < worldW)
          this.fillClipped(z.x + z.w + d - ox, z.y - oy, s, z.h, a);
        if (z.y > 0) this.fillClipped(z.x - ox, z.y - d - s - oy, z.w, s, a);
        if (z.y + z.h < worldH)
          this.fillClipped(z.x - ox, z.y + z.h + d - oy, z.w, s, a);
      }
    }
    const tex = rt.texture;
    const erasable =
      tex instanceof Phaser.Textures.DynamicTexture ? tex : null;
    for (const l of lights) {
      if (
        l.x + l.radius < view.x ||
        l.x - l.radius > view.x + view.width ||
        l.y + l.radius < view.y ||
        l.y - l.radius > view.y + view.height
      ) {
        continue;
      }
      const key = brushKey(
        this.scene,
        l.radius * DARK_RES_SCALE,
        FEATHER * DARK_RES_SCALE
      );
      // A lantern in its last second flickers.
      let alpha = 1;
      if (l.kind === 'lantern') {
        const left = lanternTicksLeft(sim, l.id);
        if (left > 0 && left <= 60 && Math.floor(left / 6) % 2 === 0) {
          alpha = 0.7;
        }
      }
      erasable?.erase(
        key,
        (l.x - ox) * DARK_RES_SCALE,
        (l.y - oy) * DARK_RES_SCALE,
        alpha
      );
    }
    rt.render();
  }

  /** Fills a rect of the darkness, clipped to the half-res texture. */
  private fillClipped(
    x: number,
    y: number,
    w: number,
    h: number,
    alpha: number
  ): void {
    const sx = x * DARK_RES_SCALE;
    const sy = y * DARK_RES_SCALE;
    const sw = w * DARK_RES_SCALE;
    const sh = h * DARK_RES_SCALE;
    const x0 = Math.max(0, sx);
    const y0 = Math.max(0, sy);
    const x1 = Math.min(this.rtW, sx + sw);
    const y1 = Math.min(this.rtH, sy + sh);
    if (x1 <= x0 || y1 <= y0) return;
    this.dark.fill(DARK, alpha, x0, y0, x1 - x0, y1 - y0);
  }

  // ---------------------------------------------------------------------------
  // What always reads in the dark

  private drawTerrain(
    g: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    view: ViewRect
  ): void {
    const { level } = sim;
    const inView = (x: number, y: number, w: number, h: number) =>
      x + w >= view.x - 4 &&
      x <= view.x + view.width + 4 &&
      y + h >= view.y - 4 &&
      y <= view.y + view.height + 4;
    const zoneTouch = (x: number, y: number, w: number, h: number) =>
      (level.gloom ?? []).some(
        (z) =>
          gloomZoneActive(sim, z) &&
          x < z.x + z.w &&
          x + w > z.x &&
          y < z.y + z.h &&
          y + h > z.y
      );

    for (const p of level.platforms) {
      if (!inView(p.x, p.y, p.width, p.height)) continue;
      if (!zoneTouch(p.x, p.y, p.width, p.height)) continue;
      if (!isPlatformSolid(p, sim.activeSwitches, sim.crumbles)) continue;
      if (p.style === 'ledge') {
        g.lineStyle(2, MOON, 0.6);
        g.lineBetween(p.x, p.y, p.x + p.width, p.y);
        g.lineStyle(1.2, MOON_DIM, 0.3);
        g.lineBetween(p.x + 4, p.y + 8, p.x + p.width - 4, p.y + 8);
        continue;
      }
      if (p.controlledBySwitchId && p.style === 'bridge') {
        // A gate: its bars, so you can see it's shut.
        g.lineStyle(1.6, MOON, 0.55);
        g.strokeRect(p.x + 1, p.y, p.width - 2, p.height);
        for (let bx = p.x + 8; bx < p.x + p.width - 4; bx += 8) {
          g.lineBetween(bx, p.y + 2, bx, p.y + p.height - 2);
        }
        continue;
      }
      g.lineStyle(1.4, MOON_DIM, 0.32);
      g.strokeRect(p.x, p.y, p.width, p.height);
      // Moonlight catches the walkable top and the roof's underside.
      g.lineStyle(2, MOON, 0.55);
      if (p.y > 0) g.lineBetween(p.x, p.y, p.x + p.width, p.y);
      g.lineBetween(p.x, p.y + p.height, p.x + p.width, p.y + p.height);
    }

    // Plates (glowing while held) and their wires while live.
    for (const sw of level.switches) {
      if (!zoneTouch(sw.x, sw.y - 8, sw.width, 8)) continue;
      const on = Boolean(sim.activeSwitches[sw.id]);
      if (on && sw.wirePoints.length >= 2) {
        g.lineStyle(2, PLATE, 0.45);
        g.beginPath();
        g.moveTo(sw.wirePoints[0]!.x, sw.wirePoints[0]!.y);
        for (const pt of sw.wirePoints.slice(1)) g.lineTo(pt.x, pt.y);
        g.strokePath();
      }
      g.lineStyle(1.6, on ? PLATE : MOON, on ? 0.85 : 0.5);
      g.strokeRect(sw.x + 2, sw.y - 6, sw.width - 4, 6);
      if (on) {
        g.fillStyle(PLATE, 0.35);
        g.fillRect(sw.x + 2, sw.y - 6, sw.width - 4, 6);
      }
    }

    // Crates and statues are things you stand on.
    for (const c of sim.crates) {
      if (!zoneTouch(c.x, c.y, c.size, c.size)) continue;
      g.lineStyle(1.4, MOON, 0.45);
      g.strokeRect(c.x, c.y, c.size, c.size);
    }
    for (const ghost of sim.ghosts) {
      if (ghost.fate !== 'petrified') continue;
      if (!zoneTouch(ghost.x, ghost.y, ACTOR_WIDTH, ACTOR_HEIGHT)) continue;
      g.lineStyle(1.4, MOON, 0.45);
      g.strokeRoundedRect(
        ghost.x + 2,
        ghost.y,
        ACTOR_WIDTH - 4,
        ACTOR_HEIGHT,
        6
      );
    }

    // The way out.
    const ex = level.exit;
    if (zoneTouch(ex.x - ex.width / 2, ex.y - ex.height, ex.width, ex.height)) {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
      g.lineStyle(2, MOON, 0.55);
      g.strokeRoundedRect(ex.x - 26, ex.y - 78, 52, 78, {
        tl: 24,
        tr: 24,
        bl: 0,
        br: 0,
      });
      g.fillStyle(0x7fe7ff, 0.08 + 0.06 * pulse);
      g.fillRoundedRect(ex.x - 22, ex.y - 74, 44, 74, {
        tl: 20,
        tr: 20,
        bl: 0,
        br: 0,
      });
    }
  }

  /** Spike strips and beams that have once been in a light stay chalked. */
  private rememberChalk(sim: SimulationState, lights: LightSource[]): void {
    const { level } = sim;
    for (const sp of level.spikes) {
      const key = `s:${sp.id}`;
      if (this.seen.has(key)) continue;
      const y = sp.orientation === 'down' ? sp.y + 7 : sp.y - 7;
      for (let x = sp.x + 4; x <= sp.x + sp.width - 4; x += 16) {
        if (near(lights, x, y, 10)) {
          this.seen.add(key);
          break;
        }
      }
    }
    for (const ls of level.lasers) {
      const key = `l:${ls.id}`;
      if (this.seen.has(key) || ls.reflect) continue;
      for (const pt of beamSamples(ls.x1, ls.y1, ls.x2, ls.y2)) {
        if (near(lights, pt.x, pt.y, 10)) {
          this.seen.add(key);
          break;
        }
      }
    }
  }

  private drawChalk(
    g: Phaser.GameObjects.Graphics,
    sim: SimulationState
  ): void {
    const { level } = sim;
    for (const sp of level.spikes) {
      if (!this.seen.has(`s:${sp.id}`)) continue;
      if (!inGloom(sim, sp.x + sp.width / 2, sp.y - 6)) continue;
      const down = sp.orientation === 'down';
      const base = sp.y;
      const tip = down ? sp.y + 13 : sp.y - 13;
      g.lineStyle(1.3, CHALK, 0.4);
      g.beginPath();
      g.moveTo(sp.x, base);
      const teeth = Math.max(1, Math.round(sp.width / 12));
      const step = sp.width / teeth;
      for (let i = 0; i < teeth; i += 1) {
        g.lineTo(sp.x + step * (i + 0.5), tip);
        g.lineTo(sp.x + step * (i + 1), base);
      }
      g.strokePath();
    }
    for (const ls of level.lasers) {
      if (!this.seen.has(`l:${ls.id}`) || ls.reflect) continue;
      if (!inGloom(sim, ls.x1, ls.y1 + 20)) continue;
      g.lineStyle(1.2, CHALK, 0.4);
      g.strokeRect(ls.x1 - 9, ls.y1, 18, 30);
      g.strokeRect(ls.x2 - 12, ls.y2 - 5, 24, 5);
      g.lineStyle(1.2, CHALK, 0.3);
      for (const [a, b] of dashes(ls.x1, ls.y1 + 32, ls.x2, ls.y2 - 6, 9, 7)) {
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
  }

  /** A sentinel in the dark is only its red eye, shut while it sleeps. */
  private drawEyes(
    g: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    lights: LightSource[]
  ): void {
    for (const sen of sim.sentinels) {
      if (sen.stunTicks > 0 || sen.chained?.gone) continue;
      if (!inGloom(sim, sen.x, sen.y)) continue;
      if (near(lights, sen.x, sen.y, 0)) continue;
      const face = sen.vx > 0 ? 1 : sen.vx < 0 ? -1 : 0;
      const ex = sen.x + face * 5;
      const ey = sen.y - 5;
      const flick = 0.85 + 0.15 * Math.sin(this.clock * 9 + sen.x * 0.01);
      g.fillStyle(EYE, 0.16 * flick);
      g.fillCircle(ex, ey, 11);
      g.fillStyle(EYE, 0.4 * flick);
      g.fillCircle(ex, ey, 5.5);
      g.fillStyle(0xffd0d6, 0.95);
      g.fillCircle(ex, ey, 2.2);
    }
  }

  /** A live beam's emitter hums in the dark: a red glint and two ripples. */
  private drawHums(
    g: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    lights: LightSource[]
  ): void {
    for (const ls of sim.level.lasers) {
      if (ls.reflect || !sim.activeLasers[ls.id]) continue;
      const ey = ls.y1 + 14;
      if (!inGloom(sim, ls.x1, ey)) continue;
      if (near(lights, ls.x1, ey, 0)) continue;
      const t = (this.clock * 2.2) % 1;
      g.fillStyle(EYE, 0.55);
      g.fillCircle(ls.x1, ey, 2.4);
      for (const k of [t, (t + 0.5) % 1]) {
        g.lineStyle(1.2, EYE, 0.45 * (1 - k));
        g.beginPath();
        g.arc(ls.x1, ey, 5 + 12 * k, 0.15 * Math.PI, 0.85 * Math.PI, false);
        g.strokePath();
      }
    }
  }

  private drawLanterns(
    g: Phaser.GameObjects.Graphics,
    sim: SimulationState
  ): void {
    for (const def of sim.level.lanterns ?? []) {
      this.drawLantern(g, sim, def);
    }
  }

  /** A crystal in a black-iron cage on a hook: violet, or gold while lit. */
  private drawLantern(
    g: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    def: LanternDef
  ): void {
    const { x, y } = def;
    const active = lanternActive(sim, def);
    const left = lanternTicksLeft(sim, def.id);
    const fading = left > 0 && left <= 60 && Math.floor(left / 6) % 2 === 0;
    const scale = Math.max(1, (def.radius ?? 14) / 14);
    const hw = 8 * scale;
    const hh = 13 * scale;
    // Hook and cage.
    g.lineStyle(1.6, CAGE, active ? 1 : 0.5);
    g.lineBetween(x, y - hh - 6, x, y - hh);
    if (left > 0) {
      const glow = fading ? 0.5 : 1;
      const breathe = 0.85 + 0.15 * Math.sin(this.clock * 6);
      g.fillStyle(LANTERN_RIM, 0.12 * glow * breathe);
      g.fillCircle(x, y, 30 * scale);
      g.fillStyle(LANTERN_RIM, 0.22 * glow);
      g.fillCircle(x, y, 17 * scale);
    }
    const crystal = [
      { x, y: y - hh },
      { x: x + hw, y: y - hh * 0.25 },
      { x: x + hw * 0.6, y: y + hh },
      { x: x - hw * 0.6, y: y + hh },
      { x: x - hw, y: y - hh * 0.25 },
    ];
    if (left > 0) {
      g.fillStyle(fading ? LANTERN_RIM : LANTERN_CORE, 1);
    } else {
      const shimmer = 0.7 + 0.2 * Math.sin(this.clock * 2 + x * 0.05);
      g.fillStyle(CRYSTAL_DARK, active ? shimmer : 0.35);
    }
    tracePath(g, crystal);
    g.fillPath();
    g.lineStyle(1.4, left > 0 ? LANTERN_RIM : CAGE, active ? 1 : 0.5);
    tracePath(g, crystal);
    g.strokePath();
    // Cage bars over the crystal.
    g.lineStyle(1.2, CAGE, active ? 0.95 : 0.45);
    g.lineBetween(x - hw, y - hh * 0.25, x + hw, y - hh * 0.25);
    g.lineBetween(x - hw * 0.8, y + hh * 0.45, x + hw * 0.8, y + hh * 0.45);
    // How long it has left: a thin arc under it.
    if (left > 0) {
      const lit = def.litTicks ?? LANTERN_LIT_TICKS;
      g.lineStyle(1.6, LANTERN_RIM, 0.7);
      g.beginPath();
      g.arc(
        x,
        y,
        hh + 5,
        Math.PI / 2 - Math.PI * (left / lit),
        Math.PI / 2 + Math.PI * (left / lit),
        false
      );
      g.strokePath();
    }
  }

  private drawFlares(g: Phaser.GameObjects.Graphics, dtSec: number): void {
    this.flares = this.flares.filter((f) => f.age < FLARE_SECONDS);
    for (const f of this.flares) {
      f.age += dtSec;
      const k = Math.min(1, f.age / FLARE_SECONDS);
      g.lineStyle(3 * (1 - k) + 1, LANTERN_RIM, 0.7 * (1 - k));
      g.strokeCircle(f.x, f.y, 12 + (f.radius - 12) * k);
      g.fillStyle(LANTERN_CORE, 0.5 * (1 - k));
      g.fillCircle(f.x, f.y, 10 + 10 * k);
    }
  }
}

/** A closed path through the points (fill or stroke it next). */
const tracePath = (g: Phaser.GameObjects.Graphics, pts: Point[]): void => {
  g.beginPath();
  g.moveTo(pts[0]!.x, pts[0]!.y);
  for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
  g.closePath();
};

/** Points every 20 px along a beam (for chalk memory). */
const beamSamples = (
  x1: number,
  y1: number,
  x2: number,
  y2: number
): Point[] => {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(1, Math.ceil(len / 20));
  const out: Point[] = [];
  for (let i = 0; i <= n; i += 1) {
    out.push({ x: x1 + ((x2 - x1) * i) / n, y: y1 + ((y2 - y1) * i) / n });
  }
  return out;
};

/** Dash segments along a line. */
const dashes = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  on: number,
  off: number
): Array<[Point, Point]> => {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len <= 0) return [];
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const out: Array<[Point, Point]> = [];
  for (let d = 0; d < len; d += on + off) {
    const e = Math.min(len, d + on);
    out.push([
      { x: x1 + ux * d, y: y1 + uy * d },
      { x: x1 + ux * e, y: y1 + uy * e },
    ]);
  }
  return out;
};
