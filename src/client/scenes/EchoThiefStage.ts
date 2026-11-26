import * as Phaser from 'phaser';
import type { HijackPower } from '../../shared/bosses';
import {
  heistGloat,
  heistHauling,
  heistRingUp,
  heistTheftDue,
  heistWindowLeft,
  heistWindowOpen,
  sackBox,
  thiefDropLeft,
  thiefExposed,
  thiefFace,
  thiefHasLoot,
  thiefMouthOpen,
  thiefNextSeal,
  thiefPhase,
  thiefPower,
  thiefRimmed,
  thiefRingOffered,
  thiefTetherLeft,
  thiefTheftDue,
  type ThiefHeistDef,
  type ThiefPhaseDef,
  type ThiefState,
} from '../../shared/echoThief';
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
  /** Wisps and smoke drift up and grow; sparks fall. */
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

/** A freed wisp flying up out of the sack. */
type Wisp = { x: number; y: number; vx: number; vy: number; age: number };

/** A claw slash: three streaks in a crescent, fading. */
type Slash = { x: number; y: number; dir: -1 | 1; age: number; reach: number };

const SHEET = 'echo-thief';
/**
 * Cells of his main sheet (standard order, facing right; cleaned of its
 * labels): idle (0–1; 2–3 exhale a wisp while he holds loot), emerge (4),
 * rise (5), roar (6), taunt (7, the gloat), wind-up (8, the sack low in
 * front), charged (9, the inhale), cast (10, the sack flung open), recover
 * (11), hit (12), enraged (13, no sack), collapse (14), disintegrate (15).
 */
const FRAME = {
  idle: [0, 1],
  idleLoot: [0, 1, 2, 3],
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
  gone: 15,
};
const DEFEAT_SEC = 3.2;

const VIOLET = 0x8a4dff;
const VIOLET_LIGHT = 0xc9a6ff;
const BRASS = 0xe3b85a;
const BRASS_DARK = 0xb8893a;
const CYAN = 0x38e0ff;
const WISP = 0x9ff3ff;
const GOLD = 0xffd166;
const WHITE = 0xffffff;
const BURLAP = 0x8c6e4a;
const BURLAP_DARK = 0x5a4430;
const INK = 0x1c1640;
const RED = 0xff5a5a;

/**
 * Stage 80's boss on stage: the Echo Thief (his cleaned main sheet,
 * mirrored to face his quarry), and everything code-drawn around him: the
 * violet thread a theft snakes toward its echo, the taut threads to his
 * puppets and their violet tint, the claw's wind-up arc and slash, the
 * Bag's 180 px reach on the floor, the brass drawstring ring (a cyan pulse
 * while it takes a hook), the Sack-bound tether timer, the gold face, the
 * white rim, the dropped sack (gold when it can be touched, a gold mouth
 * when it takes the Resonance), freed wisps, and his defeat as a burst of
 * wisps going home. Presentation only: `echoThief.ts` decides.
 */
