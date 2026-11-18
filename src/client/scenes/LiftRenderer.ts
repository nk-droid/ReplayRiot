import * as Phaser from 'phaser';
import { CHAIN_TIER_LENGTH } from '../../shared/chain';
import type { LevelDef } from '../../shared/levels';
import {
  cageLiftBellTop,
  cageLiftCageTop,
  cageLiftMaxTravel,
  cageLiftRingPoint,
  cageLiftTravel,
  winchKnot,
  type CageLiftDef,
  type WinchDef,
} from '../../shared/lifts';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

const IRON_DARK = 0x221a33;
const IRON = 0x4a3f63;
const IRON_LIGHT = 0x7c76a0;
const BRASS = 0xe3b85a;
const BRASS_DARK = 0x9c7430;
const CYAN = 0x38e0ff;
const AMBER = 0xffbe0b;
const BRONZE_DARK = 0x3d2a17;
const BRONZE = 0x7a5530;
const BRONZE_LIGHT = 0xb8864b;
const RUST_DARK = 0x4a2e2a;
const RUST = 0xa8653f;
/** Wheels on the lift's own chain. */
const WHEEL_R = 14;
/** How tall a cage's frame stands above its floor (drawn only). */
const CAGE_FRAME = 62;

/**
 * Counterweight lifts and winch posts (`shared/lifts.ts`), drawn: the shaft
 * rails, each lift's own chain from the cage's hanger over its wheels to the
 * bell's crown (the wheels turn as it runs), the iron cage with its brass
 * ring underneath (a cyan glint in your reach), the great bronze bell with
 * its four-link Heavy collar and a painted travel scale in its shaft, and
 * the winch capstans: a bare spindle until a chain is wrapped on, spinning
 * while their treadle is held, with four strength pips and a boot on the
 * treadle. Presentation only: the engine owns every rule.
 */
