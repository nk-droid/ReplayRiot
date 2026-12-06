import * as Phaser from 'phaser';
import {
  CHAIN_CHARGE_TICKS,
  CHAIN_TIER_LENGTH,
  COUNTERWEIGHT_SIZE,
  chainEnds,
  chainLive,
  chainPlatforms,
  postKnot,
  postLocked,
  recallProgress,
  type ChainState,
} from '../../shared/chain';
import { arcNodeLive, nodeBodyRadius } from '../../shared/belfry';
import { liveAnchorRings } from '../../shared/anchorArrow';
import { driveGearRings } from '../../shared/driveGears';
import {
  enemyEscapeTicks,
  sentinelCollar,
  sentinelOffLane,
} from '../../shared/enemyChain';
import type { LevelDef } from '../../shared/levels';
import { pulleyRingPoint } from '../../shared/pulleys';
import {
  CRUSHER_WIDTH,
  conveyorSpeed,
  crusherSlamming,
  crusherTelegraph,
  type ConveyorDef,
} from '../../shared/machines';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';
import { IronRenderer } from './IronRenderer';

type ViewRect = { x: number; y: number; width: number; height: number };

/**
 * `assets/sprites/chain-atlas.png`: keyed cells of 160 px, art centred in
 * each cell (`w` × `h` px of it). Every sprite is drawn at no more than half
 * its source size (crisp at 1080p).
 */
const ATLAS = 'chain-atlas';
const CELL = {
  'link-slack': { frame: 0, w: 156, h: 98 },
  'link-charged': { frame: 1, w: 156, h: 81 },
  'link-echo': { frame: 2, w: 156, h: 67 },
  'link-rust': { frame: 3, w: 156, h: 71 },
  'link-broken': { frame: 4, w: 156, h: 73 },
  'hook-fly': { frame: 5, w: 156, h: 88 },
  'hook-attached': { frame: 6, w: 156, h: 92 },
  ring: { frame: 7, w: 68, h: 71 },
  post: { frame: 8, w: 65, h: 156 },
  bracket: { frame: 9, w: 103, h: 156 },
  brace: { frame: 10, w: 156, h: 106 },
  'iron-crate': { frame: 11, w: 145, h: 156 },
  weight: { frame: 12, w: 143, h: 156 },
  pulley: { frame: 13, w: 75, h: 70 },
  node: { frame: 14, w: 83, h: 156 },
  socket: { frame: 15, w: 149, h: 156 },
  cannon: { frame: 16, w: 156, h: 93 },
  'cannon-fire': { frame: 17, w: 156, h: 83 },
  bolt: { frame: 18, w: 156, h: 48 },
  'break-a': { frame: 19, w: 156, h: 100 },
  'break-b': { frame: 20, w: 156, h: 108 },
  'break-c': { frame: 21, w: 156, h: 122 },
  'link-taut': { frame: 22, w: 156, h: 81 },
  crusher: { frame: 23, w: 156, h: 141 },
  'crusher-glow': { frame: 24, w: 156, h: 142 },
  'crusher-slam': { frame: 25, w: 156, h: 118 },
  'belt-0': { frame: 26, w: 156, h: 85 },
  'belt-1': { frame: 27, w: 156, h: 85 },
  'belt-2': { frame: 28, w: 156, h: 85 },
  'belt-3': { frame: 29, w: 156, h: 85 },
} as const;
type CellKey = keyof typeof CELL;

/** Display scale so the cell's art is `width` world px wide. */
const scaleFor = (key: CellKey, width: number): number => width / CELL[key].w;

/**
 * Every crusher face is this wide (world px), whatever the crusher: a wider
 * crusher is a row of them, about one per 40 px of its width.
 */
const CRUSHER_FACE = 44;
/** How many faces a crusher of this width shows (they slam as one). */
const crusherFaces = (width: number): number =>
  Math.max(1, Math.round(width / 40));
/**
 * Where face k of a crusher's row is centred: spread so the outer faces
 * stand 2 px past its edges (neighbours overlap a little when they must).
 */
const crusherFaceX = (x: number, width: number, k: number): number => {
  const n = crusherFaces(width);
  return n === 1
    ? x + width / 2
    : x - 2 + CRUSHER_FACE / 2 + (k * (width + 4 - CRUSHER_FACE)) / (n - 1);
};

/**
 * The box a crusher's row of faces fills now (up, or slammed down), for
 * labels that must stay clear of it.
 */
export const crusherHeadBox = (
  def: NonNullable<LevelDef['crushers']>[number],
  sim: SimulationState
): { x: number; y: number; w: number; h: number } => {
  const w = def.width ?? CRUSHER_WIDTH;
  const stroke = sim.crusherStrokes?.[def.id];
  const down =
    crusherSlamming(def, sim.tick, stroke) && !sim.jammedCrushers?.[def.id];
  const bottom = down ? def.bottomY : def.topY;
  const h = CELL.crusher.h * scaleFor('crusher', CRUSHER_FACE);
  return { x: def.x - 2, y: bottom - h, w: w + 4, h };
};

const ORANGE = 0xff8a2a;
const RED = 0xff3048;
const CYAN = 0x38e0ff;
const AMBER = 0xffb02e;
const BRASS = 0xe3b85a;
const IRON_DARK = 0x2e2a44;
const IRON_MID = 0x4a4466;
/** Player links: 12 px long, every 9 px. */
const LINK_LEN = 12;
const LINK_PITCH = 9;
const HOOK_WIDTH = 18;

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

type Burst = { img: Phaser.GameObjects.Image; age: number };

/**
 * The Gaol Chain on screen: chains (slack sag, taut orange, red vibration,
 * cyan charge), hooks, rings, posts, brace plates, counterweights and their
 * pulleys and doors, arc nodes, sockets, cannons and bolts, length arcs,
 * reach glints, chew rings and break bursts. Presentation only: the engine
 * (`shared/chain.ts`) owns every rule.
 */
