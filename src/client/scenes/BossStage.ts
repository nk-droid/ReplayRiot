import * as Phaser from 'phaser';
import {
  bossPhaseAt,
  type BossPhase,
  type BossPlacement,
} from '../../shared/bosses';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: number;
};

type Shockwave = { x: number; y: number; age: number; color: number };

type ViewRect = { x: number; y: number; width: number; height: number };

/** How a clone sprite looks when the boss isn't holding it. */
export type GhostLook = { alpha: number; tint: number | null };

const VIOLET = 0xc77dff;
const ICE = 0x7fe7ff;
const GOLD = 0xffd166;
const CRIMSON = 0xff4d79;

/** Glow canvases are padded by twice their radius (see AssetGenerator). */
const GLOW_PAD = { idle: 32, power: 36 };

/**
 * A chamber's boss, on stage behind the level. It idles on a rotating time
 * sigil, winds up and casts its power on the engine's schedule, chains or
 * freezes your clones while they are held, flinches when a seal breaks and
 * dissolves when you escape. Everything here is presentation: the engine
 * decides when clones are frozen.
 */
export class BossStage {
  private readonly glow: Phaser.GameObjects.Image;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly sigil: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private pose: 'idle' | 'power' = 'idle';
  private baseScale = 1;
  private clock = 0;
  private lastTick = -1;
  private flinch = 0;
  private defeated = false;
  private sparks: Spark[] = [];
  private shockwaves: Shockwave[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly placement: BossPlacement,
    private readonly labelScale: () => number
  ) {
    const key = `boss-${placement.boss.id}`;
    this.sigil = scene.add.graphics().setDepth(8);
    this.glow = scene.add
      .image(placement.x, placement.y, `${key}-idle-glow`)
      .setOrigin(0.5, 1)
      .setDepth(8)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.sprite = scene.add
      .image(placement.x, placement.y, `${key}-idle`)
      .setOrigin(0.5, 1)
      .setDepth(9);
    this.light = scene.add
      .graphics()
      .setDepth(9)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.applyPose('idle');
  }

  /** Where the boss's stopwatch / hands are, in world space. */
  private focusPoint(): { x: number; y: number } {
    const h = this.placement.height;
    return {
      x: this.sprite.x,
      y: this.sprite.y - h * (this.pose === 'power' ? 0.55 : 0.6),
    };
  }

  private applyPose(pose: 'idle' | 'power'): void {
    const key = `boss-${this.placement.boss.id}-${pose}`;
    if (!this.scene.textures.exists(key)) return;
    this.pose = pose;
    this.sprite.setTexture(key);
    this.baseScale = this.placement.height / Math.max(1, this.sprite.height);
    if (this.scene.textures.exists(`${key}-glow`)) {
      this.glow.setTexture(`${key}-glow`);
    }
  }

  /** The opening hold only matters once there are clones to hold. */
  private phaseFor(sim: SimulationState, tick = sim.tick): BossPhase {
    const phase = bossPhaseAt(this.placement, tick);
    if (phase.kind === 'opening' && sim.ghosts.length === 0) {
      return { kind: 'calm', ticksToWindup: phase.ticksLeft };
    }
    return phase;
  }

