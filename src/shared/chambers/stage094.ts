import type { LevelDef, PlatformDef } from '../levels';
import type { LevelSolutionScript } from '../presets';
import { block, ledge, spawnOn } from './build';

/** Iron-clad (Anchor Arrows snap on it). */
const iron = (p: PlatformDef): PlatformDef => ({ ...p, material: 'metal' });

/** Echo 1 walks through lv1 (V1: the clean load SW → SE) on this tick. */
const T_V1 = 210;

/**
 * Stage 94 · The Overflow (plans/campaign/stages/stage_094.md), a vault
 * (9 gold fragments from the Drowned Works). Four cisterns, two loads,
 * three valves (`cisterns.ts`): every flip of a valve's lever moves a load
 * through it if exactly one side holds one. The clean load C has to lift
 * you up SW's shaft and then to NE's balcony (SW → SE → NE: V1, then V3);
 * the live load L can only drop out of NW into SW once C has left (V1,
 * then V2).
 *
 * - Echo 1 walks SW's bed east through D1 into the dry SE, waits a moment
 *   short of lv1, walks through it at 210 (V1: C SW → SE), then on through
 *   the filling SE and through lv3 at 363 (V3: C SE → NE).
 * - Echo 2 swims west under the curtain wall, up the gap and onto the
 *   valve alcove's perch (~200), and walks left through lv2 as soon as SW
 *   starts draining (221; V2: L NW → SW). It stands over the live water.
 * - You swim up to the step under the hatch (~180) before V1 drains SW,
 *   wait for NW to drain (341, 2.7 s), climb the nook and the hatch, cross
 *   NW, swim NE (full at 483) to C_NE, which its guide current carried to
 *   the balcony's edge while NE filled, and step up. Exit at ~12.3 s.
 *
 * Changes from the doc (each closes a route found in the cheese hunt, or
 * keeps an owner's rule):
 * - No echo dies. The doc's lv2 stood on SW's floor and the live load
 *   shattered whoever flipped it; lv2 now stands on a perch in a walled
 *   valve alcove at SW's west end (curtain wall x 240–280 down to 40 px
 *   under the full line; perch top 30 px over it), above the live water.
 * - The alcove is what needs two echoes. It's reachable only by swimming
 *   while SW holds the clean load, so lv2's flipper is up there before V1,
 *   lv1's flipper is at floor level in SE (or SW, through D1) at V1, and
 *   you're on the step: three bodies. With the doc's floor lever one echo
 *   did lv1 and lv3, then lv2 last (dying, or by a level arrow through D1).
 *   No arrow (or 45° hook) from outside the alcove reaches lv2 (tested).
 * - No crate C_SW: a fixed iron step 30 px over SW's full line under the
 *   nook replaces it. Standing on a floating crate is safe over live water,
 *   so you could work lv1 and lv3 yourself, ride C_SW down as SW drained
 *   and back up on the live refill, and need one echo.
 * - Valves flow at 180 px/s (doc 120) so your wait on the step is 2.7 s
 *   (NW drains in 2 s); the guide current is 120 px/s (doc 70) to match
 *   NE's faster fill, and C_NE stops at x 1240 exactly.
 * - You spawn at x 600 (doc 300), so echo 1's walk to lv1 along the bed
 *   doesn't hold everyone up.
 * - Every wall, slab, ledge and the balcony is iron (Anchor Arrows snap): no
 *   anchor haul up a cistern wall or onto the balcony.
 * - The floor runs under D1 (the doc's two floor blocks left it open); the
 *   nook is 10 px thick, flush with the slab's underside.
 * - Vaults hide no gold fragment. Left out: the first-clear Spirit Ink and
 *   silver map fragment, painted valve arrows and pipe art (the valve plates,
 *   lamps, gauges, gurgle and live crackle are code-drawn by
 *   `CisternRenderer`).
 */
