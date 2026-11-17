import * as Phaser from 'phaser';
import type { LevelDef } from '../../shared/levels';
import { isPlatformSolid, type SimulationState } from '../../shared/simulation';
import {
  timerDuration,
  timerLeft,
  timerWidth,
  type TimerSwitchDef,
} from '../../shared/timers';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

/**
 * Artifacts-sheet frames (row 5): sand full on top, the turn-over flash,
 * draining ×2, run out; and the floor button.
 */
const FULL = 'art-timer-0';
const FLASH = 'art-timer-1';
const HALF = 'art-timer-2';
const LOW = 'art-timer-3';
const EMPTY = 'art-timer-4';
const BUTTON = 'art-timer-btn';
const GLASSES = [FULL, FLASH, HALF, LOW, EMPTY] as const;

const GOLD = 0xffd166;
const AMBER = 0xffbe0b;
const SAND = 0xe0b25a;
const SLOT = 0x0b0716;
const BRASS = 0xc9a24a;
const DIM = 0x3a2f55;
/** On-screen height of a wall hourglass, and of a floor button's lamp. */
const WALL_GLASS_H = 30;
const LAMP_GLASS_H = 24;
/** A floor button's lamp floats this far over the floor (above a body on it). */
const LAMP_LIFT = 52;
/** Seconds the turn-over flash shows after a press. */
const FLASH_SECS = 0.16;

type Piece = {
  def: TimerSwitchDef;
  /** Where the hourglass is drawn (its centre). */
  cx: number;
  cy: number;
  glass: Phaser.GameObjects.Image | null;
  button: Phaser.GameObjects.Image | null;
  pressedAt: number;
};

/**
 * Timer switches (`shared/timers.ts`): hourglass buttons whose sand drains
 * while their circuit runs, ringed by a gold arc that shrinks at the same
 * rate. Floor buttons get a lamp over them; slit buttons sit in a dark slot
 * along their line, with the archer's marks painted on the floor.
 * Presentation only: the engine owns every rule.
 */
