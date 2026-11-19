import * as Phaser from 'phaser';
import {
  levelUsesGateSeals,
  sealBroken,
  sealDoor,
  sealProgress,
  sealSource,
  type GateSealDef,
} from '../../shared/gateSeals';
import type { LevelDef, PlatformDef, Point } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

const IRON_DARK = 0x1c1826;
const IRON = 0x4a4258;
const BRASS = 0xc89b45;
const BRASS_LIGHT = 0xf2d27e;
const SIGIL = 0xffb347;
const CRIMSON = 0xff5a3c;
const SPENT = 0x5a5468;
const WHITE = 0xffffff;

/** The sigil rail runs along the ceiling, one lane per seal. */
const RAIL_TOP = 14;
const RAIL_STEP = 7;
const LINK = 11;
/** A snap's spark races to the door this fast (px/s). */
const SPARK_SPEED = 1400;

type Spark = { path: Point[]; at: number; total: number };
type Puff = { x: number; y: number; age: number; life: number; color: number };

/**
 * Gate seals (`shared/gateSeals.ts`), code-drawn: each seal's chain-sigil
 * rises from its mechanism to a lane along the ceiling and runs to the
 * seal door, with its numeral in brass at the mechanism. An intact sigil
 * glows amber and pulses toward the door; a counting or holding seal fills
 * brighter; a broken one hangs snapped and grey. A snap sends a spark down
 * the chain to the door, where the seven padlocks fall one by one. A row
 * of seven pips at the top of the view mirrors them. Presentation only.
 */
