import * as Phaser from 'phaser';
import type { CollectorPower } from '../../shared/bosses';
import { ringPoint } from '../../shared/chain';
import type { LevelDef, Point } from '../../shared/levels';
import {
  anchorRing,
  collectorChest,
  collectorExposed,
  collectorFeet,
  collectorHauled,
  collectorInWater,
  collectorInWindow,
  collectorNextSeal,
  collectorPhase,
  collectorPower,
  collectorRimmed,
  collectorValve,
  type CollectorPhaseDef,
  type CollectorState,
} from '../../shared/leadenCollector';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
import { sluiceLocked } from '../../shared/sluices';
import { waterSurfaceY } from '../../shared/water';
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
  /** Steam and mist drift up; sparks fall. */
  puff?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

/** A stolen thing flying into his ledger. */
type Streak = { from: Point; age: number; color: number };

const SHEET = 'leaden-collector';
/**
 * Cells of his cleaned main sheet (standard order, facing right): idle
 * (0–1), the ledger glowing gold (2: a theft), the scales (3, 7: tallying),
 * crouches (4–5: the wade bob), roar (6: arms up, the Anchor Cast wind-up
 * and the P3 dangle), wind-up (8), charged (9: the double cast's red
 * ledger), cast (10: anchors slammed), recover (11: sliding back), hit
 * (12), enraged (13: P3 idle), collapse (14: hauled kneel and defeat).
 * Cell 15 is blank.
 */
const FRAME = {
  idle: [0, 1],
  theft: 2,
  tally: 3,
  bob: 5,
  roar: 6,
  windup: 8,
  charged: 9,
  cast: 10,
  recover: 11,
  hit: 12,
  enraged: 13,
  kneel: 14,
};
/**
 * His helmet crown per cell, in cell px from the figure's anchor (x, facing
 * right) and its feet (up): the purge valve isn't painted, so it's drawn
 * there (`boss_assets/leaden-collector.md` §9).
 */
const CROWN: Array<[number, number]> = [
  [39, 445],
  [42, 445],
  [39, 445],
  [58, 445],
  [41, 427],
  [40, 398],
  [1, 454],
  [53, 445],
  [22, 444],
  [21, 444],
  [23, 444],
  [40, 437],
  [58, 435],
  [55, 437],
  [75, 370],
  [0, 0],
];
const DEFEAT_SEC = 3.2;

const STEEL = 0x4f6c96;
const STEEL_LIGHT = 0x8fb0d6;
const IRON = 0x2a2d3a;
const IRON_LIGHT = 0x6b7186;
const BRASS = 0xb8893a;
const BRASS_LIGHT = 0xe3b85a;
const AMBER = 0xffb02e;
const GOLD = 0xffd166;
const RED = 0xff3048;
const CYAN = 0x38e0ff;
const STEAM = 0xf2f6ff;
const WHITE = 0xffffff;
const BUOY_RED = 0xc8483a;

/**
 * Stage 95's boss on stage: the Leaden Collector (his cleaned main sheet,
 * mirrored to face his way), up to his chest in the channel, and
 * everything code-drawn around him: the amber Collect ring on the water,
 * the ledger's loot icons and theft streaks, the anchors (the target ring
 * on the bank, the throw, the anchor planted with its brass crown ring,
 * his fist chains), the buoys on their masts, the padlock on lock W's
 * sluice, the brass helmet valve (gold when it takes a Stun, white while
 * rimmed, steaming while he's out), the P2 valve-wheel ring, and the
 * stagger, yank and defeat steam. Presentation only: `leadenCollector.ts`
 * decides.
 */
