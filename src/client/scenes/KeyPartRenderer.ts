import * as Phaser from 'phaser';
import type { LevelDef } from '../../shared/levels';
import { keyPartsNeeded, keyPartsTaken } from '../../shared/keyParts';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
};

const GOLD = 0xffd166;
const CYAN = 0x7fe7ff;
const BRASS = 0x9c7a3c;
const SOCKET = 0x231c36;

/**
 * Key parts (`keyParts.ts`, stage 85): a bobbing chrono-key shard per part
 * still in the world (riding its cage when attached), a burst when one is
 * taken, and a socket per required part over the exit door that fills as
 * parts are collected. Code-drawn; presentation only.
 */
export class KeyPartRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private sparks: Spark[] = [];
  private clock = 0;

  /** Whether a chamber needs this renderer. */
  public static wanted(level: LevelDef): boolean {
    return (level.keyParts?.length ?? 0) > 0;
  }

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef
  ) {
    this.g = scene.add.graphics().setDepth(18.5);
  }

  public onEvent(ev: string, sim: SimulationState): void {
    if (!ev.startsWith('key-part-collected:')) return;
    const id = ev.slice('key-part-collected:'.length);
    const part = sim.keyParts?.parts.find((p) => p.id === id);
    soundManager.playKeyPickup();
    if (!part) return;
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      const speed = 70 + (i % 4) * 25;
      this.sparks.push({
        x: part.x,
        y: part.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        age: 0,
        life: 0.55,
      });
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    const g = this.g;
    g.clear();
    const parts = sim.keyParts?.parts ?? [];
    parts.forEach((part, i) => {
      if (part.taken) return;
      if (part.x < view.x - 40 || part.x > view.x + view.width + 40) return;
      // A shard riding a crate (a cage) stays put on it; a loose one bobs.
      const bob = part.crateId ? 0 : Math.sin(this.clock * 3 + i) * 4;
      this.drawShard(g, part.x, part.y + bob, i);
    });
    this.drawSockets(g, sim);
    this.drawSparks(g, dtSec);
  }

  /** One third of a chrono-key: a brass-rimmed crystal with a key tooth. */
  private drawShard(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    index: number
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 4.2 + index);
    const tilt = [-0.35, 0, 0.35][index % 3] ?? 0;
    const pt = (dx: number, dy: number): Phaser.Math.Vector2 =>
      new Phaser.Math.Vector2(
        x + dx * Math.cos(tilt) - dy * Math.sin(tilt),
        y + dx * Math.sin(tilt) + dy * Math.cos(tilt)
      );
    g.fillStyle(CYAN, 0.16 + 0.14 * pulse);
    g.fillCircle(x, y, 17);
    const outline = [pt(0, -13), pt(7, -3), pt(4, 12), pt(-5, 10), pt(-7, -4)];
    g.fillStyle(BRASS, 1);
    g.fillPoints(outline, true);
    const core = [pt(0, -10), pt(5, -3), pt(2, 9), pt(-3, 7), pt(-5, -3)];
    g.fillStyle(GOLD, 1);
    g.fillPoints(core, true);
    // The key's tooth notch and a glint.
    const a = pt(4, 4);
    const b = pt(8, 4);
    const c = pt(8, 8);
    g.fillStyle(BRASS, 1);
    g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
    g.fillStyle(0xffffff, 0.85);
    const glint = pt(-1, -5);
    g.fillCircle(glint.x, glint.y, 1.8);
  }

  /** One socket per required part over the exit door; taken ones glow. */
  private drawSockets(
    g: Phaser.GameObjects.Graphics,
    sim: SimulationState
  ): void {
    const need = keyPartsNeeded(this.level);
    if (need <= 0) return;
    const held = keyPartsTaken(sim);
    const { x, y } = this.level.exit;
    const cy = y - 100;
    const gap = 16;
    const x0 = x - ((need - 1) * gap) / 2;
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3);
    g.fillStyle(SOCKET, 0.9);
    g.fillRoundedRect(x0 - 12, cy - 9, (need - 1) * gap + 24, 18, 8);
    for (let i = 0; i < need; i += 1) {
      const sx = x0 + i * gap;
      if (i < held) {
        g.fillStyle(GOLD, 0.25 + 0.2 * pulse);
        g.fillCircle(sx, cy, 8);
        g.fillStyle(GOLD, 1);
        g.fillTriangle(sx, cy - 6, sx + 4, cy, sx - 4, cy);
        g.fillTriangle(sx, cy + 6, sx + 4, cy, sx - 4, cy);
      } else {
        g.lineStyle(1.5, BRASS, 0.9);
        g.strokeCircle(sx, cy, 5);
      }
    }
  }

  private drawSparks(g: Phaser.GameObjects.Graphics, dtSec: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i -= 1) {
      const s = this.sparks[i]!;
      s.age += dtSec;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      const k = 1 - s.age / s.life;
      g.fillStyle(i % 2 === 0 ? GOLD : CYAN, k);
      g.fillCircle(s.x, s.y, 1.5 + 1.5 * k);
    }
  }

  public destroy(): void {
    this.g.destroy();
  }
}
