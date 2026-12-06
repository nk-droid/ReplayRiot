import * as Phaser from 'phaser';
import {
  LIFT_THICKNESS,
  hasteFieldOn,
  hasteScale,
  riftBox,
} from '../../shared/fields';
import {
  crateRope,
  type LevelDef,
  type LeverDef,
  type MoverDef,
  type SpringDef,
} from '../../shared/levels';
import { LATCHED_TICKS, type SimulationState } from '../../shared/simulation';
import { RACK_PEGS, rackPegs } from '../../shared/racks';
import { pathUpTo } from '../../shared/switchMovers';
import { beaconReady, goldFragmentRope, keyRope } from '../../shared/vault';
// daily-090: a beacon that wants crown points kept.
import { crownBeaconReady } from '../../shared/crownPoints';
import { keyPartsBeaconReady } from '../../shared/keyParts';
import { KeyPartRenderer } from './KeyPartRenderer';
import { LiftRenderer } from './LiftRenderer';
import { PrismRenderer } from './PrismRenderer';
import {
  batChainFrame,
  batFlapRate,
  batShake,
  drawBatOnChain,
} from './BatChainRenderer';
import { bossFrameMeta } from '../assets/AssetGenerator';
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

const CYAN = 0x7fe7ff;
const GOLD = 0xffd166;
/** Haste lanes: gold-white shimmer. */
const HASTE_WHITE = 0xfff3cf;
const GREY = 0xb9b4cc;
const CRIMSON = 0xff3d5a;
const AMBER = 0xffbe0b;
/** On-screen height of a lever's art (world px; the cells are 256 px). */
const LEVER_ART_HEIGHT = 64;
/** On-screen height of a flying chime bat (world px). */
const BAT_ART_HEIGHT = 50;
/** On-screen height of a tick mite (world px; its hitbox is 24 × 16). */
const MITE_ART_HEIGHT = 30;
/** On-screen height of a Sundial Beacon's pedestal (world px). */
const BEACON_ART_HEIGHT = 64;
/** Sundial Beacon sheet frames (`assets/sprites/sundial-beacon-sheet.jpg`). */
const BEACON_FRAME = {
  dormant: 0,
  readyA: 1,
  readyB: 2,
  commitA: 3,
  commitB: 4,
  litA: 5,
  litB: 6,
  spent: 7,
} as const;

/**
 * World machines that aren't platforms or props of their own: echo glass
 * and now glass, haste fields, drifting rift wakes, bullseyes (latch and
 * timer), crate ropes, lifts and beacons. Presentation only: the engine
 * owns every rule.
 */
