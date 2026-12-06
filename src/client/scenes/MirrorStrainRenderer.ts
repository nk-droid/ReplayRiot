import * as Phaser from 'phaser';
import { INPUT_NONE } from '../../shared/api';
import type { LevelDef, Point } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  stepSimulation,
  type SimulationState,
} from '../../shared/simulation';

const CYAN = 0x7fe7ff;
/** How far ahead the dotted line looks (ticks), and how often it's redone. */
const PREVIEW_TICKS = 120;
const PREVIEW_EVERY = 6;
/** A dot every this many ticks along the preview. */
const DOT_TICKS = 4;

/**
 * The Mirror strain, drawn (`corrupted_clones.md` §4.3, stage 67): a
 * vertical glass seam and sheen down a Mirrored echo, and the dotted cyan
 * line of where it will walk in the next 2 s. The line comes from playing a
 * copy of the world 120 ticks ahead (you standing still), redone every 6
 * ticks: display only, never a rule.
 */
export class MirrorStrainRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private clock = 0;
  /** The last look ahead: from which tick, and each Mirror echo's path. */
  private preview: {
    tick: number;
    paths: Map<number, Array<Point & { t: number }>>;
  } | null = null;

  /** daily-031's reflection glyphs, on the floor behind everyone. */
  private readonly glyphs: Phaser.GameObjects.Graphics | null;

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.g = scene.add.graphics().setDepth(21.5);
    this.glyphs = level.reflectionGlyphs?.length
      ? scene.add.graphics().setDepth(9.7)
      : null;
  }

  public update(sim: SimulationState, dtSec: number): void {
    this.clock += dtSec;
    const g = this.g;
    g.clear();
    this.drawGlyphs(sim);
    if (this.level.lastEcho) return;
    const mirrored = sim.ghosts.filter((x) => x.alive && x.strain === 'mirror');
    if (mirrored.length === 0) {
      this.preview = null;
      return;
    }
    this.refreshPreview(sim);
    for (const [idx, path] of this.preview?.paths ?? []) {
      const ghost = sim.ghosts[idx];
      if (!ghost?.alive || ghost.strain !== 'mirror') continue;
      for (const p of path) {
        const ahead = p.t - sim.tick;
        if (ahead <= 0 || ahead > PREVIEW_TICKS) continue;
        g.fillStyle(CYAN, 0.85 * (1 - ahead / (PREVIEW_TICKS + 20)));
        g.fillCircle(p.x, p.y, 2.2);
      }
    }
    for (const ghost of mirrored) this.drawSeam(ghost.x, ghost.y);
  }

  public destroy(): void {
    this.g.destroy();
    this.glyphs?.destroy();
  }

  /**
   * Reflection glyphs: faint cyan marks where the mirrored hall has a pit
   * (a dashed outline dropping into the floor), a beam (a dashed line, lit
   * in time with its laser) or safe floor over real spikes (hatching).
   */
  private drawGlyphs(sim: SimulationState): void {
    const g = this.glyphs;
    if (!g) return;
    g.clear();
    const shimmer = 0.75 + 0.25 * Math.sin(this.clock * 2.2);
    for (const def of this.level.reflectionGlyphs ?? []) {
      const { x, y, width: w } = def;
      if (def.kind === 'pit') {
        g.lineStyle(2, CYAN, 0.55 * shimmer);
        for (let dx = 0; dx < w; dx += 12) {
          g.lineBetween(x + dx, y + 2, x + Math.min(w, dx + 7), y + 2);
        }
        for (let dy = 2; dy < 40; dy += 10) {
          g.lineBetween(x, y + dy, x, y + dy + 6);
          g.lineBetween(x + w, y + dy, x + w, y + dy + 6);
        }
        g.fillStyle(CYAN, 0.12 * shimmer);
        g.fillRect(x, y + 2, w, 38);
      } else if (def.kind === 'beam') {
        const lit = def.laserId ? Boolean(sim.activeLasers[def.laserId]) : true;
        const top = y - (def.height ?? 140);
        g.lineStyle(lit ? 3 : 1.5, CYAN, lit ? 0.7 : 0.25);
        for (let yy = top; yy < y; yy += 14) {
          g.lineBetween(x, yy, x, Math.min(y, yy + 8));
        }
        g.fillStyle(CYAN, lit ? 0.8 : 0.3);
        g.fillCircle(x, y - 3, lit ? 4 : 2.5);
      } else {
        g.lineStyle(1.5, CYAN, 0.6 * shimmer);
        for (let dx = 0; dx + 8 <= w; dx += 8) {
          g.lineBetween(x + dx, y - 2, x + dx + 8, y - 12);
        }
        g.lineBetween(x, y - 14, x + w, y - 14);
      }
    }
  }

  /** Looks 2 s ahead in a copy of the world, every few ticks. */
  private refreshPreview(sim: SimulationState): void {
    const prev = this.preview;
    if (prev && sim.tick >= prev.tick && sim.tick - prev.tick < PREVIEW_EVERY) {
      return;
    }
    let ahead: SimulationState;
    try {
      ahead = structuredClone(sim);
    } catch {
      return;
    }
    const paths = new Map<number, Array<Point & { t: number }>>();
    for (let k = 0; k < PREVIEW_TICKS && ahead.status === 'running'; k += 1) {
      stepSimulation(ahead, INPUT_NONE);
      if (ahead.tick % DOT_TICKS !== 0) continue;
      ahead.ghosts.forEach((gh, i) => {
        if (!gh.alive || gh.strain !== 'mirror') return;
        const path = paths.get(i) ?? [];
        path.push({
          t: ahead.tick,
          x: gh.x + ACTOR_WIDTH / 2,
          y: gh.y + ACTOR_HEIGHT - 4,
        });
        paths.set(i, path);
      });
    }
    this.preview = { tick: sim.tick, paths };
  }

  /** A seam of glass down the body, and a sheen sliding across it. */
  private drawSeam(x: number, y: number): void {
    const g = this.g;
    const cx = x + ACTOR_WIDTH / 2;
    g.lineStyle(2, 0xffffff, 0.75);
    g.lineBetween(cx, y + 3, cx, y + ACTOR_HEIGHT - 3);
    g.lineStyle(1, CYAN, 0.9);
    g.lineBetween(cx + 2, y + 5, cx + 2, y + ACTOR_HEIGHT - 5);
    const t = (this.clock * 0.8) % 1;
    const sy = y + 4 + t * (ACTOR_HEIGHT - 12);
    g.lineStyle(1.5, 0xffffff, 0.45);
    g.lineBetween(cx - 9, sy + 6, cx + 9, sy);
  }
}

/** The Mirror strain's icon: two profiles facing each other across glass. */
export const drawMirrorIcon = (
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  alpha: number
): void => {
  g.fillStyle(CYAN, alpha);
  g.fillTriangle(x - 6, y - 4, x - 1.5, y, x - 6, y + 4);
  g.fillTriangle(x + 6, y - 4, x + 1.5, y, x + 6, y + 4);
  g.lineStyle(1.2, 0xffffff, alpha);
  g.lineBetween(x, y - 5, x, y + 5);
};
