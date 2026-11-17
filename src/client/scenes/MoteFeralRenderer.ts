import * as Phaser from 'phaser';
import {
  FERAL_FOLLOW_TICKS,
  FERAL_TEAR_TICKS,
  feralTarget,
  feralTrailRing,
} from '../../shared/feral';
import type { LevelDef } from '../../shared/levels';
import {
  MOTE_DISPERSE_TICKS,
  NODE_SUPPRESS_TICKS,
  moteDestroyed,
  moteDispersedLeft,
  motePosition,
  moteRadius,
  nodeSuppressedLeft,
  type MoteDef,
} from '../../shared/motes';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type ActorState,
  type SimulationState,
} from '../../shared/simulation';
import { actorInWater } from '../../shared/water';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

/** Strain colours (as `CorruptionRenderer`). */
const COLOR: Record<string, number> = {
  stall: 0xb9b4cc,
  loop: 0xffbe0b,
  mirror: 0x7fe7ff,
  feral: 0xff3d5a,
};
const INK = 0x161126;
const EMBER = 0xff8a3d;
const ASH = 0x2a0d14;
/** Paths are drawn for the first 3 s of each attempt (`enemies.md` §9). */
const GUIDE_TICKS = 180;

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: number;
};

/**
 * Rift motes, darkened nodes and ferals, drawn (`shared/motes.ts`,
 * `shared/feral.ts`), on top of `CorruptionRenderer`:
 * - a **mote**: a knot of static in its strain's colour with crackling
 *   tendrils and a short trail; its whole path drawn faintly for the first
 *   3 s; dispersed, a flickering dashed outline with the 4 s draining;
 * - a **dark node**: the crystal guttering, a white arc for the 4 s left;
 * - a **feral**: the 0.75 s tear (jagged rips and a filling crimson ring),
 *   then ragged burning-paper edges, red eyes in the hood and a thin red
 *   thread to whoever it hunts.
 * Presentation only: the engine owns every rule.
 */
