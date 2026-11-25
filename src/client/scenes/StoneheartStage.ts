import * as Phaser from 'phaser';
import type { StoneSentinelPower } from '../../shared/bosses';
import type { LevelDef, Point } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
import {
  STONEHEART_BELT,
  gazeZone,
  stoneheartDrawsPlatform,
  stoneheartFront,
  stoneheartHeart,
  stoneheartPhase,
  stoneheartPower,
  stoneheartRim,
  stoneheartTelegraph,
  type StoneheartPhaseDef,
  type StoneheartState,
} from '../../shared/stoneheart';
import {
  bossFrameMeta,
  getOrCreatePlatformTexture,
  type BossFrameMeta,
} from '../assets/AssetGenerator';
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

/** A slam's shockwave rolling along the floor from `x`, both ways. */
type Wave = { x: number; y: number; age: number };

const SHEET = 'stoneheart-knight';
/** Frames on the standard 16-frame boss sheet (cells 1–2 have a green puff). */
const FRAME = {
  idle: 0,
  aboutToGaze: 3,
  emerge: 4,
  rise: 5,
  roar: 6,
  taunt: 7,
  windup: 8,
  charged: 9,
  cast: 10,
  stance: 11,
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
const DEFEAT_COLLAPSE_SEC = 0.5;
const DEFEAT_DISINTEGRATE_SEC = 0.8;
const DEFEAT_FADE_SEC = 0.6;
const WAVE_SPEED = 900;

const HEART = 0x7fe7ff;
const HEART_CORE = 0xe9fdff;
const GAZE = 0xdff4ff;
const STONE = 0x8c8aa3;
const STONE_DARK = 0x475070;
const GOLD = 0xffd166;
const WHITE = 0xffffff;
const CRIMSON = 0xff2a55;
const CRACK = 0xbff6ff;

/**
 * Stage 36's boss on stage: the Stoneheart Knight at its post, walking back,
 * charging (leaning in, a red line ahead, sparks off its sword), its gaze
 * (a white-blue cone over the zone, then a flash), roars (the breastplate
 * parted and the heart in a gold rim; a white rim after a stagger), the
 * Sword Slam and its shockwave, cracks on statues it hit, shattered statues,
 * smashed shelves (it draws the smashable stone itself), the freed blade's
 * takedown, and its defeat. Presentation only: `stoneheart.ts` decides.
 */
export class StoneheartStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly scale: number = 1;
  private readonly power: StoneSentinelPower | null;
  private readonly shelves = new Map<string, Phaser.GameObjects.Image>();
  private frame = -1;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private roared = false;
  private tauntT = 0;
  private hitT = 0;
  private flashT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private waves: Wave[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = stoneheartPower(level);
    this.back = scene.add.graphics().setDepth(8.4);
    this.fx = scene.add.graphics().setDepth(15.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);

    // The shelves its charge can smash (the scene leaves them to us).
    for (const p of level.platforms) {
      if (!stoneheartDrawsPlatform(level, p.id)) continue;
      const key = getOrCreatePlatformTexture(scene, p.width, p.height, 'stone');
      this.shelves.set(
        p.id,
        scene.add
          .image(p.x, p.y - 2, key)
          .setOrigin(0, 0)
          .setDisplaySize(p.width, p.height)
          .setDepth(10)
      );
    }

    const meta = bossFrameMeta[SHEET] ?? null;
    if (!meta || !scene.textures.exists(`boss-${SHEET}-f0`)) return;
    this.scale = (level.boss?.height ?? 235) / Math.max(1, meta.figureHeight);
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

  /** It breaks out of its stone block under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
    this.roared = false;
  }

  /** You died: it raises its sword over you. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.1;
    soundManager.playBossLaugh();
  }

  public phaseBroken(): void {
    this.brokenT = 0;
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b] = ev.split(':');
    const sk = sim.stoneheart;
    const power = this.power;
    if (!sk || !power) return;
    const heart = stoneheartHeart(sk, power);
    const ghostAt = (i: string | undefined): Point | null => {
      const g = sim.ghosts[Number(i)];
      return g ? { x: g.x + ACTOR_WIDTH / 2, y: g.y + ACTOR_HEIGHT / 2 } : null;
    };
    switch (kind) {
      case 'stoneheart-gaze':
      case 'stoneheart-gaze-high':
        soundManager.playPetrify();
        this.rings.push({
          ...this.visor(sk, power),
          age: 0,
          color: GAZE,
          radius: 120,
        });
        break;
      case 'clone-petrified':
        if (b === 'knight-gaze') {
          const at = ghostAt(a);
          if (at) {
            this.burst(at.x, at.y, 18, GAZE, 140);
            this.rings.push({ ...at, age: 0, color: GAZE, radius: 60 });
          }
        }
        break;
      case 'stoneheart-charge':
        soundManager.playBossRoar();
        break;
      case 'stoneheart-crack': {
        const at = ghostAt(a);
        soundManager.playBossHit();
        this.scene.cameras.main.shake(220, 0.006);
        if (at) {
          this.burst(at.x, at.y, 14, STONE, 160);
          this.floatLabel('CRACK', at.x, at.y - 40, '#bff6ff');
        }
        break;
      }
      case 'stoneheart-shatter': {
        const at = ghostAt(a);
        soundManager.playCloneShatter();
        this.scene.cameras.main.shake(300, 0.008);
        if (at) {
          this.burst(at.x, at.y, 30, STONE, 240);
          this.burst(at.x, at.y, 10, STONE_DARK, 180);
          this.floatLabel('SHATTERED', at.x, at.y - 40, '#bff6ff');
        }
        break;
      }
      case 'stoneheart-smash': {
        const shelf = a ? this.level.platforms.find((p) => p.id === a) : null;
        this.shelves.get(a ?? '')?.setVisible(false);
        soundManager.playCrumbleFall();
        this.scene.cameras.main.shake(320, 0.009);
        if (shelf) {
          const cx = shelf.x + shelf.width / 2;
          const cy = shelf.y + shelf.height / 2;
          this.burst(cx, cy, 34, STONE, 260);
          this.floatLabel('SMASHED', cx, shelf.y - 20, '#ffffff');
        }
        break;
      }
      case 'stoneheart-impact':
        soundManager.playBossHit();
        this.scene.cameras.main.shake(200, 0.005);
        break;
      case 'stoneheart-skid':
        // Daily 46: it grinds to a halt on the brass line, sparks flying.
        this.scene.cameras.main.shake(140, 0.004);
        this.burst(Number(a), sk.feet - 4, 16, GOLD, 180);
        break;
      case 'stoneheart-shackled': {
        // Daily 46: the belt ring tied off to the post (the Phase Break).
        soundManager.playBossHit();
        this.scene.cameras.main.shake(320, 0.008);
        const def = stoneheartPhase(this.level, sk.phase);
        const post = (this.level.posts ?? []).find((pt) => pt.id === a);
        if (def?.belt && post) {
          this.rings.push({
            x: post.x,
            y: post.y - 19,
            age: 0,
            color: GOLD,
            radius: 70,
          });
          this.floatLabel('SHACKLED', post.x, post.y - 70, '#ffd166');
        }
        break;
      }
      case 'stoneheart-roar':
        // (after a slam the slam is the sound)
        if (sk.lastSlamAt >= 0 && sim.tick - sk.lastSlamAt <= 1) break;
        soundManager.playBossRoar();
        this.rings.push({ ...heart, age: 0, color: GOLD, radius: 90 });
        break;
      case 'stoneheart-slam': {
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(420, 0.01);
        const def = stoneheartPhase(this.level, sk.phase);
        this.waves.push({ x: sk.x, y: def?.floorY ?? sk.feet, age: 0 });
        this.burst(sk.x + sk.facing * 40, sk.feet, 20, STONE, 200);
        break;
      }
      case 'stoneheart-stagger':
        this.hitT = 0.45;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(240, 0.006);
        this.rings.push({ ...heart, age: 0, color: HEART_CORE, radius: 140 });
        this.burst(heart.x, heart.y, 26, HEART, 200);
        this.floatLabel(
          `STAGGER — SEAL ${b ?? ''}`,
          heart.x,
          heart.y - 90,
          '#ffd166'
        );
        break;
      case 'stoneheart-snap': {
        this.flashT = a === 'rim' ? 0.25 : 0.12;
        soundManager.playArrowSnap();
        const say: Record<string, string> = {
          rim: 'WHITE RIM',
          closed: 'SHUT TIGHT',
          staggered: 'KNEELING',
        };
        const text = a ? say[a] : undefined;
        if (text) this.floatLabel(text, heart.x, heart.y - 36, '#ffffff');
        break;
      }
      case 'stoneheart-takedown':
        this.hitT = 0.6;
        soundManager.playBossHit();
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(420, 0.011);
        this.rings.push({ ...heart, age: 0, color: WHITE, radius: 260 });
        this.burst(heart.x, heart.y - 30, 40, STONE, 260);
        this.floatLabel(
          'TAKEDOWN — 2 SEALS',
          heart.x,
          heart.y - 120,
          '#ffd166'
        );
        break;
      case 'stoneheart-defeated':
        this.defeatT = 0;
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.shake(460, 0.009);
        this.rings.push({ ...heart, age: 0, color: HEART_CORE, radius: 320 });
        this.floatLabel(
          'The Stoneheart Knight: at rest.',
          heart.x,
          heart.y - 140,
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
    this.flashT = Math.max(0, this.flashT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const sk = sim.stoneheart;
    const power = this.power;
    const def = sk ? stoneheartPhase(this.level, sk.phase) : null;
    if (!sk || !power || !def) return;

    for (const [id, img] of this.shelves) {
      img.setVisible(!sk.smashed.includes(id));
    }
    this.drawRubble(sk);
    this.drawSkidLine(def);
    this.drawCracks(sim, sk);
    const live = sim.status === 'running' && !sk.defeated && !sk.broken;
    if (live) this.drawTelegraph(sim, sk, def, power);
    this.drawKnight(sim, sk, def, power);
    if (live || sk.broken) this.drawHeart(sim, sk, power);
    if (live) this.drawBelt(sim);
    this.drawWaves(dtSec);
    if (this.defeatT >= 0) this.drawCrumbling(sk, dtSec);

    if (this.flashT > 0) {
      const heart = stoneheartHeart(sk, power);
      this.front.fillStyle(WHITE, 0.6 * (this.flashT / 0.25));
      this.front.fillCircle(heart.x, heart.y, 18);
    }
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.4 - this.brokenT * 0.5);
      this.front.fillStyle(0xe6fbff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  /** Where its visor is (the gaze leaves it). */
  private visor(
    sk: Pick<StoneheartState, 'x' | 'feet' | 'facing'>,
    power: StoneSentinelPower
  ): Point {
    return {
      x: sk.x + sk.facing * 10,
      y: sk.feet - power.bodyH + 32,
    };
  }

  // ── The Knight ─────────────────────────────────────────────────────────

  private pickFrame(
    sim: SimulationState,
    sk: StoneheartState,
    def: StoneheartPhaseDef,
    power: StoneSentinelPower
  ): number {
    if (this.defeatT >= 0) {
      return this.defeatT < DEFEAT_COLLAPSE_SEC
        ? FRAME.collapse
        : FRAME.disintegrate;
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
    if (sk.mode === 'stagger') {
      return t - sk.staggerAt < 10 || this.hitT > 0
        ? FRAME.hit
        : FRAME.collapse;
    }
    if (this.hitT > 0) return FRAME.hit;
    if (this.tauntT > 0) return FRAME.taunt;
    if (sk.mode === 'roar') {
      if (sk.lastSlamAt >= 0 && t - sk.lastSlamAt < 20) return FRAME.cast;
      if (sk.lastStopAt >= 0 && t - sk.lastStopAt < 12) return FRAME.hit;
      return FRAME.roar;
    }
    if (sk.mode === 'charge') return FRAME.stance;
    if (sk.lastGazeAt >= 0 && t - sk.lastGazeAt < 12) return FRAME.aboutToGaze;
    const tell = stoneheartTelegraph(sk, def, power, t);
    if (tell?.kind === 'gaze') {
      return tell.ticksLeft <= 6 ? FRAME.aboutToGaze : FRAME.windup;
    }
    if (tell?.kind === 'charge') return FRAME.stance;
    if (tell?.kind === 'slam') return FRAME.charged;
    // P3: it stands enraged on its dais.
    if (def.slam) return FRAME.enraged;
    return FRAME.idle;
  }

  private drawKnight(
    sim: SimulationState,
    sk: StoneheartState,
    def: StoneheartPhaseDef,
    power: StoneSentinelPower
  ): void {
    const t = sim.tick;
    const faceLeft = sk.facing < 0;
    const walking = sk.mode === 'walk';
    const bob = walking ? Math.abs(Math.sin(this.clock * 9)) * -3 : 0;
    const shudder =
      this.hitT > 0 ? Math.sin(this.clock * 70) * 5 * (this.hitT / 0.6) : 0;
    const x = sk.x + shudder;
    const feet = sk.feet + bob;

    // A heavy shadow on the stone it stands on.
    if (this.defeatT < 0) {
      this.back.fillStyle(0x0b0719, 0.35);
      this.back.fillEllipse(sk.x, sk.feet + 2, power.bodyW * 1.1, 14);
    }
    if (!this.sprite) {
      this.drawPlaceholder(sk, power);
      return;
    }
    this.showFrame(this.pickFrame(sim, sk, def, power));
    // Charging: it leans into the run; telegraphing, it settles its weight.
    const tell = stoneheartTelegraph(sk, def, power, t);
    let lean = 0;
    if (sk.mode === 'charge') lean = 0.14;
    else if (tell?.kind === 'charge') lean = 0.1 * tell.progress;
    this.sprite
      .setPosition(x, feet)
      .setFlipX(faceLeft)
      .setRotation(lean * sk.facing);
    this.glow
      ?.setPosition(x, feet)
      .setFlipX(faceLeft)
      .setRotation(lean * sk.facing);
    let alpha = 1;
    if (this.awaitingEntrance) alpha = 0;
    else if (this.entranceT >= 0) alpha = Math.min(1, this.entranceT / 0.35);
    else if (this.defeatT >= 0) {
      const from = DEFEAT_COLLAPSE_SEC + DEFEAT_DISINTEGRATE_SEC;
      alpha = Math.max(0, 1 - (this.defeatT - from) / DEFEAT_FADE_SEC);
    }
    this.sprite.setAlpha(alpha);
    const rim = stoneheartRim(sk, power, t, sim.loadout);
    const color =
      sk.mode === 'stagger'
        ? HEART_CORE
        : this.hitT > 0
          ? CRIMSON
          : tell?.kind === 'gaze'
            ? GAZE
            : tell?.kind === 'charge' || sk.mode === 'charge'
              ? CRIMSON
              : rim
                ? WHITE
                : HEART;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    this.glow
      ?.setTint(color)
      .setAlpha(
        alpha * (tell ? 0.4 + 0.4 * tell.progress : 0.18 + 0.15 * pulse)
      );

    // Sparks off the sword dragging on the floor.
    if (sk.mode === 'charge' && Math.random() < 0.7) {
      this.sparks.push({
        x: sk.x - sk.facing * 40,
        y: sk.feet - 2,
        vx: -sk.facing * (60 + Math.random() * 80),
        vy: -40 - Math.random() * 60,
        age: 0,
        life: 0.3 + Math.random() * 0.3,
        size: 1.2 + Math.random() * 1.4,
        color: Math.random() < 0.5 ? GOLD : WHITE,
      });
    }
  }

  /** Without its sheet: a slate block with a cyan heart (never in normal play). */
  private drawPlaceholder(
    sk: StoneheartState,
    power: StoneSentinelPower
  ): void {
    const g = this.back;
    g.fillStyle(STONE_DARK, 0.95);
    g.fillRect(
      sk.x - power.bodyW / 2,
      sk.feet - power.bodyH,
      power.bodyW,
      power.bodyH
    );
    const heart = stoneheartHeart(sk, power);
    g.fillStyle(HEART, 1);
    g.fillCircle(heart.x, heart.y, 10);
  }

  /** The heart: shut, exposed in a gold rim, flaring, or a white rim. */
  private drawHeart(
    sim: SimulationState,
    sk: StoneheartState,
    power: StoneSentinelPower
  ): void {
    if (this.defeatT >= 0 || this.awaitingEntrance) return;
    const g = this.fx;
    const t = sim.tick;
    const h = stoneheartHeart(sk, power);
    const r = power.heartRadius;
    const rim = stoneheartRim(sk, power, t, sim.loadout);
    if (sk.mode === 'roar' || sk.mode === 'stagger') {
      // The breastplate parted around the heart.
      g.fillStyle(0x14102a, 0.9);
      g.fillRect(h.x - r - 7, h.y - r - 4, 6, r * 2 + 8);
      g.fillRect(h.x + r + 1, h.y - r - 4, 6, r * 2 + 8);
      g.fillStyle(HEART, 0.95);
      g.fillCircle(h.x - 4, h.y - 3, 6);
      g.fillCircle(h.x + 4, h.y - 3, 6);
      g.fillTriangle(h.x - 9.5, h.y - 1, h.x + 9.5, h.y - 1, h.x, h.y + 10);
      g.fillStyle(HEART_CORE, 1);
      g.fillCircle(h.x, h.y - 1, 3.5);
      const flare = sk.mode === 'stagger' ? 0.4 : 0.22;
      this.light.fillStyle(HEART, flare + 0.1 * Math.sin(this.clock * 9));
      this.light.fillCircle(h.x, h.y, r + 12);
    }
    if (rim) {
      g.lineStyle(3, WHITE, 0.7 + 0.25 * Math.sin(this.clock * 12));
      g.strokeCircle(h.x, h.y, r + 3);
    } else if (sk.mode === 'roar') {
      const pulse = 0.6 + 0.4 * Math.sin(this.clock * 10);
      g.lineStyle(3, GOLD, pulse);
      g.strokeCircle(h.x, h.y, r + 3);
      this.light.fillStyle(GOLD, 0.16 * pulse);
      this.light.fillCircle(h.x, h.y, r + 10);
      // Its level: a faint gold line at heart height, out to the side.
      g.lineStyle(1, GOLD, 0.25 * pulse);
      g.lineBetween(h.x, h.y, h.x + sk.facing * 220, h.y);
    }
  }

  // ── Telegraphs ─────────────────────────────────────────────────────────

  private drawTelegraph(
    sim: SimulationState,
    sk: StoneheartState,
    def: StoneheartPhaseDef,
    power: StoneSentinelPower
  ): void {
    const t = sim.tick;
    const tell = stoneheartTelegraph(sk, def, power, t);
    const eye = this.visor(sk, power);
    const flash =
      sk.lastGazeAt >= 0 && t - sk.lastGazeAt < 12
        ? 1 - (t - sk.lastGazeAt) / 12
        : 0;
    // Daily 46: the high gaze sweeps its own band.
    const high = flash > 0 ? sk.lastGazeHigh : Boolean(tell?.high);
    const zone = gazeZone(
      sk,
      def,
      power,
      high && def.highGaze ? def.highGaze : def.gaze
    );
    if (tell?.kind === 'gaze' || flash > 0) {
      const p = flash > 0 ? 1 : (tell?.progress ?? 0);
      const near = sk.facing < 0 ? zone.x + zone.w : zone.x;
      const far = sk.facing < 0 ? zone.x : zone.x + zone.w;
      // The cone from the visor down onto the zone, and the zone itself.
      this.fx.fillStyle(GAZE, flash > 0 ? 0.32 * flash : 0.06 + 0.1 * p);
      this.fx.fillTriangle(eye.x, eye.y, far, zone.y, far, zone.y + zone.h);
      this.fx.fillTriangle(
        eye.x,
        eye.y,
        near,
        zone.y + zone.h,
        far,
        zone.y + zone.h
      );
      this.fx.lineStyle(2, GAZE, 0.35 + 0.5 * p);
      this.fx.strokeRect(zone.x, zone.y, zone.w, zone.h);
      this.light.fillStyle(GAZE, 0.25 + 0.5 * p);
      this.light.fillCircle(eye.x, eye.y, 6 + 6 * p);
    }
    if (tell?.kind === 'charge') {
      // A red line along the floor ahead of it, and sparks at the sword.
      const from = stoneheartFront(sk, power);
      const len = 260 + 160 * tell.progress;
      const y = sk.feet - 3;
      const dashes = 14;
      this.fx.lineStyle(3, CRIMSON, 0.4 + 0.5 * tell.progress);
      for (let k = 0; k < dashes; k += 2) {
        const a = from + (sk.facing * (len * k)) / dashes;
        const b = from + (sk.facing * (len * (k + 1))) / dashes;
        this.fx.lineBetween(a, y, b, y);
      }
      if (Math.random() < 0.3) this.burst(from, sk.feet - 6, 2, GOLD, 60);
    }
    if (tell?.kind === 'slam') {
      // The dais glows under it as the sword goes up.
      this.light.fillStyle(HEART, 0.12 + 0.3 * tell.progress);
      this.light.fillEllipse(sk.x, sk.feet, 220, 26);
      this.fx.lineStyle(2, CRIMSON, 0.25 + 0.4 * tell.progress);
      this.fx.lineBetween(
        0,
        def.floorY - 2,
        this.level.width ?? 960,
        def.floorY - 2
      );
    }
  }

  // ── Daily 46: the skid line and the belt ring ──────────────────────────

  /** The brass inlay its charge never passes. */
  private drawSkidLine(def: StoneheartPhaseDef): void {
    if (def.skidX === undefined) return;
    const g = this.back;
    const x = def.skidX;
    const y = def.floorY;
    g.fillStyle(GOLD, 0.55);
    g.fillRect(x - 2, y - 3, 4, 6);
    g.lineStyle(2, GOLD, 0.35);
    g.lineBetween(x, y - 18, x, y);
    g.fillStyle(GOLD, 0.25);
    g.fillTriangle(x - 8, y - 4, x - 2, y - 10, x - 2, y + 2);
  }

  /** The belt ring, gold, while it can be hooked (its last roar). */
  private drawBelt(sim: SimulationState): void {
    const ring = (sim.shackles ?? []).find((s) => s.id === STONEHEART_BELT);
    if (!ring?.hookable) return;
    const pulse = 0.6 + 0.4 * Math.sin(this.clock * 10);
    this.front.lineStyle(3, GOLD, pulse);
    this.front.strokeCircle(ring.x, ring.y, 7);
    this.light.fillStyle(GOLD, 0.2 * pulse);
    this.light.fillCircle(ring.x, ring.y, 16);
  }

  // ── Statues, rubble, shockwaves ─────────────────────────────────────────

  private drawCracks(sim: SimulationState, sk: StoneheartState): void {
    const g = this.fx;
    sk.cracks.forEach((n, i) => {
      const ghost = sim.ghosts[i];
      if (!n || !ghost || ghost.fate !== 'petrified') return;
      const x = ghost.x;
      const y = ghost.y;
      g.lineStyle(1.6, CRACK, 0.9);
      g.lineBetween(x + 6, y + 4, x + 14, y + 16);
      g.lineBetween(x + 14, y + 16, x + 10, y + 26);
      g.lineBetween(x + 14, y + 16, x + 22, y + 22);
      g.lineBetween(x + 22, y + 22, x + 20, y + 34);
      this.light.fillStyle(CRACK, 0.12);
      this.light.fillCircle(x + 14, y + 18, 12);
    });
  }

  private drawRubble(sk: StoneheartState): void {
    const g = this.back;
    for (const id of sk.smashed) {
      const p = this.level.platforms.find((pl) => pl.id === id);
      if (!p) continue;
      const def = stoneheartPhase(this.level, sk.phase);
      const floor = def?.floorY ?? p.y + p.height;
      for (let k = 0; k < 7; k += 1) {
        const w = 10 + ((k * 7) % 9);
        const x = p.x + 4 + ((k * 37) % Math.max(8, p.width - 12));
        g.fillStyle(k % 2 ? STONE_DARK : STONE, 0.95);
        g.fillRect(x, floor - 6 - (k % 3) * 3, w, 6 + (k % 3) * 3);
      }
    }
  }

  private drawWaves(dtSec: number): void {
    const g = this.front;
    for (let i = this.waves.length - 1; i >= 0; i -= 1) {
      const w = this.waves[i]!;
      w.age += dtSec;
      const reach = w.age * WAVE_SPEED;
      const fade = Math.max(0, 1 - w.age / 1.2);
      if (fade <= 0) {
        this.waves.splice(i, 1);
        continue;
      }
      for (const dir of [-1, 1]) {
        const x = w.x + dir * reach;
        g.fillStyle(STONE, 0.85 * fade);
        for (let k = 0; k < 5; k += 1) {
          const sx = x - dir * k * 12;
          const h = 16 - k * 3;
          g.fillTriangle(sx - 6, w.y, sx + 6, w.y, sx, w.y - h);
        }
        this.light.fillStyle(HEART, 0.18 * fade);
        this.light.fillEllipse(x, w.y - 4, 60, 12);
      }
    }
  }

  private drawCrumbling(sk: StoneheartState, dtSec: number): void {
    // Slate dust and the last of its starlight drifting up.
    const rate =
      this.defeatT < DEFEAT_COLLAPSE_SEC + DEFEAT_DISINTEGRATE_SEC ? 70 : 8;
    if (Math.random() < dtSec * rate) {
      this.sparks.push({
        x: sk.x + (Math.random() - 0.5) * 80,
        y: sk.feet - Math.random() * 140,
        vx: (Math.random() - 0.5) * 40,
        vy: -30 - Math.random() * 70,
        age: 0,
        life: 0.8 + Math.random() * 0.6,
        size: 1.4 + Math.random() * 1.8,
        color: Math.random() < 0.6 ? STONE : HEART,
      });
    }
  }

  private onRoar(sim: SimulationState): void {
    this.roared = true;
    soundManager.playBossRoar();
    this.scene.cameras.main.shake(380, 0.006);
    const sk = sim.stoneheart;
    if (!sk || !this.power) return;
    const heart = stoneheartHeart(sk, this.power);
    this.rings.push({ ...heart, age: 0, color: HEART, radius: 420 });
    this.burst(sk.x, sk.feet - 40, 24, STONE, 200);
  }

  // ── Effects ────────────────────────────────────────────────────────────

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
      s.vy += 300 * dtSec;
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
    for (const img of this.shelves.values()) img.destroy();
    this.shelves.clear();
    this.back.destroy();
    this.fx.destroy();
    this.front.destroy();
    this.light.destroy();
    this.sprite?.destroy();
    this.glow?.destroy();
  }
}