export class LiftRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly lifts: CageLiftDef[];
  private readonly winches: WinchDef[];
  /** Each winch drum's turn (radians). */
  private spin = new Map<string, number>();
  private clock = 0;
  /** Dust puffs where a cage or bell hits its stop. */
  private puffs: Array<{ x: number; y: number; w: number; age: number }> = [];

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return (level.cageLifts?.length ?? 0) + (level.winches?.length ?? 0) > 0;
  }

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.lifts = level.cageLifts ?? [];
    this.winches = level.winches ?? [];
    this.back = scene.add.graphics().setDepth(9.6);
    this.front = scene.add.graphics().setDepth(17.2);
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, id] = ev.split(':');
    if (kind === 'winch-turn' || kind === 'lift-leave') {
      soundManager.playClockTick();
      return;
    }
    if (kind !== 'lift-bottom' && kind !== 'lift-rest') return;
    soundManager.playDrawbridgeSlam();
    const def = this.lifts.find((l) => l.id === id);
    if (!def) return;
    if (kind === 'lift-bottom') {
      const y = cageLiftCageTop(sim, def) + (def.cage.h ?? 20);
      this.puffs.push({ x: def.cage.x, y, w: def.cage.w, age: 0 });
    } else {
      const y = cageLiftBellTop(sim, def) + def.bell.h;
      this.puffs.push({ x: def.bell.x, y, w: def.bell.w, age: 0 });
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const g = this.back;
    const f = this.front;
    g.clear();
    f.clear();
    const near = (y0: number, y1: number): boolean =>
      y1 > view.y - 120 && y0 < view.y + view.height + 120;
    for (const def of this.lifts) {
      const cageTop = cageLiftCageTop(sim, def);
      const bellTop = cageLiftBellTop(sim, def);
      const lo = Math.min(
        def.cage.topY - CAGE_FRAME,
        bellTop,
        ...(def.pulleys ?? []).map((p) => p.y)
      );
      const hi = Math.max(def.cage.bottomY + 40, def.bell.restY + def.bell.h);
      if (!near(lo, hi)) continue;
      this.drawShafts(g, def);
      this.drawScale(g, sim, def);
      this.drawOwnChain(g, f, sim, def, cageTop, bellTop);
      this.drawBell(f, def.bell.x, bellTop, def.bell.w, def.bell.h);
      this.drawCage(f, sim, def, cageTop);
    }
    for (const w of this.winches) {
      if (!near(w.y - 60, w.y + 10)) continue;
      this.drawWinch(g, f, sim, w, dtSec);
    }
    this.drawPuffs(f, dtSec);
  }

  /** Iron guide rails either side of the cage's and the bell's shafts. */
  private drawShafts(g: Phaser.GameObjects.Graphics, def: CageLiftDef): void {
    const T = cageLiftMaxTravel(def);
    const rail = (x: number, y0: number, y1: number): void => {
      g.fillStyle(IRON_DARK, 0.75);
      g.fillRect(x - 2, y0, 4, y1 - y0);
      g.fillStyle(IRON_LIGHT, 0.35);
      g.fillRect(x - 1, y0, 1, y1 - y0);
      g.fillStyle(IRON, 0.9);
      for (let y = y0 + 10; y < y1; y += 40) g.fillRect(x - 3, y, 6, 3);
    };
    const c0 = def.cage.topY - CAGE_FRAME;
    const c1 = def.cage.bottomY + (def.cage.h ?? 20);
    rail(def.cage.x - 3, c0, c1);
    rail(def.cage.x + def.cage.w + 3, c0, c1);
    const b0 = def.bell.restY - T;
    const b1 = def.bell.restY + def.bell.h;
    rail(def.bell.x - 3, b0, b1);
    rail(def.bell.x + def.bell.w + 3, b0, b1);
  }

  /** A painted scale beside the bell's shaft: every 20 px, a brass pointer. */
  private drawScale(
    g: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    def: CageLiftDef
  ): void {
    const T = cageLiftMaxTravel(def);
    const x = def.bell.x + def.bell.w + 9;
    const top = def.bell.restY - T;
    for (let k = 0; k <= T; k += 20) {
      const major = k % 100 === 0 || k === T;
      g.fillStyle(major ? BRASS : BRASS_DARK, major ? 0.8 : 0.55);
      g.fillRect(x, top + k, major ? 10 : 6, 2);
    }
    // The pointer rides with the crown.
    const y = def.bell.restY - cageLiftTravel(sim, def.id);
    g.fillStyle(BRASS, 1);
    g.fillTriangle(x + 12, y, x + 18, y - 4, x + 18, y + 4);
  }

  /**
   * The lift's own chain: the cage's hanger up over its wheels and down to
   * the bell's crown. The wheels turn as the chain runs.
   */
  private drawOwnChain(
    g: Phaser.GameObjects.Graphics,
    f: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    def: CageLiftDef,
    cageTop: number,
    bellTop: number
  ): void {
    const hanger = {
      x: def.cage.x + def.cage.w / 2,
      y: cageTop - CAGE_FRAME,
    };
    const crown = { x: def.bell.x + def.bell.w / 2, y: bellTop - 4 };
    const wheels = def.pulleys ?? [];
    // The run leaves each wheel on the side it comes from.
    const run = [hanger, ...wheels, crown];
    for (let i = 0; i + 1 < run.length; i += 1) {
      this.rustLine(g, run[i]!, run[i + 1]!);
    }
    const turn = cageLiftTravel(sim, def.id) / WHEEL_R;
    for (const p of wheels) {
      g.fillStyle(IRON, 1);
      g.fillRect(p.x - 2, p.y - 24, 4, 24);
      g.fillStyle(IRON_LIGHT, 1);
      g.fillRect(p.x - 8, p.y - 26, 16, 4);
      f.fillStyle(BRASS_DARK, 1);
      f.fillCircle(p.x, p.y, WHEEL_R);
      f.fillStyle(BRASS, 1);
      f.fillCircle(p.x, p.y, WHEEL_R - 3);
      f.lineStyle(2, BRASS_DARK, 1);
      for (let s = 0; s < 3; s += 1) {
        const a = turn + (s * Math.PI * 2) / 3;
        f.lineBetween(
          p.x,
          p.y,
          p.x + Math.cos(a) * (WHEEL_R - 3),
          p.y + Math.sin(a) * (WHEEL_R - 3)
        );
      }
      f.fillStyle(IRON_DARK, 1);
      f.fillCircle(p.x, p.y, 3);
    }
  }

  /** An iron cage: its floor (what you stand on), frame, hanger and ring. */
  private drawCage(
    f: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    def: CageLiftDef,
    top: number
  ): void {
    const { x, w } = def.cage;
    const h = def.cage.h ?? 20;
    // Frame: corner posts, a roof bar and thin bars (behind the riders).
    f.lineStyle(3, IRON, 0.95);
    f.lineBetween(x + 2, top, x + 2, top - CAGE_FRAME);
    f.lineBetween(x + w - 2, top, x + w - 2, top - CAGE_FRAME);
    f.lineBetween(x, top - CAGE_FRAME, x + w, top - CAGE_FRAME);
    f.lineStyle(1, IRON_LIGHT, 0.35);
    for (let bx = x + 14; bx < x + w - 8; bx += 14) {
      f.lineBetween(bx, top - 4, bx, top - CAGE_FRAME + 2);
    }
    // The hanger yoke.
    const cx = x + w / 2;
    f.lineStyle(3, IRON, 1);
    f.lineBetween(x + 10, top - CAGE_FRAME, cx, top - CAGE_FRAME - 10);
    f.lineBetween(x + w - 10, top - CAGE_FRAME, cx, top - CAGE_FRAME - 10);
    f.lineStyle(2.5, BRASS, 1);
    f.strokeCircle(cx, top - CAGE_FRAME - 10, 3.5);
    // The floor plate, riveted.
    f.fillStyle(IRON_DARK, 1);
    f.fillRect(x, top, w, h);
    f.fillStyle(IRON_LIGHT, 1);
    f.fillRect(x, top, w, 3);
    f.fillStyle(IRON, 1);
    f.fillRect(x + 2, top + h - 4, w - 4, 3);
    f.fillStyle(BRASS_DARK, 1);
    for (let rx = x + 6; rx < x + w - 2; rx += 14)
      f.fillCircle(rx, top + 9, 1.5);
    // The brass ring underneath, glinting while your chain can reach it.
    const ring = cageLiftRingPoint(sim, def.id);
    if (!ring) return;
    f.lineStyle(2, IRON, 1);
    f.lineBetween(ring.x, top + h, ring.x, ring.y - 6);
    f.lineStyle(3, BRASS_DARK, 1);
    f.strokeCircle(ring.x, ring.y, 6);
    f.lineStyle(1.5, BRASS, 1);
    f.strokeCircle(ring.x, ring.y, 6);
    const tier = this.level.chain?.tier;
    const p = sim.player;
    if (!tier || !p.alive) return;
    const reach = CHAIN_TIER_LENGTH[tier] + 40;
    if (Math.hypot(ring.x - p.x - 14, ring.y - p.y - 19) > reach) return;
    const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.clock * 6.3));
    f.lineStyle(2, CYAN, 0.55 * pulse);
    f.strokeCircle(ring.x, ring.y, 10);
  }

  /**
   * A great bronze bell hung as a counterweight: a flat iron headstock on
   * its crown (what you stand on) and four painted links on its collar.
   */
  private drawBell(
    f: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number
  ): void {
    const cx = x + w / 2;
    const top = y + 8;
    const half = (k: number): number => w * (0.28 + 0.07 * k + 0.15 * k ** 4);
    const pts: Phaser.Math.Vector2[] = [];
    const n = 12;
    for (let i = 0; i <= n; i += 1) {
      const k = i / n;
      pts.push(new Phaser.Math.Vector2(cx - half(k), top + 4 + (h - 12) * k));
    }
    pts.push(
      new Phaser.Math.Vector2(x, y + h),
      new Phaser.Math.Vector2(x + w, y + h)
    );
    for (let i = n; i >= 0; i -= 1) {
      const k = i / n;
      pts.push(new Phaser.Math.Vector2(cx + half(k), top + 4 + (h - 12) * k));
    }
    f.fillStyle(BRONZE_DARK, 1);
    f.fillPoints(pts, true);
    // Light down its left flank.
    const sheen: Phaser.Math.Vector2[] = [];
    for (let i = 0; i <= 8; i += 1) {
      const k = i / 8;
      sheen.push(
        new Phaser.Math.Vector2(cx - half(k) + 4, top + 6 + (h - 18) * k)
      );
    }
    for (let i = 8; i >= 0; i -= 1) {
      const k = i / 8;
      sheen.push(
        new Phaser.Math.Vector2(cx - half(k) * 0.45, top + 6 + (h - 18) * k)
      );
    }
    f.fillStyle(BRONZE, 1);
    f.fillPoints(sheen, true);
    // The lip.
    f.fillStyle(BRONZE_LIGHT, 1);
    f.fillRect(x + 1, y + h - 6, w - 2, 4);
    // The collar band and its four links: Heavy, a winch's strength.
    const band = top + 18;
    f.lineStyle(2, BRASS_DARK, 1);
    f.lineBetween(cx - half(0.15), band + 6, cx + half(0.15), band + 6);
    f.lineStyle(2, BRASS, 1);
    for (let i = 0; i < 4; i += 1) {
      const lx = cx - 15 + i * 10;
      if (i % 2 === 0) f.strokeEllipse(lx, band, 9, 6);
      else f.strokeEllipse(lx, band, 6, 9);
    }
    // The headstock.
    f.fillStyle(IRON_DARK, 1);
    f.fillRect(x + 6, y, w - 12, 9);
    f.fillStyle(IRON_LIGHT, 1);
    f.fillRect(x + 6, y, w - 12, 2);
  }

  /**
   * A winch post: an iron capstan on the floor, its drum at the knot (a bare
   * spindle until a chain is wrapped on), turning while its treadle is held;
   * four strength pips on the post and a boot over the treadle.
   */
  private drawWinch(
    g: Phaser.GameObjects.Graphics,
    f: Phaser.GameObjects.Graphics,
    sim: SimulationState,
    w: WinchDef,
    dtSec: number
  ): void {
    const knot = winchKnot(w);
    const treaded = Boolean(sim.activeSwitches[w.plateId]);
    const wrapped = (sim.chain?.chains ?? []).some(
      (c) => c.phase === 'tied' && c.tie?.kind === 'winch' && c.tie.id === w.id
    );
    const turn = (this.spin.get(w.id) ?? 0) + (treaded ? dtSec * 9 : 0);
    this.spin.set(w.id, turn);
    // The post and its foot.
    g.fillStyle(IRON_DARK, 1);
    g.fillRect(w.x - 5, knot.y - 2, 10, w.y - knot.y + 2);
    g.fillStyle(IRON, 1);
    g.fillRect(w.x - 10, w.y - 5, 20, 5);
    g.fillStyle(IRON_LIGHT, 1);
    g.fillRect(w.x - 5, knot.y - 2, 2, w.y - knot.y);
    // Four strength pips down the post.
    for (let i = 0; i < 4; i += 1) {
      f.fillStyle(wrapped && treaded ? AMBER : BRASS_DARK, 1);
      f.fillCircle(w.x, knot.y + 7 + i * 3, 1.2);
    }
    // The drum (with a wrap of chain once one is tied) and its spokes.
    f.fillStyle(IRON, 1);
    f.fillRect(w.x - 9, knot.y - 9, 18, 9);
    if (wrapped) {
      f.lineStyle(2, RUST, 1);
      for (let k = 0; k < 4; k += 1) {
        const yy = knot.y - 8 + k * 2 + ((turn * 2) % 2);
        f.lineBetween(w.x - 8, yy, w.x + 8, yy);
      }
    } else {
      f.fillStyle(IRON_LIGHT, 1);
      f.fillRect(w.x - 2, knot.y - 9, 4, 9);
    }
    f.lineStyle(2.5, BRASS_DARK, 1);
    for (let s = 0; s < 4; s += 1) {
      const a = turn + (s * Math.PI) / 2;
      const c = Math.cos(a);
      f.lineBetween(
        w.x,
        knot.y - 12,
        w.x + c * 16,
        knot.y - 12 + Math.sin(a) * 3
      );
    }
    f.fillStyle(BRASS, 1);
    f.fillCircle(w.x, knot.y - 12, 3);
    // A boot over the treadle.
    const plate = this.level.switches.find((s) => s.id === w.plateId);
    if (!plate) return;
    const bx = plate.x + plate.width / 2;
    const by = plate.y - 46;
    const lit = treaded ? 1 : 0.55;
    g.fillStyle(treaded ? AMBER : BRASS_DARK, lit);
    g.fillRect(bx - 3, by - 8, 6, 8);
    g.fillRect(bx - 3, by, 11, 4);
  }

  private drawPuffs(f: Phaser.GameObjects.Graphics, dtSec: number): void {
    for (const p of this.puffs) p.age += dtSec;
    this.puffs = this.puffs.filter((p) => p.age < 0.5);
    for (const p of this.puffs) {
      const k = p.age / 0.5;
      f.fillStyle(0xd8cfb2, 0.45 * (1 - k));
      for (let i = 0; i < 5; i += 1) {
        const px = p.x + ((i + 0.5) / 5) * p.w;
        f.fillCircle(px + (i % 2 ? 1 : -1) * k * 10, p.y - k * 8, 3 + k * 6);
      }
    }
  }

  /** A dull rust-iron chain line (scenery). */
  private rustLine(
    g: Phaser.GameObjects.Graphics,
    a: { x: number; y: number },
    b: { x: number; y: number }
  ): void {
    g.lineStyle(4, RUST_DARK, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(2, RUST, 0.9);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.floor(len / 10));
    for (let i = 0; i < n; i += 2) {
      const t0 = i / n;
      const t1 = Math.min(1, (i + 1) / n);
      g.lineBetween(
        a.x + (b.x - a.x) * t0,
        a.y + (b.y - a.y) * t0,
        a.x + (b.x - a.x) * t1,
        a.y + (b.y - a.y) * t1
      );
    }
  }

  public destroy(): void {
    this.back.destroy();
    this.front.destroy();
  }
}