export class TimerRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly pieces: Piece[] = [];
  private clock = 0;

  constructor(scene: Phaser.Scene, level: LevelDef) {
    this.g = scene.add.graphics().setDepth(10.6);
    const hasGlass = GLASSES.every((k) => scene.textures.exists(k));
    for (const def of level.timerSwitches ?? []) {
      const floor = (def.mount ?? 'floor') === 'floor';
      const w = timerWidth(def);
      const cx = floor ? def.x + w / 2 : def.x;
      const cy = floor ? def.y - LAMP_LIFT : def.y;
      const h = floor ? LAMP_GLASS_H : WALL_GLASS_H;
      let glass: Phaser.GameObjects.Image | null = null;
      if (hasGlass) {
        const img = scene.add.image(cx, cy, EMPTY).setDepth(10.7);
        // No upscaled art: drawn plainly if the cell is too small.
        if (h <= img.height / 2) glass = img.setScale(h / img.height);
        else img.destroy();
      }
      let button: Phaser.GameObjects.Image | null = null;
      if (floor && scene.textures.exists(BUTTON)) {
        const img = scene.add.image(cx, def.y + 3, BUTTON).setOrigin(0.5, 1);
        if (w <= img.width / 2) {
          button = img.setScale(w / img.width).setDepth(10.5);
        } else {
          img.destroy();
        }
      }
      this.pieces.push({ def, cx, cy, glass, button, pressedAt: -1 });
    }
  }

  /** Sounds and the turn-over flash for this tick's timer events. */
  public onEvent(ev: string): void {
    const [kind, id] = ev.split(':');
    if (!kind?.startsWith('timer-')) return;
    const piece = this.pieces.find((p) => p.def.id === id);
    if (kind === 'timer-on') {
      soundManager.playSwitchOn();
      if (piece) piece.pressedAt = this.clock;
    } else if (kind === 'timer-shot') {
      soundManager.playArrowStick();
      if (piece) piece.pressedAt = this.clock;
    } else if (kind === 'timer-pressed') {
      if (piece) piece.pressedAt = this.clock;
    } else if (kind === 'timer-out') {
      soundManager.playClockTick();
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const g = this.g;
    g.clear();
    for (const p of this.pieces) {
      const { def } = p;
      const seen =
        p.cx + 60 > view.x &&
        p.cx - 60 < view.x + view.width &&
        p.cy + 80 > view.y &&
        p.cy - 80 < view.y + view.height;
      p.glass?.setVisible(seen);
      p.button?.setVisible(seen);
      if (!seen) continue;
      const frac = timerLeft(sim, def.id) / timerDuration(def);
      const floor = (def.mount ?? 'floor') === 'floor';
      if (floor) this.drawButton(g, p, frac);
      else this.drawSlot(g, p, sim);
      for (const m of def.marks ?? []) this.drawMark(g, m.x, m.y, def);
      this.drawGlass(g, p, frac, floor ? LAMP_GLASS_H : WALL_GLASS_H);
    }
  }

  public destroy(): void {
    for (const p of this.pieces) {
      p.glass?.destroy();
      p.button?.destroy();
    }
    this.g.destroy();
  }

  /** The hourglass: its frame for the sand left, and the shrinking ring. */
  private drawGlass(
    g: Phaser.GameObjects.Graphics,
    p: Piece,
    frac: number,
    h: number
  ): void {
    const flashing = p.pressedAt >= 0 && this.clock - p.pressedAt < FLASH_SECS;
    const r = h * 0.62;
    // The ring: dim when out; gold, draining clockwise from the top, while it runs.
    g.lineStyle(3, DIM, 0.7);
    g.strokeCircle(p.cx, p.cy, r);
    if (frac > 0) {
      const glow = 0.35 + 0.15 * Math.sin(this.clock * 6);
      g.fillStyle(GOLD, glow * 0.35);
      g.fillCircle(p.cx, p.cy, r + 3);
      g.lineStyle(3, frac < 0.2 ? AMBER : GOLD, 1);
      g.beginPath();
      g.arc(
        p.cx,
        p.cy,
        r,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * frac,
        false
      );
      g.strokePath();
    }
    if (p.glass) {
      let key: string = EMPTY;
      if (flashing) key = FLASH;
      else if (frac > 0.66) key = FULL;
      else if (frac > 0.33) key = HALF;
      else if (frac > 0) key = LOW;
      if (p.glass.texture.key !== key) p.glass.setTexture(key);
      p.glass.setAlpha(frac > 0 || flashing ? 1 : 0.8);
      return;
    }
    // Plain look: two brass caps, a glass outline, sand top and bottom.
    const w = h * 0.55;
    const top = p.cy - h / 2;
    const bot = p.cy + h / 2;
    g.fillStyle(BRASS, 1);
    g.fillRect(p.cx - w / 2 - 2, top - 2, w + 4, 4);
    g.fillRect(p.cx - w / 2 - 2, bot - 2, w + 4, 4);
    const sandTop = (h / 2 - 3) * frac;
    const sandBot = (h / 2 - 3) * (1 - frac);
    g.fillStyle(SAND, 1);
    if (sandTop > 0) {
      g.fillTriangle(
        p.cx - (w / 2) * (sandTop / (h / 2)),
        p.cy - sandTop,
        p.cx + (w / 2) * (sandTop / (h / 2)),
        p.cy - sandTop,
        p.cx,
        p.cy
      );
    }
    g.fillTriangle(
      p.cx - w / 2,
      bot - 2,
      p.cx + w / 2,
      bot - 2,
      p.cx,
      bot - 2 - sandBot
    );
    g.lineStyle(1.5, flashing ? 0xffffff : 0xcfe9ff, 0.9);
    g.strokeTriangle(p.cx - w / 2, top, p.cx + w / 2, top, p.cx, p.cy);
    g.strokeTriangle(p.cx - w / 2, bot, p.cx + w / 2, bot, p.cx, p.cy);
    if (frac > 0) {
      g.lineStyle(1, SAND, 0.9);
      g.lineBetween(p.cx, p.cy, p.cx, bot - 2 - sandBot);
    }
  }

  /** A floor button flush in the floor, its lamp hanging over it. */
  private drawButton(
    g: Phaser.GameObjects.Graphics,
    p: Piece,
    frac: number
  ): void {
    const { def } = p;
    const w = timerWidth(def);
    if (!p.button) {
      g.fillStyle(0x4a4458, 1);
      g.fillRect(def.x, def.y - 3, w, 5);
      g.fillStyle(frac > 0 ? GOLD : 0xb9b4cc, 1);
      g.fillRect(def.x + 6, def.y - 6, w - 12, 4);
    }
    // A thin brass stem from the button up to its lamp.
    g.lineStyle(1.5, BRASS, 0.6);
    g.lineBetween(p.cx, def.y - 6, p.cx, p.cy + LAMP_GLASS_H / 2 + 2);
  }

  /** A slit: a dark slot cut along its line into the stone, brass-lipped. */
  private drawSlot(
    g: Phaser.GameObjects.Graphics,
    p: Piece,
    sim: SimulationState
  ): void {
    const { def } = p;
    const dir = def.slitDir ?? 'down-left';
    // The way an arrow flies into it.
    const [ux, uy] =
      dir === 'down-left'
        ? [Math.SQRT1_2, -Math.SQRT1_2]
        : dir === 'down-right'
          ? [-Math.SQRT1_2, -Math.SQRT1_2]
          : dir === 'left'
            ? [1, 0]
            : [-1, 0];
    const out = 16;
    const deep = 14;
    const x0 = def.x - ux * out;
    const y0 = def.y - uy * out;
    const x1 = def.x + ux * deep;
    const y1 = def.y + uy * deep;
    g.lineStyle(14, BRASS, 0.55);
    g.lineBetween(x0, y0, x1, y1);
    g.lineStyle(10, SLOT, 0.9);
    g.lineBetween(x0, y0, x1, y1);
    // A shut shutter shows as a bar across the slot's mouth.
    const shut = sim.level.platforms.some(
      (pl) =>
        pl.id === def.shutterId &&
        isPlatformSolid(pl, sim.activeSwitches, sim.crumbles)
    );
    if (shut) {
      g.lineStyle(4, 0x8a8fa3, 1);
      g.lineBetween(x0 - uy * 9, y0 + ux * 9, x0 + uy * 9, y0 - ux * 9);
    }
  }

  /** A painted archer's mark: a stroke on the floor and a tick along the line. */
  private drawMark(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    def: TimerSwitchDef
  ): void {
    const dir = def.slitDir ?? 'down-left';
    const sx = dir === 'down-right' || dir === 'right' ? -1 : 1;
    const level = dir === 'left' || dir === 'right';
    g.lineStyle(3, AMBER, 0.55);
    g.lineBetween(x - 9, y - 1.5, x + 9, y - 1.5);
    g.lineStyle(2, AMBER, 0.45);
    if (level) g.lineBetween(x, y - 4, x + 10 * sx, y - 4);
    else g.lineBetween(x - 3 * sx, y - 3, x + 7 * sx, y - 13);
  }
}
