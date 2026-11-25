import * as Phaser from 'phaser';
import type { WorldRewindPower } from '../../shared/bosses';
import type { LevelDef, Point } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import {
  SPEAR_LENGTH,
  WRAITH_HEIGHT,
  WRAITH_HEM_BELOW,
  WRAITH_SHACKLE,
  exposureAt,
  rewindPhaseAt,
  spearTelegraph,
  upcomingRewindFrame,
  wraithHourglass,
  wraithNearestActor,
  wraithPhase,
  wraithPower,
  wraithRim,
  wraithShutterOpen,
  wraithSpearOrigin,
  wraithStaggered,
  type RewindFrame,
  type WraithPhaseDef,
  type WraithSpear,
  type WraithState,
} from '../../shared/wraith';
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
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

/** A reversed streak left where something was unmade (fades out). */
type Streak = { x: number; y: number; w: number; age: number };

const SHEET = 'rewind-wraith';
/** Frames on the standard 16-frame boss sheet. */
const FRAME = {
  idle: [0, 1, 2],
  afterimage: 3,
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
const ENTRANCE: Array<[number, number]> = [
  [FRAME.emerge, 0.4],
  [FRAME.rise, 0.45],
  [FRAME.roar, 0.85],
  [FRAME.taunt, 0.6],
];
const ROAR_AT_SEC = 0.85;
const IDLE_FRAME_SEC = 0.26;
const DEFEAT_COLLAPSE_SEC = 0.6;
const DEFEAT_DISINTEGRATE_SEC = 0.85;
const DEFEAT_FADE_SEC = 0.5;

const CYAN = 0x38e0ff;
const CYAN_LIGHT = 0x9ff3ff;
const VIOLET = 0x8e7fd0;
const BRASS = 0xb8893a;
const BRASS_LIGHT = 0xe3b85a;
const SAND = 0xffd166;
const WHITE = 0xffffff;
const CRIMSON = 0xff2a55;
const OUTLINE = 0x14102a;

/**
 * Stage 30's boss on stage: the Rewind Wraith hovering (P1/P3), drifting
 * and sinking onto the roof when staggered (P2), its chest clasp (open with
 * a gold rim while exposed, a white rim after a stagger, P3's iris shutter),
 * the rewind's telegraph (a reversed clock on its mask and cyan streaks on
 * every object the rewind will change), the rewind itself (a cyan wash,
 * "unmade" arrows), the Hand-Spear (the glowing minute hand, the aim line,
 * the spear in flight and stuck in wood), staggers, the coordinated strike
 * and its unwinding, and the exit portal on defeat. The spear, the open
 * clasp and the shutter are drawn here (no supplementary sheet yet).
 * Presentation only: the engine (`wraith.ts`) decides everything.
 */
export class WraithStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly portal: Phaser.GameObjects.Image | null = null;
  private readonly scale: number = 1;
  private readonly power: WorldRewindPower | null;
  private frame = -1;
  private clock = 0;
  private lastTick = -1;
  private awaitingEntrance = false;
  private entranceT = -1;
  private roared = false;
  private tauntT = 0;
  private hitT = 0;
  private throwT = 0;
  private washT = 0;
  private flashT = 0;
  private brokenT = -1;
  private defeatT = -1;
  /** Turned toward whoever is nearest (the sheet faces right). */
  private faceLeft = true;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private streaks: Streak[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = wraithPower(level);
    this.back = scene.add.graphics().setDepth(8.4);
    this.fx = scene.add.graphics().setDepth(15.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);

    // The exit portal stands closed off-stage until it is unwound.
    if (scene.textures.exists('prop-door-unlocked')) {
      this.portal = scene.add
        .image(level.exit.x, level.exit.y + 3, 'prop-door-unlocked')
        .setOrigin(0.5, 1)
        .setDisplaySize(108, 118)
        .setDepth(12)
        .setAlpha(0);
    }

    const meta = bossFrameMeta[SHEET] ?? null;
    if (!meta || !scene.textures.exists(`boss-${SHEET}-f0`)) return;
    this.scale = WRAITH_HEIGHT / Math.max(1, meta.figureHeight);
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

  private phaseDef(sim: SimulationState): WraithPhaseDef | null {
    return wraithPhase(this.level, sim.wraith?.phase ?? 0);
  }

  /** Where the glow canvas (cut at 1/glowScale with padding) lines up. */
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

  /** Its ribbons gather into a body under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
    this.roared = false;
  }

  /** You died: it screams at you. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.1;
    soundManager.playBossLaugh();
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b, c] = ev.split(':');
    const w = sim.wraith;
    const hg = w ? wraithHourglass(this.level, w, sim.tick) : { x: 0, y: 0 };
    switch (kind) {
      case 'wraith-rewind': {
        this.washT = 0.55;
        soundManager.playTimeStop();
        this.scene.cameras.main.shake(200, 0.004);
        this.rings.push({ ...hg, age: 0, color: CYAN, radius: 620 });
        this.burst(hg.x, hg.y, 20, CYAN, 180);
        this.floatLabel('REWIND', hg.x, hg.y - 110, '#9ff3ff');
        break;
      }
      case 'wraith-unmade': {
        const x = Number(a);
        const y = Number(b);
        this.streaks.push({ x, y, w: 60, age: 0 });
        this.burst(x, y, 10, SAND, 80);
        this.floatLabel('UNMADE', x, y - 12, '#9ff3ff');
        break;
      }
      case 'wraith-unstuck': {
        // The step flies back out of the wood.
        const x = Number(a) + (Number(c) < 0 ? 0 : 40);
        this.streaks.push({ x, y: Number(b), w: 70, age: 0 });
        this.burst(x, Number(b), 8, CYAN_LIGHT, 90);
        break;
      }
      case 'wraith-stagger': {
        this.hitT = 0.4;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(220, 0.005);
        this.rings.push({ ...hg, age: 0, color: SAND, radius: 160 });
        this.burst(hg.x, hg.y, 24, SAND, 190);
        this.floatLabel(
          `STAGGER — SEAL ${b ?? ''}`,
          hg.x,
          hg.y - 120,
          '#ffd166'
        );
        break;
      }
      case 'wraith-strike':
        this.hitT = 0.5;
        soundManager.playBossHit();
        this.scene.cameras.main.shake(320, 0.008);
        this.rings.push({ ...hg, age: 0, color: WHITE, radius: 260 });
        this.burst(hg.x, hg.y, 36, SAND, 240);
        this.floatLabel('COORDINATED STRIKE ×2', hg.x, hg.y - 130, '#ffd166');
        break;
      case 'wraith-takedown':
        soundManager.playDrawbridgeSlam();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(360, 0.009);
        this.burst(hg.x, hg.y - 60, 30, BRASS_LIGHT, 220);
        this.floatLabel('TAKEDOWN — 2 SEALS', hg.x, hg.y - 140, '#ffd166');
        break;
      case 'wraith-snap': {
        this.flashT = a === 'rim' ? 0.25 : 0.12;
        this.burst(hg.x, hg.y, 6, WHITE, 90);
        const say: Record<string, string> = {
          rim: 'WHITE RIM',
          shutter: 'SHUTTER SHUT',
          closed: 'CLASP SHUT',
        };
        const text = a ? say[a] : undefined;
        if (text) this.floatLabel(text, hg.x, hg.y - 40, '#ffffff');
        break;
      }
      case 'wraith-spear-lock':
        soundManager.playClockTick();
        break;
      case 'wraith-spear':
        this.throwT = 0.3;
        soundManager.playArrowFire();
        break;
      case 'wraith-spear-snap':
        soundManager.playArrowSnap();
        this.burst(Number(a), Number(b), 10, CYAN, 120);
        break;
      case 'wraith-spear-stuck':
        soundManager.playArrowStick();
        break;
      // Daily 45: the lash marks its target at the snap and strikes it.
      case 'wraith-lash-mark':
        soundManager.playClockTick();
        break;
      case 'wraith-lash': {
        const who = Number(a);
        const actor =
          who === -1
            ? sim.player
            : sim.ghosts.find((g) => g.ghostIndex === who);
        if (!actor) break;
        const x = actor.x + 14;
        const y = actor.y + 19;
        this.throwT = 0.3;
        soundManager.playBossHit();
        this.scene.cameras.main.shake(260, 0.007);
        this.rings.push({ x, y, age: 0, color: CRIMSON, radius: 90 });
        this.burst(x, y, 22, CRIMSON, 200);
        this.floatLabel('LASHED', x, y - 40, '#ff6b81');
        break;
      }
      case 'wraith-anchored':
        soundManager.playBossHit();
        this.burst(hg.x, hg.y, 30, BRASS_LIGHT, 220);
        this.floatLabel(
          'ANCHORED — ITS HOURGLASS CRACKS',
          hg.x,
          hg.y - 130,
          '#ffd166'
        );
        break;
      case 'wraith-defeated':
        this.defeatT = 0;
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.shake(420, 0.008);
        this.rings.push({ ...hg, age: 0, color: SAND, radius: 300 });
        this.floatLabel(
          'The Rewind Wraith: unwound.',
          hg.x,
          hg.y - 150,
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
    this.clock += dtSec;
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.hitT = Math.max(0, this.hitT - dtSec);
    this.throwT = Math.max(0, this.throwT - dtSec);
    this.washT = Math.max(0, this.washT - dtSec);
    this.flashT = Math.max(0, this.flashT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const w = sim.wraith;
    const power = this.power;
    const def = this.phaseDef(sim);
    if (!w || !power || !def) return;
    this.fireTickEvents(sim, power);

    const hg = wraithHourglass(this.level, w, sim.tick);
    const live = sim.status === 'running' && !w.defeated;
    const rewind = rewindPhaseAt(power, sim.tick);
    this.drawWraith(sim, w, power, def, hg);
    if (live && !w.broken) {
      this.drawClasp(sim, w, power, def, hg);
      this.drawSpearTelegraph(sim, w, power, hg);
      this.drawLashReticle(sim, w, power, hg);
      this.drawShackle(sim, hg);
      if (rewind.kind === 'windup') {
        this.drawMaskClock(hg, rewind.progress);
        const next = upcomingRewindFrame(sim);
        if (next) this.drawRewindStreaks(sim, next.frame, rewind.progress);
        this.front.fillStyle(CYAN, 0.05 * rewind.progress);
        this.front.fillRect(view.x, view.y, view.width, view.height);
      }
    }
    this.drawSpears(w.spears, power);
    this.drawStreaks(dtSec);
    this.drawPortal(sim, w);
    if (this.defeatT >= 0) this.drawUnwinding(hg, dtSec);

    if (this.washT > 0) {
      this.front.fillStyle(CYAN, 0.32 * (this.washT / 0.55));
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    if (this.flashT > 0) {
      this.front.fillStyle(WHITE, 0.6 * (this.flashT / 0.25));
      this.front.fillCircle(hg.x, hg.y, 26);
    }
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.4 - this.brokenT * 0.5);
      this.front.fillStyle(0xe6fbff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  /** Reversed ticking through each wind-up; a tick on each spear lock. */
  private fireTickEvents(sim: SimulationState, power: WorldRewindPower): void {
    if (this.lastTick < 0 || sim.tick < this.lastTick) {
      this.lastTick = sim.tick;
      return;
    }
    for (let t = this.lastTick + 1; t <= sim.tick; t += 1) {
      const p = rewindPhaseAt(power, t);
      if (
        p.kind === 'windup' &&
        p.ticksLeft % (p.ticksLeft > 20 ? 12 : 6) === 0
      ) {
        soundManager.playClockTick();
      }
    }
    this.lastTick = sim.tick;
  }

  // ── The Wraith ─────────────────────────────────────────────────────────

  private pickFrame(
    sim: SimulationState,
    w: WraithState,
    power: WorldRewindPower,
    def: WraithPhaseDef
  ): number {
    if (this.defeatT >= 0) {
      if (this.defeatT < DEFEAT_COLLAPSE_SEC) return FRAME.collapse;
      return FRAME.disintegrate;
    }
    if (this.entranceT >= 0) {
      if (!this.roared && this.entranceT >= ROAR_AT_SEC) this.onRoar(sim);
      let left = this.entranceT;
      for (const [frame, sec] of ENTRANCE) {
        if (left < sec) return frame;
        left -= sec;
      }
      this.entranceT = -1;
    }
    const t = sim.tick;
    if (wraithStaggered(w, power, t)) {
      return t - w.staggerAt < 10 || this.hitT > 0 ? FRAME.hit : FRAME.collapse;
    }
    if (this.hitT > 0) return FRAME.hit;
    if (this.tauntT > 0) return FRAME.taunt;
    if (this.throwT > 0) return FRAME.cast;
    const rewind = rewindPhaseAt(power, t);
    if (rewind.kind === 'windup') {
      if (rewind.ticksLeft <= 6) return FRAME.afterimage;
      return rewind.ticksLeft > 20 ? FRAME.windup : FRAME.charged;
    }
    if (rewind.kind === 'exposed') {
      return rewind.progress < 0.5 ? FRAME.cast : FRAME.recover;
    }
    const spear = spearTelegraph(power, t);
    if (spear) return spear.locked ? FRAME.roar : FRAME.taunt;
    if (def.phaseBreak === 'coordinated') return FRAME.enraged;
    return (
      FRAME.idle[Math.floor(this.clock / IDLE_FRAME_SEC) % FRAME.idle.length] ??
      0
    );
  }

  private drawWraith(
    sim: SimulationState,
    w: WraithState,
    power: WorldRewindPower,
    def: WraithPhaseDef,
    hg: Point
  ): void {
    const staggered = wraithStaggered(w, power, sim.tick);
    const bob =
      staggered || this.defeatT >= 0 ? 0 : Math.sin(this.clock * 2) * 3;
    const feet = hg.y + WRAITH_HEM_BELOW + bob;
    const near = wraithNearestActor(sim, hg);
    const faceLeft = near ? near.x < hg.x : true;
    this.faceLeft = faceLeft;

    // A cyan-violet haze under its hem (it never touches the ground).
    const a = this.back;
    if (this.defeatT < 0) {
      for (let i = 0; i < 4; i += 1) {
        a.fillStyle(i % 2 ? VIOLET : CYAN, 0.05);
        a.fillEllipse(hg.x, feet + 4, 90 - i * 16, 18 - i * 3);
      }
    }
    if (!this.sprite) {
      this.drawPlaceholder(hg, feet);
      return;
    }
    this.showFrame(this.pickFrame(sim, w, power, def));
    const shudder =
      this.hitT > 0 ? Math.sin(this.clock * 70) * 6 * (this.hitT / 0.5) : 0;
    this.sprite.setPosition(hg.x + shudder, feet).setFlipX(faceLeft);
    this.glow?.setPosition(hg.x + shudder, feet).setFlipX(faceLeft);
    let alpha = 1;
    if (this.awaitingEntrance) alpha = 0;
    else if (this.entranceT >= 0) alpha = Math.min(1, this.entranceT / 0.35);
    else if (this.defeatT >= 0) {
      const from = DEFEAT_COLLAPSE_SEC + DEFEAT_DISINTEGRATE_SEC;
      alpha = Math.max(0, 1 - (this.defeatT - from) / DEFEAT_FADE_SEC);
    }
    this.sprite.setAlpha(alpha);
    const rewind = rewindPhaseAt(power, sim.tick);
    const color = staggered
      ? SAND
      : this.hitT > 0
        ? CRIMSON
        : rewind.kind === 'windup'
          ? CYAN
          : wraithRim(w, power, sim.tick)
            ? WHITE
            : VIOLET;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    this.glow
      ?.setTint(color)
      .setAlpha(
        alpha *
          (rewind.kind === 'windup'
            ? 0.45 + 0.4 * rewind.progress
            : 0.25 + 0.2 * pulse)
      );
  }

  /** Without its sheet: a hooded shape with a mask (never in normal play). */
  private drawPlaceholder(hg: Point, feet: number): void {
    const g = this.back;
    g.fillStyle(0x3a2f6b, 0.9);
    g.fillTriangle(
      hg.x,
      feet - WRAITH_HEIGHT,
      hg.x - 40,
      feet,
      hg.x + 40,
      feet
    );
    g.fillStyle(0xf2f0f5, 1);
    g.fillEllipse(hg.x, feet - WRAITH_HEIGHT + 40, 18, 26);
  }

  /** The clasp over its sternum: shut, open (gold rim), white rim, shutter. */
  private drawClasp(
    sim: SimulationState,
    w: WraithState,
    power: WorldRewindPower,
    def: WraithPhaseDef,
    hg: Point
  ): void {
    const g = this.fx;
    const t = sim.tick;
    const r = power.hourglassRadius;
    const staggered = wraithStaggered(w, power, t);
    const rim = wraithRim(w, power, t);
    const exposed = rewindPhaseAt(power, t).kind === 'exposed';
    const shutterOpen = wraithShutterOpen(sim, def);
    const open = (exposed || staggered) && shutterOpen;

    if (open) {
      // Two brass doors swung out, the hourglass inside.
      g.fillStyle(BRASS, 1);
      g.fillRect(hg.x - 17, hg.y - 9, 5, 18);
      g.fillRect(hg.x + 12, hg.y - 9, 5, 18);
      this.drawHourglass(hg, staggered);
    } else {
      g.fillStyle(OUTLINE, 1);
      g.fillCircle(hg.x, hg.y, 9);
      g.fillStyle(BRASS, 1);
      g.fillCircle(hg.x, hg.y, 7.5);
      g.lineStyle(1.5, BRASS_LIGHT, 1);
      g.lineBetween(hg.x - 5, hg.y, hg.x + 5, hg.y);
      g.lineBetween(hg.x, hg.y - 5, hg.x, hg.y + 5);
    }
    if (def.shutterTargetId) this.drawShutter(hg, shutterOpen);
    if (rim) {
      g.lineStyle(3, WHITE, 0.75 + 0.2 * Math.sin(this.clock * 12));
      g.strokeCircle(hg.x, hg.y, r + 2);
    } else if (open && !staggered) {
      const pulse = 0.6 + 0.4 * Math.sin(this.clock * 10);
      g.lineStyle(3, SAND, pulse);
      g.strokeCircle(hg.x, hg.y, r + 2);
      this.light.fillStyle(SAND, 0.18 * pulse);
      this.light.fillCircle(hg.x, hg.y, r + 10);
    }
  }

  /** A small hourglass, its gold sand running upward (it runs backward). */
  private drawHourglass(hg: Point, flaring: boolean): void {
    const g = this.fx;
    g.fillStyle(OUTLINE, 0.9);
    g.fillRect(hg.x - 9, hg.y - 12, 18, 24);
    g.fillStyle(0xd8f6ff, 0.55);
    g.fillTriangle(hg.x - 7, hg.y - 10, hg.x + 7, hg.y - 10, hg.x, hg.y);
    g.fillTriangle(hg.x - 7, hg.y + 10, hg.x + 7, hg.y + 10, hg.x, hg.y);
    const fill = (Math.sin(this.clock * 3) + 1) / 2;
    g.fillStyle(SAND, 1);
    g.fillTriangle(
      hg.x - 6 * (0.4 + 0.6 * fill),
      hg.y - 9,
      hg.x + 6 * (0.4 + 0.6 * fill),
      hg.y - 9,
      hg.x,
      hg.y - 9 + 8 * (0.4 + 0.6 * fill)
    );
    g.fillRect(hg.x - 0.75, hg.y - 2, 1.5, 9);
    g.fillStyle(BRASS_LIGHT, 1);
    g.fillRect(hg.x - 9, hg.y - 13, 18, 3);
    g.fillRect(hg.x - 9, hg.y + 10, 18, 3);
    if (flaring) {
      this.light.fillStyle(SAND, 0.3);
      this.light.fillCircle(hg.x, hg.y, 24);
    }
  }

  /** P3: a brass iris, eight blades shut, or retracted to a ring. */
  private drawShutter(hg: Point, open: boolean): void {
    const g = this.fx;
    const R = 16;
    g.lineStyle(3, BRASS, 1);
    g.strokeCircle(hg.x, hg.y, R + 2);
    if (open) return;
    for (let i = 0; i < 8; i += 1) {
      const a0 = (i / 8) * Math.PI * 2;
      const a1 = a0 + Math.PI / 4;
      g.fillStyle(i % 2 ? BRASS : BRASS_LIGHT, 1);
      g.fillTriangle(
        hg.x,
        hg.y,
        hg.x + Math.cos(a0) * R,
        hg.y + Math.sin(a0) * R,
        hg.x + Math.cos(a1) * R,
        hg.y + Math.sin(a1) * R
      );
    }
    g.lineStyle(1, OUTLINE, 0.8);
    g.strokeCircle(hg.x, hg.y, R);
  }

  /** The clock on its mask spins backward through the wind-up. */
  private drawMaskClock(hg: Point, progress: number): void {
    const g = this.fx;
    // The mask sits up and forward of the clasp (sheet anchors, 0.47×).
    const cx = hg.x + (this.faceLeft ? -16 : 16);
    const cy = hg.y - 51;
    g.lineStyle(1.5, CYAN, 0.4 + 0.5 * progress);
    g.strokeCircle(cx, cy, 9);
    const a = -this.clock * (4 + progress * 10) - Math.PI / 2;
    g.lineBetween(cx, cy, cx + Math.cos(a) * 7, cy + Math.sin(a) * 7);
    g.lineBetween(cx, cy, cx + Math.cos(a / 12) * 4, cy + Math.sin(a / 12) * 4);
  }

  // ── The rewind telegraph: cyan streaks on what will change ─────────────

  /** A cyan smear with reversed chevrons (the rewind streak). */
  private streak(x: number, y: number, w: number, alpha: number): void {
    const g = this.fx;
    g.fillStyle(CYAN, 0.22 * alpha);
    g.fillRect(x - w / 2, y - 7, w, 14);
    g.lineStyle(1.6, CYAN_LIGHT, 0.85 * alpha);
    const drift = (this.clock * 40) % 14;
    for (let k = -1; k <= 1; k += 1) {
      const cx = x + k * 14 - drift + 7;
      g.lineBetween(cx + 4, y - 5, cx - 2, y);
      g.lineBetween(cx - 2, y, cx + 4, y + 5);
    }
  }

  private drawRewindStreaks(
    sim: SimulationState,
    frame: RewindFrame,
    progress: number
  ): void {
    const a = 0.35 + 0.65 * progress;
    const g = this.fx;
    const thenStuck = frame.world.stuckArrows ?? [];
    const nowIds = new Set(sim.stuckArrows.map((s) => s.id));
    const thenIds = new Set(thenStuck.map((s) => s.id));
    // Steps that will fly back out of the wood, and steps that will return.
    for (const s of sim.stuckArrows) {
      if (!thenIds.has(s.id)) this.streak(s.x + 20, s.y, 50, a);
    }
    for (const s of thenStuck) {
      if (nowIds.has(s.id)) continue;
      g.lineStyle(1.5, CYAN_LIGHT, 0.6 * a);
      g.strokeRect(s.x, s.y - 2, 40, 6);
    }
    // Arrows in flight that didn't exist 3 s ago: unmade.
    const thenShots = new Set((frame.world.shots ?? []).map((s) => s.id));
    for (const s of sim.shots) {
      if (!thenShots.has(s.id)) this.streak(s.x, s.y, 44, a);
    }
    // Crates and weights that will go back (a ghost where they were).
    for (const c of frame.world.crates ?? []) {
      const now = sim.crates.find((n) => n.id === c.id);
      if (
        !now ||
        (Math.abs(now.x - c.x) < 1 &&
          Math.abs(now.y - c.y) < 1 &&
          now.hung === c.hung)
      ) {
        continue;
      }
      this.streak(now.x + now.size / 2, now.y + now.size / 2, now.size + 30, a);
      g.lineStyle(2, CYAN_LIGHT, 0.7 * a);
      g.strokeRect(c.x, c.y, c.size, c.size);
      if (c.hung) {
        const def = sim.level.crates.find((d) => d.id === c.id);
        if (def?.hangFrom) {
          g.lineBetween(c.x + c.size / 2, c.y, def.hangFrom.x, def.hangFrom.y);
        }
      }
    }
    // Bullseyes lit in the last 3 s go dark.
    const thenLit = frame.world.targetsLit ?? {};
    for (const t of sim.level.targets ?? []) {
      if ((sim.targetsLit[t.id] ?? 0) > 0 && !((thenLit[t.id] ?? 0) > 0)) {
        this.streak(t.x, t.y, 50, a);
      }
    }
    // Spears thrown in the last 3 s are un-thrown.
    const thenSpears = new Set(frame.spears.map((s) => s.id));
    for (const s of sim.wraith?.spears ?? []) {
      if (!thenSpears.has(s.id)) this.streak(s.x, s.y, 60, a);
    }
  }

  private drawStreaks(dtSec: number): void {
    for (let i = this.streaks.length - 1; i >= 0; i -= 1) {
      const s = this.streaks[i]!;
      s.age += dtSec;
      if (s.age >= 0.6) {
        this.streaks.splice(i, 1);
        continue;
      }
      this.streak(s.x - s.age * 120, s.y, s.w, 1 - s.age / 0.6);
    }
  }

  // ── The Hand-Spear ─────────────────────────────────────────────────────

  private drawSpearTelegraph(
    sim: SimulationState,
    w: WraithState,
    power: WorldRewindPower,
    hg: Point
  ): void {
    const tel = spearTelegraph(power, sim.tick);
    if (!tel || wraithStaggered(w, power, sim.tick)) return;
    const target = tel.locked && w.aim ? w.aim : wraithNearestActor(sim, hg);
    if (!target) return;
    const from = wraithSpearOrigin(hg, target.x);
    const charge = 1 - tel.ticksLeft / power.spear.telegraph;
    // The minute hand glows cyan.
    this.light.fillStyle(CYAN, 0.25 + 0.45 * charge);
    this.light.fillCircle(from.x, from.y, 6 + 8 * charge);
    // The aim line: faint while it tracks, bright once locked.
    const g = this.fx;
    const dx = target.x - from.x;
    const dy = target.y - from.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const dashes = Math.floor(len / 16);
    g.lineStyle(
      tel.locked ? 2 : 1.2,
      tel.locked ? CRIMSON : CYAN,
      tel.locked ? 0.85 : 0.45
    );
    for (let k = 0; k < dashes; k += 2) {
      const t0 = k / dashes;
      const t1 = Math.min(1, (k + 1) / dashes);
      g.lineBetween(
        from.x + dx * t0,
        from.y + dy * t0,
        from.x + dx * t1,
        from.y + dy * t1
      );
    }
    if (tel.locked) {
      g.lineStyle(2, CRIMSON, 0.9);
      g.strokeCircle(target.x, target.y, 10 + 4 * Math.sin(this.clock * 20));
    }
  }

  private drawSpears(spears: WraithSpear[], power: WorldRewindPower): void {
    const g = this.fx;
    for (const s of spears) {
      if (s.stuck) {
        // Stuck in wood: a spectral clock hand sticking out, an 80 px step.
        const fade = Math.min(1, s.stuck.ticksLeft / 60);
        const x0 = s.stuck.x;
        const x1 = x0 + power.spear.woodStepPx;
        g.lineStyle(5, CYAN, 0.55 * fade);
        g.lineBetween(x0, s.stuck.y + 2, x1, s.stuck.y + 2);
        g.lineStyle(1.6, WHITE, 0.9 * fade);
        g.lineBetween(x0, s.stuck.y + 2, x1, s.stuck.y + 2);
        const tail = s.stuck.dir > 0 ? x0 : x1;
        g.fillStyle(BRASS_LIGHT, fade);
        g.fillCircle(tail, s.stuck.y + 2, 3);
        continue;
      }
      const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy) || 1;
      const ux = s.vx / v;
      const uy = s.vy / v;
      const tx = s.x - ux * SPEAR_LENGTH;
      const ty = s.y - uy * SPEAR_LENGTH;
      g.lineStyle(6, CYAN, 0.45);
      g.lineBetween(tx, ty, s.x, s.y);
      g.lineStyle(2, WHITE, 0.95);
      g.lineBetween(tx, ty, s.x, s.y);
      // A brass arrow point.
      const px = -uy;
      const py = ux;
      g.fillStyle(BRASS_LIGHT, 1);
      g.fillTriangle(
        s.x + ux * 8,
        s.y + uy * 8,
        s.x - ux * 6 + px * 6,
        s.y - uy * 6 + py * 6,
        s.x - ux * 6 - px * 6,
        s.y - uy * 6 - py * 6
      );
      this.light.fillStyle(CYAN, 0.2);
      this.light.fillCircle(s.x - ux * 30, s.y - uy * 30, 14);
    }
  }

  // ── Defeat and the portal ──────────────────────────────────────────────

  private drawUnwinding(hg: Point, dtSec: number): void {
    // Gold sand spills upward out of the clasp; ribbons stream into mist.
    const rate =
      this.defeatT < DEFEAT_COLLAPSE_SEC + DEFEAT_DISINTEGRATE_SEC ? 70 : 10;
    if (Math.random() < dtSec * rate) {
      this.sparks.push({
        x: hg.x + (Math.random() - 0.5) * 14,
        y: hg.y,
        vx: (Math.random() - 0.5) * 30,
        vy: -60 - Math.random() * 90,
        age: 0,
        life: 0.8 + Math.random() * 0.6,
        size: 1.4 + Math.random() * 1.6,
        color: Math.random() < 0.7 ? SAND : CYAN,
      });
    }
  }

  private drawPortal(sim: SimulationState, w: WraithState): void {
    if (!this.portal) return;
    const open = w.defeated && sim.exitUnlocked;
    const target = open ? 1 : 0;
    const a = this.portal.alpha + (target - this.portal.alpha) * 0.08;
    this.portal.setAlpha(a);
    if (open) {
      this.light.fillStyle(CYAN, 0.08 + 0.05 * Math.sin(this.clock * 3));
      this.light.fillEllipse(
        this.level.exit.x,
        this.level.exit.y - 50,
        90,
        120
      );
    }
  }

  private onRoar(sim: SimulationState): void {
    this.roared = true;
    soundManager.playBossRoar();
    this.scene.cameras.main.shake(380, 0.005);
    const w = sim.wraith;
    if (!w) return;
    const hg = wraithHourglass(this.level, w, sim.tick);
    this.rings.push({ ...hg, age: 0, color: CYAN, radius: 420 });
    this.burst(hg.x, hg.y, 20, VIOLET, 170);
  }

  // ── Effects ────────────────────────────────────────────────────────────

  /**
   * Daily 45: through a lash exposure a red clock-hand reticle sits on the
   * actor it marked at the snap, its hands closing as the strike nears.
   */
  private drawLashReticle(
    sim: SimulationState,
    w: WraithState,
    power: WorldRewindPower,
    hg: Point
  ): void {
    const open = exposureAt(power, sim.tick);
    if (!open?.rewind.lash || w.lashTarget < -1) return;
    const actor =
      w.lashTarget === -1
        ? sim.player
        : sim.ghosts.find((g) => g.ghostIndex === w.lashTarget);
    if (!actor?.alive) return;
    const x = actor.x + 14;
    const y = actor.y + 19;
    const t = open.since / open.rewind.exposeTicks;
    const from = power.lashFrom ?? hg;
    const g = this.fx;
    g.lineStyle(1.5, CRIMSON, 0.35 + 0.4 * t);
    g.lineBetween(from.x, from.y, x, y);
    g.lineStyle(2, CRIMSON, 0.9);
    g.strokeCircle(x, y, 22 - 8 * t);
    // Two clock hands closing on twelve.
    const a = Math.PI * (1 - t);
    for (const s of [-1, 1]) {
      g.lineBetween(
        x,
        y,
        x + Math.sin(s * a) * (18 - 6 * t),
        y - Math.cos(s * a) * (18 - 6 * t)
      );
    }
  }

  /** Daily 45: the brass shackle ring on its trailing chain, while it hangs. */
  private drawShackle(sim: SimulationState, hg: Point): void {
    const ring = (sim.shackles ?? []).find((s) => s.id === WRAITH_SHACKLE);
    if (!ring) return;
    const g = this.fx;
    const hem = { x: hg.x + 10, y: hg.y + 30 };
    // The trailing chain: a sagging run of links from its hem.
    const links = 9;
    for (let k = 0; k <= links; k += 1) {
      const u = k / links;
      const x = hem.x + (ring.x - hem.x) * u;
      const y = hem.y + (ring.y - hem.y) * u + Math.sin(u * Math.PI) * 18;
      g.lineStyle(2, BRASS, 0.9);
      g.strokeEllipse(x, y, 7, 4);
    }
    if (ring.hookable) {
      this.light.fillStyle(SAND, 0.25 + 0.15 * Math.sin(this.clock * 8));
      this.light.fillCircle(ring.x, ring.y, 16);
    }
    g.lineStyle(3, OUTLINE, 0.9);
    g.strokeCircle(ring.x, ring.y, 10);
    g.lineStyle(2, ring.hookable ? BRASS_LIGHT : BRASS, 1);
    g.strokeCircle(ring.x, ring.y, 9);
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
    this.portal?.destroy();
  }
}
