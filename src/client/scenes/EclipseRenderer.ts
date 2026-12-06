import * as Phaser from 'phaser';
import {
  eclipseCycle,
  skyTick,
  type EclipseCycleInfo,
} from '../../shared/eclipse';
import type { LevelDef } from '../../shared/levels';
import type { SimulationState } from '../../shared/simulation';
import { soundManager } from '../audio/SoundManager';

type ViewRect = { x: number; y: number; width: number; height: number };

/** `environment_assets.md` palette: eclipse black, corona golds. */
const MOON = 0x0c0818;
const MOON_RIM = 0x8f7fd0;
const CORONA = 0xffd166;
const CORONA_DEEP = 0xffb02e;
const SUN_CORE = 0xfff3c4;
/** The dark-phase grade: a multiply wash, readable (≈ 60 % brightness). */
const INDIGO = 0x3a2a78;
const INDIGO_ALPHA = 0.5;
const VIGNETTE = 0x0c0818;

/** Ticks of warning before the dark: the vignette darkens in 3 steps. */
const TELEGRAPH_TICKS = 60;

/**
 * Where the backdrop paints its own eclipse (Eclipse Gate, 2400 × 1340
 * art): the black disc's centre and radius as fractions of the image. The
 * sky disc sits exactly on it, so the painted moon is the one that moves.
 */
const GATE_DISC = { u: 0.5075, v: 0.27, r: 0.0475 };

/**
 * Where the moon sits against the sun, in sun radii (0 = total). Over the
 * light it leaves to the right, the sky is clear, then it comes in from
 * the left and covers the sun as the dark begins; it holds through the dark.
 */
export const moonOffset = (info: EclipseCycleInfo): number => {
  if (info.dark) return 0;
  const f = info.phaseFrac;
  if (f < 0.25) return 2.3 * (f / 0.25);
  if (f < 0.4) return 2.3;
  return -2.3 * (1 - (f - 0.4) / 0.6);
};

/** The warning step before the dark: 0 (none) … 3 (darkest). */
const telegraphStep = (info: EclipseCycleInfo): number => {
  if (info.dark || info.ticksToChange > TELEGRAPH_TICKS) return 0;
  const steps = Math.ceil(
    ((TELEGRAPH_TICKS - info.ticksToChange + 1) / TELEGRAPH_TICKS) * 3
  );
  return Math.min(3, Math.max(1, steps));
};

type Ring = { color: number; age: number };

/**
 * The eclipse cycle (`shared/eclipse.ts`), presentation only. A sky disc
 * over the backdrop's painted eclipse (the sun shows through in the light
 * as the moon slides across; a gold corona flares round the black disc in
 * the dark), an indigo multiply grade over the scene in the dark (eased in
 * and out, the world stays readable), a screen-edge vignette that darkens
 * in three steps over the last second of light, and a cue at each phase
 * change: a deep bell and an indigo ring as the dark falls, an organ chord
 * and a gold ring as the light returns. The HUD dial is `EclipseDial`.
 */
export class EclipseRenderer {
  private readonly sky: Phaser.GameObjects.Graphics;
  private readonly tint: Phaser.GameObjects.Graphics;
  private readonly edge: Phaser.GameObjects.Graphics;
  private darkMix = 0;
  private rings: Ring[] = [];
  private lastStep = 0;
  private clock = 0;

  public static wanted(level: LevelDef): boolean {
    return Boolean(level.eclipse);
  }

  constructor(
    scene: Phaser.Scene,
    private readonly level: LevelDef,
    private readonly backdrop: () => Phaser.GameObjects.Image | null
  ) {
    // Just over the backdrop (depth 0), under the level frame and world.
    this.sky = scene.add.graphics().setDepth(0.5);
    this.tint = scene.add
      .graphics()
      .setDepth(24.5)
      .setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.edge = scene.add.graphics().setDepth(24.6);
  }

