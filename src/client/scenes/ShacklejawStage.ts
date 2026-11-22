import * as Phaser from 'phaser';
import type { Loadout } from '../../shared/api';
import type { HoundPower } from '../../shared/bosses';
import { shackleChains } from '../../shared/chain';
import type { LevelDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
import {
  SHACKLEJAW_COLLAR,
  shacklejawBox,
  shacklejawCollar,
  shacklejawCollarExposed,
  shacklejawGnawTicks,
  shacklejawGrowl,
  shacklejawLatch,
  shacklejawLatchOpen,
  shacklejawPhase,
  shacklejawPower,
  shacklejawRim,
  shacklejawUnguardedTicks,
  type ShacklejawPhaseDef,
  type ShacklejawState,
} from '../../shared/shacklejaw';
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
  /** Hard-edged steam puffs grow and fade; sparks fall. */
  puff?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

/** A bite: an orange crescent with tooth marks where it closed. */
type Bite = { x: number; y: number; dir: number; age: number };

const SHEET = 'shacklejaw';
/**
 * Cells of its 4×4 sheet (it faces right; not the standard order): 0 rears
 * on the chain, 1–2 strain against it, 3 stands tethered, 4–7 growl, 8
 * howls, 9 and 13 charge, 10 is dazed, 11, 12 and 15 stand.
 */
const FRAME = {
  rear: 0,
  strainA: 1,
  strainB: 2,
  tethered: 3,
  crouch: 4,
  growlA: 6,
  growlB: 7,
  howl: 8,
  chargeA: 9,
  dazed: 10,
  stand: 11,
  hunch: 12,
  chargeB: 13,
  idle: 15,
};
/**
 * Each cell's torso centre, source px ahead of the cutter's anchor (the
 * centroid of its feet): drawn this far back, the body stays put from
 * frame to frame (a lunge's hind legs drag the feet centroid back).
 */
const TORSO_DX = [
  56, 108, 87, 52, 40, 51, 37, 38, 57, 97, 130, 57, 66, 85, 89, 66,
];
const ENTRANCE: Array<[number, number]> = [
  [FRAME.hunch, 0.5],
  [FRAME.howl, 0.9],
  [FRAME.idle, 0.6],
];
const HOWL_AT_SEC = 0.5;
const DEFEAT_HOWL_SEC = 0.5;
const DEFEAT_FADE_SEC = 0.9;
const LEAP_SEC = 0.18;
/** The centre grate it rises from (P3), world px. */
const GRATE_W = 80;

const FURNACE = 0xff6a1a;
const FURNACE_CORE = 0xffc27a;
const BRASS = 0xe3b85a;
const BRASS_DARK = 0x7a5a22;
const IRON = 0x3b384c;
const IRON_DARK = 0x1f1d2b;
const IRON_LIGHT = 0x5e5a72;
const STEAM = 0xd7d4e2;
const CYAN = 0x38e0ff;
const GOLD = 0xffd166;
const WHITE = 0xffffff;
const WOOD = 0xa86b3a;

/**
 * Stage 41's boss on stage: Shacklejaw asleep in its kennel line, growling
 * (a dashed furnace line ahead, its collar ring pulsing cyan), charging
 * (sparks, steam), smashing crates, dazed, straining on a chain (it shakes;
 * its latch hasp hangs open in a gold rim), pinned between two (rearing),
 * staggered, leaping clear of a crusher, its escape ring filling while it
 * gnaws, bites, the centre grate it rises from (P3) and its defeat.
 * Presentation only: `shacklejaw.ts` decides.
 */
export class ShacklejawStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: HoundPower | null;
  private frame = -1;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private howled = false;
  private tauntT = 0;
  private hitT = 0;
  private flashT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private leapT = -1;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private bites: Bite[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  /** The run's loadout (relics stretch stagger and tether timers). */
  private loadout: Loadout | undefined;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = shacklejawPower(level);
    this.back = scene.add.graphics().setDepth(8.4);
    this.fx = scene.add.graphics().setDepth(15.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);

    const meta = bossFrameMeta[SHEET] ?? null;
    if (!meta || !scene.textures.exists(`boss-${SHEET}-f0`)) return;
    this.meta = meta;
    // Its cells hold a ~430 px figure: 110 world px is ≈ 0.26× (≤ 0.5×).
    this.scale = (level.boss?.height ?? 110) / Math.max(1, meta.figureHeight);
    const g = this.glowOrigin(meta);
    this.glow = scene.add
      .image(0, 0, `boss-${SHEET}-g0`)
      .setOrigin(g.x, g.y)
      .setScale(g.scale)
      .setDepth(8.5)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.sprite = scene.add
      .image(0, 0, `boss-${SHEET}-f0`)
      .setOrigin(0.5, meta.baseline / meta.height)
      .setScale(this.scale)
      .setDepth(9);
  }

  private glowOrigin(meta: BossFrameMeta): {
    x: number;
    y: number;
    scale: number;
  } {
    const smallW = Math.ceil(meta.width / meta.glowScale);
    const smallH = Math.ceil(meta.height / meta.glowScale);
    const glowW = smallW + meta.glowPad * 2;
    const glowH = smallH + meta.glowPad * 2;
    return {
      x: (meta.glowPad + smallW / 2) / glowW,
      y: (meta.glowPad + meta.baseline / meta.glowScale) / glowH,
      scale: this.scale * (meta.width / smallW),
    };
  }

  private showFrame(index: number): void {
    if (!this.sprite || index === this.frame) return;
    const key = `boss-${SHEET}-f${index}`;
    if (!this.scene.textures.exists(key)) return;
    this.frame = index;
    this.sprite.setTexture(key);
    this.glow?.setTexture(`boss-${SHEET}-g${index}`);
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  public awaitEntrance(): void {
    this.awaitingEntrance = true;
  }

  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  /** It lifts its head and howls under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
    this.howled = false;
  }

  /** You died: it howls over you. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.1;
    soundManager.playHoundGrowl();
  }

  public phaseBroken(): void {
    this.brokenT = 0;
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b] = ev.split(':');
    const sj = sim.shacklejaw;
    const power = this.power;
    if (!sj || !power) return;
    const collar = shacklejawCollar(sj, power);
    const latch = shacklejawLatch(sj, power);
    switch (kind) {
      case 'shacklejaw-growl':
        soundManager.playHoundGrowl();
        this.puffs(sj, power, 4);
        break;
      case 'shacklejaw-charge':
        soundManager.playBossRoar();
        this.puffs(sj, power, 6);
        break;
      case 'shacklejaw-smash': {
        const crate = this.level.crates.find((c) => c.id === a);
        soundManager.playCrumbleFall();
        this.scene.cameras.main.shake(260, 0.008);
        if (crate) {
          const cx = crate.x + crate.size / 2;
          const cy = crate.y + crate.size / 2;
          this.burst(cx, cy, 26, WOOD, 260);
          this.burst(cx, cy, 8, IRON_LIGHT, 200);
          this.floatLabel('SMASHED', cx, crate.y - 16, '#ffd8a8');
        }
        break;
      }
      case 'shacklejaw-impact':
        soundManager.playBossHit();
        this.scene.cameras.main.shake(220, 0.006);
        this.burst(Number(a), sj.feet - 40, 12, FURNACE_CORE, 160);
        break;
      case 'shacklejaw-strain':
        soundManager.playClockTick();
        this.floatLabel('STRAINING', collar.x, collar.y - 34, '#ffd166');
        this.rings.push({ ...latch, age: 0, color: GOLD, radius: 60 });
        break;
      case 'shacklejaw-pinned':
        soundManager.playBossRoar();
        this.floatLabel('PINNED', collar.x, collar.y - 70, '#ffd166');
        this.rings.push({ ...latch, age: 0, color: GOLD, radius: 90 });
        break;
      case 'shacklejaw-stagger':
        this.hitT = 0.45;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(240, 0.006);
        this.rings.push({ ...latch, age: 0, color: WHITE, radius: 130 });
        this.burst(latch.x, latch.y, 24, GOLD, 200);
        this.floatLabel(
          `STAGGER — SEAL ${b ?? ''}`,
          latch.x,
          latch.y - 90,
          '#ffd166'
        );
        break;
      case 'shacklejaw-snap': {
        this.flashT = a === 'rim' ? 0.25 : 0.12;
        soundManager.playArrowSnap();
        const say: Record<string, string> = {
          rim: 'WHITE RIM',
          closed: 'HASP SHUT',
          staggered: 'DOWN',
        };
        const text = a ? say[a] : undefined;
        if (text) this.floatLabel(text, latch.x, latch.y - 36, '#ffffff');
        break;
      }
      case 'shacklejaw-takedown':
        this.hitT = 0.6;
        soundManager.playBossHit();
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(420, 0.011);
        this.rings.push({
          x: sj.x,
          y: sj.feet - 40,
          age: 0,
          color: WHITE,
          radius: 240,
        });
        this.burst(sj.x, sj.feet - 30, 40, IRON_LIGHT, 280);
        this.burst(sj.x, sj.feet - 30, 14, FURNACE, 200);
        this.floatLabel('TAKEDOWN — 2 SEALS', sj.x, sj.feet - 130, '#ffd166');
        break;
      case 'shacklejaw-leap':
        soundManager.playHoundLeap();
        this.leapT = 0;
        break;
      case 'shacklejaw-gnawed':
        soundManager.playRopeSnap();
        this.burst(collar.x, collar.y, 10, FURNACE_CORE, 140);
        this.floatLabel('GNAWED FREE', collar.x, collar.y - 40, '#ff9a5a');
        break;
      case 'shacklejaw-unguarded': {
        soundManager.playRopeSnap();
        this.burst(collar.x, collar.y, 10, FURNACE_CORE, 140);
        this.floatLabel(
          'NOBODY AT THE KNOT — BITTEN THROUGH',
          collar.x,
          collar.y - 46,
          '#ff9a5a'
        );
        break;
      }
      case 'shacklejaw-tore':
        this.floatLabel(
          'TORN AWAY — TIE IT',
          collar.x,
          collar.y - 40,
          '#ff9a5a'
        );
        break;
      case 'shacklejaw-emerge':
        soundManager.playHoundGrowl();
        this.scene.cameras.main.shake(300, 0.004);
        break;
      case 'clone-shot':
        if (b === 'shacklejaw') {
          const g = sim.ghosts[Number(a)];
          if (g) this.bite(g.x + ACTOR_WIDTH / 2, g.y + ACTOR_HEIGHT / 2, sj);
        }
        break;
      case 'player-died':
        if (a === 'shacklejaw') {
          const p = sim.player;
          this.bite(p.x + ACTOR_WIDTH / 2, p.y + ACTOR_HEIGHT / 2, sj);
        }
        break;
      case 'shacklejaw-defeated':
        this.defeatT = 0;
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.shake(460, 0.009);
        this.rings.push({ ...collar, age: 0, color: GOLD, radius: 300 });
        this.burst(collar.x, collar.y, 20, BRASS, 220);
        this.floatLabel(
          'Shacklejaw — off the leash.',
          sj.x,
          sj.feet - 140,
          '#ffd166'
        );
        break;
      case 'phase-cleared':
        this.brokenT = 0;
        break;
      default:
        break;
    }
  }

  // ── Per frame ──────────────────────────────────────────────────────────

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.loadout = sim.loadout;
    this.clock += dtSec;
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.hitT = Math.max(0, this.hitT - dtSec);
    this.flashT = Math.max(0, this.flashT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    if (this.leapT >= 0) {
      this.leapT += dtSec;
      if (this.leapT >= LEAP_SEC) this.leapT = -1;
    }
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const sj = sim.shacklejaw;
    const power = this.power;
    const def = sj ? shacklejawPhase(this.level, sj.phase) : null;
    if (!sj || !power || !def) return;

    if (def.emerge) this.drawGrate(sim, sj, def);
    const live = sim.status === 'running' && !sj.defeated && !sj.broken;
    if (live) this.drawGrowl(sim, sj, power);
    this.drawHound(sim, sj, power);
    if (live && this.defeatT < 0 && sj.mode !== 'hidden') {
      this.drawCollar(sim, sj, def, power);
      this.drawEscape(sj, def, power);
      this.drawKnots(sim, def, power);
    }
    if (this.defeatT >= 0) this.drawCollapse(sj, power, dtSec);

    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xffe2c4, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawBites(dtSec);
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  // ── The hound ──────────────────────────────────────────────────────────

  private pickFrame(sim: SimulationState, sj: ShacklejawState): number {
    if (this.defeatT >= 0) return FRAME.howl;
    if (this.entranceT >= 0) {
      if (!this.howled && this.entranceT >= HOWL_AT_SEC) this.onHowl(sim);
      let left = this.entranceT;
      for (const [frame, sec] of ENTRANCE) {
        if (left < sec) return frame;
        left -= sec;
      }
      this.entranceT = -1;
    }
    const t = sim.tick;
    const flip = (a: number, b: number, every: number): number =>
      Math.floor(t / every) % 2 === 0 ? a : b;
    if (sj.mode === 'stagger') {
      return t - sj.staggerAt < 10 || this.hitT > 0 ? FRAME.dazed : FRAME.hunch;
    }
    if (this.tauntT > 0) return FRAME.howl;
    switch (sj.mode) {
      case 'hidden':
      case 'emerge':
        return FRAME.crouch;
      case 'sleep':
        return flip(FRAME.hunch, FRAME.idle, 48);
      case 'growl':
        return sj.tethered
          ? flip(FRAME.growlA, FRAME.growlB, 6)
          : flip(FRAME.hunch, FRAME.stand, 6);
      case 'charge':
        return flip(FRAME.chargeA, FRAME.chargeB, 5);
      case 'strain':
        return flip(FRAME.strainA, FRAME.strainB, 10);
      case 'pinned':
        return FRAME.rear;
      case 'dazed':
        return FRAME.dazed;
      case 'recover':
        return sj.tethered
          ? FRAME.tethered
          : flip(FRAME.stand, FRAME.hunch, 30);
      default:
        return FRAME.idle;
    }
  }

  private drawHound(
    sim: SimulationState,
    sj: ShacklejawState,
    power: HoundPower
  ): void {
    const def = shacklejawPhase(this.level, sj.phase);
    const t = sim.tick;
    const faceLeft = sj.facing < 0;
    const hidden = sj.mode === 'hidden' || this.awaitingEntrance;
    // Rising from the grate: it comes up through the floor line.
    let sink = 0;
    if (sj.mode === 'hidden') sink = power.figureH;
    else if (sj.mode === 'emerge' && def?.emerge) {
      const span = Math.max(1, def.emerge.to - def.emerge.from + 1);
      sink = power.figureH * (1 - (t - def.emerge.from) / span);
    }
    let x = sj.x;
    let lift = 0;
    if (this.leapT >= 0) {
      const k = this.leapT / LEAP_SEC;
      x = sj.hopFromX + (sj.x - sj.hopFromX) * k;
      lift = Math.sin(k * Math.PI) * 40;
    }
    const shake =
      sj.mode === 'strain'
        ? Math.sin(this.clock * 60) * 2
        : this.hitT > 0
          ? Math.sin(this.clock * 70) * 4 * (this.hitT / 0.6)
          : sj.mode === 'growl'
            ? Math.sin(this.clock * 45) * 1.2
            : 0;
    x += shake;
    const drop = sj.mode === 'stagger' ? 4 : 0;
    const feet = sj.feet + sink + drop - lift;

    if (!hidden && this.defeatT < 0) {
      this.back.fillStyle(0x0b0719, 0.35);
      this.back.fillEllipse(sj.x, sj.feet + 2, power.bodyW * 1.05, 12);
    }
    if (!this.sprite || !this.meta) {
      if (!hidden) this.drawPlaceholder(sj, power, feet);
      return;
    }
    this.showFrame(this.pickFrame(sim, sj));
    const sx = x - sj.facing * (TORSO_DX[this.frame] ?? 60) * this.scale;
    this.sprite.setPosition(sx, feet).setFlipX(faceLeft);
    this.glow?.setPosition(sx, feet).setFlipX(faceLeft);
    // Below the floor line nothing shows (the grate rise).
    if (sink > 0.5) {
      const keep = Math.max(0, this.meta.baseline - sink / this.scale);
      this.sprite.setCrop(0, 0, this.meta.width, keep);
    } else {
      this.sprite.setCrop();
    }
    let alpha = 1;
    if (hidden) alpha = 0;
    else if (this.entranceT >= 0) alpha = Math.min(1, this.entranceT / 0.3);
    else if (this.defeatT >= 0) {
      alpha = Math.max(
        0,
        1 - (this.defeatT - DEFEAT_HOWL_SEC) / DEFEAT_FADE_SEC
      );
    }
    this.sprite.setAlpha(alpha);
    const growl = shacklejawGrowl(sj, power, t);
    const color =
      sj.mode === 'stagger'
        ? WHITE
        : this.hitT > 0 || sj.mode === 'charge'
          ? FURNACE
          : growl
            ? FURNACE
            : sj.mode === 'strain' || sj.mode === 'pinned'
              ? GOLD
              : IRON_LIGHT;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    this.glow
      ?.setTint(color)
      .setAlpha(
        sink > 0.5
          ? 0
          : alpha * (growl ? 0.25 + 0.45 * growl.progress : 0.12 + 0.12 * pulse)
      );
    // Charging: sparks off its claws and steam from its spine.
    if (sj.mode === 'charge' && Math.random() < 0.7) {
      this.sparks.push({
        x: sj.x - sj.facing * 30,
        y: sj.feet - 2,
        vx: -sj.facing * (60 + Math.random() * 80),
        vy: -40 - Math.random() * 60,
        age: 0,
        life: 0.3 + Math.random() * 0.3,
        size: 1.2 + Math.random() * 1.4,
        color: Math.random() < 0.5 ? FURNACE_CORE : GOLD,
      });
    }
    if (
      (sj.mode === 'charge' || sj.mode === 'strain') &&
      Math.random() < 0.25
    ) {
      this.puffs(sj, power, 1);
    }
  }

  /** Without its sheet: an iron wedge with a brass collar (never in normal play). */
  private drawPlaceholder(
    sj: ShacklejawState,
    power: HoundPower,
    feet: number
  ): void {
    const g = this.back;
    const box = shacklejawBox({ ...sj, feet }, power);
    g.fillStyle(IRON, 0.95);
    g.fillRect(box.x, box.y, box.w, box.h);
    g.fillStyle(IRON_DARK, 1);
    g.fillTriangle(
      sj.x + sj.facing * 60,
      feet - 70,
      sj.x + sj.facing * 75,
      feet - 30,
      sj.x + sj.facing * 40,
      feet - 30
    );
  }

  /** The collar ring (cyan pulse while it takes a hook) and the throat latch. */
  private drawCollar(
    sim: SimulationState,
    sj: ShacklejawState,
    def: ShacklejawPhaseDef,
    power: HoundPower
  ): void {
    const g = this.fx;
    const t = sim.tick;
    const ring = shacklejawCollar(sj, power);
    const latch = shacklejawLatch(sj, power);
    g.lineStyle(3, BRASS, 1);
    g.strokeCircle(ring.x, ring.y, 6);
    g.lineStyle(1, BRASS_DARK, 1);
    g.strokeCircle(ring.x, ring.y, 3.5);
    if (shacklejawCollarExposed(sj)) {
      const p = 0.5 + 0.5 * Math.sin(this.clock * 8);
      g.lineStyle(2, CYAN, 0.45 + 0.45 * p);
      g.strokeCircle(ring.x, ring.y, 10 + 3 * p);
      this.light.fillStyle(CYAN, 0.12 + 0.12 * p);
      this.light.fillCircle(ring.x, ring.y, 14);
    }
    // The hasp at its throat: shut, hanging open (gold), or a white rim.
    const open = shacklejawLatchOpen(sj, def);
    const rim = shacklejawRim(sj, power, t, this.loadout);
    g.fillStyle(open ? BRASS : BRASS_DARK, 1);
    if (open) {
      g.fillRect(latch.x - 3, latch.y - 1, 6, 9);
      g.fillStyle(IRON_DARK, 1);
      g.fillRect(latch.x - 1, latch.y + 2, 2, 4);
    } else {
      g.fillRect(latch.x - 4, latch.y - 4, 8, 6);
    }
    const r = power.latch.radius;
    if (open && rim) {
      g.lineStyle(3, WHITE, 0.7 + 0.25 * Math.sin(this.clock * 12));
      g.strokeCircle(latch.x, latch.y, r - 4);
    } else if (open) {
      const pulse = 0.6 + 0.4 * Math.sin(this.clock * 10);
      g.lineStyle(3, GOLD, pulse);
      g.strokeCircle(latch.x, latch.y, r - 4);
      this.light.fillStyle(GOLD, 0.16 * pulse);
      this.light.fillCircle(latch.x, latch.y, r + 4);
      // Its level: a faint gold line at latch height, out ahead of it.
      g.lineStyle(1, GOLD, 0.25 * pulse);
      g.lineBetween(latch.x, latch.y, latch.x + sj.facing * 240, latch.y);
    } else if (rim) {
      g.lineStyle(2, WHITE, 0.5);
      g.strokeCircle(latch.x, latch.y, r - 6);
    }
    if (this.flashT > 0) {
      this.front.fillStyle(WHITE, 0.6 * (this.flashT / 0.25));
      this.front.fillCircle(latch.x, latch.y, 10);
    }
  }

  /** Its escape timer: an orange ring that fills while it gnaws a tied chain. */
  private drawEscape(
    sj: ShacklejawState,
    def: ShacklejawPhaseDef,
    power: HoundPower
  ): void {
    if (!sj.tethered) return;
    const total = shacklejawGnawTicks(def, power, this.loadout);
    const done = Math.min(1, sj.gnaw / Math.max(1, total));
    const c = { x: sj.x, y: sj.feet - power.figureH - 16 };
    const g = this.front;
    g.lineStyle(4, IRON_DARK, 0.75);
    g.strokeCircle(c.x, c.y, 11);
    if (done > 0) {
      g.lineStyle(4, FURNACE, 0.95);
      g.beginPath();
      g.arc(c.x, c.y, 11, -Math.PI / 2, -Math.PI / 2 + done * Math.PI * 2);
      g.strokePath();
    }
    // A gear-tooth tick at the top: it gnaws while this fills.
    g.fillStyle(sj.mode === 'strain' ? GOLD : FURNACE_CORE, 1);
    g.fillCircle(c.x, c.y - 11, 2);
  }

  /** A knot nobody guards: a red ring at the ring runs down to the bite. */
  private drawKnots(
    sim: SimulationState,
    def: ShacklejawPhaseDef,
    power: HoundPower
  ): void {
    const total = Math.max(1, shacklejawUnguardedTicks(def, power));
    const g = this.front;
    for (const c of shackleChains(sim, SHACKLEJAW_COLLAR)) {
      if (c.phase !== 'tied' || !c.tie || c.chewTicks <= 0) continue;
      const left = Math.max(0, 1 - c.chewTicks / total);
      const blink = 0.6 + 0.4 * Math.sin(this.clock * 18);
      g.lineStyle(3, 0xff3048, 0.9 * blink);
      g.beginPath();
      g.arc(
        c.tie.x,
        c.tie.y,
        13,
        -Math.PI / 2,
        -Math.PI / 2 + left * Math.PI * 2
      );
      g.strokePath();
    }
  }

  /** P1–P2's growl: a dashed furnace line ahead along the floor. */
  private drawGrowl(
    sim: SimulationState,
    sj: ShacklejawState,
    power: HoundPower
  ): void {
    const growl = shacklejawGrowl(sj, power, sim.tick);
    if (!growl) return;
    const from = sj.x + sj.facing * (power.bodyW / 2);
    const len = power.chargeMaxPx * (0.4 + 0.6 * growl.progress);
    const y = sj.feet - 3;
    const dashes = 24;
    this.fx.lineStyle(3, FURNACE, 0.3 + 0.5 * growl.progress);
    for (let k = 0; k < dashes; k += 2) {
      const a = from + (sj.facing * (len * k)) / dashes;
      const b = from + (sj.facing * (len * (k + 1))) / dashes;
      this.fx.lineBetween(a, y, b, y);
    }
    if (Math.random() < 0.3) this.puffs(sj, power, 1);
  }

  /** P3: the centre grate it rises from (open, glowing, while it climbs). */
  private drawGrate(
    sim: SimulationState,
    sj: ShacklejawState,
    def: ShacklejawPhaseDef
  ): void {
    const x = def.start.x - GRATE_W / 2;
    const y = def.start.y;
    const g = this.back;
    const open = sj.mode === 'hidden' || sj.mode === 'emerge';
    const hot = def.emerge
      ? Math.max(0, 1 - Math.abs(sim.tick - def.emerge.from) / 90)
      : 0;
    g.fillStyle(IRON_DARK, 1);
    g.fillRect(x, y - 3, GRATE_W, 6);
    if (open && hot > 0) {
      this.light.fillStyle(FURNACE, 0.25 * hot);
      this.light.fillRect(x + 4, y - 5, GRATE_W - 8, 8);
    }
    g.fillStyle(IRON_LIGHT, 1);
    for (let k = 0; k <= 7; k += 1) {
      const bx = x + 4 + k * ((GRATE_W - 8) / 7);
      const bent = open && sj.mode === 'emerge' ? (k % 2 ? 2 : -2) : 0;
      g.fillRect(bx - 1, y - 3 + bent, 2, 6);
    }
    if (sj.mode === 'emerge' && Math.random() < 0.5) {
      this.sparks.push({
        x: x + Math.random() * GRATE_W,
        y: y - 4,
        vx: (Math.random() - 0.5) * 30,
        vy: -50 - Math.random() * 50,
        age: 0,
        life: 0.6 + Math.random() * 0.4,
        size: 3 + Math.random() * 3,
        color: STEAM,
        puff: true,
      });
    }
  }

  private drawCollapse(
    sj: ShacklejawState,
    power: HoundPower,
    dtSec: number
  ): void {
    // Plates, gears and springs sliding off; the split collar drops.
    const rate = this.defeatT < DEFEAT_HOWL_SEC + DEFEAT_FADE_SEC ? 60 : 6;
    if (Math.random() < dtSec * rate) {
      this.sparks.push({
        x: sj.x + (Math.random() - 0.5) * power.bodyW,
        y: sj.feet - Math.random() * power.figureH,
        vx: (Math.random() - 0.5) * 120,
        vy: -60 - Math.random() * 80,
        age: 0,
        life: 0.7 + Math.random() * 0.6,
        size: 2 + Math.random() * 2.5,
        color: Math.random() < 0.6 ? IRON_LIGHT : BRASS,
      });
    }
    if (this.defeatT > DEFEAT_HOWL_SEC) {
      const ring = shacklejawCollar(sj, power);
      const fall = Math.min(1, (this.defeatT - DEFEAT_HOWL_SEC) / 0.5);
      const y = ring.y + (sj.feet - 4 - ring.y) * fall * fall;
      this.fx.lineStyle(3, BRASS, 1);
      this.fx.strokeCircle(ring.x, y, 6);
      this.fx.lineStyle(4, IRON_LIGHT, 1);
      this.fx.beginPath();
      this.fx.arc(ring.x, y + 8, 14, Math.PI * 1.1, Math.PI * 1.9);
      this.fx.strokePath();
    }
  }

  private onHowl(sim: SimulationState): void {
    this.howled = true;
    soundManager.playBossRoar();
    this.scene.cameras.main.shake(320, 0.005);
    const sj = sim.shacklejaw;
    if (!sj || !this.power) return;
    this.puffs(sj, this.power, 8);
  }

  // ── Effects ────────────────────────────────────────────────────────────

  /** Hard-edged steam puffs from its three spine vents. */
  private puffs(sj: ShacklejawState, power: HoundPower, n: number): void {
    for (let i = 0; i < n; i += 1) {
      const vent = (i % 3) - 1;
      this.sparks.push({
        x: sj.x - sj.facing * 10 + vent * 18,
        y: sj.feet - power.figureH + 6,
        vx: -sj.facing * (10 + Math.random() * 20),
        vy: -30 - Math.random() * 30,
        age: 0,
        life: 0.5 + Math.random() * 0.3,
        size: 3 + Math.random() * 2,
        color: STEAM,
        puff: true,
      });
    }
  }

  private bite(x: number, y: number, sj: ShacklejawState): void {
    soundManager.playCloneShot();
    this.bites.push({ x, y, dir: sj.facing, age: 0 });
  }

  private drawBites(dtSec: number): void {
    const g = this.front;
    for (let i = this.bites.length - 1; i >= 0; i -= 1) {
      const b = this.bites[i]!;
      b.age += dtSec;
      const k = b.age / 0.35;
      if (k >= 1) {
        this.bites.splice(i, 1);
        continue;
      }
      const r = 16 + 6 * k;
      g.lineStyle(5 * (1 - k) + 1, FURNACE, 0.9 * (1 - k));
      g.beginPath();
      g.arc(b.x, b.y, r, -Math.PI * 0.75, -Math.PI * 0.25);
      g.strokePath();
      g.beginPath();
      g.arc(b.x, b.y, r, Math.PI * 0.25, Math.PI * 0.75);
      g.strokePath();
      g.fillStyle(WHITE, 0.9 * (1 - k));
      for (let tth = 0; tth < 3; tth += 1) {
        const a = -Math.PI * 0.65 + tth * Math.PI * 0.15;
        g.fillTriangle(
          b.x + Math.cos(a) * r,
          b.y + Math.sin(a) * r,
          b.x + Math.cos(a + 0.08) * (r - 6),
          b.y + Math.sin(a + 0.08) * (r - 6),
          b.x + Math.cos(a + 0.16) * r,
          b.y + Math.sin(a + 0.16) * r
        );
      }
    }
  }

  private drawRings(dtSec: number): void {
    const g = this.front;
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += dtSec;
      const t = r.age / 0.7;
      if (t >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      g.lineStyle(5 * (1 - t) + 1, r.color, 0.8 * (1 - t));
      g.strokeCircle(r.x, r.y, 14 + t * r.radius);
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
      const k = s.age / s.life;
      if (s.puff) {
        s.vy *= 0.96;
        this.fx.fillStyle(s.color, 0.75 * (1 - k));
        this.fx.fillCircle(s.x, s.y, s.size * (1 + k));
      } else {
        s.vy += 300 * dtSec;
        this.light.fillStyle(s.color, 0.85 * (1 - k));
        this.light.fillCircle(s.x, s.y, s.size);
      }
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
        size: 1.4 + Math.random() * 2,
        color: i % 3 === 0 ? WHITE : color,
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
    this.sprite?.destroy();
    this.glow?.destroy();
  }
}
