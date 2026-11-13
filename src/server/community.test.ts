import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseGhostRun, sanitizeText } from '../shared/guards';
import { getLevelById } from '../shared/levels';
import { solveCampaignLevel } from '../shared/presets';
import { createInitialSimulation, stepSimulation } from '../shared/simulation';
import { nextTutorialStep, type TutorialStep } from '../shared/tutorial';

void describe('First 30 seconds tutorial', () => {
  void it('walks reach-switch → record → watch-clone → escape → done on the tutorial run', () => {
    const level = getLevelById('clocktower-tutorial');
    const solution = solveCampaignLevel(level);

    // Attempt 1: run to the switch (the clone's own inputs).
    const seen: TutorialStep[] = [];
    let step: TutorialStep = 'reach-switch';
    const first = createInitialSimulation(level, []);
    for (const input of solution.ghostRuns[0]!.inputs) {
      stepSimulation(first, input);
      step = nextTutorialStep(step, first, 0);
      if (seen[seen.length - 1] !== step) seen.push(step);
    }
    assert.equal(
      step,
      'record',
      'ends standing on the switch, ready to press R'
    );

    // Attempt 2: the clone holds the switch while the player escapes.
    const second = createInitialSimulation(level, solution.ghostRuns);
    for (const input of solution.winningInputs) {
      if (second.status !== 'running') break;
      stepSimulation(second, input);
      step = nextTutorialStep(step, second, 1);
      if (seen[seen.length - 1] !== step) seen.push(step);
    }
    assert.deepEqual(seen, [
      'reach-switch',
      'record',
      'watch-clone',
      'escape',
      'done',
    ]);
  });
});

void describe('Untrusted input guards', () => {
  void it('rejects bad ghost runs and strips markup from text', () => {
    assert.equal(parseGhostRun({ inputs: [1, 2, 8] }, 100), null);
    assert.equal(parseGhostRun({ inputs: 'nope' }, 100), null);
    assert.equal(parseGhostRun({ inputs: new Array(101).fill(0) }, 100), null);
    const ok = parseGhostRun(
      { inputs: [0, 2, 6], roleLabel: '<b>hi</b>' },
      100
    );
    assert.equal(ok?.durationTicks, 3);
    assert.equal(ok?.roleLabel, 'b hi /b');
    assert.equal(sanitizeText('  a\n\tb  <script>  ', 20), 'a b script');
  });
});