  public onEvent(ev: string): void {
    if (ev === 'eclipse-dark') {
      soundManager.playBell('large', 'plain');
      this.rings.push({ color: INDIGO, age: 0 });
    } else if (ev === 'eclipse-light') {
      soundManager.playOrganChord();
      this.rings.push({ color: CORONA, age: 0 });
    }
  }

  public update(sim: SimulationState, dtSec: number, view: ViewRect): void {
    this.clock += dtSec;
    // daily-088: a persistent sky reads the chamber's tick (`skyTick`).
    const info = eclipseCycle(this.level, skyTick(sim));
    this.sky.clear();
    this.tint.clear();
    this.edge.clear();
    if (!info) return;
    const target = info.dark ? 1 : 0;
    const rate = dtSec / 0.33;
    this.darkMix +=
      Math.sign(target - this.darkMix) *
      Math.min(rate, Math.abs(target - this.darkMix));
    const disc = this.discAt(view);
    this.drawSky(disc, info, dtSec);
    this.drawTint(view);
    const step = telegraphStep(info);
    if (step > this.lastStep) soundManager.playClockTick();
    this.lastStep = step;
    this.drawVignette(view, step);
  }

  public destroy(): void {
    this.sky.destroy();
    this.tint.destroy();
    this.edge.destroy();
    this.rings = [];
  }

  /** The sky disc: on the Gate's painted eclipse, else high in the view. */
  private discAt(view: ViewRect): { x: number; y: number; r: number } {
    const bg = this.backdrop();
    if (bg && this.level.bgKey === 'bg-eclipse-gate') {
      return {
        x: bg.x + (GATE_DISC.u - 0.5) * bg.displayWidth,
        y: bg.y + (GATE_DISC.v - 0.5) * bg.displayHeight,
        r: GATE_DISC.r * bg.displayWidth,
      };
    }
    return { x: view.x + view.width / 2, y: view.y + 96, r: 34 };
  }

  private drawSky(
    disc: { x: number; y: number; r: number },
    info: EclipseCycleInfo,
    dtSec: number
  ): void {
    const g = this.sky;
    const { x, y, r } = disc;
    const off = moonOffset(info) * r;
    // How much of the sun shows (1 clear … 0 total), for its glow.
    const bare = Math.min(1, Math.abs(off) / (2 * r));
    const light = 1 - this.darkMix;
    if (light > 0.01) {
      // The sun: a soft gold halo and a white-gold face.
      g.fillStyle(CORONA_DEEP, 0.1 * light * (0.4 + bare));
      g.fillCircle(x, y, r * 1.6);
      g.fillStyle(CORONA, 0.2 * light * (0.4 + bare));
      g.fillCircle(x, y, r * 1.25);
      g.fillStyle(SUN_CORE, 0.92 * light);
      g.fillCircle(x, y, r);
      // The moon sliding across it.
      g.fillStyle(MOON, 0.97);
      g.fillCircle(x + off, y, r * 1.02);
      g.lineStyle(1.5, MOON_RIM, 0.35);
      g.strokeCircle(x + off, y, r * 1.02);
    }
    if (this.darkMix > 0.01) {
      // Totality: the black disc with a flickering gold corona and rays.
      const a = this.darkMix;
      const flick = 0.85 + 0.15 * Math.sin(this.clock * 7);
      g.fillStyle(CORONA_DEEP, 0.12 * a * flick);
      g.fillCircle(x, y, r * 1.55);
      g.fillStyle(CORONA, 0.22 * a * flick);
      g.fillCircle(x, y, r * 1.18);
      g.lineStyle(2, CORONA, 0.4 * a);
      for (let i = 0; i < 16; i += 1) {
        const ang = (Math.PI * 2 * i) / 16 + this.clock * 0.15;
        const len = r * (0.25 + 0.15 * Math.sin(this.clock * 3 + i * 1.7));
        g.lineBetween(
          x + Math.cos(ang) * r * 1.08,
          y + Math.sin(ang) * r * 1.08,
          x + Math.cos(ang) * (r * 1.08 + len),
          y + Math.sin(ang) * (r * 1.08 + len)
        );
      }
      g.fillStyle(MOON, 1);
      g.fillCircle(x, y, r * 1.02);
      g.lineStyle(2, SUN_CORE, 0.55 * a * flick);
      g.strokeCircle(x, y, r * 1.04);
    }
    // Phase-change rings spreading from the disc.
    this.rings = this.rings.filter((ring) => {
      ring.age += dtSec;
      const t = ring.age / 0.8;
      if (t >= 1) return false;
      g.lineStyle(4 * (1 - t) + 1, ring.color, 0.7 * (1 - t));
      g.strokeCircle(x, y, r * (1.1 + 2.4 * t));
      return true;
    });
  }