  public update(
    sim: SimulationState,
    dtSec: number,
    fx: Phaser.GameObjects.Graphics,
    ghostSprites: Phaser.GameObjects.Image[],
    ghostLook: (idx: number) => GhostLook,
    view: ViewRect
  ): void {
    this.clock += dtSec;
    this.flinch = Math.max(0, this.flinch - dtSec);
    this.fireTickEvents(sim);

    // Once the run is over (escaped or failed) the boss lets go of time.
    const phase: BossPhase =
      sim.status === 'running' && !this.defeated
        ? this.phaseFor(sim)
        : { kind: 'calm', ticksToWindup: 0 };
    const casting =
      !this.defeated &&
      (phase.kind === 'windup' ||
        phase.kind === 'stop' ||
        phase.kind === 'opening');
    const wanted = casting ? 'power' : 'idle';
    if (wanted !== this.pose) this.applyPose(wanted);

    // Idle life: breathe, sway and hover above the sigil; slump once every
    // seal is broken; shudder when one breaks.
    const { x, y, height } = this.placement;
    const vulnerable = sim.exitUnlocked && !this.defeated;
    const breathe = 1 + Math.sin(this.clock * 2.4) * 0.014;
    const hover = 10 + Math.sin(this.clock * 1.6) * 4 - (vulnerable ? 8 : 0);
    const shudder =
      this.flinch > 0 ? Math.sin(this.clock * 70) * 6 * (this.flinch / 0.3) : 0;
    if (!this.defeated) {
      this.sprite.setPosition(x + shudder, y - hover);
      this.sprite.setScale(
        this.baseScale * (2 - breathe),
        this.baseScale * breathe
      );
      this.sprite.setRotation(
        vulnerable ? 0.07 : Math.sin(this.clock * 1.1) * 0.02
      );
      if (this.flinch > 0) {
        this.sprite.setTint(0xff9db3);
      } else if (vulnerable) {
        this.sprite.setTint(
          Math.sin(this.clock * 10) > 0 ? 0xffc2cf : 0xffffff
        );
      } else {
        this.sprite.clearTint();
      }
      const pad = GLOW_PAD[this.pose] * this.baseScale;
      this.glow.setPosition(this.sprite.x, this.sprite.y + pad);
      this.glow.setScale(this.sprite.scaleX, this.sprite.scaleY);
      this.glow.setRotation(this.sprite.rotation);
      const charge = phase.kind === 'windup' ? phase.progress : 0;
      this.glow.setAlpha(
        casting ? 0.55 + 0.35 * charge : 0.35 + 0.15 * Math.sin(this.clock * 2)
      );
    }

    this.drawSigil(phase, vulnerable);
    this.drawLight(phase);
    this.drawCloneEffects(sim, phase, fx, ghostSprites, ghostLook);

    // Time-stop: the whole chamber takes a cold tint.
    if (phase.kind === 'stop') {
      fx.fillStyle(ICE, 0.06 + 0.04 * Math.sin(this.clock * 14));
      fx.fillRect(view.x, view.y, view.width, view.height);
    }

    this.drawShockwaves(fx, dtSec);
    this.drawSparks(dtSec, height);
  }

  /** Sounds and bursts fire once per engine tick boundary, not per frame. */
  private fireTickEvents(sim: SimulationState): void {
    if (this.lastTick < 0 || sim.tick < this.lastTick) {
      this.lastTick = sim.tick;
      return;
    }
    for (let t = this.lastTick + 1; t <= sim.tick; t += 1) {
      const before = this.phaseFor(sim, t - 1);
      const now = this.phaseFor(sim, t);
      if (now.kind === 'windup') {
        const every = now.ticksLeft > 30 ? 15 : 8;
        if (now.ticksLeft % every === 0) soundManager.playClockTick();
      }
      if (before.kind !== 'stop' && now.kind === 'stop') this.onTimeStop(sim);
      if (
        (before.kind === 'stop' || before.kind === 'opening') &&
        now.kind !== 'stop' &&
        now.kind !== 'opening' &&
        sim.ghosts.length > 0
      ) {
        this.onRelease(sim, before.kind === 'opening');
      }
    }
    this.lastTick = sim.tick;
  }

  private onTimeStop(sim: SimulationState): void {
    if (this.defeated) return;
    soundManager.playTimeStop();
    this.scene.cameras.main.shake(180, 0.0035);
    const focus = this.focusPoint();
    this.shockwaves.push({ ...focus, age: 0, color: ICE });
    this.burst(focus.x, focus.y, 18, ICE, 160);
    for (const ghost of sim.ghosts) {
      this.burst(
        ghost.x + ACTOR_WIDTH / 2,
        ghost.y + ACTOR_HEIGHT / 2,
        8,
        ICE,
        90
      );
    }
    this.floatLabel('TIME STOP!', focus.x, focus.y - 30, '#7fe7ff');
  }

  private onRelease(sim: SimulationState, opening: boolean): void {
    soundManager.playCloneRelease();
    for (const ghost of sim.ghosts) {
      const gx = ghost.x + ACTOR_WIDTH / 2;
      const gy = ghost.y + ACTOR_HEIGHT / 2;
      this.shockwaves.push({ x: gx, y: gy, age: 0, color: VIOLET });
      this.burst(gx, gy, 10, opening ? GOLD : ICE, 90);
    }
    const first = sim.ghosts[0];
    if (first && opening) {
      this.floatLabel(
        'RELEASED!',
        first.x + ACTOR_WIDTH / 2,
        first.y - 10,
        '#c77dff'
      );
    }
  }

  /** A clone took one of the exit seals. */
  public sealBroken(): void {
    if (this.defeated) return;
    this.flinch = 0.3;
    soundManager.playBossHit();
    const focus = this.focusPoint();
    this.burst(focus.x, focus.y, 16, CRIMSON, 140);
  }

