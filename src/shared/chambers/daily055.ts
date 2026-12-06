import { gearHound } from '../hounds';
import type { LevelDef } from '../levels';
import type { LevelSolutionScript, WaypointAction } from '../presets';
import { block, spawnOn } from './build';

/** Floor tops. The tide climbs from 540 at 14 px/s: each floods in turn. */
const QUAY = 416; // floods 8.9 s
const JETTY = 436; // 7.4 s
const CRANE = 360; // 12.9 s
const PIT = 350; // 13.6 s
const MOLE = 260; // 20.0 s

/** The winch pit in the breakwater's back, under its grate. */
const PIT_X = 2000;
/** The sea-gate. */
const GATE_X = 2700;
/** Where you stand on the jetty's lip to fire and hook ring 1. */
const LIP = 1140;

/**
 * Daily 55 · Tidal Clock (plans/daily/challenges/daily_055.md), Week 8 day 6.
 * A storm tide, live from the seabed's arc node, climbs the harbor at
 * 14 px/s from the first tick, and every floor floods on its own clock:
 * the jetty at 7.4 s, the quay at 8.9 s, the crane deck at 12.9 s, the
 * winch pit at 13.6 s, the breakwater at 20 s. Every echo you send ends in
 * the water; its work has to outlast it.
 *
 * - Echo 1, the road crew: cuts the drawbridge's rope with a 45° shot from
 *   the quay (the bridge is down at 179) and walks to the quay's end. As
 *   the braced gear hound reaches the jetty's east end it fires a Heavy
 *   Arrow the length of the jetty (about 650 px): the hound is thrown
 *   off the end into gap B (338). It drowns on the quay at 8.9 s.
 * - Echo 2, the pathfinder: follows the hound along the jetty under the
 *   net shed, then from the lip fires Anchor ring 1 into the crane's low
 *   beam, swings across gap B onto the crane deck, fires ring 2 into the
 *   jib's head and hauls over gap C onto the breakwater. It drops through
 *   the grate into the winch pit, hooks the winch, reels the sea-gate up
 *   60 px and ties the chain off at the pit post (770). It can't climb out
 *   (nobody rises through a grate) and drowns at 13.6 s; the tie holds the
 *   gate up.
 * - You: right behind the pathfinder. Hook its ring 1 as it bites (the
 *   jetty floods 0.5 s later), swing, hook ring 2, haul, jump the pit and
 *   walk under the sea-gate it left open into the portal (913, 15.2 s).
 *
 * Changes from the doc:
 * - **The braced hound** (engine, `HoundDef.minFlight`): a Stun or Heavy
 *   Arrow that meets it before flying 640 px glances off its plating and
 *   snaps. The doc's hound could be thrown by anyone: with it, the
 *   pathfinder shot it point-blank from the jetty behind it, and one echo
 *   and you cleared the chamber (tested, 929 ticks). Now only a long shot
 *   from the quay's end throws it, and whoever stays back to make it can't
 *   get off the jetty before it floods: an echo that shoots and then runs
 *   for the lip is there with its hook still in the air when the jetty
 *   floods (446, tested), so the road crew can't also be the winder. You
 *   can't be the road crew either: the pathfinder records before you and
 *   would meet a live hound.
 * - **The winch pit** replaces the plate on the sunken step. The doc's
 *   trap (the plate's echo drowns, the gate slams) needs a gate held by a
 *   plate *or* a tie, which no door does. Here the sea-gate is a winched
 *   portcullis (a Heavy-load handle on the pit's wall, weight 2: one Chain
 *   III reel lifts it, one taut chain holds it), and the handle is only in
 *   reach from inside the pit, under a grate nobody climbs back through.
 *   A winder who holds the chain drowns at 13.6 s and the gate drops (827,
 *   tested); you reach the gate at 15 s. Only a chain tied to the pit post
 *   holds it. You can't wind it (you'd be trapped), so the winder is an
 *   echo.
 * - Heights: the quay is 20 px over the jetty (doc: 20 under) so a level
 *   shot from the quay meets the hound over the jetty's top; the jetty is
 *   at 436 (doc 400) so it floods 0.5 s after you hook ring 1, before any
 *   long shooter can hook it.
 * - The net shed over the jetty (x 800–1110, its underside 70 px over the
 *   planks): nobody jumps over the hound to get in front of it. Under it
 *   you're caught mid-jump (tested); in the open a runner sailed over it.
 * - The hound walks 80 px/s (doc 100) in a band from 890, turning east
 *   there at 2.6 s, before the bridge can be down (2.7 s at the earliest):
 *   it never faces the bridge while you can stand on it, so nobody baits a
 *   charge into the deck's end and walks past it dazed. From 890 it is out
 *   of a chain's reach of the quay while the bridge is up: the hook falls
 *   short (tested; with its band from 800 a reel dragged it off the
 *   jetty's open end).
 * - The bridge's rope runs level from its top to an anchor at x 560 (doc:
 *   45° to (720, 60)); ring 1's beam is at x 1330–1410, y 160–180, so a
 *   45° Anchor from the lip (x 1140) bites it and the hook reaches it.
 * - Left out: the tide posts' clock faces and the cyan gauge line, the
 *   Aegis Pip reward.
 */