  /** The dark-phase grade over the whole view. */
  private drawTint(view: ViewRect): void {
    if (this.darkMix <= 0.01) return;
    this.tint.fillStyle(INDIGO, INDIGO_ALPHA * this.darkMix);
    this.tint.fillRect(
      view.x - 40,
      view.y - 40,
      view.width + 80,
      view.height + 80
    );
  }

  /** The last second of light: the screen edges darken in three steps. */
  private drawVignette(view: ViewRect, step: number): void {
    const g = this.edge;
    const strength = Math.max(step / 3, this.darkMix * 0.6);
    if (strength <= 0) return;
    const bands = 6;
    const band = Math.min(view.width, view.height) * 0.024;
    for (let i = 0; i < bands; i += 1) {
      const a = 0.32 * strength * (1 - i / bands);
      const d = i * band;
      g.fillStyle(VIGNETTE, a);
      g.fillRect(view.x + d, view.y + d, view.width - 2 * d, band);
      g.fillRect(
        view.x + d,
        view.y + view.height - d - band,
        view.width - 2 * d,
        band
      );
      g.fillRect(
        view.x + d,
        view.y + d + band,
        band,
        view.height - 2 * d - 2 * band
      );
      g.fillRect(
        view.x + view.width - d - band,
        view.y + d + band,
        band,
        view.height - 2 * d - 2 * band
      );
    }
  }
}

/**
 * A clarity lamp put out by the eclipse: its lens goes cold blue-grey with
 * a frost crack across it (`CorruptionRenderer` draws it over the lens).
 */
export const drawColdLens = (
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number
): void => {
  g.fillStyle(0x5c586e, 1);
  g.fillCircle(x, y, r);
  g.lineStyle(1, 0xb8c4ff, 0.8);
  g.lineBetween(x - r * 0.7, y - r * 0.5, x - r * 0.1, y + r * 0.1);
  g.lineBetween(x - r * 0.1, y + r * 0.1, x + r * 0.6, y - r * 0.2);
  g.lineBetween(x - r * 0.1, y + r * 0.1, x + r * 0.1, y + r * 0.75);
  g.lineStyle(1, 0x2e2a44, 1);
  g.strokeCircle(x, y, r);
};

const SVG_NS = 'http://www.w3.org/2000/svg';
const RING_R = 13;
const RING_C = 2 * Math.PI * RING_R;

/**
 * The HUD eclipse dial (`GameUI` top bar): a sun ring whose rim fills amber
 * through the light and indigo through the dark, a moon disc sliding across
 * the sun as in the sky, and one tick mark per second of the phase (the
 * seconds still to come bright). It flares gold over the last second
 * before the dark. Hidden in chambers without an eclipse.
 */
