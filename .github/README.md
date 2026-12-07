# Replay Riot

**Team up with your past selves to escape the Clocktower.**

Replay Riot is a time-clone puzzle platformer that runs right inside Reddit posts. Every attempt you make is recorded. Rewind, and your earlier runs play back beside you as **echoes**. They hold switches, become steps, short out lasers and get eaten by sentinels while you make it to the exit.

<p align="center">
  <img src="../docs/media/overview.gif" width="800" alt="Replay Riot: a runner records an attempt, rewinds, and escapes while its echo holds the way open" />
</p>

<p align="center">
  <img alt="Built on Reddit Devvit Web" src="https://img.shields.io/badge/Reddit-Devvit%20Web-FF4500?logo=reddit&logoColor=white" />
  <img alt="Phaser 4" src="https://img.shields.io/badge/Phaser-4-8A2BE2" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" />
  <img alt="License: BSD-3-Clause" src="https://img.shields.io/badge/license-BSD--3--Clause-blue" />
</p>

<p align="center">
  <b>150 campaign chambers</b> · <b>24 bosses</b> · <b>a new daily challenge every day</b> · <b>15 heroes</b> · <b>16 relics</b> · <b>player-made chambers</b>
</p>

---

## How it plays

1. **Attempt 1: do one job.** Run to a pressure plate, a ledge you can't reach alone, or straight into a trap. Then press **Record** (`R`).
2. **Rewind.** The chamber resets, and the run you just made becomes an echo. Your echo replays it frame for frame.
3. **Escape together.** While your echo holds the door, you grab the Chrono-Key and run for the exit. Hard chambers need two echoes working in sync.

Fewer attempts and a faster time earn more stars. Clear within the chamber's par attempts and par time for three stars. One extra attempt still earns two.

## Your echoes

Echoes are solid and mortal, so every run you record is a tool:

| Trick | What it does |
| --- | --- |
| **Hold the way** | An echo standing on a pressure plate or timer button keeps its door open for as long as its recording stays there. One walking through a lever flips it. |
| **Echo step** | Stand on an echo's head to reach higher. A walking echo carries you, and echoes stack into towers. |
| **Stone step** | An echo that falls on spikes turns to stone. A statue is safe to stand on and weighs down plates. |
| **Short circuit** | An echo that runs into a laser shatters and shorts it out for two seconds. |
| **Sentinel food** | A sentinel that catches an echo eats it and falls asleep for three seconds. |
| **Bait** | Hounds charge it, ferals chase it, bosses aim at it. |
| **Second pair of hands** | Echoes replay everything you did: their arrows fly again, and their chains hook and tie again. |

Each echo replays your inputs exactly, not your path, so if the world it runs through has changed, it can end up somewhere new. In later regions, an echo dragged too far off its recorded path **snags** in a paradox. Most chambers give you up to two echoes. On relay days, another Redditor's ghost takes one slot.

## Hurdles

The Clocktower keeps finding new ways to stop you. Each region brings its own:

| Kind | What you'll face |
| --- | --- |
| **Traps** | Spikes, steady and pulsing lasers, crumbling ledges, cracking glass, pendulum blades, crushers, tripwires wired to arrow-firing gargoyles, rolling boulders, live water. |
| **Enemies** | Sentinels, gear hounds that leap at ledges, tick mites, chime bats, iron rooks, bolt turrets, and ferals: corrupted echoes that hunt you. |
| **Machines** | Plates and heavy plates that need two bodies, levers, hourglass timers, lifts, gear platforms, carts, conveyors, spring pads, drawbridges, pulleys, sluice locks, winches, drive gears, portal rings, mirrors and prisms. |
| **Elements** | Tides and currents, ice that slides blocks into each other, darkness lit only by lanterns, eclipses, updraft vents, haste fields, night blooms that open on a clock, magnetism, fire and clock bombs. |
| **Glass** | **Echo glass** holds your echoes but not you. **Now glass** holds you but not your echoes. |
| **Corruption** | Rift fields freeze echoes into stone. The **Loop** strain makes an echo repeat its last two seconds forever, **Mirror** swaps its left and right, and **Feral** turns it against you. Lamps and Resonance Arrows purify them. |

### Tools you earn

| Tool | Found in | What it adds |
| --- | --- | --- |
| Meridian Bow | Lv 23 | Stun Arrows: put enemies to sleep, cut ropes, light bullseyes, bank shots off mirrors. |
| Gaol Chain | Lv 37 | Throw a hook, reel things in or haul yourself, tie off to posts, swing from rings. |
| Echo Vault | Lv 59 | Jump off an echo in mid-air. |
| Resonance Arrow | Lv 72 | Purifies corrupted echoes at range and destroys rift motes. |
| Chain II | Lv 80 | A stronger chain that reels in iron. |
| Anchor Arrow | Lv 83 | Turns into a chain ring wherever it sticks in wood or stone. |
| Heavy Arrow | Lv 111 | Shatters ice and glass and knocks enemies back. |
| Bind | Frozen Spire | Ties any two things together with a second hook. |
| Quick-Release | Lv 126 | Recalls a tied chain from anywhere. |

