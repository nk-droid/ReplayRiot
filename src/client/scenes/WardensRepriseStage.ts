import * as Phaser from 'phaser';
import type { RepriseBossPower } from '../../shared/bosses';
import { chainEnds } from '../../shared/chain';
import type { LevelDef, Point } from '../../shared/levels';
import {
  matronBody,
  reflectionLive,
  reflectionOf,
} from '../../shared/mirrorMatron';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type ActorState,
  type SimulationState,
} from '../../shared/simulation';
import {
  gaolerRepriseKeyhole,
  gaolerRepriseOpen,
  gaolerRepriseRing,
  gaolerShearLeft,
  lagCuff,
  lagCuffShows,
  lagDial,
  lagDialExposed,
  lagPhaseAt,
  lagSelfFrozen,
  lagSweepBox,
  lagWindingUp,
  repriseEncoreSlots,
  repriseMatron,
  reprisePhase,
  reprisePower,
  type RepriseGaoler,
  type RepriseLag,
  type ReprisePhaseDef,
  type RepriseState,
} from '../../shared/wardensReprise';
import { bossFrameMeta, type BossFrameMeta } from '../assets/AssetGenerator';
import { soundManager } from '../audio/SoundManager';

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
  /** Static drifts up and fades; sparks fall. */
  drift?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

type WardenKey = 'lag' | 'gaoler' | 'matron';

/** Each warden's sheet (already cut for stages 16, 44 and 73). */
const SHEETS: Record<WardenKey, string> = {
  lag: 'lagwarden',
  gaoler: 'ironchain-gaoler',
  matron: 'mirror-matron',
};
/** The doc's heights, capped at half the source figure (the art rule). */
const HEIGHTS: Record<WardenKey, number> = {
  lag: 260,
  gaoler: 220,
  matron: 220,
};
/** Rim colours: ice cyan, amber, magenta (bosses/wardens-reprise.md §1). */
const RIM: Record<WardenKey, number> = {
  lag: 0x9fe8ff,
  gaoler: 0xffb02e,
  matron: 0xff3fb4,
};
/** The cold blue-grey static they're made of. */
const STATIC = 0xb8c6dc;
const GOLD = 0xffd166;
const WHITE = 0xffffff;
const BRASS = 0xb8893a;
const CYAN = 0x7fe7ff;
const RED = 0xff3048;
const FRAME = {
  idle: 0,
  emerge: 4,
  windup: 8,
  charged: 9,
  cast: 10,
  hit: 12,
  collapse: 14,
  disintegrate: 15,
};
const DEFEAT_SEC = 3.2;

/**
 * Stage 146's wardens on stage: the Lagwarden, the Ironchain Gaoler and the
 * Mirror Matron, each drawn from its own sheet (cut at load for stages 16,
 * 44 and 73), recoloured to a cold blue-grey static with its rim colour
 * and scrolling static bands, and everything code-drawn around them: the
 * dial (gold in a wind-up or his own freeze, white armoured), the lantern
 * cuff (brass, a cyan pulse while hookable), the lantern sweep, the ice
 * crust of his self-freeze, the opening hold's gold chains and the wind-up
 * ice rings on echoes; the flail heads on their marks (slam rings, brass
 * rings while resting), the keyhole (gold while open) and the shears' red
 * cut-lines; the Matron's back face and heartglass, Reflections (mirrored
 * copies of the echo and runner sprites), shards and the Waltz's lines;
 * the phase-4 encore meter and the defeat's static. Chains are
 * `ChainRenderer`'s. Presentation only: `wardensReprise.ts` decides. The
 * reprise effects sheet and the portrait frames don't exist yet.
 */
