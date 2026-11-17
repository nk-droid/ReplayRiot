import * as Phaser from 'phaser';
import type { LevelDef } from '../../shared/levels';
import {
  SHRINE_GRANT_TICKS,
  SHRINE_HALF_WIDTH,
  SHRINE_LIGHT_HEIGHT,
  inShrineLight,
  levelUsesResonance,
  type ResonanceShrineDef,
} from '../../shared/resonance';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Ring = { x: number; y: number; age: number; life: number; r: number };
type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: number;
};

const SILVER = 0xdfe6f0;
const SILVER_DARK = 0x7d8799;
const NOTE = 0xf4f0ff;
const HUM = 0xc9d8ff;
const STONE = 0x2a2440;

/** Whether a chamber needs this renderer (Lv 150 draws its own arrows). */
export const levelShowsResonance = (level: LevelDef): boolean =>
  levelUsesResonance(level);

/** Shrines whose grant has played this session (first visit only). */
const granted = new Set<string>();

/**
 * The Resonance Arrow, drawn (`shared/resonance.ts`):
 * - the tuning-fork shrine (stage 72): a silver fork on a plinth in a
 *   column of pale light, humming rings off its tines. Stand in the light
 *   for 30 ticks and its grant plays once (a title card, a chime); the
 *   light dims after.
 * - Resonance Arrows in flight: a white shaft and fletching, a round
 *   note-head and a shimmering trail (the engine draws no bow arrows in
 *   flight outside the boss stages);
 * - the chime where one lands: white rings and notes off the echo it woke.
 * Presentation only: every rule is in the engine.
 */
