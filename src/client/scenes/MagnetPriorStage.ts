import * as Phaser from 'phaser';
import type { MagnetPower } from '../../shared/bosses';
import type { LevelDef, PlatformDef } from '../../shared/levels';
import {
  GROUND_PLATE_WIDTH,
  crateTiedDown,
  groundRodHolder,
} from '../../shared/magnetism';
import {
  NAIL_DIRS,
  magnetNailPath,
  magnetPriorChest,
  magnetHalfPolarity,
  magnetPriorExposed,
  magnetPriorField,
  magnetPriorKeeper,
  magnetPriorPhase,
  magnetPriorPower,
  magnetPriorRim,
  magnetPriorShieldUp,
  magnetPriorStaggered,
  magnetTelegraph,
  type MagnetPhaseDef,
  type MagnetPriorState,
} from '../../shared/magnetPrior';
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
  /** Falling nails tumble and land; sparks just fall. */
  nail?: boolean;
  spin?: number;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

const SHEET = 'magnet-prior';
/** Cells of his standard 4×4 sheet (facing right). */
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
  heap: 15,
};
/**
 * Each cell's magnet (the gold bands near its poles), source px right of
 * the cutter's anchor (the centroid of his feet). Drawn this far back, the
 * magnet stays on his keeper's x from frame to frame. The collapse cells
 * let it fall where it falls.
 */
const MAG_DX = [
  39, 38, 60, 32, 37, -61, -71, -21, -6, -13, -59, 22, 50, -11, 39, 39,
];
const ENTRANCE: Array<[number, number]> = [
  [FRAME.emerge, 0.4],
  [FRAME.rise, 0.4],
  [FRAME.roar, 0.7],
  [FRAME.taunt, 0.6],
];
const ROAR_AT_SEC = 0.8;
const COLLAPSE_SEC = 0.9;
/** The rod stands this tall over its plate; its arcs leave its cap. */
const ROD_H = 64;
const ORBIT_NAILS = 10;

const ATTRACT = 0x38a6ff;
const REPEL = 0xff3048;
const GOLD = 0xffd166;
const COPPER = 0xc8743a;
const COPPER_DARK = 0x7a4020;
const ARC = 0xff9a4a;
const IRON = 0x7a7a86;
const IRON_DARK = 0x2a2834;
const NAIL = 0x8c8aa3;
const GLASS = 0xbfe8ff;
const CYAN = 0x5ff0ff;
const WHITE = 0xffffff;
const HOT = 0xff5a2a;

/**
 * Stage 51's boss on stage: the Magnet Prior and his halo magnet, his
 * breath (a blue ring closing in for the attract, a red one bursting out
 * for the repel, both warned 45 ticks ahead with the nails turning and the
 * repel's 8 nail lines drawn faintly), the field's edge on the floor, the
 * reach where arrows bend (a dashed ring round his keeper), his orbiting
 * nail shield and flying nails, the keeper (gold while bare, white while
 * rimmed, cracked when staggered), iron crates glowing as his breath drives
 * them, torn chains, the copper grounding rods with their plates, arcs and
 * overheating, the cages and the P1 grille, and his collapse.
 * Presentation only: `magnetPrior.ts` and `magnetism.ts` decide.
 */
