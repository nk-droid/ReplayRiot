import * as Phaser from 'phaser';
import type { RiftWalkerPower } from '../../shared/bosses';
import {
  twinAnklePoint,
  twinCanReach,
  twinCrackPoint,
  twinHoldLeft,
  twinLampProof,
  twinPhase,
  twinPower,
  twinScorchLeft,
  twinTargetActor,
  type HollowTwinState,
  type TwinPhaseDef,
} from '../../shared/hollowTwin';
import type { LevelDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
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
  /** Steam and static puffs drift up and grow; sand and shards fall. */
  puff?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
  flat?: boolean;
};

const SHEET = 'hollow-twin';
/**
 * Cells of its main sheet (standard order; it faces right): idle (0–3),
 * emerge (4), rise (5), roar (6), taunt (7), wind-up (8), charged (9),
 * cast/impact (10), recover (11), hit (12), enraged (13), collapse (14),
 * disintegrate (15). Kneeling and pinned reuse the hit cells, crouched.
 */
const FRAME = {
  idle: [0, 1, 2, 3],
  emerge: 4,
  rise: 5,
  roar: 6,
  taunt: 7,
  windup: 8,
  charged: 9,
  impact: 10,
  recover: 11,
  hit: 12,
  enraged: 13,
  collapse: 14,
  gone: 15,
};
const DEFEAT_SEC = 3;

const STALL = 0x9a96aa;
const STALL_DARK = 0x5b5966;
const STATIC = 0x8a4dff;
const STATIC_MID = 0x3b2357;
const BRASS = 0xe3b85a;
const CYAN = 0x38e0ff;
const GOLD = 0xffd166;
const WHITE = 0xffffff;
const GLASS = 0xb9c2e8;
const IRON = 0x3a3f4a;

/**
 * Stage 62's boss on stage: the Hollow Twin (its sheet, mirrored to face
 * its quarry; crouched while it kneels), the static well it rises from,
 * its puddles, the targeting thread from its cracked eye, the stomp's grey
 * floor ring and the hex rings on echoes inside it, the lamplight burn arc
 * and steam, the scorch on its flank (draining), the white shell, the brass
 * ankle ring (cyan pulse while it takes a hook), the gold crack while it is
 * pinned, P2's rubble where the galleries sank, and its homecoming as gold
 * sand. Presentation only: `hollowTwin.ts` decides.
 */
