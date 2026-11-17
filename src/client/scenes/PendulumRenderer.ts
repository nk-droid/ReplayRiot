import * as Phaser from 'phaser';
import type { LevelDef } from '../../shared/levels';
import {
  PENDULUM_BLADE_RADIUS,
  bladeCenter,
  type PendulumDef,
} from '../../shared/pendulums';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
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

// Palette from the pendulum spec (environment_assets.md §5).
const IRON = 0x4a4466;
const IRON_DARK = 0x2e2a44;
const STEEL = 0xc9c4e6;
const STEEL_DARK = 0x7c76a0;
const BRASS = 0xb8893a;
const BRASS_LIGHT = 0xe0b45c;
const GLINT = 0xff3048;
const SPARK = 0xffb347;

/** The crescent: the hit circle's lower arc, hollowed by a circle this far back toward the pivot. */
const HOLLOW_BACK = 18;
/** Points along each crescent arc. */
const ARC_STEPS = 14;

/**
 * Pendulum blades (`shared/pendulums.ts`), drawn: a brass hub on a ceiling
 * rod, an iron arm with brass collars, a steel crescent whose edge is the
 * hit circle (a faint red ring marks the rest of its reach), a motion blur
 * at speed, and sparks and a quiver when a statue halts it. Drawn in front
 * of stone (blades pass through it), behind sentinels and you.
 * Presentation only: the engine owns every rule.
 */
