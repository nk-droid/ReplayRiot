import * as Phaser from 'phaser';
import { chainOwner } from '../../shared/chain';
import type { SimulationState } from '../../shared/simulation';

type Point = { x: number; y: number };
type ViewRect = { x: number; y: number; width: number; height: number };

/** A tool's first-use prompt: which key, what it does, and its input. */
type PromptDef = {
  key: string;
  text: string;
  input: 'fire' | 'swap' | 'chain';
  /** Whether the runner can use it right now. */
  ready: (sim: SimulationState) => boolean;
};

const hasBow = (sim: SimulationState) =>
  Boolean(sim.level.quiver) && sim.player.bow !== null;

/** Q does something: that kind is in the quiver and not already loaded. */
const canSwapTo =
  (kind: 'resonance' | 'anchor' | 'heavy') =>
  (sim: SimulationState): boolean => {
    const bow = sim.player.bow;
    return hasBow(sim) && bow !== null && bow[kind] > 0 && bow.nocked !== kind;
  };

/** In the order they're offered when several are new at once. */
const PROMPTS: Record<string, PromptDef> = {
  fire: {
    key: 'F',
    text: 'Fire — hold for 45° up',
    input: 'fire',
    ready: hasBow,
  },
  chain: {
    key: 'E',
    text: 'Chain — tap to throw, hold to reel',
    input: 'chain',
    ready: (sim) =>
      Boolean(sim.level.chain) &&
      (!sim.level.chain?.fromKey || sim.keyCollected) &&
      chainOwner(sim, sim.player) !== null,
  },
  'swap-resonance': {
    key: 'Q',
    text: 'Swap to the Resonance Arrow',
    input: 'swap',
    ready: canSwapTo('resonance'),
  },
  'swap-anchor': {
    key: 'Q',
    text: 'Swap to the Anchor Arrow',
    input: 'swap',
    ready: canSwapTo('anchor'),
  },
  'swap-heavy': {
    key: 'Q',
    text: 'Swap to the Heavy Arrow',
    input: 'swap',
    ready: canSwapTo('heavy'),
  },
};

/** Seconds of play a prompt stays up if its key isn't pressed. */
const SHOW_SEC = 10;
const FADE_IN_SEC = 0.2;
const FADE_OUT_SEC = 0.3;
const STORE_KEY = 'rr-key-prompts-seen';

const loadSeen = (): Set<string> => {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const ids: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(ids) ? ids.map(String) : []);
  } catch {
    return new Set();
  }
};

const saveSeen = (seen: Set<string>): void => {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify([...seen]));
  } catch {
    // Private windows and blocked storage: it shows again next visit.
  }
};

/**
 * Keyboard players' first-use key prompts: the first time a tool becomes
 * usable (the bow, the chain, each new kind of arrow), a small key chip
 * floats over the runner's head, e.g. "[F] Fire — hold for 45° up". It
 * goes the moment that key is pressed, or after 10 s of play, and each
 * player sees each one once (remembered on this device). Touch screens
 * have buttons instead, so the scene only asks on a keyboard layout.
 */
export class KeyPromptRenderer {
  private readonly box: Phaser.GameObjects.Container;
  /** The chip itself; it slides sideways to stay on screen. */
  private readonly body: Phaser.GameObjects.Container;
  private readonly bg: Phaser.GameObjects.Graphics;
  /** The tail, always over the runner's head. */
  private readonly tail: Phaser.GameObjects.Graphics;
  private bodyWidth = 0;
  private readonly keyText: Phaser.GameObjects.Text;
  private readonly label: Phaser.GameObjects.Text;
  private readonly seen = loadSeen();
  private current: {
    id: string;
    levelId: string;
    age: number;
    leaving: number | null;
  } | null = null;
  private clock = 0;