export class MagnetPriorStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: MagnetPower | null;
  private frame = -1;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private roared = false;
  private tauntT = 0;
  private hitT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private pulseT = 0;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = magnetPriorPower(level);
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
    // His cells hold a ~480 px figure (halo and orbit): 220 world px ≈ 0.46×.
    this.scale = (level.boss?.height ?? 220) / Math.max(1, meta.figureHeight);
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

  /** He rises in his vigil, roars and points under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
    this.roared = false;
  }

  /** You died: he points at you. */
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
    const [kind, a, b, c] = ev.split(':');
    const m = sim.magnetPrior;
    const power = this.power;
    if (!m || !power) return;
    const key = magnetPriorKeeper(m, power);
    const chest = magnetPriorChest(m, power);
    switch (kind) {
      case 'magnet-pulse':
        this.pulseT = 0;
        if (a === 'repel') {
          soundManager.playBossRoar();
          this.scene.cameras.main.shake(220, 0.004);
          this.rings.push({ ...chest, age: 0, color: REPEL, radius: 260 });
        } else {
          soundManager.playClockTick();
          this.rings.push({ ...key, age: 0, color: ATTRACT, radius: 90 });
        }
        break;
      case 'magnet-nails':
        soundManager.playArrowSnap();
        break;
      case 'magnet-nail-snap':
        this.burst(Number(a), Number(b), 4, NAIL, 90);
        break;
      case 'magnet-tore': {
        const x = Number(b);
        const y = Number(c);
        soundManager.playRopeSnap();
        this.burst(x, y, 10, ATTRACT, 160);
        this.floatLabel('TORN — TIE IT DOWN', x, y - 24, '#8fd0ff');
        break;
      }
      case 'magnet-crate-in':
        if (b === '1') {
          const crate = sim.crates.find((x) => x.id === a);
          if (crate) {
            const cx = crate.x + crate.size / 2;
            this.rings.push({
              x: cx,
              y: crate.y + 20,
              age: 0,
              color: GOLD,
              radius: 50,
            });
          }
        }
        break;
      case 'magnet-slam': {
        const crate = sim.crates.find((x) => x.id === a);
        const x = crate ? crate.x + crate.size : m.x;
        soundManager.playDrawbridgeSlam();
        soundManager.playBossHit();
        this.hitT = 0.6;
        this.scene.cameras.main.shake(380, 0.01);
        this.burst(x, m.feet - 30, 26, GOLD, 260);
        this.rings.push({ ...key, age: 0, color: GOLD, radius: 160 });
        this.floatLabel('SLAMMED — 2 SEALS', m.x, key.y - 40, '#ffd166');
        break;
      }
      case 'magnet-clang': {
        const crate = sim.crates.find((x) => x.id === a);
        if (crate && Number(b) >= 60) {
          soundManager.playDrawbridgeSlam();
          this.burst(crate.x + crate.size, crate.y + 20, 10, IRON, 160);
          this.floatLabel(
            c === '1' ? 'CLANG — TOO SLOW' : 'CLANG — STAGGER HIM FIRST',
            crate.x + crate.size / 2,
            crate.y - 20,
            '#c9c7d6'
          );
        }
        break;
      }
      case 'magnet-snap': {
        soundManager.playArrowSnap();
        const say: Record<string, string> = {
          staggered: 'A SECOND ARCHER MUST SHOOT',
          rim: 'WHITE RIM',
          closed: 'ONLY WHILE HE BREATHES IN',
          nails: 'HIS NAILS',
        };
        const def = magnetPriorPhase(sim.level, m.phase);
        const text = def?.halves
          ? a === 'nails'
            ? 'HIS HALO HOLDS — CRATES FIRST'
            : a === 'closed'
              ? 'FROM A HALF HE BREATHES IN'
              : undefined
          : a === 'closed' && def?.exposed === 'grounded'
            ? 'GROUND HIM FIRST'
            : a === 'staggered' && def?.phaseBreak !== 'coordinated'
              ? 'STAGGERED'
              : a
                ? say[a]
                : undefined;
        if (text) this.floatLabel(text, key.x, key.y - 34, '#ffffff');
        break;
      }
      case 'magnet-stagger':
        this.hitT = 0.5;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(240, 0.006);
        this.rings.push({ ...key, age: 0, color: GOLD, radius: 120 });
        this.burst(key.x, key.y, 22, GOLD, 220);
        this.dropNails(m, power, 8);
        this.floatLabel(
          `KEEPER CRACKED — ${b ?? '1'} SEAL${b === '1' ? '' : 'S'}`,
          key.x,
          key.y - 50,
          '#ffd166'
        );
        break;
      case 'magnet-strike':
        soundManager.playBossHit();
        this.hitT = 0.6;
        this.scene.cameras.main.shake(320, 0.008);
        this.rings.push({ ...key, age: 0, color: WHITE, radius: 180 });
        this.burst(key.x, key.y, 30, GOLD, 260);
        this.floatLabel('KEEPER BROKEN', key.x, key.y - 50, '#ffd166');
        break;
      case 'magnet-arcing':
        soundManager.playSwitchOn();
        break;
      // Daily 48's halves: the cap, the pylon, the halo.
      case 'magnet-draw-lost':
        soundManager.playArrowSnap();
        this.floatLabel(
          `${a === 'W' ? 'WEST' : 'EAST'} PULL LOST — NOBODY ON THE CAP`,
          m.x,
          300,
          '#c9c7d6'
        );
        break;
      case 'magnet-home': {
        const crate = sim.crates.find((x) => x.id === a);
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(220, 0.006);
        if (crate) {
          this.burst(crate.x + crate.size / 2, crate.y + 20, 16, GOLD, 200);
        }
        this.floatLabel('IN THE PYLON — 2 SEALS', m.x, 300, '#ffd166');
        break;
      }
      case 'magnet-out':
        soundManager.playRopeSnap();
        this.floatLabel('THROWN OUT — SEALS BACK', m.x, 300, '#ff7a5a');
        break;
      case 'magnet-cracked':
        soundManager.playBossHit();
        soundManager.playPortalUnlock();
        this.hitT = 0.6;
        this.scene.cameras.main.shake(380, 0.01);
        this.dropNails(m, power, 16);
        this.rings.push({ ...key, age: 0, color: GOLD, radius: 200 });
        this.floatLabel(
          'HALO CRACKED — HIT HIS GEM',
          key.x,
          key.y + 70,
          '#ffd166'
        );
        break;
      case 'magnet-grounded':
        soundManager.playPortalUnlock();
        this.dropNails(m, power, 12);
        this.rings.push({ ...key, age: 0, color: ARC, radius: 160 });
        this.floatLabel('GROUNDED — KEEPER BARE', key.x, key.y - 50, '#ff9a4a');
        break;
      case 'magnet-overheat':
        soundManager.playRopeSnap();
        this.floatLabel(
          a === 'released' ? 'A PLATE LET GO — OVERHEATED' : 'RODS OVERHEATED',
          key.x,
          key.y - 50,
          '#ff7a5a'
        );
        break;
      case 'clone-shot':
        if (b === 'magnet-prior') {
          const ghost = sim.ghosts[Number(a)];
          if (ghost) this.hitFx(ghost);
        }
        break;
      case 'player-died':
        if (a === 'magnet') this.hitFx(sim.player);
        break;
      case 'magnet-defeated':
        this.defeatT = 0;
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.shake(460, 0.009);
        this.rings.push({ ...key, age: 0, color: GOLD, radius: 300 });
        this.burst(key.x, key.y, 26, CYAN, 240);
        this.dropNails(m, power, 24);
        this.floatLabel(
          'The Magnet Prior — let go.',
          m.x,
          m.feet - 260,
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
    this.pulseT += dtSec;
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.hitT = Math.max(0, this.hitT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const m = sim.magnetPrior;
    const power = this.power;
    const def = m ? magnetPriorPhase(this.level, m.phase) : null;
    if (!m || !power || !def) return;

    const live = sim.status === 'running' && !m.defeated && !m.broken;
    this.drawProps(sim, m, power);
    this.drawMarks(def);
    if (live) {
      this.drawFieldEdge(sim, m, def, power);
      this.drawBreath(sim, m, def, power);
      if (def.halves) this.drawHalves(sim, m, def);
    }
    this.drawPrior(sim, m, def, power);
    if (this.defeatT < 0) {
      this.drawOrbit(sim, m, def, power);
      this.drawKeeper(sim, m, def, power);
    } else {
      this.drawCollapse(m, power, dtSec);
    }
    this.drawRods(sim, m, power);
    this.drawCrates(sim, m, power);
    this.drawNails(m);
    if (live) this.drawSteered(sim, m, def, power);

    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xd8ecff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec, m.feet);
  }

  // ── The Prior ──────────────────────────────────────────────────────────

  private pickFrame(
    sim: SimulationState,
    m: MagnetPriorState,
    def: MagnetPhaseDef,
    power: MagnetPower
  ): number {
    const t = sim.tick;
    if (this.defeatT >= 0) {
      return this.defeatT < COLLAPSE_SEC ? FRAME.collapse : FRAME.heap;
    }
    if (this.entranceT >= 0) {
      if (!this.roared && this.entranceT >= ROAR_AT_SEC) {
        this.roared = true;
        soundManager.playBossRoar();
        this.scene.cameras.main.shake(300, 0.005);
      }
      let left = this.entranceT;
      for (const [frame, sec] of ENTRANCE) {
        if (left < sec) return frame;
        left -= sec;
      }
      this.entranceT = -1;
    }
    if (magnetPriorStaggered(m, power, t) || this.hitT > 0) return FRAME.hit;
    if (this.brokenT >= 0 || m.broken) return FRAME.collapse;
    if (this.tauntT > 0) return FRAME.taunt;
    if (m.ground === 'grounded') {
      return Math.floor(t / 10) % 2 === 0 ? FRAME.rise : FRAME.recover;
    }
    if (m.ground === 'arcing') return FRAME.rise;
    if (m.polarity === 'attract') return FRAME.charged;
    if (m.polarity === 'repel') {
      const since = t - m.pulseAt;
      return since < 22
        ? FRAME.cast
        : since < 40
          ? FRAME.recover
          : FRAME.idle[0]!;
    }
    const tell = magnetTelegraph(sim);
    if (tell) {
      if (tell.polarity === 'attract') {
        return tell.progress < 0.5 ? FRAME.windup : FRAME.charged;
      }
      return FRAME.windup;
    }
    if (def.hover && def.exposed === 'grounded') return FRAME.enraged;
    return FRAME.idle[Math.floor(t / 12) % 4] ?? 0;
  }

  private drawPrior(
    sim: SimulationState,
    m: MagnetPriorState,
    def: MagnetPhaseDef,
    power: MagnetPower
  ): void {
    const hidden = this.awaitingEntrance;
    const hover = def.hover || m.feet < 400;
    const bob = hover && this.defeatT < 0 ? Math.sin(this.clock * 2.2) * 3 : 0;
    const shake =
      this.hitT > 0
        ? Math.sin(this.clock * 70) * 4 * (this.hitT / 0.5)
        : m.ground === 'grounded' || m.ground === 'arcing'
          ? Math.sin(this.clock * 60) * 1.6
          : 0;
    if (!hidden && this.defeatT < 0) {
      // His shadow on the floor below (he may hover).
      const floorY = def.hover ? 420 : m.feet;
      const k = def.hover ? 0.55 : 1;
      this.back.fillStyle(0x0b0719, 0.35 * k);
      this.back.fillEllipse(m.x, floorY + 2, power.bodyW * 1.4 * k, 12);
    }
    if (!this.sprite || !this.meta) {
      if (!hidden) this.drawPlaceholder(m, power);
      return;
    }
    const frame = this.pickFrame(sim, m, def, power);
    this.showFrame(frame);
    // P1–P2 he faces west (you come from there); P3 he faces the runner.
    const flip = def.hover
      ? sim.player.x + ACTOR_WIDTH / 2 < m.x
      : Boolean(this.level.boss?.faceLeft);
    const dx = (MAG_DX[this.frame] ?? 39) * this.scale;
    const sx = m.x + shake + (flip ? dx : -dx);
    const feet = m.feet + bob;
    this.sprite.setPosition(sx, feet).setFlipX(flip);
    this.glow?.setPosition(sx, feet).setFlipX(flip);
    let alpha = 1;
    if (hidden) alpha = 0;
    else if (this.entranceT >= 0) alpha = Math.min(1, this.entranceT / 0.3);
    else if (this.defeatT >= COLLAPSE_SEC + 1.6) {
      alpha = Math.max(0.5, 1 - (this.defeatT - COLLAPSE_SEC - 1.6) / 2);
    }
    this.sprite.setAlpha(alpha);
    const tell = magnetTelegraph(sim);
    const color =
      this.hitT > 0
        ? WHITE
        : m.ground === 'grounded' || m.ground === 'arcing'
          ? ARC
          : m.polarity === 'attract' || tell?.polarity === 'attract'
            ? ATTRACT
            : m.polarity === 'repel' || tell?.polarity === 'repel'
              ? REPEL
              : IRON;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    const strong =
      m.polarity !== 'neutral' || Boolean(tell) || m.ground !== 'idle';
    this.glow
      ?.setTint(color)
      .setAlpha(alpha * (strong ? 0.35 + 0.2 * pulse : 0.1 + 0.08 * pulse));
  }

  /** Without his sheet: a hooded silhouette with a horseshoe halo. */
  private drawPlaceholder(m: MagnetPriorState, power: MagnetPower): void {
    const g = this.fx;
    const top = m.feet - power.bodyH;
    g.fillStyle(0x2f2c3a, 1);
    g.fillTriangle(
      m.x,
      top,
      m.x - power.bodyW / 2,
      m.feet,
      m.x + power.bodyW / 2,
      m.feet
    );
    g.fillStyle(0x0d0b14, 1);
    g.fillCircle(m.x, top + 22, 16);
    g.fillStyle(CYAN, 1);
    g.fillCircle(m.x - 6, top + 22, 2);
    g.fillCircle(m.x + 6, top + 22, 2);
    const key = magnetPriorKeeper(m, power);
    g.lineStyle(7, IRON, 1);
    g.beginPath();
    g.arc(key.x, key.y - 4, 14, Math.PI, 0);
    g.strokePath();
  }

  // ── His breath and his field ───────────────────────────────────────────

  /** The edge of his field: a copper ring line on the floor (P1–P2). */
  private drawFieldEdge(
    sim: SimulationState,
    m: MagnetPriorState,
    def: MagnetPhaseDef,
    power: MagnetPower
  ): void {
    const field = magnetPriorField(m, def, power);
    if (field.fieldPx >= 1500) return;
    const tell = magnetTelegraph(sim);
    const on = m.polarity !== 'neutral';
    const color = on
      ? m.polarity === 'attract'
        ? ATTRACT
        : REPEL
      : tell
        ? tell.polarity === 'attract'
          ? ATTRACT
          : REPEL
        : COPPER;
    const alpha = on ? 0.9 : tell ? 0.4 + 0.4 * tell.progress : 0.45;
    for (const side of [-1, 1] as const) {
      const x = m.x + side * field.fieldPx;
      if (x < 25 || x > (this.level.width ?? 960) - 25) continue;
      const floor = 420;
      this.back.lineStyle(3, color, alpha);
      this.back.lineBetween(x, floor - 2, x, floor - 30);
      for (let k = 0; k < 4; k += 1) {
        const y = floor - 6 - k * 8;
        this.back.lineBetween(x - 4, y, x + 4, y);
      }
      this.light.fillStyle(color, alpha * 0.25);
      this.light.fillRect(x - 2, floor - 34, 4, 34);
    }
  }

  /** His breath: rings closing in (attract) or bursting out (repel), and their warnings. */
  private drawBreath(
    sim: SimulationState,
    m: MagnetPriorState,
    def: MagnetPhaseDef,
    power: MagnetPower
  ): void {
    const key = magnetPriorKeeper(m, power);
    const chest = magnetPriorChest(m, power);
    const tell = magnetTelegraph(sim);
    const steer = def.steerPx ?? power.arrowSteerPx;
    const g = this.fx;
    // Attract: blue rings closing on his keeper.
    if (m.polarity === 'attract') {
      for (let k = 0; k < 3; k += 1) {
        const u = (this.clock * 0.9 + k / 3) % 1;
        const r = 20 + (1 - u) * (steer + 40);
        g.lineStyle(3, ATTRACT, 0.15 + 0.5 * u);
        g.strokeCircle(key.x, key.y, r);
      }
    }
    // Repel: red rings bursting from his chest.
    if (m.polarity === 'repel') {
      for (let k = 0; k < 3; k += 1) {
        const u = (this.clock * 0.9 + k / 3) % 1;
        g.lineStyle(3, REPEL, 0.6 * (1 - u));
        g.strokeCircle(chest.x, chest.y, 30 + u * (steer + 80));
      }
    }
    // Where arrows bend (or are flung): a dashed ring round his keeper.
    if (def.exposed === 'attract') {
      const k =
        m.polarity === 'attract'
          ? 1
          : tell?.polarity === 'attract'
            ? tell.progress
            : 0.15;
      this.dashedCircle(
        g,
        key.x,
        key.y,
        steer,
        m.polarity === 'repel' ? REPEL : ATTRACT,
        0.12 + 0.45 * k
      );
    }
    if (!tell) return;
    // The warning: a ring sweeping in (attract) or out (repel)…
    const p = tell.progress;
    const color = tell.polarity === 'attract' ? ATTRACT : REPEL;
    const r = tell.polarity === 'attract' ? 40 + (1 - p) * 220 : 30 + p * 220;
    g.lineStyle(4, color, 0.25 + 0.55 * p);
    g.strokeCircle(key.x, key.y, r);
    this.light.fillStyle(color, 0.1 + 0.25 * p);
    this.light.fillCircle(key.x, key.y, 26 + 10 * p);
    // …and the repel's 8 nail lines, drawn faintly where they'll stop.
    if (tell.polarity === 'repel') {
      const plats = sim.level.platforms;
      for (let i = 0; i < NAIL_DIRS.length; i += 1) {
        const end = magnetNailPath(sim, plats, i);
        if (!end) continue;
        this.dashedLine(
          g,
          chest.x,
          chest.y,
          end.x,
          end.y,
          REPEL,
          0.15 + 0.4 * p
        );
        g.fillStyle(REPEL, 0.3 + 0.5 * p);
        g.fillCircle(end.x, end.y, 3);
      }
    }
  }

  /**
   * Daily 48's halves: each half's floor tinted by its pulse (blue pull,
   * red throw, grey when a pull is lost for want of a body on the cap) and
   * warmed before its next one, the seam under him, the copper cap lit
   * while it carries a pull, and crates in the pylon rimmed gold.
   */
  private drawHalves(
    sim: SimulationState,
    m: MagnetPriorState,
    def: MagnetPhaseDef
  ): void {
    const h = def.halves;
    const hs = m.halves;
    if (!h || !hs) return;
    const floor = 420;
    const width = this.level.width ?? 1920;
    const tell = magnetTelegraph(sim);
    const band = (side: -1 | 1, color: number, alpha: number): void => {
      const x0 = side < 0 ? 25 : m.x;
      const x1 = side < 0 ? m.x : width - 25;
      this.back.fillStyle(color, alpha);
      this.back.fillRect(x0, floor - 46, x1 - x0, 46);
      this.light.fillStyle(color, alpha * 0.5);
      this.light.fillRect(x0, floor - 4, x1 - x0, 4);
    };
    const halves = [
      [-1, hs.west],
      [1, hs.east],
    ] as const;
    for (const [side, half] of halves) {
      if (half.scheduled === 'attract') {
        band(side, half.drawn ? ATTRACT : IRON, half.drawn ? 0.16 : 0.1);
      } else if (half.scheduled === 'repel') {
        band(side, REPEL, 0.16);
      } else if (tell?.side === side) {
        band(
          side,
          tell.polarity === 'attract' ? ATTRACT : REPEL,
          0.04 + 0.1 * tell.progress
        );
      }
    }
    // The seam between the halves, under him.
    this.dashedLine(this.back, m.x, floor - 2, m.x, floor - 60, COPPER, 0.5);
    // The copper cap: lit while a body stands on it, bright while it draws.
    const cap = h.capSwitch
      ? sim.level.switches.find((s) => s.id === h.capSwitch)
      : undefined;
    if (cap) {
      const held = Boolean(sim.activeSwitches[cap.id]);
      const drawing =
        (hs.west.scheduled === 'attract' && hs.west.drawn) ||
        (hs.east.scheduled === 'attract' && hs.east.drawn);
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 8);
      this.light.fillStyle(
        drawing ? ATTRACT : COPPER,
        held ? (drawing ? 0.35 + 0.25 * pulse : 0.25) : 0.08
      );
      this.light.fillRect(cap.x - 4, cap.y - 6, cap.width + 8, 8);
    }
    for (const crate of sim.crates) {
      if (!hs.home[crate.id]) continue;
      this.front.lineStyle(3, GOLD, 0.6 + 0.3 * Math.sin(this.clock * 6));
      this.front.strokeRect(
        crate.x - 3,
        crate.y - 3,
        crate.size + 6,
        crate.size + 6
      );
    }
  }

  /** His orbiting nails: a shield, clinging in the attract, fallen when he's down. */
  private drawOrbit(
    sim: SimulationState,
    m: MagnetPriorState,
    def: MagnetPhaseDef,
    power: MagnetPower
  ): void {
    if (this.awaitingEntrance) return;
    const t = sim.tick;
    const chest = magnetPriorChest(m, power);
    const down =
      magnetPriorStaggered(m, power, t) || m.ground === 'grounded' || m.broken;
    if (down) return;
    const shield = magnetPriorShieldUp(m, def, power, t);
    const tell = magnetTelegraph(sim);
    const attract = m.polarity === 'attract';
    const r = attract ? 34 : shield ? power.shieldPx : 64;
    const outward = m.polarity === 'repel' || tell?.polarity === 'repel';
    const inward = attract || tell?.polarity === 'attract';
    const spin = this.clock * (shield ? 1.6 : 0.8);
    for (let i = 0; i < ORBIT_NAILS; i += 1) {
      const a = spin + (i / ORBIT_NAILS) * Math.PI * 2;
      const x = chest.x + Math.cos(a) * r;
      const y = chest.y + Math.sin(a) * r * 0.9;
      // Tangent while orbiting; pointing in or out in a pulse.
      const dir = inward ? a + Math.PI : outward ? a : a + Math.PI / 2;
      this.nailAt(this.fx, x, y, dir, 9, shield ? 0.95 : 0.7);
    }
    if (shield) {
      this.dashedCircle(this.fx, chest.x, chest.y, power.shieldPx, NAIL, 0.25);
    }
  }

  /** The keeper: gold while bare, white while rimmed, cracked when staggered. */
  private drawKeeper(
    sim: SimulationState,
    m: MagnetPriorState,
    def: MagnetPhaseDef,
    power: MagnetPower
  ): void {
    if (this.awaitingEntrance) return;
    const t = sim.tick;
    const key = magnetPriorKeeper(m, power);
    const tell = magnetTelegraph(sim);
    const staggered = magnetPriorStaggered(m, power, t);
    const bare = magnetPriorExposed(m, def);
    const rim = magnetPriorRim(m, power, t);
    const forming =
      def.exposed === 'attract' && tell?.polarity === 'attract'
        ? tell.progress
        : 0;
    const k = bare || staggered ? 1 : forming;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    const w = 30;
    const h = 7;
    if (k > 0) {
      const color = staggered ? WHITE : GOLD;
      this.front.fillStyle(IRON_DARK, 0.9 * k);
      this.front.fillRect(key.x - w / 2 - 1, key.y - h / 2 - 1, w + 2, h + 2);
      this.front.fillStyle(color, k);
      this.front.fillRect(key.x - w / 2, key.y - h / 2, w, h);
      this.light.fillStyle(color, (0.25 + 0.3 * pulse) * k);
      this.light.fillCircle(key.x, key.y, power.keeper.radius + 8);
      if (staggered) {
        // A crack down the bar, an arrow stuck in it.
        this.front.lineStyle(2, IRON_DARK, 1);
        this.front.lineBetween(key.x - 2, key.y - h / 2, key.x + 3, key.y);
        this.front.lineBetween(key.x + 3, key.y, key.x - 1, key.y + h / 2);
      }
    }
    if (rim) {
      this.front.lineStyle(2, WHITE, 0.55 + 0.3 * pulse);
      this.front.strokeCircle(key.x, key.y, power.keeper.radius);
    }
    if (bare && !staggered) {
      this.front.lineStyle(2, GOLD, 0.5 + 0.4 * pulse);
      this.front.strokeCircle(key.x, key.y, power.keeper.radius + 4 * pulse);
    }
  }

  // ── Iron ───────────────────────────────────────────────────────────────

  /** Iron crates his breath drives glow its colour and streak. */
  private drawCrates(
    sim: SimulationState,
    m: MagnetPriorState,
    power: MagnetPower
  ): void {
    for (const crate of sim.crates) {
      const def = sim.level.crates.find((c) => c.id === crate.id);
      if (def?.material !== 'iron') continue;
      const v = m.crateVx[crate.id] ?? 0;
      const s = crate.size;
      const cx = crate.x + s / 2;
      const tied = crateTiedDown(sim, crate.id);
      if (m.crateCharged[crate.id]) {
        this.front.lineStyle(2, GOLD, 0.8);
        this.front.strokeRect(crate.x - 2, crate.y - 2, s + 4, s + 4);
      }
      // Daily 48: only its own half's pulse reaches it.
      const pol = magnetHalfPolarity(m, cx < m.x ? -1 : 1);
      if (tied && pol !== 'neutral') {
        // Straining against its tie: a little shiver of light.
        this.light.fillStyle(pol === 'attract' ? ATTRACT : REPEL, 0.18);
        this.light.fillRect(crate.x, crate.y, s, s);
        continue;
      }
      if (Math.abs(v) < 1) continue;
      const toward = (m.x - cx) * v > 0;
      const color = toward ? ATTRACT : REPEL;
      const k = Math.min(1, Math.abs(v) / power.crateMaxPxPerSec);
      this.light.fillStyle(color, 0.2 + 0.35 * k);
      this.light.fillRect(crate.x - 2, crate.y - 2, s + 4, s + 4);
      const back = v > 0 ? crate.x : crate.x + s;
      const dir = v > 0 ? -1 : 1;
      for (let i = 0; i < 4; i += 1) {
        const y = crate.y + 6 + i * 9;
        const len = 18 + 50 * k * (0.6 + 0.4 * Math.sin(this.clock * 30 + i));
        this.fx.lineStyle(2, color, 0.5 * k + 0.2);
        this.fx.lineBetween(back, y, back + dir * len, y);
      }
    }
  }

  /** Nails in flight: iron spikes with a red streak. */
  private drawNails(m: MagnetPriorState): void {
    for (const n of m.nails) {
      const a = Math.atan2(n.dy, n.dx);
      this.fx.lineStyle(2, REPEL, 0.45);
      this.fx.lineBetween(
        n.x,
        n.y,
        n.x - Math.cos(a) * 28,
        n.y - Math.sin(a) * 28
      );
      this.nailAt(this.front, n.x, n.y, a, 14, 1);
    }
  }

  /** Arrows bending into his field get a blue tail (red when flung). */
  private drawSteered(
    sim: SimulationState,
    m: MagnetPriorState,
    def: MagnetPhaseDef,
    power: MagnetPower
  ): void {
    if (m.polarity === 'neutral') return;
    const key = magnetPriorKeeper(m, power);
    const steer = def.steerPx ?? power.arrowSteerPx;
    const color = m.polarity === 'attract' ? ATTRACT : REPEL;
    for (const shot of sim.shots) {
      const d = Math.hypot(shot.x - key.x, shot.y - key.y);
      if (d > steer) continue;
      this.light.fillStyle(color, 0.45);
      this.light.fillCircle(shot.x, shot.y, 6);
      this.fx.lineStyle(2, color, 0.5);
      this.fx.lineBetween(
        shot.x,
        shot.y,
        shot.x - shot.vx / 30,
        shot.y - shot.vy / 30
      );
    }
  }

  /** Scuffed floor where a 45° arrow from the floor reaches his keeper. */
  private drawMarks(def: MagnetPhaseDef): void {
    const floor = 420;
    for (const [x0, x1] of def.marks ?? []) {
      this.fx.fillStyle(0xd9cfb8, 0.16);
      this.fx.fillRect(x0, floor - 3, x1 - x0, 3);
      this.fx.lineStyle(1.5, 0xd9cfb8, 0.45);
      for (let x = x0 + 4; x < x1 - 4; x += 9) {
        const k = ((x * 37) % 7) - 3;
        this.fx.lineBetween(x, floor - 1, x + 6 + k, floor - 3);
      }
    }
  }

  // ── Copper, cages and the grille ───────────────────────────────────────

  /** The P1 grille (iron grating) and the P3 copper cages over the rods. */
  private drawProps(
    sim: SimulationState,
    m: MagnetPriorState,
    power: MagnetPower
  ): void {
    for (const p of sim.level.platforms) {
      if (p.id.includes('grille')) this.drawGrille(p, m, power);
      else if (p.id.includes('cage')) this.drawCage(p);
    }
  }

  private drawGrille(
    p: PlatformDef,
    m: MagnetPriorState,
    power: MagnetPower
  ): void {
    const g = this.front;
    g.fillStyle(IRON_DARK, 0.9);
    g.fillRect(p.x, p.y, p.width, p.height);
    g.lineStyle(2, IRON, 1);
    for (let x = p.x + 3; x < p.x + p.width; x += 7)
      g.lineBetween(x, p.y, x, p.y + p.height);
    for (let y = p.y + 10; y < p.y + p.height; y += 22)
      g.lineBetween(p.x, y, p.x + p.width, y);
    // Spear tips along the top.
    g.fillStyle(IRON, 1);
    for (let x = p.x + 3; x < p.x + p.width; x += 7)
      g.fillTriangle(x - 3, p.y, x + 3, p.y, x, p.y - 8);
    if (m.polarity === 'attract') {
      this.light.fillStyle(ATTRACT, 0.12);
      this.light.fillRect(p.x - 2, p.y, p.width + 4, p.height);
    }
    void power;
  }

  private drawCage(p: PlatformDef): void {
    const g = this.front;
    if (p.height <= 14) {
      // The roof: a copper beam with rivets.
      g.fillStyle(COPPER_DARK, 1);
      g.fillRect(p.x, p.y, p.width, p.height);
      g.fillStyle(COPPER, 1);
      g.fillRect(p.x, p.y, p.width, 4);
      g.fillStyle(GOLD, 0.8);
      for (let x = p.x + 8; x < p.x + p.width; x += 18)
        g.fillCircle(x, p.y + 8, 1.6);
      return;
    }
    // A wall: copper bars.
    g.fillStyle(COPPER_DARK, 0.55);
    g.fillRect(p.x, p.y, p.width, p.height);
    g.lineStyle(3, COPPER, 1);
    g.lineBetween(p.x + 3, p.y, p.x + 3, p.y + p.height);
    g.lineBetween(p.x + p.width - 3, p.y, p.x + p.width - 3, p.y + p.height);
    g.lineStyle(2, COPPER, 0.9);
    for (let y = p.y + 14; y < p.y + p.height; y += 18)
      g.lineBetween(p.x, y, p.x + p.width, y);
  }

  /** Grounding rods: plate, rod, coil and glass cap; arcs to his halo; overheating. */
  private drawRods(
    sim: SimulationState,
    m: MagnetPriorState,
    power: MagnetPower
  ): void {
    const rods = sim.level.groundRods ?? [];
    if (rods.length === 0) return;
    const t = sim.tick;
    const key = magnetPriorKeeper(m, power);
    const arcing = m.ground === 'arcing';
    const grounded = m.ground === 'grounded';
    const hot = m.ground === 'overheat';
    const g = this.front;
    for (const rod of rods) {
      const half = (rod.plateWidth ?? GROUND_PLATE_WIDTH) / 2;
      const held =
        groundRodHolder(sim, rod, ACTOR_WIDTH, ACTOR_HEIGHT) !== null;
      // The plate, lit while someone stands on it.
      g.fillStyle(COPPER_DARK, 1);
      g.fillRect(rod.x - half, rod.y - 5, half * 2, 5);
      g.fillStyle(held ? GOLD : COPPER, 1);
      g.fillRect(rod.x - half + 2, rod.y - 5, half * 2 - 4, 2);
      if (held) {
        this.light.fillStyle(GOLD, 0.25);
        this.light.fillRect(rod.x - half, rod.y - 9, half * 2, 9);
      }
      // The rod stands behind whoever holds the plate: drawn on the back layer.
      const top = rod.y - 5 - ROD_H;
      const b = this.back;
      b.fillStyle(hot ? HOT : COPPER, 1);
      b.fillRect(rod.x - 3, top + 10, 6, ROD_H - 10);
      b.lineStyle(2, hot ? 0xffb08a : ARC, 1);
      for (let k = 0; k < 5; k += 1) {
        const y = top + 26 + k * 6;
        b.lineBetween(rod.x - 7, y, rod.x + 7, y + 3);
      }
      // Glass insulator cap.
      b.fillStyle(GLASS, 0.9);
      b.fillCircle(rod.x, top + 6, 7);
      b.lineStyle(2, COPPER, 1);
      b.strokeCircle(rod.x, top + 6, 7);
      if (hot) {
        const left = Math.max(0, m.groundAt + power.ground.cooldownTicks - t);
        const u = left / power.ground.cooldownTicks;
        this.light.fillStyle(HOT, 0.25 + 0.2 * u);
        this.light.fillCircle(rod.x, top + 20, 18);
        this.front.lineStyle(3, HOT, 0.8);
        this.front.beginPath();
        this.front.arc(
          rod.x,
          top - 10,
          9,
          -Math.PI / 2,
          -Math.PI / 2 + u * Math.PI * 2
        );
        this.front.strokePath();
      }
      if (arcing || grounded) {
        const reach = grounded
          ? 1
          : Math.min(1, (t - m.groundAt) / power.ground.arcTicks);
        this.arcBetween(
          rod.x,
          top + 2,
          key.x,
          key.y,
          reach,
          grounded ? 1 : 0.7
        );
      }
    }
    if (grounded) {
      const left = Math.max(0, m.groundAt + power.ground.groundTicks - t);
      const u = left / power.ground.groundTicks;
      this.front.lineStyle(4, ARC, 0.9);
      this.front.beginPath();
      this.front.arc(
        key.x,
        key.y,
        power.keeper.radius + 14,
        -Math.PI / 2,
        -Math.PI / 2 + u * Math.PI * 2
      );
      this.front.strokePath();
    }
  }

  /** A jagged copper arc from (x0, y0) toward (x1, y1), `reach` of the way. */
  private arcBetween(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    reach: number,
    alpha: number
  ): void {
    const segs = 12;
    const n = Math.max(1, Math.round(segs * reach));
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    let px = x0;
    let py = y0;
    const pts: Array<[number, number]> = [[x0, y0]];
    for (let i = 1; i <= n; i += 1) {
      const u = i / segs;
      const j = i === segs ? 0 : (Math.random() - 0.5) * 22;
      px = x0 + dx * u + nx * j;
      py = y0 + dy * u + ny * j;
      pts.push([px, py]);
    }
    for (const [w, color, a] of [
      [6, ARC, 0.35 * alpha],
      [2, 0xfff1d6, alpha],
    ] as const) {
      this.light.lineStyle(w, color, a);
      this.light.beginPath();
      this.light.moveTo(pts[0]![0], pts[0]![1]);
      for (const [x, y] of pts.slice(1)) this.light.lineTo(x, y);
      this.light.strokePath();
    }
    this.light.fillStyle(ARC, 0.5 * alpha);
    this.light.fillCircle(px, py, 6);
  }

  // ── Defeat ─────────────────────────────────────────────────────────────

  private drawCollapse(
    m: MagnetPriorState,
    power: MagnetPower,
    dtSec: number
  ): void {
    const rate = this.defeatT < COLLAPSE_SEC + 0.5 ? 40 : 3;
    if (Math.random() < dtSec * rate) {
      this.sparks.push({
        x: m.x + (Math.random() - 0.5) * power.bodyW * 1.6,
        y: m.feet - power.bodyH - Math.random() * 40,
        vx: (Math.random() - 0.5) * 60,
        vy: 20 + Math.random() * 60,
        age: 0,
        life: 2.5,
        size: 9,
        color: NAIL,
        nail: true,
        spin: Math.random() * Math.PI,
      });
    }
    if (this.defeatT < COLLAPSE_SEC) return;
    // The two halves of his magnet fall last and click together.
    const fall = Math.min(1, (this.defeatT - COLLAPSE_SEC) / 0.7);
    const floor = 420;
    const top = m.feet - power.keeper.up;
    const y = top + (floor - 10 - top) * fall * fall;
    const gap = 16 * (1 - fall);
    const g = this.fx;
    g.lineStyle(6, IRON, 1);
    g.beginPath();
    g.arc(m.x - 6 - gap, y, 12, Math.PI / 2, (Math.PI * 3) / 2);
    g.strokePath();
    g.beginPath();
    g.arc(m.x + 6 + gap, y, 12, -Math.PI / 2, Math.PI / 2);
    g.strokePath();
    g.fillStyle(GOLD, 1);
    g.fillRect(m.x - 10 - gap, y + 9, 5, 5);
    g.fillRect(m.x + 5 + gap, y + 9, 5, 5);
  }

  // ── Effects ────────────────────────────────────────────────────────────

  private nailAt(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    a: number,
    len: number,
    alpha: number
  ): void {
    const cx = Math.cos(a);
    const sy = Math.sin(a);
    g.lineStyle(3, IRON_DARK, alpha);
    g.lineBetween(
      x - cx * len * 0.5,
      y - sy * len * 0.5,
      x + cx * len * 0.5,
      y + sy * len * 0.5
    );
    g.lineStyle(1.5, NAIL, alpha);
    g.lineBetween(
      x - cx * len * 0.5,
      y - sy * len * 0.5,
      x + cx * len * 0.5,
      y + sy * len * 0.5
    );
    // The head.
    g.lineStyle(2, NAIL, alpha);
    g.lineBetween(
      x - cx * len * 0.5 - sy * 3,
      y - sy * len * 0.5 + cx * 3,
      x - cx * len * 0.5 + sy * 3,
      y - sy * len * 0.5 - cx * 3
    );
  }

  /** His orbiting nails drop when he's staggered or grounded. */
  private dropNails(m: MagnetPriorState, power: MagnetPower, n: number): void {
    const chest = magnetPriorChest(m, power);
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      this.sparks.push({
        x: chest.x + Math.cos(a) * 50,
        y: chest.y + Math.sin(a) * 45,
        vx: Math.cos(a) * 40,
        vy: -40 + Math.random() * 30,
        age: 0,
        life: 1.6,
        size: 9,
        color: NAIL,
        nail: true,
        spin: a,
      });
    }
  }

  private dashedCircle(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    r: number,
    color: number,
    alpha: number
  ): void {
    const n = Math.max(12, Math.round(r / 8));
    g.lineStyle(2, color, alpha);
    for (let i = 0; i < n; i += 2) {
      const a0 = (i / n) * Math.PI * 2 + this.clock * 0.3;
      const a1 = ((i + 1) / n) * Math.PI * 2 + this.clock * 0.3;
      g.beginPath();
      g.arc(x, y, r, a0, a1);
      g.strokePath();
    }
  }

  private dashedLine(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
    alpha: number
  ): void {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.floor(len / 12));
    g.lineStyle(2, color, alpha);
    for (let i = 0; i < n; i += 2) {
      const u0 = i / n;
      const u1 = Math.min(1, (i + 1) / n);
      g.lineBetween(
        x0 + (x1 - x0) * u0,
        y0 + (y1 - y0) * u0,
        x0 + (x1 - x0) * u1,
        y0 + (y1 - y0) * u1
      );
    }
  }

  private hitFx(a: ActorState): void {
    soundManager.playCloneShot();
    const cx = a.x + ACTOR_WIDTH / 2;
    const cy = a.y + ACTOR_HEIGHT / 2;
    this.rings.push({ x: cx, y: cy, age: 0, color: REPEL, radius: 50 });
    this.burst(cx, cy, 14, REPEL, 200);
  }

  private drawRings(dtSec: number): void {
    const gfx = this.front;
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += dtSec;
      const t = r.age / 0.7;
      if (t >= 1) {
        this.rings.splice(i, 1);
        continue;
      }
      gfx.lineStyle(5 * (1 - t) + 1, r.color, 0.8 * (1 - t));
      gfx.strokeCircle(r.x, r.y, 14 + t * r.radius);
    }
  }

  private drawSparks(dtSec: number, feet: number): void {
    const floor = Math.max(feet, 420);
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.age += dtSec;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      const k = s.age / s.life;
      if (s.nail) {
        s.vy += 700 * dtSec;
        s.x += s.vx * dtSec;
        s.y += s.vy * dtSec;
        if (s.y >= floor - 2) {
          s.y = floor - 2;
          s.vx = 0;
          s.vy = 0;
        } else {
          s.spin = (s.spin ?? 0) + dtSec * 9;
        }
        this.nailAt(this.fx, s.x, s.y, s.spin ?? 0, s.size, 1 - k * k);
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      s.vy += 300 * dtSec;
      this.light.fillStyle(s.color, 0.85 * (1 - k));
      this.light.fillCircle(s.x, s.y, s.size);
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
