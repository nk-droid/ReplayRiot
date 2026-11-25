import { COPYCAT_AUTOMATON } from '../bosses';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** The Automaton's pedestal (body centre x): the mirror of your spawn. */
const HOME_X = 1346;

/**
 * Daily 43 · Copycat Duel (plans/daily/challenges/daily_043.md), Week 7
 * day 1. The Copycat Automaton remixed: it copies inputs, mirrored, down a
 * brass thread to the oldest echo still playing, then the next, then you
 * (`copycat.ts`, `stepCopycatDuel`). When a recording ends the thread jumps
 * and its mirror face opens for 90 ticks: the only time an arrow breaks a
 * seal. Seals 1–2: a fall into its furnace (the crumble lid's pit). Seal 3:
 * an arrow in the open face. Seal 4, the Phase Break: a second fall while
 * the bellows plate is held.
 *
 * - Echo 1 is puppeteer 1: it walks right and jumps at tick 16, so the
 *   Automaton walks left, hops its step and stops on the lid (99); the lid
 *   gives way (129) and the cold furnace takes it (seals 1–2 at 171). It
 *   reassembles on its pedestal until 261. Echo 1 stands on the shutter
 *   plate; its 310-tick recording ends and the thread jumps to you at 311.
 * - Echo 2 walks onto the bellows plate, which lies on echo glass over the
 *   coal chute: recording it you fall through (the recording ends at your
 *   death, 65 ticks), but the echo stands on the glass. It ends long before
 *   echo 1, so it never takes the thread.
 * - You climb the gallery and loose a Stun Arrow at 282; it flies 650 px
 *   through the raised shutter into the open face at 348 (seal 3). From 401
 *   you hold the thread: walk right, jump, and it hops its step and stops on
 *   the regrown lid (522); the lid gives way and it falls into the lit
 *   furnace (564; seal 4 at 594). Jump the pit and walk into the portal on
 *   its pedestal at 672 (11.2 s).
 *
 * Changes from the doc:
 * - The bellows plate lies on echo glass over a coal chute (doc: plain
 *   floor). On the doc's plate one echo was enough (tested, 1438 ticks):
 *   with the face broken you pin it on its wall, hop it over its step while
 *   you stand against the gallery, so it walks on west through the open
 *   shutter to the gallery's far face; then you walk back onto the bellows
 *   and it walks east onto the regrown lid, which drops it into the lit
 *   furnace under your feet.
 * - The portal needs the shutter plate held (doc: no plate). It is what the
 *   doc's "the exit lies past the shutter" relies on: without it you could
 *   cross early while echo 1 held the shutter, and echo 1 could move on to
 *   the bellows. With it no single echo, still once its recording has ended
 *   (the only way the face opens), can be on the bellows at the hot fall
 *   and on the shutter plate at the end.
 * - No dais: it stands and reassembles on the floor (centre 1346, the
 *   mirror of your spawn's centre), its face 108 px up (its sprite's
 *   mirror), so a level shot from the gallery (top 340, as in the doc) meets
 *   it. The doc's dais would also give it a second wall to pin against.
 * - Its body is 44 × 130 with the runner's walk, jump (buffer, coyote,
 *   short hop) and gravity; its face must be turned toward you (an arrow
 *   meets its back plate first otherwise). It copies Fire only while it
 *   holds no re-thread: a mirrored bolt from its face, 600 px/s, 720 px.
 * - A thread jump while it falls or reassembles opens nothing (the doc's
 *   failure 5); a snagged echo stops holding the thread.
 * - Left out: the HUD slots' recording bars (the boss bar names who holds
 *   the thread and how long their recording has left), the scuff marks,
 *   the furnace lid re-forming as iron (you jump the open pit onto the
 *   step) and the Ember Tip reward.
 */
