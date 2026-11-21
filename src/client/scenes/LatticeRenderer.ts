import * as Phaser from 'phaser';
import type { LevelDef, MoverDef, PlatformDef } from '../../shared/levels';
import {
  arrowOnlyMover,
  latticeOpen,
  type LatticeDef,
} from '../../shared/lattices';
import { isPlatformSolid, type SimulationState } from '../../shared/simulation';

type ViewRect = { x: number; y: number; width: number; height: number };

const BRASS = 0xc9a24a;
const BRASS_DARK = 0x6b5426;
const MOON = 0x07060c;
const CORONA = 0xe9e4ff;
const GOLD = 0xffd166;
const SLIT_DARK = 0x05030a;

/** How far ahead (ticks) the floor line starts to warm before a gap. */
const PREVIEW_TICKS = 24;

type Hub = { x: number; y: number; radius: number; discs: MoverDef[] };

/**
 * Moon lattices and arrow slits (`shared/lattices.ts`), code-drawn: per
 * lattice a brass hub with a faint orbit ring, thin brass arms out to each
 * moon disc (black with a pale corona rim), and its window line, a thin
 * gold line on the floor under the firing stand that warms as the gap
 * nears and burns bright while a shot loosed now would thread the moons.
 * A closed gate's slit is a dark gap with brass lips. Presentation only.
 */
