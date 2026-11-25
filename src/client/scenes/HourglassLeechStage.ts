import * as Phaser from 'phaser';
import type { Loadout } from '../../shared/api';
import {
  afterimageFreezes,
  type RecordingDrainPower,
} from '../../shared/bosses';
import {
  leechBinds,
  leechBloated,
  leechGorged,
  leechMuzzleOpen,
  leechPhase,
  leechPower,
  leechReach,
  leechRim,
  leechRingPoint,
  leechSandLeft,
  leechStaggered,
  leechTetherLeft,
  leechWaves,
  type LeechPhaseDef,
  type LeechState,
} from '../../shared/hourglassLeech';
import type { LevelDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type ActorState,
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
  /** Sand grains fall; puffs grow and fade. */
  puff?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

/** A lurching body's afterimage: where it was, fading out. */
type Ghost = { x: number; y: number; age: number };

/** A drained echo's heap of sand, where it stood. */
type Heap = { x: number; y: number; age: number };

const SHEET = 'hourglass-leech';
/**
 * Cells of its supplementary sheet (it faces right): idle with gold sand
 * (0, 11, 13), crawl (2, 3), rearing (4), drinking in gold rings (5),
 * swollen (6, 7), reaching (8), writhing (9), spitting sand (10, 12),
 * collapse (14) and the toppled shell (15).
 */
const FRAME = {
  idle: [0, 11, 13, 11],
  crawl: [2, 3],
  rear: 4,
  drink: 5,
  swollen: [6, 7],
  reach: 8,
  writhe: 9,
  spit: 10,
  choke: 12,
  collapse: 14,
  heap: 15,
};
const COLLAPSE_SEC = 1.1;

const VIOLET = 0x8a4dff;
const VIOLET_DARK = 0x2a1440;
const GOLD = 0xe3b85a;
const GOLD_HOT = 0xffd166;
const BRASS = 0xc79a3a;
const BRASS_DARK = 0x8a6a2a;
const GLASS = 0xdff4ff;
const CYAN = 0x38e0ff;
const WHITE = 0xffffff;
const NECK = 0x3a3a7a;
const NECK_LIGHT = 0x7d86c9;

/**
 * Stage 58's boss on stage: the Great Hourglass, the Hourglass Leech on its
 * face (or on its top bulb), the sucker neck stretching to its brass ring
 * (cyan while it takes a hook), violet drink threads to every body in the
 * telegraph, the lurch (the vault dims violet while bodies trail cyan
 * afterimages), the sac (gold with its gulps while exposed, white rim after
 * a stagger), drained echoes' sand heaps, the muzzle's choke ring and the
 * Shattering on defeat. Presentation only: `hourglassLeech.ts` decides.
 */
export class HourglassLeechStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly tint: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: RecordingDrainPower | null;
  private frame = -1;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private hitT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private drinkT = -1;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private trails = new Map<number, Ghost[]>();
  private heaps: Heap[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  /** The run's loadout (relics stretch stagger and tether timers). */
  private loadout: Loadout | undefined;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = leechPower(level);
    this.back = scene.add.graphics().setDepth(8.4);
    this.fx = scene.add.graphics().setDepth(15.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.tint = scene.add.graphics().setDepth(21);

    const meta = bossFrameMeta[SHEET] ?? null;
    if (!meta || !scene.textures.exists(`boss-${SHEET}-f0`)) return;
    this.meta = meta;
    // Its cells hold a ~440 px figure: 200 world px is ≈ 0.45× (≤ 0.5×).
    this.scale = (level.boss?.height ?? 200) / Math.max(1, meta.figureHeight);
    const smallW = Math.ceil(meta.width / meta.glowScale);
    const smallH = Math.ceil(meta.height / meta.glowScale);
    const glowW = smallW + meta.glowPad * 2;
    const glowH = smallH + meta.glowPad * 2;
    this.glow = scene.add
      .image(0, 0, `boss-${SHEET}-g0`)
      .setOrigin(
        (meta.glowPad + smallW / 2) / glowW,
        (meta.glowPad + meta.baseline / meta.glowScale) / glowH
      )
      .setScale(this.scale * (meta.width / smallW))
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

  /** It crawls round onto its perch and rears under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** You died: it gapes at you. */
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
    const g = sim.leech;
    const power = this.power;
    const def = g ? leechPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;
    switch (kind) {
      case 'leech-telegraph':
        soundManager.playClockTick();
        this.floatLabel('IT THIRSTS', def.mouth.x, def.mouth.y - 50, '#b98cff');
        break;
      case 'leech-drink':
        this.drinkT = 0;
        this.trails.clear();
        soundManager.playTimeStop();
        this.rings.push({ ...def.mouth, age: 0, color: VIOLET, radius: 220 });
        this.floatLabel(
          def.banquet
            ? `BITE — ${a ?? '0'}/${def.banquet.gorgeDrinks} MEALS`
            : `DRINK — ${a ?? '0'} SECOND${a === '1' ? '' : 'S'}`,
          def.mouth.x,
          def.mouth.y - 50,
          '#b98cff'
        );
        break;
      // Daily 49: each echo it bit skips 2 s; the sac gorges, or it doesn't.
      case 'leech-bite': {
        const ghost = sim.ghosts[Number(a)];
        if (!ghost) break;
        const x = ghost.x + ACTOR_WIDTH / 2;
        this.rings.push({
          x,
          y: ghost.y + 19,
          age: 0,
          color: VIOLET,
          radius: 40,
        });
        this.floatLabel('−2 s', x, ghost.y - 16, '#b98cff');
        break;
      }
      case 'leech-gorge':
        this.rings.push({ ...def.sac, age: 0, color: GOLD_HOT, radius: 70 });
        break;
      case 'leech-hungry':
        this.floatLabel(
          `NOT ENOUGH — ${a ?? '0'}/${def.banquet?.gorgeDrinks ?? 2}`,
          def.sac.x,
          def.sac.y - 40,
          '#d98c9a'
        );
        break;
      case 'leech-shackled': {
        soundManager.playSwitchOn();
        const ring = leechRingPoint(g, def, power);
        this.rings.push({ ...ring, age: 0, color: BRASS, radius: 60 });
        this.floatLabel('SHACKLED', ring.x, ring.y - 30, '#e3b85a');
        break;
      }
      case 'clone-sanded': {
        const ghost = sim.ghosts[Number(a)];
        if (!ghost) break;
        const x = ghost.x + ACTOR_WIDTH / 2;
        this.heaps.push({ x, y: ghost.y + ACTOR_HEIGHT, age: 0 });
        this.sand(x, ghost.y + ACTOR_HEIGHT / 2, 24);
        soundManager.playCrumbleFall();
        this.floatLabel('TAKEN BY THE SAND', x, ghost.y - 8, '#e3b85a');
        break;
      }
      case 'leech-bloat':
        this.rings.push({ ...def.sac, age: 0, color: GOLD_HOT, radius: 60 });
        break;
      case 'leech-lurch-end':
        soundManager.playClockTick();
        break;
      case 'clone-drained': {
        const ghost = sim.ghosts[Number(a)];
        if (!ghost) break;
        const x = ghost.x + ACTOR_WIDTH / 2;
        const feet = ghost.y + ACTOR_HEIGHT;
        this.heaps.push({ x, y: feet, age: 0 });
        this.sand(x, ghost.y + ACTOR_HEIGHT / 2, 28);
        soundManager.playCrumbleFall();
        this.floatLabel('DRAINED TO SAND', x, ghost.y - 8, '#e3b85a');
        break;
      }
      case 'leech-muzzled': {
        const ring = leechRingPoint(g, def, power);
        soundManager.playSwitchOn();
        this.rings.push({ ...ring, age: 0, color: BRASS, radius: 40 });
        this.floatLabel('MUZZLED', ring.x, ring.y - 26, '#e3b85a');
        break;
      }
      case 'leech-ripped':
      case 'leech-tore': {
        soundManager.playRopeSnap();
        const ring = leechRingPoint(g, def, power);
        this.burst(ring.x, ring.y, 10, VIOLET, 160);
        if (kind === 'leech-ripped') {
          this.floatLabel('RIPPED FREE', ring.x, ring.y - 30, '#ff9a5a');
        }
        break;
      }
      case 'leech-burst':
        this.hitT = 0.4;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.sand(def.sac.x, def.sac.y, 14);
        this.floatLabel(
          `GULP BURST — ${b ?? '0'} SEAL${b === '1' ? '' : 'S'}`,
          def.sac.x,
          def.sac.y - 40,
          '#ffd166'
        );
        break;
      case 'leech-stagger':
        this.hitT = 0.5;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(240, 0.006);
        this.rings.push({ ...def.sac, age: 0, color: GOLD_HOT, radius: 120 });
        this.sand(def.sac.x, def.sac.y, 18);
        break;
      case 'leech-strike':
        soundManager.playBossHit();
        this.floatLabel('×2 STRIKE', def.sac.x, def.sac.y - 60, '#ffd166');
        break;
      case 'leech-snap': {
        soundManager.playArrowSnap();
        const say: Record<string, string> = {
          shut: 'GREY SAC — LET IT DRINK',
          dry: 'IT HASN’T DRUNK YET',
          bound: 'YOUR CHAIN IS ON IT — A FREE HAND MUST SHOOT',
          rim: 'WHITE RIM',
          back: 'ITS BACK — SHOOT THE SIDE IT FACES',
          stranger: 'ONLY AN ECHO IT DRANK CAN BURST IT',
        };
        if (a === 'shut' && def.banquet) say.shut = 'NOT GORGED';
        const text = a ? say[a] : undefined;
        if (text) this.floatLabel(text, def.sac.x, def.sac.y - 34, '#ffffff');
        break;
      }
      case 'leech-defeated':
        this.defeatT = 0;
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.shake(520, 0.01);
        this.scene.cameras.main.flash(260, 255, 255, 255);
        this.rings.push({ ...def.sac, age: 0, color: GOLD_HOT, radius: 320 });
        this.fountain(def.sac.x, def.sac.y);
        this.floatLabel(
          'The Great Hourglass — shattered.',
          def.sac.x,
          def.sac.y - 120,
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
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    if (this.drinkT >= 0) this.drinkT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    this.tint.clear();
    const g = sim.leech;
    const power = this.power;
    const def = g ? leechPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;

    this.drawHourglass(g);
    const live = sim.status === 'running' && !g.defeated && !g.broken;
    if (live && g.mode === 'telegraph') this.drawThreads(sim, g, def, power);
    if (
      live &&
      (g.mode === 'telegraph' || g.mode === 'muzzled' || g.mode === 'feeding')
    ) {
      this.drawSucker(sim, g, def, power);
    }
    this.drawLeech(sim, g, def, power);
    if (live) this.drawSac(g, def, power);
    if (live) this.drawSandBars(sim);
    if (live) this.drawBound(sim);
    if (live && def.banquet) this.drawWaves(sim);
    if (live && this.level.boss?.afterimage) this.drawAfterimage(sim, view);
    this.drawLurch(sim, g, view, dtSec);
    this.drawHeaps(dtSec);

    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xffe2c4, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  // ── The Great Hourglass (code-drawn: its set piece can't be 700 px) ────

  private drawHourglass(g: LeechState): void {
    const gfx = this.back;
    const x0 = 860;
    const x1 = 1060;
    const cx = (x0 + x1) / 2;
    const cracked = this.defeatT >= 0;
    // The top bulb: pale glass with gold sand frozen mid-fall.
    gfx.fillStyle(GLASS, cracked ? 0.06 : 0.12);
    gfx.fillTriangle(x0 + 6, 100, x1 - 6, 100, cx, 352);
    gfx.lineStyle(2, GLASS, cracked ? 0.25 : 0.45);
    gfx.strokeTriangle(x0 + 6, 100, x1 - 6, 100, cx, 352);
    if (!cracked) {
      gfx.fillStyle(GOLD, 0.55);
      gfx.fillTriangle(x0 + 40, 120, x1 - 40, 120, cx, 260);
      gfx.fillStyle(GOLD_HOT, 0.6);
      gfx.fillRect(cx - 1.5, 260, 3, 92);
    } else {
      // The Shattering: cracks, and the sand pours the wrong way.
      gfx.lineStyle(2, WHITE, 0.8);
      gfx.lineBetween(cx - 60, 130, cx + 10, 250);
      gfx.lineBetween(cx + 50, 120, cx - 20, 230);
      const k = Math.min(1, this.defeatT / 3);
      gfx.fillStyle(VIOLET_DARK, 0.6 * k);
      gfx.fillRect(x0, 700 - 40 * k, x1 - x0, 60);
    }
    // Brass posts and the top disc's numerals ring.
    gfx.fillStyle(BRASS_DARK, 0.9);
    gfx.fillRect(x0 - 4, 100, 10, 260);
    gfx.fillRect(x1 - 6, 100, 10, 260);
    gfx.lineStyle(3, BRASS, 0.9);
    gfx.strokeRect(x0, 60, x1 - x0, 40);
    gfx.lineStyle(2, BRASS, 0.7);
    gfx.strokeRect(x0, 360, x1 - x0, 340);
    // The waist collar and the lower bulb's sand.
    gfx.fillStyle(GOLD, cracked ? 0.2 : 0.35);
    gfx.fillTriangle(x0 + 20, 690, x1 - 20, 690, cx, 470);
    gfx.lineStyle(2, GLASS, 0.3);
    gfx.lineBetween(x0 + 10, 370, cx, 450);
    gfx.lineBetween(x1 - 10, 370, cx, 450);
    gfx.lineBetween(cx, 450, x0 + 10, 690);
    gfx.lineBetween(cx, 450, x1 - 10, 690);
    void g;
  }

  // ── The Leech ──────────────────────────────────────────────────────────

  private pickFrame(
    sim: SimulationState,
    g: LeechState,
    def: LeechPhaseDef,
    power: RecordingDrainPower
  ): number {
    const t = sim.tick;
    if (this.defeatT >= 0) {
      return this.defeatT < COLLAPSE_SEC ? FRAME.collapse : FRAME.heap;
    }
    if (this.entranceT >= 0) {
      if (this.entranceT < 1.2) {
        return FRAME.crawl[Math.floor(this.entranceT / 0.3) % 2] ?? 2;
      }
      if (this.entranceT < 2) return FRAME.rear;
      this.entranceT = -1;
    }
    if (this.brokenT >= 0 || g.broken) {
      return FRAME.crawl[Math.floor(this.clock / 0.3) % 2] ?? 2;
    }
    if (leechStaggered(g, power, this.loadout) || this.hitT > 0)
      return FRAME.spit;
    if (g.lurch > 0) return FRAME.drink;
    if (def.banquet && leechGorged(g, def.banquet)) {
      return FRAME.swollen[Math.floor(t / 6) % 2] ?? 6;
    }
    if (g.mode === 'feeding') return FRAME.drink;
    if (g.mode === 'muzzled') {
      return Math.floor(t / 10) % 2 === 0 ? FRAME.writhe : FRAME.choke;
    }
    if (g.mode === 'telegraph') {
      return leechReach(g, power) < 1 ? FRAME.rear : FRAME.reach;
    }
    if (!def.banquet && leechBloated(g)) {
      return FRAME.swollen[Math.floor(t / 20) % 2] ?? 6;
    }
    if (this.tauntT > 0) return FRAME.spit;
    return FRAME.idle[Math.floor(t / 18) % FRAME.idle.length] ?? 0;
  }

  private drawLeech(
    sim: SimulationState,
    g: LeechState,
    def: LeechPhaseDef,
    power: RecordingDrainPower
  ): void {
    const hidden = this.awaitingEntrance;
    const strained =
      g.mode === 'muzzled' &&
      leechTetherLeft(g, power, this.loadout) <= power.strainShowTicks;
    const shake =
      this.hitT > 0
        ? Math.sin(this.clock * 70) * 4 * (this.hitT / 0.5)
        : strained
          ? Math.sin(this.clock * 55) * 2
          : 0;
    if (!this.sprite || !this.meta) {
      if (!hidden) this.drawPlaceholder(def);
      return;
    }
    this.showFrame(this.pickFrame(sim, g, def, power));
    // Daily 49: it turns toward the side it faces for each gorge.
    const flip = (def.banquet ? g.face : def.facing) < 0;
    const melt = this.defeatT >= 0 ? Math.min(60, this.defeatT * 40) : 0;
    this.sprite
      .setPosition(def.feet.x + shake, def.feet.y + melt)
      .setFlipX(flip);
    this.glow
      ?.setPosition(def.feet.x + shake, def.feet.y + melt)
      .setFlipX(flip);
    let alpha = 1;
    if (hidden) alpha = 0;
    else if (this.entranceT >= 0) alpha = Math.min(1, this.entranceT / 0.4);
    else if (this.defeatT >= COLLAPSE_SEC + 1.6) {
      alpha = Math.max(0.5, 1 - (this.defeatT - COLLAPSE_SEC - 1.6) / 2);
    }
    this.sprite.setAlpha(alpha);
    const open = def.banquet
      ? leechGorged(g, def.banquet)
      : leechBloated(g) || leechMuzzleOpen(g, def);
    const color =
      this.hitT > 0
        ? WHITE
        : g.lurch > 0 || g.mode === 'telegraph'
          ? VIOLET
          : open
            ? GOLD_HOT
            : NECK_LIGHT;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    this.glow
      ?.setTint(color)
      .setAlpha(
        alpha *
          (open || g.lurch > 0 || g.mode === 'telegraph'
            ? 0.35 + 0.2 * pulse
            : 0.08 + 0.08 * pulse)
      );
  }

  /** Without its sheet: a violet slug with a brass hourglass (never in play). */
  private drawPlaceholder(def: LeechPhaseDef): void {
    const gfx = this.back;
    gfx.fillStyle(NECK, 0.95);
    gfx.fillEllipse(def.feet.x, def.feet.y - 50, 300, 100);
    gfx.fillStyle(BRASS, 0.9);
    gfx.fillRect(def.feet.x - def.facing * 90 - 30, def.feet.y - 190, 60, 110);
  }

  /** Violet threads of beads from its mouth to every body it will drink. */
  private drawThreads(
    sim: SimulationState,
    g: LeechState,
    def: LeechPhaseDef,
    power: RecordingDrainPower
  ): void {
    const k = Math.min(1, (g.clock - g.modeAt) / power.telegraph);
    // Daily 49: its bite drinks clean echoes only, never you.
    const bodies: ActorState[] = def.banquet
      ? sim.ghosts.filter((x) => x.alive && x.strain === 'none')
      : [sim.player, ...sim.ghosts.filter((x) => x.alive)];
    for (const a of bodies) {
      if (!a.alive) continue;
      const to = { x: a.x + ACTOR_WIDTH / 2, y: a.y + ACTOR_HEIGHT / 2 };
      const n = 14;
      for (let i = 1; i < n; i += 1) {
        const s = i / n;
        if (s > k) break;
        const wob = Math.sin(this.clock * 6 + i * 0.9) * 6 * (1 - s);
        const x = def.mouth.x + (to.x - def.mouth.x) * s;
        const y = def.mouth.y + (to.y - def.mouth.y) * s + wob;
        this.light.fillStyle(VIOLET, 0.45);
        this.light.fillCircle(x, y, 3);
        this.light.fillStyle(WHITE, 0.5);
        this.light.fillCircle(x, y, 1.2);
      }
    }
  }

  /** The stretching neck, the brass collar ring, and the muzzle's choke ring. */
  private drawSucker(
    sim: SimulationState,
    g: LeechState,
    def: LeechPhaseDef,
    power: RecordingDrainPower
  ): void {
    const ring = leechRingPoint(g, def, power);
    const gfx = this.fx;
    const dx = ring.x - def.mouth.x;
    const dy = ring.y - def.mouth.y;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      gfx.lineStyle(16, NECK, 0.95);
      gfx.lineBetween(def.mouth.x, def.mouth.y, ring.x, ring.y);
      gfx.lineStyle(5, NECK_LIGHT, 0.6);
      gfx.lineBetween(def.mouth.x, def.mouth.y - 3, ring.x, ring.y - 3);
      // The lamprey mouth at the end of the neck.
      const ux = dx / len;
      const uy = dy / len;
      gfx.fillStyle(0x4a1a2a, 1);
      gfx.fillCircle(ring.x + ux * 14, ring.y + uy * 14, 11);
      gfx.lineStyle(2, 0xefe6cf, 0.9);
      gfx.strokeCircle(ring.x + ux * 14, ring.y + uy * 14, 11);
    }
    const hookable = Boolean(
      sim.shackles?.find((s) => s.id === 'sucker-ring')?.hookable
    );
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 12);
    gfx.lineStyle(4, BRASS, 1);
    gfx.strokeCircle(ring.x, ring.y, 8);
    if (hookable) {
      this.light.lineStyle(3, CYAN, 0.5 + 0.4 * pulse);
      this.light.strokeCircle(ring.x, ring.y, 13 + 3 * pulse);
    }
    if (g.mode === 'muzzled') {
      const frac = Math.min(
        1,
        leechTetherLeft(g, power, this.loadout) / power.tetherTicks
      );
      gfx.lineStyle(3, 0xff9a5a, 0.9);
      gfx.beginPath();
      gfx.arc(
        ring.x,
        ring.y,
        20,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * frac,
        false
      );
      gfx.strokePath();
    }
  }

  /** The sac: grey, gold with its gulps, flashing, or rimmed white. */
  private drawSac(
    g: LeechState,
    def: LeechPhaseDef,
    power: RecordingDrainPower
  ): void {
    const r = power.sacRadius;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 5);
    if (def.banquet) {
      // Daily 49: gold only while gorged; a dull red pulse while it's empty.
      if (leechGorged(g, def.banquet)) {
        this.light.fillStyle(GOLD_HOT, 0.3 + 0.2 * pulse);
        this.light.fillCircle(def.sac.x, def.sac.y, r + 8);
        this.front.lineStyle(3, GOLD_HOT, 1);
        this.front.strokeCircle(def.sac.x, def.sac.y, r);
      } else {
        this.front.lineStyle(2, 0xa83a4a, 0.35 + 0.25 * pulse);
        this.front.strokeCircle(def.sac.x, def.sac.y, r);
      }
      // The side it faces: a small chevron on the sac's front.
      const fx = def.sac.x + g.face * (r + 8);
      this.front.fillStyle(GOLD, 0.8);
      this.front.fillTriangle(
        fx,
        def.sac.y,
        fx - g.face * 8,
        def.sac.y - 6,
        fx - g.face * 8,
        def.sac.y + 6
      );
      return;
    }
    const open =
      (leechBloated(g) || leechMuzzleOpen(g, def)) &&
      !leechStaggered(g, power, this.loadout) &&
      !leechRim(g, power, this.loadout);
    if (leechRim(g, power, this.loadout)) {
      this.front.lineStyle(3, WHITE, 0.85);
      this.front.strokeCircle(def.sac.x, def.sac.y, r);
      return;
    }
    if (!open) return;
    this.light.fillStyle(GOLD_HOT, 0.18 + 0.12 * pulse);
    this.light.fillCircle(def.sac.x, def.sac.y, r + 6);
    this.front.lineStyle(3, GOLD_HOT, 0.75 + 0.25 * pulse);
    this.front.strokeCircle(def.sac.x, def.sac.y, r);
    // One pip per gulp it holds.
    for (let i = 0; i < g.gulps; i += 1) {
      const x = def.sac.x + (i - (g.gulps - 1) / 2) * 12;
      this.front.fillStyle(GOLD_HOT, 1);
      this.front.fillCircle(x, def.sac.y - r - 10, 4);
    }
  }

  /** A sand bar over each echo: how much of its recording is left. */
  private drawSandBars(sim: SimulationState): void {
    sim.ghosts.forEach((ghost, i) => {
      if (!ghost.alive) return;
      const left = leechSandLeft(sim, i);
      const x = ghost.x - 2;
      const y = ghost.y - 10;
      const w = ACTOR_WIDTH + 4;
      this.front.fillStyle(0x0b0719, 0.6);
      this.front.fillRect(x, y, w, 4);
      this.front.fillStyle(left > 0 ? GOLD : 0x8a8070, 1);
      this.front.fillRect(x, y, Math.max(1, w * left), 4);
    });
  }

  /** Daily 49: its sand waves, gold walls of grit running along the floor. */
  private drawWaves(sim: SimulationState): void {
    for (const w of leechWaves(sim)) {
      this.front.fillStyle(GOLD, 0.75);
      this.front.fillRect(w.x, w.y + 8, w.w, w.h - 8);
      this.front.fillStyle(GOLD_HOT, 0.9);
      const crest = Math.sin(this.clock * 18) * 3;
      this.front.fillEllipse(w.x + w.w / 2, w.y + 8 + crest, w.w, 14);
      if (Math.random() < 0.5) {
        this.sparks.push({
          x: w.x + Math.random() * w.w,
          y: w.y + 6,
          vx: (Math.random() - 0.5) * 60,
          vy: -40 - Math.random() * 60,
          age: 0,
          life: 0.5,
          size: 1.6,
          color: GOLD,
        });
      }
    }
  }

  /**
   * Daily 49: the Lagwarden's afterimage, a faint clock face over the vault
   * that keeps his beat; while it holds the echoes the vault tints blue.
   */
  private drawAfterimage(sim: SimulationState, view: ViewRect): void {
    const p = this.level.boss?.afterimage;
    if (!p) return;
    const frozen = afterimageFreezes(p, sim.tick) && sim.ghosts.length > 0;
    const cx = view.x + view.width / 2;
    const cy = view.y + 90;
    const r = 46;
    this.back.lineStyle(3, 0x9fd3ff, frozen ? 0.55 : 0.2);
    this.back.strokeCircle(cx, cy, r);
    // One hand sweeps a turn per pulse; it stops while time is stopped.
    const cycle =
      sim.tick < p.openingHoldTicks
        ? 0
        : ((sim.tick - p.openingHoldTicks) % p.pulseEveryTicks) /
          p.pulseEveryTicks;
    const ang = -Math.PI / 2 + cycle * Math.PI * 2;
    this.back.lineBetween(
      cx,
      cy,
      cx + Math.cos(ang) * (r - 8),
      cy + Math.sin(ang) * (r - 8)
    );
    if (frozen) {
      this.tint.fillStyle(0x6fb6ff, 0.08);
      this.tint.fillRect(view.x, view.y, view.width, view.height);
      for (const ghost of sim.ghosts) {
        if (!ghost.alive) continue;
        this.light.lineStyle(2, 0x9fd3ff, 0.6);
        this.light.strokeRect(
          ghost.x - 3,
          ghost.y - 3,
          ACTOR_WIDTH + 6,
          ACTOR_HEIGHT + 6
        );
      }
    }
  }

  /** A brass padlock glyph over anyone whose chain is on its ring. */
  private drawBound(sim: SimulationState): void {
    const mark = (a: ActorState, owner: number): void => {
      if (!a.alive || !leechBinds(sim, owner)) return;
      const x = a.x + ACTOR_WIDTH / 2;
      const y = a.y - 18;
      this.front.lineStyle(2, BRASS, 0.9);
      this.front.strokeCircle(x, y - 4, 4);
      this.front.fillStyle(BRASS, 0.9);
      this.front.fillRect(x - 5, y - 2, 10, 7);
    };
    mark(sim.player, -1);
    sim.ghosts.forEach((g, i) => mark(g, i));
  }

  /** The lurch: the vault dims violet; bodies trail cyan afterimages. */
  private drawLurch(
    sim: SimulationState,
    g: LeechState,
    view: ViewRect,
    dtSec: number
  ): void {
    const lurching = g.lurch > 0;
    if (lurching) {
      const k = Math.min(1, (this.drinkT < 0 ? 1 : this.drinkT) / 0.2);
      this.tint.fillStyle(VIOLET_DARK, 0.28 * k);
      this.tint.fillRect(view.x, view.y, view.width, view.height);
      const bodies: Array<[number, ActorState]> = [
        [-1, sim.player],
        ...sim.ghosts.map((x, i): [number, ActorState] => [i, x]),
      ];
      for (const [key, a] of bodies) {
        if (!a.alive) continue;
        const list = this.trails.get(key) ?? [];
        const last = list[list.length - 1];
        if (!last || Math.hypot(last.x - a.x, last.y - a.y) > 6) {
          list.push({ x: a.x, y: a.y, age: 0 });
        }
        this.trails.set(key, list);
      }
    }
    for (const [key, list] of this.trails) {
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const ghost = list[i]!;
        ghost.age += dtSec;
        const life = lurching ? 0.45 : 0.25;
        if (ghost.age >= life) {
          list.splice(i, 1);
          continue;
        }
        const a = 0.35 * (1 - ghost.age / life);
        this.light.fillStyle(CYAN, a);
        this.light.fillRoundedRect(
          ghost.x + 3,
          ghost.y + 2,
          ACTOR_WIDTH - 6,
          ACTOR_HEIGHT - 4,
          6
        );
      }
      if (list.length === 0) this.trails.delete(key);
    }
  }

  /** Heaps of sand where drained echoes stood. */
  private drawHeaps(dtSec: number): void {
    for (const h of this.heaps) {
      h.age += dtSec;
      const k = Math.min(1, h.age / 0.4);
      this.back.fillStyle(0xb79a63, 0.9);
      this.back.fillEllipse(h.x, h.y - 6 * k, 40 * k, 14 * k);
      this.back.fillStyle(CYAN, Math.max(0, 0.8 - h.age * 0.6));
      this.back.fillCircle(h.x + 6, h.y - 10 * k, 2);
    }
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
      this.front.strokeCircle(r.x, r.y, 14 + t * r.radius);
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

  /** Gold sand spilling (gulps, staggers, drained echoes). */
  private sand(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * 140,
        vy: -60 - Math.random() * 120,
        age: 0,
        life: 0.6 + Math.random() * 0.6,
        size: 2 + Math.random() * 2,
        color: i % 4 === 0 ? GOLD_HOT : GOLD,
      });
    }
  }

  /** The burst: every second it ever stole sprays out as gold sand. */
  private fountain(x: number, y: number): void {
    for (let i = 0; i < 90; i += 1) {
      this.sparks.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 260,
        vy: -200 - Math.random() * 320,
        age: 0,
        life: 1 + Math.random() * 1.2,
        size: 2 + Math.random() * 3,
        color: i % 5 === 0 ? WHITE : i % 2 === 0 ? GOLD_HOT : GOLD,
      });
    }
    this.burst(x, y, 24, CYAN, 260);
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
    this.tint.destroy();
    this.sprite?.destroy();
    this.glow?.destroy();
  }
}