export class EchoThiefStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly glowBase: number = 1;
  private readonly power: HijackPower | null;
  private frame = -1;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private hitT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private defeatAt = { x: 0, y: 0, facing: 1 as -1 | 1 };
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private wisps: Wisp[] = [];
  private slashes: Slash[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  /** Daily 78: the belt clock's readout. */
  private beltClock: Phaser.GameObjects.Text | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = thiefPower(level);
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
    // His cells hold a ≈ 460 px figure: 190 world px is ≈ 0.41× (≤ 0.5×).
    this.scale = (level.boss?.height ?? 190) / Math.max(1, meta.figureHeight);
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

  /** He steps out of black smoke under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** You died: he beckons, grinning. */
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
    const g = sim.thief;
    const power = this.power;
    const def = g ? thiefPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;
    // Daily 78: a Heist's own events.
    if (def.heist) {
      this.onHeistEvent(kind ?? '', a, sim, g, def.heist);
      return;
    }
    const floor = def.floorY;
    const head = floor - power.bodyH - 12;
    switch (kind) {
      case 'thief-mark':
        soundManager.playClockTick();
        break;
      case 'thief-theft': {
        const ghost = sim.ghosts[Number(a)];
        soundManager.playDevour();
        if (ghost) {
          const cx = ghost.x + ACTOR_WIDTH / 2;
          this.rings.push({
            x: cx,
            y: ghost.y + ACTOR_HEIGHT / 2,
            age: 0,
            color: VIOLET,
            radius: 50,
          });
          this.floatLabel(
            `STOLEN — ${(b ?? '').toUpperCase()}`,
            cx,
            ghost.y - 10,
            '#c9a6ff'
          );
        }
        break;
      }
      case 'thief-sniff':
        this.floatLabel('*SNIFF* — NOTHING IN SIGHT', g.x, head, '#c9c4dc');
        break;
      case 'thief-gloat':
        soundManager.playBossLaugh();
        this.floatLabel('GLOATING — FACE GOLD', g.x, head, '#ffd166');
        break;
      case 'thief-claw':
        soundManager.playHoundGrowl();
        break;
      case 'thief-swipe':
        soundManager.playArrowSnap();
        this.slashes.push({
          x: g.x,
          y: floor - 70,
          dir: g.facing,
          age: 0,
          reach: power.claw.reach,
        });
        break;
      case 'thief-snatch':
        soundManager.playBossRoar();
        this.floatLabel('SNATCH — HOOK THE RING', g.x, head, '#e3b85a');
        break;
      case 'thief-bag':
        soundManager.playBossRoar();
        this.floatLabel('BAG — PIN IT OR GET CLEAR', g.x, head, '#e3b85a');
        break;
      case 'thief-swing':
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(160, 0.005);
        this.slashes.push({
          x: g.x,
          y: floor - 30,
          dir: g.facing,
          age: 0,
          reach: def.bag?.reach ?? 180,
        });
        break;
      case 'thief-bound':
        soundManager.playSwitchOn();
        this.rings.push({ ...g.ring, age: 0, color: BRASS, radius: 40 });
        this.floatLabel('SACK-BOUND — SHOOT HIS FACE', g.x, head, '#ffd166');
        break;
      case 'thief-tore':
      case 'thief-ripped':
        soundManager.playRopeSnap();
        this.burst(g.ring.x, g.ring.y, 8, BRASS, 140);
        break;
      case 'thief-snap': {
        const face = thiefFace(g, def, power);
        if (a === 'rim') {
          this.floatLabel('WHITE RIM', face.x, face.y - 20, '#ffffff');
        } else if (a === 'shut') {
          this.floatLabel('NOT NOW', face.x, face.y - 20, '#c9c4dc');
        } else if (a === 'mouth') {
          this.floatLabel(
            'TOUCH THE SACK FIRST',
            g.sackX,
            floor - 50,
            '#c9c4dc'
          );
        }
        break;
      }
      case 'thief-stagger': {
        const face = thiefFace(g, def, power);
        this.hitT = 0.6;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(220, 0.007);
        this.rings.push({ ...face, age: 0, color: GOLD, radius: 110 });
        this.burst(face.x, face.y, 22, GOLD, 220);
        break;
      }
      case 'thief-thread-snap': {
        const ghost = sim.ghosts[Number(a)];
        if (ghost) {
          this.burst(
            ghost.x + ACTOR_WIDTH / 2,
            ghost.y + 8,
            10,
            VIOLET_LIGHT,
            120
          );
        }
        break;
      }
      case 'thief-drop':
        this.floatLabel(
          g.lootAtDrop ? 'SACK DROPPED — ROB IT' : 'SACK DROPPED',
          Number(a ?? g.sackX),
          floor - 60,
          g.lootAtDrop ? '#9ff3ff' : '#c9c4dc'
        );
        this.puffs(Number(a ?? g.sackX), floor - 20, 10, WISP);
        break;
      case 'thief-touch':
        soundManager.playKeyPickup();
        for (let i = 0; i < 3; i += 1) {
          this.wisps.push({
            x: g.sackX + (i - 1) * 8,
            y: floor - 30,
            vx: (i - 1) * 40,
            vy: -220 - i * 30,
            age: 0,
          });
        }
        this.floatLabel('YOUR WISP — FREED', g.sackX, floor - 70, '#9ff3ff');
        break;
      case 'thief-mouth':
        soundManager.playOrganChord();
        this.rings.push({
          x: g.sackX,
          y: floor - power.sack.mouthUp,
          age: 0,
          color: GOLD,
          radius: 160,
        });
        break;
      case 'thief-regrab':
        soundManager.playBossLaugh();
        break;
      case 'thief-defeated':
        this.defeatT = 0;
        this.defeatAt = { x: g.x, y: floor, facing: g.facing };
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.flash(260, 220, 250, 255);
        for (let i = 0; i < 18; i += 1) {
          const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
          const v = 160 + Math.random() * 160;
          this.wisps.push({
            x: g.sackX,
            y: floor - 30,
            vx: Math.cos(ang) * v,
            vy: Math.sin(ang) * v,
            age: 0,
          });
        }
        this.floatLabel(
          'The Echo Thief — robbed blind.',
          g.x,
          floor - power.bodyH - 50,
          '#ffd166'
        );
        break;
      case 'phase-cleared':
        this.brokenT = 0;
        soundManager.playBossRoar();
        this.puffs(g.x, floor - 60, 20, INK);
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
    const g = sim.thief;
    const power = this.power;
    const def = g ? thiefPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;
    // Daily 78: a Heist draws her alcove, knot, sack, road and belt clock.
    if (def.heist) {
      this.drawHeist(sim, g, def, def.heist, power, view);
      this.drawRings(dtSec);
      this.drawWisps(dtSec);
      this.drawSparks(dtSec);
      return;
    }

    this.drawCarrel(def);
    const live =
      sim.status === 'running' && !g.defeated && !g.broken && !this.hidden();
    if (live) {
      this.drawPuppets(sim, g, def, power);
      this.drawTelegraph(sim, g, def, power);
      this.drawAttack(sim, g, def, power);
    }
    this.drawThief(sim, g, def, power);
    this.drawSack(sim, g, def, power, live);
    if (live) this.drawMarks(sim, g, def, power);
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xd9c8ff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSlashes(dtSec);
    this.drawWisps(dtSec);
    this.drawSparks(dtSec);
  }

  private hidden(): boolean {
    return this.awaitingEntrance;
  }

  // ── The reading hall (code-drawn) ──────────────────────────────────────

  /** Book spines lining the reading carrel (the book-pit that hides echoes). */
  private drawCarrel(def: ThiefPhaseDef): void {
    const pit = this.level.platforms.find((p) => p.id === 'et-carrel-floor');
    if (!pit) return;
    const gfx = this.back;
    const top = def.floorY;
    const colors = [0x5b2a3a, 0x2f4a5c, 0x6b5a2a, 0x3b2a5c, 0x2a5c46];
    for (let i = 0; i < 9; i += 1) {
      const x = pit.x + 2 + i * 8.6;
      const h = 12 + ((i * 7) % 9);
      gfx.fillStyle(colors[i % colors.length] ?? 0x3b2a5c, 0.9);
      gfx.fillRect(x, pit.y - h, 7, h);
      gfx.fillStyle(BRASS, 0.5);
      gfx.fillRect(x + 1, pit.y - h + 3, 5, 1.5);
    }
    // The rim: a brass-capped lip that blocks his line of sight.
    gfx.fillStyle(BRASS_DARK, 0.85);
    gfx.fillRect(pit.x - 2, top - 3, 4, 6);
    gfx.fillRect(pit.x + pit.width - 2, top - 3, 4, 6);
  }

  /** Violet tint and a taut thread from his sack to each puppet. */
  private drawPuppets(
    sim: SimulationState,
    g: ThiefState,
    def: ThiefPhaseDef,
    power: HijackPower
  ): void {
    const sack = this.sackOnShoulder(g, def, power);
    sim.ghosts.forEach((ghost) => {
      if (!ghost.alive || !ghost.hijack) return;
      const cx = ghost.x + ACTOR_WIDTH / 2;
      const top = ghost.y + 4;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6 + ghost.ghostIndex);
      this.light.fillStyle(VIOLET, 0.2 + 0.15 * pulse);
      this.light.fillRoundedRect(
        ghost.x - 3,
        ghost.y - 3,
        ACTOR_WIDTH + 6,
        ACTOR_HEIGHT + 6,
        8
      );
      this.thread(sack.x, sack.y, cx, top, 1, 0.9);
      // Its script, as a tiny glyph over its head: a cross (Shield), an X
      // (Untie) or a dot (Carry).
      this.front.lineStyle(2, VIOLET_LIGHT, 0.9);
      this.front.strokeCircle(cx, ghost.y - 10, 6);
      if (ghost.hijack === 'shield') {
        this.front.lineBetween(cx - 4, ghost.y - 10, cx + 4, ghost.y - 10);
        this.front.lineBetween(cx, ghost.y - 14, cx, ghost.y - 6);
      } else if (ghost.hijack === 'untie') {
        this.front.lineBetween(cx - 4, ghost.y - 14, cx + 4, ghost.y - 6);
        this.front.lineBetween(cx + 4, ghost.y - 14, cx - 4, ghost.y - 6);
      } else {
        this.front.fillStyle(VIOLET_LIGHT, 0.9);
        this.front.fillCircle(cx, ghost.y - 10, 2.5);
      }
    });
  }

  /** A theft's violet thread snaking from the sack toward its echo. */
  private drawTelegraph(
    sim: SimulationState,
    g: ThiefState,
    def: ThiefPhaseDef,
    power: HijackPower
  ): void {
    if (g.marked < 0) return;
    const ghost = sim.ghosts[g.marked];
    if (!ghost?.alive) return;
    let k = 1;
    const due = thiefTheftDue(g, def);
    if (g.mode === 'snatch' || g.mode === 'inhale') {
      const total = (def.stalk?.windup ?? 60) + (def.stalk?.inhale ?? 30);
      const t =
        g.clock -
        g.modeAt +
        (g.mode === 'inhale' ? (def.stalk?.windup ?? 60) : 0);
      k = Math.min(1, t / total);
    } else if (due >= 0) {
      k = Math.min(1, 1 - (due - g.clock) / power.theftTelegraph);
    }
    const sack = this.sackOnShoulder(g, def, power);
    const to = { x: ghost.x + ACTOR_WIDTH / 2, y: ghost.y + ACTOR_HEIGHT / 2 };
    const n = 24;
    const gfx = this.fx;
    gfx.lineStyle(2.5, VIOLET, 0.85);
    gfx.beginPath();
    for (let i = 0; i <= n; i += 1) {
      const s = (i / n) * k;
      const wave = Math.sin(s * 14 - this.clock * 10) * 10 * (1 - s) * k;
      const x = sack.x + (to.x - sack.x) * s;
      const y = sack.y + (to.y - sack.y) * s + wave;
      if (i === 0) gfx.moveTo(x, y);
      else gfx.lineTo(x, y);
    }
    gfx.strokePath();
    // The marked echo: a violet ring closing in as the theft nears.
    this.light.lineStyle(2, VIOLET_LIGHT, 0.5 + 0.4 * k);
    this.light.strokeCircle(to.x, to.y, 34 - 12 * k);
  }

  /** The claw's wind-up arc, and the Bag's reach on the floor. */
  private drawAttack(
    sim: SimulationState,
    g: ThiefState,
    def: ThiefPhaseDef,
    power: HijackPower
  ): void {
    const floor = def.floorY;
    const t = g.clock - g.modeAt;
    if (g.mode === 'claw') {
      const k = Math.min(1, t / power.claw.windup);
      const x0 = g.x;
      const x1 = g.x + g.facing * power.claw.reach;
      this.fx.fillStyle(RED, 0.08 + 0.14 * k);
      this.fx.fillRect(
        Math.min(x0, x1),
        floor - power.bodyH,
        Math.abs(x1 - x0),
        power.bodyH
      );
      this.fx.lineStyle(2, RED, 0.5 + 0.4 * k);
      this.fx.lineBetween(x1, floor - power.bodyH, x1, floor);
    }
    const bag = def.bag;
    if (bag && (g.mode === 'bag' || g.mode === 'bound')) {
      const k = g.mode === 'bag' ? Math.min(1, t / bag.windup) : 0;
      const cx = g.x + g.facing * (bag.reach / 2);
      this.fx.lineStyle(3, g.mode === 'bag' ? RED : 0x8a8698, 0.8);
      this.fx.strokeEllipse(cx, floor, bag.reach, 22);
      if (g.mode === 'bag') {
        this.fx.fillStyle(RED, 0.12 + 0.2 * k);
        this.fx.fillEllipse(cx, floor, bag.reach * k, 22 * k);
        // Who is inside the swing: a red pulse under their feet.
        for (const a of [sim.player, ...sim.ghosts]) {
          if (!a.alive || (a.isGhost && (a.strain !== 'none' || a.hijack)))
            continue;
          const ahead = (a.x + ACTOR_WIDTH / 2 - g.x) * g.facing;
          if (ahead < 0 || ahead > bag.reach) continue;
          const pulse = 0.5 + 0.5 * Math.sin(this.clock * 18);
          this.fx.lineStyle(2, RED, 0.5 + 0.4 * pulse);
          this.fx.strokeEllipse(
            a.x + ACTOR_WIDTH / 2,
            a.y + ACTOR_HEIGHT,
            40,
            8
          );
        }
      }
    }
  }

  // ── The Thief ──────────────────────────────────────────────────────────

  private pickFrame(sim: SimulationState, g: ThiefState): number {
    const t = g.clock - g.modeAt;
    if (this.defeatT >= 0) {
      if (this.defeatT < 0.5) return FRAME.cast;
      return this.defeatT < 1.6 ? FRAME.collapse : FRAME.gone;
    }
    if (this.entranceT >= 0) {
      if (this.entranceT < 1) return FRAME.emerge;
      if (this.entranceT < 2) return g.phase === 2 ? FRAME.roar : FRAME.rise;
      this.entranceT = -1;
    }
    if (this.brokenT >= 0 || g.broken) return FRAME.roar;
    // Daily 78: the Heist's cues (the sack up, the hook-hand, a haul).
    const heist = thiefPhase(this.level, g.phase)?.heist;
    if (heist && g.mode !== 'stagger') {
      if (g.mode === 'gloat') return FRAME.taunt;
      if (heistGloat(g, heist) === 'hoist') return FRAME.windup;
      if (g.marked >= 0) return FRAME.charged;
      if (heistHauling(sim)) return FRAME.cast;
      if (g.heist?.gorged) return FRAME.recover;
    }
    switch (g.mode) {
      case 'opening':
        if (g.clock < 40) return FRAME.emerge;
        return g.phase === 2 && g.clock < 80 ? FRAME.roar : FRAME.rise;
      case 'gloat':
        return FRAME.taunt;
      case 'claw':
        return FRAME.roar;
      case 'clawed':
        return t < 10 ? FRAME.enraged : FRAME.recover;
      case 'snatch':
        return FRAME.windup;
      case 'inhale':
        return FRAME.charged;
      case 'bag':
        return FRAME.windup;
      case 'drag':
        return t < 10 ? FRAME.cast : FRAME.windup;
      case 'bound':
        return Math.floor(g.clock / 10) % 2 === 0
          ? FRAME.windup
          : FRAME.enraged;
      case 'stagger':
        return t < 20 ? FRAME.hit : FRAME.enraged;
      case 'dropped':
        return FRAME.enraged;
      default:
        break;
    }
    if (this.hitT > 0) return FRAME.hit;
    if (this.tauntT > 0) return FRAME.taunt;
    const cells = thiefHasLoot(sim) ? FRAME.idleLoot : FRAME.idle;
    const step = g.walking ? 8 : 16;
    return cells[Math.floor(g.clock / step) % cells.length] ?? 0;
  }

  private drawThief(
    sim: SimulationState,
    g: ThiefState,
    def: ThiefPhaseDef,
    power: HijackPower
  ): void {
    const floor = def.floorY;
    const strained =
      g.mode === 'bound' && thiefTetherLeft(g, power) <= power.strainShowTicks;
    const shake =
      this.hitT > 0
        ? Math.sin(this.clock * 70) * 4 * (this.hitT / 0.6)
        : strained || g.mode === 'bound'
          ? Math.sin(this.clock * 55) * (strained ? 3 : 1.2)
          : 0;
    const bob = g.walking ? Math.abs(Math.sin(g.clock / 5)) * -3 : 0;
    if (!this.sprite || !this.meta) {
      if (!this.hidden()) this.drawPlaceholder(g, def, power);
      return;
    }
    this.showFrame(this.pickFrame(sim, g));
    const x = (this.defeatT >= 0 ? this.defeatAt.x : g.x) + shake;
    const facing = this.defeatT >= 0 ? this.defeatAt.facing : g.facing;
    const flip = facing < 0;
    this.sprite.setPosition(x, floor + bob).setFlipX(flip);
    this.glow?.setPosition(x, floor + bob).setFlipX(flip);
    let alpha = 0.95;
    if (this.hidden()) alpha = 0;
    else if (this.entranceT >= 0) alpha = Math.min(0.95, this.entranceT / 0.5);
    else if (g.mode === 'opening') alpha = Math.min(0.95, g.clock / 30);
    else if (g.broken && this.brokenT > 0.4) {
      alpha = Math.max(0, 0.95 - (this.brokenT - 0.4) / 0.6);
    } else if (this.defeatT >= 0) {
      alpha = Math.max(0, 0.95 - Math.max(0, this.defeatT - 1.8) / 1.2);
    }
    this.sprite.setAlpha(alpha);
    const exposed = thiefExposed(sim);
    const color =
      this.hitT > 0
        ? WHITE
        : exposed
          ? GOLD
          : g.mode === 'claw' || g.mode === 'bag'
            ? RED
            : VIOLET;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    this.glow
      ?.setTint(color)
      .setAlpha(
        alpha *
          (this.hitT > 0
            ? 0.45 + 0.15 * pulse
            : exposed || g.mode === 'claw' || g.mode === 'bag'
              ? 0.3 + 0.2 * pulse
              : 0.12 + 0.08 * pulse)
      );
    if (this.defeatT > 1.6 && this.defeatT < DEFEAT_SEC) {
      if (Math.random() < 0.6) this.puffs(x, floor - 80, 1, INK);
    }
  }

  /** Without his sheet: a hooded hunched figure (never in play). */
  private drawPlaceholder(
    g: ThiefState,
    def: ThiefPhaseDef,
    power: HijackPower
  ): void {
    const gfx = this.back;
    const floor = def.floorY;
    gfx.fillStyle(0x2c2f52, 0.95);
    gfx.fillRoundedRect(
      g.x - 28,
      floor - power.bodyH + 40,
      56,
      power.bodyH - 40,
      14
    );
    gfx.fillTriangle(
      g.x - 30,
      floor - power.bodyH + 60,
      g.x + 30,
      floor - power.bodyH + 60,
      g.x + g.facing * 10,
      floor - power.bodyH
    );
    gfx.fillStyle(0xffd84a, 1);
    gfx.fillCircle(g.x + g.facing * 12, floor - power.face.up - 4, 3);
    if (!g.sackDown) {
      gfx.fillStyle(BURLAP, 1);
      gfx.fillCircle(g.x - g.facing * 30, floor - 130, 26);
    }
  }

  /** Where the sack sits for threads: over his shoulder (or low in front). */
  private sackOnShoulder(
    g: ThiefState,
    def: ThiefPhaseDef,
    power: HijackPower
  ): { x: number; y: number } {
    if (thiefRingOffered(g) || g.mode === 'bound') {
      return { x: g.ring.x, y: g.ring.y - 20 };
    }
    return { x: g.x - g.facing * 28, y: def.floorY - power.bodyH + 60 };
  }

  /** The sack low in front (ring offered, bound) or on the floor (dropped). */
  private drawSack(
    sim: SimulationState,
    g: ThiefState,
    def: ThiefPhaseDef,
    power: HijackPower,
    live: boolean
  ): void {
    const floor = def.floorY;
    const front = this.front;
    const offered = thiefRingOffered(g);
    if (g.sackDown || (this.defeatT >= 0 && this.defeatT < DEFEAT_SEC + 2)) {
      const box = sackBox(g.sackX, def, power);
      const cx = box.x + box.w / 2;
      // A burlap sack on its side, mouth open toward you.
      front.fillStyle(BURLAP_DARK, 1);
      front.fillEllipse(cx, floor - 16, box.w + 6, 30);
      front.fillStyle(BURLAP, 1);
      front.fillEllipse(cx - 3, floor - 19, box.w - 2, 26);
      front.lineStyle(1.5, INK, 0.9);
      front.strokeEllipse(cx, floor - 16, box.w + 6, 30);
      front.fillStyle(INK, 1);
      front.fillEllipse(cx, floor - power.sack.mouthUp, 14, 10);
      if (live && g.sackDown) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
        const touchable =
          !g.touched && g.lootAtDrop && thiefNextSeal(g, def) === 'touch';
        if (touchable) {
          this.light.lineStyle(2, WISP, 0.5 + 0.4 * pulse);
          this.light.strokeRoundedRect(
            box.x - 4,
            box.y - 4,
            box.w + 8,
            box.h + 8,
            8
          );
        }
        if (thiefMouthOpen(g, def)) {
          this.light.fillStyle(GOLD, 0.35 + 0.3 * pulse);
          this.light.fillCircle(
            cx,
            floor - power.sack.mouthUp,
            power.sack.mouthRadius
          );
          front.lineStyle(2.5, GOLD, 1);
          front.strokeCircle(cx, floor - power.sack.mouthUp, 9);
        }
        // Wisps peeking from the mouth.
        if (Math.random() < 0.08) {
          this.puffs(cx, floor - power.sack.mouthUp - 6, 1, WISP);
        }
        // The drop's timer: he re-grabs it when it runs out.
        const left = thiefDropLeft(g, power) / power.sackDropTicks;
        front.lineStyle(3, INK, 0.6);
        front.strokeCircle(cx, floor - 58, 9);
        front.lineStyle(3, WISP, 0.95);
        front.beginPath();
        front.arc(
          cx,
          floor - 58,
          9,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * left
        );
        front.strokePath();
      }
    } else if (live && (offered || g.mode === 'bound')) {
      // Held low in front by its neck, the brass ring on the cord.
      const cx = g.ring.x;
      front.fillStyle(BURLAP, 1);
      front.fillCircle(cx, floor - 46, 20);
      front.lineStyle(1.5, INK, 0.9);
      front.strokeCircle(cx, floor - 46, 20);
    }
    if (!live) return;
    if (offered || g.mode === 'bound' || (g.sackDown && sim.chain)) {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 7);
      front.lineStyle(3, BRASS, 1);
      front.strokeCircle(g.ring.x, g.ring.y, 7);
      front.lineStyle(1, BRASS_DARK, 1);
      front.strokeCircle(g.ring.x, g.ring.y, 4);
      if (g.hookable) {
        this.light.lineStyle(2, CYAN, 0.4 + 0.5 * pulse);
        this.light.strokeCircle(g.ring.x, g.ring.y, 12 + 6 * pulse);
      }
    }
  }

  /** The gold face, the white rim, the tether timer. */
  private drawMarks(
    sim: SimulationState,
    g: ThiefState,
    def: ThiefPhaseDef,
    power: HijackPower
  ): void {
    const face = thiefFace(g, def, power);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    if (thiefExposed(sim)) {
      this.light.fillStyle(GOLD, 0.3 + 0.3 * pulse);
      this.light.fillCircle(face.x, face.y, power.face.radius + 5 * pulse);
      this.front.lineStyle(2, GOLD, 0.95);
      this.front.strokeCircle(face.x, face.y, power.face.radius);
    } else if (thiefRimmed(g) && !g.sackDown && g.mode === 'bound') {
      this.front.lineStyle(3, WHITE, 0.6 + 0.3 * pulse);
      this.front.strokeCircle(face.x, face.y, power.face.radius);
    }
    if (g.mode === 'bound') {
      const left = thiefTetherLeft(g, power) / power.tetherTicks;
      const top = { x: g.x, y: def.floorY - power.bodyH - 16 };
      const strained = thiefTetherLeft(g, power) <= power.strainShowTicks;
      this.front.lineStyle(4, INK, 0.6);
      this.front.strokeCircle(top.x, top.y, 11);
      this.front.lineStyle(4, strained ? RED : GOLD, 0.95);
      this.front.beginPath();
      this.front.arc(
        top.x,
        top.y,
        11,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * left
      );
      this.front.strokePath();
    }
  }

  // ── Daily 78: the Heist ────────────────────────────────────────────────

  private onHeistEvent(
    kind: string,
    a: string | undefined,
    sim: SimulationState,
    g: ThiefState,
    heist: ThiefHeistDef
  ): void {
    const knot = {
      x: heist.knot.x + heist.knot.w / 2,
      y: heist.knot.y + heist.knot.h / 2,
    };
    const mouth = {
      x: heist.bag.x + heist.bag.w / 2,
      y: heist.bag.y + heist.bag.h / 2,
    };
    switch (kind) {
      case 'thief-mark': {
        soundManager.playClockTick();
        const ghost = sim.ghosts[Number(a)];
        if (ghost) {
          this.floatLabel(
            `HOOK-HAND — SLOT ${Number(a) + 1}`,
            ghost.x + ACTOR_WIDTH / 2,
            ghost.y - 18,
            '#c9a6ff'
          );
        }
        break;
      }
      case 'thief-theft': {
        soundManager.playDevour();
        const ghost = sim.ghosts[Number(a)];
        if (!ghost) break;
        const cx = ghost.x + ACTOR_WIDTH / 2;
        this.rings.push({
          x: cx,
          y: ghost.y + ACTOR_HEIGHT / 2,
          age: 0,
          color: VIOLET,
          radius: 50,
        });
        this.floatLabel('STOLEN — KNOT GOLD', cx, ghost.y - 10, '#c9a6ff');
        break;
      }
      case 'thief-empty':
        this.floatLabel(
          `EMPTY-HANDED — SLOT ${a ?? ''}`,
          knot.x,
          knot.y - 40,
          '#c9c4dc'
        );
        break;
      case 'thief-bagged':
        soundManager.playDevour();
        this.puffs(mouth.x, mouth.y, 10, WISP);
        this.floatLabel(
          'BAGGED — GORGED',
          mouth.x,
          heist.bag.y - 20,
          '#ffffff'
        );
        break;
      case 'thief-hoist':
        soundManager.playBossLaugh();
        break;
      case 'thief-gloat':
        this.floatLabel('GLOATING — KNOT GOLD', knot.x, knot.y - 40, '#ffd166');
        break;
      case 'thief-stagger':
        this.hitT = 0.6;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(220, 0.007);
        this.rings.push({ ...knot, age: 0, color: GOLD, radius: 110 });
        this.burst(knot.x, knot.y, 22, GOLD, 220);
        this.floatLabel(
          'STAGGERED — ONE KNOT ARROW',
          knot.x,
          knot.y - 40,
          '#ffd166'
        );
        break;
      case 'thief-thread-snap': {
        const ghost = sim.ghosts[Number(a)];
        if (ghost) {
          this.burst(
            ghost.x + ACTOR_WIDTH / 2,
            ghost.y + 8,
            10,
            VIOLET_LIGHT,
            120
          );
        }
        break;
      }
      case 'thief-knot':
        soundManager.playOrganChord();
        this.rings.push({ ...knot, age: 0, color: GOLD, radius: 160 });
        break;
      case 'thief-snap': {
        const say: Record<string, [string, string]> = {
          sack: ['TOO LOW — THE SACK', '#c9c4dc'],
          rim: ['WHITE RIM', '#ffffff'],
          gorged: ['GORGED — WHITE KNOT', '#ffffff'],
          shut: ['NOT NOW', '#c9c4dc'],
          snatch: ['THE DRAWSTRING — CHAIN IT', '#e3b85a'],
        };
        const line = say[a ?? ''];
        if (line) this.floatLabel(line[0], knot.x, knot.y - 30, line[1]);
        break;
      }
      case 'thief-sack-snatch':
        soundManager.playRopeSnap();
        this.burst(g.ring.x, g.ring.y, 14, BRASS, 200);
        break;
      case 'thief-defeated':
        this.defeatT = 0;
        this.defeatAt = {
          x: g.x,
          y: heist.body.y + heist.body.h,
          facing: g.facing,
        };
        soundManager.playBossDefeat();
        this.scene.cameras.main.flash(260, 220, 250, 255);
        for (let i = 0; i < 18; i += 1) {
          const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
          const v = 160 + Math.random() * 160;
          this.wisps.push({
            x: mouth.x,
            y: mouth.y,
            vx: Math.cos(ang) * v,
            vy: Math.sin(ang) * v,
            age: 0,
          });
        }
        this.floatLabel('SACK SNATCHED', knot.x, knot.y - 50, '#ffd166');
        break;
      case 'phase-cleared':
        this.brokenT = 0;
        soundManager.playBossRoar();
        this.puffs(g.x, heist.body.y + heist.body.h - 60, 20, INK);
        break;
      default:
        break;
    }
  }

  /**
   * Her alcove: the hijack road on the floor, her figure, the sack (swollen
   * when Gorged, hoisted in a gloat), threads to her hauls, the hook-hand's
   * glyph, the knot (gold, white rim, window timer), the drawstring ring
   * and the belt clock.
   */
  private drawHeist(
    sim: SimulationState,
    g: ThiefState,
    def: ThiefPhaseDef,
    heist: ThiefHeistDef,
    power: HijackPower,
    view: ViewRect
  ): void {
    const live =
      sim.status === 'running' && !g.defeated && !g.broken && !this.hidden();
    this.drawRoad(heist, def.floorY);
    this.drawThief(sim, g, def, power);
    this.drawHeistSack(sim, g, heist, live);
    if (live) {
      this.drawHauls(sim, heist);
      this.drawHookHand(sim, g, heist);
    }
    this.drawKnot(sim, g, heist, live);
    if (live && heistRingUp(g, def, heist)) this.drawDrawstring(g);
    this.drawBeltClock(g, heist, live);
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xd9c8ff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
  }

  /** The hijack road: a violet dotted line along the floor to the sack. */
  private drawRoad(heist: ThiefHeistDef, floor: number): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2);
    this.back.fillStyle(VIOLET, 0.22 + 0.1 * pulse);
    const shift = (this.clock * 40) % 24;
    for (let x = 40 + shift; x < heist.bag.x; x += 24) {
      this.back.fillRect(x, floor - 3, 10, 2);
    }
  }

  /** The sack on the floor: swollen while Gorged, hoisted in a gloat. */
  private drawHeistSack(
    sim: SimulationState,
    g: ThiefState,
    heist: ThiefHeistDef,
    live: boolean
  ): void {
    const s = heist.sack;
    const gorged = Boolean(g.heist?.gorged);
    const gloat = heistGloat(g, heist);
    const lift = live && gloat !== '' ? (gloat === 'lit' ? 26 : 14) : 0;
    const swell = gorged ? 10 : 0;
    const cx = s.x + s.w / 2;
    const bottom = s.y + s.h - lift;
    const w = s.w + swell * 2;
    const h = s.h - 20 + swell;
    const gfx = this.fx;
    gfx.fillStyle(BURLAP_DARK, 1);
    gfx.fillEllipse(cx, bottom - h / 2, w + 8, h);
    gfx.fillStyle(BURLAP, 1);
    gfx.fillEllipse(cx - 4, bottom - h / 2 - 2, w - 4, h - 8);
    gfx.lineStyle(1.5, INK, 0.9);
    gfx.strokeEllipse(cx, bottom - h / 2, w + 8, h);
    // The mouth, open toward the room.
    const m = heist.bag;
    gfx.fillStyle(INK, 1);
    gfx.fillEllipse(m.x + 6, m.y + m.h / 2 - lift, 16, m.h * 0.7);
    if (live && heistHauling(sim) && Math.random() < 0.1) {
      this.puffs(m.x + 6, m.y + m.h / 2 - lift, 1, WISP);
    }
    if (gorged) {
      this.front.lineStyle(2, WHITE, 0.5);
      this.front.strokeEllipse(cx, bottom - h / 2, w + 14, h + 6);
    }
  }

  /** Violet tint and a taut thread from the sack's mouth to each haul. */
  private drawHauls(sim: SimulationState, heist: ThiefHeistDef): void {
    const mouth = { x: heist.bag.x + 6, y: heist.bag.y + heist.bag.h / 2 };
    sim.ghosts.forEach((ghost) => {
      if (!ghost.alive || ghost.hijack !== 'haul') return;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6 + ghost.ghostIndex);
      this.light.fillStyle(VIOLET, 0.2 + 0.15 * pulse);
      this.light.fillRoundedRect(
        ghost.x - 3,
        ghost.y - 3,
        ACTOR_WIDTH + 6,
        ACTOR_HEIGHT + 6,
        8
      );
      this.thread(
        mouth.x,
        mouth.y,
        ghost.x + ACTOR_WIDTH / 2,
        ghost.y + 4,
        1,
        0.9
      );
    });
  }

  /** The theft wind-up: a violet hook over the slot's echo, closing in. */
  private drawHookHand(
    sim: SimulationState,
    g: ThiefState,
    heist: ThiefHeistDef
  ): void {
    if (g.marked < 0) return;
    const ghost = sim.ghosts[g.marked];
    const due = heistTheftDue(g, heist);
    if (!ghost?.alive || !due) return;
    const k = Math.min(1, 1 - (due.tick - g.clock) / heist.windupTicks);
    const cx = ghost.x + ACTOR_WIDTH / 2;
    const top = ghost.y - 16;
    this.front.lineStyle(3, VIOLET_LIGHT, 0.6 + 0.4 * k);
    this.front.beginPath();
    this.front.arc(cx + 5, top, 7, 0, Math.PI, false);
    this.front.strokePath();
    this.front.lineBetween(cx + 12, top, cx + 12, top - 12);
    this.light.lineStyle(2, VIOLET_LIGHT, 0.5 + 0.4 * k);
    this.light.strokeCircle(cx, ghost.y + ACTOR_HEIGHT / 2, 34 - 12 * k);
  }

  /** The knot: gold while exposed, a white rim after a stagger or Gorged. */
  private drawKnot(
    sim: SimulationState,
    g: ThiefState,
    heist: ThiefHeistDef,
    live: boolean
  ): void {
    const r = Math.min(heist.knot.w, heist.knot.h) / 2;
    const cx = heist.knot.x + heist.knot.w / 2;
    const cy = heist.knot.y + heist.knot.h / 2;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    this.front.fillStyle(BURLAP_DARK, 1);
    this.front.fillCircle(cx, cy, r - 6);
    this.front.lineStyle(2, BRASS_DARK, 1);
    this.front.lineBetween(cx - r + 8, cy - 4, cx + r - 8, cy + 4);
    this.front.lineBetween(cx - r + 8, cy + 4, cx + r - 8, cy - 4);
    if (!live) return;
    const white = Boolean(g.heist?.gorged) || g.clock < g.rimUntil;
    if (thiefExposed(sim)) {
      this.light.fillStyle(GOLD, 0.3 + 0.3 * pulse);
      this.light.fillCircle(cx, cy, r + 4 * pulse);
      this.front.lineStyle(2.5, GOLD, 0.95);
      this.front.strokeCircle(cx, cy, r - 2);
    } else if (white) {
      this.front.lineStyle(3, WHITE, 0.6 + 0.3 * pulse);
      this.front.strokeCircle(cx, cy, r - 2);
    } else {
      this.front.lineStyle(1.5, VIOLET_LIGHT, 0.5);
      this.front.strokeCircle(cx, cy, r - 2);
    }
    // The damage window's timer.
    if (heistWindowOpen(g, heist)) {
      const left = heistWindowLeft(g, heist) / heist.windowTicks;
      this.front.lineStyle(3, GOLD, 0.95);
      this.front.beginPath();
      this.front.arc(
        cx,
        cy,
        r + 6,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * left
      );
      this.front.strokePath();
    }
  }

  /** The brass drawstring ring, a cyan pulse while it takes a hook. */
  private drawDrawstring(g: ThiefState): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 7);
    this.front.lineStyle(3, BRASS, 1);
    this.front.strokeCircle(g.ring.x, g.ring.y, 7);
    this.front.lineStyle(1, BRASS_DARK, 1);
    this.front.strokeCircle(g.ring.x, g.ring.y, 4);
    if (g.hookable) {
      this.light.lineStyle(2, CYAN, 0.4 + 0.5 * pulse);
      this.light.strokeCircle(g.ring.x, g.ring.y, 12 + 6 * pulse);
    }
  }

  /** The belt clock: every theft still to come (slot and seconds). */
  private drawBeltClock(
    g: ThiefState,
    heist: ThiefHeistDef,
    live: boolean
  ): void {
    const secs = (ticks: number): string =>
      (Math.max(0, ticks) / 60).toFixed(1);
    let text = '';
    if (live) {
      const next = g.heist?.next ?? heist.thefts.length;
      text = heist.thefts
        .slice(next)
        .map((t) => `${secs(t.tick - g.clock)} · SLOT ${t.slot}`)
        .join('  →  ');
      if (!text && g.heist?.gorged) text = 'GORGED';
    }
    if (!this.beltClock) {
      this.beltClock = this.scene.add
        .text(
          heist.body.x + heist.body.w / 2,
          heist.body.y + heist.body.h - 150,
          '',
          {
            fontFamily: 'Inter, system-ui, sans-serif',
            fontSize: '13px',
            fontStyle: '900',
            color: '#ffd166',
            backgroundColor: '#1c1640',
            padding: { x: 6, y: 3 },
          }
        )
        .setOrigin(1, 0.5)
        .setDepth(23)
        .setResolution(2);
    }
    if (this.beltClock.text !== text) this.beltClock.setText(text);
    this.beltClock.setVisible(text !== '').setScale(this.labelScale());
  }

  // ── Effects ────────────────────────────────────────────────────────────

  /** A violet thread with a slight sag between two points. */
  private thread(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    width: number,
    alpha: number
  ): void {
    const n = 12;
    const sag = Math.min(24, Math.abs(x1 - x0) * 0.06);
    this.fx.lineStyle(width + 2, INK, 0.35 * alpha);
    this.fx.beginPath();
    for (let i = 0; i <= n; i += 1) {
      const s = i / n;
      const x = x0 + (x1 - x0) * s;
      const y = y0 + (y1 - y0) * s + Math.sin(s * Math.PI) * sag;
      if (i === 0) this.fx.moveTo(x, y);
      else this.fx.lineTo(x, y);
    }
    this.fx.strokePath();
    this.light.lineStyle(width, VIOLET, alpha);
    this.light.beginPath();
    for (let i = 0; i <= n; i += 1) {
      const s = i / n;
      const x = x0 + (x1 - x0) * s;
      const y = y0 + (y1 - y0) * s + Math.sin(s * Math.PI) * sag;
      if (i === 0) this.light.moveTo(x, y);
      else this.light.lineTo(x, y);
    }
    this.light.strokePath();
  }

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

  /** Three violet-white streaks in a crescent ahead of him. */
  private drawSlashes(dtSec: number): void {
    for (let i = this.slashes.length - 1; i >= 0; i -= 1) {
      const s = this.slashes[i]!;
      s.age += dtSec;
      const t = s.age / 0.3;
      if (t >= 1) {
        this.slashes.splice(i, 1);
        continue;
      }
      for (let k = 0; k < 3; k += 1) {
        const yOff = (k - 1) * 16;
        this.light.lineStyle(
          4 - k,
          k === 1 ? WHITE : VIOLET_LIGHT,
          0.9 * (1 - t)
        );
        this.light.beginPath();
        this.light.arc(
          s.x,
          s.y + yOff,
          s.reach * (0.7 + 0.1 * k),
          s.dir > 0 ? -0.9 : Math.PI - 0.9,
          s.dir > 0 ? 0.9 : Math.PI + 0.9
        );
        this.light.strokePath();
      }
    }
  }

  /** Freed wisps: cyan ghosts arcing up and away. */
  private drawWisps(dtSec: number): void {
    for (let i = this.wisps.length - 1; i >= 0; i -= 1) {
      const w = this.wisps[i]!;
      w.age += dtSec;
      if (w.age >= 1.6) {
        this.wisps.splice(i, 1);
        continue;
      }
      w.vy -= 60 * dtSec;
      w.x += w.vx * dtSec;
      w.y += w.vy * dtSec;
      const a = 1 - w.age / 1.6;
      this.light.fillStyle(WISP, 0.85 * a);
      this.light.fillCircle(w.x, w.y, 6);
      this.light.fillTriangle(
        w.x - 6,
        w.y,
        w.x + 6,
        w.y,
        w.x - w.vx * 0.04,
        w.y + 16
      );
      this.front.fillStyle(INK, 0.8 * a);
      this.front.fillCircle(w.x - 2, w.y - 1, 1.2);
      this.front.fillCircle(w.x + 2, w.y - 1, 1.2);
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
        this.fx.fillStyle(s.color, 0.6 * (1 - k));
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

  /** Smoke or wisp puffs drifting up. */
  private puffs(x: number, y: number, count: number, color: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 50,
        y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 30,
        vy: -40 - Math.random() * 50,
        age: 0,
        life: 0.7 + Math.random() * 0.5,
        size: 3 + Math.random() * 3,
        color,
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
    this.beltClock?.destroy();
    this.beltClock = null;
    this.back.destroy();
    this.fx.destroy();
    this.front.destroy();
    this.light.destroy();
    this.sprite?.destroy();
    this.glow?.destroy();
  }
}
