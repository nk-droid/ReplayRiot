import * as Phaser from 'phaser';
import type { LaserDef, LevelDef, Point } from '../../shared/levels';
import {
  angleDir,
  beamStoppers,
  normAngle,
  prismAngle,
  prismCollar,
  PRISM_SIZE,
  traceRay,
  type PrismDef,
  type ReceiverDef,
  type ReceiverFacing,
} from '../../shared/prisms';
import {
  LASER_SHORT_TICKS,
  laserPulseOn,
  type SimulationState,
} from '../../shared/simulation';
import { levelHeight, levelWidth } from '../../shared/levels';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: number;
};

type Ring = { x: number; y: number; age: number; color: number };

const BEAM = 0xff1e56;
const CRYSTAL = 0xbff4ff;
const CRYSTAL_DEEP = 0x5fb8d8;
const CRYSTAL_DARK = 0x1f4a66;
const BRASS = 0xe0b45c;
const BRASS_DARK = 0x8a6326;
const IRON = 0x2b2440;
const IRON_LIGHT = 0x6c6690;
const CYAN = 0x7fe7ff;
const HALF = PRISM_SIZE / 2;

const FACING_ANGLE: Record<ReceiverFacing, number> = {
  east: 0,
  right: 0,
  south: 90,
  down: 90,
  west: 180,
  left: 180,
  north: 270,
  up: 270,
};

/**
 * Crystal prisms, ray lasers and beam receivers (`shared/prisms.ts`),
 * drawn: each ray along its traced path (glow, core and white heart while
 * live; a faint dashed line while dark or shorted, with a breaker ring
 * draining on the emitter), the iron emitter turned along its ray, each
 * prism as a cut crystal wearing a faint 8-spoke compass whose live spoke
 * is lit (the next clockwise spoke is ticked, so the next turn is
 * readable), a wild prism on a stone arm, a set one in a brass frame with
 * its collar ring on top, and receivers as brass lens sockets that glow
 * while lit. Turns flash and chime; a fold flashes white. Presentation
 * only: the engine owns every rule.
 */
