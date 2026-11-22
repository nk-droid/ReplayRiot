import * as Phaser from 'phaser';
import { INPUT_NONE, type SkinId } from '../../shared/api';
import { ghostVariantForSkin } from '../assets/AssetGenerator';
import {
  frozenEchoPreview,
  type FrozenEchoPreview,
  type FrozenEchoState,
} from '../../shared/frozenEchoes';
import type { LevelDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  stepSimulation,
  type SimulationState,
} from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

const STONE = 0x8f8a9e;
const STONE_DARK = 0x4a4558;
const STONE_LIGHT = 0xc9c4d8;
const VIOLET = 0x8a6fb8;
const VIOLET_GREY = 0x7d7090;
const SCARF_RED = 0xe0404a;
const GOLD = 0xffd166;
const GOLD_DIM = 0xa8864a;
const WHITE = 0xffffff;

/** The memory-line is redone every this many ticks (a 61-tick look ahead). */
const PREVIEW_EVERY = 4;
/** A dot every this many ticks along it. */
const DOT_TICKS = 3;
/** How long the scarf's flush of red lasts once freed (seconds). */
const FLUSH_SECONDS = 1.6;
/** The character sprite's drawn size (`Game.ts` CHARACTER_SIZE). */
const SPRITE_SIZE = 64;

/**
 * Frozen echoes, the Kneeling Keeper (`shared/frozenEchoes.ts`, stage
 * 148). Frozen: a small kneeling hooded figure in stone grey with a
 * cracked-glass sheen, its scarf drained violet-grey and one hand raised
 * as if holding a gate, and its memory-line: a dotted gold line of where
 * it would walk if freed now (a copy of the world played a second ahead,
 * redone every few ticks), whose end marker burns bright gold while it
 * falls on a plate. Freed: it rises and walks as a violet echo, its scarf
 * flushing red, then fading as it stands. Presentation only.
 */