export class WorldExtras {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private sparks: Spark[] = [];
  private clock = 0;
  private beaconFlash = -1;
  private tallyLabel: Phaser.GameObjects.Text | null = null;
  /** Stage 85: chrono-key shards and the exit's sockets (`keyParts.ts`). */
  private keyParts: KeyPartRenderer | null = null;
  /** Stage 98: counterweight lifts and winch posts (`lifts.ts`). */
  private cageLifts: LiftRenderer | null = null;
  /** Stage 103: crystal prisms, ray lasers and receivers (`prisms.ts`). */
  private prisms: PrismRenderer | null = null;
  /** Spring pads: sprite and the clock time it last fired. */
  private springs: Array<{
    def: SpringDef;
    img: Phaser.GameObjects.Image | null;
    firedAt: number;
  }> = [];
  /** Tick mite sprites, by mite. */
  private miteImgs = new Map<string, Phaser.GameObjects.Image>();
  /** Chime bat sprites, by bat. */
  private batImgs = new Map<string, Phaser.GameObjects.Image>();
  /** Sundial Beacon sprites, by segment index. */
  private beaconImgs = new Map<number, Phaser.GameObjects.Image>();
  /** Each bat's last drawn position (a diving bat's streak). */
  private batTrail = new Map<string, { x: number; y: number }>();
  /** Gear-platform sprites for movers. */
  private movers: Array<{
    def: MoverDef;
    img: Phaser.GameObjects.Image | null;
  }> = [];
  /** Lever sprites and the frame each one is easing toward its state. */
  private levers: Array<{
    def: LeverDef;
    img: Phaser.GameObjects.Image | null;
    frame: number;
  }> = [];

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.back = scene.add.graphics().setDepth(9.5);
    this.front = scene.add.graphics().setDepth(22);
    if (KeyPartRenderer.wanted(level)) {
      this.keyParts = new KeyPartRenderer(scene, level);
    }
    if (LiftRenderer.wanted(level)) {
      this.cageLifts = new LiftRenderer(scene, level);
    }
    if (PrismRenderer.wanted(level)) {
      this.prisms = new PrismRenderer(scene, level);
    }
    for (const def of level.springs ?? []) {
      const w = def.width ?? 40;
      const img = scene.textures.exists('art-spring-0')
        ? scene.add.image(def.x + w / 2, def.y, 'art-spring-0').setDepth(10.5)
        : null;
      if (img) {
        // The pad's top plate spans ~60% of the cell and sits ~30% down.
        img.setScale(w / (img.width * 0.6));
        img.setOrigin(0.5, 0.3);
      }
      this.springs.push({ def, img, firedAt: -1 });
    }
    const miteMeta = bossFrameMeta['tick-mite'];
    for (const def of level.mites ?? []) {
      if (!miteMeta || !scene.textures.exists('mite-f0')) break;
      const img = scene.add
        .image(def.x, def.y, 'mite-f0')
        .setOrigin(0.5, miteMeta.baseline / miteMeta.height)
        .setScale(MITE_ART_HEIGHT / Math.max(1, miteMeta.figureHeight))
        .setDepth(17);
      this.miteImgs.set(def.id, img);
    }
    const beaconMeta = bossFrameMeta['sundial-beacon'];
    (level.segments ?? []).forEach((seg, i) => {
      if (!seg.beacon || !beaconMeta || !scene.textures.exists('beacon-f0')) {
        return;
      }
      const img = scene.add
        .image(seg.beacon.x, seg.beacon.y, 'beacon-f0')
        .setOrigin(0.5, beaconMeta.baseline / beaconMeta.height)
        .setScale(BEACON_ART_HEIGHT / Math.max(1, beaconMeta.figureHeight))
        .setDepth(11);
      this.beaconImgs.set(i, img);
    });
    const batMeta = bossFrameMeta['chime-bat'];
    for (const def of level.bats ?? []) {
      if (!batMeta || !scene.textures.exists('bat-f0')) break;
      const img = scene.add
        .image(def.startX, def.y, 'bat-f0')
        .setOrigin(0.5, batMeta.baseline / batMeta.height)
        .setScale(BAT_ART_HEIGHT / Math.max(1, batMeta.figureHeight))
        .setDepth(17);
      this.batImgs.set(def.id, img);
    }
    for (const def of level.movers ?? []) {
      // Stage 136: moon-lattice discs are drawn by `LatticeRenderer`.
      if (def.solidTo?.length) continue;
      const img = scene.textures.exists('art-gear-0')
        ? scene.add.image(0, 0, 'art-gear-0').setDepth(10)
        : null;
      if (img) {
        // The deck spans ~84% of the cell's width; its top sits ~22% down.
        img.setScale(def.width / (img.width * 0.84));
        img.setOrigin(0.5, 0.22);
      }
      this.movers.push({ def, img });
    }
    for (const def of level.levers ?? []) {
      // Armed right = handle leaning left (frame 0), toward whoever pushes it.
      const frame = def.state === 'right' ? 0 : 4;
      const key = `art-lever-${frame}`;
      const img = scene.textures.exists(key)
        ? scene.add
            .image(def.x, def.y + 3, key)
            .setOrigin(0.5, 0.86)
            .setDepth(11)
        : null;
      if (img) img.setScale(LEVER_ART_HEIGHT / Math.max(1, img.height));
      this.levers.push({ def, img, frame });
    }
    if (level.id === 'the-counting-room') {
      this.tallyLabel = scene.add
        .text(628, 288, '||||  ||||\n10¼', {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#d8d2ea',
          align: 'center',
        })
        .setOrigin(0.5)
        .setAlpha(0.75)
        .setDepth(9.6);
    }
  }

  /** Effects and sounds for this tick's engine events. */
  public onEvent(ev: string, sim: SimulationState): void {
    this.keyParts?.onEvent(ev, sim);
    this.cageLifts?.onEvent(ev, sim);
    this.prisms?.onEvent(ev);
    const [kind, a] = ev.split(':');
    switch (kind) {
      case 'target-lit': {
        soundManager.playSwitchOn();
        const t = (this.level.targets ?? []).find((x) => x.id === a);
        if (t) this.burst(t.x, t.y, 14, t.latch ? GOLD : AMBER, 150);
        break;
      }
      case 'target-out':
        soundManager.playClockTick();
        break;
      case 'crate-cut': {
        soundManager.playRopeSnap();
        const c = sim.crates.find((x) => x.id === a);
        if (c) this.burst(c.x + c.size / 2, c.y, 8, 0xd8c6a0, 90);
        break;
      }
      case 'rift-smothered': {
        soundManager.playCloneRelease();
        const def = (this.level.rifts ?? []).find((r) => r.id === a);
        const st = sim.rifts[a ?? ''];
        if (def && st) {
          const box = riftBox(def, st);
          for (let i = 0; i < 4; i += 1) {
            this.burst(
              box.x + (box.w * (i + 0.5)) / 4,
              box.y + box.h * 0.6,
              10,
              def.strain === 'feral' ? CRIMSON : GREY,
              120
            );
          }
        }
        break;
      }
      case 'rift-touch':
        soundManager.playPetrify();
        break;
      case 'lift-top':
        soundManager.playPortalUnlock();
        break;
      case 'spring-fired': {
        soundManager.playJump();
        const sp = this.springs.find((s) => s.def.id === a);
        if (sp) {
          sp.firedAt = this.clock;
          this.burst(
            sp.def.x + (sp.def.width ?? 40) / 2,
            sp.def.y - 4,
            8,
            GOLD,
            120
          );
        }
        break;
      }
      case 'mite-stunned':
        soundManager.playStunHit();
        break;
      case 'mite-windup':
        soundManager.playClockTick();
        break;
      case 'mite-destroyed': {
        // Dropped into spikes (`enemyChain.ts`): its brass shell bursts.
        // In live water (`electricWater.ts`) it fizzes cyan.
        soundManager.playCloneShatter();
        const img = this.miteImgs.get(a ?? '');
        const fizz = ev.endsWith(':water');
        if (img) this.burst(img.x, img.y - 8, 12, fizz ? CYAN : AMBER, 120);
        break;
      }
      case 'sentinel-fried': {
        // daily-052: a hound charged into live water sparks out for good
        // (`sentinel-fried:<id>:<x>:<y>`, `electricWater.ts`).
        const [, , fx, fy] = ev.split(':');
        soundManager.playCloneShatter();
        this.burst(Number(fx), Number(fy), 18, CYAN, 150);
        break;
      }
      case 'bat-destroyed': {
        soundManager.playCloneShatter();
        const bat = sim.bats.find((b) => b.id === a);
        if (bat) this.burst(bat.x, bat.y, 14, CYAN, 130);
        break;
      }
      case 'bat-stunned':
        soundManager.playStunHit();
        break;
      case 'bat-rising':
        soundManager.playSentinelWake();
        break;
      case 'bat-flare':
        soundManager.playClockTick();
        break;
      case 'bat-dive':
        soundManager.playHoundLeap();
        break;
      case 'bat-dazed': {
        // Reeled all the way in on the chain (`BAT_CHAIN_API.md`).
        soundManager.playStunHit();
        const bat = sim.bats.find((b) => b.id === a);
        if (bat) this.burst(bat.x, bat.y - 12, 8, GOLD, 90);
        break;
      }
      case 'bat-taut': {
        // A yank at the end of its link: a few brass sparks.
        const bat = sim.bats.find((b) => b.id === a);
        if (bat) this.burst(bat.x, bat.y, 4, AMBER, 70);
        break;
      }
      case 'lever-flipped': {
        soundManager.playArrowStick();
        const lv = (this.level.levers ?? []).find((l) => l.id === a);
        if (lv) this.burst(lv.x, lv.y - 30, 8, AMBER, 110);
        break;
      }
      case 'beacon-lit':
        // The segment-clear chime (Game.handlePhaseCleared) covers the sound.
        this.beaconFlash = 0;
        break;
      case 'rack-used': {
        soundManager.playKeyPickup();
        const rack = (this.level.racks ?? []).find((r) => r.id === a);
        if (rack) this.burst(rack.x, rack.y - 24, 10, GOLD, 100);
        break;
      }
      default:
        break;
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const g = this.back;
    const f = this.front;
    g.clear();
    f.clear();
    const inView = (x: number, w: number): boolean =>
      x + w > view.x - 40 && x < view.x + view.width + 40;

    this.drawGlass(g, inView);
    this.drawHaste(sim, g, inView);
    this.drawRifts(sim, f, inView);
    this.drawTargets(sim, g, inView);
    this.drawRopes(sim, g);
    this.drawLifts(sim, g);
    this.drawLevers(sim, g, inView);
    this.drawMovers(sim, g);
    this.drawBats(sim, g);
    this.drawRacks(sim, g, inView);
    this.drawSprings(g);
    this.drawMites(sim, g);
    this.drawBeacons(sim, g);
    this.drawRegionDressing(sim, g, inView);
    this.drawSecretsAndVault(sim, g, f, inView);
    this.drawSparks(f, dtSec);
    this.keyParts?.update(sim, dtSec, view);
    this.cageLifts?.update(sim, dtSec, view);
    this.prisms?.update(sim, dtSec, view);
  }

  /**
   * Procedural regional storytelling murals & gauges:
   * - Foundry stages 37/41/42 heat gauge + barred Gaoler helm window silhouette
   * - Hourglass Vault crack stages 1..6, golden sandfalls, slime decals, Stage 56 chalk tally
   * - Catacombs 59–70 pointed-arch gothic windows with drifting mist & skull/candle murals
   */
  private drawRegionDressing(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    const label = this.level.dayLabel ?? '';
    const worldW = this.level.width ?? 960;

    if (/^Lv (37|41|42)\b/.test(label)) {
      const heat =
        0.35 +
        0.45 * Math.abs(Math.sin(this.clock * 1.1)) +
        (Object.values(sim.activeSwitches).filter(Boolean).length > 0
          ? 0.15
          : 0);
      for (let x = 200; x < worldW - 120; x += 720) {
        if (!inView(x - 60, 220)) continue;
        // Brass Foundry heat gauge dial.
        g.fillStyle(0x281e1a, 0.85);
        g.fillCircle(x, 86, 20);
        g.lineStyle(2.5, 0xc99646, 0.9);
        g.strokeCircle(x, 86, 20);
        const ang = -Math.PI * 0.85 + Math.min(1, heat) * Math.PI * 0.7;
        g.lineStyle(2, CRIMSON, 0.95);
        g.lineBetween(x, 86, x + Math.cos(ang) * 14, 86 + Math.sin(ang) * 14);
        // Barred upper window with Iron Gaoler horned silhouette.
        const wx = x + 100;
        g.fillStyle(0x160f1d, 0.72);
        g.fillRoundedRect(wx - 22, 62, 44, 52, 8);
        g.fillStyle(0x0b0812, 0.9);
        g.fillCircle(wx, 88, 10);
        g.fillTriangle(wx - 12, 82, wx - 4, 82, wx - 16, 68);
        g.fillTriangle(wx + 4, 82, wx + 12, 82, wx + 16, 68);
        g.fillStyle(AMBER, 0.55 + 0.35 * Math.sin(this.clock * 3));
        g.fillRect(wx - 5, 86, 3, 2);
        g.fillRect(wx + 2, 86, 3, 2);
        g.lineStyle(2, 0x4b465c, 0.85);
        g.strokeRoundedRect(wx - 22, 62, 44, 52, 8);
        for (const bx of [-10, 0, 10]) {
          g.lineBetween(wx + bx, 62, wx + bx, 114);
        }
      }
    }

    const crackStage = this.level.hourglassCrackStage;
    if (crackStage) {
      // Overhead Great Hourglass fracture emblem (stages 1..6).
      for (let cx = 480; cx < worldW; cx += 960) {
        if (!inView(cx - 80, 160)) continue;
        g.lineStyle(1.8, 0xc49a52, 0.45);
        g.strokeTriangle(cx - 28, 56, cx + 28, 56, cx, 96);
        g.strokeTriangle(cx - 28, 136, cx + 28, 136, cx, 96);
        g.lineStyle(1.6, 0xe8e1ff, 0.65);
        for (let k = 0; k < crackStage; k += 1) {
          const ox = ((k % 3) - 1) * 9;
          const oy = 64 + k * 7;
          g.lineBetween(cx + ox, oy, cx + ox + (k % 2 ? 12 : -11), oy + 11);
        }
      }
      // Golden sandfall streams & violet leech slime decals.
      for (let sx = 270; sx < worldW - 80; sx += 440) {
        if (!inView(sx - 20, 60)) continue;
        g.lineStyle(1.5, GOLD, 0.25);
        g.lineBetween(sx, 40, sx, 420);
        for (let drop = 0; drop < 5; drop += 1) {
          const dy = 48 + ((this.clock * 95 + drop * 74) % 360);
          g.fillStyle(GOLD, 0.45);
          g.fillRect(sx - 1, dy, 2, 5);
        }
        g.fillStyle(0x6d3b9e, 0.35);
        g.fillEllipse(sx + 54, 419, 28, 6);
      }
      if (this.level.id === 'the-counting-room' && inView(580, 96)) {
        g.fillStyle(0x1f1930, 0.85);
        g.fillRect(585, 266, 86, 44);
        g.lineStyle(2, 0x8e7246, 0.9);
        g.strokeRect(585, 266, 86, 44);
      }
    }

    if (
      this.level.bgKey === 'bg-phantom-catacombs' ||
      /^Lv (59|6\d|70)\b/.test(label)
    ) {
      for (let wx = 260; wx < worldW - 100; wx += 480) {
        if (!inView(wx - 40, 140)) continue;
        // Gothic arched window silhouette & drifting mist.
        g.fillStyle(0x131126, 0.68);
        g.fillRoundedRect(wx - 20, 88, 40, 68, {
          tl: 20,
          tr: 20,
          bl: 2,
          br: 2,
        });
        g.lineStyle(1.5, 0x5c537a, 0.55);
        g.strokeRoundedRect(wx - 20, 88, 40, 68, {
          tl: 20,
          tr: 20,
          bl: 2,
          br: 2,
        });
        g.lineBetween(wx, 88, wx, 156);
        g.lineBetween(wx - 20, 122, wx + 20, 122);
        const drift = Math.sin(this.clock * 0.8 + wx * 0.01) * 10;
        g.fillStyle(0x98b5ff, 0.14);
        g.fillEllipse(wx + drift, 152, 46, 10);
        // Side bone/candle alcove mural.
        const mx = wx + 90;
        g.fillStyle(0x1d1730, 0.65);
        g.fillCircle(mx, 122, 6);
        g.fillStyle(AMBER, 0.55 + 0.25 * Math.sin(this.clock * 7 + mx));
        g.fillCircle(mx, 108, 2.5);
      }
    }
  }

  /** Gold fragments, ink caches, slot shrines, and daily-016 bay numbers. */
  private drawSecretsAndVault(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    f: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 4.5);

    // Gold fragment (rope + glowing diamond shard).
    const gfDef = this.level.goldFragment;
    if (
      gfDef &&
      !sim.goldFragmentCollected &&
      (!gfDef.insideBreakableId || sim.fire?.broken[gfDef.insideBreakableId]) &&
      (!gfDef.insideCrateId || Boolean(sim.goldFragmentCrushed))
    ) {
      const rope = goldFragmentRope(sim);
      if (rope) {
        g.lineStyle(2, 0xc49a52, 0.95);
        g.lineBetween(rope[0].x, rope[0].y, rope[1].x, rope[1].y);
      }
      const pos = sim.goldFragmentPosition;
      if (pos && inView(pos.x - 20, 40)) {
        const bob = Math.sin(this.clock * 3.4) * 3;
        const fy = pos.y + bob;
        f.fillStyle(GOLD, 0.2 + 0.14 * pulse);
        f.fillCircle(pos.x, fy, 15);
        f.fillStyle(GOLD, 1);
        f.fillTriangle(pos.x, fy - 11, pos.x + 8, fy, pos.x - 8, fy);
        f.fillTriangle(pos.x, fy + 11, pos.x + 8, fy, pos.x - 8, fy);
        f.fillStyle(0xffffff, 0.85);
        f.fillCircle(pos.x - 2, fy - 3, 2);
      }
    }

    // Spirit Ink caches.
    for (const ic of this.level.inkCaches ?? []) {
      if (sim.collectedInkCaches?.includes(ic.id)) continue;
      if (!inView(ic.x - 16, 32)) continue;
      const bob = Math.sin(this.clock * 3 + ic.x * 0.02) * 2.5;
      const cy = ic.y + bob;
      f.fillStyle(0x9d4edd, 0.22 + 0.12 * pulse);
      f.fillCircle(ic.x, cy, 13);
      f.fillStyle(0x38e0ff, 0.95);
      f.fillRect(ic.x - 5, cy - 6, 10, 12);
      f.lineStyle(1.8, 0xe0aaff, 1);
      f.strokeRect(ic.x - 5, cy - 6, 10, 12);
      f.fillStyle(0xe3b85a, 1);
      f.fillRect(ic.x - 3, cy - 9, 6, 3);
    }

    // Slot Shrine pedestal (e.g. Stage 6 Gatehouse Hourglass).
    const shrine = this.level.slotShrine;
    if (shrine && inView(shrine.x, shrine.width)) {
      const cx = shrine.x + shrine.width / 2;
      const cy = shrine.y + shrine.height / 2;
      const lit = !sim.slotShrineTouched;
      g.fillStyle(0x281e3d, 0.9);
      g.fillRoundedRect(
        shrine.x + 4,
        shrine.y + 8,
        shrine.width - 8,
        shrine.height - 8,
        6
      );
      g.lineStyle(2, lit ? CYAN : 0x6c6386, lit ? 0.9 : 0.45);
      g.strokeRoundedRect(
        shrine.x + 4,
        shrine.y + 8,
        shrine.width - 8,
        shrine.height - 8,
        6
      );
      if (lit) {
        f.fillStyle(CYAN, 0.2 + 0.16 * pulse);
        f.fillCircle(cx, cy, 14);
        f.fillStyle(GOLD, 0.95);
        f.fillTriangle(cx - 6, cy - 8, cx + 6, cy - 8, cx, cy);
        f.fillTriangle(cx - 6, cy + 8, cx + 6, cy + 8, cx, cy);
      }
    }

    // daily-016: glazed measurement notches along the counterweight shafts.
    if (this.level.id === 'daily-016-counterweight-calculus') {
      const marks: Array<{ x: number; y: number; h: number }> = [
        { x: 160, y: 800, h: 40 },
        { x: 160, y: 840, h: 80 },
        { x: 400, y: 800, h: 40 },
        { x: 400, y: 880, h: 120 },
        { x: 600, y: 800, h: 40 },
      ];
      for (const m of marks) {
        if (!inView(m.x - 30, 60)) continue;
        g.fillStyle(0x1f1933, 0.65);
        g.fillRoundedRect(m.x - 14, m.y - 10, 28, 16, 4);
        g.lineStyle(1, CYAN, 0.55);
        g.strokeRoundedRect(m.x - 14, m.y - 10, 28, 16, 4);
      }
    }
  }

  private drawGlass(
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    for (const p of this.level.platforms) {
      // Echo glass is cyan (it remembers echoes). Now glass is drawn as
      // see-through stone by GlassRenderer, with no tint of its own.
      if (p.solidFor !== 'echoes' || !inView(p.x, p.width)) continue;
      const tint = CYAN;
      const shimmer = 0.5 + 0.5 * Math.sin(this.clock * 2.4 + p.x * 0.01);
      g.fillStyle(tint, 0.16 + 0.06 * shimmer);
      g.fillRect(p.x, p.y, p.width, p.height);
      g.lineStyle(2, tint, 0.85);
      g.lineBetween(p.x, p.y, p.x + p.width, p.y);
      g.lineStyle(1, 0xffffff, 0.35);
      g.lineBetween(p.x, p.y + 3, p.x + p.width, p.y + 3);
      // Glints sliding along the pane.
      for (let i = 0; i < Math.max(1, Math.floor(p.width / 120)); i += 1) {
        const t = (this.clock * 0.25 + i * 0.37 + p.x * 0.001) % 1;
        const gx = p.x + t * p.width;
        g.lineStyle(2, 0xffffff, 0.45);
        g.lineBetween(gx, p.y + 2, gx + 14, p.y + p.height - 2);
      }
      // Frame posts at each end.
      g.fillStyle(0x2a2140, 1);
      g.fillRect(p.x - 3, p.y - 4, 6, p.height + 8);
      g.fillRect(p.x + p.width - 3, p.y - 4, 6, p.height + 8);
    }
  }

  private drawHaste(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    for (const h of this.level.hasteFields ?? []) {
      if (!inView(h.x, h.width)) continue;
      const on = hasteFieldOn(sim, h);
      // A long processional field stays a whisper; a short lane reads
      // clearly, gold-white (cyan is echo glass).
      const express = h.width > 1920;
      const color = express ? GOLD : HASTE_WHITE;
      // Chevrons inlaid in the floor under the lane mark where it runs,
      // faint while its switch is off (`switchId`).
      const floor = h.y + h.height;
      const grounded = this.level.platforms.some(
        (p) =>
          Math.abs(p.y - floor) <= 4 &&
          p.x < h.x + h.width &&
          p.x + p.width > h.x
      );
      if (grounded) {
        g.lineStyle(1, GOLD, on ? (express ? 0.2 : 0.35) : 0.12);
        for (let x = h.x + 18; x < h.x + h.width - 12; x += 48) {
          g.lineBetween(x, floor - 9, x + 5, floor - 5);
          g.lineBetween(x + 5, floor - 5, x, floor - 1);
        }
      }
      if (!on) continue;
      // Gust ribbons: thin, tapered, gently curving strokes sweeping along.
      const lanes = express ? 2 : 3;
      const speed = express ? 260 : 190;
      for (let lane = 0; lane < lanes; lane += 1) {
        const ly =
          h.y + h.height * (express ? 0.55 + lane * 0.3 : (lane + 0.6) / lanes);
        const span = (express ? 240 : 150) + lane * 23;
        const len = express ? 40 : 52;
        const offset = (this.clock * speed + lane * 61) % span;
        for (let x = h.x + offset; x < h.x + h.width - len; x += span) {
          for (let k = 0; k < 4; k += 1) {
            const x0 = x + (len * k) / 4;
            const x1 = x + (len * (k + 1)) / 4;
            const bend = (xx: number): number =>
              ly + Math.sin(xx * 0.05 + this.clock * 2 + lane) * 2;
            g.lineStyle(1, color, (express ? 0.2 : 0.45) * (0.35 + k * 0.22));
            g.lineBetween(x0, bend(x0), x1, bend(x1));
          }
        }
      }
      // Dust carried along at haste speed.
      const specks = Math.max(4, Math.floor((h.width * h.height) / 5000));
      for (let i = 0; i < specks; i += 1) {
        const sx =
          h.x + ((this.clock * speed * 1.4 + i * 97) % Math.max(1, h.width));
        const sy =
          h.y +
          4 +
          ((i * 53.7) % Math.max(1, h.height - 8)) +
          Math.sin(this.clock * 4 + i) * 2;
        g.fillStyle(color, express ? 0.25 : 0.5);
        g.fillCircle(sx, sy, 1);
      }
    }
    // Anyone on the faster clock trails gold behind them.
    for (const a of [sim.player, ...sim.ghosts]) {
      if (!a.alive || (a.onGround && Math.abs(a.vx) < 1)) continue;
      if (hasteScale(sim, a, 28, 38) <= 1) continue;
      const dir = a.vx !== 0 ? Math.sign(a.vx) : a.facing;
      const tail = a.x + 14 - dir * 12;
      for (let k = 0; k < 3; k += 1) {
        const y = a.y + 10 + k * 9;
        const len = 16 + ((Math.floor(this.clock * 30) + k * 7) % 3) * 6;
        g.lineStyle(1, GOLD, 0.55 - k * 0.12);
        g.lineBetween(tail, y, tail - dir * len, y);
      }
    }
  }

  private drawRifts(
    sim: SimulationState,
    f: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    for (const def of this.level.rifts ?? []) {
      const st = sim.rifts[def.id];
      if (!st || st.smothered) continue;
      const box = riftBox(def, st);
      // Its rail along the floor.
      const lo = Math.min(def.fromX, def.toX) - def.width / 2;
      const hi = Math.max(def.fromX, def.toX) + def.width / 2;
      if (!inView(lo, hi - lo)) continue;
      const color = def.strain === 'feral' ? CRIMSON : GREY;
      f.lineStyle(2, color, 0.35);
      f.lineBetween(lo, box.y + box.h - 3, hi, box.y + box.h - 3);
      // The carriage: a wall of static.
      f.fillStyle(color, 0.16);
      f.fillRoundedRect(box.x, box.y, box.w, box.h, 14);
      for (let i = 0; i < 9; i += 1) {
        const yy =
          box.y + ((i * 37 + Math.floor(this.clock * 30) * 13) % box.h);
        const xx = box.x + ((i * 53 + Math.floor(this.clock * 24) * 7) % box.w);
        f.lineStyle(2, color, 0.55);
        f.lineBetween(xx, yy, Math.min(box.x + box.w, xx + 26), yy);
      }
      f.lineStyle(2, color, 0.7 + 0.2 * Math.sin(this.clock * 9));
      f.strokeRoundedRect(box.x, box.y, box.w, box.h, 14);
      if (Math.random() < 0.6) {
        this.sparks.push({
          x: box.x + Math.random() * box.w,
          y: box.y + Math.random() * box.h,
          vx: st.dir * 40,
          vy: -10 - Math.random() * 20,
          age: 0,
          life: 0.5,
          size: 1.5,
          color,
        });
      }
    }
  }

  private drawTargets(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    for (const t of this.level.targets ?? []) {
      if (!inView(t.x - 30, 60)) continue;
      const left = sim.targetsLit[t.id] ?? 0;
      const lit = left > 0;
      // Bracket from the ceiling (a faced bullseye is set into a surface).
      g.lineStyle(3, 0x4a3f63, 1);
      if (!t.facing) g.lineBetween(t.x, t.y - 20, t.x, 160);
      g.fillStyle(0x221a33, 1);
      g.fillCircle(t.x, t.y, 19);
      const ring = lit ? (t.latch ? GOLD : AMBER) : 0xd8c6a0;
      g.fillStyle(ring, 1);
      g.fillCircle(t.x, t.y, 15);
      g.fillStyle(0x221a33, 1);
      g.fillCircle(t.x, t.y, 10);
      g.fillStyle(ring, 1);
      g.fillCircle(t.x, t.y, 5);
      g.fillStyle(lit ? 0xffffff : CRIMSON, 1);
      g.fillCircle(t.x, t.y, 2.5);
      if (lit && left !== LATCHED_TICKS) {
        g.lineStyle(3, AMBER, 0.95);
        g.beginPath();
        g.arc(
          t.x,
          t.y,
          25,
          -Math.PI / 2,
          -Math.PI / 2 + (Math.PI * 2 * left) / Math.max(1, t.ticks),
          false
        );
        g.strokePath();
      } else if (lit) {
        g.lineStyle(2, GOLD, 0.5 + 0.3 * Math.sin(this.clock * 4));
        g.strokeCircle(t.x, t.y, 24);
      }
    }
  }

  private drawRopes(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics
  ): void {
    for (const def of this.level.crates) {
      if (!def.hangFrom && !def.rope) continue;
      const crate = sim.crates.find((c) => c.id === def.id);
      const anchor = def.rope?.[def.rope.length - 1] ?? def.hangFrom;
      if (anchor) {
        g.fillStyle(0x4a3f63, 1);
        g.fillRect(anchor.x - 6, anchor.y, 12, 6);
      }
      // Pulleys where a bent rope turns.
      for (const p of def.rope?.slice(1, -1) ?? []) {
        g.fillStyle(0x6b5a3a, 1);
        g.fillCircle(p.x, p.y, 5);
      }
      if (!crate?.hung) continue;
      const rope = crateRope(def, crate);
      if (!rope) continue;
      g.lineStyle(2, 0xc9a66b, 1);
      for (let k = 1; k < rope.length; k += 1) {
        g.lineBetween(rope[k - 1]!.x, rope[k - 1]!.y, rope[k]!.x, rope[k]!.y);
      }
    }
    // A hanging chrono-key's rope (`vault.ts`), with its ceiling hook.
    const hook = this.level.key?.hangFrom;
    if (hook) {
      g.fillStyle(0x4a3f63, 1);
      g.fillRect(hook.x - 6, hook.y, 12, 6);
      const rope = keyRope(sim);
      if (rope) {
        g.lineStyle(2, 0xc9a66b, 1);
        g.lineBetween(rope[0].x, rope[0].y, rope[1].x, rope[1].y);
      }
    }
  }

  private drawLifts(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics
  ): void {
    for (const l of this.level.lifts ?? []) {
      const y = sim.lifts[l.id] ?? l.bottomY;
      // The shaft's rails, then the gear deck.
      g.lineStyle(3, 0x3b3352, 1);
      g.lineBetween(l.x + 4, l.topY - 20, l.x + 4, l.bottomY + 120);
      g.lineBetween(
        l.x + l.width - 4,
        l.topY - 20,
        l.x + l.width - 4,
        l.bottomY + 120
      );
      g.fillStyle(0x6d5a3a, 1);
      g.fillRoundedRect(l.x, y, l.width, LIFT_THICKNESS, 4);
      g.fillStyle(0xc9a14a, 1);
      g.fillRect(l.x + 2, y, l.width - 4, 4);
      const spin = this.clock * (y === l.bottomY || y === l.topY ? 0.4 : 4);
      for (const gx of [l.x + 14, l.x + l.width - 14]) {
        g.lineStyle(2, 0xffd166, 0.9);
        g.strokeCircle(gx, y + LIFT_THICKNESS / 2, 6);
        g.lineBetween(
          gx,
          y + LIFT_THICKNESS / 2,
          gx + Math.cos(spin) * 6,
          y + LIFT_THICKNESS / 2 + Math.sin(spin) * 6
        );
      }
    }
  }

  private drawBeacons(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics
  ): void {
    const segments = this.level.segments ?? [];
    segments.forEach((seg, i) => {
      if (!seg.beacon) return;
      const { x, y } = seg.beacon;
      // Committed (behind you) cyan, this segment's goal amber, ahead grey.
      // A beacon whose plates or key aren't ready yet stays grey (`vault.ts`).
      const ready =
        i !== sim.segment ||
        (beaconReady(sim) && keyPartsBeaconReady(sim) && crownBeaconReady(sim));
      const img = this.beaconImgs.get(i);
      if (img) {
        img.setTexture(`beacon-f${this.beaconFrame(sim, i, ready)}`);
        if (i === sim.segment && this.beaconFlash >= 0) {
          g.lineStyle(3, AMBER, Math.max(0, 1 - this.beaconFlash));
          g.strokeCircle(x, y - 48, 24 + this.beaconFlash * 80);
        }
        return;
      }
      const color =
        i < sim.segment ? CYAN : i === sim.segment && ready ? AMBER : GREY;
      const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3 + i);
      g.fillStyle(0x1d1830, 1);
      g.fillRect(x - 12, y - 8, 24, 8);
      g.fillStyle(color, 0.9);
      g.fillTriangle(x - 9, y - 8, x + 9, y - 8, x, y - 64);
      g.fillStyle(0xffffff, 0.35);
      g.fillTriangle(x - 3, y - 12, x + 2, y - 12, x - 1, y - 52);
      g.fillStyle(color, 0.12 + 0.12 * pulse);
      g.fillCircle(x, y - 34, 30);
      if (i === sim.segment && this.beaconFlash >= 0) {
        g.lineStyle(4, CYAN, Math.max(0, 1 - this.beaconFlash));
        g.strokeCircle(x, y - 34, 30 + this.beaconFlash * 90);
      }
    });
    if (this.beaconFlash >= 0) {
      this.beaconFlash += 1 / 60;
      if (this.beaconFlash > 1.2) this.beaconFlash = -1;
    }
    // daily-039's timed beacons: this segment's sand dial over its beacon
    // (or over the exit in the last segment) drains with the budget.
    const now = segments[sim.segment];
    if (now?.budgetTicks) {
      const at = now.beacon
        ? { x: now.beacon.x, y: now.beacon.y - 118 }
        : { x: this.level.exit.x, y: this.level.exit.y - 128 };
      this.drawSundial(g, at.x, at.y, 1 - sim.tick / now.budgetTicks);
    }
  }

  /** A budget dial: a ring of sand, full at 1, empty (and red) near 0. */
  private drawSundial(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    left: number
  ): void {
    const frac = Math.max(0, Math.min(1, left));
    const low = frac < 0.25;
    const color = low ? CRIMSON : AMBER;
    g.fillStyle(0x1d1830, 0.75);
    g.fillCircle(x, y, 17);
    g.lineStyle(2, GREY, 0.5);
    g.strokeCircle(x, y, 14);
    if (frac > 0) {
      const start = -Math.PI / 2;
      g.lineStyle(5, color, low ? 0.7 + 0.3 * Math.sin(this.clock * 12) : 0.95);
      g.beginPath();
      g.arc(x, y, 14, start, start + frac * Math.PI * 2, false);
      g.strokePath();
    }
    // The hourglass in its middle.
    g.fillStyle(color, 0.9);
    g.fillTriangle(x - 5, y - 7, x + 5, y - 7, x, y);
    g.fillTriangle(x - 5, y + 7, x + 5, y + 7, x, y);
  }

  /**
   * The Sundial Beacon's frame: ahead (or not yet lit) dormant, this
   * segment's lit beacon sweeping its gems, the beacon you respawned from
   * bursting on the commit then burning, older ones spent.
   */
  private beaconFrame(sim: SimulationState, i: number, ready: boolean): number {
    const beat = (ticksPer: number): boolean =>
      Math.floor((this.clock * 60) / ticksPer) % 2 === 0;
    if (i < sim.segment - 1) return BEACON_FRAME.spent;
    if (i === sim.segment - 1) {
      // Committed: the burst plays as the new segment opens.
      if (sim.tick < 6) return BEACON_FRAME.commitA;
      if (sim.tick < 16) return BEACON_FRAME.commitB;
      return beat(12) ? BEACON_FRAME.litA : BEACON_FRAME.litB;
    }
    if (i > sim.segment || !ready) return BEACON_FRAME.dormant;
    // Touched: the commit burst while the segment-clear card shows.
    if (this.beaconFlash >= 0) {
      return this.beaconFlash < 0.1
        ? BEACON_FRAME.commitA
        : this.beaconFlash < 0.27
          ? BEACON_FRAME.commitB
          : beat(12)
            ? BEACON_FRAME.litA
            : BEACON_FRAME.litB;
    }
    return beat(20) ? BEACON_FRAME.readyA : BEACON_FRAME.readyB;
  }

  private drawSparks(f: Phaser.GameObjects.Graphics, dtSec: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.age += dtSec;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      f.fillStyle(s.color, 0.8 * (1 - s.age / s.life));
      f.fillCircle(s.x, s.y, s.size);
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
        life: 0.5 + Math.random() * 0.4,
        size: 1.5 + Math.random() * 2,
        color: i % 3 === 0 ? 0xffffff : color,
      });
    }
  }

  /**
   * Levers: the handle eases over when knocked, a chevron shows which way of
   * walking flips it next, and a floor wire to what it drives glows while its
   * circuit is on.
   */
  private drawLevers(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    for (const lv of this.levers) {
      const st = sim.levers[lv.def.id];
      if (!st) continue;
      const on = st.state === 'right';
      const target = on ? 0 : 4;
      lv.frame +=
        Math.sign(target - lv.frame) *
        Math.min(0.5, Math.abs(target - lv.frame));
      if (lv.img) {
        const key = `art-lever-${Math.round(lv.frame)}`;
        if (lv.img.texture.key !== key) lv.img.setTexture(key);
      }
      if (!inView(lv.def.x - 40, 80)) continue;
      // What it drives is shown by glyphs and plaques (`SwitchLinkRenderer`).
      // Chevron: the direction of travel that knocks it over next.
      const dir = on ? 1 : -1;
      const cx = lv.def.x + dir * 4;
      const cy = lv.def.y - LEVER_ART_HEIGHT - 8;
      g.lineStyle(3, on ? AMBER : CYAN, 0.85);
      g.beginPath();
      g.moveTo(cx - dir * 6, cy - 7);
      g.lineTo(cx + dir * 4, cy);
      g.lineTo(cx - dir * 6, cy + 7);
      g.strokePath();
    }
  }

  /**
   * Tick mites: scuttling, rattling through the wind-up, rearing in the
   * air, dazed (key spinning) while stunned. Without the sheet, a red bead.
   */
  private drawMites(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics
  ): void {
    // Destroyed mites leave the run (`enemyChain.ts`).
    for (const [id, img] of this.miteImgs) {
      img.setVisible(sim.mites.some((m) => m.id === id));
    }
    for (const m of sim.mites) {
      const img = this.miteImgs.get(m.id);
      let frame = Math.floor(this.clock * 12) % 6;
      if (m.mode === 'windup') frame = 14 + (Math.floor(this.clock * 20) % 2);
      else if (m.mode === 'air') frame = 10;
      else if (m.mode === 'stunned')
        frame = 12 + (Math.floor(this.clock * 6) % 2);
      if (img) {
        const key = `mite-f${frame}`;
        if (img.texture.key !== key && img.scene.textures.exists(key))
          img.setTexture(key);
        img.setPosition(m.x, m.y).setFlipX(m.dir < 0);
      } else {
        g.fillStyle(0x8a1f2c, 1);
        g.fillEllipse(m.x, m.y - 8, 24, 16);
      }
      if (m.mode === 'stunned') {
        g.lineStyle(2, 0x9fd8ff, 0.6);
        g.strokeCircle(m.x, m.y - 10, 16);
      }
    }
  }

  /**
   * Quiver racks: a post with three pegs (you gold, echo 1 cyan, echo 2
   * purple). A lit peg holds a bundle of arrows; a used one hangs empty.
   */
  private drawRacks(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w: number) => boolean
  ): void {
    const pegColors = [GOLD, 0x00f5ff, 0xc77dff];
    for (const rack of this.level.racks ?? []) {
      if (!inView(rack.x - 24, 48)) continue;
      const pegs = rackPegs(sim, rack.id);
      const top = rack.y - 40;
      const floor = rack.y + 40;
      g.fillStyle(0x3a2a1c, 1);
      g.fillRect(rack.x - 3, top, 6, floor - top);
      g.fillRect(rack.x - 12, floor - 4, 24, 4);
      g.fillStyle(0x5a4128, 1);
      g.fillRect(rack.x - 21, top + 6, 42, 5);
      for (let i = 0; i < RACK_PEGS; i += 1) {
        const px = rack.x - 14 + i * 14;
        const used = (pegs[i] ?? -1) >= 0;
        g.fillStyle(used ? 0x2a2140 : 0x8a6a3a, 1);
        g.fillCircle(px, top + 13, 2.5);
        if (used) {
          // An empty strap swinging from a dark peg.
          g.lineStyle(1.5, 0x4a3f63, 0.9);
          g.lineBetween(
            px,
            top + 14,
            px + Math.sin(this.clock * 2 + i) * 2,
            top + 26
          );
          continue;
        }
        g.fillStyle(
          pegColors[i] ?? GOLD,
          0.16 + 0.08 * Math.sin(this.clock * 3 + i)
        );
        g.fillEllipse(px, top + 28, 14, 32);
        g.lineStyle(1.5, 0xd8c6a0, 1);
        for (let k = -1; k <= 1; k += 1) {
          g.lineBetween(px + k * 2, top + 18, px + k * 3, top + 10);
        }
        g.fillStyle(0x6b4a2a, 1);
        g.fillRoundedRect(px - 4, top + 17, 8, 24, 2);
        g.fillStyle(pegColors[i] ?? GOLD, 1);
        g.fillRect(px - 4, top + 22, 8, 3);
      }
    }
  }

  /** Spring pads: idle, then compress → flash → recoil when one fires. */
  private drawSprings(g: Phaser.GameObjects.Graphics): void {
    for (const sp of this.springs) {
      const w = sp.def.width ?? 40;
      const t = sp.firedAt < 0 ? 99 : (this.clock - sp.firedAt) * 30;
      const frame = t < 5 ? Math.min(5, Math.floor(t) + 1) : 0;
      if (sp.img) {
        const key = `art-spring-${frame}`;
        if (sp.img.texture.key !== key) sp.img.setTexture(key);
      } else {
        g.fillStyle(GOLD, 0.9);
        g.fillRect(sp.def.x, sp.def.y - 6, w, 6);
      }
    }
  }

  /**
   * Chime bats: flapping on their path, curled while falling, lying (a step)
   * while stunned, waking as they rise. Without the sheet, a brass disc.
   */
  private drawBats(sim: SimulationState, g: Phaser.GameObjects.Graphics): void {
    for (const b of sim.bats) {
      const img = this.batImgs.get(b.id);
      // On a chain it strains (fast wings), dozes dazed or dangles curled.
      const flap = Math.floor(this.clock * batFlapRate(b)) % 6;
      let frame = batChainFrame(b) ?? flap;
      // The feet sit about this far below the centre while flying.
      let footY = b.y + 16;
      if (b.mode === 'fall') frame = 8;
      else if (b.mode === 'lie') {
        frame = 6 + (Math.floor(this.clock * 2) % 2);
        footY = b.y + 10;
      } else if (b.mode === 'rise')
        frame = 9 + (Math.floor(this.clock * 8) % 3);
      if (img) {
        img.setVisible(b.mode !== 'gone');
        const key = `bat-f${frame}`;
        if (img.texture.key !== key && img.scene.textures.exists(key))
          img.setTexture(key);
        const shake = batShake(b, this.clock);
        img.setPosition(b.x + shake.x, footY + shake.y).setFlipX(b.facing < 0);
      } else if (b.mode !== 'gone') {
        g.fillStyle(0xb9b4cc, 1);
        g.fillCircle(b.x, b.y, 12);
      }
      drawBatOnChain(g, b, this.clock, this.batTrail.get(b.id));
      if (b.mode === 'lie' || b.mode === 'fall') {
        // A faint daze ring while it's down.
        g.lineStyle(2, 0x9fd8ff, 0.6);
        g.strokeCircle(b.x, b.y - 4, 18);
      }
      this.drawSwoop(g, b);
    }
  }

  /** Swooping bats: the wing-flare tell (a closing ring) and the dive streak. */
  private drawSwoop(
    g: Phaser.GameObjects.Graphics,
    b: SimulationState['bats'][number]
  ): void {
    const last = this.batTrail.get(b.id);
    this.batTrail.set(b.id, { x: b.x, y: b.y });
    if (b.mode === 'flare') {
      const f = Math.min(1, (b.swoopTicks ?? 0) / 12);
      g.lineStyle(3, CRIMSON, 0.5 + 0.5 * f);
      g.strokeCircle(b.x, b.y, 34 - 16 * f);
      g.lineStyle(2, AMBER, 0.9);
      g.lineBetween(b.x - 22, b.y - 18, b.x - 12, b.y - 10);
      g.lineBetween(b.x + 22, b.y - 18, b.x + 12, b.y - 10);
    } else if (b.mode === 'dive' && last) {
      g.lineStyle(4, CRIMSON, 0.35);
      g.lineBetween(
        last.x - (b.x - last.x) * 3,
        last.y - (b.y - last.y) * 3,
        b.x,
        b.y
      );
    }
  }

  /** Movers: the gear deck art where the engine has the deck, gears turning. */
  private drawMovers(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics
  ): void {
    const frame = Math.floor(this.clock * 10) % 6;
    for (const mv of this.movers) {
      const p = sim.movers[mv.def.id];
      if (!p) continue;
      this.drawMoverTrack(sim, g, mv.def);
      if (mv.img) {
        const key = `art-gear-${frame}`;
        if (mv.img.texture.key !== key) mv.img.setTexture(key);
        mv.img.setPosition(p.x + mv.def.width / 2, p.y);
      } else {
        g.fillStyle(0x5a4d73, 1);
        g.fillRect(p.x, p.y, mv.def.width, mv.def.height);
      }
      // The orbit's hub and its faint track.
      if (mv.def.mode === 'orbit' && mv.def.center) {
        g.lineStyle(1, GOLD, 0.18);
        g.strokeCircle(mv.def.center.x, mv.def.center.y, mv.def.radius ?? 0);
        g.fillStyle(0x8a7350, 0.8);
        g.fillCircle(mv.def.center.x, mv.def.center.y, 6);
      }
    }
  }

  /**
   * A path mover's gear track: a toothed rail along its path. A switch-driven
   * one has end stops and lights its rail (in its switch's colour) as far as
   * it has run, bright while the switch holds it out.
   */
  private drawMoverTrack(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    def: MoverDef
  ): void {
    const path = def.path ?? [];
    if (path.length < 2) return;
    const line = (pts: readonly { x: number; y: number }[]): void => {
      g.beginPath();
      g.moveTo(pts[0]!.x, pts[0]!.y);
      for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i]!.x, pts[i]!.y);
      g.strokePath();
    };
    g.lineStyle(6, 0x1c1530, 0.75);
    line(path);
    g.lineStyle(1.5, GOLD, 0.3);
    line(path);
    g.lineStyle(1, GOLD, 0.3);
    for (let i = 1; i < path.length; i += 1) {
      const a = path[i - 1]!;
      const b = path[i]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1) continue;
      const nx = (-(b.y - a.y) / len) * 4;
      const ny = ((b.x - a.x) / len) * 4;
      for (let d = 8; d < len; d += 16) {
        const x = a.x + ((b.x - a.x) * d) / len;
        const y = a.y + ((b.y - a.y) * d) / len;
        g.lineBetween(x - nx, y - ny, x + nx, y + ny);
      }
    }
    if (def.mode !== 'onSwitch') return;
    const sw = this.level.switches.find((s) => s.id === def.switchId);
    const color =
      sw?.color === 'cyan'
        ? 0x00f5d4
        : sw?.color === 'magenta'
          ? 0xff2a85
          : sw
            ? AMBER
            : GOLD;
    const on = Boolean(sim.activeSwitches[def.switchId ?? '']);
    const travel = sim.moverTravel?.[def.id]?.travel ?? 0;
    if (travel > 0) {
      g.lineStyle(2.5, color, on ? 0.9 : 0.45);
      line([...pathUpTo(path, travel)]);
    }
    const home = path[0]!;
    const end = path[path.length - 1]!;
    g.fillStyle(0x3b3352, 1);
    g.fillCircle(home.x, home.y, 5);
    g.fillCircle(end.x, end.y, 5);
    g.fillStyle(color, on ? 1 : 0.35);
    g.fillCircle(home.x, home.y, 3);
  }

  public destroy(): void {
    for (const img of this.miteImgs.values()) img.destroy();
    for (const sp of this.springs) sp.img?.destroy();
    for (const img of this.batImgs.values()) img.destroy();
    for (const img of this.beaconImgs.values()) img.destroy();
    for (const mv of this.movers) mv.img?.destroy();
    this.back.destroy();
    this.front.destroy();
    this.tallyLabel?.destroy();
    this.keyParts?.destroy();
    this.cageLifts?.destroy();
    this.prisms?.destroy();
    for (const lv of this.levers) lv.img?.destroy();
  }
}