export const DAILY_055: LevelDef = {
  id: 'daily-055-tidal-clock',
  dayLabel: 'Daily 55 • Deep Water',
  title: 'Tidal Clock',
  subtitle: 'Your helpers drown. Their work must not.',
  bgKey: 'bg-sunken-clock-harbor',
  bgAssetUrl: 'assets/backgrounds/sunken-clock-harbor.jpg',
  width: 2880,
  maxClones: 2,
  parAttempts: 15,
  parTimeMs: 16000,
  parMoves: 26,
  echoVault: false,
  corruption: true,
  quiver: { stun: 5, resonance: 2, anchor: 2, heavy: 2 },
  chain: { tier: 3, bind: true, quickRelease: true, showArc: true },
  spawn: spawnOn(80, QUAY),
  platforms: [
    block('tc-wall-w', 0, 0, 25),
    block('tc-quay', 25, QUAY, 475),
    block('tc-jetty', 780, JETTY, 420),
    // The net shed over the jetty: 70 px of headroom, too little to jump
    // the hound. Its lip (x 1110–1200) is open sky for ring 1.
    block('tc-shed', 800, 0, 310, JETTY - 70),
    block('tc-crane', 1440, CRANE, 200),
    block('tc-mole', 1840, MOLE, PIT_X - 1840),
    block('tc-pit', PIT_X, PIT, 100),
    // The winch pit's grate: you drop through it, nobody climbs back.
    {
      id: 'tc-grate',
      x: PIT_X,
      y: MOLE,
      width: 100,
      height: 10,
      style: 'ledge',
      oneWay: 'down',
    },
    block('tc-mole-2', PIT_X + 100, MOLE, 2855 - PIT_X - 100),
    block('tc-wall-e', 2855, 0, 25),
    // The crane's timber: its jib (ring 2 bites its underside) and the low
    // beam over gap B (ring 1).
    {
      id: 'tc-jib',
      x: 1320,
      y: 60,
      width: 620,
      height: 40,
      style: 'stone',
      material: 'wood',
    },
    {
      id: 'tc-jib-low',
      x: 1330,
      y: 160,
      width: 80,
      height: 20,
      style: 'stone',
      material: 'wood',
    },
    // The sea-gate's head: nobody passes over it.
    { ...block('tc-gatehead', GATE_X - 10, 0, 40, 100), material: 'metal' },
  ],
  gates: [
    {
      id: 'sea-gate',
      x: GATE_X,
      y: 100,
      width: 20,
      height: 160,
      liftedBy: 'gate-winch',
    },
  ],
  pulleys: [
    {
      // The winch handle on the pit's east wall, at a winder's hand.
      id: 'gate-winch',
      x: PIT_X + 92,
      y: PIT - 19,
      load: {
        kind: 'heavy',
        id: 'sea-gate',
        weight: 2,
        travelPx: 60,
        toward: { x: PIT_X + 30, y: PIT - 19 },
        via: [
          { x: PIT_X + 96, y: MOLE - 24 },
          { x: GATE_X + 10, y: 70 },
        ],
      },
    },
  ],
  posts: [{ id: 'pit-post', x: PIT_X + 30, y: PIT }],
  drawbridges: [
    {
      id: 'tc-bridge',
      hingeX: 780,
      y: QUAY,
      length: 280,
      side: -1,
      // Its rope runs level from its top to an anchor over the quay.
      anchor: { x: 560, y: QUAY + 11 - 280 },
    },
  ],
  water: [
    {
      id: 'tc-tide',
      x: 25,
      y: 0,
      width: 2830,
      height: 540,
      lethal: 'electric',
      rise: { pxPerSec: 14, startTick: 0 },
    },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [],
  sentinels: [
    {
      // Heading west at first; it turns east at 890 at 2.6 s.
      ...gearHound({
        id: 'tc-hound',
        x: 1098,
        y: JETTY,
        minX: 890,
        // Past the jetty's end: a Heavy Arrow can throw it off (it still
        // turns at the edge on patrol).
        maxX: 1240,
        speed: 80,
      }),
      hound: { dir: -1, minFlight: 640 },
    },
  ],
  key: null,
  exit: {
    x: 2780,
    y: MOLE,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'The tide is live and it never stops. Every floor floods on its own clock: the jetty first.',
    'The hound is braced: only an arrow that has flown the length of the jetty throws it. Whoever makes that shot stays behind.',
    'Only someone down in the winch pit can raise the sea-gate, and nobody climbs out. Tie the chain to the post: a held chain lets go when its holder drowns.',
  ],
};

/** Hook ring 1 at 45°, reel, swing over gap B and let go onto the crane deck. */
const swingToCrane: WaypointAction[] = [
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 50 },
  { kind: 'waitForSwing', dir: 1, angleDeg: 10 },
  { kind: 'chain', action: 'release' },
];

