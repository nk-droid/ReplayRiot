import * as Phaser from 'phaser';
import {
  BLOOM_SNAP_TICKS,
  BUD_HEIGHT,
  BUD_WIDTH,
  PETAL_THICKNESS,
  bloomDefaults,
  ticksUntilBloom,
  type BloomDef,
} from '../../shared/blooms';
import { levelHeight, type LevelDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

const PETAL = 0xe9eeff;
const PETAL_MID = 0xc9c6ff;
const PETAL_EDGE = 0x9d8fe6;
const PETAL_DARK = 0x5d4fa6;
const TREMBLE = 0xffb4cf;
const POLLEN = 0xfff0b8;
const VINE = 0x2f6e4e;
const VINE_DARK = 0x1c4632;
const LEAF = 0x4c9a6a;
const SHAFT = 0x6e4f22;
const FLETCH = 0xe6e0d0;
const CLOCK = 0xbfe4ff;

/** How many ticks a bloom takes to open or fold (drawing only). */
const MORPH_TICKS = 10;

type Puff = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: number;
};

/**
 * Bloom platforms (`shared/blooms.ts`), code-drawn: a moonbloom on a vine.
 * Open, a fan of pale petals (the floor line is their top) over a green
 * cup; for its last 0.5 s the petals shiver and blush pink. Closed, a
 * violet bud with folded petals (its tip is round); a small ring clock
 * fills toward its next opening. Snapped, the arrow sticks out of the bud
 * and a ring counts down its 2 s. Presentation only: the engine owns every
 * rule.
 */
