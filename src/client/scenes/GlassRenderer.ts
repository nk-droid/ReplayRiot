import * as Phaser from 'phaser';
import {
  GLASS_BREAK_TICKS,
  GLASS_CRACK_TICKS,
  GLASS_REGROW_TICKS,
  isGlass,
  type GlassState,
} from '../../shared/glass';
import type { LevelDef, PlatformDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
import { getOrCreatePlatformTexture } from '../assets/AssetGenerator';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Shard = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  spin: number;
  age: number;
  life: number;
  size: number;
};

/** Artifacts-sheet frames (row 11): intact, strained, cracked, splintering, shatter, ghost. */
const FRAMES = [
  'art-glass-0',
  'art-glass-1',
  'art-glass-2',
  'art-glass-3',
  'art-glass-4',
  'art-glass-5',
] as const;
const [INTACT, STRAINED, CRACKED, SPLINTER, SHATTER, GHOST] = FRAMES;

const AQUA = 0x9ff3ea;
const WHITE = 0xffffff;
const BRASS = 0xc9a24a;
/** The pane's art: its 20 px slab plus a bevel, lifted a little above its top. */
const ART_HEIGHT = 32;
const ART_LIFT = 4;
/** Ticks the shatter frame shows after a break. */
const SHATTER_TICKS = 18;
/** Echo glass (`solidFor: 'echoes'`): cyan and frosted. */
const ECHO_CYAN = 0x7fe7ff;
const FROST = 0xdff8ff;
/**
 * Now glass (`solidFor: 'runner'`): the level's own stone, see-through
 * below a solid walking lip, so it adds no colour of its own.
 */
const NOW_LIP = 6;
const NOW_LIP_ALPHA = 0.95;
const NOW_BODY_ALPHA = 0.28;
/** The stone's pale highlight, for ripples where an echo walks through. */
const STONE_LIGHT = 0xe3c6ff;

/** How far a broken pane is toward growing back (0 → 1). */
const regrowProgress = (st: GlassState): number =>
  Phaser.Math.Clamp(1 - st.ticks / GLASS_REGROW_TICKS, 0, 1);

/**
 * Cracking glass panes (`shared/glass.ts`): intact, strained under weight,
 * cracked once the fuse passes 1.5 s, splintering in its last half second,
 * shattered, then a ghost pane filling back in until it regrows.
 * Presentation only: the engine owns every rule.
 */
