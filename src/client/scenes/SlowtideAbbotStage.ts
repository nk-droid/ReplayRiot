import * as Phaser from 'phaser';
import type { SlowTidePower } from '../../shared/bosses';
import type { LevelDef, WaterDef } from '../../shared/levels';
import {
  ACTOR_HEIGHT,
  ACTOR_WIDTH,
  type SimulationState,
} from '../../shared/simulation';
import { slowPeriod } from '../../shared/slowField';
import {
  abbotBasin,
  abbotExposed,
  abbotHourglass,
  abbotPhase,
  abbotPower,
  abbotRimmed,
  abbotTideUp,
  plantExposure,
  plantTideY,
  type AbbotBasinDef,
  type AbbotPlantsDef,
  type AbbotPhaseDef,
  type AbbotState,
} from '../../shared/slowtideAbbot';
import { waterBedY, waterSurfaceY } from '../../shared/water';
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
  /** Droplets fall; mist and bubbles drift up. */
  puff?: boolean;
};

type Ring = {
  x: number;
  y: number;
  age: number;
  color: number;
  radius: number;
};

const SHEET = 'slowtide-abbot';
/**
 * Cells of his cleaned main sheet (standard order, facing right, the baked
 * pools cut away at the water line): idle (0–3), emerge (4, his hood in a
 * splash ring), rise (5), roar (6), taunt (7: the brace and the refill
 * tell), wind-up (8, the hourglass high and ahead), charged (9), cast (10),
 * recover (11), hit (12), enraged (13, P3 idle), collapse (14),
 * disintegrate (15, only the staff left standing).
 */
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
  gone: 15,
};
/**
 * Where the wind-up cell (8) paints the hourglass, in cell px: its sand at
 * (430, 92), with the figure's anchor at x 249 and its water line at y 443.
 * The wind-up and the Stranded pose are drawn so the painted hourglass sits
 * on the engine's weak point.
 */
const ART_HOURGLASS = { ahead: 430 - 249, up: 443 - 92 };
const DEFEAT_SEC = 3;

const VIOLET = 0x8a4dff;
const VIOLET_LIGHT = 0xc9a6ff;
const WATER = 0x2a2147;
const RIPPLE = 0x6e64a8;
const FOAM = 0xc9c3f0;
const MAGENTA = 0xff3fb4;
const BRASS = 0xe3b85a;
const CYAN = 0x38e0ff;
const GOLD = 0xffd166;
const WHITE = 0xffffff;

/**
 * Stage 88's boss on stage: the Slowtide Abbot (his cleaned main sheet,
 * mirrored to face his way), knee-deep in whichever basin he holds, and
 * everything code-drawn around him: the slow shimmer ring at his shins,
 * the Undertow's floor arrows during its 72-tick tell, the violet waves
 * themselves (curl, foam, refill splash), the gold hourglass (white while
 * rimmed), the magenta crackle of P3's refill, the brass staff ring with a
 * cyan pulse while it takes a hook, the stagger flash, the sink swirl and
 * the defeat (the sand runs clear, the robes slump, the staff stands).
 * Presentation only: `slowtideAbbot.ts` decides.
 */
