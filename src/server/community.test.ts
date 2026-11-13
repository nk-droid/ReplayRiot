import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseGhostRun, sanitizeText } from '../shared/guards';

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