export class ResonanceRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private clock = 0;
  private rings: Ring[] = [];
  private sparks: Spark[] = [];
  private trails = new Map<number, Array<{ x: number; y: number }>>();
  private lightTicks = 0;
  private lastTick = -1;

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef,
    /** Plays the grant card; false when it can't show (a replay). */
    private readonly onGrant: () => boolean
  ) {
    this.back = scene.add.graphics().setDepth(9.7);
    this.front = scene.add.graphics().setDepth(21.5);
  }

  /** Chimes and bursts for this tick's Resonance events. */
  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b] = ev.split(':');
    if (kind === 'shot-hit-clone' && b === 'resonance') {
      const g = sim.ghosts[Number(a)];
      if (g) this.chime(g.x + ACTOR_WIDTH / 2, g.y + ACTOR_HEIGHT / 2);
    } else if (kind === 'shot-fired' && b === 'resonance') {
      const who = Number(a) < 0 ? sim.player : sim.ghosts[Number(a)];
      if (who) {
        this.rings.push({
          x: who.x + ACTOR_WIDTH / 2,
          y: who.y + ACTOR_HEIGHT / 2,
          age: 0,
          life: 0.35,
          r: 18,
        });
      }
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.back.clear();
    this.front.clear();
    const shrine = this.level.resonanceShrine;
    if (shrine) {
      this.trackGrant(sim, shrine);
      if (shrine.x > view.x - 80 && shrine.x < view.x + view.width + 80) {
        this.drawShrine(shrine);
      }
    }
    this.drawArrows(sim);
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  public destroy(): void {
    this.back.destroy();
    this.front.destroy();
  }

  /** Counts your ticks in the light; the grant plays once at 30. */
  private trackGrant(sim: SimulationState, shrine: ResonanceShrineDef): void {
    if (sim.tick === this.lastTick) return;
    if (sim.tick < this.lastTick) this.lightTicks = 0;
    this.lastTick = sim.tick;
    this.lightTicks = inShrineLight(shrine, sim.player)
      ? this.lightTicks + 1
      : 0;
    const key = this.level.id;
    if (
      this.lightTicks === SHRINE_GRANT_TICKS &&
      !granted.has(key) &&
      this.onGrant()
    ) {
      granted.add(key);
      soundManager.playPortalUnlock();
      this.chime(shrine.x, shrine.y - 70);
    }
  }

  /** A silver tuning fork on a plinth, humming in its column of light. */
  private drawShrine(shrine: ResonanceShrineDef): void {
    const g = this.back;
    const { x, y } = shrine;
    const done = granted.has(this.level.id);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3.1);
    // The column of light it stands in (where the grant is taken).
    const glow = done ? 0.05 : 0.1 + 0.05 * pulse;
    g.fillStyle(HUM, glow);
    g.fillRect(
      x - SHRINE_HALF_WIDTH,
      y - SHRINE_LIGHT_HEIGHT,
      SHRINE_HALF_WIDTH * 2,
      SHRINE_LIGHT_HEIGHT
    );
    g.fillStyle(0xffffff, glow * 0.8);
    g.fillRect(x - 10, y - SHRINE_LIGHT_HEIGHT, 20, SHRINE_LIGHT_HEIGHT);
    // The plinth.
    g.fillStyle(STONE, 1);
    g.fillRect(x - 22, y - 14, 44, 14);
    g.lineStyle(1.5, SILVER_DARK, 0.9);
    g.strokeRect(x - 22, y - 14, 44, 14);
    // Stem and the two tines (a U), silver with a light edge.
    const top = y - 92;
    g.fillStyle(SILVER, 1);
    g.fillRect(x - 3, y - 44, 6, 30);
    g.fillRect(x - 11, top, 5, 40);
    g.fillRect(x + 6, top, 5, 40);
    g.fillRect(x - 11, y - 54, 22, 10);
    g.fillStyle(0xffffff, 0.8);
    g.fillRect(x - 10, top, 1.5, 38);
    g.fillRect(x + 7, top, 1.5, 38);
    // The note: rings off the tines, faster while it waits to give.
    const period = done ? 1.6 : 0.9;
    for (let k = 0; k < 3; k += 1) {
      const t = (((this.clock / period + k / 3) % 1) + 1) % 1;
      g.lineStyle(1.5, HUM, (1 - t) * (done ? 0.25 : 0.55));
      g.strokeCircle(x, top + 6, 10 + t * 34);
    }
    // Standing in the light: an arc fills toward the grant.
    if (!done && this.lightTicks > 0) {
      const frac = Math.min(1, this.lightTicks / SHRINE_GRANT_TICKS);
      g.lineStyle(3, NOTE, 0.95);
      g.beginPath();
      g.arc(x, top + 6, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      g.strokePath();
    }
  }

  /** Resonance Arrows in flight: white shaft, note-head, shimmer. */
  private drawArrows(sim: SimulationState): void {
    const live = new Set<number>();
    const g = this.front;
    for (const shot of sim.shots) {
      if (shot.kind !== 'resonance') continue;
      live.add(shot.id);
      const trail = this.trails.get(shot.id) ?? [];
      trail.push({ x: shot.x, y: shot.y });
      if (trail.length > 12) trail.shift();
      this.trails.set(shot.id, trail);
      trail.forEach((p, i) => {
        const f = (i + 1) / trail.length;
        g.fillStyle(i % 2 ? HUM : NOTE, 0.35 * f);
        g.fillCircle(p.x, p.y + Math.sin(this.clock * 30 + i) * 1.5, 1 + 2 * f);
      });
      const speed = Math.hypot(shot.vx, shot.vy) || 1;
      const ux = shot.vx / speed;
      const uy = shot.vy / speed;
      const tailX = shot.x - ux * 30;
      const tailY = shot.y - uy * 30;
      g.lineStyle(2, NOTE, 1);
      g.lineBetween(tailX, tailY, shot.x - ux * 5, shot.y - uy * 5);
      // White fletching at the tail.
      for (const side of [-1, 1]) {
        g.lineStyle(2, 0xffffff, 0.95);
        g.lineBetween(
          tailX,
          tailY,
          tailX - ux * 6 + uy * 5 * side,
          tailY - uy * 6 - ux * 5 * side
        );
      }
      // The note-shaped head.
      g.fillStyle(HUM, 0.35);
      g.fillCircle(shot.x, shot.y, 8);
      g.fillStyle(NOTE, 1);
      g.fillEllipse(shot.x - ux * 2, shot.y - uy * 2, 8, 6);
    }
    for (const id of [...this.trails.keys()]) {
      if (!live.has(id)) this.trails.delete(id);
    }
  }

  /** White rings and rising notes where a corrupted echo was woken. */
  private chime(x: number, y: number): void {
    for (let k = 0; k < 3; k += 1) {
      this.rings.push({ x, y, age: -k * 0.08, life: 0.6, r: 46 });
    }
    for (let i = 0; i < 10; i += 1) {
      const a = (Math.PI * 2 * i) / 10;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * 70,
        vy: Math.sin(a) * 70 - 40,
        age: 0,
        life: 0.7,
        color: i % 2 ? NOTE : HUM,
      });
    }
  }

  private drawRings(dtSec: number): void {
    const g = this.front;
    for (const r of this.rings) {
      r.age += dtSec;
      if (r.age < 0) continue;
      const t = r.age / r.life;
      g.lineStyle(2.5 * (1 - t) + 0.5, NOTE, 0.9 * (1 - t));
      g.strokeCircle(r.x, r.y, 6 + r.r * t);
    }
    this.rings = this.rings.filter((r) => r.age < r.life);
  }

  private drawSparks(dtSec: number): void {
    const g = this.front;
    for (const s of this.sparks) {
      s.age += dtSec;
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      const f = 1 - s.age / s.life;
      g.fillStyle(s.color, 0.9 * f);
      // A little note: a head and a stem.
      g.fillEllipse(s.x, s.y, 5, 4);
      g.fillRect(s.x + 2, s.y - 7, 1.2, 7);
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life);
  }
}