export class LeadenCollectorStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: CollectorPower | null;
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
  private streaks: Streak[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private ledgerAt: Point = { x: 0, y: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = collectorPower(level);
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
    // His cells hold a ≈ 446 px figure: 220 world px is ≈ 0.49× (≤ 0.5×).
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

  /** He wades up out of the channel's murk under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** You failed: he holds up his scales and tallies you. */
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
    const g = sim.collector;
    const power = this.power;
    const def = g ? collectorPhase(this.level, g.phase) : null;
    if (!g || !power || !def) return;
    const feet = collectorFeet(g, def, power);
    const head = feet.y - 240;
    switch (kind) {
      case 'collector-windup':
        soundManager.playClockTick();
        this.floatLabel(
          a === 'double' ? 'DOUBLE ANCHOR CAST' : 'ANCHOR CAST',
          feet.x,
          Math.min(head, 330),
          '#ffb02e'
        );
        break;
      case 'collector-throw':
        soundManager.playBossRoar();
        break;
      case 'collector-anchor-land': {
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(160, 0.006);
        const anc = g.anchors.find((x) => x.id === a);
        if (anc) this.dust(anc.x, anc.y, 16);
        break;
      }
      case 'clone-shot': {
        const ghost = sim.ghosts[Number(a)];
        if (ghost && b === 'collector') {
          this.burst(
            ghost.x + ACTOR_WIDTH / 2,
            ghost.y + ACTOR_HEIGHT / 2,
            14,
            RED,
            200
          );
        }
        break;
      }
      case 'collector-took': {
        soundManager.playKeyPickup();
        const from = this.victimPoint(sim, a ?? '', b ?? '');
        this.streaks.push({
          from,
          age: 0,
          color: a === 'key' ? GOLD : a === 'chain' ? STEEL_LIGHT : AMBER,
        });
        this.floatLabel(
          a === 'key'
            ? 'KEY TAKEN!'
            : a === 'chain'
              ? 'CHAIN TAKEN!'
              : a === 'pocket'
                ? 'PICKPOCKETED!'
                : 'KA-CHING!',
          from.x,
          from.y - 24,
          a === 'key' ? '#ffd166' : '#ffb02e'
        );
        break;
      }
      case 'collector-hauled':
        soundManager.playCrumbleFall();
        this.scene.cameras.main.shake(220, 0.006);
        this.floatLabel(
          'HAULED OUT!',
          def.haul.x,
          def.haul.feetY - 250,
          '#ffd166'
        );
        this.splash(g.x, def.floorY - 110, 26);
        break;
      case 'collector-resist':
        this.floatLabel(
          'ONE ANCHOR ALONE — HE RESISTS',
          feet.x,
          Math.min(head, 330),
          '#ff8a5c'
        );
        break;
      case 'collector-slipped':
        soundManager.playRopeSnap();
        this.floatLabel(
          'THE TIE SLIPPED — STAY BY THE BUOY',
          def.haul.x,
          def.haul.feetY - 260,
          '#ff8a5c'
        );
        break;
      case 'collector-tore':
        soundManager.playRopeSnap();
        break;
      case 'collector-free':
        soundManager.playBossLaugh();
        this.splash(g.homeX, def.floorY - 110, 18);
        break;
      case 'collector-stagger': {
        this.hitT = 0.6;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(220, 0.007);
        const v = collectorValve(g, def, power);
        if (v) {
          this.rings.push({ ...v, age: 0, color: GOLD, radius: 110 });
          this.steam(v.x, v.y, 26);
        }
        break;
      }
      case 'collector-dropped':
        if (Number(a) > 0 || b === '1') {
          this.floatLabel('HIS LEDGER SPILLS', feet.x, feet.y - 40, '#ffd166');
        }
        break;
      case 'collector-snap': {
        const v = collectorValve(g, def, power) ?? { x: feet.x, y: head };
        if (a === 'rim') this.floatLabel('WHITE RIM', v.x, v.y - 24, '#ffffff');
        else if (a === 'kind') {
          this.floatLabel(
            collectorNextSeal(g, def) === 'resonance' && collectorInWindow(g)
              ? 'RESONANCE ONLY'
              : 'STUN ARROWS ONLY',
            v.x,
            v.y - 24,
            '#c9c4dc'
          );
        } else if (a === 'plate') {
          this.floatLabel(
            'RIVETED PLATE — AIM FOR THE VALVE',
            v.x,
            v.y - 24,
            '#c9c4dc'
          );
        }
        break;
      }
      case 'collector-yank': {
        soundManager.playRopeSnap();
        soundManager.playBossRoar();
        const v = collectorValve(g, def, power);
        if (v) {
          this.burst(v.x, v.y, 18, BRASS_LIGHT, 220);
          this.steam(v.x, v.y, 40);
        }
        break;
      }
      case 'collector-seal':
        soundManager.playBossHit();
        break;
      case 'sluice-unlocked':
        soundManager.playPortalUnlock();
        for (const s of sim.level.sluices ?? []) {
          if (s.id !== a || !s.requiresKey) continue;
          this.burst(s.requiresKey.x, s.requiresKey.y, 16, GOLD, 180);
          this.floatLabel(
            'PADLOCK OPEN',
            s.requiresKey.x,
            s.requiresKey.y - 30,
            '#ffd166'
          );
        }
        break;
      case 'collector-defeated': {
        this.defeatT = 0;
        this.defeatAt = { x: feet.x, y: feet.y };
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.flash(260, 230, 240, 255);
        const v = collectorValve(g, def, power) ?? { x: feet.x, y: head };
        this.steam(v.x, v.y, 60);
        this.floatLabel(
          'The Leaden Collector — his ledger closes.',
          feet.x,
          head - 20,
          '#ffd166'
        );
        break;
      }
      case 'phase-cleared':
        this.brokenT = 0;
        soundManager.playBossRoar();
        this.splash(feet.x, def.floorY - 110, 24);
        break;
      default:
        break;
    }
  }

  /** Where a stolen thing came from (an arrow, a pocket, the key, a chain). */
  private victimPoint(sim: SimulationState, what: string, a: string): Point {
    const body = (owner: number): Point | null => {
      const act = owner === -1 ? sim.player : sim.ghosts[owner];
      return act
        ? { x: act.x + ACTOR_WIDTH / 2, y: act.y + ACTOR_HEIGHT / 2 }
        : null;
    };
    if (what === 'pocket' || what === 'key' || what === 'chain') {
      return body(Number(a)) ?? this.ledgerAt;
    }
    if (what === 'arrow') {
      const shot = sim.shots.find((s) => s.owner === Number(a));
      return shot
        ? { x: shot.x, y: shot.y }
        : (body(Number(a)) ?? this.ledgerAt);
    }
    return { x: this.ledgerAt.x + 60, y: this.ledgerAt.y + 40 };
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
    const g = sim.collector;
    const power = this.power;
    const def = g ? collectorPhase(this.level, g.phase) : null;
    this.drawBuoys(sim);
    this.drawPadlocks(sim);
    if (!g || !power || !def) return;
    const live =
      sim.status === 'running' && !g.defeated && !g.broken && !this.hidden();
    if (live && collectorInWater(g)) this.drawAura(g, def, power);
    this.drawAnchors(sim, g, def, power);
    this.drawCollector(sim, g, def, power);
    if (live) this.drawLoot(g);
    this.drawStreaks(dtSec);
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xe8f0ff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  private hidden(): boolean {
    return this.awaitingEntrance;
  }

  /** Buoys: a red float on its water, a mast, and the brass ring on top. */
  private drawBuoys(sim: SimulationState): void {
    const p = sim.player;
    const hx = p.x + ACTOR_WIDTH / 2;
    const hy = p.y + 19;
    for (const r of sim.level.rings ?? []) {
      if (!r.floatsOn) continue;
      const ring = ringPoint(sim, r);
      const surface = waterSurfaceY(sim, r.floatsOn) ?? ring.y + (r.mast ?? 0);
      const bob = Math.sin(this.clock * 2 + r.x) * 1.5;
      const fy = surface + bob;
      // The float.
      this.fx.fillStyle(BUOY_RED, 1);
      this.fx.fillEllipse(r.x, fy, 30, 18);
      this.fx.fillStyle(WHITE, 0.85);
      this.fx.fillRect(r.x - 15, fy - 3, 30, 4);
      this.fx.lineStyle(2, 0x2a1c22, 1);
      this.fx.strokeEllipse(r.x, fy, 30, 18);
      // The mast up to the ring.
      this.fx.lineStyle(4, IRON, 1);
      this.fx.lineBetween(r.x, fy - 6, r.x, ring.y + 7);
      this.fx.lineStyle(1.5, IRON_LIGHT, 1);
      this.fx.lineBetween(r.x - 1, fy - 6, r.x - 1, ring.y + 7);
      // The ring (brass), glinting cyan when in your chain's reach.
      this.fx.lineStyle(4, BRASS, 1);
      this.fx.strokeCircle(ring.x, ring.y, 7);
      this.fx.lineStyle(1.5, BRASS_LIGHT, 1);
      this.fx.strokeCircle(ring.x, ring.y, 7);
      const reach = (sim.level.chain?.tier === 1 ? 200 : 280) + 40;
      if (p.alive && Math.hypot(ring.x - hx, ring.y - hy) <= reach) {
        const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.clock * 6.3));
        this.light.lineStyle(2, CYAN, 0.55 * pulse);
        this.light.strokeCircle(ring.x, ring.y, 12);
      }
    }
  }

  /** A padlocked sluice wears a brass padlock until the key opens it. */
  private drawPadlocks(sim: SimulationState): void {
    for (const s of sim.level.sluices ?? []) {
      const lock = s.requiresKey;
      if (!lock || !sluiceLocked(sim, s.id)) continue;
      const { x, y } = lock;
      this.fx.fillStyle(IRON, 1);
      this.fx.fillRect(x - 3, y - 2, 6, 22);
      this.fx.lineStyle(3, IRON_LIGHT, 1);
      this.fx.beginPath();
      this.fx.arc(x, y - 8, 7, Math.PI, 0, false);
      this.fx.strokePath();
      this.fx.fillStyle(BRASS, 1);
      this.fx.fillRoundedRect(x - 10, y - 8, 20, 16, 3);
      this.fx.fillStyle(0x1c1640, 1);
      this.fx.fillCircle(x, y - 2, 2.5);
      this.fx.fillRect(x - 1, y - 1, 2, 5);
      if (sim.keyCollected) {
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 5);
        this.light.lineStyle(2, GOLD, 0.3 + 0.4 * pulse);
        this.light.strokeCircle(x, y, 16 + 3 * pulse);
      }
    }
  }

  /** Collect: a faint amber ring on and around the water. */
  private drawAura(
    g: CollectorState,
    def: CollectorPhaseDef,
    power: CollectorPower
  ): void {
    const c = collectorChest(g, def, power);
    const flash = Math.max(0, 1 - (g.clock - g.tookAt) / 30);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 1.8);
    this.back.lineStyle(2, AMBER, 0.18 + 0.08 * pulse + 0.5 * flash);
    this.back.strokeCircle(c.x, c.y, power.aura.radius);
    this.back.fillStyle(AMBER, 0.035 + 0.12 * flash);
    this.back.fillCircle(c.x, c.y, power.aura.radius);
    // Dashes on the water line where his reach crosses it.
    const dy = def.floorY - 110 - c.y;
    const half = Math.sqrt(Math.max(0, power.aura.radius ** 2 - dy * dy));
    this.fx.lineStyle(2, AMBER, 0.35 + 0.3 * flash);
    for (let x = c.x - half; x < c.x + half; x += 16) {
      this.fx.lineBetween(x, c.y + dy, x + 8, c.y + dy);
    }
  }

  /** The anchors: target rings, the throw, planted anchors, fist chains. */
  private drawAnchors(
    sim: SimulationState,
    g: CollectorState,
    def: CollectorPhaseDef,
    power: CollectorPower
  ): void {
    if (g.broken || this.defeatT > 0.6) return;
    const feet = collectorFeet(g, def, power);
    const telegraph = def.telegraph ?? power.anchor.telegraph;
    for (const [i, a] of g.anchors.entries()) {
      const fist = {
        x: feet.x + (i === 0 ? -1 : 1) * 46,
        y: feet.y - (collectorHauled(g) ? 90 : 70),
      };
      if (a.phase === 'aim') {
        const t = Math.min(1, (g.clock - a.at) / telegraph);
        const r = power.anchor.killRadius;
        this.back.fillStyle(RED, 0.12 + 0.18 * t);
        this.back.fillEllipse(a.x, a.y - 2, 2 * r, 18);
        this.front.lineStyle(2, RED, 0.6 + 0.4 * t);
        this.front.strokeEllipse(a.x, a.y - 2, 2 * r * (1.4 - 0.4 * t), 18);
        this.front.lineStyle(3, RED, 0.9);
        this.front.beginPath();
        this.front.arc(
          a.x,
          a.y - 40,
          10,
          -Math.PI / 2,
          -Math.PI / 2 + t * Math.PI * 2
        );
        this.front.strokePath();
      } else if (a.phase === 'flying') {
        const t = Math.min(1, (g.clock - a.at) / power.anchor.flight);
        const x = fist.x + (a.x - fist.x) * t;
        const y =
          fist.y + (a.y - 30 - fist.y) * t - Math.sin(t * Math.PI) * 120;
        this.fistChain(fist, { x, y });
        this.drawAnchor(x, y + 30, t * 6, false, power);
      } else if (a.phase === 'lying') {
        const ring = anchorRing(a, power);
        this.fistChain(fist, ring);
        this.drawAnchor(a.x, a.y, 0, true, power);
        const chained = (sim.chain?.chains ?? []).some(
          (c) =>
            (c.phase === 'attached' || c.phase === 'tied') &&
            c.target?.kind === 'shackle' &&
            c.target.id === a.id
        );
        if (!chained) {
          const pulse = 0.5 + 0.5 * Math.sin(this.clock * 5);
          this.light.lineStyle(2, CYAN, 0.35 + 0.4 * pulse);
          this.light.strokeCircle(ring.x, ring.y, 10 + 2 * pulse);
        }
      } else if (a.phase === 'reeling') {
        const t = Math.min(1, (g.clock - a.at) / power.anchor.reelTicks);
        const x = a.x + (fist.x - a.x) * t;
        const y = a.y + (fist.y + 30 - a.y) * t;
        this.fistChain(fist, { x, y: y - 22 });
        this.drawAnchor(x, y, t * 3, false, power);
      }
    }
  }

  /** His short anchor chain, link by link, from his fist. */
  private fistChain(from: Point, to: Point): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy);
    const n = Math.max(1, Math.floor(len / 9));
    const sag = Math.min(30, len * 0.08);
    for (let k = 0; k <= n; k += 1) {
      const t = k / n;
      const x = from.x + dx * t;
      const y = from.y + dy * t + Math.sin(t * Math.PI) * sag;
      this.fx.lineStyle(2.5, IRON, 1);
      this.fx.strokeEllipse(x, y, k % 2 ? 8 : 4, k % 2 ? 4 : 7);
      this.fx.lineStyle(1, IRON_LIGHT, 0.8);
      this.fx.strokeEllipse(x, y, k % 2 ? 8 : 4, k % 2 ? 4 : 7);
    }
  }

  /** A ship's anchor standing on its flukes at (x, y), crown ring on top. */
  private drawAnchor(
    x: number,
    y: number,
    spin: number,
    planted: boolean,
    power: CollectorPower
  ): void {
    const g = this.fx;
    const top = y - power.anchor.ringUp - 4;
    const lean = planted ? 0 : Math.sin(spin) * 10;
    g.lineStyle(6, IRON, 1);
    g.lineBetween(x + lean, top + 8, x, y - 6);
    g.lineStyle(2, IRON_LIGHT, 1);
    g.lineBetween(x + lean - 1, top + 8, x - 1, y - 6);
    // Stock and flukes.
    g.lineStyle(5, IRON, 1);
    g.lineBetween(x + lean * 0.7 - 12, top + 14, x + lean * 0.7 + 12, top + 14);
    g.beginPath();
    g.arc(x, y - 16, 14, 0.15 * Math.PI, 0.85 * Math.PI, false);
    g.strokePath();
    g.fillStyle(IRON, 1);
    g.fillTriangle(x - 18, y - 12, x - 10, y - 4, x - 20, y - 2);
    g.fillTriangle(x + 18, y - 12, x + 10, y - 4, x + 20, y - 2);
    // The brass crown ring.
    g.lineStyle(3.5, BRASS, 1);
    g.strokeCircle(x + lean, top + 4, 5.5);
    g.lineStyle(1.2, BRASS_LIGHT, 1);
    g.strokeCircle(x + lean, top + 4, 5.5);
    if (planted) {
      this.back.fillStyle(0x1c1640, 0.35);
      this.back.fillEllipse(x, y + 1, 46, 6);
    }
  }

  private pickFrame(g: CollectorState, def: CollectorPhaseDef): number {
    const t = g.clock - g.modeAt;
    if (this.defeatT >= 0) {
      return this.defeatT < 0.5 ? FRAME.hit : FRAME.kneel;
    }
    if (this.hitT > 0 || g.mode === 'stagger') return FRAME.hit;
    if (collectorHauled(g)) {
      return def.haul.pose === 'dangle' ? FRAME.roar : FRAME.kneel;
    }
    if (g.mode === 'return') return FRAME.recover;
    if (g.mode === 'windup') {
      return def.double ? FRAME.charged : t < 24 ? FRAME.roar : FRAME.windup;
    }
    if (g.mode === 'throw') return FRAME.cast;
    if (this.tauntT > 0) return FRAME.tally;
    if (g.clock - g.tookAt < 20) return FRAME.theft;
    if (def.double) return FRAME.enraged;
    const walking =
      Boolean(def.patrol) && g.anchors.every((a) => a.phase !== 'aim');
    const beat = Math.floor(this.clock * (walking ? 4 : 2)) % 3;
    if (walking && beat === 2) return FRAME.bob;
    if (g.clock % 600 >= 560) return FRAME.tally;
    return FRAME.idle[beat % 2] ?? 0;
  }

  private drawCollector(
    sim: SimulationState,
    g: CollectorState,
    def: CollectorPhaseDef,
    power: CollectorPower
  ): void {
    const feet =
      this.defeatT >= 0 ? this.defeatAt : collectorFeet(g, def, power);
    const facing = collectorHauled(g) ? def.haul.facing : g.facing;
    let x = feet.x;
    let y = feet.y;
    if (this.entranceT >= 0 && this.entranceT < 1) {
      y += (1 - this.entranceT) * 120;
    }
    if (this.hitT > 0) x += Math.sin(this.clock * 70) * 4 * (this.hitT / 0.6);
    if (this.defeatT > 1) y += Math.min(1, (this.defeatT - 1) / 2) * 90;
    const frame = this.pickFrame(g, def);
    // His ledger (where loot streaks fly).
    this.ledgerAt = { x: x + facing * 14, y: y - 105 };
    // Water streaming off him as he's hauled out.
    if (collectorHauled(g) && Math.random() < 0.5) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 90,
        y: y - Math.random() * 150,
        vx: 0,
        vy: 60,
        age: 0,
        life: 0.6,
        size: 2,
        color: STEEL_LIGHT,
      });
    }
    if (this.sprite && this.meta) {
      this.showFrame(frame);
      const flip = facing < 0;
      this.sprite.setPosition(x, y).setFlipX(flip);
      this.glow?.setPosition(x, y).setFlipX(flip);
      let alpha = 0.98;
      if (this.hidden()) alpha = 0;
      else if (this.entranceT >= 0 && this.entranceT < 0.5) {
        alpha = Math.min(0.98, this.entranceT / 0.5);
      } else if (g.broken && this.brokenT > 0.6) {
        alpha = Math.max(0, 0.98 - (this.brokenT - 0.6) / 0.6);
      } else if (this.defeatT >= 0) {
        alpha = Math.max(0, 0.98 - Math.max(0, this.defeatT - 2) / 1.2);
      }
      this.sprite.setAlpha(alpha);
      const exposed = collectorExposed(sim);
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
      this.glow
        ?.setTint(this.hitT > 0 ? WHITE : exposed ? GOLD : STEEL_LIGHT)
        .setAlpha(alpha * (exposed ? 0.25 + 0.2 * pulse : 0.08 + 0.06 * pulse));
      if (alpha > 0.05) this.drawValve(sim, g, def, power, x, y, facing, frame);
    } else if (!this.hidden()) {
      // No art: a riveted steel barrel with a dome.
      this.fx.fillStyle(STEEL, 1);
      this.fx.fillEllipse(x, y - 90, 130, 170);
      this.fx.fillCircle(x, y - 195, 32);
      this.drawValve(sim, g, def, power, x, y, facing, frame);
    }
    if (
      this.defeatT > 0.3 &&
      this.defeatT < DEFEAT_SEC &&
      Math.random() < 0.5
    ) {
      this.steam(x, y - 160, 1);
    }
  }

  /** The brass purge valve on his crown (not painted on the sheet). */
  private drawValve(
    sim: SimulationState,
    g: CollectorState,
    def: CollectorPhaseDef,
    power: CollectorPower,
    x: number,
    y: number,
    facing: -1 | 1,
    frame: number
  ): void {
    const crown = CROWN[frame] ?? [39, 445];
    const s = this.meta ? this.scale : 0.4933;
    const engine = collectorValve(g, def, power);
    // Hauled out, the engine's valve point is the truth: draw it there.
    const vx = engine ? engine.x : x + facing * crown[0] * s;
    const vy = engine ? engine.y : y - crown[1] * s - 9;
    const cy = engine ? engine.y + 9 : y - crown[1] * s;
    if (this.defeatT > 2) return;
    this.fx.lineStyle(4, BRASS, 1);
    this.fx.lineBetween(vx, cy, vx, vy + 3);
    this.fx.lineStyle(3, BRASS, 1);
    this.fx.strokeCircle(vx, vy, 7);
    this.fx.lineStyle(1.5, BRASS_LIGHT, 1);
    for (let k = 0; k < 4; k += 1) {
      const a = (k * Math.PI) / 4 + (engine ? this.clock * 0.6 : 0);
      this.fx.lineBetween(
        vx - Math.cos(a) * 7,
        vy - Math.sin(a) * 7,
        vx + Math.cos(a) * 7,
        vy + Math.sin(a) * 7
      );
    }
    // Its wheel ring (the P2 yank).
    const wheel = engine
      ? { x: g.wheel.x, y: g.wheel.y }
      : { x: vx + facing * 6, y: vy - 2 };
    this.fx.lineStyle(2, BRASS_LIGHT, 1);
    this.fx.strokeCircle(wheel.x, wheel.y, 3.5);
    if (!engine || sim.status !== 'running') return;
    // Out of the water it steams; gold when it takes a Stun, white rimmed.
    if (Math.random() < 0.6) this.steam(vx, vy - 6, 1);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
    const r = power.valve.radius;
    if (collectorExposed(sim)) {
      this.light.lineStyle(3, GOLD, 0.6 + 0.4 * pulse);
      this.light.strokeCircle(vx, vy, r);
      this.light.fillStyle(GOLD, 0.12 + 0.1 * pulse);
      this.light.fillCircle(vx, vy, r);
    } else if (collectorRimmed(g)) {
      this.front.lineStyle(3, WHITE, 0.75);
      this.front.strokeCircle(vx, vy, r);
    }
    if (g.wheelOffered) {
      this.light.lineStyle(2, CYAN, 0.45 + 0.45 * pulse);
      this.light.strokeCircle(wheel.x, wheel.y, 9 + 2 * pulse);
      this.light.lineStyle(2, BRASS_LIGHT, 0.8);
      this.light.strokeCircle(wheel.x, wheel.y, 5);
    }
  }

  /** What's in his ledger: arrow, key and chain icons over his belly. */
  private drawLoot(g: CollectorState): void {
    const { arrows, key, chains } = g.loot;
    const icons: Array<'arrow' | 'key' | 'chain'> = [
      ...arrows.map((): 'arrow' => 'arrow'),
      ...(key ? (['key'] as const) : []),
      ...Array.from({ length: chains }, (): 'chain' => 'chain'),
    ];
    if (icons.length === 0) return;
    const { x, y } = this.ledgerAt;
    const top = Math.min(y - 150, 300);
    icons.slice(0, 10).forEach((icon, i) => {
      const ix = x - ((Math.min(10, icons.length) - 1) * 12) / 2 + i * 12;
      this.front.fillStyle(0x1c1640, 0.75);
      this.front.fillCircle(ix, top, 7);
      if (icon === 'arrow') {
        this.front.lineStyle(2, AMBER, 1);
        this.front.lineBetween(ix - 4, top + 4, ix + 4, top - 4);
        this.front.fillStyle(AMBER, 1);
        this.front.fillTriangle(
          ix + 5,
          top - 5,
          ix + 1,
          top - 4,
          ix + 4,
          top - 1
        );
      } else if (icon === 'key') {
        this.front.lineStyle(2, GOLD, 1);
        this.front.strokeCircle(ix - 2, top, 2.5);
        this.front.lineBetween(ix, top, ix + 5, top);
      } else {
        this.front.lineStyle(2, STEEL_LIGHT, 1);
        this.front.strokeEllipse(ix - 2, top, 5, 3);
        this.front.strokeEllipse(ix + 2, top, 5, 3);
      }
    });
  }

  private drawStreaks(dtSec: number): void {
    for (let i = this.streaks.length - 1; i >= 0; i -= 1) {
      const s = this.streaks[i]!;
      s.age += dtSec;
      const t = s.age / 0.45;
      if (t >= 1) {
        this.streaks.splice(i, 1);
        continue;
      }
      const to = this.ledgerAt;
      const x = s.from.x + (to.x - s.from.x) * t;
      const y = s.from.y + (to.y - s.from.y) * t - Math.sin(t * Math.PI) * 40;
      this.light.fillStyle(s.color, 0.9 * (1 - t));
      this.light.fillCircle(x, y, 4);
      for (let k = 1; k <= 4; k += 1) {
        const u = Math.max(0, t - k * 0.05);
        const px = s.from.x + (to.x - s.from.x) * u;
        const py =
          s.from.y + (to.y - s.from.y) * u - Math.sin(u * Math.PI) * 40;
        this.light.fillStyle(s.color, 0.45 * (1 - t) * (1 - k / 5));
        this.light.fillCircle(px, py, 3 - k * 0.4);
      }
    }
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
        this.front.fillStyle(s.color, 0.55 * (1 - k));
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
        life: 0.5 + Math.random() * 0.5,
        size: 1.4 + Math.random() * 2,
        color: i % 3 === 0 ? WHITE : color,
      });
    }
  }

  /** White steam lobes rising from the valve. */
  private steam(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 8,
        y,
        vx: (Math.random() - 0.5) * 40,
        vy: -90 - Math.random() * 120,
        age: 0,
        life: 0.6 + Math.random() * 0.6,
        size: 4 + Math.random() * 4,
        color: STEAM,
        puff: true,
      });
    }
  }

  /** Stone dust where an anchor lands. */
  private dust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 40,
        y: y - 4,
        vx: (Math.random() - 0.5) * 140,
        vy: -60 - Math.random() * 90,
        age: 0,
        life: 0.5 + Math.random() * 0.4,
        size: 3 + Math.random() * 3,
        color: 0x9a92b8,
        puff: true,
      });
    }
  }

  /** Channel water thrown up as he's hauled or drops back. */
  private splash(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 60,
        y,
        vx: (Math.random() - 0.5) * 180,
        vy: -140 - Math.random() * 200,
        age: 0,
        life: 0.5 + Math.random() * 0.4,
        size: 2 + Math.random() * 2,
        color: i % 2 === 0 ? STEAM : CYAN,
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
