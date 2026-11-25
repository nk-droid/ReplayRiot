import * as Phaser from 'phaser';
import type { Loadout } from '../../shared/api';
import type { GaolerPower } from '../../shared/bosses';
import { chainEnds } from '../../shared/chain';
import {
  GAOLER_GAUNTLET,
  gaolerAnchorLeft,
  gaolerLockPips,
  gaolerRehearsalRingId,
  rehearsalFloor,
  gaolerBallX,
  gaolerBinds,
  gaolerBox,
  gaolerChainsInReach,
  gaolerFlailRing,
  gaolerGauntlet,
  gaolerKeyhole,
  gaolerKeyholeOpen,
  gaolerPhase,
  gaolerPower,
  gaolerShearsSide,
  gaolerStaggered,
  gaolerTetherLeft,
  gaolerWindup,
  type GaolerFlailState,
  type GaolerPhaseDef,
  type GaolerRehearsalDef,
  type GaolerRehearsalFlailDef,
  type GaolerRehearsalFlailState,
  type GaolerState,
} from '../../shared/gaoler';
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
  /** Hard-edged dust puffs grow and fade; sparks fall. */
  puff?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

const SHEET = 'ironchain-gaoler';
/** Cells of his standard 4×4 sheet (front view). */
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
 * Each cell's keyhole, source px right of the cutter's anchor (the centroid
 * of its feet): drawn this far back, the padlock stays on his centre line
 * from frame to frame (7 points and 10 sweeps to screen right).
 */
const KEY_DX = [
  27.5, 26.4, 26.4, 28.7, 21.8, 25.9, 27, 82.1, 20.4, 27, 25.5, 33.5, 35, 27,
  27, 27,
];
const ENTRANCE: Array<[number, number]> = [
  [FRAME.emerge, 0.4],
  [FRAME.rise, 0.4],
  [FRAME.roar, 0.7],
  [FRAME.taunt, 0.6],
];
const ROAR_AT_SEC = 0.8;
const COLLAPSE_SEC = 0.9;
/** His hands (where the flail chains leave), from his centre and feet. */
const HAND_DX = 60;
const HAND_UP = 82;
/** The P2 bait marks: scuffed floor this far from him. */
const BAIT_PX = 220;

const IRON = 0x2e2e36;
const IRON_LIGHT = 0x5a5a66;
const IRON_DARK = 0x16141f;
const LINK = 0x4a4a54;
const BRASS = 0xe3b85a;
const BRASS_DARK = 0x8a6a2a;
const CYAN = 0x38e0ff;
const VIOLET = 0xb06bff;
const GOLD = 0xffd166;
const FORGE = 0xff6a1a;
const RED = 0xff3048;
const WHITE = 0xffffff;
const DUST = 0xc9bfae;
/** Daily 47: each rehearsal flail's pip colour (padlock lamp and chain tag). */
const PIP_COLOR: Record<string, number> = {
  A: 0xffbe0b,
  B: 0x38e0ff,
  C: 0xff4fd8,
};
const pipColor = (pip: string): number => PIP_COLOR[pip] ?? GOLD;
const pipHex = (pip: string): string =>
  `#${pipColor(pip).toString(16).padStart(6, '0')}`;

/**
 * Stage 44's boss on stage: the Ironchain Gaoler swinging his flails (a red
 * arc on the floor for a sweep, a shadow marker under the target for a
 * slam), the balls embedded with their brass rings (cyan while they take a
 * hook), tied flails' tether rings, his keyhole (gold while both weapons
 * are tied), padlock glyphs over actors whose chain is on him (their arrows
 * can't open it), P3's walk and shears (red cut-lines on chains in reach,
 * the gauntlet ring), staggers, and his collapse with the Ratchet Grip
 * gauntlet left on the floor. Presentation only: `gaoler.ts` decides.
 */
