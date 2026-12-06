import * as Phaser from 'phaser';
import type { CannonDef } from '../../shared/chain';
import { CANNON_TELL_TICKS, cannonTicksToShot } from '../../shared/ironCrates';
import { levelWidth, type LevelDef } from '../../shared/levels';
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
  color: number;
};

const MAGENTA = 0xff4fd8;
const IRON_DARK = 0x2e2a44;
const BRASS = 0xe3b85a;
const DUST = 0xb9a98c;
const ORANGE = 0xff8a2a;
/** Each cannon's line is marked for the first 2 s of an attempt. */
const LINE_MARK_TICKS = 120;

/**
 * The Belfry's iron (`shared/ironCrates.ts`), drawn: storm cannons' 0.5 s
 * charge glow and their bolt lines for the first 2 s, bolted cover crates'
 * floor brackets, and the two-pusher rule (a "needs two" tag on a lone
 * push, scraping dust while two shove). Stone blocks (`heavyCrates.ts`)
 * get a chain collar and a four-link Heavy mark, and spark as they topple. Presentation only: the engine owns
 * every rule. Hooked from `ChainRenderer`.
 */
export class IronRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly cannons: Array<{ def: CannonDef; endX: number }>;
  private readonly bolted: Array<{ id: string; size: number }>;
  /** Stone blocks (`heavyCrates.ts`): a chain collar and a Heavy mark. */
  private readonly stones: string[];
  private sparks: Spark[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private clock = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    level: LevelDef
  ) {
    this.g = scene.add.graphics().setDepth(15);
    const worldW = levelWidth(level);
    // Where each cannon's line meets stone (its bolts snap there at most).
    this.cannons = (level.cannons ?? []).map((def) => {
      let endX = def.dir > 0 ? worldW : 0;
      for (const p of level.platforms) {
        if (p.style === 'ledge' || p.style === 'bridge') continue;
        if (def.y <= p.y || def.y >= p.y + p.height) continue;
        if (def.dir > 0 && p.x >= def.x) endX = Math.min(endX, p.x);
        if (def.dir < 0 && p.x + p.width <= def.x) {
          endX = Math.max(endX, p.x + p.width);
        }
      }
      return { def, endX };
    });
    this.bolted = level.crates
      .filter((c) => c.fixed)
      .map((c) => ({ id: c.id, size: c.size }));
    this.stones = level.crates
      .filter((c) => c.material === 'stone' && !c.hangFrom && !c.rope)
      .map((c) => c.id);
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, id, need] = ev.split(':');
    const crate = sim.crates.find((c) => c.id === id);
    if (!crate) return;
    if (kind === 'iron-strain') {
      soundManager.playClockTick();
      const n = Number(need);
      const text = n === 2 ? 'Needs two' : n > 2 ? `Needs ${n}` : 'Won’t budge';
      this.label(text, crate.x + crate.size / 2, crate.y - 8, ORANGE);
    } else if (kind === 'iron-shove') {
      soundManager.playArrowSnap();
      this.dust(crate.x + crate.size / 2, crate.y + crate.size, 8);
    } else if (kind === 'heavy-topple') {
      // Too heavy to hold: the hooks rip out with a spark as it tips.
      soundManager.playRopeSnap();
      this.dust(crate.x + crate.size / 2, crate.y + crate.size, 10);
      for (let i = 0; i < 8; i += 1) {
        const a = -Math.PI / 2 + (i - 3.5) * 0.35;
        this.sparks.push({
          x: crate.x + crate.size / 2,
          y: crate.y + 6,
          vx: Math.cos(a) * 90,
          vy: Math.sin(a) * 90,
          age: 0,
          life: 0.35,
          color: ORANGE,
        });
      }
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const g = this.g;
    g.clear();
    const inView = (x0: number, x1: number): boolean =>
      Math.max(x0, x1) > view.x - 60 &&
      Math.min(x0, x1) < view.x + view.width + 60;

    for (const { def, endX } of this.cannons) {
      if (!inView(def.x, endX)) continue;
      // The line, faint, for the first 2 s.
      if (sim.tick < LINE_MARK_TICKS) {
        const a = 0.35 * (1 - sim.tick / LINE_MARK_TICKS);
        g.lineStyle(2, MAGENTA, a);
        const step = 14 * def.dir;
        for (let x = def.x; (endX - x) * def.dir > 0; x += step) {
          const x1 =
            def.dir > 0 ? Math.min(x + 7, endX) : Math.max(x - 7, endX);
          g.lineBetween(x, def.y, x1, def.y);
        }
      }
      // The charge glow: the last 30 ticks before each shot.
      const left = cannonTicksToShot(def, sim.tick);
      if (left > 0 && left <= CANNON_TELL_TICKS) {
        const k = 1 - left / CANNON_TELL_TICKS;
        const flicker = 0.75 + 0.25 * Math.sin(this.clock * 40);
        g.fillStyle(MAGENTA, 0.18 + 0.3 * k * flicker);
        g.fillCircle(def.x, def.y, 6 + 10 * k);
        g.fillStyle(0xffffff, 0.5 * k);
        g.fillCircle(def.x, def.y, 2 + 3 * k);
      }
    }

    // Bolted cover crates: an iron bracket bolted to the floor each side.
    for (const b of this.bolted) {
      const c = sim.crates.find((x) => x.id === b.id);
      if (!c || !inView(c.x, c.x + b.size)) continue;
      const base = c.y + b.size;
      for (const [x, w] of [
        [c.x - 6, 8],
        [c.x + b.size - 2, 8],
      ] as const) {
        g.fillStyle(IRON_DARK, 1);
        g.fillRect(x, base - 12, w, 12);
        g.fillStyle(BRASS, 1);
        g.fillCircle(x + w / 2, base - 8, 1.6);
        g.fillCircle(x + w / 2, base - 3, 1.6);
      }
    }

    // Stone blocks: an iron collar band and the four-link Heavy mark.
    for (const id of this.stones) {
      const c = sim.crates.find((x) => x.id === id);
      if (!c || !inView(c.x, c.x + c.size)) continue;
      const s = c.size;
      g.fillStyle(IRON_DARK, 0.9);
      g.fillRect(c.x + 1, c.y + s * 0.22, s - 2, 5);
      g.fillStyle(BRASS, 1);
      g.fillCircle(c.x + 5, c.y + s * 0.22 + 2.5, 1.4);
      g.fillCircle(c.x + s - 5, c.y + s * 0.22 + 2.5, 1.4);
      g.lineStyle(1.5, BRASS, 0.95);
      for (let k = 0; k < 4; k += 1) {
        const lx = c.x + s / 2 + (k - 1.5) * 7;
        g.strokeEllipse(lx, c.y + s * 0.62, 6, 9);
      }
    }

    // Two pushers: dust off the trailing edge while it slides.
    for (const c of sim.crates) {
      if (!c.push || c.push <= 0 || c.push % 6 !== 1) continue;
      if (!c.prevX || c.prevX === c.x) continue;
      const back = c.x > c.prevX ? c.x : c.x + c.size;
      this.dust(back, c.y + c.size, 2);
    }

    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.age += dtSec;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      s.vy += 200 * dtSec;
      g.fillStyle(s.color, 0.8 * (1 - s.age / s.life));
      g.fillCircle(s.x, s.y, 2);
    }
  }

  private dust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      const a = Math.PI + (i / Math.max(1, count - 1)) * Math.PI;
      const v = 40 + Math.random() * 50;
      this.sparks.push({
        x,
        y: y - 2,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.6,
        age: 0,
        life: 0.3 + Math.random() * 0.2,
        color: DUST,
      });
    }
  }

  private label(text: string, x: number, y: number, color: number): void {
    // One tag at a time per word nearby: a repeat while the last still
    // shows would overlap it.
    if (
      this.labels.some(
        (l) =>
          l.text === text &&
          Math.abs(l.x - x) < l.width + 8 &&
          Math.abs(l.y - y) < 40
      )
    ) {
      return;
    }
    const t = this.scene.add
      .text(x, y, text, {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '11px',
        fontStyle: '900',
        color: '#0b0719',
        backgroundColor: `#${color.toString(16).padStart(6, '0')}`,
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
    for (const l of this.labels) l.destroy();
    this.labels = [];
  }
}
