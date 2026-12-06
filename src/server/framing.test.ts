import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  frameChamber,
  levelBand,
  levelContentBottom,
  levelContentTop,
  levelFrame,
  type FramingViewport,
} from '../shared/framing';
import {
  DAILY_LEVELS,
  getLevelById,
  levelHeight,
  LEVELS,
  WORLD_HEIGHT,
  type LevelDef,
} from '../shared/levels';

/** A 1280 x 720 desktop: the HUD bar, and the tool pill hanging under it. */
const DESKTOP: FramingViewport = {
  width: 1280,
  height: 720,
  safeTop: 54,
  safeBottom: 720,
  fillWidth: false,
};
const DESKTOP_TOOLS: FramingViewport = { ...DESKTOP, safeTop: 88 };
/** An 844 x 390 phone held sideways: HUD on top, touch buttons below. */
const PHONE: FramingViewport = {
  width: 844,
  height: 390,
  safeTop: 50,
  safeBottom: 306,
  fillWidth: true,
};

const ALL: Array<[string, LevelDef]> = [
  ...LEVELS.map((l, i): [string, LevelDef] => [`Lv${i + 1} ${l.id}`, l]),
  ...DAILY_LEVELS.map((l, i): [string, LevelDef] => [`D${i + 1} ${l.id}`, l]),
];

/** Every phase that's framed on its own (one, unless phases stack in bands). */
const phases = (level: LevelDef): number[] => {
  const count = level.segments?.length ?? 1;
  return Array.from({ length: count }, (_, i) => i).filter(
    (i) => i === 0 || levelBand(level, i) !== null
  );
};

const framed = (vp: FramingViewport, level: LevelDef, segment: number) => {
  const frame = levelFrame(level, segment);
  const top = levelContentTop(level, segment);
  const bottom = levelContentBottom(level, segment);
  return { frame, top, bottom, f: frameChamber(vp, frame, top, bottom) };
};

/** Screen y (CSS px) of world y with the camera centred at `centerY`. */
const screenY = (
  f: ReturnType<typeof frameChamber>,
  centerY: number,
  y: number
): number => (y - (centerY - f.viewHeight / 2)) * f.scale;

void describe('framing: phase bands', () => {
  void it('frames the 810-tall boss halls as one arena, not a band below them', () => {
    for (const id of [
      'hourglass-leech',
      'gravebound-bishop',
      'bellringer-of-reversal',
      'sovereign-of-hours',
    ]) {
      const level = getLevelById(id);
      assert.ok(level, id);
      assert.equal(levelHeight(level), 810, id);
      for (let s = 0; s < (level.segments?.length ?? 1); s += 1) {
        assert.equal(levelBand(level, s), null, `${id} phase ${s + 1}`);
        assert.ok(levelFrame(level, s).bottom <= 810, id);
      }
    }
  });

  void it("keeps stage 150's two stacked screens", () => {
    const level = getLevelById('the-last-echo');
    assert.ok(level);
    assert.deepEqual(
      phases(level).map((s) => levelBand(level, s)?.top),
      [0, 0, WORLD_HEIGHT]
    );
  });
});

void describe('framing: HUD and touch buttons', () => {
  void it('draws every chamber at one scale on a phone', () => {
    for (const [name, level] of ALL) {
      for (const s of phases(level)) {
        const { f } = framed(PHONE, level, s);
        assert.ok(
          Math.abs(f.scale - PHONE.width / 960) < 1e-9,
          `${name}: ${f.scale}`
        );
      }
    }
  });

  void it('shows every one-screen-tall chamber whole on a desktop, below the HUD', () => {
    for (const vp of [DESKTOP, DESKTOP_TOOLS]) {
      for (const [name, level] of ALL) {
        for (const s of phases(level)) {
          const band = levelBand(level, s);
          if (!band && levelHeight(level) > WORLD_HEIGHT) continue;
          const { f, top, frame } = framed(vp, level, s);
          assert.equal(f.minCenterY, f.maxCenterY, `${name} scrolls`);
          const y = f.maxCenterY;
          assert.ok(
            screenY(f, y, top) >= vp.safeTop - 0.5,
            `${name}: its top row sits under the HUD`
          );
          assert.ok(
            Math.abs(screenY(f, y, frame.bottom) - vp.height) < 0.5,
            `${name}: its floor leaves the bottom edge`
          );
          // Never shrunk to a postage stamp.
          assert.ok(f.scale >= 0.8 * (vp.width / 960), `${name}: ${f.scale}`);
        }
      }
    }
  });

  void it('can bring the top row below the HUD and the floor above the buttons', () => {
    for (const vp of [DESKTOP, DESKTOP_TOOLS, PHONE]) {
      for (const [name, level] of ALL) {
        for (const s of phases(level)) {
          const { f, top, bottom, frame } = framed(vp, level, s);
          assert.ok(f.minCenterY <= f.maxCenterY, name);
          assert.ok(
            screenY(f, f.minCenterY, top) >= vp.safeTop - 0.5,
            `${name}: top row under the HUD`
          );
          assert.ok(
            screenY(f, f.maxCenterY, bottom) <= vp.safeBottom + 0.5,
            `${name}: floor under the touch buttons`
          );
          // The view never rests above the floor's bottom edge.
          assert.ok(
            screenY(f, f.maxCenterY, frame.bottom) >= vp.height - 0.5 ||
              screenY(f, f.maxCenterY, bottom) >= vp.safeBottom - 0.5,
            `${name}: floats above its floor`
          );
        }
      }
    }
  });

  void it('keeps the exit door, plates and spawn inside the content span', () => {
    for (const [name, level] of ALL) {
      for (const s of phases(level)) {
        const band = levelBand(level, s);
        const top = levelContentTop(level, s);
        const bottom = levelContentBottom(level, s);
        if (!level.lastEcho && (!band || level.exit.y >= band.top)) {
          assert.ok(top <= level.exit.y - 115, `${name}: exit`);
        }
        for (const sw of level.switches) {
          if (band && (sw.y < band.top || sw.y >= band.bottom)) continue;
          assert.ok(top <= sw.y - 3 && bottom >= sw.y, `${name}: ${sw.id}`);
        }
      }
    }
  });
});