export class ChainRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly hasArt: boolean;
  private clock = 0;
  private links: Phaser.GameObjects.Image[] = [];
  private hooks: Phaser.GameObjects.Image[] = [];
  private props: Phaser.GameObjects.Image[] = [];
  private weights = new Map<string, Phaser.GameObjects.Image>();
  private pulleys: Phaser.GameObjects.Image[] = [];
  private ironCrates = new Map<string, Phaser.GameObjects.Image>();
  private bellWeights = new Set<string>();
  private cannons = new Map<
    string,
    { img: Phaser.GameObjects.Image; firedAt: number }
  >();
  private bolts: Phaser.GameObjects.Image[] = [];
  private bursts: Burst[] = [];
  private sparks: Spark[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private beltTiles: Phaser.GameObjects.Image[] = [];
  private beltOf: ConveyorDef[] = [];
  /** Each crusher's row of small faces, left to right. */
  private crusherImgs = new Map<string, Phaser.GameObjects.Image[]>();
  /** Each chain's angle last frame (a break burst lies along it). */
  private angles = new Map<number, number>();
  /** Chalk bind marks and block-plate crates: drawn once, gone with us. */
  private readonly marks: Phaser.GameObjects.GameObject[];
  /** Cannon tells, bolted crates and the two-pusher rule (`IronRenderer`). */
  private readonly iron: IronRenderer;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.back = scene.add.graphics().setDepth(12.5);
    this.front = scene.add.graphics().setDepth(17.5);
    this.iron = new IronRenderer(scene, level);
    this.marks = [
      ...drawBindMarks(scene, level),
      ...drawBlockPlates(scene, level),
    ];
    this.hasArt = scene.textures.exists(ATLAS);
    if (!this.hasArt) return;
    const prop = (
      key: CellKey,
      x: number,
      y: number,
      width: number,
      originY = 0.5,
      depth = 12
    ): Phaser.GameObjects.Image => {
      const img = scene.add
        .image(x, y, ATLAS, CELL[key].frame)
        .setScale(scaleFor(key, width))
        .setOrigin(0.5, 0.5 + ((originY - 0.5) * CELL[key].h) / 160)
        .setDepth(depth);
      this.props.push(img);
      return img;
    };
    for (const r of level.rings ?? []) prop('ring', r.x, r.y + 2, 18);
    for (const p of level.posts ?? []) {
      if (p.bracket) prop('bracket', p.x, p.y + 6, 20);
      else prop('post', p.x, p.y + 1, 13, 1);
    }
    for (const n of level.arcNodes ?? []) {
      prop('node', n.x, n.y + 10, n.r ? Math.max(12, 2 * n.r - 4) : 20);
      // Its lug: a brass ring on an insulated stub or drop-cable (safe).
      if (n.lug) prop('ring', n.lug.x, n.lug.y + 2, 12);
    }
    for (const s of level.sockets ?? []) prop('socket', s.x, s.y, 24);
    for (const c of level.cannons ?? []) {
      const img = prop('cannon', c.x - c.dir * 22, c.y, 48, 0.5, 13);
      img.setFlipX(c.dir < 0);
      this.cannons.set(c.id, { img, firedAt: -1000 });
    }
    for (const cw of level.counterweights ?? []) {
      const img = scene.add
        .image(cw.x, cw.rest, ATLAS, CELL.weight.frame)
        .setScale(scaleFor('weight', COUNTERWEIGHT_SIZE + 2))
        .setDepth(13);
      this.weights.set(cw.id, img);
      for (const p of cw.pulleys ?? []) {
        this.pulleys.push(
          scene.add
            .image(p.x, p.y, ATLAS, CELL.pulley.frame)
            .setScale(scaleFor('pulley', 24))
            .setDepth(12.8)
        );
      }
    }
    // Belts: one art tile per ~90 px, its top flush with the floor.
    for (const cv of level.conveyors ?? []) {
      const n = Math.max(1, Math.round(cv.width / 90));
      const tileW = cv.width / n;
      for (let i = 0; i < n; i += 1) {
        const img = scene.add
          .image(cv.x + tileW * (i + 0.5), cv.y, ATLAS, CELL['belt-0'].frame)
          .setDisplaySize(
            tileW + 2,
            ((tileW + 2) * CELL['belt-0'].h) / CELL['belt-0'].w
          )
          .setOrigin(0.5, 0.08)
          .setDepth(10.5);
        this.beltTiles.push(img);
        this.beltOf.push(cv);
      }
    }
    for (const def of level.crushers ?? []) {
      const faces = crusherFaces(def.width ?? CRUSHER_WIDTH);
      this.crusherImgs.set(
        def.id,
        Array.from({ length: faces }, () =>
          scene.add
            .image(def.x, def.topY, ATLAS, CELL.crusher.frame)
            .setDepth(19)
        )
      );
    }
    for (const c of level.crates) {
      if (!c.material || c.material === 'wood') continue;
      const img = scene.add
        .image(
          c.x + c.size / 2,
          c.y + c.size / 2,
          ATLAS,
          CELL['iron-crate'].frame
        )
        .setScale(scaleFor('iron-crate', c.size + 4))
        .setDepth(14.5);
      if (c.material === 'stone') img.setTint(0xb9b4cc);
      if (c.skin === 'bell-weight') {
        img.setTint(0xe3b85a);
        this.bellWeights.add(c.id);
      }
      this.ironCrates.set(c.id, img);
    }
  }

  /** Effects and sounds for this tick's engine events. */
  public onEvent(ev: string, sim: SimulationState): void {
    this.iron.onEvent(ev, sim);
    const parts = ev.split(':');
    const kind = parts[0];
    switch (kind) {
      case 'chain-fired':
      case 'bind-fired':
        soundManager.playArrowFire();
        break;
      case 'chain-bound': {
        // Both ends click shut (`bind.ts`).
        soundManager.playArrowStick();
        const c = sim.chain?.chains.find(
          (x) => x.bind && x.owner === Number(parts[1])
        );
        const ends = c ? chainEnds(sim, c) : null;
        if (ends) {
          this.burst(ends.holder.x, ends.holder.y, 6, AMBER, 70);
          this.burst(ends.target.x, ends.target.y, 6, AMBER, 70);
        }
        break;
      }
      case 'bind-missed':
        soundManager.playUiClick();
        break;
      case 'chain-hooked':
      case 'chain-tied': {
        soundManager.playArrowStick();
        const c = this.ownerChain(sim, Number(parts[1]));
        const ends = c ? chainEnds(sim, c) : null;
        if (ends) {
          const at = kind === 'chain-tied' ? ends.holder : ends.target;
          this.burst(at.x, at.y, 6, kind === 'chain-tied' ? AMBER : BRASS, 70);
        }
        break;
      }
      case 'chain-clank':
        soundManager.playArrowSnap();
        this.burst(Number(parts[2]), Number(parts[3]), 6, 0xfff1c9, 90);
        break;
      case 'chain-released':
      case 'chain-untied':
        soundManager.playUiClick();
        break;
      case 'chain-recalled': {
        // Quick-Release: the knot springs open and the chain zips home.
        soundManager.playUiClick();
        this.burst(Number(parts[3]), Number(parts[4]), 8, BRASS, 90);
        const o = Number(parts[1]);
        const a = o < 0 ? sim.player : sim.ghosts[o];
        if (a) this.burst(a.x + 14, a.y + 19, 6, AMBER, 60);
        break;
      }
      case 'chain-strain':
        soundManager.playClockTick();
        break;
      case 'chain-heavy': {
        const c = this.ownerChain(sim, Number(parts[1]));
        const ends = c ? chainEnds(sim, c) : null;
        if (ends)
          this.label('Too heavy', ends.target.x, ends.target.y - 24, ORANGE);
        break;
      }
      case 'chain-break': {
        soundManager.playRopeSnap();
        const id = Number(parts[1]);
        const x = Number(parts[2]);
        const y = Number(parts[3]);
        this.breakBurst(x, y, this.angles.get(id) ?? 0);
        const label =
          parts[4] === 'tension'
            ? 'Over-tension!'
            : parts[4] === 'chew'
              ? 'Chewed free!'
              : parts[4] === 'cut'
                ? 'Cut!'
                : '';
        if (label) this.label(label, x, y - 14, RED);
        break;
      }
      case 'chain-reforged':
        soundManager.playSwitchOn();
        break;
      case 'chain-charged':
        soundManager.playStunHit();
        break;
      case 'socket-on':
        soundManager.playPortalUnlock();
        break;
      case 'cannon-fired': {
        soundManager.playArrowFire();
        const c = this.cannons.get(parts[1] ?? '');
        if (c) c.firedAt = sim.tick;
        break;
      }
      case 'bolt-snap':
      case 'bolt-hit':
        this.burst(Number(parts[1]), Number(parts[2]), 10, 0xff4fd8, 110);
        break;
      case 'lash-cut':
        soundManager.playRopeSnap();
        break;
      case 'swing-launch':
        soundManager.playJump();
        break;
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
    const inView = (x: number, w = 0): boolean =>
      x + w > view.x - 60 && x < view.x + view.width + 60;
    this.drawBraces(sim, g, inView);
    this.drawTetherPlates(sim, g, inView);
    this.drawWeights(sim, g);
    this.drawSockets(sim, g);
    this.drawNodes(sim, g, inView);
    this.drawCannons(sim);
    this.drawBelts(sim);
    this.drawCrushers(sim, g);
    this.drawIronCrates(sim, f);
    this.drawReach(sim, f);
    this.drawPostLocks(sim, f);
    this.drawCollars(sim, f);
    this.drawChains(sim, f);
    this.drawSwingGuide(sim, f);
    this.drawRecallHolds(sim, f);
    this.drawBursts(dtSec);
    this.drawSparks(f, dtSec);
    this.iron.update(sim, dtSec, view);
  }

  private ownerChain(
    sim: SimulationState,
    owner: number
  ): ChainState | undefined {
    return sim.chain?.chains.find(
      (c) => c.owner === owner && c.phase !== 'retract'
    );
  }

  /**
   * Tether plates (`feralTether.ts`): a brass collar on a short chain over
   * the plate, lit red while a restrained beast holds it.
   */
  private drawTetherPlates(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w?: number) => boolean
  ): void {
    for (const sw of sim.level.switches) {
      if (!sw.tetherPlate || !inView(sw.x, sw.width)) continue;
      const on = Boolean(sim.activeSwitches[sw.id]);
      const cx = sw.x + sw.width / 2;
      const y = sw.y - 30;
      g.lineStyle(1.5, IRON_MID, 0.8);
      for (let i = 0; i < 3; i += 1) {
        g.strokeEllipse(cx - 12 + i * 8, y + 10, 7, 4);
      }
      g.lineStyle(2.5, on ? RED : BRASS, on ? 0.95 : 0.6);
      g.strokeCircle(cx + 14, y + 4, 6);
      g.fillStyle(on ? RED : BRASS, on ? 0.9 : 0.5);
      g.fillCircle(cx + 14, y - 3, 2);
    }
  }

  /** Riveted iron floor plates; lit amber while someone stands braced. */
  private drawBraces(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w?: number) => boolean
  ): void {
    const actors = [sim.player, ...sim.ghosts].filter((a) => a.alive);
    for (const b of this.level.braces ?? []) {
      if (!inView(b.x, b.width)) continue;
      const on = actors.some(
        (a) =>
          a.onGround &&
          Math.abs(a.y + 38 - b.y) <= 2 &&
          a.x + 14 >= b.x - 2 &&
          a.x + 14 <= b.x + b.width + 2
      );
      g.fillStyle(IRON_DARK, 1);
      g.fillRect(b.x, b.y - 3, b.width, 7);
      g.fillStyle(IRON_MID, 1);
      g.fillRect(b.x + 1, b.y - 3, b.width - 2, 2);
      g.lineStyle(1, on ? AMBER : 0x7c76a0, on ? 0.95 : 0.7);
      g.strokeRect(b.x, b.y - 3, b.width, 7);
      for (let x = b.x + 5; x < b.x + b.width - 2; x += 10) {
        g.fillStyle(on ? AMBER : BRASS, 1);
        g.fillCircle(x, b.y, 1.4);
      }
    }
  }

  /** Counterweights, their rust chains over the pulleys, lashings and doors. */
  private drawWeights(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics
  ): void {
    const plats = chainPlatforms(sim);
    for (const cw of this.level.counterweights ?? []) {
      const st = sim.chain?.weights[cw.id];
      if (!st) continue;
      const half = COUNTERWEIGHT_SIZE / 2;
      // A spring-drum weight hangs free (`springDrums.ts`).
      const wx = st.x ?? cw.x;
      this.weights.get(cw.id)?.setPosition(wx, st.y);
      // Its environmental chain: up over each pulley, down to the door.
      const path = [{ x: wx, y: st.y - half }, ...(cw.pulleys ?? [])];
      const door = plats.find((p) => p.id === cw.lifts?.[0]?.id);
      if (door && path.length > 1) {
        path.push({ x: door.x + door.width / 2, y: door.y });
      }
      for (let i = 1; i < path.length; i += 1) {
        this.rustLine(g, path[i - 1]!, path[i]!);
      }
      if (cw.return === 'springDrum') this.drawSpringDrum(sim, cw, g);
      if (st.lashed && cw.lash) {
        const [a, b] = cw.lash.rope;
        g.lineStyle(3, 0xb88a4a, 1);
        g.lineBetween(a.x, a.y, b.x, b.y);
        g.lineStyle(1, 0xe8c48a, 0.8);
        g.lineBetween(a.x - 1, a.y, b.x - 1, b.y);
      }
      for (const lift of cw.lifts ?? []) {
        const p = plats.find((x) => x.id === lift.id);
        if (!p) continue;
        g.fillStyle(0x221a33, 1);
        g.fillRect(p.x, p.y, p.width, p.height);
        g.lineStyle(2, 0x4a3f63, 1);
        for (let y = p.y + 10; y < p.y + p.height; y += 14) {
          g.lineBetween(p.x + 2, y, p.x + p.width - 2, y);
        }
        for (let x = p.x + 8; x < p.x + p.width; x += 12) {
          g.lineBetween(x, p.y + 2, x, p.y + p.height - 2);
        }
        g.lineStyle(2, 0x7c76a0, 1);
        g.strokeRect(p.x, p.y, p.width, p.height);
      }
    }
  }

  /**
   * A spring drum (stage 133): an iron drum at the gantry's last wheel with
   * a brass spring that turns as chain pays out, and a faint outline where
   * the drum winds the weight home.
   */
  private drawSpringDrum(
    sim: SimulationState,
    cw: NonNullable<LevelDef['counterweights']>[number],
    g: Phaser.GameObjects.Graphics
  ): void {
    const st = sim.chain?.weights[cw.id];
    if (!st) return;
    const half = COUNTERWEIGHT_SIZE / 2;
    const drum = cw.pulleys?.[cw.pulleys.length - 1] ?? {
      x: cw.x,
      y: cw.rest - half - 30,
    };
    const out = Math.hypot((st.x ?? cw.x) - cw.x, st.y - cw.rest);
    if (out > 1) {
      g.lineStyle(1.5, 0xa8653f, 0.35);
      g.strokeRect(cw.x - half, cw.rest - half, half * 2, half * 2);
    }
    g.fillStyle(0x2a2533, 1);
    g.fillCircle(drum.x, drum.y, 15);
    g.lineStyle(2.5, 0x6b6478, 1);
    g.strokeCircle(drum.x, drum.y, 15);
    // The spring: a spiral turned by the chain paid out.
    const turn = out / 15;
    g.lineStyle(1.5, BRASS, 0.95);
    g.beginPath();
    for (let i = 0; i <= 24; i += 1) {
      const a = turn + (i / 24) * Math.PI * 4;
      const r = 2 + (i / 24) * 10;
      const px = drum.x + Math.cos(a) * r;
      const py = drum.y + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.strokePath();
    g.fillStyle(BRASS, 1);
    g.fillCircle(drum.x, drum.y, 2.5);
  }

  /** A dull rust-iron chain line (scenery; not the player's chain). */
  private rustLine(
    g: Phaser.GameObjects.Graphics,
    a: { x: number; y: number },
    b: { x: number; y: number }
  ): void {
    g.lineStyle(4, 0x4a2e2a, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(2, 0xa8653f, 0.9);
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.floor(len / 10));
    for (let i = 0; i < n; i += 2) {
      const t0 = i / n;
      const t1 = Math.min(1, (i + 1) / n);
      g.lineBetween(
        a.x + (b.x - a.x) * t0,
        a.y + (b.y - a.y) * t0,
        a.x + (b.x - a.x) * t1,
        a.y + (b.y - a.y) * t1
      );
    }
  }

  /** Sockets glow cyan while powered; a draining ring shows bolt charge left. */
  private drawSockets(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics
  ): void {
    for (const s of this.level.sockets ?? []) {
      const on = Boolean(sim.chain?.powered[s.id]);
      if (!on) continue;
      const flick = 0.85 + 0.15 * Math.sin(this.clock * 40);
      g.fillStyle(CYAN, 0.22 * flick);
      g.fillCircle(s.x, s.y, 18);
      g.lineStyle(2, 0xdff9ff, flick);
      g.strokeCircle(s.x, s.y, 14);
      // Charge left on the chain that feeds it (bolt-charged chains drain).
      let charge = 0;
      for (const c of sim.chain?.chains ?? []) {
        const ends = chainEnds(sim, c);
        if (!ends) continue;
        const near =
          Math.hypot(ends.holder.x - s.x, ends.holder.y - s.y) <= 26 ||
          Math.hypot(ends.target.x - s.x, ends.target.y - s.y) <= 26;
        if (near) charge = Math.max(charge, c.charged / CHAIN_CHARGE_TICKS);
      }
      if (charge > 0) {
        g.lineStyle(3, CYAN, 0.95);
        g.beginPath();
        g.arc(s.x, s.y, 19, -Math.PI / 2, -Math.PI / 2 + charge * Math.PI * 2);
        g.strokePath();
      }
    }
  }

  /** Live arc nodes crackle (lethal to touch); a dead one is dark. */
  private drawNodes(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics,
    inView: (x: number, w?: number) => boolean
  ): void {
    for (const n of this.level.arcNodes ?? []) {
      if (!inView(n.x)) continue;
      // The insulated cable down to its lug (safe to touch).
      if (n.lug) {
        g.lineStyle(3, IRON_DARK, 1);
        g.lineBetween(n.x, n.y, n.lug.x, n.lug.y);
      }
      // Daily 52: a node cut by a socket or plate (`cutBySwitchIds`) is dark.
      const live = arcNodeLive(sim, n.id);
      if (!live) continue;
      const r = nodeBodyRadius(n);
      g.fillStyle(CYAN, 0.18 + 0.08 * Math.sin(this.clock * 12));
      g.fillCircle(n.x, n.y, r);
      // The lethal rim.
      g.lineStyle(1.5, RED, 0.75);
      g.strokeCircle(n.x, n.y, r);
      g.lineStyle(1.5, 0xdff9ff, 0.9);
      for (let k = 0; k < 3; k += 1) {
        const a = this.clock * 7 + k * 2.1;
        let px = n.x;
        let py = n.y;
        for (let s = 1; s <= 3; s += 1) {
          const nx = n.x + Math.cos(a + s * 0.6) * (r / 16) * 6 * s;
          const ny = n.y + Math.sin(a * 1.3 + s) * (r / 16) * 6 * s;
          g.lineBetween(px, py, nx, ny);
          px = nx;
          py = ny;
        }
      }
    }
  }

  /** Belts: tiles of the conveyor art, chevrons running (flipped for west). */
  private drawBelts(sim: SimulationState): void {
    const frame = (Math.floor(sim.tick / 4) % 4) as 0 | 1 | 2 | 3;
    const key = `belt-${frame}` as CellKey;
    for (const [i, img] of this.beltTiles.entries()) {
      const cv = this.beltOf[i];
      if (!cv) continue;
      img.setFrame(CELL[key].frame);
      // A switch-driven belt runs back while its circuit is off.
      img.setFlipX(conveyorSpeed(cv, sim.activeSwitches) < 0);
    }
  }

  /**
   * Crushers: a row of small faces, each on its own rod (up, glowing before
   * a slam, or down); a wide crusher shows several faces that move as one,
   * never one giant face. While down, a faint trail fills the rest of the
   * lethal column above the faces.
   */
  private drawCrushers(
    sim: SimulationState,
    g: Phaser.GameObjects.Graphics
  ): void {
    for (const def of this.level.crushers ?? []) {
      const imgs = this.crusherImgs.get(def.id) ?? [];
      const w = def.width ?? CRUSHER_WIDTH;
      const faces = Math.max(1, imgs.length);
      const faceX = (k: number): number => crusherFaceX(def.x, w, k);
      // A drop-hammer reads its current stroke (it has no cycle).
      const stroke = sim.crusherStrokes?.[def.id];
      const down =
        crusherSlamming(def, sim.tick, stroke) && !sim.jammedCrushers?.[def.id];
      const glow = crusherTelegraph(def, sim.tick, stroke);
      const bottom = down ? def.bottomY : def.topY;
      const key: CellKey = down
        ? 'crusher-slam'
        : glow
          ? 'crusher-glow'
          : 'crusher';
      const scale = scaleFor(key, CRUSHER_FACE);
      const headH = CELL[key].h * scale;
      if (glow) {
        g.fillStyle(RED, 0.12 + 0.1 * Math.sin(this.clock * 20));
        g.fillRect(def.x - 2, def.topY, w + 4, def.bottomY - def.topY);
      }
      if (down && bottom - headH > def.topY + 4) {
        // The slam's trail over the rest of the column it fills.
        g.fillStyle(0xd8cfee, 0.08);
        g.fillRect(def.x, def.topY, w, bottom - headH - def.topY);
        g.fillStyle(0xd8cfee, 0.16);
        for (let k = 0; k <= faces; k += 1) {
          // Its edges, and the seams between faces.
          const sx =
            k === 0
              ? def.x
              : k === faces
                ? def.x + w
                : (faceX(k - 1) + faceX(k)) / 2;
          g.fillRect(sx - 1, def.topY, 2, bottom - headH - def.topY);
        }
      }
      for (let k = 0; k < faces; k += 1) {
        const cx = faceX(k);
        // The rod from the ceiling to the face.
        g.fillStyle(0x2a2238, 1);
        g.fillRect(cx - 5, 0, 10, bottom - headH + 4);
        g.fillStyle(0x4a4466, 1);
        g.fillRect(cx - 2, 0, 3, bottom - headH + 4);
        imgs[k]
          ?.setFrame(CELL[key].frame)
          .setScale(scale)
          .setPosition(cx, bottom - headH / 2);
      }
    }
  }

  private drawCannons(sim: SimulationState): void {
    for (const def of this.level.cannons ?? []) {
      const c = this.cannons.get(def.id);
      if (!c) continue;
      const firing = sim.tick - c.firedAt < 8;
      const key: CellKey = firing ? 'cannon-fire' : 'cannon';
      c.img.setFrame(CELL[key].frame).setScale(scaleFor(key, 48));
    }
    const bolts = sim.chain?.bolts ?? [];
    while (this.bolts.length < bolts.length) {
      this.bolts.push(
        this.scene.add
          .image(0, 0, ATLAS, CELL.bolt.frame)
          .setScale(scaleFor('bolt', 30))
          .setDepth(17)
      );
    }
    this.bolts.forEach((img, i) => {
      const b = bolts[i];
      img.setVisible(Boolean(b));
      if (!b) return;
      // The art's head is on its right.
      img.setFlipX(b.vx < 0);
      img.setPosition(b.x - Math.sign(b.vx) * 12, b.y);
    });
  }

  private drawIronCrates(
    sim: SimulationState,
    f: Phaser.GameObjects.Graphics
  ): void {
    for (const [id, img] of this.ironCrates) {
      const c = sim.crates.find((x) => x.id === id);
      if (!c) continue;
      const cx = c.x + c.size / 2;
      const cy = c.y + c.size / 2;
      img.setPosition(cx, cy);
      if (this.bellWeights.has(id)) {
        // Cast bronze bell dome & bottom clapper bead overlay.
        f.lineStyle(2, BRASS, 0.95);
        f.strokeCircle(cx, c.y + 5, 4);
        f.lineStyle(1.5, 0xfff1c4, 0.7);
        f.beginPath();
        f.arc(cx, c.y + c.size - 8, c.size * 0.28, Math.PI, 0, false);
        f.strokePath();
        f.fillStyle(AMBER, 1);
        f.fillCircle(cx, c.y + c.size - 5, 3);
      }
    }
  }

  /** Swing pump prompt & cap flash when the live player is swinging on a chain. */
  /** Quick-Release: an amber ring closes round the hand as the hold builds. */
  private drawRecallHolds(
    sim: SimulationState,
    f: Phaser.GameObjects.Graphics
  ): void {
    if (!sim.chain?.kit.quickRelease) return;
    for (const a of [sim.player, ...sim.ghosts]) {
      const p = a.alive ? recallProgress(sim, a) : null;
      if (p === null || p <= 0) continue;
      f.lineStyle(2.5, AMBER, 0.9);
      f.beginPath();
      f.arc(
        a.x + 14,
        a.y + 19,
        16,
        -Math.PI / 2,
        -Math.PI / 2 + p * Math.PI * 2
      );
      f.strokePath();
    }
  }

  private drawSwingGuide(
    sim: SimulationState,
    f: Phaser.GameObjects.Graphics
  ): void {
    const owner = sim.chain?.owners?.[0];
    const sw = owner?.swing;
    if (!owner || !sw || sw.still || !sim.player.alive) return;
    const ch = sim.chain?.chains.find(
      (c) => c.id === owner.chainId && c.phase === 'attached'
    );
    const ends = ch ? chainEnds(sim, ch) : null;
    if (!ends) return;
    const { holder, target } = ends;
    const px = holder.x;
    const py = holder.y;
    const dir = sw.omega >= 0 ? 1 : -1;
    const nearRelease = Math.abs(sw.sin) >= 0.45 && sw.sin * dir > 0;
    const pulse = 0.55 + 0.45 * Math.sin(this.clock * 16);
    if (nearRelease) {
      f.lineStyle(3, AMBER, pulse);
      f.strokeCircle(px, py, 20);
      f.fillStyle(AMBER, 0.25 * pulse);
      f.fillCircle(px, py, 16);
    } else {
      f.lineStyle(2, CYAN, 0.75);
      const ax = px + dir * 22;
      const ay = py - 8;
      f.lineBetween(px + dir * 10, ay, ax, ay);
      f.fillStyle(CYAN, 0.9);
      f.fillTriangle(
        ax + dir * 6,
        ay,
        ax - dir * 1,
        ay - 4,
        ax - dir * 1,
        ay + 4
      );
    }
    f.lineStyle(1.5, nearRelease ? AMBER : CYAN, 0.28);
    f.beginPath();
    f.arc(target.x, target.y, ch?.length ?? 80, Math.PI * 0.28, Math.PI * 0.72);
    f.strokePath();
  }

  /**
   * Daily 80: a post lock. A padlock hangs on the knot: shut and red while
   * its lever is off (a tie slips), open and brass while it's on.
   */
  private drawPostLocks(
    sim: SimulationState,
    f: Phaser.GameObjects.Graphics
  ): void {
    for (const post of this.level.posts ?? []) {
      if (!post.lockedBy) continue;
      const k = postKnot(post);
      const shut = postLocked(sim, post);
      const x = k.x + 10;
      const y = k.y - 18;
      const col = shut ? 0xff4d5e : BRASS;
      f.lineStyle(2, col, 0.95);
      f.beginPath();
      f.arc(x, y - 1, 4, Math.PI, shut ? 0 : -Math.PI * 0.25);
      f.strokePath();
      f.fillStyle(col, 0.95);
      f.fillRect(x - 5, y, 10, 8);
      f.fillStyle(0x1c1640, 0.9);
      f.fillRect(x - 1, y + 2, 2, 4);
    }
  }

  /** Hookables within reach of the live runner pulse a cyan glint. */
  private drawReach(
    sim: SimulationState,
    f: Phaser.GameObjects.Graphics
  ): void {
    const tier = this.level.chain?.tier;
    const p = sim.player;
    if (!tier || !p.alive) return;
    // Stage 37: no chain until it's forged and picked up.
    if (this.level.chain?.fromKey && !sim.keyCollected) return;
    const reach = CHAIN_TIER_LENGTH[tier] + 40;
    const hx = p.x + 14;
    const hy = p.y + 19;
    const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.clock * 6.3));
    const glint = (x: number, y: number, r: number): void => {
      if (Math.hypot(x - hx, y - hy) > reach) return;
      f.lineStyle(2, CYAN, 0.55 * pulse);
      f.strokeCircle(x, y, r);
    };
    for (const r of this.level.rings ?? []) glint(r.x, r.y, 12);
    // Anchor Arrow rings (`AnchorRenderer` draws them).
    for (const r of liveAnchorRings(sim)) glint(r.x, r.y, 12);
    for (const post of this.level.posts ?? []) {
      const k = postKnot(post);
      glint(k.x, k.y, 9);
    }
    for (const s of this.level.sockets ?? []) glint(s.x, s.y, 15);
    // Drive gears' rim rings ride the rim (`DriveGearRenderer` draws them).
    for (const r of driveGearRings(sim)) glint(r.x, r.y, 11);
    for (const cw of this.level.counterweights ?? []) {
      const st = sim.chain?.weights[cw.id];
      if (st) glint(st.x ?? cw.x, st.y, 12);
    }
  }

  /**
   * A sentinel's brass collar ring on its top spike (`enemyChain.ts`): it
   * glints cyan within your reach, and goes pale while the sentinel sleeps
   * (Light: one chain can reel it).
   */
  private drawCollars(
    sim: SimulationState,
    f: Phaser.GameObjects.Graphics
  ): void {
    const tier = this.level.chain?.tier;
    if (!tier) return;
    const p = sim.player;
    const reach = CHAIN_TIER_LENGTH[tier] + 40;
    const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(this.clock * 6.3));
    for (const sen of sim.sentinels) {
      if (sentinelOffLane(sen)) continue;
      const c = sentinelCollar(sen);
      const light = sen.stunTicks > 0;
      f.lineStyle(2.5, light ? 0xfff1c4 : BRASS, 0.95);
      f.strokeCircle(c.x, c.y + 1, 5);
      if (p.alive && Math.hypot(c.x - p.x - 14, c.y - p.y - 19) <= reach) {
        f.lineStyle(2, CYAN, 0.55 * pulse);
        f.strokeCircle(c.x, c.y + 1, 10);
      }
    }
    // Chime bats take a hook in flight (`BAT_CHAIN_API.md`): a brass collar
    // under the bell body, and the 18 px bite ring glints within reach.
    for (const b of sim.bats) {
      if (b.destroyed || b.mode === 'gone') continue;
      f.lineStyle(2, BRASS, 0.9);
      f.strokeCircle(b.x, b.y + 7, 3.5);
      if (p.alive && Math.hypot(b.x - p.x - 14, b.y - p.y - 19) <= reach) {
        f.lineStyle(1.5, CYAN, 0.35 * pulse);
        f.strokeCircle(b.x, b.y, 18);
      }
    }
  }

  private drawChains(
    sim: SimulationState,
    f: Phaser.GameObjects.Graphics
  ): void {
    let link = 0;
    let hook = 0;
    const takeLink = (): Phaser.GameObjects.Image => {
      let img = this.links[link];
      if (!img) {
        img = this.scene.add.image(0, 0, ATLAS, 0).setDepth(17);
        this.links.push(img);
      }
      link += 1;
      return img.setVisible(true);
    };
    const takeHook = (): Phaser.GameObjects.Image => {
      let img = this.hooks[hook];
      if (!img) {
        img = this.scene.add.image(0, 0, ATLAS, 0).setDepth(17.2);
        this.hooks.push(img);
      }
      hook += 1;
      return img.setVisible(true);
    };
    const showArc = Boolean(sim.chain?.kit.showArc);
    for (const c of sim.chain?.chains ?? []) {
      const ends = chainEnds(sim, c);
      if (!ends) continue;
      const { holder: a, target: b } = ends;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      this.angles.set(c.id, ang);
      const held = c.phase === 'attached' || c.phase === 'tied';
      const live = held && chainLive(sim, c);
      const over = held && c.tension === 'over';
      const taut = held && c.tension === 'taut';
      // Over-tension: links vibrate ±1.5 px across the chain.
      const jitter = over ? ((Math.floor(sim.tick / 2) % 2) * 2 - 1) * 1.5 : 0;
      // Slack chains sag (visual only).
      const sag =
        held && !taut && !over
          ? Math.min(
              60,
              Math.sqrt(Math.max(0, c.length * c.length - d * d)) / 2
            )
          : 0;
      // Tension colours are universal; echoes' slack chains glow violet.
      const key: CellKey = live
        ? 'link-charged'
        : taut || over
          ? 'link-taut'
          : c.owner >= 0 && !c.bind
            ? 'link-echo'
            : 'link-slack';
      const tint = over ? RED : 0xffffff;
      const n = Math.max(1, Math.floor(d / LINK_PITCH));
      const nx = -dy / (d || 1);
      const ny = dx / (d || 1);
      for (let i = 0; i <= n; i += 1) {
        const t = n === 0 ? 0 : i / n;
        const s = 4 * sag * t * (1 - t);
        const x = a.x + dx * t + jitter * nx;
        const y = a.y + dy * t + jitter * ny + s;
        const slope =
          sag > 0 ? Math.atan2(dy + sag * 4 * (1 - 2 * t), dx) : ang;
        const img = takeLink();
        img.setFrame(CELL[key].frame);
        img.setScale(scaleFor(key, LINK_LEN));
        img.setScale(img.scaleX, img.scaleY * (i % 2 === 0 ? 1 : 0.5));
        img.setRotation(slope);
        img.setPosition(x, y);
        if (tint === 0xffffff) img.clearTint();
        else img.setTint(tint);
      }
      // The hook: flying, coming back, or closed on what it bit.
      const h = takeHook();
      const flying = c.phase === 'flying' || c.phase === 'retract';
      const hk: CellKey = flying ? 'hook-fly' : 'hook-attached';
      h.setFrame(CELL[hk].frame);
      h.setScale(scaleFor(hk, HOOK_WIDTH));
      h.setRotation(c.phase === 'retract' ? ang + Math.PI : ang);
      h.setPosition(b.x, b.y);
      // Over a pulley wheel the hook hangs on the load's ring (`pulleys.ts`).
      const ring =
        !flying && c.target?.kind === 'pulley'
          ? pulleyRingPoint(sim, c.target.id)
          : null;
      if (ring) h.setPosition(ring.x, ring.y).setRotation(Math.PI / 2);
      if (c.phase === 'tied') h.setTint(AMBER);
      else if (live) h.setTint(0xdff9ff);
      else h.clearTint();
      // A bind (`bind.ts`): a hook on each end, a brass clasp mid-link.
      if (c.bind) {
        const h2 = takeHook();
        h2.setFrame(CELL['hook-attached'].frame);
        h2.setScale(scaleFor('hook-attached', HOOK_WIDTH));
        h2.setRotation(ang + Math.PI).setPosition(a.x, a.y);
        h2.setTint(AMBER);
        drawBindClasp(f, a.x + dx / 2, a.y + dy / 2 + sag, ang, over);
      }
      // A knot at its tie point.
      if (c.tie) {
        f.fillStyle(AMBER, 0.9);
        f.fillCircle(c.tie.x, c.tie.y, 3);
      }
      if (live) {
        f.lineStyle(3, CYAN, 0.25 + 0.15 * Math.sin(this.clock * 30));
        f.lineBetween(a.x, a.y, b.x, b.y);
      }
      // The length arc around the holder end (always in the Rift).
      if (held && (taut || over || (showArc && c.phase === 'attached'))) {
        const span = Math.min(0.7, 70 / Math.max(24, c.length));
        f.fillStyle(BRASS, 0.6);
        for (let k = -8; k <= 8; k += 1) {
          const t = ang + (k * span) / 8;
          f.fillCircle(
            a.x + Math.cos(t) * c.length,
            a.y + Math.sin(t) * c.length,
            1.2
          );
        }
      }
      // A tethered enemy's escape ring: time left before it works free
      // (mites chew 6 s, sentinels spin 5 s: `enemyChain.ts`).
      const free =
        c.phase === 'tied' && c.target
          ? enemyEscapeTicks(sim, c.target)
          : Infinity;
      if (free !== Infinity) {
        const left = Math.max(0, 1 - c.chewTicks / free);
        const big = c.target?.kind === 'sentinel';
        // A feral's wrench ring sits at its neck, faint until it strains.
        const neck = c.target?.kind === 'echo';
        f.lineStyle(2.5, RED, neck && c.chewTicks === 0 ? 0.35 : 0.9);
        f.beginPath();
        f.arc(
          b.x,
          big ? b.y + 26 : neck ? b.y - 12 : b.y - 4,
          big ? 32 : neck ? 12 : 16,
          -Math.PI / 2,
          -Math.PI / 2 + left * Math.PI * 2
        );
        f.strokePath();
      }
    }
    for (let i = link; i < this.links.length; i += 1)
      this.links[i]!.setVisible(false);
    for (let i = hook; i < this.hooks.length; i += 1)
      this.hooks[i]!.setVisible(false);
  }

  /** The snap: a burst of links flying apart along the chain. */
  private breakBurst(x: number, y: number, angle: number): void {
    if (this.hasArt) {
      const img = this.scene.add
        .image(x, y, ATLAS, CELL['break-a'].frame)
        .setScale(scaleFor('break-a', 64))
        .setRotation(angle)
        .setDepth(18);
      this.bursts.push({ img, age: 0 });
    }
    this.burst(x, y, 14, ORANGE, 150);
  }

  private drawBursts(dtSec: number): void {
    const frames: CellKey[] = ['break-a', 'break-b', 'break-c'];
    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const b = this.bursts[i]!;
      b.age += dtSec;
      const k = Math.floor(b.age / 0.05);
      if (k >= frames.length) {
        b.img.destroy();
        this.bursts.splice(i, 1);
        continue;
      }
      const key = frames[k]!;
      b.img.setFrame(CELL[key].frame).setScale(scaleFor(key, 64));
    }
  }

  private label(text: string, x: number, y: number, color: number): void {
    // One tag at a time per word nearby: a repeat (a chain straining again
    // as its crate shifts) while the last still shows would overlap it.
    if (
      this.labels.some(
        (l) =>
          l.text === text &&
          Math.abs(l.x - x) < l.width + 8 &&
          Math.abs(l.y - y) < 40
      )
    ) {
      return;
    }
    const t = this.scene.add
      .text(x, y, text, {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '11px',
        fontStyle: '900',
        color: '#0b0719',
        backgroundColor: `#${color.toString(16).padStart(6, '0')}`,
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5, 1)
      .setDepth(42)
      .setResolution(2);
    this.labels.push(t);
    this.scene.tweens.add({
      targets: t,
      y: y - 24,
      alpha: 0,
      delay: 600,
      duration: 450,
      onComplete: () => {
        this.labels = this.labels.filter((l) => l !== t);
        t.destroy();
      },
    });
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
      s.vy += 300 * dtSec;
      f.fillStyle(s.color, 0.9 * (1 - s.age / s.life));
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
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 40,
        age: 0,
        life: 0.35 + Math.random() * 0.25,
        size: 1.5 + Math.random(),
        color,
      });
    }
  }

  public destroy(): void {
    this.back.destroy();
    this.front.destroy();
    this.iron.destroy();
    for (const img of [
      ...this.links,
      ...this.hooks,
      ...this.props,
      ...this.pulleys,
      ...this.bolts,
      ...this.weights.values(),
      ...this.ironCrates.values(),
    ]) {
      img.destroy();
    }
    for (const b of this.bursts) b.img.destroy();
    for (const img of this.beltTiles) img.destroy();
    for (const imgs of this.crusherImgs.values()) {
      for (const img of imgs) img.destroy();
    }
    for (const l of this.labels) l.destroy();
    for (const m of this.marks) m.destroy();
    this.cannons.clear();
  }
}

