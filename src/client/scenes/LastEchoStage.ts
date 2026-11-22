import * as Phaser from 'phaser';
import {
  CORE,
  CORE_WARN_TICKS,
  coreBreathing,
  GRASP,
  HALL_FLOOR_Y,
  HOURGLASS,
  hourglassOpen,
  PALMS,
  SCARF_LASH,
  ticksToCoreBreath,
  ticksToScarfLash,
  type LastEchoState,
} from '../../shared/lastEcho';
import type { LevelDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  lampAimX,
  lampLit,
  type ActorState,
  type ArrowKind,
  type SimulationState,
  type Strain,
} from '../../shared/simulation';
import type { CharacterVariant } from '../assets/AssetGenerator';
import { bossFrameMeta } from '../assets/AssetGenerator';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

/** Draws a character sprite for an actor (the scene's own runner logic). */
export type DrawActor = (
  sprite: Phaser.GameObjects.Image,
  actor: ActorState,
  variant: CharacterVariant
) => void;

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

type Wave = {
  x: number;
  y: number;
  age: number;
  life: number;
  radius: number;
  color: number;
};

const HANDS = 'the-last-echo-hands';
const CORE_SHEET = 'the-last-echo-core';
const SUPP = 'the-last-echo-supp';

/** Frames on the hands sheet. */
const HAND = { claw: [0, 1, 2, 3], fist: 6, glowFist: 7, palm: 12, runes: 14 };
/** Frames on the core sheet. */
const CORE_FRAME = {
  kneel: [0, 1, 2, 3],
  shatter: [4, 5, 6, 7, 8, 9, 10],
  orb: [11, 12],
  breath: [13, 14],
};
/** Frames on the effects sheet. */
const FX = { wheel: 9, crescent: 12, burst: 13 };

const VIOLET = 0xc77dff;
const GOLD = 0xffd166;
const CRIMSON = 0xff2a55;
const ICE = 0x7fe7ff;
const UNDERTIME = 0x1a0730;

/** How a corrupted clone looks (tint and tag). */
const STRAIN_LOOK: Record<
  Exclude<Strain, 'none'>,
  { tint: number; tag: string }
> = {
  stall: { tint: 0x8fa3c9, tag: 'STALL' },
  loop: { tint: 0xffbe0b, tag: 'LOOP' },
  mirror: { tint: 0x7fe7ff, tag: 'MIRROR' },
  feral: { tint: 0xff4d6d, tag: 'FERAL' },
};

const ARROW_WIDTH = 50;
const SLAM_SEC = 0.5;
/** The Grasp's fist falls over the telegraph's last ticks. */
const GRASP_DROP_TICKS = 8;
const LASH_SEC = 0.45;

/**
 * Stage 150's boss, around the boss sprite (BossStage draws the choir in
 * phases 1–2): the hourglass, the Grasp, the scarf lash, the palms, the
 * Undertow wheel and the kneeling core, plus the counterfeits, the shade,
 * the bells, the lamp, the timer target, the violet sea and the bow's
 * arrows. Presentation only: the engine decides everything.
 */
export class LastEchoStage {
  private readonly under: Phaser.GameObjects.Graphics;
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly sea: Phaser.GameObjects.Graphics;
  private readonly hourglass: Phaser.GameObjects.Image | null = null;
  private readonly graspHand: Phaser.GameObjects.Image | null = null;
  private readonly palmHands: Array<Phaser.GameObjects.Image | null> = [];
  private readonly wheel: Phaser.GameObjects.Image | null = null;
  private readonly lash: Phaser.GameObjects.Image | null = null;
  private readonly coreFigure: Phaser.GameObjects.Image | null = null;
  private readonly coreOrb: Phaser.GameObjects.Image | null = null;
  private counterfeitSprites: Phaser.GameObjects.Image[] = [];
  private shadeSprite: Phaser.GameObjects.Image | null = null;
  private shotSprites = new Map<number, Phaser.GameObjects.Image>();
  private strainTags: Phaser.GameObjects.Text[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private sparks: Spark[] = [];
  private waves: Wave[] = [];
  private clock = 0;
  private slam: { x: number; t: number } | null = null;
  private lashT = -1;
  private hourglassFlashT = 0;
  /** Per palm: what it is doing for how long (presentation). */
  private palmFx: Array<{ frame: number; t: number }> = [
    { frame: HAND.palm, t: 0 },
    { frame: HAND.palm, t: 0 },
  ];
  private bellSwing = new Map<string, number>();
  private finaleT = -1;
  private brokenT = -1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly segment: number,
    private readonly labelScale: () => number
  ) {
    this.under = scene.add.graphics().setDepth(0.55);
    this.back = scene.add.graphics().setDepth(9.7);
    this.front = scene.add.graphics().setDepth(23);
    this.sea = scene.add.graphics().setDepth(11.5);

    if (segment < 2) {
      const hourglassKey = this.hourglassTexture();
      if (hourglassKey) {
        this.hourglass = scene.add
          .image(HOURGLASS.x, HOURGLASS.y, hourglassKey)
          .setDepth(9.6);
        this.hourglass.setScale(66 / Math.max(1, this.hourglass.height));
      }
      this.lash = this.sheetImage(SUPP, FX.crescent, 0, HALL_FLOOR_Y, 150, 22);
      this.lash?.setVisible(false);
    }
    if (segment === 0) {
      this.graspHand = this.sheetImage(HANDS, HAND.claw[0]!, 0, 0, 120, 22);
      this.graspHand?.setFlipY(true).setVisible(false);
    }
    if (segment === 1) {
      for (const palm of PALMS) {
        const hand = this.sheetImage(
          HANDS,
          HAND.palm,
          palm.x + palm.width / 2,
          palm.y + 26,
          120,
          9.8
        );
        hand?.setFlipX(palm.hand > 0);
        this.palmHands.push(hand);
      }
    }
    if (segment >= 1) {
      this.wheel = this.sheetImage(SUPP, FX.wheel, 0, 0, 96, 22);
      this.wheel?.setVisible(false);
    }
    if (segment === 2) {
      this.coreFigure = this.sheetImage(
        CORE_SHEET,
        CORE_FRAME.kneel[0]!,
        CORE.x,
        880,
        210,
        9
      );
      this.coreOrb = this.sheetImage(
        CORE_SHEET,
        CORE_FRAME.orb[0]!,
        CORE.x,
        CORE.y + 26,
        52,
        15
      );
    }
  }