  /** You escaped: the boss shatters into sand. */
  public defeat(): void {
    if (this.defeated) return;
    this.defeated = true;
    soundManager.playBossDefeat();
    const focus = this.focusPoint();
    this.shockwaves.push({ ...focus, age: 0, color: GOLD });
    this.burst(focus.x, focus.y, 46, GOLD, 220);
    this.burst(focus.x, focus.y, 20, VIOLET, 160);
    this.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.scene.tweens.add({
      targets: this.sprite,
      alpha: 0,
      scaleX: this.sprite.scaleX * 1.25,
      scaleY: this.sprite.scaleY * 1.1,
      duration: 900,
      ease: 'Quad.Out',
    });
    this.scene.tweens.add({ targets: this.glow, alpha: 0, duration: 700 });
  }

  private drawSigil(phase: BossPhase, vulnerable: boolean): void {
    const g = this.sigil;
    g.clear();
    if (this.defeated) return;
    const { x, y } = this.placement;
    const rx = this.placement.height * 0.42;
    const ry = rx * 0.2;
    const color = vulnerable
      ? CRIMSON
      : phase.kind === 'calm'
        ? VIOLET
        : phase.kind === 'opening'
          ? GOLD
          : ICE;
    const spin = this.clock * (phase.kind === 'windup' ? 2.4 : 0.6);

    g.fillStyle(0x07040f, 0.55);
    g.fillEllipse(x, y + 2, rx * 2.1, ry * 2.4);
    g.lineStyle(2.5, color, 0.85);
    g.strokeEllipse(x, y, rx * 2, ry * 2);
    g.lineStyle(1.2, color, 0.5);
    g.strokeEllipse(x, y, rx * 1.55, ry * 1.55);
    for (let i = 0; i < 12; i += 1) {
      const a = spin + (i / 12) * Math.PI * 2;
      const ox = Math.cos(a);
      const oy = Math.sin(a);
      g.lineStyle(i % 3 === 0 ? 2.5 : 1.4, color, i % 3 === 0 ? 0.95 : 0.6);
      g.lineBetween(
        x + ox * rx * 0.8,
        y + oy * ry * 0.8,
        x + ox * rx * 0.98,
        y + oy * ry * 0.98
      );
    }
    // Clock hands sweep the sigil.
    g.lineStyle(2, color, 0.8);
    g.lineBetween(
      x,
      y,
      x + Math.cos(spin * 3) * rx * 0.6,
      y + Math.sin(spin * 3) * ry * 0.6
    );
  }

  private drawLight(phase: BossPhase): void {
    const g = this.light;
    g.clear();
    if (this.defeated) return;
    const h = this.placement.height;
    const sx = this.sprite.x;
    const sy = this.sprite.y;
    const flicker =
      0.75 + 0.25 * Math.sin(this.clock * 9) * Math.sin(this.clock * 3.7);

    // Lantern (right hand when idle, raised when casting)
    const lx = sx + h * (this.pose === 'power' ? 0.27 : 0.22);
    const ly = sy - h * (this.pose === 'power' ? 0.66 : 0.2);
    g.fillStyle(0x7fffd4, 0.1 * flicker);
    g.fillCircle(lx, ly, 34);
    g.fillStyle(0x7fffd4, 0.18 * flicker);
    g.fillCircle(lx, ly, 15);

    // Stopwatch charge while winding up / holding
    if (phase.kind !== 'calm') {
      const focus = this.focusPoint();
      const charge =
        phase.kind === 'windup'
          ? phase.progress
          : phase.kind === 'stop'
            ? 1
            : 0.6;
      const color = phase.kind === 'opening' ? GOLD : ICE;
      g.fillStyle(color, 0.12 + 0.18 * charge);
      g.fillCircle(focus.x, focus.y, 26 + charge * 22);
      g.lineStyle(2, color, 0.5 + 0.4 * charge);
      g.strokeCircle(
        focus.x,
        focus.y,
        30 + charge * 26 + Math.sin(this.clock * 12) * 2
      );
    }
  }

