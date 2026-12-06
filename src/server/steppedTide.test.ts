import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  steppedTideY,
  tideSurfaceY,
  type TideDef,
  type TideStepsDef,
} from '../shared/water';

/** daily-050's harbor: low 460 (4 s), mid 340 (2 s), high 220 (4 s), mid. */
const STEPS: TideStepsDef = {
  stops: [
    { y: 460, holdTicks: 240 },
    { y: 340, holdTicks: 120 },
    { y: 220, holdTicks: 240 },
    { y: 340, holdTicks: 120 },
  ],
  moveTicks: 120,
};
const TIDE: TideDef = { lowY: 460, highY: 220, periodTicks: 999, steps: STEPS };

void describe('Stepped tides (daily 50)', () => {
  void it('holds at each level and moves in a straight line between', () => {
    assert.equal(tideSurfaceY(TIDE, 0), 460);
    assert.equal(tideSurfaceY(TIDE, 239), 460);
    assert.equal(tideSurfaceY(TIDE, 300), 400, 'halfway up to mid');
    assert.equal(tideSurfaceY(TIDE, 360), 340);
    assert.equal(tideSurfaceY(TIDE, 479), 340);
    assert.equal(tideSurfaceY(TIDE, 540), 280, 'halfway up to high');
    assert.equal(tideSurfaceY(TIDE, 600), 220);
    assert.equal(tideSurfaceY(TIDE, 839), 220);
    assert.equal(tideSurfaceY(TIDE, 900), 280, 'halfway down to mid');
    assert.equal(tideSurfaceY(TIDE, 1079), 340);
    assert.equal(tideSurfaceY(TIDE, 1140), 400, 'halfway down to low');
  });

  void it('repeats every cycle and honours the phase', () => {
    // 240 + 120 + 240 + 120 holds and four 120-tick moves: 1200 ticks.
    for (const t of [0, 300, 600, 900, 1100]) {
      assert.equal(tideSurfaceY(TIDE, t + 1200), tideSurfaceY(TIDE, t));
    }
    const phased: TideDef = { ...TIDE, phaseTicks: 600 };
    assert.equal(tideSurfaceY(phased, 0), 220);
    assert.equal(steppedTideY(STEPS, -600), 220, 'negative ticks wrap');
  });

  void it('leaves the smooth tide alone without steps', () => {
    const smooth: TideDef = { lowY: 460, highY: 220, periodTicks: 720 };
    const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
    assert.ok(near(tideSurfaceY(smooth, 0), 460));
    assert.ok(near(tideSurfaceY(smooth, 360), 220));
    assert.ok(near(tideSurfaceY(smooth, 180), 340));
  });
});