export class WardensRepriseStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprites: Partial<
    Record<WardenKey, Phaser.GameObjects.Image>
  > = {};
  private readonly glows: Partial<Record<WardenKey, Phaser.GameObjects.Image>> =
    {};
  private readonly metas: Partial<Record<WardenKey, BossFrameMeta>> = {};
  private readonly scales: Record<WardenKey, number> = {
    lag: 1,
    gaoler: 1,
    matron: 1,
  };
  private readonly power: RepriseBossPower | null;
  private readonly copies: Phaser.GameObjects.Image[] = [];
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private flashT = 0;
  private defeatT = -1;
  private hitT: Record<WardenKey, number> = { lag: 0, gaoler: 0, matron: 0 };
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = reprisePower(level);
    this.back = scene.add.graphics().setDepth(8.4);
    this.fx = scene.add.graphics().setDepth(15.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);
    for (const k of ['lag', 'gaoler', 'matron'] as const) {
      const id = SHEETS[k];
      const meta = bossFrameMeta[id];
      if (!meta || !scene.textures.exists(`boss-${id}-f0`)) continue;
      this.metas[k] = meta;
      const h = Math.min(HEIGHTS[k], meta.figureHeight / 2);
      this.scales[k] = h / Math.max(1, meta.figureHeight);
      if (scene.textures.exists(`boss-${id}-g0`)) {
        const smallW = Math.ceil(meta.width / meta.glowScale);
        this.glows[k] = scene.add
          .image(0, 0, `boss-${id}-g0`)
          .setOrigin(0.5, meta.baseline / meta.height)
          .setScale(this.scales[k] * (meta.width / smallW))
          .setDepth(8.9)
          .setTint(RIM[k])
          .setBlendMode(Phaser.BlendModes.ADD)
          .setVisible(false);
      }
      this.sprites[k] = scene.add
        .image(0, 0, `boss-${id}-f0`)
        .setOrigin(0.5, meta.baseline / meta.height)
        .setScale(this.scales[k])
        .setDepth(9)
        .setTint(STATIC)
        .setVisible(false);
    }
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  public awaitEntrance(): void {
    this.awaitingEntrance = true;
  }

  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  /** The memories step out of their frames under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  public phaseBroken(): void {
    this.flashT = 0.5;
  }

  /** You failed: the static flickers with laughter. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.1;
    soundManager.playBossLaugh();
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const parts = ev.split(':');
    const r = sim.reprise;
    const power = this.power;
    if (!r || !power) return;
    switch (parts[0]) {
      case 'reprise-stop':
        soundManager.playTimeStop();
        break;
      case 'reprise-rebound':
        if (r.lag) {
          soundManager.playTimeStop();
          const d = lagDial(r.lag, power);
          this.rings.push({ x: d.x, y: d.y, age: 0, color: CYAN, radius: 90 });
          this.floatLabel('REBOUND — HE FREEZES', d.x, d.y - 50, '#9fe8ff');
        }
        break;
      case 'reprise-dial':
        if (r.lag) {
          this.hitT.lag = 0.6;
          soundManager.playBossHit();
          const d = lagDial(r.lag, power);
          this.burst(d.x, d.y, 18, GOLD, 220);
          this.floatLabel(
            parts[1] === 'break'
              ? 'THE DIAL CRACKS'
              : 'STAGGERED — STOP CANCELLED',
            d.x,
            d.y - 46,
            '#ffd166'
          );
        }
        break;
      case 'reprise-shook':
        soundManager.playRopeSnap();
        break;
      case 'reprise-sweep-raise':
        soundManager.playHoundGrowl();
        break;
      case 'reprise-sweep':
        soundManager.playStunHit();
        break;
      case 'reprise-slam-raise':
        soundManager.playHoundGrowl();
        break;
      case 'reprise-slam': {
        soundManager.playDrawbridgeSlam();
        const x = Number(parts[2]);
        const y = r.gaoler?.feet ?? 440;
        this.burst(x, y - 8, 10, BRASS, 200);
        this.rings.push({
          x,
          y: y - 10,
          age: 0,
          color: RIM.gaoler,
          radius: 50,
        });
        break;
      }
      case 'reprise-anchored':
        soundManager.playArrowStick();
        break;
      case 'reprise-shears-cut':
        soundManager.playRopeSnap();
        if (r.gaoler) {
          this.floatLabel(
            'SHEARED',
            r.gaoler.x,
            r.gaoler.feet - 240,
            '#ff8a9a'
          );
        }
        break;
      case 'reprise-rip':
        soundManager.playRopeSnap();
        break;
      case 'reprise-keyhole':
        if (r.gaoler) {
          this.hitT.gaoler = 0.6;
          soundManager.playBossHit();
          const k = gaolerRepriseKeyhole(r.gaoler);
          this.burst(k.x, k.y, 16, GOLD, 200);
          this.floatLabel(
            parts[1] === 'break' ? 'BOUND — UNLOCKED' : 'UNLOCKED',
            k.x,
            k.y - 40,
            '#ffd166'
          );
        }
        break;
      case 'matron-stagger':
        this.hitT.matron = 0.6;
        soundManager.playBossHit();
        break;
      case 'matron-heart':
        this.hitT.matron = 0.8;
        soundManager.playBossHit();
        break;
      case 'matron-volley':
        soundManager.playArrowFire();
        break;
      case 'matron-waltz':
        soundManager.playOrganChord();
        break;
      case 'reprise-encore-hit': {
        const p = this.slotPoint(r, power, parts[1] ?? '');
        if (p) this.floatLabel('ENCORE — 1 s', p.x, p.y - 50, '#e8ecf6');
        break;
      }
      case 'reprise-encore':
        this.flashT = 0.8;
        soundManager.playBossRoar();
        break;
      case 'reprise-defeated':
        soundManager.playBossDefeat();
        this.defeatT = 0;
        this.flashT = 0.8;
        break;
      default:
        break;
    }
  }

  private slotPoint(
    r: RepriseState,
    power: RepriseBossPower,
    slot: string
  ): Point | null {
    if (slot === 'dial' && r.lag) return lagDial(r.lag, power);
    if (slot === 'keyhole' && r.gaoler) return gaolerRepriseKeyhole(r.gaoler);
    const m = r.matron;
    const def = reprisePhase(this.level, r.phase);
    const mm = def ? repriseMatron(def, power) : null;
    if (slot === 'back' && m && mm) {
      return {
        x: mm.power.axisX - m.facing * mm.power.backFace.behind,
        y: (mm.power.feetY ?? 420) - mm.power.backFace.up,
      };
    }
    return null;
  }

  // ── Frame ──────────────────────────────────────────────────────────────

  public update(
    sim: SimulationState,
    dtSec: number,
    view: ViewRect,
    ghostSprites: readonly Phaser.GameObjects.Image[],
    playerSprite: Phaser.GameObjects.Image | null
  ): void {
    this.clock += dtSec;
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.flashT = Math.max(0, this.flashT - dtSec);
    for (const k of ['lag', 'gaoler', 'matron'] as const) {
      this.hitT[k] = Math.max(0, this.hitT[k] - dtSec);
    }
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    for (const s of Object.values(this.sprites)) s.setVisible(false);
    for (const s of Object.values(this.glows)) s.setVisible(false);
    for (const c of this.copies) c.setVisible(false);
    const r = sim.reprise;
    const power = this.power;
    const def = r ? reprisePhase(this.level, r.phase) : null;
    if (!r || !power || !def || this.awaitingEntrance) return;
    const live = sim.status === 'running' && !r.cleared && !r.defeated;
    const fade =
      this.defeatT >= 0 ? Math.max(0, 1 - this.defeatT / DEFEAT_SEC) : 1;
    if (r.lag) this.drawLag(sim, r.lag, power, live, fade);
    if (r.gaoler) this.drawGaoler(sim, r.gaoler, power, live, fade);
    if (r.matron) {
      this.drawMatron(
        sim,
        r,
        def,
        power,
        live,
        fade,
        ghostSprites,
        playerSprite
      );
    }
    if (live && def.breakHit === 'encore') this.drawEncore(sim, view);
    if (this.flashT > 0) {
      this.light.fillStyle(WHITE, this.flashT * 0.45);
      this.light.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  /** One warden's figure: its sheet frame, static-tinted, with its rim. */
  private drawFigure(
    k: WardenKey,
    at: Point,
    frame: number,
    flip: boolean,
    alpha: number,
    tint = STATIC
  ): void {
    const sprite = this.sprites[k];
    const meta = this.metas[k];
    const height = meta
      ? Math.min(HEIGHTS[k], meta.figureHeight / 2)
      : HEIGHTS[k];
    if (sprite && meta) {
      const key = `boss-${SHEETS[k]}-f${frame}`;
      if (this.scene.textures.exists(key)) sprite.setTexture(key);
      sprite
        .setVisible(alpha > 0)
        .setPosition(at.x, at.y)
        .setFlipX(flip)
        .setAlpha(0.9 * alpha)
        .setTint(tint);
      const glow = this.glows[k];
      const gkey = `boss-${SHEETS[k]}-g${frame}`;
      if (glow && this.scene.textures.exists(gkey)) {
        glow
          .setTexture(gkey)
          .setVisible(alpha > 0)
          .setPosition(at.x, at.y)
          .setFlipX(flip)
          .setAlpha((0.55 + 0.2 * Math.sin(this.clock * 3)) * alpha);
      }
    } else if (alpha > 0) {
      // No sheet: a static silhouette in its rim colour.
      this.back.fillStyle(STATIC, 0.7 * alpha);
      this.back.fillRoundedRect(at.x - 40, at.y - height, 80, height, 16);
      this.back.lineStyle(3, RIM[k], 0.8 * alpha);
      this.back.strokeRoundedRect(at.x - 40, at.y - height, 80, height, 16);
    }
    // Slow static bands scroll down the body (they're memories).
    const band = (this.clock * 40) % 24;
    for (let y = at.y - height + band; y < at.y; y += 24) {
      this.fx.lineStyle(2, RIM[k], 0.12 * alpha);
      this.fx.lineBetween(at.x - 44, y, at.x + 44, y);
    }
    this.back.fillStyle(0x000000, 0.22 * alpha);
    this.back.fillEllipse(at.x, at.y - 2, 110, 14);
    if (this.defeatT >= 0 && Math.random() < 0.5) {
      this.sparks.push({
        x: at.x + (Math.random() - 0.5) * 80,
        y: at.y - Math.random() * height,
        vx: (Math.random() - 0.5) * 20,
        vy: -60 - Math.random() * 60,
        age: 0,
        life: 1.2,
        size: 3,
        color: RIM[k],
        drift: true,
      });
    }
  }

  private entranceFrame(): number | null {
    if (this.entranceT < 0 || this.entranceT > 1.2) return null;
    return FRAME.emerge;
  }

  // ── The Lagwarden ──────────────────────────────────────────────────────

  private drawLag(
    sim: SimulationState,
    lag: RepriseLag,
    power: RepriseBossPower,
    live: boolean,
    fade: number
  ): void {
    const t = sim.tick;
    const ph = lagPhaseAt(lag, power, t);
    const frozen = lagSelfFrozen(lag, t);
    const winding = lagWindingUp(lag, power, t);
    const frame =
      this.defeatT >= 0
        ? this.defeatT < 1.2
          ? FRAME.hit
          : FRAME.disintegrate
        : (this.entranceFrame() ??
          (this.hitT.lag > 0
            ? FRAME.hit
            : frozen || ph.kind === 'stop'
              ? FRAME.cast
              : winding
                ? FRAME.charged
                : ph.kind === 'opening'
                  ? FRAME.charged
                  : Math.floor(this.clock * 4) % 4));
    const at = { x: lag.x, y: lag.feet };
    this.drawFigure(
      'lag',
      at,
      frame,
      lag.faceLeft,
      fade,
      frozen ? 0xd8f6ff : STATIC
    );
    if (!live) return;
    // His self-freeze: an ice crust over him.
    if (frozen) {
      this.light.fillStyle(CYAN, 0.18 + 0.06 * Math.sin(this.clock * 6));
      this.light.fillRoundedRect(
        lag.x - 46,
        lag.feet - power.lag.height,
        92,
        power.lag.height,
        18
      );
    }
    // The dial: gold while exposed, white while armoured, a faint ring else.
    const d = lagDial(lag, power);
    const rad = power.lag.dial.radius;
    if (lagDialExposed(lag, power, t)) {
      const pulse = 0.6 + 0.4 * Math.sin(this.clock * 10);
      this.light.lineStyle(4, GOLD, 0.6 + 0.3 * pulse);
      this.light.strokeCircle(d.x, d.y, rad);
      this.light.fillStyle(GOLD, 0.12 * pulse);
      this.light.fillCircle(d.x, d.y, rad);
      // A level arrow only: a short gold bar across the face.
      this.light.lineStyle(2, GOLD, 0.7);
      this.light.lineBetween(d.x - rad - 14, d.y, d.x - rad + 6, d.y);
    } else if (t < lag.armouredUntil) {
      this.front.lineStyle(3, WHITE, 0.55);
      this.front.strokeCircle(d.x, d.y, rad);
    } else {
      this.back.lineStyle(2, RIM.gaoler, 0.18);
      this.back.strokeCircle(d.x, d.y, rad);
    }
    // The lantern cuff (brass), pulsing cyan while it takes a hook.
    if (lagCuffShows(lag, power, t)) {
      const c = lagCuff(lag, power);
      this.front.lineStyle(4, BRASS, 0.95);
      this.front.strokeCircle(c.x, c.y, 9);
      if (winding) {
        const k = 0.5 + 0.5 * Math.sin(this.clock * 12);
        this.light.lineStyle(3, CYAN, 0.4 + 0.4 * k);
        this.light.strokeCircle(c.x, c.y, 14 + 4 * k);
      }
    }
    // Opening hold: gold chains to every echo. Wind-up: shrinking ice rings.
    for (const gh of sim.ghosts) {
      if (!gh.alive) continue;
      const c = this.centreOf(gh);
      if (ph.kind === 'opening') {
        this.fx.lineStyle(2, GOLD, 0.45);
        this.fx.lineBetween(d.x, d.y, c.x, c.y);
      } else if (winding) {
        const k = ph.kind === 'windup' ? ph.progress : 0;
        this.light.lineStyle(2, CYAN, 0.35 + 0.5 * k);
        this.light.strokeCircle(c.x, c.y, 40 - 20 * k);
      } else if (ph.kind === 'stop' && !frozen) {
        this.light.fillStyle(CYAN, 0.18);
        this.light.fillRect(
          gh.x - 2,
          gh.y - 2,
          ACTOR_WIDTH + 4,
          ACTOR_HEIGHT + 4
        );
      }
    }
    // The lantern sweep: a cyan arc in front of him, filling as it comes.
    if (lag.sweepAt >= 0) {
      const box = lagSweepBox(lag, power);
      const k = Math.min(1, (t - lag.sweepAt) / power.lag.sweep.telegraph);
      this.light.fillStyle(CYAN, 0.08 + 0.22 * k);
      this.light.fillRect(box.x, box.y + box.h * 0.35, box.w, box.h * 0.65);
      this.light.lineStyle(3, CYAN, 0.4 + 0.5 * k);
      this.light.strokeRect(box.x, box.y + box.h * 0.35, box.w, box.h * 0.65);
    }
  }

  // ── The Ironchain Gaoler ───────────────────────────────────────────────

  private drawGaoler(
    sim: SimulationState,
    g: RepriseGaoler,
    power: RepriseBossPower,
    live: boolean,
    fade: number
  ): void {
    const t = sim.tick;
    const raised = g.heads.some((h) => h.mode === 'windup');
    const open = gaolerRepriseOpen(g);
    const frame =
      this.defeatT >= 0
        ? this.defeatT < 1.2
          ? FRAME.hit
          : FRAME.collapse
        : (this.entranceFrame() ??
          (this.hitT.gaoler > 0
            ? FRAME.hit
            : raised
              ? FRAME.charged
              : g.heads.some((h) => h.mode === 'rest')
                ? FRAME.cast
                : Math.floor(this.clock * 4) % 4));
    this.drawFigure('gaoler', { x: g.x, y: g.feet }, frame, false, fade);
    if (!live) return;
    // The two flail marks: scuffed rings, and the slam's red telegraph.
    const gp = power.gaoler;
    g.heads.forEach((h, i) => {
      const spot = g.spots[i] ?? g.x;
      this.back.lineStyle(2, RIM.gaoler, 0.25);
      this.back.strokeEllipse(spot, g.feet - 2, gp.slamHalf * 2, 12);
      if (h.mode === 'windup') {
        const k = Math.min(1, (t - h.modeAt) / gp.telegraph);
        this.light.fillStyle(RED, 0.1 + 0.3 * k);
        this.light.fillRect(
          spot - gp.slamHalf,
          g.feet - gp.slamH,
          gp.slamHalf * 2,
          gp.slamH
        );
        this.light.lineStyle(3, RED, 0.5 + 0.4 * k);
        this.light.strokeEllipse(
          spot,
          g.feet - 4,
          gp.slamHalf * 2 * (1.4 - 0.4 * k),
          14
        );
        this.drawHead(spot, g.feet - gp.slamH - 30 * (1 - k), 0.9);
      } else if (h.mode === 'rest' || h.mode === 'anchored') {
        this.drawHead(spot, g.feet - 14, 1);
        const ring = gaolerRepriseRing(g, i);
        this.front.lineStyle(3, BRASS, 0.95);
        this.front.strokeCircle(ring.x, ring.y, 7);
        if (h.mode === 'rest') {
          const k = 0.5 + 0.5 * Math.sin(this.clock * 12);
          this.light.lineStyle(2, CYAN, 0.3 + 0.4 * k);
          this.light.strokeCircle(ring.x, ring.y, 12 + 3 * k);
        }
        // The chain back to his hand.
        this.fx.lineStyle(3, 0x3a3f4a, 0.8);
        this.fx.lineBetween(
          g.x + (i === 0 ? -40 : -20),
          g.feet - 120,
          spot,
          g.feet - 14
        );
      } else if (h.mode === 'reel') {
        const k = Math.min(1, (t - h.modeAt) / Math.max(1, gp.reel));
        this.drawHead(spot + (g.x - 50 - spot) * k, g.feet - 14 - 80 * k, 0.8);
      }
    });
    // The keyhole: gold while his padlock is sprung open.
    const kh = gaolerRepriseKeyhole(g);
    if (open) {
      const pulse = 0.6 + 0.4 * Math.sin(this.clock * 10);
      this.light.lineStyle(4, GOLD, 0.6 + 0.3 * pulse);
      this.light.strokeCircle(kh.x, kh.y, 16);
    } else {
      this.back.lineStyle(2, 0x38e0ff, 0.25);
      this.back.strokeCircle(kh.x, kh.y, 12);
    }
    // The shears' cut-line flashes red on a chain about to be cut.
    for (const c of sim.chain?.chains ?? []) {
      const left = gaolerShearLeft(sim, g, power, c);
      if (left === null || left > gp.shearFlash) continue;
      const ends = chainEnds(sim, c);
      if (!ends) continue;
      const on = Math.floor(this.clock * 12) % 2 === 0;
      this.light.lineStyle(3, RED, on ? 0.9 : 0.3);
      this.light.lineBetween(
        ends.holder.x,
        ends.holder.y,
        ends.target.x,
        ends.target.y
      );
    }
  }

  private drawHead(x: number, y: number, alpha: number): void {
    this.front.fillStyle(0x2a2d35, alpha);
    this.front.fillCircle(x, y, 13);
    this.front.lineStyle(2, RIM.gaoler, 0.6 * alpha);
    this.front.strokeCircle(x, y, 13);
    for (let k = 0; k < 6; k += 1) {
      const a = (k / 6) * Math.PI * 2;
      this.front.lineBetween(
        x + Math.cos(a) * 13,
        y + Math.sin(a) * 13,
        x + Math.cos(a) * 19,
        y + Math.sin(a) * 19
      );
    }
  }

  // ── The Mirror Matron ──────────────────────────────────────────────────

  private drawMatron(
    sim: SimulationState,
    r: RepriseState,
    def: ReprisePhaseDef,
    power: RepriseBossPower,
    live: boolean,
    fade: number,
    ghostSprites: readonly Phaser.GameObjects.Image[],
    playerSprite: Phaser.GameObjects.Image | null
  ): void {
    const m = r.matron;
    const mm = repriseMatron(def, power);
    if (!m || !mm) return;
    const mp = mm.power;
    const feet = { x: mp.axisX, y: mp.feetY ?? 420 };
    const t = m.clock - m.cycleAt;
    const reeling = !m.broken && !m.defeated && m.clock < m.windowUntil;
    const exposed =
      !m.cancelled &&
      t >= 0 &&
      t < mp.volley.windup + mp.volley.cast &&
      m.clock >= mm.def.openingTicks;
    const frame =
      this.defeatT >= 0
        ? this.defeatT < 1.2
          ? FRAME.hit
          : FRAME.disintegrate
        : (this.entranceFrame() ??
          (this.hitT.matron > 0 || reeling
            ? FRAME.hit
            : exposed
              ? t < mp.volley.windup
                ? FRAME.windup
                : FRAME.cast
              : Math.floor(this.clock * 3) % 4));
    this.drawFigure('matron', feet, frame, m.facing < 0, fade);
    if (!live) return;
    // Her back face glows gold through the volley; the heartglass shows
    // while she reels (phase 3).
    const back = {
      x: feet.x - m.facing * mp.backFace.behind,
      y: feet.y - mp.backFace.up,
    };
    if (exposed && m.clock >= m.armouredUntil) {
      const pulse = 0.6 + 0.4 * Math.sin(this.clock * 10);
      this.light.lineStyle(3, GOLD, 0.6 + 0.3 * pulse);
      this.light.strokeCircle(back.x, back.y, mp.backFace.radius);
    }
    if (reeling && mm.def.phaseBreak.kind === 'heart') {
      const heart = {
        x: feet.x + m.facing * mp.heart.ahead,
        y: feet.y - mp.heart.up,
      };
      this.light.fillStyle(RIM.matron, 0.25 + 0.15 * Math.sin(this.clock * 8));
      this.light.fillCircle(heart.x, heart.y, mp.heart.radius);
      this.light.lineStyle(3, 0x6a7a99, 0.9);
      this.light.strokeCircle(heart.x, heart.y, mp.heart.radius);
    }
    // Reflections: each body's mirrored copy across her axis.
    const bodies = [...sim.ghosts.map((_, i) => i), -1];
    bodies.forEach((idx, slot) => {
      const src = idx === -1 ? playerSprite : ghostSprites[idx];
      const a = matronBody(sim, idx);
      const copy = this.copyAt(slot);
      if (!src || !a?.alive || !src.visible || !reflectionLive(sim, m, idx)) {
        copy.setVisible(false);
        return;
      }
      copy
        .setTexture(src.texture.key, src.frame.name)
        .setOrigin(src.originX, src.originY)
        .setFlipX(!src.flipX)
        .setVisible(true)
        .setDisplaySize(src.displayWidth, src.displayHeight)
        .setPosition(2 * mp.axisX - src.x, src.y)
        .setAlpha(0.6);
      const rp = reflectionOf(a, mp);
      this.fx.lineStyle(2, RIM.matron, 0.6);
      this.fx.strokeRect(rp.x, rp.y, ACTOR_WIDTH, ACTOR_HEIGHT);
    });
    // Shards in flight.
    for (const sh of m.shards) {
      this.front.fillStyle(CYAN, 0.95);
      this.front.fillCircle(sh.x, sh.y, 4);
      this.light.fillStyle(CYAN, 0.3);
      this.light.fillCircle(sh.x, sh.y, 9);
    }
    // The Waltz's dotted lines.
    if (m.waltzAt >= 0) {
      const left = m.waltzAt - m.clock;
      if (left > 0 && left <= mp.waltzTelegraph) {
        for (const idx of bodies) {
          const a = matronBody(sim, idx);
          if (!a?.alive) continue;
          const rp = reflectionOf(a, mp);
          const y = a.y + ACTOR_HEIGHT / 2;
          const x0 = a.x + ACTOR_WIDTH / 2;
          const x1 = rp.x + ACTOR_WIDTH / 2;
          for (let s = 0; s < 12; s += 2) {
            this.fx.lineStyle(2, RIM.matron, 0.6);
            this.fx.lineBetween(
              x0 + ((x1 - x0) * s) / 12,
              y,
              x0 + ((x1 - x0) * (s + 1)) / 12,
              y
            );
          }
        }
      }
    }
  }

  private copyAt(i: number): Phaser.GameObjects.Image {
    while (this.copies.length <= i) {
      this.copies.push(
        this.scene.add
          .image(0, 0, '__DEFAULT')
          .setDepth(15.6)
          .setTint(0xffc8ec)
          .setVisible(false)
      );
    }
    return this.copies[i]!;
  }

  // ── The encore meter (phase 4) ─────────────────────────────────────────

  private drawEncore(sim: SimulationState, view: ViewRect): void {
    const slots = repriseEncoreSlots(sim);
    const keys = ['dial', 'keyhole', 'back'] as const;
    const colours = [RIM.lag, RIM.gaoler, RIM.matron];
    const cx = view.x + view.width / 2;
    const y = view.y + 40;
    keys.forEach((k, i) => {
      const x = cx + (i - 1) * 36;
      this.front.fillStyle(0x0b0719, 0.7);
      this.front.fillCircle(x, y, 13);
      this.front.lineStyle(3, colours[i] ?? WHITE, 0.9);
      this.front.strokeCircle(x, y, 13);
      if (slots[k]) {
        this.light.fillStyle(GOLD, 0.85);
        this.light.fillCircle(x, y, 9);
      }
    });
  }

  // ── Effects ────────────────────────────────────────────────────────────

  private centreOf(a: ActorState): Point {
    return { x: a.x + ACTOR_WIDTH / 2, y: a.y + ACTOR_HEIGHT / 2 };
  }

  private drawRings(dtSec: number): void {
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const ring = this.rings[i]!;
      ring.age += dtSec;
      const k = ring.age / 0.7;
      if (k >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      this.front.lineStyle(5 * (1 - k) + 1, ring.color, 0.8 * (1 - k));
      this.front.strokeCircle(ring.x, ring.y, 12 + k * ring.radius);
    }
  }

  private drawSparks(dtSec: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.age += dtSec;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      if (!s.drift) s.vy += 520 * dtSec;
      const k = s.age / s.life;
      this.light.fillStyle(s.color, 0.9 * (1 - k));
      this.light.fillRect(s.x, s.y, s.size, s.size);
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
        life: 0.4 + Math.random() * 0.4,
        size: 2 + Math.random() * 2,
        color,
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
      delay: 650,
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
    this.back.destroy();
    this.fx.destroy();
    this.front.destroy();
    this.light.destroy();
    for (const s of Object.values(this.sprites)) s.destroy();
    for (const s of Object.values(this.glows)) s.destroy();
    for (const c of this.copies) c.destroy();
  }
}
