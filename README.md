# Replay Riot

**Cooperate with your past selves — and Reddit's time-clones — to escape the Clocktower.**

Replay Riot is a deterministic 2D time-clone puzzle-platformer built for Reddit using **Devvit Web**, **Phaser 4**, **TypeScript**, **Hono**, and **Redis**. Every attempt is recorded at 60 Hz as a bitmask input stream: rewind and your previous runs materialize alongside you as echo clones that hold switches, become steps you can climb, short out lasers, turn to stone on spikes and feed patrolling sentinels.

---

## Core Time-Clone Mechanic

1. **Attempt 1 (Record Clone):** Run to a pressure plate, a spot where you'll need a step, or straight into a hazard, then press **Record Clone (`R`)**. The clone joins at once and your next attempt starts; a toast offers **Undo (`U`)** for a few seconds. A run that dies opens a card instead, where you keep it as a clone or throw it away.
2. **Attempt 2+ (Synchronize):** Your previous attempts replay frame-for-frame alongside you from the chamber spawn. Hold gates open together, stabilize disappearing stone bridges, collect the Chrono-Key, and escape through the unlocked exit portal.
3. **Reddit Community Ghosts:** Recruit recorded ghost clones shared by other Redditors into your squad, upvote helpful ghosts, race ghost replays on per-chamber leaderboards, or publish your victory scorecard straight into the post's Reddit comment thread.

---

## Clone powers

Clones are solid and mortal, so every run you record is a tool:

- **Echo step:** clones are solid underfoot. Stand on a clone's head to reach higher; a walking clone carries you. A clone can stand on any clone recorded before it (never a later one, so every replay stays exact), so clones stack into towers.
- **Short circuit:** a clone that runs into a live laser shatters and shorts it out for 2 seconds. Lasers no plate controls can only be crossed this way.
- **Stone step:** a clone that falls on spikes turns to stone. Statues are solid, safe to stand on and weigh down plates.
- **Sentinel food:** a sentinel that catches a clone eats it and sleeps for 3 seconds, harmless. Asleep on a plate, it weighs the plate down like a body.
- **Stun arrows** put a sentinel or gear hound to sleep for 2 seconds. A second stun within 2 seconds of it waking lasts 1 second, and a third is shrugged off.
- **Gear hounds leap:** a ledge above a hound's lane is no free pass. When it sees someone standing up there (within 120 px up and 200 px across, inside its patrol band), it growls for half a second, then pounces where they'll be. With nobody left up there it hops back down.
- **Heavy plates** need two bodies at once: you, clones, statues or crates.
- **Grounded mounts (campaign stages 1–58 and the dailies, `echoVault: false`):** you can jump off an echo only while it stands on something, is a statue, or is held still. Leaping off a jumping echo at the top of its jump (the Echo Vault) only works in chambers that allow it, so early towers really need two echoes.

Two hazards test timing: **crumbling ledges** fall half a second after anyone (clones too) lands on them and grow back 5 seconds later, and **pulsing lasers** switch on and off by themselves, with a flicker before they fire.

**Tripwires and arrows:** walking through a tripwire fires the gargoyles wired to it (a colour pip on each gargoyle matches its wire); jumping over it doesn't. Anyone trips a wire: you, clones, statues or crates. Arrows fly straight and stop at the first thing in their way. They kill you and shoot a clone dead. They snap on stone, statues and crates. They stick in wooden panels as one-way steps that drop out after a few seconds. An arrow that crosses a **drawbridge** rope cuts it, and the bridge falls across its gap and stays down.