export class BloomRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly blooms: BloomDef[];
  private readonly vines: Map<string, { from: number; to: number }> = new Map();
  private readonly vinePoints: Map<string, Phaser.Math.Vector2[]> = new Map();
  /** Where an arrow snapped each bloom (drawn in the bud while shut). */
  private readonly snapAt: Map<string, { x: number; y: number }> = new Map();
  private puffs: Puff[] = [];
  private clock = 0;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return (level.blooms?.length ?? 0) > 0;
  }

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.blooms = level.blooms ?? [];
    this.back = scene.add.graphics().setDepth(9.4);
    this.g = scene.add.graphics().setDepth(10.4);
    this.fx = scene.add.graphics().setDepth(21);
    for (const def of this.blooms) {
      this.vines.set(
        def.id,
        def.hanging
          ? { from: def.y, to: this.roofAbove(def.x, def.y) }
          : {
              from: def.y + BUD_HEIGHT - 6,
              to: this.floorBelow(def.x, def.y + BUD_HEIGHT),
            }
      );
    }
  }

  public onEvent(ev: string): void {
    const [kind, id, a, b] = ev.split(':');
    if (!id) return;
    const def = this.blooms.find((d) => d.id === id);
    if (!def) return;
    switch (kind) {
      case 'bloom-snap': {
        soundManager.playArrowStick();
        const x = Number(a);
        const y = Number(b);
        this.snapAt.set(id, { x, y });
        this.burst(def.x, def.y + 4, 9, PETAL);
        break;
      }
      case 'bloom-catch':
        soundManager.playArrowSnap();
        this.burst(Number(a), Number(b), 4, PETAL_MID);
        break;
      case 'bloom-close':
        this.burst(def.x, def.y + 2, 5, PETAL_MID);
        break;
      default:
        break;
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const back = this.back;
    const g = this.g;
    back.clear();
    g.clear();
    this.fx.clear();
    const units = sim.blooms;
    if (!units) return;
    for (const def of this.blooms) {
      const w = bloomDefaults(def).width;
      const vine = this.vines.get(def.id);
      const top = Math.min(def.y, vine?.to ?? def.y) - 20;
      const bottom = Math.max(def.y + BUD_HEIGHT, vine?.to ?? def.y) + 20;
      if (
        def.x + w / 2 + 20 < view.x ||
        def.x - w / 2 - 20 > view.x + view.width ||
        bottom < view.y ||
        top > view.y + view.height
      ) {
        continue;
      }
      const u = units[def.id];
      if (!u) continue;
      if (vine) this.drawVine(back, def, vine.from, vine.to);
      const since = u.changedAt < 0 ? MORPH_TICKS : sim.tick - u.changedAt;
      const morph = Math.max(0, Math.min(1, since / MORPH_TICKS));
      if (u.open) {
        this.drawOpen(g, def, w, morph, u.trembling, sim.tick);
      } else {
        // Folding: the petals shrink into the bud.
        if (morph < 1) this.drawOpen(g, def, w, 1 - morph, false, sim.tick);
        this.drawBud(g, def, morph);
        if (u.snapTicks > 0) {
          const at = this.snapAt.get(def.id);
          if (at) this.drawArrow(g, def, at);
          this.drawRing(g, def, u.snapTicks / BLOOM_SNAP_TICKS, TREMBLE);
        } else {
          const wait = ticksUntilBloom(def, sim.tick, true);
          const d = bloomDefaults(def);
          const shut = d.cycle - d.openTicks;
          if (Number.isFinite(wait) && shut > 0) {
            this.drawRing(g, def, Math.min(1, wait / shut), CLOCK);
          }
        }
      }
    }
    this.drawPuffs(dtSec);
  }

  /** A wavy vine from the head to the floor (or the roof, hanging). */
  private drawVine(
    gr: Phaser.GameObjects.Graphics,
    def: BloomDef,
    from: number,
    to: number
  ): void {
    const len = Math.abs(to - from);
    if (len < 4) return;
    const cacheKey = `${def.id}:${from}:${to}`;
    let pts = this.vinePoints.get(cacheKey);
    if (!pts) {
      const dir = to > from ? 1 : -1;
      const steps = Math.max(4, Math.round(len / 12));
      pts = [];
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const y = from + dir * len * t;
        const sway = Math.sin(t * 7 + def.x * 0.05) * 4 * Math.min(1, t * 3);
        pts.push(new Phaser.Math.Vector2(def.x + sway, y));
      }
      this.vinePoints.set(cacheKey, pts);
    }
    gr.lineStyle(5, VINE_DARK, 1);
    gr.strokePoints(pts, false);
    gr.lineStyle(2.5, VINE, 1);
    gr.strokePoints(pts, false);
    // A few leaves along it.
    gr.fillStyle(LEAF, 0.95);
    for (let i = 2; i < pts.length - 1; i += 3) {
      const p = pts[i]!;
      const side = i % 2 === 0 ? 1 : -1;
      gr.fillEllipse(p.x + side * 7, p.y, 12, 5);
    }
  }

  /** Open petals over a green cup; `f` 0 → 1 opens them. */
  private drawOpen(
    g: Phaser.GameObjects.Graphics,
    def: BloomDef,
    width: number,
    f: number,
    trembling: boolean,
    tick: number
  ): void {
    const span = BUD_WIDTH + (width - BUD_WIDTH) * f;
    const jitter = trembling ? Math.sin(tick * 1.9) * 1.6 : 0;
    const cx = def.x + jitter;
    const y = def.y;
    // The cup (head) under the petals.
    g.fillStyle(VINE_DARK, 1);
    g.fillTriangle(cx - 16, y + 8, cx + 16, y + 8, cx, y + 40);
    g.fillStyle(VINE, 1);
    g.fillTriangle(cx - 12, y + 8, cx + 12, y + 8, cx, y + 34);
    // The petals: a fan of overlapping lobes.
    const lobes = Math.max(3, Math.round(span / 22));
    const edge = trembling ? TREMBLE : PETAL_EDGE;
    for (let i = 0; i < lobes; i += 1) {
      const t = lobes === 1 ? 0.5 : i / (lobes - 1);
      const px = cx - span / 2 + 11 + t * (span - 22);
      const lift = trembling ? Math.sin(tick * 2.3 + i) * 1.2 : 0;
      g.fillStyle(edge, 1);
      g.fillEllipse(px, y + PETAL_THICKNESS / 2 + 1 + lift, 26, 15);
      g.fillStyle(i % 2 === 0 ? PETAL : PETAL_MID, 1);
      g.fillEllipse(px, y + PETAL_THICKNESS / 2 + lift, 22, 11);
    }
    // The floor line (the petals' top) and the pollen at the heart.
    g.lineStyle(1.5, 0xffffff, trembling ? 0.55 : 0.85);
    g.lineBetween(cx - span / 2 + 4, y + 1, cx + span / 2 - 4, y + 1);
    g.fillStyle(POLLEN, 1);
    g.fillCircle(cx, y + 4, 4);
    g.fillCircle(cx - 6, y + 5, 2);
    g.fillCircle(cx + 6, y + 5, 2);
    if (trembling) {
      g.lineStyle(1, TREMBLE, 0.5 + 0.4 * Math.abs(Math.sin(tick * 0.5)));
      g.strokeEllipse(cx, y + 6, span + 6, 20);
    }
  }

  /** The closed bud: 40 × 60, a round tip, folded petals; `f` grows it. */
  private drawBud(
    g: Phaser.GameObjects.Graphics,
    def: BloomDef,
    f: number
  ): void {
    const h = BUD_HEIGHT * (0.6 + 0.4 * f);
    const cy = def.y + BUD_HEIGHT - h / 2;
    g.fillStyle(PETAL_DARK, 1);
    g.fillEllipse(def.x, cy, BUD_WIDTH, h);
    g.fillStyle(PETAL_EDGE, 1);
    g.fillEllipse(def.x - 4, cy - 2, BUD_WIDTH - 12, h - 8);
    g.fillStyle(PETAL_MID, 0.9);
    g.fillEllipse(def.x - 7, cy - 6, 10, h - 22);
    // Folded petal seams.
    g.lineStyle(1.5, PETAL_DARK, 0.9);
    g.beginPath();
    g.moveTo(def.x, cy - h / 2 + 4);
    g.lineTo(def.x + 6, cy + h / 2 - 6);
    g.moveTo(def.x - 10, cy - h / 2 + 12);
    g.lineTo(def.x - 4, cy + h / 2 - 4);
    g.strokePath();
    // Sepals at its base.
    g.fillStyle(VINE, 1);
    g.fillTriangle(
      def.x - 14,
      def.y + BUD_HEIGHT - 10,
      def.x,
      def.y + BUD_HEIGHT + 2,
      def.x - 4,
      def.y + BUD_HEIGHT - 22
    );
    g.fillTriangle(
      def.x + 14,
      def.y + BUD_HEIGHT - 10,
      def.x,
      def.y + BUD_HEIGHT + 2,
      def.x + 4,
      def.y + BUD_HEIGHT - 22
    );
  }

  /** The arrow caught in a snapped bud: a shaft and fletching outside it. */
  private drawArrow(
    g: Phaser.GameObjects.Graphics,
    def: BloomDef,
    at: { x: number; y: number }
  ): void {
    const dx = at.x - def.x;
    const dy = at.y - (def.y + BUD_HEIGHT / 2);
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    const sx = def.x + ux * 10;
    const sy = def.y + BUD_HEIGHT / 2 + uy * 10;
    const ex = sx + ux * 24;
    const ey = sy + uy * 24;
    g.lineStyle(2.5, SHAFT, 1);
    g.lineBetween(sx, sy, ex, ey);
    g.fillStyle(FLETCH, 1);
    g.fillTriangle(
      ex,
      ey,
      ex - uy * 4 - ux * 6,
      ey + ux * 4 - uy * 6,
      ex + uy * 4 - ux * 6,
      ey - ux * 4 - uy * 6
    );
  }

  /** A thin ring around the bud: `left` 1 → 0 as its wait runs out. */
  private drawRing(
    g: Phaser.GameObjects.Graphics,
    def: BloomDef,
    left: number,
    color: number
  ): void {
    const cy = def.y + BUD_HEIGHT / 2;
    const r = BUD_HEIGHT / 2 + 5;
    g.lineStyle(2, color, 0.25);
    g.strokeCircle(def.x, cy, r);
    if (left <= 0) return;
    const start = -Math.PI / 2;
    g.lineStyle(2, color, 0.8);
    g.beginPath();
    g.arc(def.x, cy, r, start, start + Math.PI * 2 * left, false);
    g.strokePath();
  }

  private burst(x: number, y: number, n: number, color: number): void {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + this.clock;
      this.puffs.push({
        x,
        y,
        vx: Math.cos(a) * 60,
        vy: Math.sin(a) * 40 - 30,
        age: 0,
        life: 0.5,
        color,
      });
    }
  }

  private drawPuffs(dtSec: number): void {
    const kept: Puff[] = [];
    for (const p of this.puffs) {
      p.age += dtSec;
      if (p.age >= p.life) continue;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vy += 120 * dtSec;
      const f = p.age / p.life;
      this.fx.fillStyle(p.color, 0.85 * (1 - f));
      this.fx.fillEllipse(p.x, p.y, 7 - f * 3, 4 - f * 2);
      kept.push(p);
    }
    this.puffs = kept;
  }

  private floorBelow(x: number, y: number): number {
    let best = levelHeight(this.level);
    for (const p of this.level.platforms) {
      if (x < p.x || x > p.x + p.width || p.y < y) continue;
      if (p.y < best) best = p.y;
    }
    return best;
  }

  private roofAbove(x: number, y: number): number {
    let best = 0;
    for (const p of this.level.platforms) {
      const bottom = p.y + p.height;
      if (x < p.x || x > p.x + p.width || bottom > y) continue;
      if (bottom > best) best = bottom;
    }
    return best;
  }

  public destroy(): void {
    this.back.destroy();
    this.g.destroy();
    this.fx.destroy();
    this.puffs = [];
    this.snapAt.clear();
  }
}
