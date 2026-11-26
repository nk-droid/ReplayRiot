import * as Phaser from 'phaser';
import type { TwinSwapPower } from '../../shared/bosses';
import {
  jesterMask,
  jesterMaskOpen,
  jestersCycle,
  jestersExposure,
  jestersHookable,
  jestersPhase,
  jestersPower,
  jestersRopeTurn,
  jestersRopeZone,
  jestersShuffleTarget,
  type JestersPhaseDef,
  type JestersState,
} from '../../shared/jesters';
import { crateRope, type LevelDef, type Point } from '../../shared/levels';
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
  /** Ash drifts up; sparks and bells fall. */
  puff?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

const SHEET = 'twinswap-jesters';
/**
 * Standard frames of the pair sheet (`twinswap-jesters-split.jpg` holds
 * each frame twice: cell 2f is Tick, 2f + 1 Tock): idle (0–3), emerge (4:
 * the cartwheel), rise (5: "ta-da", masks open after a toss), roar (6: the
 * laugh), taunt (7: pointing, a trade's telegraph), wind-up (8: the chain
 * pulled taut, a twin swap's telegraph and the rope), charged (9: the toss
 * wind-up), cast (10: the swap spiral), recover (11: the bow), hit (12),
 * enraged (13: the fumble), collapse (14: the tangle heap), disintegrate
 * (15).
 */
const FRAME = {
  idle: [0, 1, 2, 3],
  cartwheel: 4,
  tada: 5,
  laugh: 6,
  point: 7,
  pull: 8,
  charged: 9,
  spiral: 10,
  bow: 11,
  hit: 12,
  fumble: 13,
  heap: 14,
  ash: 15,
};
const DEFEAT_SEC = 3.2;

const CYAN = 0x38e0ff;
const MAGENTA = 0xff3fb4;
const COLOURS = [CYAN, MAGENTA];
const GOLD = 0xffd166;
const BRASS = 0xb8893a;
const BRASS_LIGHT = 0xe3b85a;
const IRON = 0x8a8e99;
const IRON_DARK = 0x4d505b;
const WHITE = 0xffffff;
const CRIMSON = 0xff3048;
const ICE = 0xbfefff;
const INDIGO = 0x1a1433;

/**
 * Stage 114's boss on stage: Tick and Tock, each cut from their split
 * sheet (mirrored to face each other), and everything code-drawn around
 * them: open masks' gold rims (white while armoured, juggled bells while
 * guarded), brass ankle rings (cyan pulse while offered), the cyan →
 * magenta swap arc and spirals, the pointing ring and dotted link on the
 * body a trade will take, the countdown on a traded body, jingle-ball
 * landing rings and balls, the jump rope and its frosted boards, the gold
 * star, the icicle chandelier over its crate, fumble stars and the
 * defeat's ash and bells. Chains and binds are `ChainRenderer`'s.
 * Presentation only: `jesters.ts` decides.
 */