  private drawCloneEffects(
    sim: SimulationState,
    phase: BossPhase,
    fx: Phaser.GameObjects.Graphics,
    ghostSprites: Phaser.GameObjects.Image[],
    ghostLook: (idx: number) => GhostLook
  ): void {
    const held = phase.kind === 'opening';
    const frozen = phase.kind === 'stop';
    ghostSprites.forEach((gs, idx) => {
      if (held) {
        gs.setTint(0xb9a6e6).setAlpha(0.5);
      } else if (frozen) {
        gs.setTint(0x9fe9ff).setAlpha(0.75);
      } else {
        const look = ghostLook(idx);
        if (look.tint === null) gs.clearTint();
        else gs.setTint(look.tint);
        gs.setAlpha(look.alpha);
      }
    });
    if (!held && !frozen && phase.kind !== 'windup') return;

    const focus = this.focusPoint();
    for (const ghost of sim.ghosts) {
      const gx = ghost.x + ACTOR_WIDTH / 2;
      const gy = ghost.y + ACTOR_HEIGHT / 2;

      if (phase.kind === 'windup') {
        // Warning: a tightening ring on every clone that is about to freeze.
        const r = 34 - phase.progress * 12;
        fx.lineStyle(2, ICE, 0.25 + 0.6 * phase.progress);
        fx.strokeCircle(gx, gy, r);
        continue;
      }

      if (held) {
        // Time chains from the stopwatch to each held clone.
        const links = Math.max(
          3,
          Math.floor(Math.hypot(gx - focus.x, gy - focus.y) / 12)
        );
        for (let k = 1; k < links; k += 1) {
          const t = k / links;
          const cx = focus.x + (gx - focus.x) * t;
          const cy = focus.y + (gy - focus.y) * t + Math.sin(t * Math.PI) * 10;
          fx.lineStyle(3.4, 0x140a28, 0.9);
          fx.strokeCircle(cx, cy, 3.6);
          fx.lineStyle(1.6, k % 2 === 0 ? 0xd9c8ff : 0x9f8bd0, 0.95);
          fx.strokeCircle(cx, cy, 3.6);
        }
      } else {
        // Frozen in a block of time.
        fx.fillStyle(ICE, 0.16);
        fx.fillRoundedRect(gx - 22, gy - 28, 44, 56, 8);
        fx.lineStyle(1.6, ICE, 0.75);
        fx.strokeRoundedRect(gx - 22, gy - 28, 44, 56, 8);
        fx.lineStyle(1, 0xffffff, 0.55);
        fx.lineBetween(gx - 14, gy - 18, gx - 4, gy - 6);
        fx.lineBetween(gx + 8, gy + 4, gx + 15, gy + 16);
      }

      // Countdown ring until release.
      const left = 1 - phase.progress;
      fx.lineStyle(3, held ? GOLD : ICE, 0.95);
      fx.beginPath();
      fx.arc(
        gx,
        gy,
        31,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * left,
        false
      );
      fx.strokePath();
    }
  }

  private drawShockwaves(fx: Phaser.GameObjects.Graphics, dtSec: number): void {
    for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
      const w = this.shockwaves[i]!;
      w.age += dtSec;
      const t = w.age / 0.7;
      if (t >= 1) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const fade = 1 - t;
      fx.lineStyle(6 * fade + 1, w.color, 0.85 * fade);
      fx.strokeCircle(w.x, w.y, 20 + t * 520);
      fx.lineStyle(2, 0xffffff, 0.5 * fade);
      fx.strokeCircle(w.x, w.y, 10 + t * 360);
    }
  }

  private drawSparks(dtSec: number, height: number): void {
    // Sand and time motes rising around the boss.
    if (!this.defeated && Math.random() < dtSec * 6) {
      this.sparks.push({
        x: this.sprite.x + (Math.random() - 0.5) * height * 0.7,
        y: this.placement.y - Math.random() * 20,
        vx: (Math.random() - 0.5) * 10,
        vy: -18 - Math.random() * 22,
        age: 0,
        life: 1.6 + Math.random(),
        size: 1.4 + Math.random() * 1.6,
        color: Math.random() < 0.5 ? GOLD : VIOLET,
      });
    }
    const g = this.light;
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.age += dtSec;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      g.fillStyle(s.color, 0.8 * (1 - s.age / s.life));
      g.fillCircle(s.x, s.y, s.size);
    }
  }

  private burst(
    x: number,
    y: number,
    count: number,
    color: number,
    speed: number
  ): void {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        age: 0,
        life: 0.5 + Math.random() * 0.5,
        size: 1.6 + Math.random() * 2.2,
        color: i % 3 === 0 ? 0xffffff : color,
      });
    }
  }

  private floatLabel(text: string, x: number, y: number, color: string): void {
    const label = this.scene.add
      .text(x, y, text, {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: '900',
        color: '#0b0719',
        backgroundColor: color,
        padding: { x: 7, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setDepth(42)
      .setResolution(2)
      .setScale(this.labelScale());
    this.labels.push(label);
    this.scene.tweens.add({
      targets: label,
      y: y - 30,
      alpha: 0,
      delay: 550,
      duration: 500,
      onComplete: () => {
        this.labels = this.labels.filter((l) => l !== label);
        label.destroy();
      },
    });
  }

  public destroy(): void {
    for (const label of this.labels) {
      this.scene.tweens.killTweensOf(label);
      label.destroy();
    }
    this.labels = [];
    this.scene.tweens.killTweensOf(this.sprite);
    this.scene.tweens.killTweensOf(this.glow);
    this.sprite.destroy();
    this.glow.destroy();
    this.sigil.destroy();
    this.light.destroy();
  }
}