export class MoteFeralRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly under: Phaser.GameObjects.Graphics;
  private clock = 0;
  private sparks: Spark[] = [];
  /** Each mote's recent centres (client history). */
  private trails = new Map<string, Array<{ x: number; y: number }>>();
  /** Feral static and portal rings: draw the 3 s ring footprints. */
  private readonly feralLevel: boolean;

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.under = scene.add.graphics().setDepth(9.8);
    this.g = scene.add.graphics().setDepth(22.5);
    this.feralLevel =
      Boolean(level.portals?.length) &&
      [
        ...(level.riftFields ?? []),
        ...(level.motes ?? []),
        ...(level.rifts ?? []),
      ].some((f) => f.strain === 'feral');
  }

  /** Bursts and sounds for this tick's mote, node and feral events. */
  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b] = ev.split(':');
    const mote = (this.level.motes ?? []).find((m) => m.id === a);
    const field = (this.level.riftFields ?? []).find((f) => f.id === a);
    switch (kind) {
      case 'mote-dispersed':
        if (mote) {
          const p = motePosition(mote, sim.tick);
          this.burst(p.x, p.y, COLOR[mote.strain] ?? 0xffffff, 14, 110);
          soundManager.playArrowStick();
        }
        break;
      case 'mote-destroyed':
        if (mote) {
          // A Resonance Arrow unmakes it: a white shatter, gone for good.
          const p = motePosition(mote, sim.tick);
          this.burst(p.x, p.y, 0xffffff, 18, 150);
          this.burst(p.x, p.y, COLOR[mote.strain] ?? 0xffffff, 10, 90);
          soundManager.playCloneShatter();
        }
        break;
      case 'mote-reformed':
        if (mote) {
          const p = motePosition(mote, sim.tick);
          this.burst(p.x, p.y, COLOR[mote.strain] ?? 0xffffff, 8, -60);
        }
        break;
      case 'mote-sting':
        if (mote) {
          const p = motePosition(mote, sim.tick);
          this.burst(p.x, p.y, 0xffffff, 6, 60);
          soundManager.playClockTick();
        }
        break;
      case 'rift-node-hit':
        if (field) {
          this.burst(field.nodeAt.x, field.nodeAt.y - 10, 0xffffff, 16, 140);
          soundManager.playStunHit();
        }
        break;
      case 'rift-node-relit':
        if (field) {
          this.burst(
            field.nodeAt.x,
            field.nodeAt.y - 10,
            COLOR[field.strain] ?? 0xffffff,
            10,
            80
          );
          soundManager.playClockTick();
        }
        break;
      case 'clone-fractured':
        if (b === 'feral') soundManager.playHoundGrowl();
        break;
      case 'feral-spread': {
        const g = sim.ghosts[Number(b)];
        if (g) {
          this.burst(
            g.x + ACTOR_WIDTH / 2,
            g.y + ACTOR_HEIGHT / 2,
            COLOR.feral!,
            14,
            120
          );
        }
        soundManager.playDevour();
        break;
      }
      default:
        break;
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.g.clear();
    this.under.clear();
    for (const def of this.level.motes ?? []) this.drawMote(sim, def, view);
    for (const f of this.level.riftFields ?? []) {
      const left = nodeSuppressedLeft(sim, f);
      if (left > 0) this.drawDarkNode(f.nodeAt.x, f.nodeAt.y, left);
    }
    for (const ghost of sim.ghosts) {
      if (ghost.alive && ghost.strain === 'feral') this.drawFeral(sim, ghost);
    }
    if (this.feralLevel) this.drawRingTrails(sim);
    this.drawSparks(dtSec);
  }

  public destroy(): void {
    this.g.destroy();
    this.under.destroy();
  }

  private burst(
    x: number,
    y: number,
    color: number,
    count: number,
    speed: number
  ): void {
    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const s = Math.abs(speed) * (0.6 + Math.random() * 0.5);
      // A negative speed draws the sparks inward (a mote gathering itself).
      const r = speed < 0 ? 26 : 0;
      this.sparks.push({
        x: x + Math.cos(a) * r,
        y: y + Math.sin(a) * r,
        vx: Math.cos(a) * s * (speed < 0 ? -0.5 : 1),
        vy: Math.sin(a) * s * (speed < 0 ? -0.5 : 1),
        age: 0,
        life: 0.45,
        color,
      });
    }
  }

  /** A knot of static, its path for the first 3 s, its trail and crackle. */
  private drawMote(sim: SimulationState, def: MoteDef, view: ViewRect): void {
    const color = COLOR[def.strain] ?? 0xffffff;
    const r = moteRadius(def);
    if (sim.tick < GUIDE_TICKS) {
      const fade = 1 - sim.tick / GUIDE_TICKS;
      this.under.lineStyle(2, color, 0.45 * fade);
      const pts = def.mode === 'loop' ? [...def.path, def.path[0]!] : def.path;
      for (let i = 1; i < pts.length; i += 1) {
        this.dashed(this.under, pts[i - 1]!, pts[i]!, 8, 6);
      }
      for (const p of def.path) {
        this.under.fillStyle(color, 0.5 * fade);
        this.under.fillCircle(p.x, p.y, 3);
      }
    }
    if (moteDestroyed(sim, def)) {
      this.trails.delete(def.id);
      return;
    }
    const p = motePosition(def, sim.tick);
    if (p.x < view.x - 60 || p.x > view.x + view.width + 60) return;
    const trail = this.trails.get(def.id) ?? [];
    trail.push({ x: p.x, y: p.y });
    if (trail.length > 14) trail.shift();
    this.trails.set(def.id, trail);
    const left = moteDispersedLeft(sim, def);
    const g = this.g;
    if (left > 0) {
      // Scattered: a faint flickering outline that keeps drifting.
      const flick = 0.18 + 0.17 * Math.abs(Math.sin(this.clock * 23 + p.x));
      g.lineStyle(1.5, color, flick);
      const steps = 12;
      for (let s = 0; s < steps; s += 2) {
        const a0 = (Math.PI * 2 * s) / steps + this.clock;
        g.beginPath();
        g.arc(p.x, p.y, r, a0, a0 + Math.PI / steps);
        g.strokePath();
      }
      g.lineStyle(2, 0xffffff, 0.45);
      g.beginPath();
      g.arc(
        p.x,
        p.y,
        r + 5,
        -Math.PI / 2,
        -Math.PI / 2 + (Math.PI * 2 * left) / MOTE_DISPERSE_TICKS
      );
      g.strokePath();
      return;
    }
    trail.forEach((t, i) => {
      g.fillStyle(color, (0.25 * (i + 1)) / trail.length);
      g.fillCircle(t.x, t.y, 2 + (r * 0.5 * (i + 1)) / trail.length);
    });
    g.fillStyle(color, 0.16 + 0.08 * Math.sin(this.clock * 9));
    g.fillCircle(p.x, p.y, r + 6);
    g.fillStyle(INK, 0.85);
    g.fillCircle(p.x, p.y, r - 2);
    g.lineStyle(2, color, 0.95);
    g.strokeCircle(p.x, p.y, r - 2);
    // Crackling tendrils that jump every few frames.
    const frame = Math.floor(this.clock * 16);
    for (let i = 0; i < 5; i += 1) {
      const seed = Math.sin(i * 12.9898 + frame * 78.233 + p.x) * 43758.5453;
      const f = seed - Math.floor(seed);
      const a = f * Math.PI * 2;
      const len = r * (0.8 + f * 0.9);
      const mx = p.x + Math.cos(a + 0.4) * len * 0.6;
      const my = p.y + Math.sin(a + 0.4) * len * 0.6;
      g.lineStyle(1.4, i % 2 ? 0xffffff : color, 0.8);
      g.beginPath();
      g.moveTo(p.x + Math.cos(a) * (r - 4), p.y + Math.sin(a) * (r - 4));
      g.lineTo(mx, my);
      g.lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len);
      g.strokePath();
    }
    g.fillStyle(0xffffff, 0.8);
    g.fillCircle(p.x, p.y, 2.5);
  }

  /** A node an arrow has silenced: guttering sparks and the time left. */
  private drawDarkNode(x: number, y: number, left: number): void {
    const g = this.g;
    g.lineStyle(2.5, 0xffffff, 0.75);
    g.beginPath();
    g.arc(
      x,
      y - 10,
      17,
      -Math.PI / 2,
      -Math.PI / 2 + (Math.PI * 2 * left) / NODE_SUPPRESS_TICKS
    );
    g.strokePath();
    // A snapped arrow in the crystal.
    g.lineStyle(2, 0x8a6a3a, 1);
    g.lineBetween(x - 9, y - 16, x + 1, y - 10);
    g.lineStyle(1.5, 0xe8e0c8, 1);
    g.lineBetween(x - 11, y - 18, x - 7, y - 15);
    if (Math.random() < 0.25) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 12,
        y: y - 12,
        vx: (Math.random() - 0.5) * 30,
        vy: -20 - Math.random() * 30,
        age: 0,
        life: 0.5,
        color: 0xd9d4f0,
      });
    }
  }

  /**
   * A feral: the tear first (rips across the body, a crimson ring filling
   * for 0.75 s), then torn burning edges, red eyes and its target thread.
   */
  private drawFeral(sim: SimulationState, ghost: ActorState): void {
    const g = this.g;
    const cx = ghost.x + ACTOR_WIDTH / 2;
    const cy = ghost.y + ACTOR_HEIGHT / 2;
    const top = ghost.y;
    const red = COLOR.feral!;
    const frame = Math.floor(this.clock * 14);
    const jag = (i: number): number => {
      const s = Math.sin(i * 91.7 + frame * 13.1 + cx) * 9871.3;
      return s - Math.floor(s);
    };
    if (ghost.strainTicks < FERAL_TEAR_TICKS) {
      const frac = ghost.strainTicks / FERAL_TEAR_TICKS;
      g.lineStyle(3, INK, 0.5);
      g.strokeCircle(cx, cy, 26);
      g.lineStyle(3, red, 0.95);
      g.beginPath();
      g.arc(cx, cy, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      g.strokePath();
      // Rips spreading across the body as it tears.
      const rips = 2 + Math.floor(frac * 5);
      for (let i = 0; i < rips; i += 1) {
        const y0 = top + 4 + jag(i) * (ACTOR_HEIGHT - 8);
        g.lineStyle(1.6, i % 2 ? EMBER : red, 0.9);
        g.beginPath();
        g.moveTo(ghost.x + 2, y0);
        g.lineTo(cx - 3, y0 + (jag(i + 7) - 0.5) * 8);
        g.lineTo(cx + 4, y0 + (jag(i + 3) - 0.5) * 8);
        g.lineTo(ghost.x + ACTOR_WIDTH - 2, y0 + (jag(i + 5) - 0.5) * 6);
        g.strokePath();
      }
      return;
    }
    // Torn, smouldering edges: a ragged outline that never sits still.
    const pts: Phaser.Math.Vector2[] = [];
    const n = 18;
    for (let i = 0; i < n; i += 1) {
      const a = (Math.PI * 2 * i) / n;
      const rx = ACTOR_WIDTH / 2 + 2 + jag(i) * 5;
      const ry = ACTOR_HEIGHT / 2 + 1 + jag(i + 31) * 5;
      pts.push(
        new Phaser.Math.Vector2(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry)
      );
    }
    g.lineStyle(2, ASH, 0.8);
    g.strokePoints(pts, true);
    g.lineStyle(1.2, EMBER, 0.55 + 0.3 * Math.sin(this.clock * 10));
    g.strokePoints(pts, true);
    // Red eyes in the hood, looking its way.
    const look = ghost.facing * 2;
    const glow = ghost.stunTicks > 0 ? 0.35 : 1;
    g.fillStyle(red, 0.35 * glow);
    g.fillCircle(cx - 4 + look, top + 10, 4);
    g.fillCircle(cx + 4 + look, top + 10, 4);
    g.fillStyle(0xffd0d6, glow);
    g.fillCircle(cx - 4 + look, top + 10, 1.6);
    g.fillCircle(cx + 4 + look, top + 10, 1.6);
    // Stage 90: it swims like a stone; ember bubbles stream off its hood.
    if (actorInWater(sim, ghost)) {
      for (let i = 0; i < 4; i += 1) {
        const t = (this.clock * 0.9 + i / 4) % 1;
        const bx = cx + Math.sin((t + i) * 7) * 5;
        g.lineStyle(1.2, i % 2 ? EMBER : red, 0.8 * (1 - t));
        g.strokeCircle(bx, top - 2 - t * 34, 1.5 + t * 2.5);
      }
    }
    if (ghost.stunTicks > 0) return;
    // The thread: who it hunts is never hidden.
    const target = feralTarget(sim, ghost);
    if (!target) return;
    // Following its target through a ring (stage 71): the thread runs to
    // the ring it is making for.
    const trail = feralTrailRing(sim, ghost, target);
    const tx = trail ? trail.ring.x : target.x + ACTOR_WIDTH / 2;
    const ty = trail ? trail.ring.y : target.y + ACTOR_HEIGHT / 2;
    g.lineStyle(1.2, red, 0.55);
    this.dashed(g, { x: cx + look, y: top + 10 }, { x: tx, y: ty }, 6, 4);
    g.lineStyle(1.5, red, 0.7);
    g.strokeCircle(tx, ty, 6 + Math.sin(this.clock * 8));
  }

  /**
   * A red footprint on a ring that you or a clean echo went into in the
   * last 3 s (a feral will follow through it), fading and draining as the
   * 3 s run out.
   */
  private drawRingTrails(sim: SimulationState): void {
    const passes = sim.portals?.passes;
    if (!passes) return;
    const g = this.g;
    const red = COLOR.feral!;
    for (const [key, pass] of Object.entries(passes)) {
      const actor =
        key === 'p'
          ? sim.player
          : key.startsWith('g')
            ? sim.ghosts[Number(key.slice(1))]
            : undefined;
      if (!actor?.alive || actor.strain !== 'none') continue;
      const left = FERAL_FOLLOW_TICKS - (sim.tick - pass.tick);
      if (left <= 0) continue;
      const def = (this.level.portals ?? []).find((d) => d.id === pass.id);
      if (!def) continue;
      const at = pass.side === 'a' ? def.a : def.b;
      const fade = left / FERAL_FOLLOW_TICKS;
      g.fillStyle(red, 0.75 * fade);
      g.fillEllipse(at.x - 4, at.y + 3, 5, 9);
      g.fillEllipse(at.x + 4, at.y - 5, 5, 9);
      g.lineStyle(2, red, 0.8 * fade);
      g.beginPath();
      g.arc(at.x, at.y, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fade);
      g.strokePath();
    }
  }

  private dashed(
    g: Phaser.GameObjects.Graphics,
    a: { x: number; y: number },
    b: { x: number; y: number },
    on: number,
    off: number
  ): void {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len <= 0) return;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    for (let d = 0; d < len; d += on + off) {
      const e = Math.min(len, d + on);
      g.lineBetween(a.x + ux * d, a.y + uy * d, a.x + ux * e, a.y + uy * e);
    }
  }

  private drawSparks(dtSec: number): void {
    if (this.sparks.length > 200) {
      this.sparks.splice(0, this.sparks.length - 200);
    }
    for (const s of this.sparks) {
      s.age += dtSec;
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      this.g.fillStyle(s.color, 0.8 * (1 - s.age / s.life));
      this.g.fillRect(s.x - 1, s.y - 1, 2.5, 2.5);
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life);
  }
}