**World machines** (`src/shared/fields.ts`, drawn by `src/client/scenes/WorldExtras.ts`):
- **Echo glass** holds your clones but not you, so a run that falls into its gap comes back standing on it as a step. **Now glass** is the reverse.
- **Bullseyes** hold their id like a pressed plate, so doors can be wired to them. A timer bullseye stays lit for a while; a latch stays lit for good.
- **Haste fields** speed up anyone inside them.
- **Rift wakes** drift along a rail and corrupt clean clones they touch. A crate on the rail halts and smothers them; crates can hang on a rope an arrow cuts.
- **Lifts** rise while their plate is held.
- **Levers** are knocked over by anyone walking through them the way they're armed (a chevron shows which). Stepping in and turning back doesn't count, so the last body *through* decides. A lever's circuit is on while it's armed right, and gates are wired to it like plates.
- **Gear platforms** orbit a hub or shuttle along a path, carrying whoever stands on them. Their decks stop arrows. The path is a pure function of time, using a deterministic sine, so every replay matches the server.
- **Ropes** can bend over pulleys: an arrow anywhere along one cuts it. A hanging weight is solid to stand on, can't be pushed, and drops when its rope goes.
- **Arrows come back:** a bow arrow that sticks in a wooden panel is a step until it drops out. An arrow that drops out, flies its full range or stuns an enemy falls as a pickup for 6 s, and touching it puts it back in your (or your echo's) quiver. A chamber that counts arrows turns this off (`quiver.recover: false`).
- **Spring pads** throw whoever (or whatever crate) stands on them about 265 px straight up; a sprung crate rises through one-way ledges.
- **Tick mites** scuttle along floors, turning at walls, edges, crates and statues. Touch one from the side and it stings; ride on its back safely. It springs up to 90 px onto a ledge where someone stands, trips wires and weighs plates. Bow and trap arrows stun it.
- **The Gaol Chain** (`src/shared/chain.ts`; dailies 15–20 and stages 37–50): throw a hook (level, or 45° with jump held), hold to reel, tap to tie off at a post, ring or socket. Light things come to you and heavy things haul you, unless you stand on a brace. Swing from rings and let go to launch. Tie a mite to hold a plate until it chews free. Chains carry cannon bolts' charge between arc nodes and sockets; over-tension turns a chain red, then it snaps.
- **Machines** (`src/shared/machines.ts`): carts that pause at each end and carry crates, conveyor belts, and crushers that slam on a beat and cut chains.
- **Chime bats** fly a sine wave and kill on touch. A Stun Arrow drops one onto the floor below as a 3 s step, then it rises back to its path. Swooping bats flare at anyone in the air inside their zone, then dive at them.
- **Cracking glass** (`style: 'glass'`) holds like stone until something stands on it: it cracks after 1.5 s and breaks after 2.5 s, then regrows 6 s later once its space is clear.
- **Quiver racks** refill each body's Stun Arrows once.
- **Pendulum blades** swing on a fixed beat and cut down anyone they touch. A statue, a stalled echo or an iron or stone crate stops a blade where it first touches; take the stopper away and it swings on.
- **Switch-driven gear platforms** (`mode: 'onSwitch'`) advance along their track while their switch is on and run home when it's off.
- **Foundry machines:** belts can run off a switch (reversing while it's off), weigh belts slide under a crate held on a chain, and a drop-hammer strikes once each time someone crosses its lever. A forged key appears only when the hammer flattens its crate: that's how stage 37 hands you the Gaol Chain.
- **Enemies on the chain** (`src/shared/enemyChain.ts`): a sentinel is too heavy for one chain while awake but light once stunned, so stun it, then reel it off a ledge. Tie any enemy to a post and it strains at the chain's length until it works free (mites in 6 s, sentinels in 5 s). A plate can say which enemies weigh it.
- **Pulleys and fire** (`src/shared/pulleys.ts`, `src/shared/fire.ts`): hook through a pulley wheel to lift a portcullis or hoist a crate, and tie it off to hold it. A chain run through a burning brazier turns red-hot and burns the ropes it touches. Clock-bomb barrels light in a flame, burn a 3 s fuse and blow open cracked walls; the blast kills anyone close.
- **Iron crates** (`src/shared/ironCrates.ts`) don't move for one pusher: two bodies pushing the same way shove one at 120 px/s. Bolted crates never move.
- **Timer switches** (`src/shared/timers.ts`): an hourglass button holds its circuit for 5 s and a second press refills it. A body resting on it keeps it full; awake enemies never press it. Slit buttons in walls take only an arrow on their line.
- **Magnetism** (`src/shared/magnetism.ts`): the Magnet Prior's breaths pull and push iron (arrows, crates, chains) and tear untied chains away; grounding rods short his field.
- **Vault locks** (`src/shared/vault.ts`): a beacon can require its seals and the key before it lights, a key can hang on a rope you shoot down, and a sentinel dozing after a meal is the only enemy heavy enough for glass and fed plates.
- **Corruption** (`src/shared/corruption.ts`, from stage 59): rift fields fill an exposure ring on an echo inside them and then freeze it (a Stall echo is solid stone); a crate or statue smothers a field's node; clarity lamps purify, and a purified echo carries on its recording from where it stands. From stage 59 the Echo Vault is on: you can jump off an echo in mid-air.
- **Strains** (from stage 61): a **paradox snag** freezes an echo held more than 48 px off its recorded path for a second (the server rebuilds each echo's path by re-recording it, so submitted keyframes are never trusted); the **Loop** strain repeats the 2 s of input before the fracture forever (`src/shared/strains.ts`); **rift motes** drift and break any echo they touch, and an arrow disperses a mote or darkens a field's node for 4 s (`src/shared/motes.ts`); the **Feral** strain hunts the nearest uncorrupted body and spreads to echoes it touches (`src/shared/feral.ts`); the **Mirror** strain swaps an echo's left and right while its recording plays on.
- **Mirrors and portals** (`src/shared/mirrors.ts`, `src/shared/portals.ts`): mirror blocks turn level and vertical arrows and lasers 90° (bank shots, one laser folded across floors); portal ring pairs carry bodies, crates, enemies and arrows through with their speed, and snap any chain that crosses them.
- **Hall of Mirrors and the Archives** (stages 71–80): ferals follow you through a portal ring you used in the last 3 s; the **Resonance Arrow** (granted in stage 72) purifies an echo at range and destroys rift motes; **chain bridges** sag between anchor rings and collapse if their anchor chain is cut (`src/shared/chainBridges.ts`); ferals can be hooked, tied to posts and wrench free 3 s after they first strain (`src/shared/feralTether.ts`); the **gear hound** patrols, sees 240 px ahead, growls, charges at 300 px/s, smashes wooden crates and dazes itself on iron, stone and stalled echoes (`src/shared/hounds.ts`).
- **Water** (`src/shared/water.ts`, from stage 81): a jump is a swim stroke, you sink slowly and never drown, and a stroke at the surface climbs a ledge about a crate's height up. Tides rise and fall on a fixed clock, wooden crates float and ride the surface while iron sinks, currents push swimmers and floating crates, and Chain II reels an iron crate to you.
- **The Drowned Works** (stages 81–90): the **Anchor Arrow** (granted in stage 83) turns into a chain ring where it hits wood or stone, rusts away after 6 s and snaps on metal and glass (`src/shared/anchorArrow.ts`); **live water** kills you, shatters echoes and fizzes mites and bats while its arc node is live, and a plate wired to the node cuts it (`src/shared/electricWater.ts`); a **split chrono-key** is collected part by part, and beacons and the exit can ask for its parts (`src/shared/keyParts.ts`); lighthouse lamps sweep on a clock (`src/shared/corruption.ts`); a **heavy pulley load** rises only while two Chain II reels pull together and falls back unless held (`src/shared/pulleys.ts`); a **sluice** fills or drains its lock while a chain holds its handle, and its gates are interlocked so nobody inside can work it (`src/shared/sluices.ts`); **slow pools** run echoes on a half clock while you wade at full speed (`src/shared/slowField.ts`); ferals swim at 117 px/s to your 153, so a current between the two holds them back while you get through (`src/shared/feral.ts`).
- **The Neon Aqueduct** (stages 91–95): a **stone block** can't be pushed and weighs a plate like two bodies; it slides only while two Chain II reels pull it together, and tipping over an edge tears every chain off it (`src/shared/heavyCrates.ts`); **rising water** climbs at a steady speed from a set second, with the seconds painted up the wall (`src/shared/water.ts`); **linked cisterns** each hold a load of water or none, clean or live, and every flip of a valve lever moves a load from one cistern to the other (`src/shared/cisterns.ts`).
- **The Bell Sanctum** (stages 96–100): a **sanctum bell** rings when you jump up into it, shoot it, yank its crown ring with the chain or let a chime bat fly through it, and each stroke stuns nearby enemies for 1.5 s, shatters glass (it regrows 6 s later) and purifies corrupted echoes (`src/shared/bells.ts`); a **winch post** pulls with the strength of four while someone stands on its treadle, dragging a **counterweight lift**'s cage down as its bell rises, and holds it until it's untied (`src/shared/lifts.ts`); stage 100's **Memory Echo** locks your first echo from stage 1 into clone slot 1 (`src/shared/simulation.ts`).
- **The Bell Sanctum's finale** (stages 101–102): a **silent bell** fails the attempt the moment anything rings it (`src/shared/bells.ts`); every ring of the Bellringer's bell that isn't hushed brings a **reversal**: Turnabout swaps Left and Right for you and every echo alike, Upfall makes loose crates fall up, Counterlever flips every lever and Unring turns echoes near the bell into Loops, while two chains tied to his crown loop and clapper ring at the strike hush it (`src/shared/bellringer.ts`).
- **The Frostbloom Reaches** (Crystal Caverns, stages 103–110): **crystal prisms** send a **ray laser** on along their bright spoke; an arrow turns a prism one spoke clockwise, a chain reel on its brass collar turns it one spoke toward you, and a **beam receiver** holds its circuit while a live ray shines into its lens (`src/shared/prisms.ts`); **gloom** hides spikes, beams and enemies everywhere but near a light, you and every echo carry a small glow, and a shot **lantern crystal** lights everything around it for 6 s (`src/shared/gloom.ts`); smooth **crystal** walls take no hook and snap Anchor Arrows (`src/shared/anchorArrow.ts`); **iron rooks** march, turn at walls and swing a mace at anyone in front of or over them, and two chains pulling from behind topple one into a block you can climb that weighs two bodies on a plate for 5 s (`src/shared/rooks.ts`); **bolt turrets** shoot the nearest body inside their circle, a Stun Arrow darkens one for 2.5 s, and a turret tied by its tail ring fires along that line (`src/shared/turrets.ts`); the Lantern Shepherd's **Feral Beam** turns an echo that stands in it for ¾ s Feral (and costs you the attempt), and in his Darkness ferals sense only what's near them or lit (`src/shared/lanternShepherd.ts`).
- **Live wires** (`src/shared/belfry.ts`): an arc node's lug is a safe hook point, a chain charged by a cannon bolt or a node stuns the bats, mites and sentinels that touch it, and lifts can run only while their circuit is on.
- **Beacons** split a long chamber into segments that are each committed and verified on their own.

A chamber can introduce a power with a "New" card in its briefing (`LevelDef.teaches`). Every campaign chamber gets a scripted solution in `presets.ts`, and a test checks that each solution needs every clone it uses.

---

## Controls

| Action | Keyboard | Touch / On-Screen |
| :--- | :--- | :--- |
| Move Left / Right | `A` / `D` or `←` / `→` | Bottom-left directional buttons |
| Jump (variable height) | `W`, `↑`, or `Space` | Bottom-right Jump button |
| Record Clone & Rewind | `R` (undo with `U`) | `Record Clone (R)` HUD pill |
| Fire the bow (tap: level, hold: 45°) | `F` | Bow button |
| Swap Stun / Resonance / Anchor arrows | `Q` | Swap button |
| Gaol Chain: throw / hold to reel / tap to tie or let go | `E` (hold Jump for 45°) | Chain button |
| Reset All Clones | UI Button | `Full Reset` HUD pill |

---

## Features

- **Campaign (being rebuilt):** new chambers go in `src/shared/campaign.ts` (`LEVELS` in `src/shared/levels.ts` is that list), and chambers built from `plans/` live one per file in `src/shared/chambers/` with their scripted solutions. So far it holds:
  - Lv 1–10, the **Moonlit Courtyard** and the **Clockmaker's Workshop**: the guided first echo, one echo with two jobs, fetching the Chrono-Key from a well, echo steps, crates, a two-echo tower, a crumbling colonnade, the Copycat Automaton (the first boss), a heavy scale pan, and a lever that remembers who went through last.
  - Lv 11–16, the rest of the Workshop: spring pads, laser shorts, the sentinel's supper, the Escapement (the first beacon), the Clockmaker's Drawer vault, and **the Lagwarden** (region boss: time-stops freeze your echoes, seals are plates chained to him, levers reset on every stop).
  - Lv 17–20, the **Starlit Reach**: a tripwire promenade, a ladder of trap arrows in wood, a drawbridge dropped from a tunnel, and a garden of stone steps.
  - Lv 21–23, the **Observatory**: the Celestial Observatory (the old Lv 9, with its ceiling fixed), a dome of cracking glass, and **the Orrery Archer** (a boss riding a turning orrery arm: steer its shots with echoes behind oak, cut its planets loose and brake the arm).
  - Lv 24–30, the **Moonlit Rooftops**: the bow and its first 45° shot, a ladder of your own arrows, swooping bats, tick mites, washline ropes, the Moonlit Skyline vault, and **the Rewind Wraith** (it pulls the whole world back 3 s, but not you or your echoes).
  - Lv 31–36, the **Pendulum Gallery**: blades only statues can stop, switch-driven gear rides, a hall of statues, a climb up the great clock's hands, the Curator's puzzle-box vault, and **the Stoneheart Knight** (its gaze turns echoes to statues that stop its charge; stun its exposed heart, and free a jammed blade to knock it down).
  - Lv 37–44, the **Foundry**: forging the Gaol Chain under a drop-hammer, first hooks, hauls and tie-offs, **Shacklejaw** (tie the hound's collar to rings while an echo guards each knot), reeling mites and sentinels into traps, pulleys and a counterweight, and **the Ironchain Gaoler** (bait his flails short of the posts, tie both, then shoot the keyhole).
  - Lv 45–50, the **Storm Engine Belfry**: iron weights that take two, live wires, a cannonade, swinging across bell shafts on echo stairs, bellows and bombs, and the Lightning Organ vault.
  - Lv 51, **the Magnet Prior** (the Belfry's finale: bend arrows on his in-breath, ram him with iron while he's staggered, then short his field with copper).
  - Lv 52–58, the **Hourglass Vault**: hourglass timer buttons shot through slits, the vault lock (beacon seals, a key on a rope), breaking glass under fed sentinels, a crusher jammed by a statue, the counting room, the Grains of Eternity vault, and **the Hourglass Leech** (each drink lurches everyone a second ahead and drains any echo whose recording ran out).
  - Lv 59–66, the **Phantom Catacombs**: corruption arrives. Rift fields freeze echoes into stone steps, lamps purify them, and crates smother the fields' nodes; then paradox snags, looping echoes, rift motes in the ossuary, the Bone Choir vault of two phase-locked loops, **the Hollow Twin** (it hunts echoes first and kneels in lamplight while you pin its ankle) and **the Gravebound Bishop** (he blesses the stillest body with his censer; pin it and shoot his face, but his Loop smoke can untie your work).
  - Lv 67–73, the **Hall of Mirrors**: mirrored echoes, bank shots off mirror blocks, portal ring pairs, the Feral strain (bait a hunting echo into a cage), a funhouse where ferals follow you through rings, the Resonance Arrow, and **the Mirror Matron** (her reflections copy every body, the Waltz swaps whoever she watches, and only a banked arrow or her own beam breaks her Looking Pools).
  - Lv 74–80, the **Arcane Archives**: chain bridges in the lending library, choosing strains in the index, shepherding ferals on tethers, looping echoes as lift engines, gear hounds in the restricted section, the Forbidden Folio vault, and **the Echo Thief** (he steals echoes into his sack as puppets; stagger him and free the loot with a Resonance arrow into the sack).
  - Lv 81–88, the **Sunken Clock Harbor**: the first water and its tide, currents that carry floating crates, the Anchor Arrow over the open harbor, live water in Barnacle Bay, a shipwreck with a three-part chrono-key, a lighthouse lamp that sweeps on a clock, the Drowned Bell vault (two looping echoes haul a sunken bell you ride up), and **the Slowtide Abbot** (echoes in his basin fall behind their own memory and stall; drain the basin under him while no other is full and he's stranded).
  - Lv 89–90, the **Neon Aqueduct**: a flight of sluice locks you open with your chain, and a chase where a feral swims slower than you against the current.
  - Lv 91–95, the rest of the **Neon Aqueduct**: a stone block two chains drag onto a heavy plate, a spillway whose flood climbs faster than your echoes live, a canal worked by two looping pump echoes, the Overflow vault (two loads of water, one of them live, moved between four cisterns by valve levers), and **the Leaden Collector** (in his water he takes anything loose: arrows, the key, a chain held untied; tie his own anchors to buoys and raise the water to haul him out).
  - Lv 96–99, the **Bell Sanctum**: bells that stun, shatter glass and wake frozen echoes, choir stalls where a bat strikes a bell on the beat, a cathedral of winch-driven counterweight lifts, and a three-storey belfry with two ways up every storey.
  - Lv 100, **The Hundredth Hour**: your first echo from stage 1 comes back as the Memory Echo, locked into clone slot 1.
  - Lv 101–102, the rest of the **Bell Sanctum**: the Silent Bell vault (any ring fails it, so an echo stuns the chime bat into live water before it reaches the bell), and **the Bellringer of Reversal** (every ring you don't hush turns something backwards; tie his crown loop and clapper ring as he strikes, shoot the crack in the hushed bell, and drop the great weight on it).
  - Lv 103–110, the **Crystal Caverns** of the Frostbloom Reaches: prisms that steer a ray laser, dark seams lit by lantern crystals and your echoes' glow, a garrison of iron rooks toppled by two chains, a geode descent where crystal takes no hook and an echo frozen mid-fall is the last step, bolt turrets you blind, lock with a chain and feed a target they can never kill, one bell that opens two doors, the Heart Geode vault (a winch topples a sleeping rook onto its plate inside a cage of light), and **the Lantern Shepherd** (his eye-lantern turns anyone in its light Feral; put it out and he walks blind to a light or to his flock, where his antlers can be tied).
  - Lv 131, **The Long Way Round**: eight screens wide, five beacon segments, and something to do on every screen. You fall onto echo glass, race a hasted lane against a 4 s door, stun a gear hound that leaps onto its catwalk after you and smother a rift wake with a falling crate, then cross a beam, a pit and spikes to a lift your echo holds. Then you run home along the top through beams, spikes, tripwires, gargoyle posts, bullseye doors and two more hounds, with a beacon halfway.
  - Lv 150, **The Last Echo**, the final boss. 20 backdrops and 20 boss sheets are ready for the new chambers; backdrops that aren't preloaded load the first time their chamber opens. Chamber art for tripwires, gargoyles, arrows and panels is cut from `public/assets/sprites/artifacts-sheet.jpg`.
- **Deterministic 60 Hz Physics Engine (`src/shared/simulation.ts`):** Identical shared simulation logic drives client gameplay, ghost playback, replay scrubbing, and headless solvability tests.
- **Reddit-Native Social Loops (`src/server/routes/api.ts`):**
  - Per-chamber leaderboards backed by Redis with watchable ghost + winning input replays.
  - Community Relay Ghosts that can be recruited directly into a player's active run or upvoted.
  - One-click posting of helpful ghosts and star scorecards to the Reddit post comments via `reddit.submitComment`.
  - UTC-date-keyed daily player activity (`stats:<YYYY-MM-DD>:players`), daily streak tracking, Spirit Ink, biome Relics, and unlockable runner skins.
- **Dedicated Feed Inline Splash (`splash.html`) + Expanded Game View (`game.html`):** Keeps the initial Reddit feed load fast before launching the full Phaser canvas.

### Player-made chambers (`Create`)

- A grid editor (24×13 cells) for stone, one-way ledges, switches, lasers, the exit and the start point. A laser turns off while every switch of its colour is held; the portal opens while every switch is held.
- **Test & Publish:** the creator must beat their own chamber first. That run (clones + inputs) becomes the official solution, and the server replays it with the shared engine before it creates the post, so every published chamber is provably solvable.
- Each chamber gets its own Reddit post (`postData.kind = 'custom'`), its own leaderboard, a clear counter, and a "Watch Creator's Run" spoiler. Limit: 5 publishes per creator per day.
- New chambers are stored with `rules: 'echo'` and play with solid, mortal clones. Chambers published before that keep the classic, intangible clones (`classicClones`), so their stored solutions still replay.

### Daily challenges (automatic)

- `devvit.json → scheduler.tasks.daily-challenge` runs at 00:05 UTC: it opens today's post and freezes yesterday's board. The mod menu item and the install trigger reuse the same idempotent path, so a day never gets two posts.
- **The daily set:** each day is one of the planned daily challenges (`DAILY_LEVELS`, in schedule order; dailies 1–20 so far: Week 1 · Echo Drills, Week 2 · Volley and Week 3 · Links of Iron, the chain week), built from `plans/daily/` like the campaign. Each is a hard, self-contained chamber with its own kit (echoes, a quiver). Every clear counts for the day's board: fewer clones first, then faster. Until a daily is built, the day falls back to a campaign chamber with a relay.
- **The relay (relay days only, `LevelDef.relay`):** clone slot 1 on the daily is a community ghost, snapshotted at rollover. It is the most-upvoted ghost for that chamber that actually does a job when replayed alone (holds a switch, baits or feeds a sentinel, grabs the key, shorts a laser or turns to stone). Redditors rank before seeded bots, and a bot relay is the fallback. Ghosts only work on the chamber they were recorded on, so candidates are always picked per chamber. Players can swap in another ghost for that chamber via **Ghosts → Use as Relay**.
- On a relay day, only runs that include a community ghost (matched by recorded inputs) count for the daily board. Upvotes are one per Redditor per ghost.

### Reddit-native rewards

- **Live scoreboard comment:** a stickied comment on each daily post is edited as the top 5 changes. At rollover it becomes "Final results", and a results comment is posted ("Fastest: u/x in 2 clones (12.40s)") that links today's chamber.
- **User flair:** e.g. `⏳ 7-Day Riot · 🏁 12 Clears`, coloured by streak tier. It is applied only when it changes, and never replaces flair a user or mod set themselves. Players can turn it off in Settings.
- Needs the app account to be a moderator with flair + posts permissions (for flair and stickying). Without that, these steps log a warning and gameplay is unaffected.

### First 30 seconds

- New players start in a guided tutorial once the campaign has its tutorial chamber (`clocktower-tutorial`). **R only works while standing on the switch**, then the next attempt starts immediately so they watch their clone hold the switch while they walk out. Falls retry instantly without saving a junk clone.

### Mobile & feel

- **Always landscape on phones:** the Reddit app keeps its WebView in portrait, so on touch devices with a portrait viewport `src/client/layout.ts` rotates the whole stage 90°. You play with the phone held sideways. Real landscape (or rotation unlocked) needs no rotation. Phaser runs in `Scale.NONE` and the layout code sizes the canvas itself, because rotated elements report swapped sizes. Editor touches are mapped back through the rotation (`clientToGame`).
- **Walls to the screen edges:** the canvas covers the whole screen, and the camera frames each chamber's real extent: its outer walls (or the runner's x-limits, whichever reaches further) span the screen width, and its lowest floor sits on the bottom edge. Backdrop art fills the height above. The camera only narrows the view on screens so wide that the exit, key, sentinels or spawn would leave the top edge. **Wide chambers** (`LevelDef.width` over 960) frame one screen at a time and the camera follows you with a little slack and look-ahead. **Tall chambers** (`LevelDef.height` over 540) frame one screen of height and the camera follows you up and down. Boss arenas wider than a screen are framed whole on screens wide enough to read them, and scroll on small phones. Clones off screen show as a chevron at the screen edge. When a tripwire fires, the camera moves and widens (up to two screens) to show you and the action together: the gargoyles firing, the arrows' flight and what they hit, and a drawbridge falling if they cut its rope. Then it settles back. The run never pauses for it, and it works the same in replays. The editor frames its 24×13 grid the same way, keeping every row below the toolbar.
- **Nothing docked at the bottom:** Record Clone and Full Reset sit in the top HUD next to the clone slots. On touch screens, glass ◀ ▶ and Jump float over the bottom corners. The HUD is floating pills, not a full-width bar.
- **Main screen (after Play):** a horizontal chamber carousel. The current chamber is large in the middle (today's relay, the post's player-made chamber, or Lv 1 "Start here" for new players), with earlier chambers stacked left and later ones right. With no chambers to show it says "No chambers yet" and points to Create. Browse by swipe (one chamber per swipe, mapped through the landscape rotation on phones), arrows, ←/→ or mouse wheel; tap a side card to centre it, and tap the centre card or press Enter to play. Picking the loaded chamber resumes it with its clones. ✕ closes the game (`exitExpandedMode`) and returns to the post's PLAY screen; Reddit only allows that from a tap, so Esc does nothing on this page. Under the carousel, one row of glass tiles holds everything else: Ghosts & Ranks, Create, Collection, How it works and Settings. Pages opened from there (and from the splash shortcuts) return to the main screen when closed. The loading screen stays up until both the sprites and the player's data are ready, then hands off straight to the first screen, so nothing flashes in between and every page shows real data (6 s fallback). Replays return to where they were started: leaderboard → leaderboard, result → result, creator's run → hints. Reddit actions (post scorecard, share clone or ghost) lock after one send, so a double tap can't post twice.
- **Run HUD:** only run controls (clone slots, Record, Reset), the timer, chamber hints (?), sound (wide screens) and **Home**, which returns to the main screen.
- **Compact screens** (stage ≤ 760px wide or ≤ 500px tall): Record and Reset shorten to "Record" and ↺, Home becomes an icon, and the editor's two toolbars merge into one icon row.
- **One glass button style:** every in-game action shares the frosted-glass look of ◀ ▶ / Jump. That covers Record, Reset, the HUD buttons, the main-screen tiles, the editor tools and actions, and the carousel's arrows and close. Colour is kept only where it means something: Record has Jump's cyan rim and turns gold while you stand on a switch, gold also marks the selected tool and Publish, and Create has a gold rim. Touch controls They use `touch-action: none` and support multi-touch (hold → while tapping Jump). The tutorial says "tap Record" on touch.
- Game pacing uses the real frame time (`game.loop.rawDelta`), so 30fps devices (e.g. iOS Low Power Mode) don't play in slow motion. The simulation itself still steps in fixed 1/60s ticks.
- **Loading screen:** a progress bar tracks asset downloads, then sprite processing (`createTextureSteps`, one step per frame so the page repaints instead of freezing).
- **Clone assist:** when a clone lands on a switch you get a distinct chime, a ring burst, a CLONE!/RELAY! tag, a pop on the clone and a glow on its HUD slot. If that opens the exit, the escape modal waits a beat so the moment is seen.
- UI icons are inline SVGs (no emoji), so they render the same on every platform.

### Boss chambers

- **A chamber with `boss` set is a boss fight.** The first boss, the Lagwarden, holds your clones for 1.5s at the start, then stops time every 5s, freezing them for 1s. A frozen clone keeps its exact position and keeps holding any switch it stands on; its recording just pauses, so it replays the same run, later. Your run has to be timed around the stops.
- Boss powers live in `src/shared/bosses.ts` as pure rules over the tick count (clones have their own replay clock, `ghostClock`), so runs stay deterministic and the server still verifies every escape by replaying it.
- The boss is on stage behind the chamber (`src/client/scenes/BossStage.ts`), animated from a 16-frame sheet: it emerges from its time sigil, roars and taunts on your first visit, idles with a rim-light aura in a darkened, red-lit arena, winds up and casts each time-stop, and chains held clones and encases frozen ones.
- Each exit **seal** is a chain from its switch to the boss. A clone (or you) on the switch snaps it and the boss recoils; with every seal gone it rages. It laughs when you fall and crumbles to sand when you escape.
- A title card in the lower third names the boss as it roars, and the HUD boss bar shows its status and the seals as a health bar.
- **Fifteen more bosses** each live in their own module with a renderer in `src/client/scenes/`: the Orrery Archer (stage 23, `orrery.ts`), the Rewind Wraith (30, `wraith.ts`), the Stoneheart Knight (36, `stoneheart.ts`), Shacklejaw (41, `shacklejaw.ts`), the Ironchain Gaoler (44, `gaoler.ts`), the Magnet Prior (51, `magnetPrior.ts`), the Hourglass Leech (58, `hourglassLeech.ts`), the Hollow Twin (62, `hollowTwin.ts`), the Gravebound Bishop (66, `graveboundBishop.ts`), the Mirror Matron (73, `mirrorMatron.ts`), the Echo Thief (80, `echoThief.ts`), the Slowtide Abbot (88, `slowtideAbbot.ts`), the Leaden Collector (95, `leadenCollector.ts`), the Bellringer of Reversal (102, `bellringer.ts`) and the Lantern Shepherd (110, `lanternShepherd.ts`). Each is a three-phase fight whose phases are committed and verified on their own. Shacklejaw's collar and the Gaoler's flail rings are shackle points the Gaol Chain can hook and tie (`chain.ts`).
- **The Last Echo** (stage 150, `src/shared/lastEcho.ts`, drawn by `src/client/scenes/LastEchoStage.ts`) is a three-phase final boss with 12 seals. Each phase is committed and verified on its own as a `SegmentRun`.
  - **Phase 1:** it copies your clones two seconds behind, and its Grasp crushes those copies when the clone slips away.
  - **Phase 2:** the Undertow corrupts your clone and a hand seizes it; purify it in the grip with the Meridian Bow's Resonance arrows to burn the hand.
  - **Phase 3:** one clone, while your last thrown-away run returns as a hunting shade. Free your clone so it reaches the core while it breathes.
  - Clearing it plays three ending plates and unlocks the Crowned Sovereign skin.
- Boss art lives in `public/assets/bosses/` as 2048×2048 sheets on #00FF00: a 4×4 grid in the order idle ×4, emerge, rise, roar, taunt, wind-up, charged, cast, recover, hit, enraged, collapse, disintegrate. At load the frames are cut, keyed and aligned on a shared feet baseline (`src/client/assets/AssetGenerator.ts`); only bosses that appear in a chamber are downloaded.

### Server-verified runs

- Leaderboard boards are re-verified once per engine version (`LEADERBOARD_ENGINE_VERSION` in `src/shared/leaderboard.ts`). Stored runs that no longer reach the exit are dropped, and attempts, time and stars are recomputed from the replay. Bump the version whenever physics or chamber layouts change.
- Watching a replay: the runner steps into the portal, the bar shows "✓ Escaped · time · clones · stars", and the replay loops. A replay that can't reach the exit stops with a message instead of looping. Run controls are hidden while watching.

- Every escape is replayed on the server (`verifyRun`). Attempts, time (from ticks) and stars come from that replay, not the client. Untrusted payloads go through runtime guards (`src/shared/guards.ts`).

---

## Project Structure

- `src/shared/` — Shared deterministic 60 Hz simulation (`simulation.ts`), the campaign (`levels.ts`), seeded dev bot presets & physics solver (`presets.ts`), API contracts (`api.ts`), chamber editor model + compiler (`editor.ts`), boss powers (`bosses.ts`), daily rotation / relay pick / scoreboard text (`daily.ts`), flair rules (`flair.ts`), tutorial steps (`tutorial.ts`), and input guards (`guards.ts`).
- `src/client/` — Entrypoints (`splash.html`, `game.html`), Phaser scenes (`Boot.ts`, `Preloader.ts`, `Game.ts`), procedural + sheet asset loaders (`AssetGenerator.ts`), Web Audio synthesizer (`SoundManager.ts`), and HUD/modals/editor chrome (`GameUI.ts`, `GameController.ts`).
- `src/server/` — Hono backend API (`routes/api.ts`), scheduler task (`routes/scheduler.ts`), Redis/Reddit helpers (`core/store.ts`, `core/daily.ts`, `core/customLevels.ts`, `core/flair.ts`), Devvit lifecycle endpoints (`index.ts`), and tests (`simulation.test.ts`, `community.test.ts`).

---

## Development & Verification Commands

Requires **Node.js 24+** (`engines.node >= 24.0.0`).

- `npm install` — Install dependencies
- `npm run test:types` — Type-check TypeScript project references (`tsc --build`)
- `npm run lint` — Run ESLint across `src/**/*.{ts,tsx}`
- `npm run build` — Build client (`splash.html`, `game.html`) and server bundles with Vite
- `for f in simulation community; do ./node_modules/.bin/esbuild src/server/$f.test.ts --bundle --platform=node --format=esm --outfile=/tmp/$f.test.mjs; done && node --test /tmp/simulation.test.mjs /tmp/community.test.mjs` — Run the engine, clone power and campaign solvability suite and the editor / relay / flair / tutorial suite
- `npm run dev` — Launch Devvit live playtest on Reddit (`devvit playtest`)