export class GaolerStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: GaolerPower | null;
  private frame = -1;
  private clock = 0;
  private awaitingEntrance = false;
  private entranceT = -1;
  private roared = false;
  private tauntT = 0;
  private hitT = 0;
  private brokenT = -1;
  private defeatT = -1;
  private lastLandAt = -100;
  private lastLandSide: -1 | 1 = -1;
  private sparks: Spark[] = [];
  private rings: Ring[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  /** Daily 47: each rehearsal flail's pip letter on its pulley. */
  private pipTags: Phaser.GameObjects.Text[] = [];

  /** The run's loadout (relics stretch stagger and tether timers). */
  private loadout: Loadout | undefined;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = gaolerPower(level);
    this.back = scene.add.graphics().setDepth(8.4);
    this.fx = scene.add.graphics().setDepth(15.5);
    this.front = scene.add.graphics().setDepth(22);
    this.light = scene.add
      .graphics()
      .setDepth(24)
      .setBlendMode(Phaser.BlendModes.ADD);

    // Daily 47: a pip letter tags each flail's pulley (the padlock's colours).
    const rehearsal = level.gaoler?.[0]?.rehearsal;
    const start = level.gaoler?.[0]?.start;
    if (rehearsal && start) {
      for (const fd of rehearsal.flails) {
        const p = this.pulley(fd, start.x, start.y);
        this.pipTags.push(
          scene.add
            .text(fd.ring.x, p.y - 12, fd.pip, {
              fontFamily: 'Inter, system-ui, sans-serif',
              fontSize: '14px',
              fontStyle: '900',
              color: '#0b0719',
              backgroundColor: pipHex(fd.pip),
              padding: { x: 5, y: 1 },
            })
            .setOrigin(0.5, 1)
            .setDepth(15.6)
            .setResolution(2)
        );
      }
    }

    const meta = bossFrameMeta[SHEET] ?? null;
    if (!meta || !scene.textures.exists(`boss-${SHEET}-f0`)) return;
    this.meta = meta;
    // His cells hold a ~448 px figure: 220 world px is ≈ 0.49× (≤ 0.5×).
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

  /** He rises from the casting pit, roars and points under the title card. */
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
    const [kind, a, b] = ev.split(':');
    const g = sim.gaoler;
    const power = this.power;
    if (!g || !power) return;
    const key = gaolerKeyhole(g, power);
    const def = gaolerPhase(this.level, g.phase);
    const rehearsal = def?.rehearsal;
    const flailOf = (pip: string | undefined) =>
      rehearsal?.flails.find((f) => f.pip === pip);
    switch (kind) {
      case 'gaoler-windup':
      case 'gaoler-r-windup':
        soundManager.playClockTick();
        break;
      // Daily 47: a rehearsal flail slams its zone, is held down or let go.
      case 'gaoler-r-slam': {
        const fd = flailOf(a);
        if (!fd) break;
        const floor = rehearsalFloor(fd, power);
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(160, 0.004);
        this.dust(fd.ring.x, floor, 12);
        this.burst(fd.ring.x, floor - 6, 8, FORGE, 160);
        break;
      }
      case 'gaoler-r-anchored': {
        const fd = flailOf(a);
        if (!fd) break;
        const hold = ev.endsWith(':hold');
        soundManager.playSwitchOn();
        this.rings.push({
          ...fd.ring,
          age: 0,
          color: pipColor(fd.pip),
          radius: 40,
        });
        this.floatLabel(
          hold ? `${fd.pip} HELD — 1 S` : `${fd.pip} ANCHORED`,
          fd.ring.x,
          fd.ring.y - 26,
          pipHex(fd.pip)
        );
        break;
      }
      case 'gaoler-r-freed': {
        const fd = flailOf(a);
        if (!fd) break;
        if (b !== 'ripped') soundManager.playRopeSnap();
        this.burst(fd.ring.x, fd.ring.y, 12, FORGE, 180);
        const say: Record<string, string> = {
          ripped: 'RIPPED FREE',
          snapped: 'SNAPPED',
          hauled: 'OFF THE BRACE',
        };
        const text = b ? say[b] : undefined;
        if (text) this.floatLabel(text, fd.ring.x, fd.ring.y - 30, '#ff9a5a');
        break;
      }
      case 'gaoler-land': {
        const f = g.flails[Number(a)];
        const x = Number(b);
        this.lastLandAt = sim.tick;
        this.lastLandSide = f?.side ?? -1;
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(200, 0.005);
        this.dust(x, g.feet, 12);
        this.burst(x, g.feet - 6, 8, FORGE, 160);
        break;
      }
      case 'gaoler-anchored': {
        const f = g.flails[Number(a)];
        if (!f) break;
        const ring = gaolerFlailRing(g, f, power);
        soundManager.playSwitchOn();
        this.rings.push({ ...ring, age: 0, color: BRASS, radius: 40 });
        this.floatLabel('ANCHORED', ring.x, ring.y - 26, '#e3b85a');
        break;
      }
      case 'gaoler-gauntlet-tied': {
        const gl = gaolerGauntlet(g, power);
        soundManager.playSwitchOn();
        this.rings.push({ ...gl, age: 0, color: BRASS, radius: 40 });
        this.floatLabel('SHEARS HELD', gl.x, gl.y - 26, '#e3b85a');
        break;
      }
      case 'gaoler-ripped': {
        soundManager.playRopeSnap();
        const idx = Number(a);
        const p =
          a === 'gauntlet'
            ? gaolerGauntlet(g, power)
            : rehearsal
              ? null
              : g.flails[idx]
                ? gaolerFlailRing(g, g.flails[idx]!, power)
                : null;
        if (p) {
          this.burst(p.x, p.y, 12, FORGE, 180);
          this.floatLabel('RIPPED FREE', p.x, p.y - 30, '#ff9a5a');
        }
        break;
      }
      case 'gaoler-tore':
        soundManager.playRopeSnap();
        break;
      case 'gaoler-shears': {
        soundManager.playBossRoar();
        const gl = gaolerGauntlet(g, power);
        // Above where "SHEARS HELD" appears when the hand is tied soon after.
        this.floatLabel('SHEARS — TIE HIS HAND', gl.x, gl.y - 60, '#ff9a5a');
        break;
      }
      case 'gaoler-shears-held':
        soundManager.playClockTick();
        break;
      case 'gaoler-snip': {
        soundManager.playRopeSnap();
        const gl = gaolerGauntlet(g, power);
        this.burst(gl.x + gaolerShearsSide(g) * 40, gl.y, 16, FORGE, 220);
        this.floatLabel('SNIP', gl.x, gl.y - 30, '#ff9a5a');
        break;
      }
      case 'gaoler-snap': {
        soundManager.playArrowSnap();
        const pips = def ? gaolerLockPips(g, def) : null;
        const say: Record<string, string> = {
          shut: pips
            ? `LOCKED — HOLD ${pips.join(' + ')} DOWN`
            : 'LOCKED — TIE BOTH HANDS',
          bound: 'YOUR CHAIN IS ON HIM — A FREE HAND MUST SHOOT',
          staggered: 'DOWN',
        };
        const text = a ? say[a] : undefined;
        if (text) this.floatLabel(text, key.x, key.y - 30, '#ffffff');
        break;
      }
      case 'gaoler-stagger':
        this.hitT = 0.5;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(260, 0.007);
        this.rings.push({ ...key, age: 0, color: GOLD, radius: 130 });
        this.burst(key.x, key.y, 26, GOLD, 220);
        this.floatLabel(
          rehearsal
            ? `LOCK ${b ?? '1'} OF ${rehearsal.locks.length} — UNLOCKED`
            : `UNLOCKED — ${b ?? '2'} SEALS`,
          key.x,
          key.y - 60,
          '#ffd166'
        );
        break;
      case 'clone-shot':
        if (b === 'gaoler') {
          const ghost = sim.ghosts[Number(a)];
          if (ghost) this.hitFx(ghost);
        }
        break;
      case 'player-died':
        if (a === 'gaoler') this.hitFx(sim.player);
        break;
      case 'gaoler-defeated':
        this.defeatT = 0;
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.shake(460, 0.009);
        this.rings.push({ ...key, age: 0, color: GOLD, radius: 300 });
        this.burst(key.x, key.y, 24, CYAN, 240);
        this.floatLabel(
          'The Ironchain Gaoler — unlocked.',
          g.x,
          g.feet - 250,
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
    this.back.clear();
    this.fx.clear();
    this.front.clear();
    this.light.clear();
    const g = sim.gaoler;
    const power = this.power;
    const def = g ? gaolerPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;

    const live = sim.status === 'running' && !g.defeated && !g.broken;
    if (def.throws.some((t) => t.mode === 'slam')) this.drawBaitMarks(g);
    if (live) {
      g.flails.forEach((f) => this.drawTelegraph(sim, g, f, power));
    }
    this.drawGaoler(sim, g, def, power);
    if (def.rehearsal) {
      this.drawRehearsal(sim, g, def.rehearsal, power, live);
      if (live) this.drawPips(sim, g, def, power);
    }
    if (this.defeatT < 0) {
      g.flails.forEach((f, i) => this.drawFlail(sim, g, f, i, power));
      if (def.shears) this.drawShears(sim, g, power);
      if (live) this.drawKeyhole(sim, g, def, power);
      if (live) this.drawBound(sim);
    } else {
      this.drawCollapse(g, power, dtSec);
    }

    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xffe2c4, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  // ── The Gaoler ─────────────────────────────────────────────────────────

  private pickFrame(
    sim: SimulationState,
    g: GaolerState,
    power: GaolerPower
  ): { frame: number; flip: boolean } {
    const t = sim.tick;
    const one = (frame: number, flip = false) => ({ frame, flip });
    if (this.defeatT >= 0) {
      return one(this.defeatT < COLLAPSE_SEC ? FRAME.collapse : FRAME.heap);
    }
    if (this.entranceT >= 0) {
      if (!this.roared && this.entranceT >= ROAR_AT_SEC) {
        this.roared = true;
        soundManager.playBossRoar();
        this.scene.cameras.main.shake(300, 0.005);
      }
      let left = this.entranceT;
      for (const [frame, sec] of ENTRANCE) {
        if (left < sec) return one(frame);
        left -= sec;
      }
      this.entranceT = -1;
    }
    if (gaolerStaggered(g, power, t, this.loadout) || this.hitT > 0)
      return one(FRAME.hit);
    if (this.brokenT >= 0 || g.broken) return one(FRAME.enraged);
    if (this.tauntT > 0) return one(FRAME.taunt, sim.player.x < g.x);
    if (g.shears === 'telegraph' || g.shears === 'held') {
      return one(FRAME.taunt, gaolerShearsSide(g) < 0);
    }
    const winding = g.flails.find((f) => f.mode === 'windup');
    if (winding) {
      const w = gaolerWindup(winding, power, t);
      return one((w?.progress ?? 0) < 0.5 ? FRAME.windup : FRAME.charged);
    }
    // Daily 47: he works the rehearsal flails over their pulleys.
    const rf = g.rehearsal?.flails ?? [];
    if (rf.some((f) => f.mode === 'slam')) return one(FRAME.cast);
    if (rf.some((f) => f.mode === 'windup')) return one(FRAME.windup);
    if (rf.some((f) => f.mode === 'anchored')) return one(FRAME.roar);
    if (t - this.lastLandAt < 12) return one(FRAME.cast, this.lastLandSide < 0);
    if (g.walking) {
      return one(Math.floor(t / 15) % 2 === 0 ? FRAME.recover : FRAME.idle[0]!);
    }
    if (g.flails.some((f) => f.mode === 'anchored')) return one(FRAME.roar);
    if (g.flails.some((f) => f.mode === 'out')) return one(FRAME.recover);
    return one(FRAME.idle[Math.floor(t / 12) % 4] ?? 0);
  }

  private drawGaoler(
    sim: SimulationState,
    g: GaolerState,
    def: GaolerPhaseDef,
    power: GaolerPower
  ): void {
    const hidden = this.awaitingEntrance;
    const strained = g.flails.some(
      (f) =>
        f.mode === 'anchored' &&
        gaolerTetherLeft(f.tiedAt, power, sim.tick, this.loadout) <=
          power.strainShowTicks
    );
    const shake =
      this.hitT > 0
        ? Math.sin(this.clock * 70) * 4 * (this.hitT / 0.5)
        : strained
          ? Math.sin(this.clock * 55) * 1.6
          : 0;
    const bob = g.walking ? Math.abs(Math.sin(this.clock * 6)) * 2 : 0;
    if (!hidden && this.defeatT < 0) {
      this.back.fillStyle(0x0b0719, 0.35);
      this.back.fillEllipse(g.x, g.feet + 2, power.bodyW * 1.3, 12);
    }
    if (!this.sprite || !this.meta) {
      if (!hidden) this.drawPlaceholder(g, power);
      return;
    }
    const pick = this.pickFrame(sim, g, power);
    this.showFrame(pick.frame);
    const dx = (KEY_DX[this.frame] ?? 27) * this.scale;
    const sx = g.x + shake + (pick.flip ? dx : -dx);
    const feet = g.feet - bob;
    this.sprite.setPosition(sx, feet).setFlipX(pick.flip);
    this.glow?.setPosition(sx, feet).setFlipX(pick.flip);
    let alpha = 1;
    if (hidden) alpha = 0;
    else if (this.entranceT >= 0) alpha = Math.min(1, this.entranceT / 0.3);
    else if (this.defeatT >= COLLAPSE_SEC + 1.6) {
      alpha = Math.max(0.55, 1 - (this.defeatT - COLLAPSE_SEC - 1.6) / 2);
    }
    this.sprite.setAlpha(alpha);
    const open = gaolerKeyholeOpen(sim, g, def);
    const winding = g.flails.some((f) => f.mode === 'windup');
    const color =
      this.hitT > 0
        ? WHITE
        : open
          ? GOLD
          : winding || g.shears === 'telegraph'
            ? FORGE
            : IRON_LIGHT;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    this.glow
      ?.setTint(color)
      .setAlpha(
        alpha * (open || winding ? 0.35 + 0.2 * pulse : 0.1 + 0.1 * pulse)
      );
  }

  /** Without his sheet: an iron block with a padlock head (never in normal play). */
  private drawPlaceholder(g: GaolerState, power: GaolerPower): void {
    const b = gaolerBox(g, power);
    this.back.fillStyle(IRON, 0.95);
    this.back.fillRect(b.x, b.y + 50, b.w, b.h - 50);
    this.back.fillStyle(0x6a6a72, 1);
    this.back.fillRect(g.x - 26, b.y + 6, 52, 48);
    this.back.lineStyle(5, 0x6a6a72, 1);
    this.back.beginPath();
    this.back.arc(g.x, b.y + 8, 16, Math.PI, 0);
    this.back.strokePath();
  }

  // ── Flails ─────────────────────────────────────────────────────────────

  private hand(g: GaolerState, side: -1 | 1): { x: number; y: number } {
    return { x: g.x + side * HAND_DX, y: g.feet - HAND_UP };
  }

  /** P2: scuffed floor where his slams have landed before (the bait marks). */
  private drawBaitMarks(g: GaolerState): void {
    const gfx = this.back;
    for (const side of [-1, 1]) {
      const x = g.x + side * BAIT_PX;
      gfx.lineStyle(2, DUST, 0.35);
      for (let k = -2; k <= 2; k += 1) {
        gfx.lineBetween(x - 16 + k * 3, g.feet - 1, x + 10 + k * 4, g.feet - 4);
      }
      gfx.fillStyle(0x0b0719, 0.25);
      gfx.fillEllipse(x, g.feet, 44, 6);
    }
  }

  /** A telegraph: the red arc to a sweep's landing, or a slam's shadow. */
  private drawTelegraph(
    sim: SimulationState,
    g: GaolerState,
    f: GaolerFlailState,
    power: GaolerPower
  ): void {
    const w = gaolerWindup(f, power, sim.tick);
    if (!w) return;
    const ball = gaolerBallX(f);
    const pulse = 0.6 + 0.4 * Math.sin(this.clock * 14);
    const gfx = this.fx;
    if (f.throwMode === 'sweep') {
      const edge = g.x + f.side * (power.bodyW / 2);
      const x0 = Math.min(edge, ball - power.flail.ballR);
      const x1 = Math.max(edge, ball + power.flail.ballR);
      gfx.fillStyle(RED, 0.1 + 0.18 * w.progress);
      gfx.fillRect(x0, g.feet - power.flail.bandH, x1 - x0, power.flail.bandH);
      gfx.lineStyle(3, RED, pulse);
      gfx.beginPath();
      const h = this.hand(g, f.side);
      for (let k = 0; k <= 16; k += 1) {
        const s = k / 16;
        const x = h.x + (ball - h.x) * s;
        const y =
          h.y +
          (g.feet - 14 - h.y) * s -
          Math.sin(s * Math.PI) * 60 * (1 - w.progress * 0.5);
        if (k === 0) gfx.moveTo(x, y);
        else gfx.lineTo(x, y);
      }
      gfx.strokePath();
    } else {
      const half = power.flail.slamHalf;
      gfx.fillStyle(0x0b0719, 0.25 + 0.45 * w.progress);
      gfx.fillEllipse(ball, g.feet - 1, half * 2 * (0.6 + 0.4 * w.progress), 9);
      gfx.lineStyle(2, RED, pulse);
      gfx.strokeEllipse(ball, g.feet - 1, half * 2 + 6, 12);
    }
    // The landing mark and a chevron over the actor it picked.
    gfx.lineStyle(3, RED, pulse);
    gfx.lineBetween(ball - 8, g.feet - 18, ball + 8, g.feet - 2);
    gfx.lineBetween(ball + 8, g.feet - 18, ball - 8, g.feet - 2);
    const target =
      f.target === -1
        ? sim.player
        : f.target >= 0
          ? sim.ghosts[f.target]
          : undefined;
    if (target?.alive) {
      const cx = target.x + ACTOR_WIDTH / 2;
      const cy = target.y - 10;
      gfx.fillStyle(RED, 0.9);
      gfx.fillTriangle(cx - 7, cy - 10, cx + 7, cy - 10, cx, cy);
    }
  }

  /** A thrown flail: its chain from his hand, the ring, the ball, its tether. */
  private drawFlail(
    sim: SimulationState,
    g: GaolerState,
    f: GaolerFlailState,
    idx: number,
    power: GaolerPower
  ): void {
    if (f.mode === 'hand' || f.mode === 'windup') return;
    const t = sim.tick;
    const ring = gaolerFlailRing(g, f, power);
    let ballX = gaolerBallX(f);
    let ringX = ring.x;
    const h = this.hand(g, f.side);
    if (f.mode === 'reel') {
      const k = Math.min(1, (t - f.modeAt) / power.flail.reelTicks);
      ballX += (h.x - ballX) * k;
      ringX += (h.x - ringX) * k;
    }
    const ballY = g.feet - power.flail.ballR + 2;
    const gfx = this.fx;
    // His chain: links from the hand down to the ring.
    this.links(h.x, h.y, ringX, ring.y, f.mode === 'anchored');
    // The ball, half embedded, spikes out.
    const r = power.flail.ballR;
    gfx.fillStyle(IRON_DARK, 1);
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      gfx.fillTriangle(
        ballX + Math.cos(a - 0.25) * r,
        ballY + Math.sin(a - 0.25) * r,
        ballX + Math.cos(a + 0.25) * r,
        ballY + Math.sin(a + 0.25) * r,
        ballX + Math.cos(a) * (r + 7),
        ballY + Math.sin(a) * (r + 7)
      );
    }
    gfx.fillStyle(IRON, 1);
    gfx.fillCircle(ballX, ballY, r);
    gfx.fillStyle(IRON_LIGHT, 1);
    gfx.fillCircle(ballX - 4, ballY - 5, 4);
    if (f.mode === 'out' && t - f.modeAt < 8) {
      this.back.fillStyle(0x0b0719, 0.5);
      this.back.fillEllipse(ballX, g.feet, 50, 8);
    }
    // The brass ring (cyan while it takes a hook).
    gfx.lineStyle(3, BRASS, 1);
    gfx.strokeCircle(ringX, ring.y, 6);
    gfx.lineStyle(1, BRASS_DARK, 1);
    gfx.strokeCircle(ringX, ring.y, 3.5);
    const hookable = (sim.shackles ?? []).some(
      (s) => s.hookable && s.id === `flail-${idx + 1}-ring`
    );
    if (hookable) {
      const p = 0.5 + 0.5 * Math.sin(this.clock * 8);
      gfx.lineStyle(2, CYAN, 0.45 + 0.45 * p);
      gfx.strokeCircle(ringX, ring.y, 10 + 3 * p);
      this.light.fillStyle(CYAN, 0.12 + 0.12 * p);
      this.light.fillCircle(ringX, ring.y, 14);
      // Its embed clock: the ring's cyan arc drains as he gets ready to reel.
      const left = 1 - (t - f.modeAt) / power.flail.embedTicks;
      this.arc(ringX, ring.y, 17, Math.max(0, left), CYAN, 0.7);
    }
    if (f.mode === 'anchored') {
      const left = gaolerTetherLeft(f.tiedAt, power, t, this.loadout);
      const red = left <= power.strainShowTicks;
      this.arc(
        ringX,
        ring.y,
        17,
        Math.min(1, left / power.tetherTicks),
        red ? RED : FORGE,
        red ? 0.6 + 0.4 * Math.sin(this.clock * 20) : 0.85
      );
    }
  }

  // ── Daily 47: the rehearsal flails and the padlock's pips ──────────────

  /** A rehearsal flail's pulley: under his gantry, or up in the roof. */
  private pulley(
    fd: GaolerRehearsalFlailDef,
    gx: number,
    feet: number
  ): { x: number; y: number } {
    const under = Math.abs(fd.ring.x - gx) < 140;
    return { x: fd.ring.x, y: under ? feet + 34 : 46 };
  }

  /**
   * Each rehearsal flail: its scorched zone (red while it winds up), the
   * ball hanging, slamming, lying or reeling back on its pulley chain, its
   * ring (cyan while it takes a hook, with its rest draining), and an
   * anchored flail's clock (forge for a tie, red for a brace hold).
   */
  private drawRehearsal(
    sim: SimulationState,
    g: GaolerState,
    r: GaolerRehearsalDef,
    power: GaolerPower,
    live: boolean
  ): void {
    const t = sim.tick;
    r.flails.forEach((fd, i) => {
      const st = g.rehearsal?.flails[i];
      if (!st) return;
      const floor = rehearsalFloor(fd, power);
      const [x0, x1] = fd.zone;
      const color = pipColor(fd.pip);
      // The scorched slam zone, edged in its pip colour.
      this.back.fillStyle(0x0b0719, 0.32);
      this.back.fillRect(x0, floor - 3, x1 - x0, 3);
      this.back.lineStyle(2, color, 0.35);
      this.back.lineBetween(x0, floor - 1, x0, floor - 9);
      this.back.lineBetween(x1, floor - 1, x1, floor - 9);
      if (live && st.mode === 'windup') {
        const k = Math.min(1, (t - st.modeAt) / Math.max(1, r.windupTicks));
        const pulse = 0.6 + 0.4 * Math.sin(this.clock * 14);
        this.fx.fillStyle(RED, 0.08 + 0.2 * k);
        this.fx.fillRect(
          x0,
          floor - power.flail.slamH,
          x1 - x0,
          power.flail.slamH
        );
        this.fx.lineStyle(2, RED, pulse);
        this.fx.strokeRect(
          x0,
          floor - power.flail.slamH,
          x1 - x0,
          power.flail.slamH
        );
      }
      this.drawRehearsalBall(sim, g, r, fd, st, power, floor);
    });
  }

  private drawRehearsalBall(
    sim: SimulationState,
    g: GaolerState,
    r: GaolerRehearsalDef,
    fd: GaolerRehearsalFlailDef,
    st: GaolerRehearsalFlailState,
    power: GaolerPower,
    floor: number
  ): void {
    const t = sim.tick;
    const rad = power.flail.ballR;
    const p = this.pulley(fd, g.x, g.feet);
    const hang = p.y + 70;
    const down = floor - rad + 2;
    const since = t - st.modeAt;
    let y = hang + Math.sin(this.clock * 2 + fd.ring.x) * 3;
    if (st.mode === 'windup') {
      y = hang - 14 * Math.min(1, since / Math.max(1, r.windupTicks));
    } else if (st.mode === 'slam') {
      const k = Math.min(1, (since + 1) / Math.max(1, r.slamTicks));
      y = hang - 14 + (down - hang + 14) * k * k;
    } else if (st.mode === 'rest' || st.mode === 'anchored') {
      y = down;
    } else if (st.mode === 'retract') {
      const k = Math.min(1, since / Math.max(1, r.retractTicks));
      y = down + (hang - down) * k;
    }
    // His arm works it over the pulley: links from his hand (A, B) and down.
    if (Math.abs(fd.ring.x - g.x) >= 140) {
      const h = this.hand(g, fd.ring.x < g.x ? -1 : 1);
      this.links(h.x, h.y, p.x, p.y, st.mode === 'anchored');
    }
    this.fx.fillStyle(IRON_DARK, 1);
    this.fx.fillCircle(p.x, p.y, 7);
    this.fx.lineStyle(2, pipColor(fd.pip), 0.9);
    this.fx.strokeCircle(p.x, p.y, 7);
    this.links(p.x, p.y, fd.ring.x, y - rad, true);
    // The spiked ball.
    const gfx = this.fx;
    gfx.fillStyle(IRON_DARK, 1);
    for (let k = 0; k < 8; k += 1) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      gfx.fillTriangle(
        fd.ring.x + Math.cos(a - 0.25) * rad,
        y + Math.sin(a - 0.25) * rad,
        fd.ring.x + Math.cos(a + 0.25) * rad,
        y + Math.sin(a + 0.25) * rad,
        fd.ring.x + Math.cos(a) * (rad + 7),
        y + Math.sin(a) * (rad + 7)
      );
    }
    gfx.fillStyle(IRON, 1);
    gfx.fillCircle(fd.ring.x, y, rad);
    gfx.fillStyle(IRON_LIGHT, 1);
    gfx.fillCircle(fd.ring.x - 4, y - 5, 4);
    if (st.mode !== 'rest' && st.mode !== 'anchored') return;
    // The brass ring on the chain just above the ball.
    const ring = fd.ring;
    gfx.lineStyle(3, BRASS, 1);
    gfx.strokeCircle(ring.x, ring.y, 6);
    const id = gaolerRehearsalRingId(fd.pip);
    const hookable = (sim.shackles ?? []).some(
      (s) => s.hookable && s.id === id
    );
    if (hookable) {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 8);
      gfx.lineStyle(2, CYAN, 0.45 + 0.45 * pulse);
      gfx.strokeCircle(ring.x, ring.y, 10 + 3 * pulse);
      this.light.fillStyle(CYAN, 0.12 + 0.12 * pulse);
      this.light.fillCircle(ring.x, ring.y, 14);
      const left = 1 - (t - st.modeAt) / Math.max(1, r.restTicks);
      this.arc(ring.x, ring.y, 17, Math.max(0, left), CYAN, 0.7);
    }
    if (st.mode === 'anchored') {
      const left = gaolerAnchorLeft(sim, st, fd.pip, power);
      if (st.anchor === 'hold') {
        const over = sim.chain?.kit.overTicks ?? 60;
        this.arc(
          ring.x,
          ring.y,
          17,
          Math.min(1, left / Math.max(1, over)),
          RED,
          0.6 + 0.4 * Math.sin(this.clock * 20)
        );
      } else {
        const red = left <= power.strainShowTicks;
        this.arc(
          ring.x,
          ring.y,
          17,
          Math.min(1, left / Math.max(1, power.tetherTicks)),
          red ? RED : FORGE,
          red ? 0.6 + 0.4 * Math.sin(this.clock * 20) : 0.85
        );
      }
    }
  }

  /**
   * The padlock's pips over his keyhole: the current lock's pips lit in
   * their flails' colours (bright while that flail is held down), the rest
   * dark.
   */
  private drawPips(
    sim: SimulationState,
    g: GaolerState,
    def: GaolerPhaseDef,
    power: GaolerPower
  ): void {
    const r = def.rehearsal;
    if (!r) return;
    const key = gaolerKeyhole(g, power);
    const lock = gaolerLockPips(g, def) ?? [];
    const staggered = gaolerStaggered(g, power, sim.tick, this.loadout);
    const n = r.flails.length;
    r.flails.forEach((fd, i) => {
      const x = key.x + (i - (n - 1) / 2) * 16;
      const y = key.y - power.keyhole.radius - 14;
      const st = g.rehearsal?.flails[i];
      const named = lock.includes(fd.pip) && !staggered;
      const held = st?.mode === 'anchored';
      this.front.fillStyle(IRON_DARK, 1);
      this.front.fillCircle(x, y, 6.5);
      this.front.fillStyle(
        named ? pipColor(fd.pip) : 0x3a3a44,
        named ? 1 : 0.9
      );
      this.front.fillCircle(x, y, 4.5);
      if (named && held) {
        this.light.fillStyle(pipColor(fd.pip), 0.35);
        this.light.fillCircle(x, y, 10);
      }
    });
  }

  /** Iron links along a line (taut: straight; free: a little sag). */
  private links(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    taut: boolean
  ): void {
    const gfx = this.fx;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.floor(len / 9));
    const sag = taut ? 0 : Math.min(26, len * 0.12);
    gfx.lineStyle(2, IRON_DARK, 1);
    let px = x0;
    let py = y0;
    for (let k = 1; k <= n; k += 1) {
      const s = k / n;
      const x = x0 + (x1 - x0) * s;
      const y = y0 + (y1 - y0) * s + Math.sin(s * Math.PI) * sag;
      gfx.lineStyle(4, IRON_DARK, 1);
      gfx.lineBetween(px, py, x, y);
      gfx.lineStyle(2, k % 2 === 0 ? LINK : IRON_LIGHT, 1);
      gfx.lineBetween(px, py, x, y);
      px = x;
      py = y;
    }
  }

  /** A clock arc round a ring: `frac` of a full turn, from the top. */
  private arc(
    x: number,
    y: number,
    r: number,
    frac: number,
    color: number,
    alpha: number
  ): void {
    if (frac <= 0) return;
    this.front.lineStyle(3, color, alpha);
    this.front.beginPath();
    this.front.arc(
      x,
      y,
      r,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * Math.min(1, frac)
    );
    this.front.strokePath();
  }

  // ── P3: the shears and his gauntlet ────────────────────────────────────

  private drawShears(
    sim: SimulationState,
    g: GaolerState,
    power: GaolerPower
  ): void {
    if (g.shears !== 'telegraph' && g.shears !== 'held') {
      return;
    }
    const t = sim.tick;
    const side = gaolerShearsSide(g);
    const gl = gaolerGauntlet(g, power);
    const gfx = this.fx;
    // Blades: open through the telegraph (closing as the snip comes), held
    // wide open while his hand is tied.
    const k =
      g.shears === 'telegraph'
        ? Math.min(1, (t - g.shearsAt) / power.shears.telegraph)
        : 0;
    const open = g.shears === 'held' ? 0.55 : 0.5 - 0.35 * k;
    const len = 50;
    for (const s of [-1, 1]) {
      const a = (side < 0 ? Math.PI : 0) + s * open;
      const tipX = gl.x + Math.cos(a) * len;
      const tipY = gl.y + Math.sin(a) * len;
      gfx.fillStyle(0xb9b4cc, 1);
      gfx.fillTriangle(gl.x, gl.y - 3, gl.x, gl.y + 3, tipX, tipY);
      gfx.lineStyle(1, IRON_DARK, 1);
      gfx.lineBetween(gl.x, gl.y, tipX, tipY);
    }
    gfx.fillStyle(BRASS, 1);
    gfx.fillCircle(gl.x, gl.y, 4);
    // The glint, and red cut-lines on every chain in reach.
    if (g.shears === 'telegraph') {
      const p = 0.5 + 0.5 * Math.sin(this.clock * 16);
      this.light.fillStyle(WHITE, 0.25 + 0.35 * p);
      this.light.fillCircle(gl.x + side * 30, gl.y - 4, 5 + 3 * p);
      for (const c of gaolerChainsInReach(sim)) {
        if (c.target?.id === GAOLER_GAUNTLET) continue;
        const ends = chainEnds(sim, c);
        if (!ends) continue;
        this.dashed(ends.holder.x, ends.holder.y, ends.target.x, ends.target.y);
      }
      // The gauntlet ring takes a hook: cyan, with the snip's clock.
      const hookable = (sim.shackles ?? []).some(
        (s) => s.hookable && s.id === GAOLER_GAUNTLET
      );
      if (hookable) {
        gfx.lineStyle(2, CYAN, 0.45 + 0.45 * p);
        gfx.strokeCircle(gl.x, gl.y, 10 + 3 * p);
        this.light.fillStyle(CYAN, 0.12 + 0.12 * p);
        this.light.fillCircle(gl.x, gl.y, 14);
      }
      this.arc(gl.x, gl.y, 17, 1 - k, RED, 0.8);
    }
    gfx.lineStyle(3, BRASS, 1);
    gfx.strokeCircle(gl.x, gl.y + 8, 6);
    if (g.gauntletTiedAt >= 0) {
      const left = gaolerTetherLeft(g.gauntletTiedAt, power, t, this.loadout);
      const red = left <= power.strainShowTicks;
      this.arc(
        gl.x,
        gl.y + 8,
        15,
        Math.min(1, left / power.tetherTicks),
        red ? RED : FORGE,
        0.85
      );
    }
  }

  private dashed(x0: number, y0: number, x1: number, y1: number): void {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.floor(len / 12));
    const shift = (this.clock * 3) % 1;
    this.front.lineStyle(2, RED, 0.9);
    for (let k = 0; k < n; k += 1) {
      const s0 = (k + shift) / n;
      const s1 = Math.min(1, (k + shift + 0.5) / n);
      this.front.lineBetween(
        x0 + (x1 - x0) * s0,
        y0 + (y1 - y0) * s0,
        x0 + (x1 - x0) * s1,
        y0 + (y1 - y0) * s1
      );
    }
  }

  // ── The keyhole and his lock's rule ────────────────────────────────────

  private drawKeyhole(
    sim: SimulationState,
    g: GaolerState,
    def: GaolerPhaseDef,
    power: GaolerPower
  ): void {
    const key = gaolerKeyhole(g, power);
    const r = power.keyhole.radius;
    if (gaolerStaggered(g, power, sim.tick, this.loadout)) {
      this.front.lineStyle(3, WHITE, 0.8);
      this.front.strokeCircle(key.x, key.y, r);
      return;
    }
    if (!gaolerKeyholeOpen(sim, g, def)) return;
    const pulse = 0.6 + 0.4 * Math.sin(this.clock * 10);
    this.front.lineStyle(3, GOLD, pulse);
    this.front.strokeCircle(key.x, key.y, r);
    this.front.lineStyle(1, VIOLET, 0.7);
    this.front.strokeCircle(key.x, key.y, r + 5);
    this.light.fillStyle(GOLD, 0.2 + 0.15 * pulse);
    this.light.fillCircle(key.x, key.y, r + 8);
    // His padlock's shackle jolts up.
    this.front.lineStyle(4, 0x8c8aa3, 1);
    this.front.beginPath();
    this.front.arc(key.x, key.y - 34 - 6 * pulse, 12, Math.PI, 0);
    this.front.strokePath();
  }

  /** A small brass padlock over each actor whose chain is on him. */
  private drawBound(sim: SimulationState): void {
    const mark = (a: ActorState, owner: number): void => {
      if (!a.alive || !gaolerBinds(sim, owner)) return;
      const cx = a.x + ACTOR_WIDTH / 2;
      const top = a.y - 18;
      this.front.fillStyle(BRASS, 0.95);
      this.front.fillRect(cx - 5, top, 10, 8);
      this.front.lineStyle(2, BRASS, 0.95);
      this.front.beginPath();
      this.front.arc(cx, top, 3.5, Math.PI, 0);
      this.front.strokePath();
      this.front.fillStyle(IRON_DARK, 1);
      this.front.fillRect(cx - 1, top + 2, 2, 4);
    };
    mark(sim.player, -1);
    sim.ghosts.forEach((ghost) => mark(ghost, ghost.ghostIndex));
  }

  // ── Defeat ─────────────────────────────────────────────────────────────

  private drawCollapse(
    g: GaolerState,
    power: GaolerPower,
    dtSec: number
  ): void {
    const rate = this.defeatT < COLLAPSE_SEC + 0.5 ? 50 : 4;
    if (Math.random() < dtSec * rate) {
      this.sparks.push({
        x: g.x + (Math.random() - 0.5) * power.bodyW,
        y: g.feet - Math.random() * power.bodyH * 0.6,
        vx: (Math.random() - 0.5) * 120,
        vy: -60 - Math.random() * 80,
        age: 0,
        life: 0.7 + Math.random() * 0.6,
        size: 2 + Math.random() * 2.5,
        color: Math.random() < 0.6 ? IRON_LIGHT : CYAN,
      });
    }
    if (this.defeatT < COLLAPSE_SEC) return;
    // His right gauntlet rolls free: the Ratchet Grip.
    const roll = Math.min(1, (this.defeatT - COLLAPSE_SEC) / 0.6);
    const x = g.x - 90 * roll;
    const y = g.feet - 9;
    const spin = roll * Math.PI * 3;
    const gfx = this.fx;
    gfx.fillStyle(IRON, 1);
    gfx.fillRoundedRect(x - 11, y - 7, 22, 14, 4);
    gfx.lineStyle(3, BRASS, 1);
    gfx.strokeCircle(x, y, 7);
    for (let k = 0; k < 8; k += 1) {
      const a = spin + (k / 8) * Math.PI * 2;
      gfx.lineStyle(2, CYAN, 0.9);
      gfx.lineBetween(
        x + Math.cos(a) * 7,
        y + Math.sin(a) * 7,
        x + Math.cos(a) * 10,
        y + Math.sin(a) * 10
      );
    }
    const p = 0.5 + 0.5 * Math.sin(this.clock * 5);
    this.light.fillStyle(CYAN, 0.12 + 0.12 * p);
    this.light.fillCircle(x, y, 18);
  }

  // ── Effects ────────────────────────────────────────────────────────────

  private hitFx(a: ActorState): void {
    soundManager.playCloneShot();
    const cx = a.x + ACTOR_WIDTH / 2;
    const cy = a.y + ACTOR_HEIGHT / 2;
    this.rings.push({ x: cx, y: cy, age: 0, color: FORGE, radius: 50 });
    this.burst(cx, cy, 14, FORGE, 200);
  }

  private dust(x: number, feet: number, n: number): void {
    for (let i = 0; i < n; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 30,
        y: feet - 4,
        vx: (Math.random() - 0.5) * 140,
        vy: -30 - Math.random() * 50,
        age: 0,
        life: 0.5 + Math.random() * 0.3,
        size: 3 + Math.random() * 2,
        color: DUST,
        puff: true,
      });
    }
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
    for (const tag of this.pipTags) tag.destroy();
    this.pipTags = [];
    this.back.destroy();
    this.fx.destroy();
    this.front.destroy();
    this.light.destroy();
    this.sprite?.destroy();
    this.glow?.destroy();
  }
}
