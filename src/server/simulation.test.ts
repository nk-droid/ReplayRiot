import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { INPUT_NONE, INPUT_RIGHT } from '../shared/api';
import { getLevelById } from '../shared/levels';
import {
  buildGhostRunFromState,
  createInitialSimulation,
  stepSimulation,
} from '../shared/simulation';

void describe('Replay Riot Deterministic Time-Clone Engine', () => {
  void it('records player inputs and deterministically replays them as a Ghost Clone', () => {
    const level = getLevelById('clocktower-tutorial');
    const sim1 = createInitialSimulation(level, []);

    for (let i = 0; i < 40; i += 1) {
      stepSimulation(sim1, INPUT_RIGHT);
    }

    const finalXAttempt1 = sim1.player.x;
    const finalYAttempt1 = sim1.player.y;
    const ghost1 = buildGhostRunFromState(sim1, '[BOT] Tester', 1);

    // Start Attempt 2 with ghost1 and verify the ghost reaches the exact same coordinate at tick 40
    const sim2 = createInitialSimulation(level, [ghost1]);
    for (let i = 0; i < 40; i += 1) {
      stepSimulation(sim2, INPUT_NONE);
    }

    assert.equal(sim2.ghosts.length, 1);
    assert.equal(sim2.ghosts[0]!.x, finalXAttempt1);
    assert.equal(sim2.ghosts[0]!.y, finalYAttempt1);
  });
});