export class LatticeRenderer {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly front: Phaser.GameObjects.Graphics;
  private readonly hubs: Hub[] = [];
  private readonly lines: LatticeDef[];
  private readonly slits: PlatformDef[];
  private readonly level: LevelDef;
  private clock = 0;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return (
      (level.movers ?? []).some(arrowOnlyMover) ||
      (level.lattices?.length ?? 0) > 0 ||
      level.platforms.some((p) => p.slit)
    );
  }

  constructor(scene: Phaser.Scene, level: LevelDef) {
    this.level = level;
    this.lines = level.lattices ?? [];
    this.slits = level.platforms.filter((p) => p.slit);
    const byHub = new Map<string, Hub>();
    for (const m of level.movers ?? []) {
      if (!arrowOnlyMover(m)) continue;
      const c = m.center ?? { x: 0, y: 0 };
      const key = m.lattice ?? `${c.x},${c.y}`;
      const hub = byHub.get(key) ?? {
        x: c.x,
        y: c.y,
        radius: m.radius ?? 0,
        discs: [],
      };
      hub.discs.push(m);
      byHub.set(key, hub);
    }
    this.hubs = [...byHub.values()];
    this.back = scene.add.graphics().setDepth(9.6);
    this.front = scene.add.graphics().setDepth(25.5);
  }

  private readonly lookaheadCache = new Map<
    string,
    { tick: number; open: boolean; nextOpenTick: number | null }
  >();

  /** Sliding-window lookahead cache across arbitrary forward tick steps. */
  private lineWindowState(
    lineId: string,
    tick: number
  ): { open: boolean; soon: number } {
    const cached = this.lookaheadCache.get(lineId);
    if (cached && cached.tick === tick) {
      const soon =
        !cached.open && cached.nextOpenTick !== null
          ? 1 - (cached.nextOpenTick - tick) / (PREVIEW_TICKS + 1)
          : 0;
      return { open: cached.open, soon };
    }

    if (cached && tick > cached.tick) {
      if (cached.open) {
        if (latticeOpen(this.level, lineId, tick)) {
          cached.tick = tick;
          return { open: true, soon: 0 };
        }
      } else if (cached.nextOpenTick !== null) {
        if (tick < cached.nextOpenTick) {
          cached.tick = tick;
          return {
            open: false,
            soon: 1 - (cached.nextOpenTick - tick) / (PREVIEW_TICKS + 1),
          };
        }
        if (tick === cached.nextOpenTick) {
          cached.tick = tick;
          cached.open = true;
          return { open: true, soon: 0 };
        }
      } else if (tick <= cached.tick + PREVIEW_TICKS) {
        // `[tick .. cached.tick + PREVIEW_TICKS]` are already proven closed.
        let nextOpenTick: number | null = null;
        const startProbe = cached.tick + PREVIEW_TICKS + 1;
        const endProbe = tick + PREVIEW_TICKS;
        for (let probe = startProbe; probe <= endProbe; probe += 1) {
          if (latticeOpen(this.level, lineId, probe)) {
            nextOpenTick = probe;
            break;
          }
        }
        cached.tick = tick;
        cached.nextOpenTick = nextOpenTick;
        return {
          open: false,
          soon:
            nextOpenTick !== null
              ? 1 - (nextOpenTick - tick) / (PREVIEW_TICKS + 1)
              : 0,
        };
      }
    }

    const open = latticeOpen(this.level, lineId, tick);
    if (open) {
      this.lookaheadCache.set(lineId, { tick, open: true, nextOpenTick: tick });
      return { open: true, soon: 0 };
    }
    let nextOpenTick: number | null = null;
    for (let k = 1; k <= PREVIEW_TICKS; k += 1) {
      if (latticeOpen(this.level, lineId, tick + k)) {
        nextOpenTick = tick + k;
        break;
      }
    }
    this.lookaheadCache.set(lineId, { tick, open: false, nextOpenTick });
    return {
      open: false,
      soon:
        nextOpenTick !== null
          ? 1 - (nextOpenTick - tick) / (PREVIEW_TICKS + 1)
          : 0,
    };
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const { back, front } = this;
    back.clear();
    front.clear();
    const seen = (x: number, y: number, r: number): boolean =>
      x + r > view.x &&
      x - r < view.x + view.width &&
      y + r > view.y &&
      y - r < view.y + view.height;

    for (const hub of this.hubs) {
      if (!seen(hub.x, hub.y, hub.radius + 40)) continue;
      back.lineStyle(1, BRASS, 0.18);
      back.strokeCircle(hub.x, hub.y, hub.radius);
      for (const m of hub.discs) {
        const p = sim.movers[m.id];
        if (!p) continue;
        const cx = p.x + m.width / 2;
        const cy = p.y + m.height / 2;
        // Brass arm, then the moon with its corona.
        back.lineStyle(3, BRASS_DARK, 0.9);
        back.lineBetween(hub.x, hub.y, cx, cy);
        back.lineStyle(1.2, BRASS, 0.9);
        back.lineBetween(hub.x, hub.y, cx, cy);
        const r = Math.min(m.width, m.height) / 2;
        back.fillStyle(CORONA, 0.12);
        back.fillCircle(cx, cy, r + 4);
        back.fillStyle(MOON, 1);
        back.fillCircle(cx, cy, r);
        back.lineStyle(1.5, CORONA, 0.55);
        back.strokeCircle(cx, cy, r);
      }
      back.fillStyle(BRASS_DARK, 1);
      back.fillCircle(hub.x, hub.y, 9);
      back.fillStyle(BRASS, 1);
      back.fillCircle(hub.x, hub.y, 6);
      back.fillStyle(MOON, 1);
      back.fillCircle(hub.x, hub.y, 2);
    }

    // Window lines: a gold floor line under each stand.
    for (const line of this.lines) {
      const fx = line.from.x;
      const fy = line.from.y + 19;
      if (!seen(fx, fy, 60)) continue;
      const { open, soon } = this.lineWindowState(line.id, sim.tick);
      const glow = open
        ? 0.85 + 0.15 * Math.sin(this.clock * 18)
        : 0.12 + 0.45 * soon;
      if (open) {
        back.fillStyle(GOLD, 0.18);
        back.fillRect(fx - 24, fy - 5, 48, 5);
      }
      back.lineStyle(open ? 2.5 : 1.5, GOLD, glow);
      back.lineBetween(fx - 22, fy - 1, fx + 22, fy - 1);
      // A tick at the stand's centre, and a hint of the line's way up.
      back.lineStyle(1, GOLD, glow * 0.8);
      back.lineBetween(fx, fy - 1, fx, fy - 6);
      back.lineBetween(fx + 2, fy - 4, fx + 8, fy - 10);
    }

    // Slits in closed platforms: a dark gap with brass lips.
    for (const p of this.slits) {
      const slit = p.slit;
      if (!slit || !seen(p.x + p.width / 2, p.y + p.height / 2, 300)) continue;
      if (!isPlatformSolid(p, sim.activeSwitches)) continue;
      if ('x' in slit) {
        front.fillStyle(SLIT_DARK, 0.92);
        front.fillRect(slit.x, p.y, slit.w, p.height);
        front.lineStyle(2, BRASS, 0.9);
        front.lineBetween(slit.x, p.y, slit.x, p.y + p.height);
        front.lineBetween(slit.x + slit.w, p.y, slit.x + slit.w, p.y + p.height);
      } else {
        front.fillStyle(SLIT_DARK, 0.92);
        front.fillRect(p.x, slit.y, p.width, slit.h);
        front.lineStyle(2, BRASS, 0.9);
        front.lineBetween(p.x, slit.y, p.x + p.width, slit.y);
        front.lineBetween(p.x, slit.y + slit.h, p.x + p.width, slit.y + slit.h);
      }
    }
  }

  public destroy(): void {
    this.back.destroy();
    this.front.destroy();
  }
}