  /**
   * The relic hourglass art sits on a dark square; the colossus wears it
   * cut to a soft oval around its frame.
   */
  private hourglassTexture(): string | null {
    const key = 'le-hourglass';
    const textures = this.scene.textures;
    if (textures.exists(key)) return key;
    if (!textures.exists('relic-hourglass')) return null;
    const src = textures.get('relic-hourglass').getSourceImage();
    if (!(
      src instanceof HTMLImageElement || src instanceof HTMLCanvasElement
    )) {
      return null;
    }
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(src, 0, 0, size, size);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.translate(size / 2, size / 2);
    ctx.scale(1, 1.14);
    const r = size * 0.36;
    const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    fade.addColorStop(0.84, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    textures.addCanvas(key, canvas);
    return key;
  }

  /** A cut sheet frame, feet on (x, y), scaled to `height` world px. */
  private sheetImage(
    sheet: string,
    frame: number,
    x: number,
    y: number,
    height: number,
    depth: number
  ): Phaser.GameObjects.Image | null {
    const meta = bossFrameMeta[sheet];
    const key = `boss-${sheet}-f${frame}`;
    if (!meta || !this.scene.textures.exists(key)) return null;
    return this.scene.add
      .image(x, y, key)
      .setOrigin(0.5, meta.baseline / meta.height)
      .setScale(height / Math.max(1, meta.figureHeight))
      .setDepth(depth);
  }

  private setFrame(
    img: Phaser.GameObjects.Image | null,
    sheet: string,
    frame: number
  ): void {
    const key = `boss-${sheet}-f${frame}`;
    if (img && img.texture.key !== key && this.scene.textures.exists(key)) {
      img.setTexture(key);
    }
  }

  // ── Events from the engine (once per tick they happen) ─────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b] = ev.split(':');
    const ghostAt = (idx: string | undefined): ActorState | undefined =>
      sim.ghosts[Number(idx)];
    const center = (actor: ActorState): { x: number; y: number } => ({
      x: actor.x + ACTOR_WIDTH / 2,
      y: actor.y + ACTOR_HEIGHT / 2,
    });

    switch (kind) {
      case 'shot-fired':
        soundManager.playArrowFire();
        break;
      case 'shot-dry':
        this.floatLabel('Quiver empty', sim, Number(a), '#b9a6e6');
        break;
      case 'hourglass-hit':
        this.hourglassFlashT = 0.6;
        this.burst(HOURGLASS.x, HOURGLASS.y, 22, GOLD, 220);
        break;
      case 'hourglass-armored':
        soundManager.playArrowSnap();
        this.burst(HOURGLASS.x, HOURGLASS.y + 20, 8, 0xb9a6e6, 120);
        break;
      case 'hourglass-open':
        soundManager.playPortalUnlock();
        this.waves.push({
          x: HOURGLASS.x,
          y: HOURGLASS.y,
          age: 0,
          life: 0.7,
          radius: 90,
          color: GOLD,
        });
        break;
      case 'seal-broken':
        this.burst(HOURGLASS.x, HOURGLASS.y, 16, CRIMSON, 160);
        break;
      case 'grasp-telegraph':
        soundManager.playClockTick();
        break;
      case 'grasp-slam':
        soundManager.playDrawbridgeSlam();
        this.slam = { x: Number(a), t: 0 };
        this.waves.push({
          x: Number(a),
          y: HALL_FLOOR_Y,
          age: 0,
          life: 0.5,
          radius: 110,
          color: VIOLET,
        });
        this.burst(Number(a), HALL_FLOOR_Y - 6, 18, 0x7b5bb5, 200);
        break;
      case 'grasp-take':
      case 'grasp-crush':
      case 'clone-lashed':
      case 'palm-absorb':
      case 'core-absorb': {
        soundManager.playCloneShatter();
        const g = ghostAt(a);
        if (g) {
          const c = center(g);
          this.burst(c.x, c.y, 18, VIOLET, 170);
        }
        if (kind === 'grasp-crush') {
          // Over the crushed counterfeit, not the echo that slipped away.
          const cf = sim.lastEcho?.counterfeits[Number(a)];
          if (cf) {
            this.floatLabelAt(
              'Crushed: 2 seals',
              cf.x + ACTOR_WIDTH / 2,
              cf.y - 12,
              '#ffd166'
            );
          }
        }
        if (kind === 'palm-absorb') {
          const i = PALMS.findIndex((p) => String(p.hand) === b);
          if (i >= 0) this.palmFx[i] = { frame: HAND.glowFist, t: 0.7 };
        }
        break;
      }
      case 'scarf-lash':
        soundManager.playRopeSnap();
        this.lashT = 0;
        break;
      case 'undertow-telegraph':
        soundManager.playTimeStop();
        break;
      case 'undertow': {
        soundManager.playPetrify();
        const g = ghostAt(a);
        if (g) {
          const c = center(g);
          this.burst(
            c.x,
            c.y,
            20,
            STRAIN_LOOK[b as Exclude<Strain, 'none'>]?.tint ?? VIOLET,
            160
          );
        }
        break;
      }
      case 'palm-grip': {
        soundManager.playDevour();
        const i = PALMS.findIndex((p) => String(p.hand) === b);
        if (i >= 0) this.palmFx[i] = { frame: HAND.fist, t: 99 };
        break;
      }
      case 'palm-burn': {
        soundManager.playBossHit();
        const i = PALMS.findIndex((p) => String(p.hand) === b);
        const palm = PALMS[i];
        if (palm) {
          this.palmFx[i] = { frame: HAND.runes, t: 0.9 };
          this.burst(palm.x + palm.width / 2, palm.y - 30, 26, GOLD, 210);
        }
        this.floatLabel('Burned: 2 seals', sim, Number(a), '#ffd166');
        break;
      }
      case 'clone-purified': {
        soundManager.playCloneRelease();
        const g = ghostAt(a);
        if (g) {
          const c = center(g);
          this.burst(c.x, c.y, 16, 0xffffff, 140);
          this.waves.push({ ...c, age: 0, life: 0.5, radius: 46, color: ICE });
        }
        break;
      }
      case 'clone-stunned':
        soundManager.playCloneShot();
        break;
      case 'bell-ring': {
        soundManager.playSwitchOn();
        const bell = (this.level.bells ?? []).find((x) => x.id === a);
        if (bell) {
          this.bellSwing.set(bell.id, 1);
          this.waves.push({
            x: bell.x,
            y: bell.y,
            age: 0,
            life: 0.8,
            radius: bell.radius,
            color: GOLD,
          });
        }
        break;
      }
      case 'target-lit':
        soundManager.playSwitchOn();
        break;
      case 'counterfeit-dissolved': {
        soundManager.playCloneRelease();
        const cf = sim.lastEcho?.counterfeits[Number(a)];
        if (cf) {
          const c = center(cf);
          this.burst(c.x, c.y, 18, 0x6b4fa0, 150);
        }
        break;
      }
      case 'core-shove':
        soundManager.playSentinelWake();
        this.waves.push({
          x: CORE.x,
          y: CORE.y,
          age: 0,
          life: 0.45,
          radius: CORE.repelR,
          color: VIOLET,
        });
        break;
      case 'core-purified':
        soundManager.playBossDefeat();
        this.finaleT = 0;
        break;
      case 'shade-drowned':
      case 'shade-home':
        if (sim.lastEcho?.shade) {
          const c = center(sim.lastEcho.shade);
          this.burst(c.x, c.y, 16, 0x3a1a4f, 130);
        }
        break;
      case 'arrow-snap':
        this.burst(Number(a), Number(b), 6, 0xd8c6a0, 90);
        break;
      default:
        break;
    }
  }

