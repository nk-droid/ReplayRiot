import * as Phaser from 'phaser';
import {
  BRIDGE_UNHOOK_RANGE,
  bridgeAnchorRing,
  bridgeSurfaceY,
  type ChainBridgeDef,
} from '../../shared/chainBridges';
import type { LevelDef, Point } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
};

const RUST = 0x7a4a32;
const RUST_LIGHT = 0xb0704a;
const IRON_DARK = 0x2e2a44;
const BRASS = 0xe3b85a;
const BRASS_DARK = 0x8a6a2a;
const SPARK = 0xffb347;
const RED = 0xff3048;
/** Links are drawn every this many px along the span. */
const LINK_PITCH = 10;
/** A collapse swings down over this long (s). */
const FALL_TIME = 0.6;

/**
 * Chain bridges (`shared/chainBridges.ts`), drawn: two rust-iron chains slung
 * between brass anchor rings with plank links between them, sagging on the
 * engine's curve; a lowered span hanging from its near ring and swinging up
 * as its lift chain (over its pulley, down to the counterweight) pulls;
 * the anchor chain along the floor; and on a cut, sparks, a "Cut!" label and
 * the span dropping to hang from its far ring. A glint marks the anchor
 * ring while you stand in unhooking reach. Presentation only.
 */
export class BridgeRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly defs: ChainBridgeDef[];
  private clock = 0;
  /** Clock time each bridge collapsed (its swing down). */
  private fellAt = new Map<string, number>();
  private sparks: Spark[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    level: LevelDef
  ) {
    this.defs = level.chainBridges ?? [];
    this.g = scene.add.graphics().setDepth(11);
    this.fx = scene.add.graphics().setDepth(19);
  }

  public onEvent(ev: string): void {
    const [kind, id] = ev.split(':');
    if (kind !== 'bridge-cut' && kind !== 'bridge-unhooked') return;
    const def = this.defs.find((d) => d.id === id);
    if (!def) return;
    this.fellAt.set(def.id, this.clock);
    const at = def.anchorChain
      ? {
          x: (def.anchorChain.from.x + def.anchorChain.to.x) / 2,
          y: def.anchorChain.from.y,
        }
      : bridgeAnchorRing(def);
    for (let i = 0; i < 18; i += 1) {
      const a = (i / 18) * Math.PI * 2;
      const sp = 60 + (i % 5) * 30;
      this.sparks.push({
        x: at.x,
        y: at.y - 4,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 80,
        age: 0,
        life: 0.5 + (i % 3) * 0.15,
      });
    }
    soundManager.playRopeSnap();
    this.label(kind === 'bridge-cut' ? 'Cut!' : 'Unhooked', at.x, at.y - 18);
  }

  public update(sim: SimulationState, dt: number, view: ViewRect): void {
    this.clock += dt;
    const g = this.g;
    g.clear();
    for (const def of this.defs) {
      // Read only: before the engine's first step it hasn't made the state.
      const st = sim.chainBridges?.[def.id] ?? {
        collapsed: false,
        lift: def.liftSwitchId ? 0 : 1,
      };
      const minX = Math.min(def.a.x, def.b.x) - 60;
      const maxX = Math.max(def.a.x, def.b.x) + 60;
      if (maxX < view.x || minX > view.x + view.width) continue;
      this.drawAnchorChain(def, st.collapsed);
      if (st.collapsed) {
        const t = Math.min(
          1,
          (this.clock - (this.fellAt.get(def.id) ?? -FALL_TIME)) / FALL_TIME
        );
        // Swings down from level to hang from its far ring.
        this.drawHanging(def.b, def.a, t);
      } else if (st.lift >= 1) {
        this.drawSpan(def);
      } else {
        this.drawHanging(def.a, def.b, 1 - st.lift);
      }
      const end = this.spanEnd(def, st.collapsed ? 0 : st.lift);
      if (def.liftPulley && !st.collapsed) this.drawLift(sim, def, end);
      this.drawRing(def.a);
      this.drawRing(def.b);
      if (def.anchorChain) this.drawRing(def.anchorChain.from);
      // You're in unhooking reach of its anchor ring: a glint.
      const ring = bridgeAnchorRing(def);
      const hx = sim.player.x + 14;
      const hy = sim.player.y + 19;
      if (
        !st.collapsed &&
        (hx - ring.x) ** 2 + (hy - ring.y) ** 2 <=
          BRIDGE_UNHOOK_RANGE * BRIDGE_UNHOOK_RANGE
      ) {
        g.lineStyle(1.5, BRASS, 0.5 + 0.4 * Math.sin(this.clock * 8));
        g.strokeCircle(ring.x, ring.y, 9);
      }
    }
    this.drawSparks(dt);
  }

  /** Where the far end of a span is: level at 1, hanging straight down at 0. */
  private spanEnd(def: ChainBridgeDef, lift: number): Point {
    const len = Math.hypot(def.b.x - def.a.x, def.b.y - def.a.y);
    const level = Math.atan2(def.b.y - def.a.y, def.b.x - def.a.x);
    const down = Math.PI / 2;
    const ang = down + (level - down) * lift;
    return {
      x: def.a.x + Math.cos(ang) * len,
      y: def.a.y + Math.sin(ang) * len,
    };
  }

  /** A walkable span: two sagging chains with plank links between. */
  private drawSpan(def: ChainBridgeDef): void {
    const g = this.g;
    const span = def.b.x - def.a.x;
    const steps = Math.max(2, Math.ceil(Math.abs(span) / LINK_PITCH));
    const pts: Point[] = [];
    for (let i = 0; i <= steps; i += 1) {
      const x = def.a.x + (span * i) / steps;
      pts.push({ x, y: bridgeSurfaceY(def, x) });
    }
    // The planks: dark links lying across the walking surface.
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p = pts[i]!;
      const q = pts[i + 1]!;
      g.fillStyle(i % 2 ? RUST : IRON_DARK, 1);
      g.fillRect(p.x, Math.min(p.y, q.y), q.x - p.x - 1, 6);
    }
    // The two load chains (front and back), slightly lower than the deck.
    for (const [dy, alpha] of [
      [2, 0.95],
      [7, 0.6],
    ] as const) {
      g.lineStyle(2.5, RUST_LIGHT, alpha);
      g.beginPath();
      g.moveTo(pts[0]!.x, pts[0]!.y + dy);
      for (const p of pts) g.lineTo(p.x, p.y + dy);
      g.strokePath();
      g.lineStyle(1, BRASS_DARK, alpha * 0.8);
      for (let i = 0; i < pts.length; i += 2) {
        g.strokeEllipse(pts[i]!.x, pts[i]!.y + dy, 7, 4);
      }
    }
  }

  /** A span hanging from `from` toward `to`'s side: `t` 0 level … 1 down. */
  private drawHanging(from: Point, to: Point, t: number): void {
    const g = this.g;
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    const level = Math.atan2(to.y - from.y, to.x - from.x);
    const down = Math.PI / 2;
    const ang = level + (down - level) * t;
    const ex = from.x + Math.cos(ang) * len;
    const ey = from.y + Math.sin(ang) * len;
    const n = Math.max(2, Math.ceil(len / LINK_PITCH));
    for (let i = 0; i < n; i += 1) {
      const x = from.x + ((ex - from.x) * (i + 0.5)) / n;
      const y = from.y + ((ey - from.y) * (i + 0.5)) / n;
      g.fillStyle(i % 2 ? RUST : IRON_DARK, 0.9);
      g.fillRect(x - 3, y - 3, 6, 6);
    }
    g.lineStyle(2.5, RUST_LIGHT, 0.9);
    g.lineBetween(from.x - 3, from.y, ex - 3, ey);
    g.lineBetween(from.x + 3, from.y, ex + 3, ey);
  }

  /** The anchor chain along the floor (snapped once cut). */
  private drawAnchorChain(def: ChainBridgeDef, cut: boolean): void {
    if (!def.anchorChain) return;
    const g = this.g;
    const { from, to } = def.anchorChain;
    const y = from.y - 3;
    const len = to.x - from.x;
    const n = Math.max(2, Math.ceil(Math.abs(len) / LINK_PITCH));
    for (let i = 0; i < n; i += 1) {
      if (cut && i >= n / 2 - 1 && i <= n / 2) continue;
      const x = from.x + (len * (i + 0.5)) / n;
      g.lineStyle(2, i % 2 ? RUST_LIGHT : RUST, 0.95);
      g.strokeEllipse(x, y, 9, 5);
    }
    if (cut) {
      g.fillStyle(RED, 0.6);
      g.fillCircle(from.x + len / 2, y, 3);
    }
  }

  /** The lift chain: span end → pulley wheel → counterweight. */
  private drawLift(
    sim: SimulationState,
    def: ChainBridgeDef,
    end: Point
  ): void {
    const g = this.g;
    const p = def.liftPulley!;
    g.lineStyle(2, RUST_LIGHT, 0.8);
    g.lineBetween(end.x, end.y, p.x, p.y);
    const cw = def.liftWeightId
      ? (sim.level.counterweights ?? []).find((c) => c.id === def.liftWeightId)
      : undefined;
    const wy = cw ? (sim.chain?.weights[cw.id]?.y ?? cw.rest) : null;
    if (cw && wy !== null) {
      // Over the wheel, along the stack ceiling, down to the weight's ring.
      g.lineBetween(p.x, p.y, cw.x, p.y);
      g.lineBetween(cw.x, p.y, cw.x, wy - 20);
    }
    g.fillStyle(IRON_DARK, 1);
    g.fillCircle(p.x, p.y, 11);
    g.lineStyle(2, BRASS, 0.9);
    g.strokeCircle(p.x, p.y, 11);
    const spin = this.clock * 2;
    g.lineBetween(
      p.x + Math.cos(spin) * 9,
      p.y + Math.sin(spin) * 9,
      p.x - Math.cos(spin) * 9,
      p.y - Math.sin(spin) * 9
    );
  }

  private drawRing(p: Point): void {
    const g = this.g;
    g.fillStyle(IRON_DARK, 1);
    g.fillRect(p.x - 4, p.y - 2, 8, 6);
    g.lineStyle(2.5, BRASS, 1);
    g.strokeCircle(p.x, p.y - 6, 5);
  }

  private drawSparks(dt: number): void {
    const fx = this.fx;
    fx.clear();
    this.sparks = this.sparks.filter((s) => {
      s.age += dt;
      if (s.age >= s.life) return false;
      s.vy += 600 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      fx.fillStyle(SPARK, 1 - s.age / s.life);
      fx.fillCircle(s.x, s.y, 2);
      return true;
    });
  }

  private label(text: string, x: number, y: number): void {
    const t = this.scene.add
      .text(x, y, text, {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '11px',
        fontStyle: '900',
        color: '#0b0719',
        backgroundColor: '#ff3048',
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setDepth(42)
      .setResolution(2);
    this.labels.push(t);
    this.scene.tweens.add({
      targets: t,
      y: y - 24,
      alpha: 0,
      delay: 600,
      duration: 450,
      onComplete: () => {
        this.labels = this.labels.filter((l) => l !== t);
        t.destroy();
      },
    });
  }

  public destroy(): void {
    this.g.destroy();
    this.fx.destroy();
    for (const t of this.labels) t.destroy();
    this.labels = [];
  }
}