export class PrismRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly beam: Phaser.GameObjects.Graphics;
  private readonly mid: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly rays: LaserDef[];
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private clock = 0;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return (
      Boolean(level.prisms?.length) ||
      Boolean(level.receivers?.length) ||
      level.lasers.some((ls) => ls.ray)
    );
  }

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.rays = level.lasers.filter((ls) => ls.ray);
    this.back = scene.add.graphics().setDepth(9.7);
    this.beam = scene.add.graphics().setDepth(14);
    this.mid = scene.add.graphics().setDepth(15);
    this.front = scene.add.graphics().setDepth(22);
  }

  public onEvent(ev: string): void {
    const [kind, id] = ev.split(':');
    if (kind === 'prism-turn') {
      const p = (this.level.prisms ?? []).find((x) => x.id === id);
      if (!p) return;
      this.rings.push({ x: p.x, y: p.y, age: 0, color: CRYSTAL });
      this.burst(p.x, p.y, CRYSTAL, 8);
      soundManager.playClockTick();
      return;
    }
    if (kind === 'receiver-lit' || kind === 'receiver-out') {
      const r = (this.level.receivers ?? []).find((x) => x.id === id);
      if (!r) return;
      const lit = kind === 'receiver-lit';
      this.rings.push({ x: r.x, y: r.y, age: 0, color: lit ? BEAM : CYAN });
      if (lit) soundManager.playSwitchOn();
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.back.clear();
    this.beam.clear();
    this.mid.clear();
    this.front.clear();
    const inView = (x: number, y: number, pad: number): boolean =>
      x > view.x - pad &&
      x < view.x + view.width + pad &&
      y > view.y - pad &&
      y < view.y + view.height + pad;
    for (const ls of this.rays) this.drawRay(sim, ls);
    for (const p of this.level.prisms ?? []) {
      if (inView(p.x, p.y, 60)) this.drawPrism(sim, p);
    }
    for (const r of this.level.receivers ?? []) {
      if (inView(r.x, r.y, 60)) {
        this.drawReceiver(r, sim.prisms?.lit[r.id] ?? false);
      }
    }
    this.drawEffects(dtSec);
  }

  public destroy(): void {
    this.back.destroy();
    this.beam.destroy();
    this.mid.destroy();
    this.front.destroy();
  }

  /** This tick's path (traced here before the first step). */
  private pathOf(sim: SimulationState, ls: LaserDef): Point[] {
    const known = sim.prisms?.beams[ls.id];
    if (known && known.length > 1) return known;
    return traceRay(
      this.level,
      ls.ray!,
      sim.prisms?.angles ?? {},
      beamStoppers(this.level.platforms),
      levelWidth(this.level),
      levelHeight(this.level)
    ).path;
  }

  private drawRay(sim: SimulationState, ls: LaserDef): void {
    const path = this.pathOf(sim, ls);
    const on = Boolean(sim.activeLasers[ls.id]);
    const g = this.beam;
    const shortLeft = sim.laserShorts[ls.id] ?? 0;
    if (on) {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 14);
      this.polyline(g, path, 10 + pulse * 3, BEAM, 0.22);
      this.polyline(g, path, 4, BEAM, 0.95);
      this.polyline(g, path, 1.5, 0xffffff, 0.9);
      const end = path[path.length - 1]!;
      g.fillStyle(0xffffff, 0.85);
      g.fillCircle(end.x, end.y, 3 + pulse);
      g.fillStyle(BEAM, 0.35);
      g.fillCircle(end.x, end.y, 8 + pulse * 2);
      // A fold or a repeat visit ends the beam on a prism: a white flare.
      const folded = (this.level.prisms ?? []).find(
        (p) => p.x === end.x && p.y === end.y
      );
      if (folded) {
        this.front.fillStyle(0xffffff, 0.35 + 0.25 * pulse);
        this.front.fillCircle(end.x, end.y, HALF + 4);
      }
    } else {
      // Dark: the path it will take, flickering just before a pulse relights.
      const soon =
        shortLeft > 0
          ? shortLeft < 30
          : Boolean(ls.pulse) &&
            laserPulseOn(ls, sim.tick + 24) &&
            !laserPulseOn(ls, sim.tick);
      const flicker = soon && Math.floor(sim.tick / 3) % 2 === 0;
      for (let i = 1; i < path.length; i += 1) {
        if (flicker) {
          g.lineStyle(2, BEAM, 0.6);
          g.lineBetween(path[i - 1]!.x, path[i - 1]!.y, path[i]!.x, path[i]!.y);
        } else {
          this.dashed(g, path[i - 1]!, path[i]!, BEAM, 0.28);
        }
      }
    }
    this.drawEmitter(ls, on, shortLeft);
  }

  /** An iron housing on the wall, its lens turned along the ray. */
  private drawEmitter(ls: LaserDef, on: boolean, shortLeft: number): void {
    const ray = ls.ray!;
    const { dx, dy } = angleDir(ray.angle);
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const m = this.mid;
    // The housing sits behind the lens (back along the ray).
    const bx = ray.x - ux * 10;
    const by = ray.y - uy * 10;
    m.fillStyle(IRON, 1);
    m.fillCircle(bx, by, 13);
    m.lineStyle(2, IRON_LIGHT, 0.9);
    m.strokeCircle(bx, by, 13);
    m.fillStyle(IRON, 1);
    m.fillCircle(ray.x - ux * 2, ray.y - uy * 2, 7);
    m.fillStyle(on ? BEAM : 0x5a2233, 1);
    m.fillCircle(ray.x, ray.y, 5);
    if (on) {
      m.fillStyle(0xffffff, 0.8);
      m.fillCircle(ray.x, ray.y, 2);
    }
    if (shortLeft > 0) {
      const f = this.front;
      f.lineStyle(3, CYAN, 0.95);
      f.beginPath();
      f.arc(
        bx,
        by,
        17,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * (shortLeft / LASER_SHORT_TICKS),
        false
      );
      f.strokePath();
      if (Math.random() < 0.3) this.burst(ray.x, ray.y, CYAN, 1);
    }
  }

  /**
   * A cut crystal with its 8-spoke compass (the live spoke lit, the next
   * clockwise one ticked), on a stone arm (wild) or in a brass frame with
   * its collar ring on top (set).
   */
  private drawPrism(sim: SimulationState, p: PrismDef): void {
    const angle = prismAngle(sim, p);
    const b = this.back;
    const m = this.mid;
    const collar = prismCollar(p);
    // Mount: a stone arm to the nearest side, or a brass frame.
    if (collar) {
      b.lineStyle(4, BRASS_DARK, 1);
      b.strokeRect(
        p.x - HALF - 4,
        p.y - HALF - 4,
        PRISM_SIZE + 8,
        PRISM_SIZE + 8
      );
      b.lineStyle(1.5, BRASS, 0.9);
      b.strokeRect(
        p.x - HALF - 4,
        p.y - HALF - 4,
        PRISM_SIZE + 8,
        PRISM_SIZE + 8
      );
      b.lineStyle(3, BRASS_DARK, 1);
      b.lineBetween(p.x, p.y - HALF - 4, collar.x, collar.y + 5);
      // The collar ring (hookable): brass with a cyan glint.
      const glint = 0.5 + 0.5 * Math.sin(this.clock * 4 + p.x);
      m.lineStyle(3, BRASS, 1);
      m.strokeCircle(collar.x, collar.y, 6);
      m.lineStyle(1.2, CYAN, 0.35 + 0.4 * glint);
      m.strokeCircle(collar.x, collar.y, 8.5);
    } else {
      b.fillStyle(0x3a3550, 0.9);
      b.fillRect(p.x - 5, p.y + HALF - 2, 10, 18);
      b.fillStyle(0x56506e, 0.9);
      b.fillTriangle(
        p.x - 12,
        p.y + HALF + 16,
        p.x + 12,
        p.y + HALF + 16,
        p.x,
        p.y + HALF + 4
      );
    }
    if (p.sealed) {
      b.fillStyle(IRON, 0.95);
      b.fillRect(
        p.x - HALF - 2,
        p.y - HALF - 2,
        PRISM_SIZE + 4,
        PRISM_SIZE + 4
      );
    }
    // The compass: 8 faint spokes, the next clockwise one ticked.
    for (let k = 0; k < 8; k += 1) {
      const a = k * 45;
      const { dx, dy } = angleDir(a);
      const n = Math.hypot(dx, dy);
      const r0 = HALF + 3;
      const r1 = HALF + (a === normAngle(angle + 45) ? 13 : 9);
      b.lineStyle(a === normAngle(angle + 45) ? 2 : 1.2, CYAN, 0.35);
      b.lineBetween(
        p.x + (dx / n) * r0,
        p.y + (dy / n) * r0,
        p.x + (dx / n) * r1,
        p.y + (dy / n) * r1
      );
    }
    // The crystal: an octagon of facets.
    const pts: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < 8; k += 1) {
      const a = (Math.PI / 4) * k + Math.PI / 8;
      pts.push(
        new Phaser.Math.Vector2(
          p.x + Math.cos(a) * (HALF - 1),
          p.y + Math.sin(a) * (HALF - 1)
        )
      );
    }
    m.fillStyle(CRYSTAL_DEEP, p.sealed ? 0.5 : 0.85);
    m.fillPoints(pts, true);
    m.lineStyle(1.5, CRYSTAL, 0.95);
    m.strokePoints(pts, true);
    m.lineStyle(1, CRYSTAL_DARK, 0.6);
    m.lineBetween(pts[0]!.x, pts[0]!.y, pts[4]!.x, pts[4]!.y);
    m.lineBetween(pts[2]!.x, pts[2]!.y, pts[6]!.x, pts[6]!.y);
    const glint = 0.5 + 0.5 * Math.sin(this.clock * 3 + p.y * 0.05);
    m.fillStyle(0xffffff, 0.35 + 0.4 * glint);
    m.fillTriangle(p.x - 8, p.y - 9, p.x - 2, p.y - 11, p.x - 9, p.y - 2);
    // The live spoke: a lit pointer out of the crystal.
    const { dx, dy } = angleDir(angle);
    const n = Math.hypot(dx, dy);
    const ux = dx / n;
    const uy = dy / n;
    const tipX = p.x + ux * (HALF + 14);
    const tipY = p.y + uy * (HALF + 14);
    m.lineStyle(3, 0xffffff, 0.95);
    m.lineBetween(p.x + ux * 6, p.y + uy * 6, tipX, tipY);
    m.fillStyle(0xffffff, 0.95);
    m.fillTriangle(
      tipX + ux * 5,
      tipY + uy * 5,
      tipX - uy * 4,
      tipY + ux * 4,
      tipX + uy * 4,
      tipY - ux * 4
    );
  }

  /** A brass socket with a round lens on its facing side. */
  private drawReceiver(r: ReceiverDef, lit: boolean): void {
    const m = this.mid;
    const a = r.facing ? FACING_ANGLE[r.facing] : null;
    m.fillStyle(BRASS_DARK, 1);
    m.fillCircle(r.x, r.y, 14);
    m.lineStyle(2, BRASS, 1);
    m.strokeCircle(r.x, r.y, 14);
    let lx = r.x;
    let ly = r.y;
    if (a !== null) {
      const { dx, dy } = angleDir(a);
      lx = r.x + dx * 6;
      ly = r.y + dy * 6;
      // The housing's back plate.
      m.fillStyle(BRASS_DARK, 1);
      m.fillCircle(r.x - dx * 8, r.y - dy * 8, 9);
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 8);
    m.fillStyle(lit ? BEAM : 0x2a1e3a, 1);
    m.fillCircle(lx, ly, 8);
    if (lit) {
      m.fillStyle(0xffffff, 0.7 + 0.3 * pulse);
      m.fillCircle(lx, ly, 3.5);
      this.front.fillStyle(BEAM, 0.18 + 0.1 * pulse);
      this.front.fillCircle(lx, ly, 22 + pulse * 4);
    } else {
      m.lineStyle(1.2, CYAN, 0.5);
      m.strokeCircle(lx, ly, 8);
    }
  }

  private burst(x: number, y: number, color: number, n: number): void {
    for (let i = 0; i < n; i += 1) {
      const a = (Math.PI * 2 * i) / Math.max(1, n) + this.clock * 3;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * 110,
        vy: Math.sin(a) * 110 - 20,
        age: 0,
        life: 0.45,
        color,
      });
    }
  }

  private drawEffects(dtSec: number): void {
    const f = this.front;
    for (const r of this.rings) {
      r.age += dtSec;
      const t = r.age / 0.45;
      f.lineStyle(3 * (1 - t), r.color, 0.9 * (1 - t));
      f.strokeCircle(r.x, r.y, HALF + 30 * t);
    }
    this.rings = this.rings.filter((r) => r.age < 0.45);
    if (this.sparks.length > 160) {
      this.sparks.splice(0, this.sparks.length - 160);
    }
    for (const s of this.sparks) {
      s.age += dtSec;
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      f.fillStyle(s.color, 0.85 * (1 - s.age / s.life));
      f.fillRect(s.x - 1, s.y - 1, 2.5, 2.5);
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life);
  }

  private polyline(
    g: Phaser.GameObjects.Graphics,
    pts: readonly Point[],
    width: number,
    color: number,
    alpha: number
  ): void {
    if (pts.length < 2) return;
    g.lineStyle(width, color, alpha);
    g.beginPath();
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i]!.x, pts[i]!.y);
    g.strokePath();
  }

  private dashed(
    g: Phaser.GameObjects.Graphics,
    p: Point,
    q: Point,
    color: number,
    alpha: number
  ): void {
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (len <= 0) return;
    g.lineStyle(1.5, color, alpha);
    for (let d = 0; d < len; d += 16) {
      const e = Math.min(len, d + 8);
      g.lineBetween(
        p.x + ((q.x - p.x) * d) / len,
        p.y + ((q.y - p.y) * d) / len,
        p.x + ((q.x - p.x) * e) / len,
        p.y + ((q.y - p.y) * e) / len
      );
    }
  }
}
