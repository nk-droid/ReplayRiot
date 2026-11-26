import * as Phaser from 'phaser';
import {
  crownLamp,
  levelUsesCrownPoints,
  type CrownPointDef,
} from '../../shared/crownPoints';
import type { LevelDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';

const BRASS = 0xc89b45;
const BRASS_DARK = 0x5a4420;
const IRON_DARK = 0x1c1826;
const AMBER = 0xffb347;
const WHITE = 0xfff8e8;
const UNLIT = 0x3a3346;

/** A lamp's glass radius (world px). */
const LAMP_R = 9;

/**
 * Daily 90's crown points (`shared/crownPoints.ts`), code-drawn: each point
 * is a brass lamp with its name under it. Dark, it is cold glass; **held**
 * (lit only by an echo, a timer or a chain in someone's hand) it flickers
 * amber; **kept** (the world alone holds it) it burns a steady white with a
 * halo. Presentation only: the engine owns every rule.
 */
export class CrownRenderer {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly labels: Phaser.GameObjects.Text[] = [];
  private readonly points: CrownPointDef[];
  private clock = 0;

  public static wanted(level: LevelDef): boolean {
    return levelUsesCrownPoints(level);
  }

  constructor(scene: Phaser.Scene, level: LevelDef) {
    this.points = level.crownPoints ?? [];
    this.g = scene.add.graphics().setDepth(13.5);
    for (const p of this.points) {
      this.labels.push(
        scene.add
          .text(p.lamp.x, p.lamp.y + LAMP_R + 12, p.label, {
            fontFamily: 'Georgia, serif',
            fontSize: '10px',
            fontStyle: 'bold',
            color: '#f2d27e',
            stroke: '#2a1c0c',
            strokeThickness: 3,
          })
          .setOrigin(0.5, 0.5)
          .setDepth(13.6)
      );
    }
  }

  public destroy(): void {
    this.g.destroy();
    for (const t of this.labels) t.destroy();
  }

  public update(sim: SimulationState, dtSec: number): void {
    this.clock += dtSec;
    const g = this.g;
    g.clear();
    this.points.forEach((p, i) => {
      const { x, y } = p.lamp;
      const lamp = crownLamp(sim, p.id);
      // The bracket and cap.
      g.fillStyle(BRASS_DARK, 1);
      g.fillRect(x - 2, y - LAMP_R - 10, 4, 8);
      g.fillStyle(BRASS, 1);
      g.fillRect(x - LAMP_R - 2, y - LAMP_R - 3, LAMP_R * 2 + 4, 4);
      g.fillRect(x - LAMP_R + 1, y + LAMP_R - 1, LAMP_R * 2 - 2, 4);
      if (lamp === 'kept') {
        g.fillStyle(WHITE, 0.18);
        g.fillCircle(x, y, LAMP_R + 9);
        g.fillStyle(WHITE, 1);
        g.fillCircle(x, y, LAMP_R);
      } else if (lamp === 'held') {
        // A held point flickers: its light is borrowed.
        const flick =
          0.55 +
          0.3 * Math.sin(this.clock * 17 + i * 2.1) +
          0.15 * Math.sin(this.clock * 41 + i);
        g.fillStyle(AMBER, 0.12 * flick);
        g.fillCircle(x, y, LAMP_R + 6);
        g.fillStyle(AMBER, Math.max(0.35, Math.min(1, flick)));
        g.fillCircle(x, y, LAMP_R);
      } else {
        g.fillStyle(IRON_DARK, 1);
        g.fillCircle(x, y, LAMP_R);
        g.lineStyle(1, UNLIT, 1);
        g.strokeCircle(x, y, LAMP_R - 2);
      }
      g.lineStyle(2, BRASS, 1);
      g.strokeCircle(x, y, LAMP_R);
    });
  }
}