export const STAGE_094: LevelDef = {
  id: 'the-overflow',
  dayLabel: 'Lv 94 • Vault • Aqueduct',
  title: 'The Overflow',
  subtitle: 'Two loads of water. One of them is live.',
  bgKey: 'bg-neon-aqueduct',
  bgAssetUrl: 'assets/backgrounds/neon-aqueduct.jpg',
  width: 1920,
  height: 1080,
  maxClones: 2,
  vaultUnlock: { region: 5, goldFragments: 9 },
  parAttempts: 3,
  parTimeMs: 14000,
  parMoves: 24,
  echoVault: true,
  corruption: true,
  quiver: { stun: 4, resonance: 2, anchor: 2 },
  chain: { tier: 2, ratchet: true },
  spawn: spawnOn(600, 1040),
  platforms: [
    iron(block('ov-wall-w', 0, 0, 40, 1080)),
    iron(block('ov-wall-e', 1880, 0, 40, 1080)),
    iron(block('ov-floor', 40, 1040, 1840, 40)),
    // The middle wall: door D (NW–NE) at y 420–500, door D1 (SW–SE) at
    // y 960–1040.
    iron(block('ov-mid-top', 920, 0, 80, 420)),
    iron(block('ov-mid', 920, 500, 80, 460)),
    // The slab: NW's floor and SW's ceiling, with the hatch at x 480–560.
    iron(block('ov-slab-a', 40, 500, 440, 60)),
    iron(block('ov-slab-b', 560, 500, 360, 60)),
    iron(block('ov-ne-floor', 1000, 500, 880, 60)),
    // The shaft: a step 30 px over SW's full line, the nook in the hatch.
    iron(ledge('ov-step', 480, 610, 80)),
    iron({ ...ledge('ov-nook', 480, 550, 80), height: 10 }),
    // The valve alcove: a curtain wall to 40 px under SW's full line, and
    // the perch lv2 stands on.
    iron(block('ov-curtain', 240, 560, 40, 120)),
    iron(block('ov-perch', 40, 610, 160, 430)),
    iron(block('ov-balcony', 1280, 100, 200, 20)),
  ],
  water: [
    { id: 'w-nw', x: 40, y: 140, width: 880, height: 360 },
    { id: 'w-ne', x: 1000, y: 140, width: 880, height: 360, startY: 500 },
    { id: 'w-sw', x: 40, y: 640, width: 880, height: 400 },
    { id: 'w-se', x: 1000, y: 640, width: 880, height: 400, startY: 1040 },
  ],
  cisterns: [
    { id: 'nw', waterId: 'w-nw' },
    { id: 'ne', waterId: 'w-ne' },
    { id: 'sw', waterId: 'w-sw' },
    { id: 'se', waterId: 'w-se' },
  ],
  loads: [
    { id: 'C', at: 'sw' },
    { id: 'L', at: 'nw', lethal: 'electric' },
  ],
  valves: [
    { id: 'V1', a: 'sw', b: 'se', leverId: 'lv1', ratePxPerSec: 180 },
    { id: 'V2', a: 'nw', b: 'sw', leverId: 'lv2', ratePxPerSec: 180 },
    { id: 'V3', a: 'ne', b: 'se', leverId: 'lv3', ratePxPerSec: 180 },
  ],
  currents: [
    {
      id: 'ov-guide',
      x: 1040,
      y: 140,
      width: 220,
      height: 360,
      vx: 120,
      activeWhileFilling: 'w-ne',
    },
  ],
  levers: [
    { id: 'lv1', x: 1200, y: 1040, state: 'right' },
    { id: 'lv2', x: 100, y: 610, state: 'left' },
    { id: 'lv3', x: 1600, y: 1040, state: 'right' },
  ],
  switches: [],
  lasers: [],
  spikes: [],
  crates: [{ id: 'ov-cne', x: 1040, y: 460, size: 40 }],
  sentinels: [],
  key: null,
  exit: {
    x: 1400,
    y: 100,
    width: 68,
    height: 86,
    requiredSwitchIds: [],
    requiresKey: false,
  },
  hints: [
    'Every flip of a valve lever moves a load if exactly one side holds one.',
    'The clean load lifts you twice: up the shaft, then to the balcony.',
    'The live load can only go where the clean load has left.',
  ],
};

export const STAGE_094_SOLUTION: LevelSolutionScript = {
  clones: [
    {
      roleLabel: 'Works V1 (clean load SW → SE), then V3 (SE → NE)',
      actions: [
        { kind: 'runTo', x: 1140 },
        { kind: 'waitUntil', tick: T_V1 - 10 },
        { kind: 'runTo', x: 1240 },
        { kind: 'runTo', x: 1640 },
      ],
    },
    {
      roleLabel: 'Waits on the perch, works V2 (live load NW → SW)',
      actions: [
        { kind: 'swimTo', x: 214, feetY: 730, until: 'there' },
        { kind: 'swimTo', x: 160 },
        { kind: 'waitForWater', id: 'w-sw', below: 641 },
        { kind: 'runTo', x: 60 },
      ],
    },
  ],
  finalPlayer: [
    { kind: 'swimTo', x: 520 },
    { kind: 'waitForWater', id: 'w-nw', below: 500 },
    { kind: 'jump' },
    { kind: 'jumpTo', x: 620 },
    { kind: 'runTo', x: 990 },
    { kind: 'swimTo', x: 1260 },
    { kind: 'jumpTo', x: 1330 },
    { kind: 'runTo', x: 1400 },
  ],
};