## The campaign

150 hand-built chambers climb the Clocktower region by region. Most regions end in a boss and hide a vault. Every chamber ships with a scripted solution, and tests check that each solution needs every echo it uses.

| Chambers | Region | Introduces | Boss |
| --- | --- | --- | --- |
| 1–16 | Moonlit Courtyard · Clockmaker's Workshop | Echoes, crates, spring pads, lasers, sentinels, beacons | The Copycat Automaton · The Lagwarden |
| 17–23 | Starlit Reach · Observatory | Tripwires, gargoyle arrows, drawbridges, cracking glass | The Orrery Archer |
| 24–30 | Moonlit Rooftops | Bow shots, chime bats, tick mites, ropes | The Rewind Wraith |
| 31–36 | Pendulum Gallery | Pendulum blades, statues, gear rides | The Stoneheart Knight |
| 37–44 | Foundry | The Gaol Chain, pulleys, counterweights | Shacklejaw · The Ironchain Gaoler |
| 45–51 | Storm Engine Belfry | Iron weights, live wires, cannons, bombs | The Magnet Prior |
| 52–58 | Hourglass Vault | Timer buttons, arrow slits, crushers | The Hourglass Leech |
| 59–66 | Phantom Catacombs | Corruption, purifying lamps, Loop echoes | The Hollow Twin · The Gravebound Bishop |
| 67–73 | Hall of Mirrors | Mirrors, portal rings, ferals | The Mirror Matron |
| 74–80 | Arcane Archives | Chain bridges, tethered ferals, gear hounds | The Echo Thief |
| 81–88 | Sunken Clock Harbor | Swimming, tides, currents, live water | The Slowtide Abbot |
| 89–95 | Neon Aqueduct | Sluice locks, stone blocks, rising floods | The Leaden Collector |
| 96–102 | Bell Sanctum | Bells, winches, counterweight lifts, the Memory Echo | The Bellringer of Reversal |
| 103–110 | Crystal Caverns | Prisms, darkness, iron rooks, turrets | The Lantern Shepherd |
| 111–118 | Frozen Spire | Ice, curling blocks, binds, boulders | The Twinswap Jesters · The Stutter Choir |
| 119–126 | Moonbloom Conservatory | Night blooms, updraft vents | The Phase Duchess |
| 127–134 | Rift Bridge | Echo glass and now glass, haste fields, drive gears | The Quickhand Regent |
| 135–142 | Eclipse Gate | Eclipses, moon lattices, gate seals | The Paradox Seer |
| 143–149 | Sovereign Throne | One-way grates, keys that return, frozen echoes | Wardens' Reprise · The Sovereign of Hours |
| 150 | The Undertime | Everything | **The Last Echo** |

<p align="center">
  <img src="../docs/media/boss.jpg" width="720" alt="A Replay Riot boss fight" />
</p>

**Bosses** mostly fight in phases, and each phase is cleared and saved on its own. Every boss bends time differently:
- the Lagwarden freezes your echoes on a beat;
- the Rewind Wraith pulls the world back three seconds, but not you;
- the Paradox Seer strikes wherever your echoes' recordings say they'll be;
- the Sovereign of Hours fights in four hours with one arrow each.

Each exit seal is chained to the boss. Break them all to bring it down.

**Vaults and secrets.** There are 16 vault chambers, each locked behind Gold Fragments hidden across its part of the tower; 88 chambers hide a fragment. 14 Spirit Ink caches are hidden too.

## Heroes and relics

Clearing chambers unlocks heroes and relics in your **Collection**. All heroes share the same movement and collision rules, and your echoes take on your hero's look.

<p align="center">
  <img src="../docs/media/collection.jpg" width="720" alt="The Collection page with heroes and relics" />
</p>

| Hero | Unlock |
| --- | --- |
| Hooded Runner · Neon Cyber-Cat · Chrono Mage · Void Rift Knight | Available from the start |
| Starfall Fox | Clear Lv 3 |
| Clockwork Automaton | Clear Lv 8 |
| Brass Hare | Clear Lv 12 |
| Pumpkin Trickster (Halloween) | Clear Lv 16 |
| Midnight Witch (Halloween) | Clear Lv 21 |
| Pocket Golem | Clear Lv 36 |
| Ember Scout | Clear Lv 44 |
| Tide Runner | Clear Lv 88 |
| Frost Warden | Clear Lv 118 |
| Bloom Keeper | Clear Lv 124 |
| Crowned Sovereign | Clear Lv 150 |

**Relics** are trophies from each stretch of the climb. They show up in your Collection and don't change gameplay.

| Relic | Unlock | Relic | Unlock |
| --- | --- | --- | --- |
| Echo Hourglass | Lv 1 | Chrono Prism Shard | Lv 58 |
| Grand Sovereign Key | Lv 16 | Mirror Charm | Lv 68 |
| Astral Relay Compass | Lv 21 | Arcane Grimoire | Lv 80 |
| Pendulum Sigil | Lv 24 | Tide Pearl | Lv 88 |
| Starlight Lens | Lv 36 | Alchemical Vial | Lv 102 |
| Foundry Core | Lv 44 | Phantom Lantern | Lv 110 |
| Lodestone Heart | Lv 51 | Frost Medallion | Lv 118 |
| Moonbloom Seed | Lv 126 | Sovereign Crown | Lv 150 |