export class JestersStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprites: Phaser.GameObjects.Image[] = [];
  private readonly glows: Phaser.GameObjects.Image[] = [];
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: TwinSwapPower | null;
  private frames = [-1, -1];
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private flashT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private defeatAt: Point[] = [];
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = jestersPower(level);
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
    // Their cells hold a ≈ 331 px figure: 150 world px is ≈ 0.45× (≤ 0.5×).
    this.scale = (level.boss?.height ?? 150) / Math.max(1, meta.figureHeight);
    const smallW = Math.ceil(meta.width / meta.glowScale);
    const smallH = Math.ceil(meta.height / meta.glowScale);
    const glowW = smallW + meta.glowPad * 2;
    const glowH = smallH + meta.glowPad * 2;
    for (let j = 0; j < 2; j += 1) {
      this.glows.push(
        scene.add
          .image(0, 0, `boss-${SHEET}-g${j}`)
          .setOrigin(
            (meta.glowPad + smallW / 2) / glowW,
            (meta.glowPad + meta.baseline / meta.glowScale) / glowH
          )
          .setScale(this.scale * (meta.width / smallW))
          .setDepth(8.5)
          .setBlendMode(Phaser.BlendModes.ADD)
      );
      this.sprites.push(
        scene.add
          .image(0, 0, `boss-${SHEET}-f${j}`)
          .setOrigin(0.5, meta.baseline / meta.height)
          .setScale(this.scale)
          .setDepth(9)
      );
    }
  }

  private showFrame(j: number, frame: number): void {
    const sprite = this.sprites[j];
    const index = frame * 2 + j;
    if (!sprite || this.frames[j] === index) return;
    const key = `boss-${SHEET}-f${index}`;
    if (!this.scene.textures.exists(key)) return;
    this.frames[j] = index;
    sprite.setTexture(key);
    this.glows[j]?.setTexture(`boss-${SHEET}-g${index}`);
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  public awaitEntrance(): void {
    this.awaitingEntrance = true;
  }

  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  /** They cartwheel onto their marks and bow under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** You failed: they laugh. */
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
    const parts = ev.split(':');
    const kind = parts[0];
    const g = sim.jesters;
    const power = this.power;
    if (!g || !power) return;
    const head = (j: number): Point => {
      const jb = g.jesters[j]!;
      return { x: jb.x, y: jb.y - power.body.h - 8 };
    };
    switch (kind) {
      case 'jesters-swap': {
        soundManager.playClockTick();
        // Daily 82: the three-way shuffle: all three bodies spin.
        if (parts[1] === 'shuffle') {
          for (const jb of g.jesters) this.spiral(jb.x, jb.y - 70);
          const a = sim.ghosts[Number(parts[2])];
          if (a) {
            const c = this.centreOf(a);
            this.spiral(c.x, c.y);
            this.floatLabel('SHUFFLED', c.x, a.y - 14, '#ffd166');
          }
          break;
        }
        if (parts[1] === 'twin') {
          for (const jb of g.jesters) this.spiral(jb.x, jb.y - 70);
        } else {
          const j = Number(parts[2]);
          const who = Number(parts[3]);
          const jb = g.jesters[j]!;
          this.spiral(jb.x, jb.y - 70);
          const a = who < 0 ? sim.player : sim.ghosts[who];
          if (a) {
            const c = this.centreOf(a);
            this.spiral(c.x, c.y);
            this.floatLabel('TRADED', c.x, a.y - 14, '#ffd166');
          }
        }
        break;
      }
      case 'jesters-point': {
        const j = Number(parts[1]);
        const p = head(j);
        this.floatLabel(
          j === 0 ? 'TICK POINTS' : 'TOCK POINTS',
          p.x,
          p.y,
          j === 0 ? '#38e0ff' : '#ff3fb4'
        );
        break;
      }
      case 'jesters-toss':
        soundManager.playBell();
        break;
      // Daily 82: Tick picks the nearest echo (or none: a twin swap).
      case 'jesters-shuffle': {
        const p = head(0);
        this.floatLabel(
          parts[1] === 'twin' ? 'NO ECHO · TWIN SWAP' : 'TICK PICKS AN ECHO',
          p.x,
          p.y,
          '#38e0ff'
        );
        break;
      }
      // Daily 82: one archer can't pair its own hits.
      case 'jesters-solo': {
        const p = head(g.pending?.j ?? 0);
        soundManager.playBossLaugh();
        this.floatLabel('TWO ARCHERS!', p.x, p.y, '#ffd166');
        break;
      }
      // Daily 82: the knot cut; an arrow glancing off the gilt sheath.
      case 'jesters-knot': {
        const k = this.knot();
        if (k) this.burst(k.x, k.y, 16, GOLD, 200);
        break;
      }
      case 'jesters-gilt':
        soundManager.playArrowSnap();
        break;
      case 'jesters-chime': {
        const x = Number(parts[1]);
        const y = Number(parts[2]);
        soundManager.playStunHit();
        this.rings.push({ x, y: y - 10, age: 0, color: GOLD, radius: 80 });
        this.burst(x, y - 12, 14, ICE, 180);
        break;
      }
      case 'jesters-mask': {
        const j = Number(parts[1]);
        const m = jesterMask(g, power, j);
        this.burst(m.x, m.y, 10, COLOURS[j]!, 160);
        break;
      }
      case 'jesters-dodge': {
        const j = Number(parts[1]);
        const p = head(j);
        soundManager.playBossLaugh();
        this.floatLabel('HA! BOTH AT ONCE', p.x, p.y, '#ffd166');
        break;
      }
      case 'jesters-strike': {
        if (parts[2] === 'none') break;
        soundManager.playBossHit();
        this.flashT = 0.25;
        this.scene.cameras.main.shake(180, 0.006);
        for (let j = 0; j < 2; j += 1) {
          const m = jesterMask(g, power, j);
          this.rings.push({ ...m, age: 0, color: GOLD, radius: 60 });
          this.burst(m.x, m.y, 18, GOLD, 240);
        }
        break;
      }
      case 'jesters-fumble': {
        soundManager.playDrawbridgeSlam();
        const p = head(Number(parts[1]?.split(',')[0] ?? 0));
        this.floatLabel('THE ACT STALLS', p.x, p.y, '#e3b85a');
        break;
      }
      case 'jesters-trip':
        soundManager.playDrawbridgeSlam();
        this.floatLabel(
          'TRIPPED',
          (g.jesters[0].x + g.jesters[1].x) / 2,
          g.jesters[0].y - 170,
          '#e3b85a'
        );
        break;
      case 'jesters-tangle': {
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(140, 0.004);
        const x = Number(parts[1]);
        this.floatLabel('TANGLED', x, g.jesters[0].y - 120, '#e3b85a');
        break;
      }
      case 'jesters-crushed': {
        const jb = g.jesters[Number(parts[1])]!;
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(220, 0.01);
        this.burst(jb.x, jb.y - 40, 30, ICE, 300);
        break;
      }
      case 'jesters-hup': {
        const x = (g.jesters[0].x + g.jesters[1].x) / 2;
        this.floatLabel('HUP!', x, g.jesters[0].y - 160, '#bfefff');
        break;
      }
      case 'jesters-traded': {
        const who = Number(parts[1]);
        const a = who < 0 ? sim.player : sim.ghosts[who];
        if (a) {
          const c = this.centreOf(a);
          this.burst(c.x, c.y, 12, 0x9aa0b4, 120);
        }
        break;
      }
      case 'jesters-snap':
        soundManager.playArrowSnap();
        break;
      case 'jesters-defeated':
        this.defeatT = 0;
        this.defeatAt = g.jesters.map((jb) => ({ x: jb.x, y: jb.y }));
        soundManager.playBossDefeat();
        break;
      default:
        break;
    }
  }

  // ── Per frame ──────────────────────────────────────────────────────────

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.flashT = Math.max(0, this.flashT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const g = sim.jesters;
    const power = this.power;
    const def = g ? jestersPhase(this.level, g.phase) : null;
    this.drawStage(sim, def);
    if (!g || !power || !def) return;
    const live =
      sim.status === 'running' && !g.defeated && !g.broken && !this.hidden();
    if (live) this.drawRope(g, def, power);
    this.drawJesters(sim, g, def, power);
    if (live) {
      this.drawMasks(g, def, power);
      this.drawAnkles(g, def, power);
      this.drawSwapArc(g, def);
      this.drawShuffle(sim, g, def);
      this.drawTrade(sim, g, power);
      this.drawTraded(sim, g, power);
      this.drawWrapped(sim, g);
      this.drawBalls(g, power);
    }
    if (this.flashT > 0) {
      this.light.fillStyle(WHITE, this.flashT * 0.6);
      this.light.fillRect(view.x, view.y, view.width, view.height);
    }
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xe8f8ff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  private hidden(): boolean {
    return this.awaitingEntrance;
  }

  private centreOf(a: ActorState): Point {
    return { x: a.x + ACTOR_WIDTH / 2, y: a.y + ACTOR_HEIGHT / 2 };
  }

  /** The gold star, the frosted rope boards, the icicle chandelier. */
  private drawStage(sim: SimulationState, def: JestersPhaseDef | null): void {
    const floor = this.level.platforms.find((p) => p.id === 'ft-floor');
    const y = floor?.y ?? 440;
    // The painted gold star under the chandelier.
    const cx = 720;
    const pts: Phaser.Math.Vector2[] = [];
    for (let k = 0; k < 10; k += 1) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 === 0 ? 38 : 16;
      pts.push(
        new Phaser.Math.Vector2(
          cx + Math.cos(a) * r,
          y + 2 + Math.sin(a) * r * 0.18
        )
      );
    }
    this.back.fillStyle(BRASS_LIGHT, 0.55);
    this.back.fillPoints(pts, true);
    // P3: the rime-frosted boards the rope sweeps.
    if (def?.act === 'rope') {
      const shimmer = 0.5 + 0.5 * Math.sin(this.clock * 1.6);
      this.back.fillStyle(ICE, 0.16 + 0.06 * shimmer);
      this.back.fillRect(590, y - 2, 260, 6);
      for (let x = 596; x < 850; x += 22) {
        this.back.fillStyle(WHITE, 0.25);
        this.back.fillRect(x, y - 1, 8, 2);
      }
    }
    // Daily 82: box R's iron railings and the chandelier's gilt rope.
    this.drawRailings(def);
    this.drawGilt(sim, def);
    // The chandelier: drawn over its crate while it hangs, falls, lies.
    const id = def?.chandelier;
    const crate = id ? sim.crates.find((c) => c.id === id) : null;
    if (crate) {
      const x0 = crate.x;
      const y0 = crate.y;
      const s = crate.size;
      this.fx.fillStyle(INDIGO, 0.92);
      this.fx.fillRect(x0 - 4, y0 + s * 0.3, s + 8, s * 0.28);
      this.fx.lineStyle(3, BRASS, 1);
      this.fx.strokeEllipse(x0 + s / 2, y0 + s * 0.44, s + 12, s * 0.34);
      this.fx.lineStyle(2, BRASS_LIGHT, 0.9);
      this.fx.lineBetween(x0 + s / 2, y0, x0 + s / 2, y0 + s * 0.3);
      this.fx.lineBetween(x0 + 6, y0 + s * 0.3, x0 + s / 2, y0 + 4);
      this.fx.lineBetween(x0 + s - 6, y0 + s * 0.3, x0 + s / 2, y0 + 4);
      for (let k = 0; k < 6; k += 1) {
        const ix = x0 + 4 + (k * (s - 8)) / 5;
        const len = 14 + ((k * 7) % 3) * 8;
        this.fx.fillStyle(ICE, 0.95);
        this.fx.fillTriangle(
          ix - 4,
          y0 + s * 0.56,
          ix + 4,
          y0 + s * 0.56,
          ix,
          y0 + s * 0.56 + len
        );
      }
      if (crate.hung) {
        const glint = 0.5 + 0.5 * Math.sin(this.clock * 3);
        this.light.fillStyle(ICE, 0.12 + 0.1 * glint);
        this.light.fillCircle(x0 + s / 2, y0 + s * 0.5, s * 0.6);
      }
    }
  }

  /** Daily 82: platforms drawn as iron railings (bars, rails, finials). */
  private drawRailings(def: JestersPhaseDef | null): void {
    for (const id of def?.railing ?? []) {
      const p = this.level.platforms.find((q) => q.id === id);
      if (!p) continue;
      this.fx.fillStyle(INDIGO, 0.55);
      this.fx.fillRect(p.x, p.y, p.width, p.height);
      this.fx.lineStyle(3, IRON, 1);
      const bars = Math.max(2, Math.round(p.width / 5));
      for (let b = 0; b < bars; b += 1) {
        const bx = p.x + 1 + ((p.width - 2) * b) / Math.max(1, bars - 1);
        this.fx.lineBetween(bx, p.y + 4, bx, p.y + p.height);
        this.fx.fillStyle(BRASS_LIGHT, 1);
        this.fx.fillTriangle(bx - 3, p.y + 5, bx + 3, p.y + 5, bx, p.y - 3);
      }
      this.fx.lineStyle(2, IRON_DARK, 1);
      for (let y = p.y + 18; y < p.y + p.height; y += 36) {
        this.fx.lineBetween(p.x - 2, y, p.x + p.width + 2, y);
      }
    }
  }

  /** Daily 82: the centre of the chandelier rope's knot, if it has one. */
  private knot(): Point | null {
    const k = this.level.jesters?.find((d) => d.knot)?.knot;
    return k ? { x: k.x + k.w / 2, y: k.y + k.h / 2 } : null;
  }

  /** Daily 82: the gilt sheath over the chandelier's rope, and its bare knot. */
  private drawGilt(sim: SimulationState, def: JestersPhaseDef | null): void {
    const knot = def?.knot;
    const crate = def?.chandelier
      ? sim.crates.find((c) => c.id === def.chandelier)
      : null;
    const cdef = crate
      ? this.level.crates.find((c) => c.id === crate.id)
      : undefined;
    if (!knot || !crate?.hung || !cdef) return;
    const rope = crateRope(cdef, crate);
    if (!rope) return;
    const glint = 0.5 + 0.5 * Math.sin(this.clock * 2.2);
    this.fx.lineStyle(5, BRASS, 1);
    for (let k = 1; k < rope.length; k += 1) {
      this.fx.lineBetween(
        rope[k - 1]!.x,
        rope[k - 1]!.y,
        rope[k]!.x,
        rope[k]!.y
      );
    }
    this.fx.lineStyle(2, GOLD, 0.6 + 0.4 * glint);
    for (let k = 1; k < rope.length; k += 1) {
      this.fx.lineBetween(
        rope[k - 1]!.x,
        rope[k - 1]!.y,
        rope[k]!.x,
        rope[k]!.y
      );
    }
    // The bare knot on its iron cleat: the only place an arrow cuts.
    const cx = knot.x + knot.w / 2;
    const cy = knot.y + knot.h / 2;
    this.fx.fillStyle(IRON_DARK, 1);
    this.fx.fillRect(knot.x, cy + 4, knot.w, 5);
    this.fx.fillStyle(0xc9a66b, 1);
    this.fx.fillCircle(cx, cy, 5);
    this.light.fillStyle(CRIMSON, 0.12 + 0.12 * glint);
    this.light.fillCircle(cx, cy, 10);
  }

  /**
   * Daily 82: who the shuffle will take. While they juggle a dashed ring
   * marks the echo nearest Tick; in the telegraph three juggling pins arc
   * to their destinations (Tick → the echo's spot, Tock → Tick's, the echo
   * → Tock's) with a marker on each.
   */
  private drawShuffle(
    sim: SimulationState,
    g: JestersState,
    def: JestersPhaseDef
  ): void {
    if (def.act !== 'shuffle' || g.mode !== 'act') return;
    const [tick, tock] = g.jesters;
    const s = g.shuffle;
    if (!s) {
      const { c } = jestersCycle(g, def);
      if (c < 108 || c >= 150) return;
      const i = jestersShuffleTarget(sim);
      const a = i === null ? null : sim.ghosts[i];
      if (!a) return;
      const p = this.centreOf(a);
      for (let k = 0; k < 8; k += 1) {
        const a0 = this.clock * 1.5 + (k * Math.PI) / 4;
        this.front.lineStyle(2, CYAN, 0.75);
        this.front.beginPath();
        this.front.arc(p.x, p.y, 24, a0, a0 + 0.4);
        this.front.strokePath();
      }
      return;
    }
    const a = s.target === null ? null : sim.ghosts[s.target];
    if (!a) return;
    const e = { x: a.x + ACTOR_WIDTH / 2, y: a.y + ACTOR_HEIGHT };
    const legs: Array<{ from: Point; to: Point; color: number }> = [
      { from: { x: tick.x, y: tick.y - 90 }, to: e, color: CYAN },
      {
        from: { x: tock.x, y: tock.y - 90 },
        to: { x: tick.x, y: tick.y },
        color: MAGENTA,
      },
      {
        from: { x: e.x, y: e.y - 30 },
        to: { x: tock.x, y: tock.y },
        color: GOLD,
      },
    ];
    const t = Math.min(1, (g.clock - s.at) / Math.max(1, s.swapAt - s.at));
    for (const leg of legs) {
      const mx = (leg.from.x + leg.to.x) / 2;
      const my = Math.min(leg.from.y, leg.to.y) - 80;
      const at = (u: number): Point => ({
        x:
          (1 - u) * (1 - u) * leg.from.x +
          2 * (1 - u) * u * mx +
          u * u * leg.to.x,
        y:
          (1 - u) * (1 - u) * leg.from.y +
          2 * (1 - u) * u * my +
          u * u * leg.to.y,
      });
      // The dotted arc, then the pin riding it.
      for (let i = 0; i < 20; i += 2) {
        const p0 = at(i / 20);
        const p1 = at((i + 1) / 20);
        this.light.lineStyle(2, leg.color, 0.55);
        this.light.lineBetween(p0.x, p0.y, p1.x, p1.y);
      }
      const pin = at(t);
      const spin = this.clock * 9;
      this.fx.lineStyle(4, WHITE, 1);
      this.fx.lineBetween(
        pin.x - Math.cos(spin) * 7,
        pin.y - Math.sin(spin) * 7,
        pin.x + Math.cos(spin) * 7,
        pin.y + Math.sin(spin) * 7
      );
      this.fx.fillStyle(leg.color, 1);
      this.fx.fillCircle(
        pin.x + Math.cos(spin) * 7,
        pin.y + Math.sin(spin) * 7,
        3
      );
      // Where it lands.
      this.front.lineStyle(2, leg.color, 0.9);
      this.front.strokeEllipse(leg.to.x, leg.to.y - 2, 40, 10);
    }
  }

  /** The jump rope: the manacle chain swung between their hands. */
  private drawRope(
    g: JestersState,
    def: JestersPhaseDef,
    power: TwinSwapPower
  ): void {
    const zone = jestersRopeZone(g, def, power);
    if (!zone || g.mode !== 'act') return;
    const turn = jestersRopeTurn(g, def);
    const { c } = jestersCycle(g, def);
    const windup = def.act === 'rope' && c < 36;
    if (turn === null && !windup) return;
    const top = zone.y - 150;
    // 0 at a bottom pass: the rope on the floor; 0.5 over their heads.
    const lift = turn === null ? 0 : (1 - Math.cos(turn * Math.PI * 2)) / 2;
    const sag = zone.y - 4 - lift * (zone.y - 4 - top);
    const x1 = zone.x1 - 18;
    const x2 = zone.x2 + 18;
    const hy = zone.y - 70;
    const n = 18;
    for (let i = 0; i < n; i += 1) {
      const t0 = i / n;
      const t1 = (i + 1) / n;
      const yAt = (t: number): number =>
        hy + (sag - hy) * Math.sin(t * Math.PI) * (turn === null ? 1 : 1);
      const ya = turn === null ? zone.y - 4 : yAt(t0);
      const yb = turn === null ? zone.y - 4 : yAt(t1);
      this.fx.lineStyle(4, i % 2 === 0 ? IRON : IRON_DARK, 1);
      this.fx.lineBetween(x1 + (x2 - x1) * t0, ya, x1 + (x2 - x1) * t1, yb);
    }
    // Danger near a bottom pass: the frosted boards flash.
    if (turn !== null && (turn < 0.12 || turn > 0.88)) {
      this.light.fillStyle(CRIMSON, 0.18);
      this.light.fillRect(zone.x1, zone.y - 40, zone.x2 - zone.x1, 40);
    }
  }

  private pickFrame(g: JestersState, def: JestersPhaseDef, j: number): number {
    const power = this.power!;
    const jb = g.jesters[j]!;
    if (this.defeatT >= 0) {
      return this.defeatT < 0.8
        ? FRAME.hit
        : this.defeatT < 1.9
          ? FRAME.heap
          : FRAME.ash;
    }
    if (g.clock - jb.hitAt < 16) return FRAME.hit;
    if (this.entranceT >= 0 && this.entranceT < 1.2) {
      return this.entranceT < 0.6 ? FRAME.cartwheel : FRAME.bow;
    }
    if (g.mode === 'opening') {
      return g.clock < 40 ? FRAME.cartwheel : FRAME.idle[0]!;
    }
    if (this.tauntT > 0) return FRAME.laugh;
    if (g.clock - g.swappedAt < 12) return FRAME.spiral;
    if (g.mode === 'fumble' || g.mode === 'trip') return FRAME.fumble;
    if (g.mode === 'tangle') {
      return g.clock - g.modeAt < power.yankTicks ? FRAME.pull : FRAME.heap;
    }
    if (g.clock < jb.bowUntil) return FRAME.bow;
    if (g.clock < jb.laughUntil) return FRAME.laugh;
    if (g.trade?.jester === j) return FRAME.point;
    // Daily 82: Tick points at the echo the shuffle will take.
    if (j === 0 && g.shuffle && g.shuffle.target !== null) return FRAME.point;
    if (jestersHookable(g, def)) return FRAME.pull;
    if (jestersRopeTurn(g, def) !== null) return FRAME.pull;
    const toss = g.balls.find((b) => b.from === j);
    if (toss && g.clock < toss.release) return FRAME.charged;
    if (jestersExposure(g, def, power) === 'toss') return FRAME.tada;
    const beat = Math.floor(this.clock * 3.75 + j * 2) % 4;
    return FRAME.idle[beat] ?? 0;
  }

  private drawJesters(
    sim: SimulationState,
    g: JestersState,
    def: JestersPhaseDef,
    power: TwinSwapPower
  ): void {
    for (let j = 0; j < 2; j += 1) {
      const jb = g.jesters[j]!;
      let x = this.defeatT >= 0 ? (this.defeatAt[j]?.x ?? jb.x) : jb.x;
      const y = this.defeatT >= 0 ? (this.defeatAt[j]?.y ?? jb.y) : jb.y;
      const frame = this.pickFrame(g, def, j);
      // The heap: each half kneels at its side of the knot.
      if (g.mode === 'tangle' && frame === FRAME.heap && g.heap) {
        x = g.heap.x + (jb.x < g.jesters[1 - j]!.x ? -30 : 30);
      }
      if (g.mode === 'fumble' || g.mode === 'trip') {
        x += Math.sin(this.clock * 16 + j) * 2;
      }
      const sprite = this.sprites[j];
      if (sprite && this.meta) {
        this.showFrame(j, frame);
        // Painted facing each other: Tick right, Tock left.
        const natural = j === 0 ? 1 : -1;
        const flip = jb.facing !== natural;
        sprite.setPosition(x, y).setFlipX(flip);
        this.glows[j]?.setPosition(x, y).setFlipX(flip);
        let alpha = 0.98;
        if (this.hidden()) alpha = 0;
        else if (g.broken && this.brokenT > 0.6) {
          alpha = Math.max(0, 0.98 - (this.brokenT - 0.6) / 0.6);
        } else if (this.defeatT >= 0) {
          alpha = Math.max(0, 0.98 - Math.max(0, this.defeatT - 2.3) / 0.8);
        }
        sprite.setAlpha(alpha);
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4 + j);
        this.glows[j]
          ?.setTint(COLOURS[j]!)
          .setAlpha(alpha * (0.08 + 0.06 * pulse));
      } else if (!this.hidden()) {
        // No art: a motley body, a three-pointed hat and a mask.
        this.fx.fillStyle(j === 0 ? 0x2d2f5c : 0x5a2140, 1);
        this.fx.fillRect(x - 16, y - 110, 32, 110);
        this.fx.fillStyle(COLOURS[j]!, 1);
        this.fx.fillCircle(x, y - power.mask.up, 16);
        this.fx.fillStyle(INDIGO, 1);
        this.fx.fillTriangle(x - 22, y - 128, x + 22, y - 128, x, y - 150);
      }
      // Fumbling: dazed clock-hand stars.
      if ((g.mode === 'fumble' || g.mode === 'trip') && !this.hidden()) {
        for (let k = 0; k < 3; k += 1) {
          const a = this.clock * 4 + (k * Math.PI * 2) / 3;
          const sx = x + Math.cos(a) * 22;
          const sy = y - power.body.h - 2 + Math.sin(a) * 6;
          this.light.fillStyle(GOLD, 0.85);
          this.light.fillCircle(sx, sy, 3);
        }
      }
    }
    // Defeat: ash, and their bells rolling away.
    if (
      this.defeatT > 0.8 &&
      this.defeatT < DEFEAT_SEC &&
      Math.random() < 0.5
    ) {
      const p = this.defeatAt[Math.random() < 0.5 ? 0 : 1];
      if (p) {
        this.sparks.push({
          x: p.x + (Math.random() - 0.5) * 50,
          y: p.y - 30 - Math.random() * 100,
          vx: (Math.random() - 0.5) * 30,
          vy: -40 - Math.random() * 60,
          age: 0,
          life: 0.8 + Math.random() * 0.6,
          size: 4 + Math.random() * 4,
          color: Math.random() < 0.5 ? 0x2d2f5c : 0x5a2140,
          puff: true,
        });
        if (Math.random() < 0.3) {
          this.sparks.push({
            x: p.x,
            y: p.y - 60,
            vx: 60 + Math.random() * 120,
            vy: -80,
            age: 0,
            life: 1.2,
            size: 4,
            color: BRASS_LIGHT,
          });
        }
      }
    }
    void sim;
  }

  /** Gold rims on open masks, white while armoured, juggled bells guarding. */
  private drawMasks(
    g: JestersState,
    def: JestersPhaseDef,
    power: TwinSwapPower
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * Math.PI);
    const r = g.mode === 'tangle' ? power.heap.maskRadius : power.mask.radius;
    for (let j = 0; j < 2; j += 1) {
      const m = jesterMask(g, power, j);
      if (jesterMaskOpen(g, def, power, j)) {
        this.front.lineStyle(3, GOLD, 0.7 + 0.3 * pulse);
        this.front.strokeCircle(m.x, m.y, r);
        this.light.fillStyle(GOLD, 0.12 + 0.08 * pulse);
        this.light.fillCircle(m.x, m.y, r + 6);
        if (g.pending && g.pending.j !== j) {
          // The partner's window: a ring running down.
          const t = 1 - (g.clock - g.pending.at) / power.windowTicks;
          this.front.lineStyle(3, COLOURS[j]!, 0.95);
          this.front.beginPath();
          this.front.arc(
            m.x,
            m.y,
            r + 7,
            -Math.PI / 2,
            -Math.PI / 2 + Math.max(0, t) * Math.PI * 2
          );
          this.front.strokePath();
        }
      } else if (g.clock < g.armourUntil) {
        this.front.lineStyle(2, WHITE, 0.6);
        this.front.strokeCircle(m.x, m.y, r);
      } else if (g.mode === 'act' && g.clock >= g.jesters[j]!.bowUntil) {
        // Guarded: three bells juggled in front of the mask.
        for (let k = 0; k < 3; k += 1) {
          const a = this.clock * 7 + (k * Math.PI * 2) / 3 + j;
          this.fx.fillStyle(BRASS_LIGHT, 1);
          this.fx.fillCircle(m.x + Math.cos(a) * 12, m.y + Math.sin(a) * 16, 4);
        }
      }
    }
  }

  /** Brass ankle rings, with a cyan pulse while they're offered. */
  private drawAnkles(
    g: JestersState,
    def: JestersPhaseDef,
    power: TwinSwapPower
  ): void {
    const offered = jestersHookable(g, def);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    for (const jb of g.jesters) {
      const x = jb.x;
      const y = jb.y - power.ankle.up;
      this.front.lineStyle(3, BRASS, 1);
      this.front.strokeCircle(x, y, 6);
      if (offered) {
        this.front.lineStyle(2, CYAN, 0.5 + 0.5 * pulse);
        this.front.strokeCircle(x, y, 10 + pulse * 3);
        this.light.fillStyle(CYAN, 0.16);
        this.light.fillCircle(x, y, 14);
      }
    }
  }

  /** The twin swap's telegraph: a cyan → magenta arc between them. */
  private drawSwapArc(g: JestersState, def: JestersPhaseDef): void {
    if (def.act === 'switcheroo' || !jestersHookable(g, def)) return;
    // Daily 82: a shuffle draws its pins; the arc only for a twin swap.
    if (def.act === 'shuffle' && g.shuffle?.target !== null) return;
    const { c } = jestersCycle(g, def);
    // The rope's wind-up offers ankles too; the arc is the swap's.
    if (def.act === 'rope' && c < 36) return;
    const [a, b] = g.jesters;
    const ax = a.x;
    const ay = a.y - 90;
    const bx = b.x;
    const by = b.y - 90;
    const mx = (ax + bx) / 2;
    const my = Math.min(ay, by) - 90;
    const n = 24;
    let px = ax;
    let py = ay;
    for (let i = 1; i <= n; i += 1) {
      const t = i / n;
      const x = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * mx + t * t * bx;
      const y = (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * my + t * t * by;
      const col = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.IntegerToColor(CYAN),
        Phaser.Display.Color.IntegerToColor(MAGENTA),
        n,
        i
      );
      this.light.lineStyle(
        6,
        Phaser.Display.Color.GetColor(col.r, col.g, col.b),
        0.55
      );
      this.light.lineBetween(px, py, x, y);
      px = x;
      py = y;
    }
  }

  /** A trade's telegraph: the pointing ring on its body and a dotted link. */
  private drawTrade(
    sim: SimulationState,
    g: JestersState,
    power: TwinSwapPower
  ): void {
    const t = g.trade;
    if (!t) return;
    const a = t.target < 0 ? sim.player : sim.ghosts[t.target];
    const jb = g.jesters[t.jester];
    if (!a || !jb) return;
    const c = this.centreOf(a);
    const col = COLOURS[t.jester]!;
    const left = Math.max(0, 1 - (g.clock - t.at) / power.tradeTelegraph);
    const spin = this.clock * 3;
    for (let k = 0; k < 10; k += 1) {
      const a0 = spin + (k * Math.PI) / 5;
      this.front.lineStyle(3, col, 0.9);
      this.front.beginPath();
      this.front.arc(c.x, c.y, 26, a0, a0 + 0.35);
      this.front.strokePath();
    }
    this.front.lineStyle(3, WHITE, 0.9);
    this.front.beginPath();
    this.front.arc(
      c.x,
      c.y,
      32,
      -Math.PI / 2,
      -Math.PI / 2 + left * Math.PI * 2
    );
    this.front.strokePath();
    const from = { x: jb.x, y: jb.y - 90 };
    const n = Math.max(
      4,
      Math.floor(Math.hypot(c.x - from.x, c.y - from.y) / 12)
    );
    for (let i = 0; i < n; i += 2) {
      const t0 = i / n;
      const t1 = Math.min(1, (i + 1) / n);
      this.light.lineStyle(2, col, 0.6);
      this.light.lineBetween(
        from.x + (c.x - from.x) * t0,
        from.y + (c.y - from.y) * t0,
        from.x + (c.x - from.x) * t1,
        from.y + (c.y - from.y) * t1
      );
    }
  }

  /** Bodies wrapped in the tangle: iron coils around them. */
  private drawWrapped(sim: SimulationState, g: JestersState): void {
    if (g.mode !== 'tangle') return;
    for (const owner of g.wrapped) {
      const a = owner < 0 ? sim.player : sim.ghosts[owner];
      if (!a?.alive) continue;
      const c = this.centreOf(a);
      for (let k = 0; k < 3; k += 1) {
        const y = c.y - 10 + k * 10 + Math.sin(this.clock * 6 + k) * 1.5;
        this.front.lineStyle(3, k % 2 === 0 ? IRON : IRON_DARK, 0.95);
        this.front.strokeEllipse(c.x, y, ACTOR_WIDTH + 10, 8);
      }
    }
  }

  /** A traded body's 60 ticks: a grey ring filling until it stalls. */
  private drawTraded(
    sim: SimulationState,
    g: JestersState,
    power: TwinSwapPower
  ): void {
    for (const [slotKey, at] of Object.entries(g.traded)) {
      const left = at + power.tradeStallTicks - g.clock;
      if (left <= 0) continue;
      const slot = Number(slotKey);
      const a = slot === 0 ? sim.player : sim.ghosts[slot - 1];
      if (!a?.alive) continue;
      const c = this.centreOf(a);
      const t = 1 - left / power.tradeStallTicks;
      this.front.lineStyle(3, 0x9aa0b4, 0.95);
      this.front.beginPath();
      this.front.arc(
        c.x,
        a.y - 12,
        8,
        -Math.PI / 2,
        -Math.PI / 2 + t * Math.PI * 2
      );
      this.front.strokePath();
    }
  }

  /** Jingle-balls: the landing ring from the wind-up, then the lob. */
  private drawBalls(g: JestersState, power: TwinSwapPower): void {
    for (const b of g.balls) {
      const col = COLOURS[b.from]!;
      const w = power.toss.zone.w;
      const left = Math.max(0, (b.lands - g.clock) / (b.lands - b.at));
      this.front.lineStyle(2, col, 0.9);
      this.front.strokeEllipse(b.x, b.y - 2, w, 14);
      this.front.lineStyle(2, WHITE, 0.8);
      this.front.strokeEllipse(b.x, b.y - 2, w * left, 14 * left);
      this.light.fillStyle(col, 0.12);
      this.light.fillRect(
        b.x - w / 2,
        b.y - power.toss.zone.h,
        w,
        power.toss.zone.h
      );
      if (g.clock < b.release) continue;
      const t = (g.clock - b.release) / (b.lands - b.release);
      const x = b.sx + (b.x - b.sx) * t;
      const peak = Math.min(b.sy, b.y) - 120;
      const y =
        (1 - t) * (1 - t) * b.sy + 2 * (1 - t) * t * peak + t * t * (b.y - 10);
      this.fx.fillStyle(BRASS_LIGHT, 1);
      this.fx.fillCircle(x, y, 7);
      this.fx.fillStyle(BRASS, 1);
      this.fx.fillRect(x - 4, y + 1, 8, 2);
      this.light.fillStyle(GOLD, 0.25);
      this.light.fillCircle(x, y, 12);
    }
  }

  private spiral(x: number, y: number): void {
    this.rings.push({ x, y, age: 0, color: CYAN, radius: 50 });
    this.rings.push({ x, y, age: -0.08, color: MAGENTA, radius: 36 });
    this.burst(x, y, 10, BRASS_LIGHT, 160);
  }

  private drawRings(dtSec: number): void {
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const r = this.rings[i]!;
      r.age += dtSec;
      if (r.age < 0) continue;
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
        this.front.fillStyle(s.color, 0.5 * (1 - k));
        this.front.fillCircle(s.x, s.y, s.size * (1 + k));
      } else {
        s.vy += 520 * dtSec;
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
    for (const s of this.sprites) s.destroy();
    for (const g of this.glows) g.destroy();
  }
}