export class SealRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly seals: GateSealDef[];
  private readonly door: PlatformDef | null;
  private readonly paths: Map<string, Point[]> = new Map();
  private sparks: Spark[] = [];
  private puffs: Puff[] = [];
  /** When each padlock fell (seconds on the renderer clock). */
  private fell: Map<string, number> = new Map();
  private clock = 0;

  public static wanted(level: LevelDef): boolean {
    return levelUsesGateSeals(level);
  }

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.seals = level.gateSeals ?? [];
    this.door = sealDoor(level);
    this.back = scene.add.graphics().setDepth(9.4);
    this.fx = scene.add.graphics().setDepth(21);
    this.seals.forEach((def, i) => {
      this.paths.set(def.id, this.sigilPath(def, i));
      const src = sealSource(level, def);
      this.labels.push(
        scene.add
          .text(src.x, src.y - 30, def.id, {
            fontFamily: 'Georgia, serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#f2d27e',
            stroke: '#2a1c0c',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 1)
          .setDepth(21)
      );
    });
  }

  public destroy(): void {
    this.back.destroy();
    this.fx.destroy();
    for (const t of this.labels) t.destroy();
  }

  public onEvent(ev: string): void {
    const [kind, id] = ev.split(':');
    if (kind === 'seal-snap' && id) {
      soundManager.playRopeSnap();
      const path = this.paths.get(id);
      if (path && path.length > 1) {
        this.sparks.push({ path, at: 0, total: pathLength(path) });
        const s = path[0]!;
        this.burst(s.x, s.y, SIGIL);
      }
    } else if (kind === 'seal-count') {
      soundManager.playClockTick();
    } else if (kind === 'gate-seals-open') {
      soundManager.playPortalUnlock();
      const d = this.door;
      if (d) this.burst(d.x + d.width / 2, d.y + d.height / 2, BRASS_LIGHT);
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const back = this.back;
    const fx = this.fx;
    back.clear();
    fx.clear();
    this.seals.forEach((def, i) => {
      const path = this.paths.get(def.id);
      if (!path) return;
      const broken = sealBroken(sim, def.id);
      const fill = sealProgress(sim, def);
      this.drawSigil(back, path, broken, fill, i);
      const label = this.labels[i];
      if (label) label.setAlpha(broken ? 0.45 : 1);
    });
    this.drawDoor(sim);
    this.drawPips(sim, view);
    this.drawSparks(fx, dtSec);
    this.drawPuffs(fx, dtSec);
  }

  /** Mechanism → up to its ceiling lane → along to the door → down to its lock. */
  private sigilPath(def: GateSealDef, i: number): Point[] {
    const src = sealSource(this.level, def);
    const rail = RAIL_TOP + i * RAIL_STEP;
    const d = this.door;
    const doorX = d ? d.x + d.width / 2 : src.x;
    const lock = this.lockPoint(i);
    const start = { x: src.x, y: src.y - 22 };
    return [start, { x: src.x, y: rail }, { x: doorX, y: rail }, lock];
  }

  /** Where seal i's padlock hangs on the door. */
  private lockPoint(i: number): Point {
    const d = this.door;
    if (!d) return { x: 0, y: 0 };
    const n = Math.max(1, this.seals.length);
    const top = d.y + Math.max(60, d.height * 0.22);
    const span = Math.min(d.height * 0.6, 40 * n);
    return { x: d.x + d.width / 2, y: top + (span * i) / n };
  }

  private drawSigil(
    g: Phaser.GameObjects.Graphics,
    path: Point[],
    broken: boolean,
    fill: number,
    i: number
  ): void {
    const total = pathLength(path);
    const links = Math.max(8, Math.floor(total / LINK));
    // A snapped sigil hangs in two stubs: its ends only.
    const gapFrom = 0.18;
    const gapTo = 0.82;
    const pulse = (this.clock * 0.9 + i * 0.13) % 1;
    for (let k = 0; k <= links; k += 1) {
      const t = k / links;
      if (broken && t > gapFrom && t < gapTo) continue;
      const p = pointAt(path, t * total);
      g.lineStyle(3, IRON_DARK, broken ? 0.45 : 0.85);
      g.strokeCircle(p.x, p.y, 3);
      const lit = !broken && t <= Math.max(0.12, fill);
      const col = broken ? SPENT : lit && fill > 0 ? CRIMSON : SIGIL;
      g.lineStyle(1.4, col, broken ? 0.45 : 0.55 + 0.35 * fill);
      g.strokeCircle(p.x, p.y, 3);
      if (!broken && Math.abs(t - pulse) < 0.012) {
        g.fillStyle(SIGIL, 0.9);
        g.fillCircle(p.x, p.y, 2.4);
      }
    }
  }

  /** Seven padlocks on the door; broken ones have fallen away. */
  private drawDoor(sim: SimulationState): void {
    const d = this.door;
    if (!d) return;
    const g = this.back;
    const open = this.seals.every((s) => sealBroken(sim, s.id));
    this.seals.forEach((def, i) => {
      const p = this.lockPoint(i);
      const broken = sealBroken(sim, def.id);
      if (broken && !this.fell.has(def.id)) this.fell.set(def.id, this.clock);
      if (!broken) this.fell.delete(def.id);
      const since = broken ? this.clock - (this.fell.get(def.id) ?? 0) : 0;
      if (broken && since > 0.8) return;
      const drop = broken ? since * since * 400 : 0;
      const alpha = broken ? Math.max(0, 1 - since / 0.8) : 1;
      const x = p.x;
      const y = p.y + drop;
      g.lineStyle(2.4, IRON, alpha);
      g.strokeCircle(x, y - 6, 5);
      g.fillStyle(BRASS, alpha);
      g.fillRoundedRect(x - 8, y - 4, 16, 13, 3);
      g.fillStyle(IRON_DARK, alpha);
      g.fillCircle(x, y + 2, 2);
      g.fillRect(x - 1, y + 2, 2, 4);
    });
    if (!open) {
      g.lineStyle(2, BRASS_LIGHT, 0.35 + 0.15 * Math.sin(this.clock * 3));
      g.strokeRect(d.x - 2, d.y, d.width + 4, d.height);
    }
  }

  /** The HUD's seven pips, at the top of the view. */
  private drawPips(sim: SimulationState, view: ViewRect): void {
    const g = this.fx;
    const n = this.seals.length;
    const gap = 18;
    const x0 = view.x + view.width / 2 - ((n - 1) * gap) / 2;
    const y = view.y + 58;
    g.fillStyle(IRON_DARK, 0.55);
    g.fillRoundedRect(x0 - 14, y - 10, (n - 1) * gap + 28, 20, 9);
    this.seals.forEach((def, i) => {
      const x = x0 + i * gap;
      const broken = sealBroken(sim, def.id);
      const fill = sealProgress(sim, def);
      g.lineStyle(1.6, broken ? SPENT : BRASS_LIGHT, 0.95);
      g.strokeCircle(x, y, 6);
      if (broken) {
        g.lineStyle(1.6, SPENT, 0.95);
        g.lineBetween(x - 4, y - 4, x + 4, y + 4);
      } else if (fill > 0) {
        g.fillStyle(CRIMSON, 0.85);
        g.fillCircle(x, y, 1.5 + 3.5 * fill);
      } else {
        g.fillStyle(SIGIL, 0.75);
        g.fillCircle(x, y, 2.4);
      }
    });
  }

  private drawSparks(g: Phaser.GameObjects.Graphics, dtSec: number): void {
    const kept: Spark[] = [];
    for (const s of this.sparks) {
      s.at += SPARK_SPEED * dtSec;
      const p = pointAt(s.path, Math.min(s.at, s.total));
      g.fillStyle(WHITE, 0.95);
      g.fillCircle(p.x, p.y, 3.5);
      g.fillStyle(SIGIL, 0.5);
      g.fillCircle(p.x, p.y, 7);
      if (s.at < s.total) kept.push(s);
      else this.burst(p.x, p.y, BRASS_LIGHT);
    }
    this.sparks = kept;
  }

  private burst(x: number, y: number, color: number): void {
    this.puffs.push({ x, y, age: 0, life: 0.45, color });
  }

  private drawPuffs(g: Phaser.GameObjects.Graphics, dtSec: number): void {
    const kept: Puff[] = [];
    for (const p of this.puffs) {
      p.age += dtSec;
      const t = p.age / p.life;
      if (t >= 1) continue;
      g.lineStyle(2, p.color, 1 - t);
      g.strokeCircle(p.x, p.y, 4 + 22 * t);
      kept.push(p);
    }
    this.puffs = kept;
  }
}

const pathLength = (path: Point[]): number => {
  let n = 0;
  for (let i = 1; i < path.length; i += 1) {
    n += Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.y - path[i - 1]!.y);
  }
  return n;
};

/** The point `d` px along a polyline. */
const pointAt = (path: Point[], d: number): Point => {
  let left = d;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= seg && seg > 0) {
      const t = left / seg;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    left -= seg;
  }
  return path[path.length - 1] ?? { x: 0, y: 0 };
};