export const DAILY_043: LevelDef = {
  id: 'daily-043-copycat-duel',
  dayLabel: 'Daily 43 • Warden Rehearsals I',
  title: 'Copycat Duel',
  subtitle: 'Every recording is a turn on its strings.',
  bgKey: 'bg-moonlit-courtyard',
  bgAssetUrl: 'assets/backgrounds/moonlit-courtyard.png',
  width: 1440,
  maxClones: 2,
  parAttempts: 10,
  parTimeMs: 12000,
  parMoves: 16,
  echoVault: false,
  corruption: true,
  quiver: { stun: 3, resonance: 0 },
  boss: {
    boss: COPYCAT_AUTOMATON,
    x: HOME_X,
    y: 420,
    height: 130,
    faceLeft: true,
  },
  copycat: true,
  copycatDuel: {
    home: { x: HOME_X, y: 420 },
    lidId: 'c1-lid',
    bellowsId: 'p-bellows',
  },
  spawn: spawnOn(80, 420),
  platforms: [
    block('cd-wall-w', 0, 0, 25),
    block('cd-floor-l1', 25, 420, 175),
    // The bellows hang over the furnace's coal chute on echo glass: only
    // your past selves are light enough to work them.
    {
      id: 'cd-bellows-glass',
      x: 200,
      y: 420,
      width: 80,
      height: 20,
      style: 'stone',
      solidFor: 'echoes',
    },
    block('cd-floor-l2', 280, 420, 420),
    // The gallery: the firing step, its top level with the mirror face.
    block('cd-gallery', 560, 340, 120),
    // The copy shutter: an iron grate on the seam, up while its plate is held.
    {
      id: 'gate-shutter',
      x: 700,
      y: 140,
      width: 40,
      height: 280,
      style: 'bridge',
      controlledBySwitchId: 'p-shutter',
      behavior: 'retract',
    },
    block('cd-floor-m', 740, 420, 260),
    // The furnace lid: it crumbles under anyone standing on it.
    {
      id: 'c1-lid',
      x: 1000,
      y: 420,
      width: 120,
      height: 24,
      style: 'stone',
      crumble: true,
    },
    block('cd-step', 1120, 340, 80),
    block('cd-floor-r', 1200, 420, 215),
    block('cd-wall-e', 1415, 0, 25),
  ],
  switches: [
    {
      id: 'p-bellows',
      x: 200,
      y: 420,
      width: 80,
      color: 'amber',
      label: 'Bellows',
      wirePoints: [],
    },
    {
      id: 'p-shutter',
      x: 320,
      y: 420,
      width: 120,
      color: 'cyan',
      label: 'Shutter',
      wirePoints: [],
    },
  ],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [],
  key: null,
  // Its pedestal opens into the exit once it collapses (`copycat.ts`); the
  // portal draws through the shutter, so that plate must be held too.
  exit: {
    x: HOME_X,
    y: 420,
    width: 68,
    height: 86,
    requiredSwitchIds: ['p-shutter'],
    requiresKey: false,
  },
  hints: [
    'It copies your oldest echo still playing, then the next, then you, mirrored: your Right walks it left.',
    'When a recording ends the thread jumps and its mirror face opens for 1.5 s. Have the arrow already flying.',
    'Furnace once, face, then furnace again with the bellows working. The bellows sit on echo glass, and the portal needs the shutter up.',
  ],
};

/** Walk right and jump so the Automaton, mirrored, hops its step onto the lid. */
const drive = (): WaypointAction[] => [
  { kind: 'walk', dir: 1, ticks: 16 },
  { kind: 'jumpTo', x: 760 },
  { kind: 'runTo', x: 886 },
  // Stand still: the lid gives way under it and the lit furnace takes it.
  { kind: 'waitForCrumble', platformId: 'c1-lid', phase: 'gone' },
  { kind: 'wait', ticks: 10 },
  // Jump the open pit onto its step, and walk into the portal.
  { kind: 'runTo', x: 985 },
  { kind: 'jumpTo', x: 1160 },
  { kind: 'runTo', x: HOME_X, maxTicks: 200 },
];

export const DAILY_043_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Puppeteer 1: drops it in the cold furnace, keeps the shutter',
      actions: [
        { kind: 'walk', dir: 1, ticks: 16 },
        { kind: 'jumpTo', x: 300 },
        { kind: 'runTo', x: 380 },
        { kind: 'waitUntil', tick: 310 },
      ],
    },
    {
      roleLabel: 'Works the bellows',
      actions: [
        { kind: 'runTo', x: 240 },
        { kind: 'waitUntil', tick: 90 },
      ],
    },
  ],
  finalPlayer: [
    // Over the bellows' glass, up onto the gallery.
    { kind: 'runTo', x: 170 },
    { kind: 'jumpTo', x: 320 },
    { kind: 'runTo', x: 530 },
    { kind: 'jumpTo', x: 660 },
    // Loose it a second before echo 1's recording runs out.
    { kind: 'waitUntil', tick: 280 },
    { kind: 'fire' },
    // Its face is open, so it ignores you: back up the gallery.
    { kind: 'waitUntil', tick: 330 },
    { kind: 'runTo', x: 600 },
    { kind: 'face', dir: 1 },
    // You hold the thread: walk it over its step onto the lid and stop.
    { kind: 'waitUntil', tick: 401 },
    ...drive(),
  ],
};