export class EclipseDial {
  public readonly el: HTMLElement;
  private readonly arc: SVGCircleElement;
  private readonly sun: SVGCircleElement;
  private readonly moon: SVGCircleElement;
  private readonly corona: SVGCircleElement;
  private readonly ticks: SVGGElement;
  private lastKey = '';

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'rr-timer-pill hidden';
    this.el.style.padding = '2px 6px';
    this.el.setAttribute('role', 'img');
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 32 32');
    svg.setAttribute('width', '28');
    svg.setAttribute('height', '28');
    svg.style.display = 'block';
    svg.innerHTML =
      '<defs><clipPath id="rr-eclipse-clip"><circle cx="16" cy="16" r="9"/></clipPath></defs>' +
      `<circle cx="16" cy="16" r="${RING_R}" fill="none" stroke="#3a2f5c" stroke-width="3"/>`;
    const make = <K extends keyof SVGElementTagNameMap>(
      tag: K,
      attrs: Record<string, string>
    ): SVGElementTagNameMap[K] => {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      return node;
    };
    this.arc = make('circle', {
      cx: '16',
      cy: '16',
      r: String(RING_R),
      fill: 'none',
      'stroke-width': '3',
      'stroke-linecap': 'round',
      transform: 'rotate(-90 16 16)',
    });
    this.ticks = make('g', {});
    const disc = make('g', { 'clip-path': 'url(#rr-eclipse-clip)' });
    this.sun = make('circle', { cx: '16', cy: '16', r: '7', fill: '#ffd166' });
    this.moon = make('circle', {
      cx: '16',
      cy: '16',
      r: '7.3',
      fill: '#0c0818',
    });
    disc.append(this.sun, this.moon);
    this.corona = make('circle', {
      cx: '16',
      cy: '16',
      r: '7.6',
      fill: 'none',
      stroke: '#ffd166',
      'stroke-width': '1.4',
    });
    svg.append(this.arc, this.ticks, disc, this.corona);
    this.el.appendChild(svg);
  }

  public update(sim: SimulationState): void {
    const info = eclipseCycle(sim.level, skyTick(sim));
    this.el.classList.toggle('hidden', info === null);
    if (!info) return;
    const len = info.dark ? info.darkTicks : info.lightTicks;
    const secs = Math.max(1, Math.round(len / 60));
    const left = Math.ceil(info.ticksToChange / 60);
    const warn = !info.dark && info.ticksToChange <= TELEGRAPH_TICKS;
    const off = moonOffset(info);
    const key = `${info.dark}:${Math.round(info.phaseFrac * 120)}:${left}:${warn ? Math.floor(Date.now() / 120) % 2 : 0}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.arc.setAttribute('stroke', info.dark ? '#7b6cff' : '#ffb02e');
    this.arc.setAttribute(
      'stroke-dasharray',
      `${(RING_C * info.phaseFrac).toFixed(2)} ${RING_C.toFixed(2)}`
    );
    this.sun.setAttribute('fill', info.dark ? '#0c0818' : '#ffd166');
    this.moon.setAttribute('cx', (16 + off * 7).toFixed(2));
    const flare = warn && key.endsWith(':1');
    this.corona.setAttribute(
      'stroke-opacity',
      info.dark ? '1' : flare ? '0.95' : '0.25'
    );
    this.corona.setAttribute('stroke-width', flare ? '2.4' : '1.4');
    // One tick per second of this phase round the rim; seconds to come bright.
    let marks = '';
    for (let i = 0; i < secs; i += 1) {
      const ang = (Math.PI * 2 * i) / secs - Math.PI / 2;
      const lit = i >= secs - left;
      const x0 = 16 + Math.cos(ang) * 10.2;
      const y0 = 16 + Math.sin(ang) * 10.2;
      const x1 = 16 + Math.cos(ang) * 15.8;
      const y1 = 16 + Math.sin(ang) * 15.8;
      marks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${lit ? '#fff3c4' : '#5c586e'}" stroke-width="1.2" stroke-opacity="${lit ? 0.9 : 0.5}"/>`;
    }
    this.ticks.innerHTML = marks;
    const label = info.dark
      ? `Eclipse: dark for ${left} s (static ×2, lamps out)`
      : `Eclipse: light for ${left} s`;
    this.el.title = label;
    this.el.setAttribute('aria-label', label);
  }
}