/**
 * A bind's brass clasp (`bind.ts`): a small rhombus across the link at its
 * midpoint, red while the link is strained.
 */
const drawBindClasp = (
  f: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  ang: number,
  over: boolean
): void => {
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  const pts = [
    new Phaser.Math.Vector2(x + ux * 6, y + uy * 6),
    new Phaser.Math.Vector2(x - uy * 4, y + ux * 4),
    new Phaser.Math.Vector2(x - ux * 6, y - uy * 6),
    new Phaser.Math.Vector2(x + uy * 4, y - ux * 4),
  ];
  f.fillStyle(over ? RED : BRASS, 1);
  f.fillPoints(pts, true);
  f.lineStyle(1.5, 0x3a2410, 0.9);
  f.strokePoints(pts, true);
  f.fillStyle(0x3a2410, 0.9);
  f.fillCircle(x, y, 1.5);
};

/**
 * Chalk hook-from marks (`LevelDef.bindMarks`): a pale tick on the floor, a
 * small chevron above it and its note. Drawn once; they never change. Returns
 * what it added, for the renderer to destroy.
 */
const drawBindMarks = (
  scene: Phaser.Scene,
  level: LevelDef
): Phaser.GameObjects.GameObject[] => {
  const marks = level.bindMarks ?? [];
  if (marks.length === 0) return [];
  const g = scene.add.graphics().setDepth(11.5);
  const added: Phaser.GameObjects.GameObject[] = [g];
  for (const m of marks) {
    g.lineStyle(2, 0xf4f1e8, 0.8);
    g.lineBetween(m.x, m.y - 1, m.x, m.y + 7);
    g.lineBetween(m.x - 6, m.y + 3, m.x + 6, m.y + 3);
    g.lineStyle(1.5, 0xf4f1e8, 0.55);
    g.lineBetween(m.x - 4, m.y - 12, m.x, m.y - 7);
    g.lineBetween(m.x + 4, m.y - 12, m.x, m.y - 7);
    if (m.label) {
      const t = scene.add
        .text(m.x, m.y + 9, m.label, {
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: '9px',
          fontStyle: '800',
          color: '#f4f1e8',
        })
        .setOrigin(0.5, 0)
        .setAlpha(0.75)
        .setDepth(11.5)
        .setResolution(2);
      added.push(t);
    }
  }
  return added;
};

/**
 * Block plates (`SwitchDef.blocksOnly`): a small crate glyph etched in the
 * plate, so it reads as "a block, not a body". Drawn once; returns what it
 * added, for the renderer to destroy.
 */
const drawBlockPlates = (
  scene: Phaser.Scene,
  level: LevelDef
): Phaser.GameObjects.GameObject[] => {
  const plates = level.switches.filter((sw) => sw.blocksOnly);
  if (plates.length === 0) return [];
  const g = scene.add.graphics().setDepth(11.6);
  for (const sw of plates) {
    const cx = sw.x + sw.width / 2;
    const top = sw.y - 15;
    g.lineStyle(1.5, 0xf4f1e8, 0.7);
    g.strokeRect(cx - 6, top, 12, 10);
    g.lineBetween(cx - 6, top, cx + 6, top + 10);
    g.lineBetween(cx + 6, top, cx - 6, top + 10);
  }
  return [g];
};