export class GlassRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly panes: Array<{
    def: PlatformDef;
    /** The pane's art (null: drawn plainly, when the art is missing or too small). */
    img: Phaser.GameObjects.Image | null;
    regrewAt: number;
  }> = [];
  private shards: Shard[] = [];
  private clock = 0;
  /** Echo glass and now glass panes (`PlatformDef.solidFor`). */
  private readonly layers: PlatformDef[];
  /** Now glass stone: a solid lip image over a faint body image per pane. */
  private readonly nowStone: Phaser.GameObjects.Image[] = [];

  /** Cracking glass, or panes that hold only echoes or only you. */
  public static wanted(level: LevelDef): boolean {
    return level.platforms.some((p) => isGlass(p) || Boolean(p.solidFor));
  }

  constructor(scene: Phaser.Scene, level: LevelDef) {
    this.back = scene.add.graphics().setDepth(10.2);
    this.front = scene.add.graphics().setDepth(22);
    this.layers = level.platforms.filter((p) => p.solidFor);
    for (const def of this.layers) {
      if (def.solidFor === 'runner') this.addNowStone(scene, def);
    }
    const hasArt = FRAMES.every((k) => scene.textures.exists(k));
    for (const def of level.platforms) {
      if (!isGlass(def)) continue;
      let img: Phaser.GameObjects.Image | null = null;
      // The art is a floor slab: doors, walls and cases are drawn plainly.
      if (hasArt && def.width > def.height && !def.contains) {
        const probe = scene.add.image(0, 0, INTACT);
        // No upscaled art: a pane wider than half its source is drawn plainly.
        if (def.width <= probe.width / 2) {
          img = probe
            .setPosition(
              def.x + def.width / 2,
              def.y - ART_LIFT + ART_HEIGHT / 2
            )
            .setScale(def.width / probe.width, ART_HEIGHT / probe.height)
            .setDepth(10);
        } else {
          probe.destroy();
        }
      }
      this.panes.push({ def, img, regrewAt: -1 });
    }
  }

  /**
   * Now glass in the level's own stone, placed like a plain platform: the
   * top NOW_LIP px solid (where you stand), the body below see-through.
   */
  private addNowStone(scene: Phaser.Scene, def: PlatformDef): void {
    const upright = def.height > def.width;
    const style =
      def.style === 'stone' || def.style === 'ledge'
        ? def.style
        : upright
          ? 'stone'
          : 'ledge';
    const key = getOrCreatePlatformTexture(scene, def.width, def.height, style);
    const displayH = style === 'ledge' ? Math.max(def.height, 32) : def.height;
    const make = (alpha: number): Phaser.GameObjects.Image =>
      scene.add
        .image(def.x, def.y - 2, key)
        .setOrigin(0, 0)
        .setDisplaySize(def.width, displayH)
        .setDepth(10)
        .setAlpha(alpha);
    const body = make(NOW_BODY_ALPHA);
    const lip = make(NOW_LIP_ALPHA);
    const fw = lip.frame.realWidth;
    const fh = lip.frame.realHeight;
    const cut = Math.min(fh, (NOW_LIP + 2) / lip.scaleY);
    lip.setCrop(0, 0, fw, cut);
    body.setCrop(0, cut, fw, Math.max(0, fh - cut));
    this.nowStone.push(body, lip);
  }

  /** Sounds and shards for this tick's glass events. */
  public onEvent(ev: string): void {
    const [kind, id] = ev.split(':');
    if (
      kind !== 'glass-crack' &&
      kind !== 'glass-break' &&
      kind !== 'glass-regrow'
    ) {
      return;
    }
    const pane = this.panes.find((p) => p.def.id === id);
    if (kind === 'glass-crack') {
      soundManager.playArrowSnap();
    } else if (kind === 'glass-break') {
      soundManager.playCloneShatter();
      if (pane) this.shatter(pane.def);
    } else {
      soundManager.playCrumbleRestore();
      if (pane) pane.regrewAt = this.clock;
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const g = this.back;
    g.clear();
    this.front.clear();
    for (const pane of this.panes) {
      const { def } = pane;
      const st = sim.glass[def.id];
      if (!st) continue;
      const seen =
        def.x + def.width > view.x - 40 && def.x < view.x + view.width + 40;
      if (pane.img) {
        pane.img.setVisible(seen);
        if (seen) this.styleArt(pane.img, def, st);
      } else if (seen) {
        this.drawPlain(g, def, st);
      }
      if (!seen) continue;
      if (st.phase === 'broken') this.drawGhost(g, def, st);
      // A brief white flash as it grows back.
      const since = this.clock - pane.regrewAt;
      if (pane.regrewAt >= 0 && since < 0.3) {
        g.fillStyle(WHITE, 0.5 * (1 - since / 0.3));
        g.fillRect(def.x, def.y, def.width, def.height);
      }
    }
    this.drawLayers(sim, view);
    this.drawShards(dtSec);
  }

  public destroy(): void {
    for (const p of this.panes) p.img?.destroy();
    for (const img of this.nowStone) img.destroy();
    this.back.destroy();
    this.front.destroy();
    this.shards = [];
  }

  /** Picks the pane's frame for its phase (and shakes it near the break). */
  private styleArt(
    img: Phaser.GameObjects.Image,
    def: PlatformDef,
    st: GlassState
  ): void {
    const cx = def.x + def.width / 2;
    const cy = def.y - ART_LIFT + ART_HEIGHT / 2;
    let frame: string = INTACT;
    let alpha = 1;
    let jitter = 0;
    if (st.phase === 'broken') {
      const since = GLASS_REGROW_TICKS - st.ticks;
      if (since < SHATTER_TICKS) {
        frame = SHATTER;
        alpha = 1 - since / SHATTER_TICKS;
      } else {
        frame = GHOST;
        alpha = 0.3 + 0.6 * regrowProgress(st);
      }
    } else if (st.phase === 'cracked') {
      const late = st.ticks >= (GLASS_CRACK_TICKS + GLASS_BREAK_TICKS) / 2;
      frame = late ? SPLINTER : CRACKED;
      if (late) jitter = Math.sin(this.clock * 70) * 1.2;
    } else if (st.ticks > 0) {
      frame = STRAINED;
    }
    if (img.texture.key !== frame) img.setTexture(frame);
    img.setPosition(cx + jitter, cy).setAlpha(alpha);
  }

  /** The plain look: a translucent slab, cracks spreading from its middle. */
  private drawPlain(
    g: Phaser.GameObjects.Graphics,
    def: PlatformDef,
    st: GlassState
  ): void {
    const { x, y, width: w, height: h } = def;
    // A broken pane is only its ghost (drawGhost).
    if (st.phase === 'broken') return;
    if (def.height >= def.width || def.contains) {
      this.drawUpright(g, def);
      return;
    }
    const shimmer = 0.5 + 0.5 * Math.sin(this.clock * 2.4 + x * 0.01);
    g.fillStyle(AQUA, 0.28 + 0.06 * shimmer);
    g.fillRect(x, y, w, h);
    g.lineStyle(2, AQUA, 0.9);
    g.lineBetween(x, y, x + w, y);
    g.lineStyle(1, WHITE, 0.4);
    g.lineBetween(x, y + 3, x + w, y + 3);
    g.fillStyle(BRASS, 1);
    g.fillRect(x - 3, y - 3, 7, h + 5);
    g.fillRect(x + w - 4, y - 3, 7, h + 5);
    if (st.phase !== 'cracked') return;
    // Spidering cracks: more of them, longer, as the fuse burns down.
    const t = Math.min(
      1,
      (st.ticks - GLASS_CRACK_TICKS) / (GLASS_BREAK_TICKS - GLASS_CRACK_TICKS)
    );
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rays = 4 + Math.floor(t * 6);
    g.lineStyle(1.2, WHITE, 0.85);
    for (let i = 0; i < rays; i += 1) {
      const ang = (i / rays) * Math.PI * 2 + 0.4;
      const len =
        (0.25 + 0.75 * t) * (w / 2) * (0.6 + (0.4 * ((i * 7) % 5)) / 4);
      const mx = cx + Math.cos(ang) * len * 0.5;
      const my = cy + Math.sin(ang) * Math.min(h / 2, len * 0.5);
      const ex = cx + Math.cos(ang + 0.2) * len;
      const ey = cy + Math.sin(ang + 0.2) * Math.min(h / 2, len);
      g.lineBetween(cx, cy, mx, my);
      g.lineBetween(mx, my, ex, ey);
    }
  }

  /**
   * An upright pane (a glass door or wall, `bells.ts` breaks them) or a gold
   * case: a tall translucent sheet in a brass frame, with hairline cracks so
   * it reads as breakable. A case's gold shows through it (`WorldExtras`).
   */
  private drawUpright(g: Phaser.GameObjects.Graphics, def: PlatformDef): void {
    const { x, y, width: w, height: h } = def;
    const shimmer = 0.5 + 0.5 * Math.sin(this.clock * 2.4 + y * 0.01);
    g.fillStyle(AQUA, 0.22 + 0.06 * shimmer);
    g.fillRect(x, y, w, h);
    g.lineStyle(1.5, AQUA, 0.9);
    g.strokeRect(x, y, w, h);
    g.fillStyle(BRASS, 1);
    g.fillRect(x - 3, y - 3, w + 6, 5);
    g.fillRect(x - 3, y + h - 2, w + 6, 5);
    if (def.contains) {
      g.fillRect(x - 3, y - 3, 5, h + 5);
      g.fillRect(x + w - 2, y - 3, 5, h + 5);
    }
    // A glint sliding down the sheet, and hairline cracks every 40 px.
    const gy = y + ((this.clock * 40 + x) % h);
    g.lineStyle(2, WHITE, 0.35);
    g.lineBetween(x + 3, gy, x + w - 3, Math.max(y, gy - w * 0.6));
    g.lineStyle(1, WHITE, 0.4);
    for (let cy = y + 14; cy < y + h - 8; cy += 40) {
      const mx = x + w * 0.55;
      g.lineBetween(x + 2, cy, mx, cy + 6);
      g.lineBetween(mx, cy + 6, x + w - 3, cy + 2);
      g.lineBetween(mx, cy + 6, mx - 2, cy + 14);
    }
  }

  /**
   * A broken pane's ghost (once the shatter has played): an outline and a
   * faint fill that firm up as it nears regrowing, and a bar filling under it.
   */
  private drawGhost(
    g: Phaser.GameObjects.Graphics,
    def: PlatformDef,
    st: GlassState
  ): void {
    if (GLASS_REGROW_TICKS - st.ticks < SHATTER_TICKS) return;
    const p = regrowProgress(st);
    const { x, y, width: w, height: h } = def;
    g.fillStyle(AQUA, 0.04 + 0.14 * p);
    g.fillRect(x, y, w, h);
    g.lineStyle(1.5, AQUA, 0.25 + 0.5 * p);
    g.strokeRect(x, y, w, h);
    g.fillStyle(0x12092b, 0.6);
    g.fillRect(x + 8, y + h - 4, w - 16, 3);
    g.fillStyle(AQUA, 0.85);
    g.fillRect(x + 8, y + h - 4, (w - 16) * p, 3);
  }

  /**
   * Echo glass (cyan and frosted, a ghost-hand etching), drawn over the
   * plain tint `WorldExtras` lays down. Now glass is stone (`addNowStone`)
   * and only ripples here. A body passing through a pane that doesn't hold
   * it ripples it.
   */
  private drawLayers(sim: SimulationState, view: ViewRect): void {
    const g = this.back;
    for (const p of this.layers) {
      if (p.x + p.width < view.x - 40 || p.x > view.x + view.width + 40) {
        continue;
      }
      if (p.solidFor === 'runner') {
        this.drawRipples(sim, p, STONE_LIGHT);
        continue;
      }
      const tint = ECHO_CYAN;
      const { x, y, width: w, height: h } = p;
      const upright = h > w;
      const shimmer = 0.5 + 0.5 * Math.sin(this.clock * 2 + (x + y) * 0.01);
      g.fillStyle(tint, 0.2 + 0.05 * shimmer);
      g.fillRect(x, y, w, h);
      // Frost: a fixed scatter of pale flecks.
      g.fillStyle(FROST, 0.4);
      const flecks = Math.floor((w * h) / 50);
      for (let i = 0; i < flecks; i += 1) {
        g.fillRect(x + ((i * 37 + 11) % w), y + ((i * 23 + 5) % h), 1.5, 1.5);
      }
      g.lineStyle(1.5, tint, 0.95);
      g.strokeRect(x, y, w, h);
      g.lineStyle(1, WHITE, 0.4);
      if (upright) g.lineBetween(x + 3, y + 2, x + 3, y + h - 2);
      else g.lineBetween(x + 2, y + 3, x + w - 2, y + 3);
      // Etchings: one every 80 px along a floor pane, every 40 px up a wall.
      const size = Math.min(upright ? w : h, 16) * 0.45;
      const etch = (cx: number, cy: number): void =>
        this.etchHand(g, cx, cy, size, FROST);
      if (upright) {
        for (let cy = y + 20; cy < y + h - 8; cy += 40) etch(x + w / 2, cy);
      } else {
        for (let cx = x + Math.min(40, w / 2); cx < x + w - 8; cx += 80) {
          etch(cx, y + h / 2);
        }
      }
      // Frame: frosted silver.
      g.fillStyle(0xcfe8ee, 1);
      if (upright) {
        g.fillRect(x - 3, y - 4, w + 6, 4);
        g.fillRect(x - 3, y + h, w + 6, 4);
      } else {
        g.fillRect(x - 4, y - 5, 8, h + 10);
        g.fillRect(x + w - 4, y - 5, 8, h + 10);
      }
      // An edge glint travelling along the pane.
      const t = (this.clock * 0.3 + x * 0.001) % 1;
      g.fillStyle(WHITE, 0.85);
      if (upright) g.fillCircle(x + 1, y + t * h, 1.6);
      else g.fillCircle(x + t * w, y + 1, 1.6);
      this.drawRipples(sim, p, tint);
    }
  }

  /** A ghost-hand etching: a palm and four fingers fanned up, a thumb. */
  private etchHand(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    s: number,
    color: number
  ): void {
    g.lineStyle(1, color, 0.7);
    const py = cy + s * 0.3;
    g.strokeCircle(cx, py, s * 0.45);
    for (const a of [-0.45, -0.15, 0.15, 0.45]) {
      const bx = cx + Math.sin(a) * s * 0.45;
      const by = py - Math.cos(a) * s * 0.45;
      g.lineBetween(
        bx,
        by,
        bx + Math.sin(a) * s * 0.8,
        by - Math.cos(a) * s * 0.8
      );
    }
    g.lineBetween(cx - s * 0.4, py, cx - s * 0.95, py - s * 0.35);
  }

  /** Rings where a body is passing through a pane that doesn't hold it. */
  private drawRipples(
    sim: SimulationState,
    p: PlatformDef,
    tint: number
  ): void {
    const through =
      p.solidFor === 'echoes'
        ? [sim.player]
        : sim.ghosts.filter((gh) => gh.alive);
    for (const a of through) {
      if (!a.alive) continue;
      const x0 = Math.max(a.x, p.x);
      const x1 = Math.min(a.x + ACTOR_WIDTH, p.x + p.width);
      const y0 = Math.max(a.y, p.y);
      const y1 = Math.min(a.y + ACTOR_HEIGHT, p.y + p.height);
      if (x0 >= x1 || y0 >= y1) continue;
      const ox = (x0 + x1) / 2;
      const oy = (y0 + y1) / 2;
      for (let k = 0; k < 2; k += 1) {
        const phase = (this.clock * 1.6 + k * 0.5) % 1;
        const r = 6 + phase * 18;
        this.front.lineStyle(1.5, tint, 0.7 * (1 - phase));
        this.front.strokeEllipse(ox, oy, r * 2, r * 1.2);
      }
    }
  }

  private shatter(def: PlatformDef): void {
    for (let i = 0; i < 18; i += 1) {
      this.shards.push({
        x: def.x + Math.random() * def.width,
        y: def.y + Math.random() * def.height,
        vx: (Math.random() - 0.5) * 140,
        vy: -60 + Math.random() * 120,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 12,
        age: 0,
        life: 0.7 + Math.random() * 0.5,
        size: 3 + Math.random() * 5,
      });
    }
  }

  private drawShards(dtSec: number): void {
    const f = this.front;
    this.shards = this.shards.filter((s) => {
      s.age += dtSec;
      if (s.age >= s.life) return false;
      s.vy += 900 * dtSec;
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      s.rot += s.spin * dtSec;
      const a = 1 - s.age / s.life;
      const c = Math.cos(s.rot) * s.size;
      const sn = Math.sin(s.rot) * s.size;
      f.fillStyle(AQUA, 0.85 * a);
      f.fillTriangle(
        s.x + c,
        s.y + sn,
        s.x - sn * 0.6,
        s.y + c * 0.6,
        s.x - c * 0.7,
        s.y - sn * 0.7
      );
      f.lineStyle(1, WHITE, 0.7 * a);
      f.lineBetween(s.x + c, s.y + sn, s.x - c * 0.7, s.y - sn * 0.7);
      return true;
    });
  }
}
