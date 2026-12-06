import type { LevelDef, PlatformDef } from '../levels';
import type { CrusherDef } from '../machines';
import type { LevelSolutionScript } from '../presets';
import { block, spawnOn } from './build';

/** The yard floor, the notch (plate PA) and the Riser plateau. */
const YARD = 420;
const NOTCH = 432;
const PLATEAU = 300;
/** The escapement row's floor: a pit 170 px under the plateau. */
const ROW = 470;

/** The whole foundry is iron: Anchor Arrows snap everywhere. */
const metal = (p: PlatformDef): PlatformDef => ({ ...p, material: 'metal' });

/** A 40 px crumbling tile over the pit. */
const tile = (x: number): PlatformDef => ({
  ...metal(block(`rr-tile-${x}`, x, ROW, 40, 20)),
  crumble: true,
});

/** An escapement crusher: 2 s cycle, 48 lethal ticks, it snaps arrows. */
const crusher = (id: string, x: number, offset: number): CrusherDef => ({
  id,
  x,
  topY: 140,
  bottomY: ROW,
  periodTicks: 120,
  firstSlamTick: offset,
  slamTicks: 48,
  telegraphTicks: 30,
  snapsArrows: true,
});

/**
 * Daily 85 · Rift Relay (plans/daily/challenges/daily_085.md), Week 13 day
 * 1. A relay daily (`relay: true`): slot 1 is today's community relay ghost
 * and you record slot 2 only. Every relay the guard accepts stands on plate
 * PA in the notch at the Riser's foot and never moves again: it is the
 * step onto the Riser, the stand you hook counterweight W from and the only
 * post in the chamber (an older echo is a Fixed anchor to a newer chain).
 *
 * With the bot relay (the solution's first clone, the doc's fallback):
 * - The relay runs into the notch and stands on PA (2.87 s).
 * - Your echo hops onto its head and hooks W at 45° (250), reels it down
 *   level with its hand, steps off west and binds W to the relay (315,
 *   link 238 px): W hangs at y 334 and G1 is up 179 px for good. It climbs
 *   the relay onto the Riser, darkens the rift field with a 45° shot into
 *   its node from x 1148 (hit 513, dark to 753) and walks to the mark at the
 *   plateau's end. At 825 (825 mod 120 = 105) it fires level: the arrow
 *   threads K1–K4 and lights bullseye TC (895), which opens G3 for 1.25 s.
 * - You follow it up the relay, drop off the plateau's end onto the stone
 *   pad in the row, set off at 764 and run the crumbling tiles under the
 *   crushers (your band: start mod 120 in [41, 73]; G3 cuts it to 762–775
 *   around this shot), through G3 while it's open and out (965, 16.1 s).
 *
 * Changes from the doc:
 * - G3 opens for 1.25 s (`TargetDef.ticks` 75; doc: latched) and the row is
 *   a pit 170 px under the plateau (doc: level with it). With the latch you
 *   did your echo's whole job yourself: bind W, thread your own shot from
 *   the mark, then run the row (tested: out at 971 with no echo). Timed,
 *   the shot must land while you're in the row. Your own best (a sweep of
 *   run-and-jump shots; fired as you fall off the plateau's end, x 2127)
 *   lights TC 114 ticks before you're out through G3 (0 of 1,237 shots that
 *   lit it got you out even with a 1.5 s door). Down at y 470 the row is out
 *   of TC's line: off an echo's head there you rise to a centre of y 311,
 *   and the line is 250–290. The doc's gutter plug is gone with it: your
 *   echo stays on the mark, and you wait for your band on the pad.
 * - Crushers snap arrows while they slam (`CrusherDef.snapsArrows`, a new
 *   engine flag; the doc relies on it). Engine crushers let every arrow
 *   through, so any tick threaded the row. Now a shot from the mark lights
 *   TC on 18 ticks of each 120 (mod 120 in [88, 105]).
 * - A held chain slips off W once you're out of reach
 *   (`CounterweightDef.slipsHeld`, a new engine flag): the doc's "a held
 *   chain is spent the moment you leave". An engine track weight stays put
 *   while its holder is out of reach, so you hooked W from the relay,
 *   walked on holding the chain and were through G1 (to x 1299) with no
 *   bind. With the slip no hold gets past x 986, against G1.
 * - W is a track counterweight on x 560 (the engine has no swinging
 *   hanger). It lifts G1 1:1 as it sinks; bound to the relay it hangs at the
 *   link's length from it. Unreeled, the bind is 347 px and W stays at rest
 *   (G1 shut); 10 ticks of reel make it 308 px and G1 rises 48 (tested).
 * - The relay guard is `relayJob` with two new optional engine fields
 *   (`heldAtEnd`, `shutAtEnd`, read by `ghostDoesUsefulWork`): first on PA
 *   before 20 s (doc 30 s), still on it when its recording ends and G1
 *   shut. A lone relay can hook W mid-jump and stand on PA holding it (G1
 *   up 122 px), which hands you lock B; the guard turns it away and the
 *   bot steps in. 20 s keeps every accepted relay's remainder inside the
 *   40 s a scripted check can play.
 * - The bot reaches PA at 2.87 s (doc 3.10 s); the whole foundry is iron
 *   (doc: the Riser's face), so no Anchor ring anywhere can stand in for
 *   the relay as a post.
 * - Left out: the Rift Fragment reward and the weekly-set wiring (no engine
 *   fields), the relay card's "holds the Post at x.xx s" line, the exit's
 *   "A" lamp, the drift ghost and the new art.
 */
