import * as Phaser from 'phaser';
import type { MirrorPower } from '../../shared/bosses';
import type { LevelDef } from '../../shared/levels';
import {
  backFaceExposed,
  matronBody,
  matronFeet,
  matronMode,
  matronPhase,
  matronPoints,
  matronPower,
  matronReeling,
  poolClouded,
  reflectionLive,
  reflectionOf,
  waltzTelegraph,
  type MatronPhaseDef,
  type MatronState,
} from '../../shared/mirrorMatron';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
import {
  bossFrameMeta,
  cutBossCells,
  isRawImageQueued,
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
  /** Glass splinters spin and fall; glints just fade. */
  glass?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

/** Texture ids this stage cuts (`cutBossCells`). */
const MAIN = 'mirror-matron-main';
const RAW_MAIN = 'raw-boss-mirror-matron';
const MAIN_URL = 'assets/bosses/mirror-matron.jpg';

/** The standard 4×4 sheet's 512 px cells, row-major. */
const CELLS = Array.from({ length: 16 }, (_, i) => ({
  x: (i % 4) * 512,
  y: Math.floor(i / 4) * 512,
  w: 512,
  h: 512,
}));

/**
 * Main frames (she faces right): idle ×4, emerge (out of a liquid mirror),
 * rise (floating), roar (both mouths), taunt (pointing), wind-up, charged,
 * cast (shards), recover, hit, enraged, collapse, disintegrate.
 */
const M = {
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
  disintegrate: 15,
};

/** Her ≈ 467 px figure, drawn 220 px tall (≈ 0.47×). */
const FIGURE_H = 220;
/** P3: she floats this far above the dais (presentation only). */
const HOVER = 20;

const CYAN = 0x38e0ff;
const CYAN_CORE = 0xf4fdff;
const GLASS = 0xcfe8ff;
const MAGENTA = 0xff3fb4;
const GOLD = 0xffd166;
const WHITE = 0xffffff;
const LILAC = 0xc7a6e6;
const SILVER = 0xdff4ff;
const CRIMSON = 0x8a1f33;
const STONE = 0x6b6f80;

/**
 * Stage 73's boss on stage: the Mirror Matron on her dais (flipped to face
 * the body she watches), her gold back face during a volley (white while
 * armoured), the heartglass (P3), the shards in flight, every body's glass
 * Reflection (a mirrored copy of its sprite with a magenta rim, gone while
 * shattered), the Waltz's dotted lines, the Looking Pools (clear, clouded
 * gold, shattered), the lorgnette over the watched body, cyan glints on the
 * volley's targets, the rose and heart tiles and the fallen east stair.
 * Presentation only: `mirrorMatron.ts` decides.
 */
export class MirrorMatronStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly power: MirrorPower | null;
  /** Each body's Reflection: a glass copy and a magenta rim behind it. */
  private glassCopies: Phaser.GameObjects.Image[] = [];
  private rimCopies: Phaser.GameObjects.Image[] = [];
  private meta: BossFrameMeta | null = null;
  private frameKey = '';
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private tauntT = 0;
  private hitT = 0;
  private turnT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private waltzT = -1;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private destroyed = false;
  /** Cuts the sheet once a lazy load finishes (removed on destroy). */
  private readonly onLoaded = (): void => this.cutSheet();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = matronPower(level);
    this.back = scene.add.graphics().setDepth(8.4);
    this.fx = scene.add.graphics().setDepth(15.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.sprite = scene.add.image(0, 0, '__DEFAULT').setDepth(9).setAlpha(0);
    this.cutSheet();
    if (!this.meta) {
      const load = scene.load;
      let needStart = false;
      if (!scene.textures.exists(RAW_MAIN) && !isRawImageQueued(RAW_MAIN)) {
        load.image(RAW_MAIN, MAIN_URL);
        needStart = true;
      }
      load.once(Phaser.Loader.Events.COMPLETE, this.onLoaded);
      if (needStart) load.start();
    }
  }

  private cutSheet(): void {
    if (this.destroyed) return;
    if (cutBossCells(this.scene, RAW_MAIN, MAIN, CELLS)) {
      this.meta = bossFrameMeta[MAIN] ?? null;
    }
  }

  // ── Triggers from the scene ────────────────────────────────────────────

  public awaitEntrance(): void {
    this.awaitingEntrance = true;
  }

  public cancelEntrance(): void {
    this.awaitingEntrance = false;
  }

  /** She rises out of the dais inlay under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** You died: she points at you. */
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
    const g = sim.matron;
    const power = this.power;
    const def = g ? matronPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;
    const pts = matronPoints(this.level, g, power);
    const feet = matronFeet(this.level, power);
    switch (kind) {
      case 'matron-turn':
        this.turnT = 0.5;
        break;
      case 'matron-windup':
        soundManager.playClockTick();
        this.floatLabel(
          def.doubleFan ? 'DOUBLE FAN' : 'SHARD VOLLEY',
          feet.x,
          pts.head.y - 40,
          '#38e0ff'
        );
        break;
      case 'matron-volley':
        soundManager.playArrowFire();
        this.burst(pts.head.x + g.facing * 30, feet.y - 130, 10, CYAN, 180);
        break;
      case 'matron-hex': {
        const echo = sim.ghosts[Number(a)];
        if (echo) {
          this.floatLabel(
            'MIRRORED',
            echo.x + ACTOR_WIDTH / 2,
            echo.y - 14,
            '#7fe7ff'
          );
          this.burst(echo.x + 14, echo.y + 19, 10, CYAN, 140, true);
        }
        break;
      }
      case 'matron-shard-snap':
        this.burst(Number(a), Number(b), 4, CYAN, 90, true);
        break;
      case 'matron-stagger':
        this.hitT = 0.6;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(240, 0.006);
        this.rings.push({ ...pts.back, age: 0, color: GOLD, radius: 110 });
        this.burst(pts.back.x, pts.back.y, 18, GOLD, 240, true);
        this.floatLabel('STAGGERED', feet.x, pts.head.y - 50, '#ffd166');
        break;
      case 'matron-snap': {
        soundManager.playArrowSnap();
        const say: Record<string, string> = {
          front: 'HER SERENE FACE · SHOOT FROM BEHIND',
          watched: 'SHE IS WATCHING YOU',
          armoured: 'WHITE RIM',
          shut: 'ONLY WHILE SHE CASTS',
          kind: 'ONLY A STUN ARROW',
          'heart-kind': 'ONLY RESONANCE CRACKS IT',
          'heart-shut': 'STAGGER HER FIRST',
          'heart-back': 'FROM THE FRONT',
        };
        const text = a ? say[a] : undefined;
        if (text) this.floatLabel(text, feet.x, pts.head.y - 46, '#ffffff');
        const at = a?.startsWith('heart') ? pts.heart : pts.head;
        this.rings.push({ ...at, age: 0, color: WHITE, radius: 28 });
        break;
      }
      case 'matron-reflection-shattered': {
        const body = matronBody(sim, Number(a));
        if (body) {
          const r = reflectionOf(body, power);
          soundManager.playCloneShatter();
          this.burst(r.x + 14, r.y + 19, 14, GLASS, 160, true);
          this.burst(r.x + 14, r.y + 19, 6, MAGENTA, 120, true);
        }
        break;
      }
      case 'matron-reflected':
        soundManager.playCloneShatter();
        break;
      case 'matron-waltz-telegraph':
        soundManager.playOrganChord();
        this.floatLabel('THE WALTZ', feet.x, pts.head.y - 60, '#ff3fb4');
        break;
      case 'matron-waltz':
        this.waltzT = 0;
        soundManager.playTimeStop();
        this.scene.cameras.main.flash(180, 255, 63, 180);
        break;
      case 'matron-pool-ripple': {
        const pool = def.pools.find((p) => p.id === a);
        if (pool) {
          this.rings.push({
            x: pool.x + pool.w / 2,
            y: def.floorY - 2,
            age: 0,
            color: SILVER,
            radius: 40,
          });
        }
        break;
      }
      case 'matron-pool-shattered': {
        const pool = def.pools.find((p) => p.id === a);
        if (pool) {
          soundManager.playCloneShatter();
          soundManager.playBossHit();
          this.scene.cameras.main.shake(300, 0.008);
          this.burst(
            pool.x + pool.w / 2,
            def.floorY - 6,
            26,
            SILVER,
            260,
            true
          );
          this.burst(pool.x + pool.w / 2, def.floorY - 6, 12, GOLD, 200);
        }
        break;
      }
      case 'matron-heart':
        this.hitT = 0.6;
        soundManager.playBossHit();
        this.rings.push({ ...pts.heart, age: 0, color: WHITE, radius: 160 });
        this.burst(pts.heart.x, pts.heart.y, 24, LILAC, 260, true);
        break;
      case 'matron-defeated':
        this.defeatT = 0;
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.shake(520, 0.01);
        this.scene.cameras.main.flash(260, 255, 255, 255);
        this.floatLabel(
          'The Mirror Matron — shattered.',
          feet.x,
          pts.head.y - 80,
          '#ffd166'
        );
        break;
      case 'phase-cleared':
        this.brokenT = 0;
        soundManager.playBossRoar();
        break;
      default:
        break;
    }
  }

  // ── Per frame ──────────────────────────────────────────────────────────

  public update(
    sim: SimulationState,
    dtSec: number,
    view: ViewRect,
    ghostSprites: readonly Phaser.GameObjects.Image[],
    playerSprite: Phaser.GameObjects.Image | null
  ): void {
    this.clock += dtSec;
    this.tauntT = Math.max(0, this.tauntT - dtSec);
    this.hitT = Math.max(0, this.hitT - dtSec);
    this.turnT = Math.max(0, this.turnT - dtSec);
    if (this.entranceT >= 0) this.entranceT += dtSec;
    if (this.defeatT >= 0) this.defeatT += dtSec;
    if (this.brokenT >= 0) this.brokenT += dtSec;
    if (this.waltzT >= 0) this.waltzT += dtSec;
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const g = sim.matron;
    const power = this.power;
    const def = g ? matronPhase(this.level, g.phase) : null;
    if (!g || !power || !def) {
      this.hideReflections(0);
      return;
    }
    const live = sim.status === 'running' && !g.defeated && !g.broken;
    this.drawHall(g, def);
    this.drawPools(g, def);
    this.drawMatron(g, def, power);
    this.drawReflections(sim, g, power, ghostSprites, playerSprite);
    if (live) {
      this.drawWaltz(sim, g, power);
      this.drawWeakPoints(g, def, power);
      this.drawWatched(sim, g, def, power);
    }
    this.drawShards(g);
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xf2e6ff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    if (this.waltzT >= 0 && this.waltzT < 0.4) {
      this.front.fillStyle(MAGENTA, 0.18 * (1 - this.waltzT / 0.4));
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  // ── The ballroom ───────────────────────────────────────────────────────

  /** Rose and heart tiles, the dais inlay and the fallen east stair. */
  private drawHall(g: MatronState, def: MatronPhaseDef): void {
    const gfx = this.back;
    const floor = def.floorY;
    // Rose tiles (45° at her back) and heart tiles (45° at the heartglass).
    for (const x of [744, 1176]) {
      gfx.lineStyle(1.5, GOLD, 0.45);
      gfx.strokeEllipse(x, floor - 1, 34, 8);
      for (let k = 0; k < 4; k += 1) {
        const a = (k / 4) * Math.PI;
        gfx.lineBetween(
          x - Math.cos(a) * 16,
          floor - 1 - Math.sin(a) * 3,
          x + Math.cos(a) * 16,
          floor - 1 + Math.sin(a) * 3
        );
      }
    }
    for (const x of [819, 1101]) {
      gfx.lineStyle(1.5, LILAC, def.phaseBreak.kind === 'heart' ? 0.7 : 0.3);
      gfx.strokeEllipse(x, floor - 1, 26, 7);
      gfx.fillStyle(MAGENTA, def.phaseBreak.kind === 'heart' ? 0.35 : 0.12);
      gfx.fillEllipse(x, floor - 1, 8, 3);
    }
    // The mirror inlay in her dais (the door opens in it).
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2);
    gfx.fillStyle(SILVER, g.defeated ? 0.55 : 0.12 + 0.06 * pulse);
    gfx.fillRect(900, 380, 120, 4);
    gfx.lineStyle(1, LILAC, 0.6);
    gfx.strokeRect(900, 380, 120, 4);
    // The east stair fell: rubble where it stood (x 1440–1600).
    gfx.fillStyle(STONE, 0.85);
    const rocks = [
      [1450, 14, 10],
      [1474, 20, 14],
      [1502, 16, 11],
      [1528, 24, 16],
      [1556, 14, 9],
      [1580, 18, 12],
    ] as const;
    for (const [x, w, h] of rocks) {
      gfx.fillRoundedRect(x - w / 2, floor - h, w, h, 3);
    }
    gfx.lineStyle(1, 0x2a2440, 0.8);
    for (const [x, w, h] of rocks) {
      gfx.strokeRoundedRect(x - w / 2, floor - h, w, h, 3);
    }
    // A snapped stringer hanging from balc-R's east end.
    gfx.lineStyle(5, STONE, 0.9);
    gfx.lineBetween(1440, 212, 1470, 262);
  }

  /** Her liquid mirrors: clear silver-lilac, clouded gold, or shattered. */
  private drawPools(g: MatronState, def: MatronPhaseDef): void {
    const floor = def.floorY;
    for (const pool of def.pools) {
      const cx = pool.x + pool.w / 2;
      const state = g.pools[pool.id];
      if (state === 'shattered') {
        this.back.fillStyle(0x1b1626, 0.9);
        this.back.fillEllipse(cx, floor - 1, pool.w, 10);
        this.back.lineStyle(1.5, SILVER, 0.6);
        for (let k = -3; k <= 3; k += 1) {
          this.back.lineBetween(cx + k * 12, floor - 4, cx + k * 9, floor + 3);
        }
        continue;
      }
      const clouded = poolClouded(g, pool.id);
      const ripple = 0.5 + 0.5 * Math.sin(this.clock * 3 + cx);
      this.back.fillStyle(clouded ? 0xf3f0ff : LILAC, clouded ? 0.85 : 0.55);
      this.back.fillEllipse(cx, floor - 1, pool.w, 10);
      this.back.lineStyle(1, SILVER, 0.5 + 0.3 * ripple);
      this.back.strokeEllipse(cx, floor - 1, pool.w * (0.4 + 0.3 * ripple), 4);
      if (clouded) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 8);
        this.front.lineStyle(3, GOLD, 0.6 + 0.35 * pulse);
        this.front.strokeEllipse(cx, floor - 1, pool.w + 6, 14);
        this.light.fillStyle(GOLD, 0.12 + 0.1 * pulse);
        this.light.fillEllipse(cx, floor - 10, pool.w, 26);
      }
    }
  }

  // ── Her figure ─────────────────────────────────────────────────────────

  private drawMatron(
    g: MatronState,
    def: MatronPhaseDef,
    power: MirrorPower
  ): void {
    const meta = this.meta;
    const feet = matronFeet(this.level, power);
    if (!meta) {
      this.sprite.setAlpha(0);
      if (!this.awaitingEntrance) this.drawPlaceholder(g, power);
      return;
    }
    const frame = this.pickFrame(g, def, power);
    const tex = `boss-${MAIN}-f${frame}`;
    if (tex !== this.frameKey && this.scene.textures.exists(tex)) {
      this.frameKey = tex;
      this.sprite.setTexture(tex);
    }
    const hover =
      def.phaseBreak.kind === 'heart' && this.defeatT < 0
        ? HOVER + Math.sin(this.clock * 2) * 3
        : 0;
    const shake = this.hitT > 0 ? Math.sin(this.clock * 70) * 4 * this.hitT : 0;
    const scale = FIGURE_H / Math.max(1, meta.figureHeight);
    this.sprite
      .setOrigin(0.5, meta.baseline / meta.height)
      .setScale(scale)
      .setFlipX(g.facing < 0)
      .setPosition(feet.x + shake, feet.y - hover);
    let alpha = 1;
    if (this.awaitingEntrance) alpha = 0;
    else if (this.entranceT >= 0) alpha = Math.min(1, this.entranceT / 0.4);
    else if (this.defeatT >= 1.6)
      alpha = Math.max(0, 1 - (this.defeatT - 1.6) / 1.4);
    else if (g.broken && this.brokenT >= 0)
      alpha = Math.max(0.35, 1 - this.brokenT);
    this.sprite.setAlpha(alpha);
    const mode = matronMode(g, def, power);
    this.sprite.setTint(
      this.hitT > 0
        ? 0xfff2c0
        : mode === 'windup' || mode === 'cast'
          ? 0xe6f8ff
          : WHITE
    );
  }

  private pickFrame(
    g: MatronState,
    def: MatronPhaseDef,
    power: MirrorPower
  ): number {
    const t = this.clock;
    if (this.defeatT >= 0) {
      if (this.defeatT < 0.5) return M.hit;
      return this.defeatT < 1.5 ? M.collapse : M.disintegrate;
    }
    if (this.entranceT >= 0) {
      if (this.entranceT < 0.7) return M.emerge;
      if (this.entranceT < 1.3)
        return def.phaseBreak.kind === 'heart' ? M.rise : M.roar;
      this.entranceT = -1;
    }
    if (g.broken) return M.roar;
    if (this.hitT > 0) return M.hit;
    const mode = matronMode(g, def, power);
    if (mode === 'opening') return g.clock < 45 ? M.emerge : M.idle[0]!;
    if (mode === 'staggered') return M.recover;
    if (mode === 'windup') {
      return g.clock - g.cycleAt < power.volley.windup / 2
        ? M.windup
        : M.charged;
    }
    if (mode === 'cast') return M.cast;
    if (mode === 'recover') return M.recover;
    if (this.tauntT > 0 || this.turnT > 0) return M.taunt;
    if (waltzTelegraph(g, power) > 0) return M.roar;
    if (def.phaseBreak.kind === 'heart') return M.enraged;
    return M.idle[Math.floor(t * 4) % M.idle.length] ?? 0;
  }

  /** Before the sheet loads: a code-drawn bell gown and two faces. */
  private drawPlaceholder(g: MatronState, power: MirrorPower): void {
    const feet = matronFeet(this.level, power);
    const gfx = this.fx;
    gfx.fillStyle(0x1b1626, 1);
    gfx.fillTriangle(
      feet.x - 60,
      feet.y,
      feet.x + 60,
      feet.y,
      feet.x,
      feet.y - 140
    );
    gfx.fillStyle(0x9fd6f0, 0.6);
    gfx.fillTriangle(
      feet.x - 44,
      feet.y - 4,
      feet.x + 44,
      feet.y - 4,
      feet.x,
      feet.y - 110
    );
    gfx.fillStyle(0xa2307a, 1);
    gfx.fillRect(feet.x - 16, feet.y - 175, 32, 50);
    gfx.fillStyle(0xe9e6f2, 1);
    gfx.fillCircle(feet.x + g.facing * 6, feet.y - 195, 14);
    gfx.fillStyle(0x9a93b5, 1);
    gfx.fillCircle(feet.x - g.facing * 10, feet.y - 195, 11);
    gfx.fillStyle(CRIMSON, 1);
    gfx.fillRect(feet.x - 60, feet.y - 6, 120, 6);
  }

  // ── Weak points ────────────────────────────────────────────────────────

  /** The back face (gold in a volley, white while armoured); the heartglass. */
  private drawWeakPoints(
    g: MatronState,
    def: MatronPhaseDef,
    power: MirrorPower
  ): void {
    const pts = matronPoints(this.level, g, power);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 10);
    const r = power.backFace.radius;
    if (backFaceExposed(g, def, power)) {
      // The screaming back face, lit from within.
      this.light.fillStyle(GOLD, 0.25 + 0.2 * pulse);
      this.light.fillCircle(pts.back.x, pts.back.y, r + 8);
      this.front.lineStyle(3, GOLD, 0.8 + 0.2 * pulse);
      this.front.strokeCircle(pts.back.x, pts.back.y, r - 6);
      this.front.fillStyle(0x1c1640, 0.9);
      this.front.fillEllipse(pts.back.x - g.facing * 3, pts.back.y + 6, 7, 10);
    } else if (g.clock < g.armouredUntil) {
      this.front.lineStyle(2, WHITE, 0.6);
      this.front.strokeCircle(pts.back.x, pts.back.y, r - 6);
    }
    if (def.phaseBreak.kind !== 'heart') return;
    // The heartglass: a faceted pane in her bodice, shining while she reels.
    const open = matronReeling(g);
    const h = pts.heart;
    const s = power.heart.radius * 0.6;
    this.front.fillStyle(open ? SILVER : LILAC, open ? 0.85 : 0.45);
    this.front.fillPoints(
      [
        new Phaser.Math.Vector2(h.x, h.y - s),
        new Phaser.Math.Vector2(h.x + s * 0.7, h.y),
        new Phaser.Math.Vector2(h.x, h.y + s),
        new Phaser.Math.Vector2(h.x - s * 0.7, h.y),
      ],
      true
    );
    this.front.lineStyle(
      2,
      open ? WHITE : MAGENTA,
      open ? 0.6 + 0.4 * pulse : 0.5
    );
    this.front.strokeCircle(h.x, h.y, power.heart.radius - 4);
    if (open) {
      this.light.fillStyle(WHITE, 0.15 + 0.15 * pulse);
      this.light.fillCircle(h.x, h.y, power.heart.radius + 6);
    }
  }

  /** The lorgnette over the body she watches; cyan glints on the volley's targets. */
  private drawWatched(
    sim: SimulationState,
    g: MatronState,
    def: MatronPhaseDef,
    power: MirrorPower
  ): void {
    const w = g.watched === -2 ? undefined : matronBody(sim, g.watched);
    if (w?.alive) {
      const x = w.x + ACTOR_WIDTH / 2;
      const y = w.y - 22 + Math.sin(this.clock * 3) * 2;
      this.front.lineStyle(2, CYAN, 0.9);
      this.front.strokeCircle(x - 6, y, 5);
      this.front.strokeCircle(x + 6, y, 5);
      this.front.lineBetween(x - 1, y, x + 1, y);
      this.front.lineBetween(x + 11, y - 2, x + 16, y - 12);
    }
    const mode = matronMode(g, def, power);
    if (mode !== 'windup' && mode !== 'cast') return;
    for (const idx of g.targets) {
      const a = matronBody(sim, idx);
      if (!a?.alive) continue;
      const x = a.x + ACTOR_WIDTH / 2;
      const y = a.y + ACTOR_HEIGHT / 2;
      for (let k = 0; k < 4; k += 1) {
        const ang = this.clock * 4 + (k * Math.PI) / 2;
        const gx = x + Math.cos(ang) * 22;
        const gy = y + Math.sin(ang) * 26;
        this.light.fillStyle(CYAN, 0.7);
        this.light.fillTriangle(gx - 3, gy, gx + 3, gy, gx, gy - 7);
        this.light.fillTriangle(gx - 3, gy, gx + 3, gy, gx, gy + 7);
      }
    }
  }

  // ── Reflections and the Waltz ──────────────────────────────────────────

  private copyAt(i: number): {
    glass: Phaser.GameObjects.Image;
    rim: Phaser.GameObjects.Image;
  } {
    while (this.glassCopies.length <= i) {
      this.rimCopies.push(
        this.scene.add
          .image(0, 0, '__DEFAULT')
          .setDepth(15.6)
          .setTint(MAGENTA)
          .setTintMode(Phaser.TintModes.FILL)
          .setVisible(false)
      );
      this.glassCopies.push(
        this.scene.add
          .image(0, 0, '__DEFAULT')
          .setDepth(15.7)
          .setTint(GLASS)
          .setVisible(false)
      );
    }
    return { glass: this.glassCopies[i]!, rim: this.rimCopies[i]! };
  }

  private hideReflections(from: number): void {
    for (let i = from; i < this.glassCopies.length; i += 1) {
      this.glassCopies[i]?.setVisible(false);
      this.rimCopies[i]?.setVisible(false);
    }
  }

  /** Every live body's mirrored glass copy, with cracks and a magenta rim. */
  private drawReflections(
    sim: SimulationState,
    g: MatronState,
    power: MirrorPower,
    ghostSprites: readonly Phaser.GameObjects.Image[],
    playerSprite: Phaser.GameObjects.Image | null
  ): void {
    const bodies = [...sim.ghosts.map((_, i) => i), -1];
    const fadeIn = Math.min(1, g.clock / 60);
    bodies.forEach((idx, slot) => {
      const { glass, rim } = this.copyAt(slot);
      const src = idx === -1 ? playerSprite : ghostSprites[idx];
      const a = matronBody(sim, idx);
      if (!src || !a?.alive || !reflectionLive(sim, g, idx) || !src.visible) {
        glass.setVisible(false);
        rim.setVisible(false);
        return;
      }
      const x = 2 * power.axisX - src.x;
      for (const img of [rim, glass]) {
        img
          .setTexture(src.texture.key, src.frame.name)
          .setOrigin(src.originX, src.originY)
          .setFlipX(!src.flipX)
          .setVisible(true);
        img.setDisplaySize(src.displayWidth, src.displayHeight);
      }
      rim
        .setPosition(x, src.y + 1)
        .setScale(rim.scaleX * 1.08, rim.scaleY * 1.04)
        .setAlpha(0.45 * fadeIn);
      glass.setPosition(x, src.y).setAlpha(0.62 * fadeIn);
      // Hairline cracks across the glass.
      const r = reflectionOf(a, power);
      this.fx.lineStyle(1, WHITE, 0.55 * fadeIn);
      this.fx.lineBetween(r.x + 8, r.y + 6, r.x + 16, r.y + 18);
      this.fx.lineBetween(r.x + 16, r.y + 18, r.x + 12, r.y + 30);
      this.fx.lineBetween(r.x + 16, r.y + 18, r.x + 24, r.y + 22);
    });
    this.hideReflections(bodies.length);
  }

  /** Dotted magenta lines between every body and its Reflection. */
  private drawWaltz(
    sim: SimulationState,
    g: MatronState,
    power: MirrorPower
  ): void {
    const left = waltzTelegraph(g, power);
    if (left <= 0) return;
    const k = 1 - left / power.waltzTelegraph;
    for (const idx of [...sim.ghosts.map((_, i) => i), -1]) {
      const a = matronBody(sim, idx);
      if (!a?.alive) continue;
      const r = reflectionOf(a, power);
      const x0 = a.x + ACTOR_WIDTH / 2;
      const x1 = r.x + ACTOR_WIDTH / 2;
      const y = a.y + ACTOR_HEIGHT / 2;
      const span = x1 - x0;
      const steps = Math.max(2, Math.floor(Math.abs(span) / 14));
      for (let s = 0; s < steps; s += 2) {
        const u0 = s / steps;
        const u1 = Math.min(1, (s + 1) / steps);
        const arc = (u: number): number => y - Math.sin(u * Math.PI) * 40;
        this.fx.lineStyle(2, MAGENTA, 0.35 + 0.55 * k);
        this.fx.lineBetween(x0 + span * u0, arc(u0), x0 + span * u1, arc(u1));
      }
    }
  }

  // ── Shards ─────────────────────────────────────────────────────────────

  private drawShards(g: MatronState): void {
    for (const sh of g.shards) {
      const len = Math.sqrt(sh.vx * sh.vx + sh.vy * sh.vy) || 1;
      const ux = sh.vx / len;
      const uy = sh.vy / len;
      const px = -uy;
      const py = ux;
      const tip = { x: sh.x + ux * 10, y: sh.y + uy * 10 };
      const tail = { x: sh.x - ux * 10, y: sh.y - uy * 10 };
      const pts = [
        new Phaser.Math.Vector2(tip.x, tip.y),
        new Phaser.Math.Vector2(sh.x + px * 4, sh.y + py * 4),
        new Phaser.Math.Vector2(tail.x, tail.y),
        new Phaser.Math.Vector2(sh.x - px * 4, sh.y - py * 4),
      ];
      this.light.fillStyle(CYAN, 0.35);
      this.light.fillCircle(sh.x, sh.y, 9);
      this.front.fillStyle(CYAN, 0.95);
      this.front.fillPoints(pts, true);
      this.front.lineStyle(1, CYAN_CORE, 0.9);
      this.front.lineBetween(tail.x, tail.y, tip.x, tip.y);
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
      s.vy += (s.glass ? 520 : 300) * dtSec;
      const k = s.age / s.life;
      if (s.glass) {
        this.front.fillStyle(s.color, 0.9 * (1 - k));
        this.front.fillTriangle(
          s.x,
          s.y - s.size,
          s.x + s.size * 0.6,
          s.y + s.size,
          s.x - s.size * 0.6,
          s.y + s.size
        );
      } else {
        this.light.fillStyle(s.color, 0.9 * (1 - k));
        this.light.fillRect(s.x, s.y, s.size, s.size);
      }
    }
    if (this.sparks.length > 240)
      this.sparks.splice(0, this.sparks.length - 240);
  }

  private burst(
    x: number,
    y: number,
    count: number,
    color: number,
    speed: number,
    glass = false
  ): void {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - (glass ? 80 : 0),
        age: 0,
        life: 0.5 + Math.random() * 0.5,
        size: glass ? 2.5 + Math.random() * 3 : 1.4 + Math.random() * 2,
        color: i % 3 === 0 ? WHITE : color,
        glass,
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
    this.destroyed = true;
    this.scene.load.off(Phaser.Loader.Events.COMPLETE, this.onLoaded);
    for (const label of this.labels) {
      this.scene.tweens.killTweensOf(label);
      label.destroy();
    }
    this.labels = [];
    for (const img of [...this.glassCopies, ...this.rimCopies]) img.destroy();
    this.glassCopies = [];
    this.rimCopies = [];
    this.back.destroy();
    this.fx.destroy();
    this.front.destroy();
    this.light.destroy();
    this.sprite.destroy();
  }
}