  /** Four seals broken: the phase ends with a flash. */
  public phaseBroken(): void {
    this.brokenT = 0;
    this.burst(HOURGLASS.x, HOURGLASS.y, 40, GOLD, 260);
  }

  // ── Per frame ──────────────────────────────────────────────────────────

  public update(
    sim: SimulationState,
    dtSec: number,
    ghostSprites: Phaser.GameObjects.Image[],
    drawActor: DrawActor,
    view: ViewRect
  ): void {
    this.clock += dtSec;
    const le = sim.lastEcho;
    if (!le) return;
    const tick = sim.tick;
    const running = sim.status === 'running';
    this.under.clear();
    this.back.clear();
    this.front.clear();
    this.sea.clear();

    // The Undertime: everything is a little violet down here.
    this.under.fillStyle(UNDERTIME, 0.24);
    this.under.fillRect(view.x, view.y, view.width, view.height);

    this.drawSea(sim);
    this.drawHourglass(le, tick, dtSec);
    this.drawGrasp(sim, le, dtSec);
    this.drawLash(sim, le, dtSec, running);
    this.drawPalms(le, dtSec);
    this.drawUndertow(sim, le);
    this.drawCore(sim, le, dtSec, running);
    this.drawBells(dtSec);
    this.drawLampAndTarget(sim);
    this.drawStrains(sim, ghostSprites);
    this.drawCounterfeits(le, drawActor, sim);
    this.drawShade(le, drawActor, sim);
    this.drawShots(sim);
    this.drawWaves(dtSec);
    this.drawSparks(dtSec);

    if (this.brokenT >= 0) {
      this.brokenT += dtSec;
      const a = Math.max(0, 0.45 - this.brokenT * 0.5);
      this.front.fillStyle(0xfff1c9, a);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
  }

  private drawSea(sim: SimulationState): void {
    for (const w of this.level.water ?? []) {
      const g = this.sea;
      g.fillStyle(0x2d1457, 0.86);
      g.fillRect(w.x, w.y, w.width, w.height);
      g.fillStyle(0x4a2185, 0.5);
      g.fillRect(w.x, w.y, w.width, 10);
      g.lineStyle(2, VIOLET, 0.7);
      g.beginPath();
      for (let x = 0; x <= w.width; x += 16) {
        const y = w.y + 2 + Math.sin((x + sim.tick * 1.6) * 0.045) * 3;
        if (x === 0) g.moveTo(w.x + x, y);
        else g.lineTo(w.x + x, y);
      }
      g.strokePath();
      // Sand of time glinting in the water.
      if (Math.random() < 0.5) {
        this.sparks.push({
          x: w.x + Math.random() * w.width,
          y: w.y + 8 + Math.random() * 40,
          vx: 0,
          vy: -6,
          age: 0,
          life: 0.9,
          size: 1.2,
          color: Math.random() < 0.5 ? GOLD : VIOLET,
        });
      }
    }
  }

  private drawHourglass(le: LastEchoState, tick: number, dtSec: number): void {
    const img = this.hourglass;
    if (!img) return;
    this.hourglassFlashT = Math.max(0, this.hourglassFlashT - dtSec);
    const open = hourglassOpen(le, tick);
    const bob = Math.sin(this.clock * 2) * 3;
    img.setPosition(HOURGLASS.x, HOURGLASS.y + bob);
    img.setAlpha(open ? 1 : 0.6);
    if (open) img.clearTint();
    else img.setTint(0x9c86c9);
    const g = this.back;
    if (open) {
      const left = (le.hourglassOpenUntil - tick) / 150;
      g.fillStyle(GOLD, 0.16 + 0.08 * Math.sin(this.clock * 9));
      g.fillCircle(HOURGLASS.x, HOURGLASS.y + bob, HOURGLASS.r + 18);
      g.lineStyle(3, GOLD, 0.9);
      g.beginPath();
      g.arc(
        HOURGLASS.x,
        HOURGLASS.y + bob,
        HOURGLASS.r + 10,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * Math.min(1, Math.max(0, left)),
        false
      );
      g.strokePath();
    } else {
      // Bound shut: a violet ring of chains.
      g.lineStyle(2, VIOLET, 0.55);
      g.strokeCircle(HOURGLASS.x, HOURGLASS.y + bob, HOURGLASS.r + 6);
    }
    if (this.hourglassFlashT > 0) {
      g.fillStyle(0xffffff, this.hourglassFlashT * 0.7);
      g.fillCircle(HOURGLASS.x, HOURGLASS.y + bob, HOURGLASS.r + 8);
    }
  }

  private drawGrasp(
    sim: SimulationState,
    le: LastEchoState,
    dtSec: number
  ): void {
    const hand = this.graspHand;
    if (!hand) return;
    const g = this.back;
    const grasp = sim.status === 'running' ? le.grasp : null;
    if (grasp) {
      const left = grasp.slamAt - sim.tick;
      const p = 1 - left / GRASP.telegraph;
      const zx = grasp.targetX;
      const top = HALL_FLOOR_Y - GRASP.zoneHeight;
      // The shadow of the closing hand on the glass floor.
      g.fillStyle(0x0b0418, 0.25 + 0.4 * p);
      g.fillEllipse(
        zx,
        HALL_FLOOR_Y - 2,
        GRASP.zoneHalfWidth * 2 * (0.6 + 0.4 * p),
        14
      );
      const flicker = Math.floor(sim.tick / 4) % 2 === 0;
      g.lineStyle(2, CRIMSON, flicker ? 0.85 : 0.45);
      g.strokeRect(
        zx - GRASP.zoneHalfWidth,
        top,
        GRASP.zoneHalfWidth * 2,
        GRASP.zoneHeight
      );
      const target = sim.ghosts[grasp.target];
      if (target?.alive) {
        this.front.lineStyle(2, CRIMSON, 0.9);
        this.front.strokeEllipse(
          target.x + ACTOR_WIDTH / 2,
          target.y + ACTOR_HEIGHT,
          44,
          12
        );
      }
      if (left <= GRASP_DROP_TICKS) {
        // The last few ticks: the fist comes down, landing on the slam.
        const fromY = top - 10 + 30 * (1 - GRASP_DROP_TICKS / GRASP.telegraph);
        const k = 1 - left / GRASP_DROP_TICKS;
        this.setFrame(hand, HANDS, HAND.glowFist);
        hand
          .setVisible(true)
          .setAlpha(1)
          .setPosition(zx, fromY + (HALL_FLOOR_Y - 10 - fromY) * k * k);
      } else {
        const frame = HAND.claw[Math.floor(this.clock * 8) % 4] ?? 0;
        this.setFrame(hand, HANDS, frame);
        hand.setVisible(true).setAlpha(Math.min(1, 0.3 + p));
        hand.setPosition(zx, top - 10 + p * 30);
      }
    } else if (this.slam) {
      this.slam.t += dtSec;
      const t = this.slam.t / SLAM_SEC;
      if (t >= 1) {
        this.slam = null;
        hand.setVisible(false);
      } else {
        this.setFrame(hand, HANDS, HAND.glowFist);
        // Landed on the slam tick; it lingers, then fades.
        hand
          .setVisible(true)
          .setAlpha(1 - Math.max(0, t - 0.6) / 0.4)
          .setPosition(this.slam.x, HALL_FLOOR_Y - 10);
      }
    } else {
      hand.setVisible(false);
    }
  }

  private drawLash(
    sim: SimulationState,
    le: LastEchoState,
    dtSec: number,
    running: boolean
  ): void {
    if (this.segment > 1) return;
    const toLash = ticksToScarfLash(le.phase, sim.tick);
    if (running && toLash > 0 && toLash <= SCARF_LASH.telegraph) {
      // The scarf is coming along the floor: jump.
      const flicker = Math.floor(sim.tick / 3) % 2 === 0;
      const g = this.front;
      g.lineStyle(flicker ? 4 : 2, CRIMSON, flicker ? 0.8 : 0.4);
      g.lineBetween(20, HALL_FLOOR_Y - 18, 1900, HALL_FLOOR_Y - 18);
      for (let x = 60; x < 1900; x += 120) {
        g.fillStyle(CRIMSON, flicker ? 0.7 : 0.35);
        g.fillTriangle(
          x,
          HALL_FLOOR_Y - 30,
          x + 12,
          HALL_FLOOR_Y - 18,
          x,
          HALL_FLOOR_Y - 6
        );
      }
    }
    const img = this.lash;
    if (!img) return;
    if (this.lashT < 0) {
      img.setVisible(false);
      return;
    }
    this.lashT += dtSec;
    const t = this.lashT / LASH_SEC;
    if (t >= 1) {
      this.lashT = -1;
      img.setVisible(false);
      return;
    }
    const x = 20 + t * 1880;
    img
      .setVisible(true)
      .setPosition(x, HALL_FLOOR_Y + 20)
      .setAlpha(1 - t * 0.6);
    this.front.lineStyle(6, 0xf0e6ff, 0.6 * (1 - t));
    this.front.lineBetween(
      Math.max(20, x - 520),
      HALL_FLOOR_Y - 14,
      x,
      HALL_FLOOR_Y - 14
    );
  }

  private drawPalms(le: LastEchoState, dtSec: number): void {
    PALMS.forEach((palm, i) => {
      const img = this.palmHands[i];
      if (!img) return;
      const fx = this.palmFx[i]!;
      const gripping = le.grips.some((grip) => grip.hand === palm.hand);
      if (gripping) {
        fx.frame = HAND.fist;
        fx.t = 99;
      } else if (fx.t >= 99) {
        fx.t = 0;
      }
      fx.t = Math.max(0, fx.t - dtSec);
      const frame = fx.t > 0 ? fx.frame : HAND.palm;
      this.setFrame(img, HANDS, frame);
      const cx = palm.x + palm.width / 2;
      img.setPosition(cx, palm.y + 26 - (gripping ? 18 : 0));
      if (!gripping && fx.t <= 0) {
        // Waiting, palm up: a faint glow says "bring them here".
        this.back.fillStyle(ICE, 0.08 + 0.05 * Math.sin(this.clock * 3 + i));
        this.back.fillEllipse(cx, palm.y - 30, 120, 60);
      }
    });
  }

  private drawUndertow(sim: SimulationState, le: LastEchoState): void {
    const img = this.wheel;
    if (!img) return;
    const pending = sim.status === 'running' ? le.undertow : null;
    const target = pending ? sim.ghosts[pending.target] : undefined;
    if (!pending || !target?.alive) {
      img.setVisible(false);
      return;
    }
    const left = pending.at - sim.tick;
    const p = Math.max(0, Math.min(1, 1 - left / 45));
    img
      .setVisible(true)
      .setPosition(target.x + ACTOR_WIDTH / 2, target.y - 6)
      .setAlpha(0.4 + 0.6 * p)
      .setRotation(this.clock * 5);
    const look = STRAIN_LOOK[pending.strain as Exclude<Strain, 'none'>];
    this.front.lineStyle(2, look?.tint ?? VIOLET, 0.9);
    this.front.strokeCircle(
      target.x + ACTOR_WIDTH / 2,
      target.y + ACTOR_HEIGHT / 2,
      40 - p * 16
    );
  }

  private drawCore(
    sim: SimulationState,
    le: LastEchoState,
    dtSec: number,
    running: boolean
  ): void {
    const fig = this.coreFigure;
    const orb = this.coreOrb;
    if (!fig || !orb) return;
    if (this.finaleT >= 0 || le.purified) {
      if (this.finaleT < 0) this.finaleT = 0;
      this.finaleT += dtSec;
      const frames = CORE_FRAME.shatter;
      const i = Math.min(frames.length - 1, Math.floor(this.finaleT / 0.2));
      this.setFrame(fig, CORE_SHEET, frames[i]!);
      this.setFrame(orb, CORE_SHEET, 15);
      orb.setAlpha(Math.max(0, 1 - this.finaleT));
      if (Math.random() < dtSec * 40) {
        this.burst(CORE.x, CORE.y - 40, 3, GOLD, 220);
      }
      return;
    }
    const kneel = CORE_FRAME.kneel[Math.floor(this.clock / 0.3) % 4] ?? 0;
    this.setFrame(fig, CORE_SHEET, kneel);
    const breathing = running && coreBreathing(sim.tick);
    const orbFrames = breathing ? CORE_FRAME.breath : CORE_FRAME.orb;
    this.setFrame(
      orb,
      CORE_SHEET,
      orbFrames[Math.floor(this.clock / 0.25) % 2] ?? orbFrames[0]!
    );
    const g = this.back;
    if (breathing) {
      g.fillStyle(GOLD, 0.2 + 0.1 * Math.sin(this.clock * 10));
      g.fillCircle(CORE.x, CORE.y, CORE.touchR + 16);
      g.lineStyle(3, GOLD, 0.9);
      g.strokeCircle(CORE.x, CORE.y, CORE.touchR + 4);
    } else {
      const warn = running && ticksToCoreBreath(sim.tick) <= CORE_WARN_TICKS;
      g.lineStyle(2, warn ? GOLD : VIOLET, warn ? 0.8 : 0.35);
      for (let a = 0; a < 24; a += 1) {
        const a0 = (a / 24) * Math.PI * 2 + this.clock * 0.4;
        g.beginPath();
        g.arc(CORE.x, CORE.y, CORE.repelR, a0, a0 + Math.PI / 30, false);
        g.strokePath();
      }
    }
  }

  private drawBells(dtSec: number): void {
    const g = this.back;
    for (const bell of this.level.bells ?? []) {
      const swing = this.bellSwing.get(bell.id) ?? 0;
      this.bellSwing.set(bell.id, Math.max(0, swing - dtSec * 1.2));
      const off = Math.sin(this.clock * 18) * 8 * swing;
      const x = bell.x + off;
      const y = bell.y;
      g.lineStyle(2, 0x6b5a3a, 0.9);
      g.lineBetween(bell.x, y - 70, x, y - 22);
      g.fillStyle(0xc9a14a, 1);
      g.fillTriangle(x - 8, y - 22, x + 8, y - 22, x + 18, y + 10);
      g.fillTriangle(x - 8, y - 22, x - 18, y + 10, x + 18, y + 10);
      g.fillCircle(x, y - 20, 9);
      g.fillStyle(0xffe08a, 1);
      g.fillEllipse(x, y + 10, 40, 8);
      g.fillStyle(0x6b5a3a, 1);
      g.fillCircle(x - off * 0.4, y + 15, 4);
      // Reach of its ring (purifies within it).
      g.lineStyle(1, GOLD, 0.12);
      g.strokeCircle(bell.x, bell.y, bell.radius);
    }
  }

  private drawLampAndTarget(sim: SimulationState): void {
    const g = this.back;
    for (const lamp of this.level.lamps ?? []) {
      const lit = lampLit(sim, lamp);
      const aimX = lampAimX(lamp, sim.tick);
      const ux = aimX - lamp.x;
      const uy = lamp.aimY - lamp.y;
      const len = Math.sqrt(ux * ux + uy * uy) || 1;
      const dx = ux / len;
      const dy = uy / len;
      const spread = lamp.halfWidthRatio;
      const norm = Math.sqrt(1 + spread * spread);
      const L = lamp.length;
      const ax = lamp.x + (L * (dx - spread * dy)) / norm;
      const ay = lamp.y + (L * (dy + spread * dx)) / norm;
      const bx = lamp.x + (L * (dx + spread * dy)) / norm;
      const by = lamp.y + (L * (dy - spread * dx)) / norm;
      g.fillStyle(lit ? 0xfff1c9 : 0x8a7bb0, lit ? 0.22 : 0.06);
      g.fillTriangle(lamp.x, lamp.y, ax, ay, bx, by);
      g.lineStyle(1.5, lit ? GOLD : 0x8a7bb0, lit ? 0.6 : 0.25);
      g.lineBetween(lamp.x, lamp.y, ax, ay);
      g.lineBetween(lamp.x, lamp.y, bx, by);
      // The lantern itself, hung on a chain.
      g.lineStyle(2, 0x6b5a3a, 0.9);
      g.lineBetween(lamp.x, lamp.y - 50, lamp.x, lamp.y - 14);
      g.fillStyle(0x3a2a1a, 1);
      g.fillRoundedRect(lamp.x - 10, lamp.y - 14, 20, 24, 4);
      g.fillStyle(lit ? 0xffe9a8 : 0x5a4a7a, 1);
      g.fillRoundedRect(lamp.x - 6, lamp.y - 10, 12, 16, 3);
    }
    for (const target of this.level.targets ?? []) {
      const left = sim.targetsLit[target.id] ?? 0;
      const lit = left > 0;
      g.fillStyle(0x2a1a3a, 1);
      g.fillCircle(target.x, target.y, 16);
      g.fillStyle(lit ? GOLD : 0xd8c6a0, 1);
      g.fillCircle(target.x, target.y, 12);
      g.fillStyle(0x2a1a3a, 1);
      g.fillCircle(target.x, target.y, 7);
      g.fillStyle(lit ? GOLD : CRIMSON, 1);
      g.fillCircle(target.x, target.y, 3);
      if (lit) {
        g.lineStyle(3, GOLD, 0.9);
        g.beginPath();
        g.arc(
          target.x,
          target.y,
          22,
          -Math.PI / 2,
          -Math.PI / 2 + (Math.PI * 2 * left) / Math.max(1, target.ticks),
          false
        );
        g.strokePath();
      }
    }
  }

  /** Corrupted clones wear their strain's colour and a tag. */
  private drawStrains(
    sim: SimulationState,
    ghostSprites: Phaser.GameObjects.Image[]
  ): void {
    sim.ghosts.forEach((ghost, i) => {
      const sprite = ghostSprites[i];
      let tag = this.strainTags[i];
      if (!tag) {
        tag = this.scene.add
          .text(0, 0, '', {
            fontFamily: 'Inter, system-ui, sans-serif',
            fontSize: '11px',
            fontStyle: '900',
            color: '#0b0719',
            padding: { x: 5, y: 2 },
          })
          .setOrigin(0.5, 1)
          .setDepth(41)
          .setResolution(2);
        this.strainTags[i] = tag;
      }
      const look =
        ghost.alive && ghost.strain !== 'none'
          ? STRAIN_LOOK[ghost.strain]
          : null;
      if (!sprite) return;
      if (!look) {
        tag.setVisible(false);
        if (ghost.alive) sprite.clearTint();
        return;
      }
      sprite.setTint(look.tint);
      const gripped = sim.lastEcho?.grips.some((g) => g.ghost === i) ?? false;
      const nextText = gripped ? 'HELD' : look.tag;
      const nextBg = `#${look.tint.toString(16).padStart(6, '0')}`;
      tag.setVisible(true);
      if (tag.text !== nextText) tag.setText(nextText);
      if (tag.style.backgroundColor !== nextBg) tag.setBackgroundColor(nextBg);
      tag
        .setPosition(ghost.x + ACTOR_WIDTH / 2, ghost.y - 30)
        .setScale(this.labelScale());
      if (ghost.lampTicks > 0) {
        this.front.lineStyle(2, 0xfff1c9, 0.9);
        this.front.beginPath();
        this.front.arc(
          ghost.x + ACTOR_WIDTH / 2,
          ghost.y + ACTOR_HEIGHT / 2,
          26,
          -Math.PI / 2,
          -Math.PI / 2 + (Math.PI * 2 * ghost.lampTicks) / 30,
          false
        );
        this.front.strokePath();
      }
    });
  }

  private drawCounterfeits(
    le: LastEchoState,
    drawActor: DrawActor,
    sim: SimulationState
  ): void {
    le.counterfeits.forEach((cf, i) => {
      let sprite = this.counterfeitSprites[i];
      if (!sprite) {
        sprite = this.scene.add
          .image(0, 0, 'char-hooded-runner-idle-0')
          .setOrigin(0.5, 1)
          .setDisplaySize(64, 64)
          .setDepth(15.5);
        this.counterfeitSprites[i] = sprite;
      }
      if (!cf.alive) {
        sprite.setVisible(false);
        return;
      }
      drawActor(sprite, cf, sim.player.skinId);
      sprite
        .setVisible(true)
        .setTint(0x2b1747)
        .setTintMode(Phaser.TintModes.FILL)
        .setAlpha(0.82 + 0.1 * Math.sin(this.clock * 12 + i));
      this.front.fillStyle(CRIMSON, 0.9);
      this.front.fillCircle(
        cf.x + ACTOR_WIDTH / 2 + cf.facing * 5,
        cf.y + 6,
        1.8
      );
    });
  }

  private drawShade(
    le: LastEchoState,
    drawActor: DrawActor,
    sim: SimulationState
  ): void {
    const shade = le.shade;
    if (!shade) return;
    if (!this.shadeSprite) {
      this.shadeSprite = this.scene.add
        .image(0, 0, 'char-hooded-runner-idle-0')
        .setOrigin(0.5, 1)
        .setDisplaySize(64, 64)
        .setDepth(19);
    }
    const sprite = this.shadeSprite;
    if (!shade.alive) {
      sprite.setVisible(false);
      return;
    }
    drawActor(sprite, shade, sim.player.skinId);
    sprite
      .setVisible(true)
      .setTint(0x14081f)
      .setTintMode(Phaser.TintModes.FILL)
      .setAlpha(0.9);
    if (Math.random() < 0.4) {
      this.sparks.push({
        x: shade.x + Math.random() * ACTOR_WIDTH,
        y: shade.y + Math.random() * ACTOR_HEIGHT,
        vx: (Math.random() - 0.5) * 10,
        vy: -18,
        age: 0,
        life: 0.6,
        size: 1.6,
        color: CRIMSON,
      });
    }
  }

  private drawShots(sim: SimulationState): void {
    const live = new Set<number>();
    for (const shot of sim.shots) {
      live.add(shot.id);
      let img = this.shotSprites.get(shot.id);
      if (!img && this.scene.textures.exists('art-arrow')) {
        img = this.scene.add
          .image(shot.x, shot.y, 'art-arrow')
          .setOrigin(1, 0.5)
          .setDepth(21);
        img.setScale(ARROW_WIDTH / Math.max(1, img.width));
        if (shot.kind === 'resonance') img.setTint(0xd9b3ff);
        this.shotSprites.set(shot.id, img);
      }
      if (img) {
        img
          .setPosition(shot.x, shot.y)
          .setRotation(Math.atan2(shot.vy, shot.vx));
      }
      this.drawArrowGlow(shot.x, shot.y, shot.kind);
    }
    for (const [id, img] of this.shotSprites) {
      if (!live.has(id)) {
        img.destroy();
        this.shotSprites.delete(id);
      }
    }
  }

  private drawArrowGlow(x: number, y: number, kind: ArrowKind): void {
    const color = kind === 'resonance' ? VIOLET : GOLD;
    this.front.fillStyle(color, 0.35);
    this.front.fillCircle(x, y, kind === 'resonance' ? 9 : 5);
  }

  private drawWaves(dtSec: number): void {
    const g = this.front;
    for (let i = this.waves.length - 1; i >= 0; i -= 1) {
      const w = this.waves[i]!;
      w.age += dtSec;
      const t = w.age / w.life;
      if (t >= 1) {
        this.waves.splice(i, 1);
        continue;
      }
      g.lineStyle(4 * (1 - t) + 1, w.color, 0.8 * (1 - t));
      g.strokeCircle(w.x, w.y, 10 + t * w.radius);
    }
  }

  private drawSparks(dtSec: number): void {
    const g = this.front;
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

  /** A tag over a clone (idx ≥ 0) or you (idx -1) that floats away. */
  private floatLabel(
    text: string,
    sim: SimulationState,
    idx: number,
    color: string
  ): void {
    const actor = idx >= 0 ? sim.ghosts[idx] : sim.player;
    if (!actor) return;
    this.floatLabelAt(text, actor.x + ACTOR_WIDTH / 2, actor.y - 12, color);
  }

  /** A tag at a world point that floats away. */
  private floatLabelAt(
    text: string,
    x: number,
    y: number,
    color: string
  ): void {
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
      y: label.y - 30,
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
    for (const img of this.shotSprites.values()) img.destroy();
    this.shotSprites.clear();
    for (const t of this.strainTags) t.destroy();
    for (const s of this.counterfeitSprites) s.destroy();
    this.shadeSprite?.destroy();
    this.under.destroy();
    this.back.destroy();
    this.front.destroy();
    this.sea.destroy();
    this.hourglass?.destroy();
    this.graspHand?.destroy();
    for (const h of this.palmHands) h?.destroy();
    this.wheel?.destroy();
    this.lash?.destroy();
    this.coreFigure?.destroy();
    this.coreOrb?.destroy();
  }
}