export const DAILY_085: LevelDef = {
  id: 'daily-085-rift-relay',
  dayLabel: 'Daily 72 • The Rift Crown',
  title: 'Rift Relay',
  subtitle: 'The stranger is your step, your stand and your post.',
  bgKey: 'bg-gearwork-foundry',
  bgAssetUrl: 'assets/backgrounds/gearwork-foundry.jpg',
  width: 2880,
  height: 540,
  maxClones: 2,
  parAttempts: 25,
  parTimeMs: 20500,
  parMoves: 60,
  echoVault: false,
  corruption: true,
  relay: true,
  relayJob: {
    event: 'switch-on:pa',
    beforeTick: 1200,
    heldAtEnd: ['pa'],
    shutAtEnd: ['g1'],
  },
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: {
    tier: 3,
    ratchet: true,
    tempered: true,
    showArc: true,
    bind: true,
    quickRelease: true,
  },
  spawn: spawnOn(66, YARD),
  platforms: [
    // Screen 1: the yard, the notch (PA), the Riser and the girder.
    metal(block('rr-wall-w', 0, 0, 20)),
    metal(block('rr-yard', 20, YARD, 740)),
    metal(block('rr-notch', 760, NOTCH, 40)),
    metal(block('rr-riser', 800, PLATEAU, 1100)),
    metal(block('rr-girder', 520, 20, 540, 16)),
    // Screen 2: G1's lintel and the corridor's ceiling (the node hangs in it).
    metal(block('rr-lintel-1', 1000, 36, 40, 104)),
    metal(block('rr-ceiling', 1040, 100, 1820, 20)),
    // Screen 3: the pad, the row (stone under each crusher, tiles between),
    // the walkway, TC's block, G3 and its lintel.
    metal(block('rr-pad', 1900, ROW, 100)),
    metal(block('rr-k1', 2000, ROW, 40)),
    tile(2040),
    tile(2080),
    tile(2120),
    metal(block('rr-k2', 2160, ROW, 40)),
    tile(2200),
    tile(2240),
    tile(2280),
    metal(block('rr-k3', 2320, ROW, 40)),
    tile(2360),
    tile(2400),
    tile(2440),
    metal(block('rr-k4', 2480, ROW, 40)),
    metal(block('rr-walk', 2520, ROW, 340)),
    metal(block('rr-tc-block', 2600, 120, 60, 180)),
    metal(block('rr-lintel-3', 2700, 120, 40, 190)),
    {
      id: 'g3',
      x: 2700,
      y: 310,
      width: 40,
      height: 160,
      style: 'bridge',
      skin: 'portcullis',
      controlledBySwitchId: 'tc',
      behavior: 'retract',
    },
    metal(block('rr-wall-e', 2860, 0, 20)),
  ],
  switches: [
    {
      id: 'pa',
      x: 760,
      y: NOTCH,
      width: 40,
      color: 'amber',
      label: 'Post',
      wirePoints: [
        { x: 780, y: NOTCH },
        { x: 780, y: 520 },
        { x: 2814, y: 520 },
        { x: 2814, y: ROW },
      ],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  counterweights: [
    {
      id: 'w',
      x: 560,
      top: 155,
      bottom: 380,
      rest: 155,
      slipsHeld: true,
      pulleys: [
        { x: 560, y: 36 },
        { x: 1020, y: 36 },
      ],
    },
  ],
  gates: [{ id: 'g1', x: 1000, y: 140, width: 40, height: 160, liftedBy: 'w' }],
  riftFields: [
    {
      id: 'rf',
      rect: { x: 1280, y: 120, w: 320, h: 180 },
      strain: 'stall',
      mode: 'static',
      nodeAt: { x: 1290, y: 136 },
    },
  ],
  crushers: [
    crusher('k1', 2000, 0),
    crusher('k2', 2160, 41),
    crusher('k3', 2320, 82),
    crusher('k4', 2480, 98),
  ],
  targets: [{ id: 'tc', x: 2600, y: 270, ticks: 75, facing: 'left' }],
  exit: {
    x: 2780,
    y: ROW,
    width: 68,
    height: 86,
    requiredSwitchIds: ['pa'],
    requiresKey: false,
  },
  hints: [
    'The stranger never moves again. Stand on it, hook from it, bind to it.',
    'A held chain slips once you walk off. Bind the weight to something that won’t move.',
    'Your echo’s shot opens the last portcullis for a moment only. Be in the row when it lands.',
    'Count the gold glow, not the gap: the last crusher sets your band.',
  ],
};

/**
 * Clone 1 is the relay's job (the daily's bot fallback replays it). Clone 2
 * binds W to it, darkens the field and threads the door shot at 825 (mod
 * 120 = 105); you set off from the pad at 764 and are out at 965.
 */
export const DAILY_085_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      // The bot relay: into the notch onto PA, then still for good.
      roleLabel: 'Holds the Post',
      actions: [
        { kind: 'runTo', x: 786 },
        { kind: 'wait', ticks: 19 },
      ],
    },
    {
      roleLabel: 'Binds the weight to the relay, then threads the door shot',
      actions: [
        { kind: 'runTo', x: 700 },
        { kind: 'waitForSwitch', switchId: 'pa' },
        { kind: 'runTo', x: 745 },
        { kind: 'jumpTo', x: 776 },
        { kind: 'face', dir: -1 },
        { kind: 'chain', action: 'fire', up: true },
        { kind: 'chain', action: 'reel', ticks: 40 },
        { kind: 'runTo', x: 740 },
        { kind: 'face', dir: 1 },
        { kind: 'chain', action: 'bind' },
        { kind: 'runTo', x: 745 },
        { kind: 'jumpTo', x: 778 },
        { kind: 'jumpTo', x: 830 },
        { kind: 'runTo', x: 1148 },
        { kind: 'face', dir: 1 },
        { kind: 'fire', up: true },
        { kind: 'runTo', x: 1880 },
        { kind: 'waitUntil', tick: 823 },
        { kind: 'fire' },
        { kind: 'wait', ticks: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'runTo', x: 640 },
    { kind: 'waitUntil', tick: 340 },
    { kind: 'runTo', x: 745 },
    { kind: 'jumpTo', x: 778 },
    { kind: 'jumpTo', x: 830 },
    { kind: 'runTo', x: 1960 },
    { kind: 'waitUntil', tick: 764 },
    { kind: 'runTo', x: 2814 },
  ],
};