  constructor(scene: Phaser.Scene) {
    this.bg = scene.add.graphics();
    this.keyText = scene.add
      .text(0, 0, '', {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '13px',
        fontStyle: '900',
        color: '#1a0c30',
      })
      .setOrigin(0.5, 0.5)
      .setResolution(2);
    this.label = scene.add
      .text(0, 0, '', {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontSize: '12px',
        fontStyle: '800',
        color: '#ffffff',
      })
      .setOrigin(0, 0.5)
      .setResolution(2);
    this.body = scene.add.container(0, 0, [this.bg, this.keyText, this.label]);
    this.tail = scene.add.graphics();
    // Gold-edged, so it reads against dark stone.
    this.tail.fillStyle(0x140b2c, 0.95);
    this.tail.fillTriangle(-8, 13, 8, 13, 0, 23);
    this.tail.lineStyle(1.5, 0xffd670, 0.9);
    this.tail.lineBetween(-8, 14.5, 0, 23);
    this.tail.lineBetween(8, 14.5, 0, 23);
    this.box = scene.add
      .container(0, 0, [this.tail, this.body])
      .setDepth(30)
      .setVisible(false);
  }

  /**
   * `head` is the point just over the runner's head and `view` what's on
   * screen; `active` is false while play is paused (a modal, a replay, the
   * stage preview…), which hides the prompt and stops its clock; `held` is
   * which tool keys are down this frame.
   */
  public update(
    sim: SimulationState,
    dtSec: number,
    head: Point,
    view: ViewRect,
    active: boolean,
    held: { fire: boolean; swap: boolean; chain: boolean }
  ): void {
    this.clock += dtSec;
    if (this.current && this.current.levelId !== sim.level.id) {
      this.current = null;
    }
    if (!active) {
      this.box.setVisible(false);
      return;
    }
    if (!this.current) {
      const id = Object.keys(PROMPTS).find(
        (k) => !this.seen.has(k) && PROMPTS[k]!.ready(sim)
      );
      if (!id) {
        this.box.setVisible(false);
        return;
      }
      this.current = { id, levelId: sim.level.id, age: 0, leaving: null };
      this.layout(PROMPTS[id]!);
    }
    const cur = this.current;
    const def = PROMPTS[cur.id]!;
    cur.age += dtSec;
    if (cur.leaving === null && (held[def.input] || cur.age > SHOW_SEC)) {
      cur.leaving = 0;
      this.seen.add(cur.id);
      saveSeen(this.seen);
    }
    let alpha = Math.min(1, cur.age / FADE_IN_SEC);
    if (cur.leaving !== null) {
      cur.leaving += dtSec;
      alpha = Math.max(0, 1 - cur.leaving / FADE_OUT_SEC);
      if (cur.leaving >= FADE_OUT_SEC) {
        this.current = null;
        this.box.setVisible(false);
        return;
      }
    }
    const bob = Math.sin(this.clock * 3) * 2;
    const half = this.bodyWidth / 2;
    const shift = Phaser.Math.Clamp(
      0,
      view.x + 8 + half - head.x,
      view.x + view.width - 8 - half - head.x
    );
    this.body.setX(shift);
    this.box
      .setVisible(true)
      .setAlpha(alpha)
      .setPosition(head.x, Math.max(view.y + 24, head.y - 16) + bob);
  }

  public destroy(): void {
    this.box.destroy();
  }

  /** Draws the chip for a prompt, centred on the container's origin. */
  private layout(def: PromptDef): void {
    this.keyText.setText(def.key);
    this.label.setText(def.text);
    const capW = Math.max(20, this.keyText.width + 10);
    const capH = 20;
    const gap = 7;
    const padX = 6;
    const w = padX + capW + gap + this.label.width + padX + 4;
    const h = 30;
    const x0 = -w / 2;
    this.bodyWidth = w;
    const g = this.bg;
    g.clear();
    g.fillStyle(0x140b2c, 0.92);
    g.fillRoundedRect(x0, -h / 2, w, h, 10);
    g.lineStyle(1.5, 0xffd670, 0.9);
    g.strokeRoundedRect(x0, -h / 2, w, h, 10);
    // The key cap.
    g.fillStyle(0xffd670, 1);
    g.fillRoundedRect(x0 + padX, -capH / 2, capW, capH, 5);
    g.fillStyle(0xb8892a, 1);
    g.fillRect(x0 + padX + 2, capH / 2 - 3, capW - 4, 2);
    this.keyText.setPosition(x0 + padX + capW / 2, -1);
    this.label.setPosition(x0 + padX + capW + gap, 0);
  }
}