Halloween outfits can be earned all year.

## Built for Reddit

### Daily challenges

A new daily chamber opens every day at 00:05 UTC, with its own post and leaderboard. Past dailies stay open for practice.

<p align="center">
  <img src="../docs/media/daily.jpg" width="720" alt="The daily challenges carousel" />
</p>

- **A climb in difficulty.** Dailies get harder as the days go on, through four tiers: Novice, Adept, Expert and Master.
- **15 themes**, each with its own kit: Echo Works, Lightworks, Echo Drills, Wind-Up Menagerie, Links of Iron, Iron & Tide, Volley, Hunting Season, Scarcity, Static Bloom, Deep Water, Hall of Glass, Frost & Bloom, Clockwork Gauntlet and The Rift Crown.
- **The board** ranks fewer clones first, then the faster time.
- **Relay days.** Echo slot 1 holds a ghost recorded by another Redditor: the most-upvoted ghost that actually does a job when it replays alone.

### Community

- **Ghosts & Ranks.** Every chamber has a leaderboard, and you can watch any run on it as a replay. Upvote helpful ghosts, or recruit one into your own run.
- **Live scoreboard.** A stickied comment on each daily post updates as the top five change. At the end of the day it becomes the final results, with a link to the next day's chamber.
- **Share to the thread.** Post your clone or star scorecard to the post's comments in one tap.
- **Flair.** Streak and clear-count flair, such as `⏳ 7-Day Riot | 🏁 12 Clears`. It never replaces flair you or a moderator set, and it can be turned off in Settings.

### Create your own chambers

The **Create** editor is a 24×13 grid of stone, one-way ledges, switches, lasers, the start and the exit.
- To publish, you have to beat your own chamber first. The server replays that run before it creates the post, so every published chamber is provably solvable.
- Each published chamber gets its own Reddit post, a leaderboard, a clear counter and a "Watch Creator's Run" spoiler.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | `A` `D` or `←` `→` | ◀ ▶ buttons |
| Jump (hold for higher) | `W`, `↑` or `Space` | Jump button |
| Record an echo and rewind | `R` (undo with `U`) | Record |
| Fire the bow (tap: level, hold: 45°) | `F` | Bow button |
| Swap arrow type | `Q` | Swap button |
| Chain: throw, hold to reel, tap to tie or let go | `E` (hold Jump to throw at 45°) | Chain button |
| Restart with no echoes | Full Reset button | ↺ button |

On phones the game always plays in landscape, even inside the Reddit app's portrait view.

## Fair play

All gameplay runs on one deterministic 60 Hz simulation, and the client and the server use the same code.
- A run is recorded as an input stream. Every escape is replayed on the server before it counts, and attempts, time and stars come from that replay, never from the client.
- When the physics changes, stored leaderboard runs are verified again and any that no longer reach the exit are dropped.

## Development

**Stack:**
- [Devvit Web](https://developers.reddit.com/docs) 0.15 for the Reddit app, posts, Redis and the scheduler;
- [Phaser 4](https://phaser.io) for rendering;
- [Hono](https://hono.dev) for the server;
- TypeScript, built with Vite.

```
src/shared/   Deterministic simulation, chambers, bosses, scripted solutions, daily rotation
src/client/   Feed splash (splash.html), the game (game.html), Phaser scenes and the HUD
src/server/   Hono API, daily scheduler, leaderboards, Reddit comments and flair, tests
```

**Requirements:** Node.js 24+ and a Reddit account logged in to the Devvit CLI (`npm run login`).

| Command | What it does |
| --- | --- |
| `npm install` | Installs dependencies. |
| `npm run dev` | Playtests on your test subreddit (`devvit playtest`). |
| `npm run build` | Builds the client and server bundles. |
| `npm run test:types` | Type-checks the project. |
| `npm run lint` | Runs ESLint. |
| `npm run deploy` | Type-checks, lints, then uploads a new version (`devvit upload`). |

**Tests.** The suite has about 2,000 `node:test` tests: the engine, every chamber's solution, the dailies and the server routes.
- Node's type stripping doesn't resolve the repo's extensionless imports, so bundle the test files with esbuild first:

```sh
mkdir -p /tmp/rr-tests
for f in $(find src -name '*.test.ts'); do
  npx esbuild "$f" --bundle --platform=node --format=esm --log-level=error \
    --outfile="/tmp/rr-tests/$(basename "$f" .ts).mjs"
done
node --test /tmp/rr-tests/*.mjs
```

- **Installing on a subreddit:** the app account needs moderator permissions for posts and flair to sticky the scoreboard and set flair. Without them, gameplay still works and those steps only log a warning.

## License

[BSD-3-Clause](../LICENSE)