export class HollowTwinStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  /** The glow texture's scale (it is cut at 1/glowScale size). */
  private readonly glowBase: number = 1;
  private readonly power: RiftWalkerPower | null;
  private frame = -1;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private hitT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private defeatAt = { x: 0, y: 0 };
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = twinPower(level);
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
    // Its cells hold a ≈ 410 px figure: 176 world px is ≈ 0.43× (≤ 0.5×).
    this.scale = (level.boss?.height ?? 176) / Math.max(1, meta.figureHeight);
    const smallW = Math.ceil(meta.width / meta.glowScale);
    const smallH = Math.ceil(meta.height / meta.glowScale);
    const glowW = smallW + meta.glowPad * 2;
    const glowH = smallH + meta.glowPad * 2;
    this.glowBase = this.scale * (meta.width / smallW);
    this.glow = scene.add
      .image(0, 0, `boss-${SHEET}-g0`)
      .setOrigin(
        (meta.glowPad + smallW / 2) / glowW,
        (meta.glowPad + meta.baseline / meta.glowScale) / glowH
      )
      .setScale(this.glowBase)
      .setDepth(8.5)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.sprite = scene.add
      .image(0, 0, `boss-${SHEET}-f0`)
      .setOrigin(0.5, meta.baseline / meta.height)
      .setScale(this.scale)
      .setDepth(9);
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

  /** It climbs out of the static well under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** You died: it copies your idle pose. */
  public taunt(): void {
    if (this.defeatT >= 0 || this.entranceT >= 0) return;
    this.tauntT = 1.2;
    soundManager.playBossLaugh();
  }

  public phaseBroken(): void {
    this.brokenT = 0;
  }

  // ── Events from the engine ─────────────────────────────────────────────

  public onEvent(ev: string, sim: SimulationState): void {
    const [kind, a, b] = ev.split(':');
    const g = sim.hollowTwin;
    const power = this.power;
    const def = g ? twinPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;
    const floor = def.start.y;
    const head = floor - power.bodyH - 10;
    switch (kind) {
      case 'twin-windup':
        soundManager.playHoundGrowl();
        this.floatLabel('STOMP', g.x, head, '#c9c4dc');
        break;
      case 'twin-stomp': {
        const x = Number(a ?? g.x);
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(180, 0.006);
        this.rings.push({
          x,
          y: floor,
          age: 0,
          color: STALL,
          radius: power.stomp.radius,
          flat: true,
        });
        this.shards(x, floor, 16);
        break;
      }
      case 'twin-hex': {
        const ghost = sim.ghosts[Number(a)];
        if (!ghost) break;
        this.floatLabel(
          'STOPPED CLOCK',
          ghost.x + ACTOR_WIDTH / 2,
          ghost.y - 10,
          '#c9c4dc'
        );
        break;
      }
      case 'twin-puddle':
        this.drip(Number(b ?? g.x), floor);
        break;
      case 'twin-puddle-gone':
        if (b === 'lamp') {
          const p = g.puddles.find((x) => x.id === a);
          if (p) this.steam(p.x, floor - 8, 8);
        }
        break;
      case 'twin-burn':
        soundManager.playStunHit();
        this.hitT = 0.35;
        this.steam(g.x, floor - 110, 14);
        break;
      case 'twin-flinch':
        this.floatLabel('SCORCHED · NOW THE OTHER LAMP', g.x, head, '#ffffff');
        break;
      case 'twin-scorch-faded':
        this.floatLabel('THE SCORCH FADED', g.x, head, '#c9c4dc');
        break;
      case 'twin-kneel':
        soundManager.playBossRoar();
        this.floatLabel('KNEELING · PIN ITS ANKLE', g.x, head + 50, '#e3b85a');
        break;
      case 'twin-pinned': {
        const ankle = twinAnklePoint(g, def, power);
        soundManager.playSwitchOn();
        this.rings.push({ ...ankle, age: 0, color: BRASS, radius: 40 });
        this.floatLabel('PINNED · SHOOT THE CRACK', g.x, head + 50, '#ffd166');
        break;
      }
      case 'twin-ripped': {
        const ankle = twinAnklePoint(g, def, power);
        soundManager.playRopeSnap();
        this.burst(ankle.x, ankle.y, 10, STATIC, 160);
        this.floatLabel('RIPPED FREE', ankle.x, ankle.y - 30, '#ff9a5a');
        break;
      }
      case 'twin-rise':
        if (a === 'dark') {
          this.floatLabel('ITS LAMP WENT DARK', g.x, head + 40, '#c9c4dc');
        }
        break;
      case 'twin-shell':
        this.rings.push({
          x: g.x,
          y: floor - power.bodyH / 2,
          age: 0,
          color: WHITE,
          radius: 90,
        });
        break;
      case 'twin-crack': {
        const crack = twinCrackPoint(g, def, power);
        this.hitT = 0.6;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(260, 0.008);
        this.rings.push({ ...crack, age: 0, color: GOLD, radius: 140 });
        this.burst(crack.x, crack.y, 26, GOLD, 240);
        break;
      }
      case 'twin-defeated': {
        const crack = twinCrackPoint(g, def, power);
        this.defeatT = 0;
        this.defeatAt = { x: g.x, y: floor };
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.flash(260, 255, 240, 200);
        this.floatLabel(
          'The Hollow Twin — remembered.',
          crack.x,
          crack.y - 120,
          '#ffd166'
        );
        break;
      }
      case 'phase-cleared':
        this.brokenT = 0;
        soundManager.playBossRoar();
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
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const g = sim.hollowTwin;
    const power = this.power;
    const def = g ? twinPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;

    this.drawSet(def, g);
    this.drawPuddles(g, def, power);
    const live =
      sim.status === 'running' && !g.defeated && !g.broken && !this.hidden();
    if (live && g.mode === 'windup') this.drawStompRing(sim, g, def, power);
    if (live) this.drawThread(sim, g, def, power);
    this.drawTwin(g, def, power);
    if (live) this.drawMarks(g, def, power);
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xd9d2ff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    if (this.defeatT >= 0) this.drawHomecoming(dtSec);
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  private hidden(): boolean {
    return this.awaitingEntrance;
  }

  // ── The ossuary set (code-drawn) ───────────────────────────────────────

  /** The static well it rises from, and P2's rubble where galleries sank. */
  private drawSet(def: TwinPhaseDef, g: HollowTwinState): void {
    const gfx = this.back;
    const floor = def.start.y;
    const well = def.start.x;
    gfx.fillStyle(0x0b0a14, 0.9);
    gfx.fillEllipse(well, floor + 2, 84, 12);
    gfx.lineStyle(2, IRON, 0.9);
    for (let i = -3; i <= 3; i += 1) {
      gfx.lineBetween(well + i * 11, floor - 3, well + i * 11, floor + 6);
    }
    const shimmer = 0.25 + 0.15 * Math.sin(this.clock * 3);
    gfx.fillStyle(STATIC, shimmer);
    gfx.fillEllipse(well, floor, 60, 6);
    if (g.phase > 0) {
      // The galleries cracked and sank: rubble at floor level.
      for (const x0 of [160, 1120]) {
        for (let i = 0; i < 7; i += 1) {
          const x = x0 + 12 + i * 22;
          const h = 6 + ((i * 7) % 9);
          gfx.fillStyle(i % 2 ? STALL_DARK : 0x47445a, 0.95);
          gfx.fillTriangle(x - 12, floor, x + 12, floor, x + 2, floor - h);
        }
      }
    }
  }

  /** Grey static pools: forming, crackling, drying (a stopped clock in each). */
  private drawPuddles(
    g: HollowTwinState,
    def: TwinPhaseDef,
    power: RiftWalkerPower
  ): void {
    const gfx = this.back;
    const floor = def.start.y;
    const { w, h } = power.puddle;
    for (const p of g.puddles) {
      const age = g.clock - p.bornAt;
      const left = p.until - g.clock;
      const grow = Math.min(1, age / 12);
      const fade = Math.min(1, left / 60);
      const a = 0.85 * fade;
      gfx.fillStyle(STATIC_MID, a);
      gfx.fillEllipse(p.x, floor - 4, w * grow, 14 * grow);
      gfx.fillStyle(STALL, 0.55 * a);
      gfx.fillEllipse(p.x, floor - 6, (w - 18) * grow, 9 * grow);
      // Static standing up off the pool (deterministic flicker).
      for (let i = 0; i < 7; i += 1) {
        const fx =
          p.x - w / 2 + 10 + ((i * 37 + Math.floor(age / 4) * 13) % (w - 20));
        const fh = 4 + ((i * 11 + Math.floor(age / 3)) % (h - 12));
        gfx.lineStyle(1.5, i % 2 ? STATIC : GLASS, 0.6 * a);
        gfx.lineBetween(fx, floor - 6, fx + 2, floor - 6 - fh * grow);
      }
      // The Stall icon: a stopped clock.
      gfx.lineStyle(1.5, WHITE, 0.55 * a);
      gfx.strokeCircle(p.x, floor - 18, 5);
      gfx.lineBetween(p.x, floor - 18, p.x, floor - 21);
      gfx.lineBetween(p.x, floor - 18, p.x + 2.5, floor - 18);
    }
  }

  /** The grey floor ring filling over the wind-up, and a hex ring per echo. */
  private drawStompRing(
    sim: SimulationState,
    g: HollowTwinState,
    def: TwinPhaseDef,
    power: RiftWalkerPower
  ): void {
    const floor = def.start.y;
    const r = power.stomp.radius;
    const k = Math.min(1, (g.clock - g.modeAt) / power.stomp.windup);
    const gfx = this.fx;
    gfx.fillStyle(STALL, 0.12 + 0.18 * k);
    gfx.fillEllipse(g.stompX, floor, r * 2 * k, 26 * k);
    gfx.lineStyle(3, STALL, 0.85);
    gfx.strokeEllipse(g.stompX, floor, r * 2, 26);
    gfx.lineStyle(1.5, WHITE, 0.4 + 0.4 * k);
    gfx.strokeEllipse(g.stompX, floor, r * 2 * k, 26 * k);
    for (const ghost of sim.ghosts) {
      if (!ghost.alive || ghost.strain !== 'none') continue;
      const cx = ghost.x + ACTOR_WIDTH / 2;
      if (Math.abs(cx - g.stompX) > r || !twinCanReach(ghost, def, power)) {
        continue;
      }
      const cy = ghost.y + ACTOR_HEIGHT / 2;
      gfx.lineStyle(3, 0x161126, 0.55);
      gfx.strokeCircle(cx, cy, 25);
      gfx.lineStyle(3, STALL, 0.95);
      gfx.beginPath();
      gfx.arc(cx, cy, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      gfx.strokePath();
    }
    const p = sim.player;
    if (
      p.alive &&
      Math.abs(p.x + ACTOR_WIDTH / 2 - g.stompX) <= r &&
      twinCanReach(p, def, power)
    ) {
      // You are inside: the ring pulses red under your feet.
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 18);
      gfx.lineStyle(2, 0xff5a5a, 0.5 + 0.4 * pulse);
      gfx.strokeEllipse(p.x + ACTOR_WIDTH / 2, p.y + ACTOR_HEIGHT, 40, 8);
    }
  }

  /** A faint grey dotted thread from its cracked eye to whom it hunts. */
  private drawThread(
    sim: SimulationState,
    g: HollowTwinState,
    def: TwinPhaseDef,
    power: RiftWalkerPower
  ): void {
    if (g.mode === 'opening' || g.mode === 'kneel' || g.mode === 'pinned') {
      return;
    }
    const target = twinTargetActor(sim, g);
    if (!target?.alive) return;
    const eye = { x: g.x + g.facing * 10, y: def.start.y - power.bodyH + 34 };
    const to = {
      x: target.x + ACTOR_WIDTH / 2,
      y: target.y + ACTOR_HEIGHT / 2,
    };
    const len = Math.hypot(to.x - eye.x, to.y - eye.y);
    const n = Math.max(2, Math.floor(len / 9));
    this.fx.fillStyle(0xc9c4dc, 0.4);
    for (let i = 1; i < n; i += 1) {
      const s = i / n;
      this.fx.fillCircle(
        eye.x + (to.x - eye.x) * s,
        eye.y + (to.y - eye.y) * s,
        1.2
      );
    }
  }

  // ── The Twin ───────────────────────────────────────────────────────────

  private pickFrame(g: HollowTwinState): number {
    const t = g.clock;
    if (this.defeatT >= 0) {
      return this.defeatT < 1 ? FRAME.collapse : FRAME.gone;
    }
    if (this.entranceT >= 0) {
      if (this.entranceT < 1) return FRAME.emerge;
      if (this.entranceT < 2) return FRAME.rise;
      this.entranceT = -1;
    }
    if (this.brokenT >= 0 || g.broken) return FRAME.enraged;
    switch (g.mode) {
      case 'opening':
        return t < 30 ? FRAME.emerge : FRAME.rise;
      case 'windup':
        return t - g.modeAt < 24 ? FRAME.windup : FRAME.charged;
      case 'recover':
        return t - g.modeAt < 10 ? FRAME.impact : FRAME.recover;
      case 'flinch':
        return FRAME.hit;
      case 'kneel':
        return FRAME.hit;
      case 'pinned':
        return Math.floor(t / 10) % 2 === 0 ? FRAME.hit : FRAME.enraged;
      case 'rise':
        return FRAME.rise;
      case 'stagger':
        return FRAME.enraged;
      default:
        break;
    }
    if (this.hitT > 0) return FRAME.hit;
    if (this.tauntT > 0) return FRAME.taunt;
    if (g.reaching) return FRAME.roar;
    // Walking: the idle cells, quicker, with a heavy bob.
    const step = g.walking ? 8 : 16;
    return FRAME.idle[Math.floor(t / step) % FRAME.idle.length] ?? 0;
  }

  private drawTwin(
    g: HollowTwinState,
    def: TwinPhaseDef,
    power: RiftWalkerPower
  ): void {
    const floor = def.start.y;
    const crouched = g.mode === 'kneel' || g.mode === 'pinned';
    const strained =
      g.mode === 'pinned' && twinHoldLeft(g, power) <= power.strainShowTicks;
    const shake =
      this.hitT > 0
        ? Math.sin(this.clock * 70) * 4 * (this.hitT / 0.6)
        : strained
          ? Math.sin(this.clock * 55) * 2
          : 0;
    const bob = g.walking ? Math.abs(Math.sin(g.clock / 5)) * -3 : 0;
    if (!this.sprite || !this.meta) {
      if (!this.hidden()) this.drawPlaceholder(g, def, power, crouched);
      return;
    }
    this.showFrame(this.pickFrame(g));
    const x = (this.defeatT >= 0 ? this.defeatAt.x : g.x) + shake;
    const sink = g.mode === 'opening' ? Math.max(0, 1 - g.clock / 50) * 70 : 0;
    const flip = g.facing < 0;
    const sy = crouched ? power.kneelH / power.bodyH : 1;
    this.sprite
      .setPosition(x, floor + bob + sink)
      .setFlipX(flip)
      .setScale(this.scale, this.scale * sy);
    this.glow
      ?.setPosition(x, floor + bob + sink)
      .setFlipX(flip)
      .setScale(this.glowBase, this.glowBase * sy);
    let alpha = 0.92;
    if (this.hidden()) alpha = 0;
    else if (this.entranceT >= 0) alpha = Math.min(0.92, this.entranceT / 0.5);
    else if (g.mode === 'opening') alpha = Math.min(0.92, g.clock / 30);
    else if (this.defeatT >= 0) {
      alpha = Math.max(0, 0.92 - Math.max(0, this.defeatT - 1.2) / 1.2);
    }
    this.sprite.setAlpha(alpha);
    const shell = twinLampProof(g) && g.mode !== 'rise' ? 1 : 0;
    const color =
      this.hitT > 0 || shell
        ? WHITE
        : g.mode === 'pinned'
          ? GOLD
          : g.mode === 'kneel'
            ? BRASS
            : g.mode === 'windup'
              ? STALL
              : STATIC;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    this.glow
      ?.setTint(color)
      .setAlpha(
        alpha *
          (shell || this.hitT > 0
            ? 0.45 + 0.15 * pulse
            : g.mode === 'pinned' || g.mode === 'windup'
              ? 0.3 + 0.2 * pulse
              : 0.1 + 0.08 * pulse)
      );
    // Static drips off its hands and heels as it walks.
    if (g.walking && Math.random() < 0.25) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 60,
        y: floor - 60 - Math.random() * 40,
        vx: 0,
        vy: 30,
        age: 0,
        life: 0.6,
        size: 2,
        color: STATIC,
      });
    }
  }

  /** Without its sheet: a hooded grey giant (never in play). */
  private drawPlaceholder(
    g: HollowTwinState,
    def: TwinPhaseDef,
    power: RiftWalkerPower,
    crouched: boolean
  ): void {
    const gfx = this.back;
    const h = crouched ? power.kneelH : power.bodyH;
    const floor = def.start.y;
    gfx.fillStyle(0x6b6a8f, 0.85);
    gfx.fillRoundedRect(
      g.x - power.bodyW / 2 + 16,
      floor - h + 50,
      power.bodyW - 32,
      h - 50,
      18
    );
    gfx.fillStyle(0xe6e3f5, 0.9);
    gfx.fillTriangle(
      g.x - 40,
      floor - h + 60,
      g.x + 40,
      floor - h + 60,
      g.x - g.facing * 30,
      floor - h
    );
    gfx.fillStyle(0x0b0a14, 1);
    gfx.fillCircle(g.x + g.facing * 6, floor - h + 50, 18);
  }

  /** Burn arc and steam, the scorch, the shell, the ankle ring, the crack. */
  private drawMarks(
    g: HollowTwinState,
    def: TwinPhaseDef,
    power: RiftWalkerPower
  ): void {
    const floor = def.start.y;
    const chest = { x: g.x, y: floor - power.bodyH * 0.55 };
    const f = this.front;
    if (g.burnTicks > 0) {
      const k = g.burnTicks / power.burnTicks;
      f.lineStyle(3, 0x161126, 0.5);
      f.strokeCircle(chest.x, chest.y, 30);
      f.lineStyle(3, WHITE, 0.95);
      f.beginPath();
      f.arc(chest.x, chest.y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      f.strokePath();
      if (Math.random() < 0.5)
        this.steam(g.x, floor - 40 - Math.random() * 120, 1);
    }
    const scorch = twinScorchLeft(g, power);
    if (scorch > 0 && g.scorch) {
      const lamp = (this.level.lamps ?? []).find(
        (l) => l.id === g.scorch?.lamp
      );
      const side = lamp && lamp.x < g.x ? -1 : 1;
      this.light.fillStyle(WHITE, 0.25 + 0.45 * scorch);
      this.light.fillEllipse(g.x + side * 26, floor - 96, 16, 46);
      // The scorch timer over its hood, draining.
      const top = { x: g.x, y: floor - power.bodyH - 18 };
      f.lineStyle(4, 0x161126, 0.6);
      f.strokeCircle(top.x, top.y, 11);
      f.lineStyle(4, WHITE, 0.95);
      f.beginPath();
      f.arc(
        top.x,
        top.y,
        11,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * scorch
      );
      f.strokePath();
    }
    if (twinLampProof(g) && g.mode !== 'rise') {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 5);
      f.lineStyle(2, WHITE, 0.35 + 0.3 * pulse);
      f.strokeEllipse(
        g.x,
        floor - power.bodyH / 2,
        power.bodyW + 10,
        power.bodyH + 6
      );
    }
    if (g.mode === 'kneel' || g.mode === 'pinned') {
      const ankle = twinAnklePoint(g, def, power);
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 7);
      f.fillStyle(IRON, 1);
      f.fillRoundedRect(ankle.x - 10, ankle.y - 6, 20, 14, 3);
      f.lineStyle(3, BRASS, 1);
      f.strokeCircle(ankle.x, ankle.y, 7);
      if (g.mode === 'kneel') {
        this.light.lineStyle(2, CYAN, 0.4 + 0.5 * pulse);
        this.light.strokeCircle(ankle.x, ankle.y, 12 + 6 * pulse);
      }
      // How long it stays down (kneel), or pinned.
      const left = twinHoldLeft(g, power);
      const total = g.mode === 'kneel' ? power.kneelTicks : power.tetherTicks;
      const top = { x: g.x, y: floor - power.kneelH - 16 };
      f.lineStyle(4, 0x161126, 0.6);
      f.strokeCircle(top.x, top.y, 11);
      f.lineStyle(4, g.mode === 'kneel' ? BRASS : GOLD, 0.95);
      f.beginPath();
      f.arc(
        top.x,
        top.y,
        11,
        -Math.PI / 2,
        -Math.PI / 2 + (Math.PI * 2 * left) / total
      );
      f.strokePath();
    }
    if (g.mode === 'pinned') {
      const crack = twinCrackPoint(g, def, power);
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
      this.light.fillStyle(GOLD, 0.35 + 0.3 * pulse);
      this.light.fillCircle(crack.x, crack.y, power.crack.radius + 6 * pulse);
      // The hourglass crack itself.
      f.fillStyle(GOLD, 1);
      f.fillTriangle(
        crack.x - 7,
        crack.y - 11,
        crack.x + 7,
        crack.y - 11,
        crack.x,
        crack.y
      );
      f.fillTriangle(
        crack.x - 7,
        crack.y + 11,
        crack.x + 7,
        crack.y + 11,
        crack.x,
        crack.y
      );
    }
  }

  /** Defeat: it shrinks to your size and pours up as gold sand. */
  private drawHomecoming(dtSec: number): void {
    const { x, y } = this.defeatAt;
    if (this.defeatT > 1 && this.defeatT < DEFEAT_SEC) {
      const k = Math.min(1, (this.defeatT - 1) / 1.2);
      // A runner-sized grey echo raising a hand where the giant stood.
      const h = 38;
      this.front.fillStyle(
        STALL,
        0.8 * (1 - Math.max(0, this.defeatT - 2.4) / 0.6)
      );
      this.front.fillRoundedRect(x - 10, y - h * k, 20, h * k, 6);
      this.front.fillTriangle(
        x - 12,
        y - h * k + 8,
        x + 12,
        y - h * k + 8,
        x - 4,
        y - h * k - 10 * k
      );
      if (Math.random() < 0.8) {
        this.sparks.push({
          x: x + (Math.random() - 0.5) * 24,
          y: y - Math.random() * 40,
          vx: (Math.random() - 0.5) * 30,
          vy: -120 - Math.random() * 160,
          age: 0,
          life: 1.2,
          size: 2 + Math.random() * 2,
          color: Math.random() < 0.3 ? WHITE : BRASS,
          puff: true,
        });
      }
    }
    void dtSec;
  }

  // ── Effects ────────────────────────────────────────────────────────────

  private drawRings(dtSec: number): void {
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += dtSec;
      const t = r.age / 0.7;
      if (t >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      this.front.lineStyle(5 * (1 - t) + 1, r.color, 0.8 * (1 - t));
      if (r.flat) {
        const w = (0.6 + 0.4 * t) * r.radius * 2;
        this.front.strokeEllipse(r.x, r.y, w, w * 0.15);
      } else {
        this.front.strokeCircle(r.x, r.y, 14 + t * r.radius);
      }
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
        s.vy *= 0.97;
        this.fx.fillStyle(s.color, 0.7 * (1 - k));
        this.fx.fillCircle(s.x, s.y, s.size * (1 + k));
      } else {
        s.vy += 420 * dtSec;
        this.light.fillStyle(s.color, 0.9 * (1 - k));
        this.light.fillRect(s.x, s.y, s.size, s.size);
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

  /** Static shards kicked up by a stomp. */
  private shards(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 60,
        y: y - 4,
        vx: (Math.random() - 0.5) * 260,
        vy: -120 - Math.random() * 200,
        age: 0,
        life: 0.5 + Math.random() * 0.4,
        size: 2 + Math.random() * 2,
        color: i % 3 === 0 ? GLASS : STATIC,
      });
    }
  }

  /** A puddle landing: drips falling into it. */
  private drip(x: number, y: number): void {
    for (let i = 0; i < 6; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 40,
        y: y - 40 - Math.random() * 30,
        vx: 0,
        vy: 60,
        age: 0,
        life: 0.35,
        size: 2,
        color: STATIC,
      });
    }
  }

  /** White steam where lamplight touches it. */
  private steam(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 50,
        y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 30,
        vy: -50 - Math.random() * 60,
        age: 0,
        life: 0.7 + Math.random() * 0.5,
        size: 3 + Math.random() * 3,
        color: WHITE,
        puff: true,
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