export class PendulumRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly defs: PendulumDef[];
  /** Last few drawn angles per pendulum (motion blur), newest first. */
  private trail = new Map<string, number[]>();
  /** Clock time each pendulum was last halted (for its quiver). */
  private haltedAt = new Map<string, number>();
  private sparks: Spark[] = [];
  private clock = 0;

  constructor(scene: Phaser.Scene, level: LevelDef) {
    this.defs = level.pendulums ?? [];
    this.g = scene.add.graphics().setDepth(17);
    this.fx = scene.add.graphics().setDepth(22);
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, id, key] = ev.split(':');
    if (kind === 'pendulum-halted') {
      soundManager.playArrowSnap();
      soundManager.playDrawbridgeSlam();
      this.haltedAt.set(id ?? '', this.clock);
      const def = this.defs.find((d) => d.id === id);
      const st = sim.pendulums.find((p) => p.id === id);
      if (!def || !st) return;
      const c = bladeCenter(def, st.angle);
      // Sparks where the blade meets the stone.
      let hit = c;
      const g = key?.startsWith('g') ? sim.ghosts[Number(key.slice(1))] : null;
      const crate = key?.startsWith('c:')
        ? sim.crates.find((cr) => cr.id === key.slice(2))
        : null;
      const box = g
        ? { x: g.x, y: g.y, w: ACTOR_WIDTH, h: ACTOR_HEIGHT }
        : crate
          ? { x: crate.x, y: crate.y, w: crate.size, h: crate.size }
          : null;
      if (box) {
        hit = {
          x: Phaser.Math.Clamp(c.x, box.x, box.x + box.w),
          y: Phaser.Math.Clamp(c.y, box.y, box.y + box.h),
        };
      }
      this.burst(hit.x, hit.y, 18);
    } else if (kind === 'pendulum-freed') {
      soundManager.playCloneRelease();
      this.haltedAt.delete(id ?? '');
    } else if (kind === 'clone-shot' && key?.startsWith('pendulum-')) {
      soundManager.playArrowSnap();
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const g = this.g;
    const fx = this.fx;
    g.clear();
    fx.clear();
    for (const st of sim.pendulums) {
      const def = this.defs.find((d) => d.id === st.id);
      if (!def) continue;
      const reach = def.length + PENDULUM_BLADE_RADIUS;
      if (
        def.pivot.x + reach < view.x - 40 ||
        def.pivot.x - reach > view.x + view.width + 40
      ) {
        continue;
      }
      let angle = st.angle;
      const since = this.haltedAt.get(st.id);
      if (st.halted && since !== undefined) {
        // Halted: a quiver on the strike, then a small shiver every ~⅓ s.
        const t = this.clock - since;
        const shake = t < 0.25 ? Math.sin(t * 90) * (0.25 - t) * 6 : 0;
        const shiver =
          Math.floor((this.clock - since) * 60) % 20 < 2 ? 0.35 : 0;
        angle += shake + shiver;
        if (Math.random() < 0.04) {
          const c = bladeCenter(def, st.angle);
          this.burst(c.x, c.y, 2);
        }
      }
      const trail = this.trail.get(st.id) ?? [];
      // Motion blur when it swings fast (over ~70% of its top speed).
      const speed = trail.length > 0 ? Math.abs(angle - trail[0]!) : 0;
      const top = (def.amplitude * 2 * Math.PI) / Math.max(1, def.period);
      if (!st.halted && speed > top * 0.7) {
        trail.slice(0, 3).forEach((a, i) => {
          this.drawBlade(g, def, a, 0.22 - i * 0.06, false);
        });
      }
      this.drawRod(g, def);
      this.drawArm(g, def, angle);
      this.drawBlade(g, def, angle, 1, true);
      this.drawHub(g, def);
      trail.unshift(angle);
      if (trail.length > 4) trail.length = 4;
      this.trail.set(st.id, trail);
    }
    this.drawSparks(fx, dtSec);
  }

  /** The ceiling rod and bracket the pendulum hangs from. */
  private drawRod(g: Phaser.GameObjects.Graphics, def: PendulumDef): void {
    const { x, y } = def.pivot;
    if (y > 4) {
      g.fillStyle(IRON_DARK, 1);
      g.fillRect(x - 4, 0, 8, y);
      g.fillStyle(IRON, 1);
      g.fillRect(x - 2, 0, 3, y);
    }
    g.fillStyle(IRON_DARK, 1);
    g.fillRect(x - 16, y - 18, 32, 8);
    g.fillStyle(BRASS, 1);
    g.fillRect(x - 16, y - 18, 32, 2);
  }

  /** The brass hub with a cog face (24 px). */
  private drawHub(g: Phaser.GameObjects.Graphics, def: PendulumDef): void {
    const { x, y } = def.pivot;
    g.fillStyle(BRASS, 1);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      g.fillCircle(x + Math.cos(a) * 11, y + Math.sin(a) * 11, 3);
    }
    g.fillCircle(x, y, 11);
    g.fillStyle(BRASS_LIGHT, 1);
    g.fillCircle(x - 2, y - 2, 5);
    g.fillStyle(IRON_DARK, 1);
    g.fillCircle(x, y, 3);
  }

  /** The iron arm (8 px) with a brass collar every 40 px. */
  private drawArm(
    g: Phaser.GameObjects.Graphics,
    def: PendulumDef,
    angle: number
  ): void {
    const end = bladeCenter(def, angle);
    const { x, y } = def.pivot;
    const ux = (end.x - x) / Math.max(1, def.length);
    const uy = (end.y - y) / Math.max(1, def.length);
    g.lineStyle(8, IRON_DARK, 1);
    g.lineBetween(x, y, end.x, end.y);
    g.lineStyle(4, IRON, 1);
    g.lineBetween(x, y, end.x, end.y);
    g.lineStyle(1, STEEL_DARK, 0.8);
    g.lineBetween(
      x - uy * 1.5,
      y + ux * 1.5,
      end.x - uy * 1.5,
      end.y + ux * 1.5
    );
    for (let d = 40; d < def.length - 20; d += 40) {
      g.lineStyle(9, BRASS, 1);
      g.lineBetween(x + ux * d, y + uy * d, x + ux * (d + 4), y + uy * (d + 4));
    }
  }

  /**
   * The blade: a steel crescent filling the hit circle's lower arc, a brass
   * spine and boss where the arm meets it, a crimson edge glint, and a faint
   * ring for the rest of its reach.
   */
  private drawBlade(
    g: Phaser.GameObjects.Graphics,
    def: PendulumDef,
    angle: number,
    alpha: number,
    full: boolean
  ): void {
    const c = bladeCenter(def, angle);
    const R = PENDULUM_BLADE_RADIUS;
    const ux = (c.x - def.pivot.x) / Math.max(1, def.length);
    const uy = (c.y - def.pivot.y) / Math.max(1, def.length);
    const at = (r: number, phi: number, back = 0): Phaser.Math.Vector2 => {
      // phi measured from the arm's direction (outward), positive toward +v.
      const cos = Math.cos(phi);
      const sin = Math.sin(phi);
      const dx = ux * cos - uy * sin;
      const dy = uy * cos + ux * sin;
      return new Phaser.Math.Vector2(
        c.x - ux * back + dx * r,
        c.y - uy * back + dy * r
      );
    };
    // Horns: where the hollowing circle meets the hit circle, seen from
    // each circle's centre.
    const hornOut = Math.acos(-HOLLOW_BACK / (2 * R));
    const hornIn = Math.acos(HOLLOW_BACK / (2 * R));
    const crescent = (
      rOut: number,
      rIn: number,
      k: number
    ): Phaser.Math.Vector2[] => {
      const pts: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= ARC_STEPS; i += 1) {
        pts.push(at(rOut, k * hornOut * (-1 + (2 * i) / ARC_STEPS)));
      }
      for (let i = 0; i <= ARC_STEPS; i += 1) {
        pts.push(at(rIn, k * hornIn * (1 - (2 * i) / ARC_STEPS), HOLLOW_BACK));
      }
      return pts;
    };
    const blade = crescent(R, R, 1);
    g.fillStyle(STEEL_DARK, alpha);
    g.fillPoints(blade, true);
    if (!full) return;
    // Lighter face inside the edge.
    g.fillStyle(STEEL, alpha);
    g.fillPoints(crescent(R - 5, R + 2, 0.8), true);
    // Crimson edge glint along the cutting edge.
    g.lineStyle(2, GLINT, 0.9 * alpha);
    g.strokePoints(blade.slice(2, ARC_STEPS - 1), false);
    // Brass spine and boss where the arm holds the blade.
    const boss = at(0, 0, 0);
    const spine = at(R - HOLLOW_BACK + 3, 0);
    g.lineStyle(6, BRASS, alpha);
    g.lineBetween(boss.x, boss.y, spine.x, spine.y);
    g.fillStyle(BRASS, alpha);
    g.fillCircle(boss.x, boss.y, 7);
    g.fillStyle(BRASS_LIGHT, alpha);
    g.fillCircle(boss.x - 1.5, boss.y - 1.5, 3);
    // The rest of its reach.
    g.lineStyle(1.5, GLINT, 0.22 * alpha);
    g.strokeCircle(c.x, c.y, R);
  }

  private burst(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 160;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 40,
        age: 0,
        life: 0.3 + Math.random() * 0.35,
        color: i % 3 === 0 ? 0xffffff : SPARK,
      });
    }
  }

  private drawSparks(fx: Phaser.GameObjects.Graphics, dtSec: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.age += dtSec;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy += 400 * dtSec;
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      fx.fillStyle(s.color, 1 - s.age / s.life);
      fx.fillCircle(s.x, s.y, 1.6);
    }
  }

  public destroy(): void {
    this.g.destroy();
    this.fx.destroy();
  }
}