export class SlowtideAbbotStage {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fx: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Graphics;
  private readonly sprite: Phaser.GameObjects.Image | null = null;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  private readonly meta: BossFrameMeta | null = null;
  private readonly scale: number = 1;
  private readonly power: SlowTidePower | null;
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
  private labels: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly labelScale: () => number
  ) {
    this.power = abbotPower(level);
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
    // His cells hold a ≈ 395 px figure: 196 world px is ≈ 0.496× (≤ 0.5×).
    this.scale = (level.boss?.height ?? 196) / Math.max(1, meta.figureHeight);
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

  /** He rises out of his basin under the title card. */
  public playEntrance(): void {
    this.awaitingEntrance = false;
    this.entranceT = 0;
  }

  /** You were swept away: he raises his staff. */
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
    const g = sim.abbot;
    const power = this.power;
    const def = g ? abbotPhase(this.level, g.phase) : null;
    const basin = g && def ? abbotBasin(g, def) : null;
    if (!g || !power || !def || !basin) return;
    const head = basin.surfaceY - power.bodyH - 12;
    switch (kind) {
      case 'abbot-windup':
        soundManager.playClockTick();
        this.floatLabel(
          a === 'both' ? 'DOUBLE UNDERTOW' : 'UNDERTOW',
          g.x,
          head,
          '#c9a6ff'
        );
        break;
      case 'abbot-wave':
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(140, 0.004);
        this.splash(Number(b ?? g.x), basin.surfaceY, 14);
        break;
      case 'abbot-wave-refill': {
        const filled = def.basins.find((x) => x.id === b);
        if (filled) {
          soundManager.playCrumbleRestore();
          this.splash((filled.x0 + filled.x1) / 2, filled.surfaceY, 18);
          this.floatLabel(
            `BASIN ${filled.id} REFILLED`,
            (filled.x0 + filled.x1) / 2,
            filled.surfaceY - 40,
            '#c9c3f0'
          );
        }
        break;
      }
      case 'clone-shattered': {
        const ghost = sim.ghosts[Number(a)];
        if (ghost && b === 'undertow') {
          this.splash(ghost.x + ACTOR_WIDTH / 2, ghost.y + ACTOR_HEIGHT, 12);
        }
        break;
      }
      case 'abbot-stagger': {
        this.hitT = 0.6;
        soundManager.playStunHit();
        soundManager.playBossHit();
        this.scene.cameras.main.shake(220, 0.007);
        const at = this.lastHourglass ?? { x: g.x, y: head };
        this.rings.push({ ...at, age: 0, color: GOLD, radius: 110 });
        this.burst(at.x, at.y, 22, GOLD, 220);
        break;
      }
      case 'abbot-snap': {
        const at = this.lastHourglass ?? { x: g.x, y: head };
        if (a === 'rim') {
          this.floatLabel('WHITE RIM', at.x, at.y - 24, '#ffffff');
        } else if (a === 'shut' && def.plants) {
          // Daily 79: the Phase Break wants its sluices open.
          this.floatLabel(
            def.plants.sluices.length > 1
              ? 'OPEN BOTH SLUICES FIRST'
              : 'OPEN THE SLUICE FIRST',
            at.x,
            at.y - 24,
            '#c9c4dc'
          );
        } else if (a === 'shut') {
          this.floatLabel(
            'STAGGER HIM AT HIS UNDERTOW FIRST',
            at.x,
            at.y - 24,
            '#c9c4dc'
          );
        } else if (a === 'kind') {
          this.floatLabel(
            def.phaseBreak === 'resonance' && g.mode === 'stranded'
              ? 'RESONANCE ONLY'
              : def.phaseBreak === 'chain' && g.mode === 'stranded'
                ? 'TIE HIS STAFF'
                : 'STUN ARROWS ONLY',
            at.x,
            at.y - 24,
            '#c9c4dc'
          );
        }
        break;
      }
      case 'abbot-brace':
        soundManager.playSwitchOn();
        this.floatLabel('BRACING — HIS WATER DRAINS', g.x, head, '#e3b85a');
        break;
      case 'abbot-refill':
        soundManager.playBossRoar();
        this.floatLabel('REFILL — DRAIN IN HIS WINDOW', g.x, head, '#ff3fb4');
        break;
      case 'abbot-refilled':
        this.splash(g.x, basin.surfaceY, 20);
        break;
      case 'abbot-escape':
        soundManager.playBossLaugh();
        this.floatLabel(`FLEES TO BASIN ${b ?? ''}`, g.x, head, '#c9a6ff');
        break;
      case 'abbot-emerge':
        this.splash(g.x, basin.surfaceY, 12);
        break;
      case 'abbot-stranded':
        soundManager.playCrumbleFall();
        this.floatLabel('STRANDED', g.x, basin.surfaceY - 60, '#ffd166');
        break;
      case 'abbot-seal':
        soundManager.playBossHit();
        // Daily 79: the Phase Break of a rehearsal phase.
        if (a === 'ebb' && def.plants) {
          this.floatLabel(
            def.plants.sluices.length > 1 ? 'LOW TIDE' : 'EBB',
            g.x,
            head,
            '#9ff3ff'
          );
        }
        break;
      // Daily 79: the staff raise, the plant and its terrace, the drag.
      case 'abbot-plant-windup':
        soundManager.playClockTick();
        break;
      case 'abbot-plant':
        soundManager.playDrawbridgeSlam();
        this.scene.cameras.main.shake(160, 0.004);
        this.splash(g.x, basin.surfaceY, 18);
        this.floatLabel(
          '+1 TERRACE',
          g.x,
          Number(b ?? basin.surfaceY) - 12,
          '#c9a6ff'
        );
        break;
      case 'abbot-drag': {
        soundManager.playRopeSnap();
        const s = (sim.level.sluices ?? []).find((x) => x.id === a);
        if (s?.handle) {
          this.floatLabel(
            'DRAGGED SHUT',
            s.handle.x,
            s.handle.y - 24,
            '#e3b85a'
          );
        }
        break;
      }
      case 'abbot-disarmed':
        soundManager.playRopeSnap();
        this.burst(g.ring.x, g.ring.y, 16, BRASS, 180);
        break;
      case 'abbot-tore':
        soundManager.playRopeSnap();
        this.burst(g.ring.x, g.ring.y, 8, BRASS, 140);
        break;
      case 'abbot-defeated':
        this.defeatT = 0;
        this.defeatAt = { x: g.x, y: basin.floorY, facing: g.facing };
        soundManager.playBossDefeat();
        soundManager.playPortalUnlock();
        this.scene.cameras.main.flash(260, 220, 230, 255);
        this.floatLabel(
          'The Slowtide Abbot — the sand runs clear.',
          g.x,
          basin.surfaceY - power.bodyH - 30,
          '#ffd166'
        );
        break;
      case 'phase-cleared':
        this.brokenT = 0;
        soundManager.playBossRoar();
        this.splash(g.x, basin.surfaceY, 24);
        break;
      default:
        break;
    }
  }

  // ── Per frame ──────────────────────────────────────────────────────────

  private lastHourglass: { x: number; y: number } | null = null;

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
    const g = sim.abbot;
    const power = this.power;
    const def = g ? abbotPhase(this.level, g.phase) : null;
    const basin = g && def ? abbotBasin(g, def) : null;
    if (!g || !power || !def || !basin) return;
    const live =
      sim.status === 'running' && !g.defeated && !g.broken && !this.hidden();
    this.drawTide(sim, g, def);
    // Daily 79: the tide gauge on both pillars.
    if (def.plants) this.drawGauge(sim, g, def.plants, live);
    if (live) this.drawTelegraph(g, basin, power);
    this.drawAbbot(sim, g, def, basin, power);
    if (live) {
      this.drawHourglass(sim, g, def, power);
      this.drawStaffRing(g);
    }
    this.drawWaves(sim, power);
    if (this.brokenT >= 0) {
      const alpha = Math.max(0, 0.35 - this.brokenT * 0.45);
      this.front.fillStyle(0xd9c8ff, alpha);
      this.front.fillRect(view.x, view.y, view.width, view.height);
    }
    this.drawRings(dtSec);
    this.drawSparks(dtSec);
  }

  /** Daily 79: the staff is up: raised, struck, staggered or in his window. */
  private plantRaised(g: AbbotState, p: AbbotPlantsDef): boolean {
    return (
      g.mode === 'windup' ||
      g.mode === 'stagger' ||
      plantExposure(g, p) ||
      g.clock < g.windowUntil
    );
  }

  private gaugeLabels: Phaser.GameObjects.Text[] = [];
  private gaugePhase = -1;

  /**
   * Daily 79: the tide gauge carved into both pillars. A notch at every
   * terrace the slowtide will reach, each labelled with its plant's time;
   * the live surface as a violet bar; the next plant's notch pulsing.
   */
  private drawGauge(
    sim: SimulationState,
    g: AbbotState,
    p: AbbotPlantsDef,
    live: boolean
  ): void {
    const w = sim.level.width ?? 1920;
    const pillars = [24, w - 46];
    const top = plantTideY(p, p.strikes.length) - 20;
    const bottom = p.tide.startY + 20;
    if (this.gaugePhase !== g.phase) {
      for (const l of this.gaugeLabels) l.destroy();
      this.gaugeLabels = [];
      this.gaugePhase = g.phase;
      for (const px of pillars) {
        p.strikes.forEach((at, k) => {
          const label = this.scene.add
            .text(
              px + (px < w / 2 ? 28 : -6),
              plantTideY(p, k + 1),
              `${(at / 60).toFixed(0)}s`,
              {
                fontFamily: 'Inter, system-ui, sans-serif',
                fontSize: '11px',
                fontStyle: '800',
                color: '#e3d3ff',
              }
            )
            .setOrigin(px < w / 2 ? 0 : 1, 0.5)
            .setDepth(22)
            .setResolution(2);
          this.gaugeLabels.push(label);
        });
      }
    }
    const surface = waterSurfaceY(sim, p.tide.waterId) ?? p.tide.startY;
    const ps = g.plants;
    const next = ps ? ps.struck : p.strikes.length;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 5);
    for (const px of pillars) {
      this.back.fillStyle(0x1c1530, 0.85);
      this.back.fillRoundedRect(px, top, 22, bottom - top, 5);
      this.back.lineStyle(1.5, BRASS, 0.9);
      this.back.strokeRoundedRect(px, top, 22, bottom - top, 5);
      // The live slowtide.
      const fillTop = Math.max(top, Math.min(bottom, surface));
      this.back.fillStyle(VIOLET, 0.55);
      this.back.fillRect(px + 3, fillTop, 16, bottom - 3 - fillTop);
      // A notch per plant: struck ones dim, the next one pulsing.
      p.strikes.forEach((_, k) => {
        const y = plantTideY(p, k + 1);
        const isNext = live && k === next;
        const color = k < next ? 0x8a7fb0 : isNext ? GOLD : BRASS;
        this.front.lineStyle(isNext ? 2 + pulse : 2, color, 1);
        this.front.lineBetween(px - 3, y, px + 25, y);
      });
    }
    for (const l of this.gaugeLabels) l.setVisible(!this.hidden());
  }

  private hidden(): boolean {
    return this.awaitingEntrance;
  }

  /** P3's tide: a violet film creeping over the banks (and its warning). */
  private drawTide(
    sim: SimulationState,
    g: AbbotState,
    def: AbbotPhaseDef
  ): void {
    const t = def.tide;
    if (!t || g.defeated) return;
    const soon =
      !abbotTideUp(def, g.clock) &&
      g.clock >= t.first - 60 &&
      ((g.clock - t.first + 60) % t.every < 60 || g.clock < t.first);
    if (!soon) return;
    // A minute's notice: foam lips gather at the bank edges.
    for (const w of sim.level.water ?? []) {
      if (!t.waterIds.includes(w.id)) continue;
      const bed = waterBedY(w);
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 6);
      this.fx.fillStyle(FOAM, 0.25 + 0.25 * pulse);
      for (let x = w.x + 6; x < w.x + w.width - 6; x += 18) {
        this.fx.fillCircle(x, bed - 2, 2);
      }
    }
  }

  /** The Undertow's tell: floor arrows the way the wave will roll. */
  private drawTelegraph(
    g: AbbotState,
    basin: AbbotBasinDef,
    power: SlowTidePower
  ): void {
    if (g.mode !== 'windup' && g.mode !== 'charged') return;
    const total = power.undertow.windup + power.undertow.charged;
    const t =
      (g.clock -
        g.modeAt +
        (g.mode === 'charged' ? power.undertow.windup : 0)) /
      total;
    for (const dir of g.castDirs) {
      for (let k = 0; k < 6; k += 1) {
        const x = g.x + dir * (90 + k * 60 + ((this.clock * 90) % 60));
        const y = basin.surfaceY - 6;
        const a = Math.min(1, t * 1.5) * (1 - k / 7);
        this.fx.fillStyle(VIOLET, 0.55 * a);
        this.fx.fillTriangle(x, y - 7, x, y + 7, x + dir * 14, y);
      }
      this.light.lineStyle(2, VIOLET_LIGHT, 0.4 + 0.4 * t);
      this.light.lineBetween(
        g.x + dir * 70,
        basin.surfaceY - power.undertow.waveHeight * t,
        g.x + dir * 70,
        basin.surfaceY
      );
    }
  }

  private pickFrame(
    sim: SimulationState,
    g: AbbotState,
    def: AbbotPhaseDef
  ): number {
    const t = g.clock - g.modeAt;
    if (this.defeatT >= 0) {
      if (this.defeatT < 0.5) return FRAME.hit;
      if (this.defeatT < 1.5) return FRAME.collapse;
      return FRAME.gone;
    }
    if (g.broken)
      return def.phaseBreak === 'chain' ? FRAME.collapse : FRAME.roar;
    if (this.entranceT >= 0 && this.entranceT < 0.8) {
      return this.entranceT < 0.4 ? FRAME.emerge : FRAME.rise;
    }
    if (this.hitT > 0.35) return FRAME.hit;
    // Daily 79: the staff raised (and the hourglass gold) or at rest.
    if (def.plants) {
      if (g.mode === 'recover') return t < 12 ? FRAME.cast : FRAME.charged;
      if (this.plantRaised(g, def.plants)) return FRAME.windup;
      const idle = FRAME.idle;
      return idle[Math.floor(sim.tick / 16) % idle.length] ?? 0;
    }
    if (this.tauntT > 0 && g.mode === 'stay') return FRAME.roar;
    switch (g.mode) {
      case 'emerge':
        return t < 40 ? FRAME.emerge : FRAME.rise;
      case 'sink':
        return t < 20 ? FRAME.taunt : FRAME.emerge;
      case 'windup':
        return FRAME.windup;
      case 'charged':
        return FRAME.charged;
      case 'recover':
        return t < 30 ? FRAME.cast : FRAME.recover;
      case 'stagger':
        return t < 20 ? FRAME.hit : FRAME.recover;
      case 'brace':
        return FRAME.taunt;
      case 'refill':
        return t < 38 ? FRAME.taunt : FRAME.cast;
      case 'stranded':
        return FRAME.windup;
      default: {
        const idle = def.emergencyRefill ? [13, 13, 0, 1] : FRAME.idle;
        return idle[Math.floor(sim.tick / 16) % idle.length] ?? 0;
      }
    }
  }

  private drawAbbot(
    sim: SimulationState,
    g: AbbotState,
    def: AbbotPhaseDef,
    basin: AbbotBasinDef,
    power: SlowTidePower
  ): void {
    const t = g.clock - g.modeAt;
    const f = this.defeatT >= 0 ? this.defeatAt.facing : g.facing;
    let x = this.defeatT >= 0 ? this.defeatAt.x : g.x;
    let y = basin.surfaceY;
    const art = {
      ahead: ART_HOURGLASS.ahead * this.scale,
      up: ART_HOURGLASS.up * this.scale,
    };
    if (def.plants) {
      // Daily 79: raised, the painted hourglass sits on the weak point.
      const raised =
        this.plantRaised(g, def.plants) || (g.mode === 'recover' && t >= 12);
      if (raised) {
        const hg = def.plants.hourglass;
        x += (Math.abs(hg.x - g.x) - art.ahead) * f;
        y -= basin.surfaceY - hg.y - art.up;
      }
    } else if (g.mode === 'windup' || g.mode === 'charged') {
      // Lift him so the painted hourglass is the engine's weak point.
      x += (power.hourglass.windup.ahead - art.ahead) * f;
      y -= power.hourglass.windup.up - art.up;
    } else if (
      g.mode === 'stranded' ||
      (this.defeatT >= 0 && this.defeatT < 0.5)
    ) {
      const o = power.hourglass.stranded;
      x =
        (this.defeatT >= 0 ? this.defeatAt.x : g.x) + (o.ahead - art.ahead) * f;
      y = basin.surfaceY - o.up + art.up;
    } else if (this.defeatT >= 0) {
      y = basin.floorY;
    } else if (g.mode === 'emerge') {
      y += Math.max(0, 1 - t / 40) * 70;
    } else if (g.mode === 'sink') {
      y += Math.max(0, (t - 20) / 40) * 90;
    }
    const shake =
      this.hitT > 0
        ? Math.sin(this.clock * 70) * 4 * (this.hitT / 0.6)
        : g.mode === 'brace' || g.mode === 'refill'
          ? Math.sin(this.clock * 50) * 1.5
          : 0;
    x += shake;
    // His shins: a slow shimmer ring where he stands in water.
    if (
      !this.hidden() &&
      g.mode !== 'stranded' &&
      this.defeatT < 0 &&
      !g.broken
    ) {
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 1.6);
      this.fx.lineStyle(2, RIPPLE, 0.5 + 0.2 * pulse);
      this.fx.strokeEllipse(g.x, basin.surfaceY, 110 + 16 * pulse, 14);
      this.fx.lineStyle(1.5, FOAM, 0.35);
      this.fx.strokeEllipse(g.x, basin.surfaceY, 70 + 10 * pulse, 8);
    }
    if (g.mode === 'sink' && t > 10) {
      this.drawSwirl(g.x, basin.surfaceY, Math.min(1, (t - 10) / 40));
    }
    if (!this.sprite || !this.meta) {
      if (!this.hidden()) this.drawPlaceholder(x, y, f, power);
      return;
    }
    this.showFrame(this.pickFrame(sim, g, def));
    const flip = f < 0;
    this.sprite.setPosition(x, y).setFlipX(flip);
    this.glow?.setPosition(x, y).setFlipX(flip);
    let alpha = 0.97;
    if (this.hidden()) alpha = 0;
    else if (this.entranceT >= 0 && this.entranceT < 0.5) {
      alpha = Math.min(0.97, this.entranceT / 0.5);
    } else if (g.broken && this.brokenT > 0.6) {
      alpha = Math.max(0, 0.97 - (this.brokenT - 0.6) / 0.6);
    } else if (this.defeatT >= 0) {
      alpha = Math.max(0, 0.97 - Math.max(0, this.defeatT - 2.2) / 0.8);
    }
    this.sprite.setAlpha(alpha);
    const exposed = abbotExposed(sim);
    const color =
      this.hitT > 0
        ? WHITE
        : exposed
          ? GOLD
          : g.mode === 'refill'
            ? MAGENTA
            : VIOLET;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 2.4);
    this.glow
      ?.setTint(color)
      .setAlpha(
        alpha *
          (this.hitT > 0
            ? 0.45 + 0.15 * pulse
            : exposed || g.mode === 'refill'
              ? 0.3 + 0.2 * pulse
              : 0.12 + 0.08 * pulse)
      );
    // Drips that hang too long: his slow tell.
    if (!this.hidden() && this.defeatT < 0 && Math.random() < 0.08) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 70,
        y: y - 40 - Math.random() * 100,
        vx: 0,
        vy: 12,
        age: 0,
        life: 1.4,
        size: 2.2,
        color: VIOLET_LIGHT,
        puff: true,
      });
    }
    if (g.mode === 'refill') this.crackle(x + f * 40, y - 150);
    if (
      this.defeatT > 0.5 &&
      this.defeatT < DEFEAT_SEC &&
      Math.random() < 0.4
    ) {
      this.splash(x, basin.floorY, 1);
    }
  }

  /** The hourglass: gold while it takes a Stun (or the finisher), white rimmed. */
  private drawHourglass(
    sim: SimulationState,
    g: AbbotState,
    def: AbbotPhaseDef,
    power: SlowTidePower
  ): void {
    const hg = abbotHourglass(g, def, power);
    this.lastHourglass = hg;
    if (!hg) return;
    const r = def.plants?.hourglass.radius ?? power.hourglass.radius;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 7);
    // Daily 79: gold in a fresh exposure or an unspent window (even rimmed).
    if (def.plants && abbotExposed(sim)) {
      this.light.fillStyle(GOLD, 0.18 + 0.12 * pulse);
      this.light.fillCircle(hg.x, hg.y, r + 4);
      this.front.lineStyle(3, GOLD, 0.95);
      this.front.strokeCircle(hg.x, hg.y, r + 2 * pulse);
      return;
    }
    if (abbotRimmed(g)) {
      this.front.lineStyle(2.5, WHITE, 0.85);
      this.front.strokeCircle(hg.x, hg.y, r);
      return;
    }
    if (!abbotExposed(sim)) {
      this.front.lineStyle(1.5, 0x8a8aa0, 0.6);
      this.front.strokeCircle(hg.x, hg.y, r);
      return;
    }
    const finisher = g.mode === 'stranded';
    const color = finisher && def.phaseBreak === 'resonance' ? 0x9ff3ff : GOLD;
    this.light.fillStyle(color, 0.18 + 0.12 * pulse);
    this.light.fillCircle(hg.x, hg.y, r + 4);
    this.front.lineStyle(3, color, 0.95);
    this.front.strokeCircle(hg.x, hg.y, r + 2 * pulse);
  }

  /** The brass ring on his planted staff: a cyan pulse while it takes a hook. */
  private drawStaffRing(g: AbbotState): void {
    if (!g.ringOffered) return;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 5);
    this.front.lineStyle(3, BRASS, 1);
    this.front.strokeCircle(g.ring.x, g.ring.y, 7);
    this.light.lineStyle(2, CYAN, 0.4 + 0.5 * pulse);
    this.light.strokeCircle(g.ring.x, g.ring.y, 12 + 6 * pulse);
  }

  /** Each Undertow wave: a violet curl rolling along the water line. */
  private drawWaves(sim: SimulationState, power: SlowTidePower): void {
    const g = sim.abbot;
    if (!g) return;
    const h = power.undertow.waveHeight;
    const w = power.undertow.waveWidth;
    for (const wave of g.waves) {
      const front = wave.x;
      const back = front - wave.dir * (w + 30);
      const base = wave.y;
      const gfx = this.fx;
      // The trailing body, then the curl over the front.
      gfx.fillStyle(WATER, 0.85);
      gfx.fillTriangle(back, base, front, base, front - wave.dir * 6, base - h);
      gfx.fillStyle(VIOLET, 0.75);
      gfx.fillTriangle(
        front - wave.dir * w,
        base,
        front,
        base,
        front - wave.dir * 4,
        base - h
      );
      gfx.fillStyle(VIOLET_LIGHT, 0.85);
      gfx.fillTriangle(
        front - wave.dir * 6,
        base - h,
        front + wave.dir * 10,
        base - h + 10,
        front - wave.dir * 2,
        base - h + 18
      );
      // Foam along the crest.
      for (let k = 0; k < 6; k += 1) {
        const s = k / 6;
        this.light.fillStyle(FOAM, 0.6);
        this.light.fillCircle(
          front - wave.dir * (s * w),
          base - h * (1 - s * 0.8) + Math.sin(this.clock * 9 + k) * 2,
          2.2
        );
      }
      if (Math.random() < 0.5) this.splash(front, base, 1);
    }
  }

  private drawSwirl(x: number, y: number, k: number): void {
    for (let i = 0; i < 3; i += 1) {
      const a = this.clock * (2 + i) + i;
      this.fx.lineStyle(2, i === 1 ? VIOLET_LIGHT : RIPPLE, 0.6 * k);
      this.fx.beginPath();
      this.fx.arc(x, y, 20 + i * 18, a, a + Math.PI * 1.2);
      this.fx.strokePath();
    }
  }

  private crackle(x: number, y: number): void {
    this.light.lineStyle(2, MAGENTA, 0.8);
    let px = x;
    let py = y;
    for (let i = 0; i < 5; i += 1) {
      const nx = px + (Math.random() - 0.5) * 30;
      const ny = py + 8 + Math.random() * 12;
      this.light.lineBetween(px, py, nx, ny);
      px = nx;
      py = ny;
    }
  }

  /** Without his sheet: a hooded figure with an hourglass staff (never in play). */
  private drawPlaceholder(
    x: number,
    y: number,
    f: -1 | 1,
    power: SlowTidePower
  ): void {
    const gfx = this.back;
    gfx.fillStyle(0x23485a, 0.95);
    gfx.fillRoundedRect(x - 40, y - power.bodyH + 40, 80, power.bodyH - 40, 16);
    gfx.fillTriangle(
      x - 40,
      y - power.bodyH + 60,
      x + 40,
      y - power.bodyH + 60,
      x + f * 6,
      y - power.bodyH
    );
    gfx.fillStyle(0xe6d4ff, 1);
    gfx.fillCircle(x + f * 8, y - power.bodyH + 40, 3);
    gfx.lineStyle(4, 0x6b4a2c, 1);
    gfx.lineBetween(x - f * 50, y, x - f * 50, y - power.bodyH);
    gfx.fillStyle(BRASS, 1);
    gfx.fillRect(x - f * 50 - 10, y - power.bodyH - 26, 20, 28);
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
        this.fx.fillStyle(s.color, 0.6 * (1 - k));
        this.fx.fillCircle(s.x, s.y, s.size);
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

  /** Violet water droplets thrown up from the line. */
  private splash(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i += 1) {
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 30,
        y,
        vx: (Math.random() - 0.5) * 160,
        vy: -120 - Math.random() * 180,
        age: 0,
        life: 0.5 + Math.random() * 0.4,
        size: 2 + Math.random() * 2,
        color: i % 2 === 0 ? FOAM : VIOLET_LIGHT,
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
    for (const label of this.gaugeLabels) label.destroy();
    this.gaugeLabels = [];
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

type Bubble = { x: number; y: number; age: number; life: number };

/**
 * The slow field on screen (any chamber with `WaterDef.slow`): slow water
 * shimmers violet with bubbles that rise at half speed and a dashed
 * surface; an echo standing in it wears a violet halo and a small
 * half-filled hourglass over its head (it's on a half clock). The drift
 * ghost and the SNAGGED label are the stage-61 ones (`StrainRenderer`).
 */
export class SlowWaterLayer {
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private bubbles: Bubble[] = [];
  private clock = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.gfx = scene.add.graphics().setDepth(21.5);
    this.glow = scene.add
      .graphics()
      .setDepth(23)
      .setBlendMode(Phaser.BlendModes.ADD);
  }

  private liveBox(
    sim: SimulationState,
    w: WaterDef
  ): { x: number; y: number; width: number; height: number } | null {
    const top = waterSurfaceY(sim, w.id) ?? w.y;
    const bed = waterBedY(w);
    return top < bed - 0.5
      ? { x: w.x, y: top, width: w.width, height: bed - top }
      : null;
  }

  public update(sim: SimulationState, dtSec: number): void {
    this.clock += dtSec;
    this.gfx.clear();
    this.glow.clear();
    // Defeated, the Abbot's water runs at normal speed again: no shimmer.
    const calm = Boolean(sim.abbot?.defeated);
    for (const w of sim.level.water ?? this.level.water ?? []) {
      if (slowPeriod(w) <= 1) continue;
      const box = this.liveBox(sim, w);
      if (!box) continue;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 1.3 + w.x * 0.01);
      this.gfx.fillStyle(VIOLET, calm ? 0.04 : 0.1 + 0.05 * pulse);
      this.gfx.fillRect(box.x, box.y, box.width, box.height);
      if (calm) continue;
      // A slow dashed surface.
      this.glow.lineStyle(1.5, VIOLET_LIGHT, 0.3 + 0.2 * pulse);
      const off = (this.clock * 8) % 24;
      for (let x = box.x + off; x < box.x + box.width - 10; x += 24) {
        this.glow.lineBetween(x, box.y + 1, x + 10, box.y + 1);
      }
      // Bubbles rising at half speed.
      if (box.height > 8 && Math.random() < box.width / 6000) {
        this.bubbles.push({
          x: box.x + 6 + Math.random() * (box.width - 12),
          y: box.y + box.height - 4,
          age: 0,
          life: 2.5 + Math.random(),
        });
      }
    }
    for (let i = this.bubbles.length - 1; i >= 0; i -= 1) {
      const b = this.bubbles[i]!;
      b.age += dtSec;
      b.y -= 9 * dtSec;
      if (b.age >= b.life) {
        this.bubbles.splice(i, 1);
        continue;
      }
      const k = b.age / b.life;
      this.glow.lineStyle(1.2, FOAM, 0.5 * (1 - k));
      this.glow.strokeCircle(b.x + Math.sin(b.age * 2) * 2, b.y, 2.5 + k * 2);
    }
    // Echoes on a half clock.
    sim.ghosts.forEach((ghost, i) => {
      if (!ghost.alive || !sim.slowField?.inside[i]) return;
      const cx = ghost.x + ACTOR_WIDTH / 2;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3 + i);
      this.glow.fillStyle(VIOLET, 0.16 + 0.1 * pulse);
      this.glow.fillRoundedRect(
        ghost.x - 3,
        ghost.y - 3,
        ACTOR_WIDTH + 6,
        ACTOR_HEIGHT + 6,
        8
      );
      // A tiny hourglass, its top bulb half full.
      const y = ghost.y - 16;
      this.gfx.lineStyle(1.5, BRASS, 0.95);
      this.gfx.strokeTriangle(cx - 5, y - 7, cx + 5, y - 7, cx, y);
      this.gfx.strokeTriangle(cx - 5, y + 7, cx + 5, y + 7, cx, y);
      this.gfx.fillStyle(VIOLET_LIGHT, 0.95);
      this.gfx.fillTriangle(cx - 2.5, y - 3.5, cx + 2.5, y - 3.5, cx, y);
      this.gfx.fillTriangle(cx - 2.5, y + 7, cx + 2.5, y + 7, cx, y + 4);
    });
  }

  public destroy(): void {
    this.gfx.destroy();
    this.glow.destroy();
  }
}