export class FrozenEchoRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly line: Phaser.GameObjects.Graphics;
  private readonly sprites = new Map<string, Phaser.GameObjects.Image>();
  private readonly freedAt = new Map<string, number>();
  private clock = 0;
  private preview: {
    tick: number;
    lines: Map<string, FrozenEchoPreview>;
  } | null = null;

  public static wanted(level: LevelDef): boolean {
    return (level.frozenEchoes?.length ?? 0) > 0;
  }

  constructor(
    private readonly scene: Phaser.Scene,
    level: LevelDef
  ) {
    this.line = scene.add.graphics().setDepth(17.5);
    this.g = scene.add.graphics().setDepth(19);
    for (const def of level.frozenEchoes ?? []) {
      const img = scene.add
        .image(0, 0, 'char-ghost-purple-idle-0')
        .setOrigin(0.5, 1)
        .setDisplaySize(SPRITE_SIZE, SPRITE_SIZE)
        .setDepth(18.5)
        .setVisible(false);
      this.sprites.set(def.id, img);
    }
  }

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, id] = ev.split(':');
    if (kind === 'frozen-freed' && id) {
      this.freedAt.set(id, this.clock);
      soundManager.playCloneRelease();
      const fe = sim.frozenEchoes?.find((f) => f.id === id);
      if (fe) this.burst(fe);
    } else if (kind === 'frozen-shot') {
      soundManager.playClockTick();
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.g.clear();
    this.line.clear();
    this.refreshPreview(sim);
    for (const fe of sim.frozenEchoes ?? []) {
      const b = fe.body;
      const seen =
        b.x + 80 > view.x &&
        b.x - 80 < view.x + view.width &&
        b.y + 80 > view.y &&
        b.y - 80 < view.y + view.height;
      const sprite = this.sprites.get(fe.id);
      if (fe.phase === 'frozen') {
        sprite?.setVisible(false);
        const line = this.preview?.lines.get(fe.id);
        if (line) this.drawMemoryLine(line);
        if (seen) this.drawKneeling(b.x, b.y, b.facing);
      } else if (sprite) {
        this.drawFreed(fe, sprite, sim.tick, sim.player.skinId);
      }
    }
  }

  public destroy(): void {
    this.g.destroy();
    this.line.destroy();
    for (const s of this.sprites.values()) s.destroy();
    this.sprites.clear();
  }

  /** Looks a second ahead in a copy of the world, every few ticks. */
  private refreshPreview(sim: SimulationState): void {
    const prev = this.preview;
    if (prev && sim.tick >= prev.tick && sim.tick - prev.tick < PREVIEW_EVERY) {
      return;
    }
    const lines = new Map<string, FrozenEchoPreview>();
    for (const fe of sim.frozenEchoes ?? []) {
      if (fe.phase !== 'frozen') continue;
      const p = frozenEchoPreview(sim, fe.id, (s) =>
        stepSimulation(s, INPUT_NONE)
      );
      if (p) lines.set(fe.id, p);
    }
    this.preview = { tick: sim.tick, lines };
  }

  /** The dotted gold memory-line and its end marker. */
  private drawMemoryLine(p: FrozenEchoPreview): void {
    const l = this.line;
    const lit = p.onPlate !== null;
    const col = lit ? GOLD : GOLD_DIM;
    for (let i = 1; i < p.path.length - 1; i += DOT_TICKS) {
      const pt = p.path[i]!;
      const fade = 0.35 + 0.5 * (i / p.path.length);
      l.fillStyle(col, fade);
      l.fillCircle(pt.x, pt.y - 3, 1.8);
    }
    const end = p.end;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    if (lit) {
      l.fillStyle(GOLD, 0.18 + 0.12 * pulse);
      l.fillCircle(end.x, end.y - 6, 13);
    }
    l.lineStyle(2, col, lit ? 1 : 0.6);
    l.strokeCircle(end.x, end.y - 6, lit ? 7 + pulse : 6);
    // A small kneeling-figure tick: where it would stop.
    l.lineStyle(1.5, col, lit ? 1 : 0.6);
    l.lineBetween(end.x, end.y - 18, end.x, end.y - 1);
    l.fillStyle(lit ? WHITE : col, lit ? 0.95 : 0.6);
    l.fillTriangle(
      end.x - 4,
      end.y - 22,
      end.x + 4,
      end.y - 22,
      end.x,
      end.y - 16
    );
  }

  /** A small kneeling hooded figure in stone, one hand raised. */
  private drawKneeling(x: number, y: number, facing: -1 | 1): void {
    const g = this.g;
    const cx = x + ACTOR_WIDTH / 2;
    const foot = y + ACTOR_HEIGHT;
    const f = facing;
    // Cloak: a kneeling mass (knee forward, heel back).
    g.fillStyle(STONE_DARK, 1);
    g.fillTriangle(cx - 11 * f, foot, cx + 12 * f, foot, cx - 2 * f, foot - 22);
    g.fillStyle(STONE, 1);
    g.fillTriangle(
      cx - 9 * f,
      foot - 1,
      cx + 9 * f,
      foot - 1,
      cx - 1 * f,
      foot - 20
    );
    g.fillRect(cx + 4 * f - 4, foot - 8, 9, 7);
    // Torso and hood.
    g.fillStyle(STONE, 1);
    g.fillEllipse(cx - 1 * f, foot - 22, 14, 16);
    g.fillStyle(STONE_DARK, 1);
    g.fillCircle(cx, foot - 30, 6.5);
    g.fillStyle(STONE, 1);
    g.fillCircle(cx + 0.5 * f, foot - 30.5, 5.5);
    g.fillStyle(0x2a2632, 1);
    g.fillEllipse(cx + 2.5 * f, foot - 29.5, 4, 5);
    // The raised arm, holding up a gate that is no longer there.
    g.lineStyle(3, STONE, 1);
    g.lineBetween(cx + 4 * f, foot - 24, cx + 8 * f, foot - 34);
    g.lineBetween(cx + 8 * f, foot - 34, cx + 8 * f, foot - 38);
    g.fillStyle(STONE_LIGHT, 1);
    g.fillCircle(cx + 8 * f, foot - 38, 2);
    // The scarf, drained to violet-grey, trailing behind.
    g.fillStyle(VIOLET_GREY, 1);
    g.fillRect(cx - 5, foot - 25, 10, 3);
    g.fillTriangle(
      cx - 5 * f,
      foot - 25,
      cx - 13 * f,
      foot - 19,
      cx - 6 * f,
      foot - 22
    );
    // Cracked-glass sheen: a few hairline cracks and a slow glint.
    g.lineStyle(1, STONE_LIGHT, 0.7);
    g.lineBetween(cx - 4, foot - 18, cx - 1, foot - 12);
    g.lineBetween(cx - 1, foot - 12, cx - 4, foot - 6);
    g.lineBetween(cx + 3, foot - 20, cx + 5, foot - 15);
    const glint = (this.clock * 0.35) % 1;
    g.lineStyle(1.5, WHITE, 0.35 * Math.sin(glint * Math.PI));
    const gy = foot - 36 + glint * 34;
    g.lineBetween(cx - 8, gy + 5, cx + 8, gy - 3);
  }

  /** Freed: a violet echo that walks its memory, its scarf flushing red. */
  private drawFreed(
    fe: FrozenEchoState,
    sprite: Phaser.GameObjects.Image,
    tick: number,
    skinId: SkinId
  ): void {
    const b = fe.body;
    const walking = fe.phase === 'walking' && Math.abs(b.vx) > 5;
    const frame = walking
      ? `run-${Math.floor(tick / 6) % 4}`
      : Math.floor(tick / 24) % 2 === 0
        ? 'idle-0'
        : 'idle-1';
    const variant = ghostVariantForSkin(skinId, 'purple');
    const key = `char-${variant}-${frame}`;
    const fallbackKey = `char-ghost-purple-${frame}`;
    if (this.scene.textures.exists(key)) {
      sprite.setTexture(key);
    } else if (this.scene.textures.exists(fallbackKey)) {
      sprite.setTexture(fallbackKey);
    }
    sprite
      .setVisible(true)
      .setPosition(b.x + ACTOR_WIDTH / 2, b.y + ACTOR_HEIGHT + 3)
      .setFlipX(b.facing < 0);
    // Red at the moment it's freed, fading back to violet.
    const since = this.clock - (this.freedAt.get(fe.id) ?? -99);
    const flush = Math.max(0, 1 - since / FLUSH_SECONDS);
    sprite.setTint(lerpColor(VIOLET, SCARF_RED, flush));
    sprite.setAlpha(fe.phase === 'standing' ? 0.82 : 0.9);
    if (flush > 0) {
      const g = this.g;
      g.lineStyle(2, SCARF_RED, 0.6 * flush);
      g.strokeCircle(
        b.x + ACTOR_WIDTH / 2,
        b.y + ACTOR_HEIGHT / 2,
        20 + 18 * (1 - flush)
      );
    }
  }

  /** A soft ring of light where it wakes. */
  private burst(fe: FrozenEchoState): void {
    const cx = fe.body.x + ACTOR_WIDTH / 2;
    const cy = fe.body.y + ACTOR_HEIGHT / 2;
    const ring = this.scene.add.graphics().setDepth(19.5).setPosition(cx, cy);
    ring.lineStyle(3, GOLD, 0.9);
    ring.strokeCircle(0, 0, 10);
    this.scene.tweens.add({
      targets: ring,
      alpha: 0,
      scale: 3,
      duration: 650,
      onComplete: () => ring.destroy(),
    });
  }
}

const lerpColor = (a: number, b: number, t: number): number => {
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  const mix = (s: number) =>
    Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s;
  return mix(16) | mix(8) | mix(0);
};
