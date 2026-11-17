import * as Phaser from 'phaser';
import type { LevelDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  LOOP_WINDOW_TICKS,
  type SimulationState,
} from '../../shared/simulation';
import { SNAG_TICKS, loopWindow, snagKeyframe } from '../../shared/strains';

const LOOP = 0xffbe0b;
const LOOP_DARK = 0x7a5200;
const GHOST = 0xd9d4f0;
const STONE = 0x8e8a9e;
const STONE_DARK = 0x4a4558;

type Sample = { tick: number; x: number; y: number };

/**
 * Strains, drawn (`shared/strains.ts`), on top of `CorruptionRenderer`:
 * - the **drift ghost**: a dotted afterimage of a clean echo walking the
 *   route it remembers, tethered to the echo by a dashed line, pulsing
 *   faster as the snag nears, with a filling arc for the 60-tick count;
 * - **Loop** echoes: a spinning vinyl ring at the feet with a playhead
 *   for its place in the 2 s window, a faint trail of the looped path and
 *   the replay marker where the current pass began;
 * - **press plates** (`stoneOnly`): a grey slab with a crack.
 * Presentation only: the engine owns every rule.
 */
export class StrainRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly under: Phaser.GameObjects.Graphics;
  private clock = 0;
  /** Each looping echo's recent centre-bottom points (client history). */
  private trails = new Map<number, Sample[]>();

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.under = scene.add.graphics().setDepth(9.7);
    this.g = scene.add.graphics().setDepth(21);
  }

  /** A new strain (or none) starts a fresh loop trail. */
  public onEvent(ev: string): void {
    const [kind, a] = ev.split(':');
    if (kind === 'clone-fractured' || kind === 'clone-purified') {
      this.trails.delete(Number(a));
    }
  }

  public update(sim: SimulationState, dtSec: number): void {
    this.clock += dtSec;
    this.g.clear();
    this.under.clear();
    this.drawPressPlates();
    sim.ghosts.forEach((ghost, i) => {
      if (!ghost.alive) {
        this.trails.delete(i);
        return;
      }
      if (ghost.strain === 'loop') this.drawLoop(sim, i);
      else this.trails.delete(i);
      if (ghost.strain === 'none') this.drawDriftGhost(sim, i);
    });
  }

  public destroy(): void {
    this.g.destroy();
    this.under.destroy();
  }

  /** A dotted afterimage on the recorded path, while the echo drifts. */
  private drawDriftGhost(sim: SimulationState, i: number): void {
    const count = sim.snag?.ticks[i] ?? 0;
    if (count <= 0) return;
    const at = snagKeyframe(sim, i);
    const echo = sim.ghosts[i];
    if (!at || !echo) return;
    const f = Math.min(1, count / SNAG_TICKS);
    // Pulses faster as the snag nears: 2 Hz up to 9 Hz.
    const hz = 2 + 7 * f;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * Math.PI * 2 * hz);
    const alpha = 0.35 + 0.45 * pulse;
    const g = this.g;
    // The tether from the echo to where it should be.
    const ex = echo.x + ACTOR_WIDTH / 2;
    const ey = echo.y + ACTOR_HEIGHT / 2;
    const gx = at.x + ACTOR_WIDTH / 2;
    const gy = at.y + ACTOR_HEIGHT / 2;
    g.lineStyle(1.5, GHOST, 0.35 + 0.2 * f);
    const len = Math.max(1, Math.hypot(gx - ex, gy - ey));
    for (let d = 0; d < len; d += 10) {
      const t0 = d / len;
      const t1 = Math.min(1, (d + 5) / len);
      g.lineBetween(
        ex + (gx - ex) * t0,
        ey + (gy - ey) * t0,
        ex + (gx - ex) * t1,
        ey + (gy - ey) * t1
      );
    }
    // The afterimage: a dotted hooded outline.
    g.fillStyle(GHOST, alpha);
    const dots = (x0: number, y0: number, x1: number, y1: number): void => {
      const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 5));
      for (let k = 0; k <= n; k += 1) {
        g.fillRect(
          x0 + ((x1 - x0) * k) / n - 1,
          y0 + ((y1 - y0) * k) / n - 1,
          2,
          2
        );
      }
    };
    const x = at.x;
    const y = at.y;
    dots(x + 4, y + 14, x + 4, y + ACTOR_HEIGHT);
    dots(x + ACTOR_WIDTH - 4, y + 14, x + ACTOR_WIDTH - 4, y + ACTOR_HEIGHT);
    dots(x + 4, y + ACTOR_HEIGHT, x + ACTOR_WIDTH - 4, y + ACTOR_HEIGHT);
    for (let k = 0; k < 12; k += 1) {
      const ang = Math.PI + (Math.PI * k) / 11;
      g.fillRect(
        x + ACTOR_WIDTH / 2 + Math.cos(ang) * 10 - 1,
        y + 14 + Math.sin(ang) * 12 - 1,
        2,
        2
      );
    }
    // The count: an arc above the echo filling toward the snag.
    g.lineStyle(2.5, 0x161126, 0.5);
    g.strokeCircle(ex, echo.y - 10, 7);
    g.lineStyle(2.5, GHOST, 0.95);
    g.beginPath();
    g.arc(ex, echo.y - 10, 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f);
    g.strokePath();
  }

  /** The spinning ring, the looped trail and the replay marker. */
  private drawLoop(sim: SimulationState, i: number): void {
    const echo = sim.ghosts[i]!;
    const w = loopWindow(sim, i, LOOP_WINDOW_TICKS);
    if (!w || w.length <= 0) return;
    const cx = echo.x + ACTOR_WIDTH / 2;
    const feet = echo.y + ACTOR_HEIGHT;
    // Client-side history of where the echo has been, one pass long.
    const trail = this.trails.get(i) ?? [];
    const last = trail[trail.length - 1];
    if (!last || last.tick !== sim.tick) {
      trail.push({ tick: sim.tick, x: cx, y: feet });
    }
    while (trail.length > 0 && trail[0]!.tick <= sim.tick - w.length) {
      trail.shift();
    }
    this.trails.set(i, trail);
    const u = this.under;
    if (trail.length > 1) {
      u.lineStyle(3, LOOP, 0.18);
      u.beginPath();
      u.moveTo(trail[0]!.x, trail[0]!.y - 3);
      for (const s of trail) u.lineTo(s.x, s.y - 3);
      u.strokePath();
      // The replay marker: where this pass began (it comes back here).
      const startTick = sim.tick - w.at;
      const mark = trail.find((s) => s.tick >= startTick) ?? trail[0]!;
      u.fillStyle(LOOP, 0.9);
      u.fillTriangle(
        mark.x - 5,
        mark.y - 14,
        mark.x + 5,
        mark.y - 14,
        mark.x,
        mark.y - 6
      );
      u.lineStyle(1.5, LOOP, 0.8);
      u.lineBetween(mark.x, mark.y - 6, mark.x, mark.y - 1);
    }
    // A vinyl ring at the feet, spinning, with its playhead.
    const g = this.g;
    const spin = this.clock * 6;
    g.lineStyle(2, LOOP_DARK, 0.9);
    g.strokeEllipse(cx, feet - 1, 34, 9);
    g.lineStyle(2, LOOP, 0.95);
    for (let k = 0; k < 3; k += 1) {
      const a0 = spin + (k * Math.PI * 2) / 3;
      g.beginPath();
      for (let s = 0; s <= 6; s += 1) {
        const a = a0 + (s / 6) * 1.2;
        const px = cx + Math.cos(a) * 17;
        const py = feet - 1 + Math.sin(a) * 4.5;
        if (s === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.strokePath();
    }
    const p = (w.at / w.length) * Math.PI * 2 - Math.PI / 2;
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(cx + Math.cos(p) * 17, feet - 1 + Math.sin(p) * 4.5, 2.2);
  }

  /** Press plates (`stoneOnly`): a grey stone slab with a crack. */
  private drawPressPlates(): void {
    const u = this.under;
    for (const sw of this.level.switches) {
      if (!sw.stoneOnly) continue;
      u.fillStyle(STONE, 0.85);
      u.fillRect(sw.x, sw.y - 5, sw.width, 5);
      u.lineStyle(1.2, STONE_DARK, 1);
      u.strokeRect(sw.x, sw.y - 5, sw.width, 5);
      const mx = sw.x + sw.width / 2;
      u.lineBetween(mx - 6, sw.y - 5, mx - 1, sw.y - 2);
      u.lineBetween(mx - 1, sw.y - 2, mx + 4, sw.y - 4);
      u.lineBetween(mx + 4, sw.y - 4, mx + 8, sw.y);
    }
  }
}