/** Hook ring 2 at 45° from the crane deck's lip and haul onto the breakwater. */
const haulToMole: WaypointAction[] = [
  { kind: 'chain', action: 'fire', up: true },
  { kind: 'chain', action: 'reel', ticks: 60 },
  { kind: 'chain', action: 'release' },
];

/** Behind the hound, at a distance, until the road crew's shot throws it. */
const followHound = (x: number): WaypointAction[] => [
  { kind: 'runTo', x: 480 },
  { kind: 'waitForDrawbridge', id: 'tc-bridge' },
  { kind: 'waitForHound', id: 'tc-hound', dir: 1, x: 895 },
  { kind: 'runTo', x },
  { kind: 'waitForSentinel', sentinelId: 'tc-hound', x: 1180, maxTicks: 200 },
];

/** Echo 1: the rope, then the long Heavy shot down the jetty. */
const ROAD_CREW: WaypointAction[] = [
  { kind: 'runTo', x: 312 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true },
  { kind: 'runTo', x: 460 },
  { kind: 'waitForHound', id: 'tc-hound', dir: 1, x: 1032 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', arrow: 'heavy' },
  { kind: 'wait', ticks: 200 },
];

/** Echo 2: both rings, then the winch, tied. */
const PATHFINDER: WaypointAction[] = [
  ...followHound(1080),
  { kind: 'runTo', x: LIP },
  { kind: 'fire', up: true, arrow: 'anchor' },
  { kind: 'wait', ticks: 15 },
  ...swingToCrane,
  { kind: 'runTo', x: 1625 },
  { kind: 'face', dir: 1 },
  { kind: 'fire', up: true, arrow: 'anchor' },
  { kind: 'wait', ticks: 18 },
  ...haulToMole,
  // Through the grate into the pit, beside the post.
  { kind: 'runTo', x: PIT_X + 30, maxTicks: 200 },
  { kind: 'face', dir: 1 },
  { kind: 'chain', action: 'fire' },
  { kind: 'chain', action: 'reel', ticks: 14 },
  { kind: 'chain', action: 'tie' },
  { kind: 'wait', ticks: 120 },
];

export const DAILY_055_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Road crew: the rope, then the long Heavy shot',
      actions: ROAD_CREW,
    },
    {
      roleLabel: 'Pathfinder: rings 1 and 2, then ties the gate in the pit',
      actions: PATHFINDER,
    },
  ],
  finalPlayer: [
    ...followHound(1040),
    { kind: 'runTo', x: LIP - 4 },
    // The hook bites ring 1 just as it lands.
    { kind: 'waitUntil', tick: 397 },
    { kind: 'face', dir: 1 },
    ...swingToCrane,
    { kind: 'runTo', x: 1625 },
    { kind: 'waitUntil', tick: 572 },
    { kind: 'face', dir: 1 },
    ...haulToMole,
    { kind: 'runTo', x: PIT_X - 30, maxTicks: 200 },
    { kind: 'jumpTo', x: PIT_X + 140 },
    { kind: 'runTo', x: 2810, maxTicks: 300 },
  ],
};
