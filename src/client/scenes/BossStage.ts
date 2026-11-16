import * as Phaser from 'phaser';
import {
  bossPhaseAt,
  type BossPhase,
  type BossPlacement,
} from '../../shared/bosses';
import type { LevelDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
import { bossFrameMeta, type BossFrameMeta } from '../assets/AssetGenerator';
import { soundManager } from '../audio/SoundManager';

/** How a clone sprite looks when the boss isn't holding it. */
export type GhostLook = { alpha: number; tint: number | null };

type ViewRect = { x: number; y: number; width: number; height: number };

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

/** Frame order on every boss sheet (see BossDef.sheetUrl). */
const FRAME = {
  idle: [0, 1, 2, 3],
  emerge: 4,
  rise: 5,
  roar: 6,
  taunt: 7,
  windup: 8,
  charged: 9,
  cast: 10,
  recover: 11,
  hit: 12,
  enraged: 13,
  collapse: 14,
  disintegrate: 15,
};

const IDLE_FRAME_SEC = 0.26;
/** Entrance: emerge → rise → roar → taunt (plays under the title card). */
const ENTRANCE: Array<[number, number]> = [
  [FRAME.emerge, 0.4],
  [FRAME.rise, 0.45],
  [FRAME.roar, 0.85],
  [FRAME.taunt, 0.6],
];
const ROAR_AT_SEC = 0.85;
const COLLAPSE_SEC = 0.45;
const DISINTEGRATE_SEC = 0.8;
const FADE_SEC = 0.45;

const VIOLET = 0xc77dff;
const ICE = 0x7fe7ff;
const GOLD = 0xffd166;
const CRIMSON = 0xff2a55;
const EMBER = 0xff5a3c;

/**
 * A chamber's boss, animated from its 16-frame sheet. It stands on a time
 * sigil behind the level, bound to the exit seals by chains, and acts on the
 * engine's schedule: winds up and casts each time-stop, chains or freezes
 * your clones while they are held, recoils when a seal breaks, rages once
 * every seal is gone, laughs when you fall and crumbles to sand when you
 * escape. Presentation only: the engine decides when clones are frozen.
 */
export class BossStage {
  private readonly meta: BossFrameMeta;
  private readonly scale: number;
  private readonly ambience: Phaser.GameObjects.Graphics;
  private readonly sigil: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly chains: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private frame = -1;
  private clock = 0;
  private lastTick = -1;
  private entranceT = -1;
  /** Hidden on its sigil until the entrance plays. */
  private awaitingEntrance = false;
  private roared = false;
  private defeatT = -1;
  /** Raging for the whole phase (the Lagwarden's last phase). */
  private raging = false;
  private hitT = 0;
  private tauntT = 0;
  private flashT = 0;
  private sparks: Spark[] = [];
  private shockwaves: Shockwave[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly placement: BossPlacement,
    private readonly labelScale: () => number
  ) {
    const id = placement.boss.id;
    const meta = bossFrameMeta[id];
    if (!meta) throw new Error(`No animation frames for boss ${id}`);
    this.meta = meta;
    this.scale = placement.height / Math.max(1, meta.figureHeight);

    this.ambience = scene.add.graphics().setDepth(0.5);
    this.sigil = scene.add.graphics().setDepth(8);

    const smallW = Math.ceil(meta.width / meta.glowScale);
    const smallH = Math.ceil(meta.height / meta.glowScale);
    const glowW = smallW + meta.glowPad * 2;
    const glowH = smallH + meta.glowPad * 2;
    this.glow = scene.add
      .image(placement.x, placement.y, `boss-${id}-g0`)
      .setOrigin(
        (meta.glowPad + smallW / 2) / glowW,
        (meta.glowPad + meta.baseline / meta.glowScale) / glowH
      )
      .setScale(this.scale * (meta.width / smallW))
      .setDepth(8.5)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setFlipX(Boolean(placement.faceLeft));

    this.sprite = scene.add
      .image(placement.x, placement.y, `boss-${id}-f0`)
      .setOrigin(0.5, meta.baseline / meta.height)
      .setScale(this.scale)
      .setDepth(9)
      .setFlipX(Boolean(placement.faceLeft));

    this.chains = scene.add.graphics().setDepth(9.5);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.showFrame(FRAME.idle[0] ?? 0);
  }

  /** The boss's clock-face head, where its power comes from. */
  private focusPoint(): { x: number; y: number } {
    return {
      x: this.sprite.x,
      y: this.placement.y - this.placement.height * 0.78,
    };
  }

  private showFrame(index: number): void {
    if (index === this.frame) return;
    const id = this.placement.boss.id;
    const key = `boss-${id}-f${index}`;
    if (index >= this.meta.count || !this.scene.textures.exists(key)) return;
    this.frame = index;
    this.sprite.setTexture(key);
    this.glow.setTexture(`boss-${id}-g${index}`);
  }

  /** The opening hold only matters once there are clones to hold. */
  private phaseFor(sim: SimulationState, tick = sim.tick): BossPhase {
    const phase = bossPhaseAt(this.placement, tick);
    if (phase.kind === 'opening' && sim.ghosts.length === 0) {
      return { kind: 'calm', ticksToWindup: phase.ticksLeft };
    }
    return phase;
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  /** Keeps the boss off stage until playEntrance (no idle flash first). */
  public awaitEntrance(): void {
    this.awaitingEntrance = true;
    this.sprite.setAlpha(0);
    this.glow.setAlpha(0);
  }

  /** No entrance after all (e.g. a replay started): just show the boss. */
  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  /** Plays under the title card the first time you enter the chamber. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
    this.roared = false;
    this.sprite.setAlpha(0);
  }

  /** A clone (or you) took one of the exit seals: the boss recoils. */
  public sealBroken(switchId: string, level: LevelDef): void {
    if (this.defeatT >= 0) return;
    this.hitT = 0.4;
    soundManager.playBossHit();
    const focus = this.focusPoint();
    this.burst(focus.x, focus.y, 14, CRIMSON, 150);
    const sw = level.switches.find((s) => s.id === switchId);
    if (sw) {
      const mid = this.chainPoint(sw.x + sw.width / 2, sw.y - 6, 0.5);
      this.burst(mid.x, mid.y, 12, EMBER, 120);
    }
  }

  /** You fell: the boss laughs at you. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.1;
    soundManager.playBossLaugh();
  }

  /** The boss rages (enraged idle and crimson glow) until it is defeated. */
  public enrage(): void {
    this.raging = true;
  }

  /** You escaped: the boss collapses and crumbles to sand. */
  public defeat(): void {
    if (this.defeatT >= 0) return;
    this.defeatT = 0;
    this.entranceT = -1;
    soundManager.playBossDefeat();
    const focus = this.focusPoint();
    this.shockwaves.push({ ...focus, age: 0, color: GOLD });
    this.burst(focus.x, focus.y, 30, GOLD, 200);
  }

  // ── Per frame ───────────────────────────────────────────────────────────

  public update(
    sim: SimulationState,
    dtSec: number,
    fx: Phaser.GameObjects.Graphics,
    ghostSprites: Phaser.GameObjects.Image[],
    ghostLook: (idx: number) => GhostLook,
    view: ViewRect
  ): void {
    this.clock += dtSec;
    this.hitT = Math.max(0, this.hitT - dtSec);
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.flashT = Math.max(0, this.flashT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    this.fireTickEvents(sim);

    // Once the run is over (escaped or failed) the boss lets go of time.
    const phase: BossPhase =
      sim.status === 'running' && this.defeatT < 0
        ? this.phaseFor(sim)
        : { kind: 'calm', ticksToWindup: 0 };
    const enraged = (sim.exitUnlocked || this.raging) && this.defeatT < 0;

    this.showFrame(this.pickFrame(phase, enraged));
    this.placeSprite(phase, enraged);
    this.drawAmbience(view, enraged);
    this.drawSigil(phase, enraged);
    this.drawSealChains(sim);
    this.drawCloneEffects(sim, phase, fx, ghostSprites, ghostLook);

    if (phase.kind === 'stop') {
      fx.fillStyle(ICE, 0.06 + 0.04 * Math.sin(this.clock * 14));
      fx.fillRect(view.x, view.y, view.width, view.height);
    }
    if (this.flashT > 0) {
      fx.fillStyle(CRIMSON, 0.2 * (this.flashT / 0.5));
      fx.fillRect(view.x, view.y, view.width, view.height);
    }

    this.light.clear();
    this.drawShockwaves(fx, dtSec);
    this.drawSparks(dtSec);
  }

  private pickFrame(phase: BossPhase, enraged: boolean): number {
    if (this.defeatT >= 0) {
      return this.defeatT < COLLAPSE_SEC ? FRAME.collapse : FRAME.disintegrate;
    }
    if (this.entranceT >= 0) {
      if (!this.roared && this.entranceT >= ROAR_AT_SEC) this.onRoar();
      let t = this.entranceT;
      for (const [frame, sec] of ENTRANCE) {
        if (t < sec) return frame;
        t -= sec;
      }
      this.entranceT = -1;
    }
    if (this.hitT > 0) return FRAME.hit;
    if (this.tauntT > 0) return FRAME.taunt;
    // Casting wins over rage, so every time-stop still reads as a cast.
    switch (phase.kind) {
      case 'opening':
        return FRAME.charged;
      case 'windup':
        return phase.progress < 0.5 ? FRAME.windup : FRAME.charged;
      case 'stop':
        return phase.progress < 0.45 ? FRAME.cast : FRAME.recover;
      default: {
        if (enraged) return FRAME.enraged;
        const loop = FRAME.idle;
        return loop[Math.floor(this.clock / IDLE_FRAME_SEC) % loop.length] ?? 0;
      }
    }
  }

  private placeSprite(phase: BossPhase, enraged: boolean): void {
    const { x, y } = this.placement;
    const shudder =
      this.hitT > 0 ? Math.sin(this.clock * 70) * 7 * (this.hitT / 0.4) : 0;
    this.sprite.setPosition(x + shudder, y);
    this.glow.setPosition(x + shudder, y);

    let alpha = 1;
    if (this.awaitingEntrance) {
      alpha = 0;
    } else if (this.entranceT >= 0) {
      alpha = Math.min(1, this.entranceT / 0.35);
    } else if (this.defeatT >= 0) {
      const fadeFrom = COLLAPSE_SEC + DISINTEGRATE_SEC;
      alpha = Math.max(0, 1 - (this.defeatT - fadeFrom) / FADE_SEC);
    }
    this.sprite.setAlpha(alpha);

    const casting =
      phase.kind === 'windup' ||
      phase.kind === 'stop' ||
      phase.kind === 'opening';
    const color =
      enraged || this.hitT > 0
        ? CRIMSON
        : casting
          ? phase.kind === 'opening'
            ? GOLD
            : ICE
          : VIOLET;
    const charge = phase.kind === 'windup' ? phase.progress : casting ? 1 : 0;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * (enraged ? 9 : 2.2));
    this.glow.setTint(color);
    this.glow.setAlpha(
      alpha *
        (casting
          ? 0.55 + 0.35 * charge
          : enraged
            ? 0.5 + 0.4 * pulse
            : 0.3 + 0.2 * pulse)
    );
  }

  /** A darker, red-lit arena around the boss; it lifts once the boss falls. */
  private drawAmbience(view: ViewRect, enraged: boolean): void {
    const a = this.ambience;
    a.clear();
    const fall =
      this.defeatT >= 0
        ? Math.min(
            1,
            this.defeatT / (COLLAPSE_SEC + DISINTEGRATE_SEC + FADE_SEC)
          )
        : 0;
    const strength = 1 - fall;
    if (strength <= 0) return;
    a.fillStyle(0x05020c, 0.36 * strength);
    a.fillRect(view.x, view.y, view.width, view.height);
    const cx = this.placement.x;
    const cy = this.placement.y - this.placement.height * 0.5;
    const glowColor = enraged ? CRIMSON : 0x8a1f55;
    const breathe = 0.04 + 0.015 * Math.sin(this.clock * 1.7);
    for (let i = 0; i < 5; i += 1) {
      a.fillStyle(glowColor, breathe * strength);
      a.fillCircle(cx, cy, this.placement.height * (0.4 + i * 0.2));
    }
  }

  private drawSigil(phase: BossPhase, enraged: boolean): void {
    const g = this.sigil;
    g.clear();
    if (this.defeatT >= COLLAPSE_SEC) return;
    const { x, y } = this.placement;
    const rx = this.placement.height * 0.4;
    const ry = rx * 0.2;
    const color = enraged
      ? CRIMSON
      : phase.kind === 'calm'
        ? 0x9b3fd6
        : phase.kind === 'opening'
          ? GOLD
          : ICE;
    const spin = this.clock * (phase.kind === 'windup' ? 2.6 : 0.5);

    g.fillStyle(0x030108, 0.6);
    g.fillEllipse(x, y + 2, rx * 2.2, ry * 2.5);
    g.lineStyle(2.5, color, 0.85);
    g.strokeEllipse(x, y, rx * 2, ry * 2);
    g.lineStyle(1.2, color, 0.45);
    g.strokeEllipse(x, y, rx * 1.5, ry * 1.5);
    for (let i = 0; i < 12; i += 1) {
      const a = spin + (i / 12) * Math.PI * 2;
      const ox = Math.cos(a);
      const oy = Math.sin(a);
      g.lineStyle(i % 3 === 0 ? 2.5 : 1.3, color, i % 3 === 0 ? 0.95 : 0.55);
      g.lineBetween(
        x + ox * rx * 0.78,
        y + oy * ry * 0.78,
        x + ox * rx * 0.98,
        y + oy * ry * 0.98
      );
    }
  }

  /** A point on the sagging chain from a seal switch to the boss's sigil. */
  private chainPoint(
    sx: number,
    sy: number,
    t: number
  ): { x: number; y: number } {
    const { x, y, height } = this.placement;
    const ex = x + (sx < x ? -1 : 1) * height * 0.3;
    const ey = y - 4;
    const cx = (sx + ex) / 2;
    const cy = Math.max(sy, ey) + 46;
    const u = 1 - t;
    return {
      x: u * u * sx + 2 * u * t * cx + t * t * ex,
      y: u * u * sy + 2 * u * t * cy + t * t * ey,
    };
  }

  /**
   * Every exit seal is a chain from its switch to the boss. Intact chains
   * pulse red toward the boss; a held switch snaps its chain, leaving
   * sparking stubs.
   */
  private drawSealChains(sim: SimulationState): void {
    const g = this.chains;
    g.clear();
    if (this.defeatT >= 0) return;
    for (const id of sim.level.exit.requiredSwitchIds) {
      const sw = sim.level.switches.find((s) => s.id === id);
      if (!sw) continue;
      const sx = sw.x + sw.width / 2;
      const sy = sw.y - 6;
      const end = this.chainPoint(sx, sy, 1);
      const links = Math.max(
        8,
        Math.floor(Math.hypot(end.x - sx, end.y - sy) / 11)
      );
      const broken = Boolean(sim.activeSwitches[id]);
      const pulseAt = (this.clock * 7) % 9;
      for (let k = 0; k <= links; k += 1) {
        if (broken && k > 2 && k < links - 2) continue;
        const p = this.chainPoint(sx, sy, k / links);
        g.lineStyle(3.4, 0x0b0614, broken ? 0.7 : 0.9);
        g.strokeCircle(p.x, p.y, 3.4);
        g.lineStyle(1.5, broken ? 0x5a4a6e : 0x8a789f, broken ? 0.7 : 0.95);
        g.strokeCircle(p.x, p.y, 3.4);
        if (!broken && Math.abs((k % 9) - pulseAt) < 1) {
          g.fillStyle(CRIMSON, 0.85);
          g.fillCircle(p.x, p.y, 2.4);
        }
      }
      if (broken && Math.random() < 0.15) {
        const stub = this.chainPoint(sx, sy, 2 / links);
        this.burst(stub.x, stub.y, 1, EMBER, 40);
      }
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
      const alive = sim.ghosts[idx]?.alive ?? false;
      if (held && alive) {
        gs.setTint(0xb9a6e6).setAlpha(0.5);
      } else if (frozen && alive) {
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
      if (!ghost.alive) continue;
      const gx = ghost.x + ACTOR_WIDTH / 2;
      const gy = ghost.y + ACTOR_HEIGHT / 2;

      if (phase.kind === 'windup') {
        const r = 34 - phase.progress * 12;
        fx.lineStyle(2, ICE, 0.25 + 0.6 * phase.progress);
        fx.strokeCircle(gx, gy, r);
        continue;
      }

      if (held) {
        // Time chains from the boss's clock to each held clone.
        const links = Math.max(
          3,
          Math.floor(Math.hypot(gx - focus.x, gy - focus.y) / 12)
        );
        for (let k = 1; k < links; k += 1) {
          const t = k / links;
          const cx = focus.x + (gx - focus.x) * t;
          const cy = focus.y + (gy - focus.y) * t + Math.sin(t * Math.PI) * 14;
          fx.lineStyle(3.4, 0x140a28, 0.9);
          fx.strokeCircle(cx, cy, 3.6);
          fx.lineStyle(1.6, k % 2 === 0 ? 0xffe3a0 : 0xd9a441, 0.95);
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

  // ── Engine-tick events (sounds, bursts) ────────────────────────────────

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

  private onRoar(): void {
    this.roared = true;
    this.flashT = 0.5;
    soundManager.playBossRoar();
    this.scene.cameras.main.shake(420, 0.006);
    const focus = this.focusPoint();
    this.shockwaves.push({ ...focus, age: 0, color: CRIMSON });
    this.burst(focus.x, focus.y, 22, EMBER, 180);
  }

  private onTimeStop(sim: SimulationState): void {
    if (this.defeatT >= 0) return;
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
    this.floatLabel('TIME STOP!', focus.x, focus.y - 34, '#7fe7ff');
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

  // ── Effects ─────────────────────────────────────────────────────────────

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

  private drawSparks(dtSec: number): void {
    const { x, y, height } = this.placement;
    // Embers rising off the sigil; sand pouring while the boss crumbles.
    const crumbling =
      this.defeatT >= COLLAPSE_SEC &&
      this.defeatT < COLLAPSE_SEC + DISINTEGRATE_SEC + FADE_SEC;
    const rate = crumbling ? 90 : this.defeatT >= 0 ? 0 : 7;
    if (Math.random() < dtSec * rate) {
      this.sparks.push(
        crumbling
          ? {
              x: x + (Math.random() - 0.5) * height * 0.5,
              y: y - Math.random() * height * 0.9,
              vx: (Math.random() - 0.5) * 30,
              vy: 20 + Math.random() * 60,
              age: 0,
              life: 0.8 + Math.random() * 0.6,
              size: 1.4 + Math.random() * 1.8,
              color: GOLD,
            }
          : {
              x: x + (Math.random() - 0.5) * height * 0.8,
              y: y - Math.random() * 18,
              vx: (Math.random() - 0.5) * 12,
              vy: -20 - Math.random() * 26,
              age: 0,
              life: 1.4 + Math.random(),
              size: 1.2 + Math.random() * 1.6,
              color: Math.random() < 0.6 ? EMBER : VIOLET,
            }
      );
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
      g.fillStyle(s.color, 0.85 * (1 - s.age / s.life));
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
    this.ambience.destroy();
    this.sigil.destroy();
    this.glow.destroy();
    this.sprite.destroy();
    this.chains.destroy();
    this.light.destroy();
  }
}
