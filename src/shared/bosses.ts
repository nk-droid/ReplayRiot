/**
 * Boss chambers: a boss bends how clones replay. Every power is a pure rule
 * over the tick count, so runs stay deterministic and the server can still
 * verify each escape by replaying it.
 */
export type BossPower =
  | CloneFreezePower
  /** Stage 150: the Last Echo's rules live in `lastEcho.ts`, not here. */
  | { kind: 'last-echo' }
  /** Stage 8: the Copycat Automaton's rules live in `copycat.ts`. */
  | { kind: 'mirror-puppet' }
  /** Stage 30: the Rewind Wraith (`wraith.ts`). */
  | WorldRewindPower
  /** Stage 23: the Orrery Archer (`orrery.ts`). */
  | OrreryPower
  /** Stage 36: the Stoneheart Knight (`stoneheart.ts`). */
  | StoneSentinelPower
  /** Stage 41: Shacklejaw (`shacklejaw.ts`). */
  | HoundPower
  /** Stage 44: the Ironchain Gaoler (`gaoler.ts`). */
  | GaolerPower
  /** Stage 51: the Magnet Prior (`magnetPrior.ts`, `magnetism.ts`). */
  | MagnetPower
  /** Stage 58: the Hourglass Leech (`hourglassLeech.ts`). */
  | RecordingDrainPower
  /** Stage 66: the Gravebound Bishop (`graveboundBishop.ts`). */
  | CenserPower
  /** Stage 62: the Hollow Twin (`hollowTwin.ts`). */
  | RiftWalkerPower
  /** Stage 73: the Mirror Matron (`mirrorMatron.ts`). */
  | MirrorPower
  /** Stage 80: the Echo Thief (`echoThief.ts`). */
  | HijackPower
  /** Stage 88: the Slowtide Abbot (`slowtideAbbot.ts`, `slowField.ts`). */
  | SlowTidePower
  /** Stage 95: the Leaden Collector (`leadenCollector.ts`). */
  | CollectorPower
  /** Stage 102: the Bellringer of Reversal (`bellringer.ts`). */
  | ReversalPower
  /** Stage 110: the Lantern Shepherd (`lanternShepherd.ts`). */
  | FeralBeamPower
  /** Stage 114: the Twinswap Jesters (`jesters.ts`). */
  | TwinSwapPower
  /** Stage 118: the Stutter Choir (`stutterChoir.ts`). */
  | StutterPower
  /** Stage 126: the Phase Duchess (`phaseDuchess.ts`). */
  | PhaseLayersPower
  /** Stage 134: the Quickhand Regent (`quickhandRegent.ts`). */
  | ArrowCatchPower
  /** Stage 142: the Paradox Seer (`paradoxSeer.ts`). */
  | ProphecyPower
  /** Stage 149: the Sovereign of Hours (`sovereign.ts`). */
  | SovereignPower
  /** Stage 146: Wardens' Reprise (`wardensReprise.ts`). */
  | RepriseBossPower;

/**
 * Stage 146: the Lagwarden, the Ironchain Gaoler and the Mirror Matron,
 * remembered (`wardensReprise.ts`). Their own numbers come from `LAGWARDEN`,
 * `IRONCHAIN_GAOLER` and `MIRROR_MATRON`; these are the reprise's.
 */
export type RepriseBossPower = {
  kind: 'reprise';
  /** The Lagwarden, remembered (points from his feet, `ahead` his facing). */
  lag: {
    height: number;
    /** His coat (arrows snap on it; bodies pass through). */
    body: { w: number; h: number };
    /** The dial (weak point): a level arrow only. */
    dial: { up: number; radius: number };
    /** The lantern-wrist cuff (shackle point in a wind-up). */
    cuff: { ahead: number; up: number };
    /** Tied at a stop, it rebounds: he freezes this long (Tempered ×2). */
    reboundTicks: number;
    /** An untied hook on the cuff is shaken off after this. */
    shakeTicks: number;
    /** Lantern sweep: reach in front of his coat, telegraph, cooldown. */
    sweep: { reach: number; telegraph: number; cooldown: number };
  };
  /** The Ironchain Gaoler, remembered (flail heads on fixed spots). */
  gaoler: {
    telegraph: number;
    /** Heads rest (rings hookable) this long, then reel back over `reel`. */
    rest: number;
    reel: number;
    /** A slam kills ±`slamHalf` round its spot, this high. */
    slamHalf: number;
    slamH: number;
    /** A chain tied to a post this near him is cut this long after the tie. */
    shearReach: number;
    shearAfter: number;
    /** The cut-line flashes this long first. */
    shearFlash: number;
    /** A bind through both his flails holds this long, then he rips it. */
    bindTicks: number;
  };
  /** Each weak point is armoured this long after a hit. */
  armourTicks: number;
  /** A keyhole hit staggers the Gaoler this long (his slams wait). */
  staggerTicks: number;
  /** The encore: dial, keyhole and back face within this many ticks. */
  encoreTicks: number;
};

/**
 * Stage 149: the king who holds every warden's power, one hour per phase:
 * Freeze, Rewind, Haste, Stutter (`sovereign.ts`). Points are from his
 * feet as he stands facing left (`dx` negative: west; `dy` down).
 */
export type SovereignPower = {
  kind: 'sovereign';
  /** His hitbox (arrows snap on armour; bodies pass through). */
  body: { w: number; h: number };
  /** The chest clock (weak point): its centre above the feet. */
  chest: { up: number; radius: number };
  /** The staff's pendulum ring (shackle point) while he plants it. */
  staffRing: { dx: number; dy: number; radius: number };
  /** Hasted hour: the catch zone around the chest. */
  catchZone: number;
  /** Hasted hour: a caught arrow is thrown back after `holdTicks`. */
  throwback: { holdTicks: number; pxPerTick: number; range: number };
  /** Hasted hour: Lag Hex reach (from the chest), telegraph, length. */
  lagHex: { range: number; telegraph: number; ticks: number };
  /** The chest is armoured this long after an ordinary seal. */
  armourTicks: number;
  reelTicks: number;
  /** The anchored king's hold (Tempered Links double it). */
  tetherTicks: number;
  /** An untied hook on his staff ring is shaken off after this. */
  shakeTicks: number;
};

/**
 * Stage 142: an oracle who strikes where your echoes' recordings say they
 * will be (`paradoxSeer.ts`). Points are from her feet (the tail tip
 * hovers 40 px over the floor); `dy` is down (negative: up).
 */
export type ProphecyPower = {
  kind: 'prophecy';
  openingTicks: number;
  /** Her figure: intangible (bodies and arrows pass through). */
  body: { w: number; h: number };
  /** Her weak points, open only while a broken prophecy staggers her. */
  crownDial: { dy: number; r: number };
  heartDial: { dy: number; r: number };
  /** The brass tail ring (shackle point), shown while she casts. */
  tailRing: { dy: number; r: number };
  /** A lance hits within this of its mark's centre. */
  markR: number;
  /** A target this far (centre to mark) or more broke its prophecy. */
  breakDistance: number;
  /** A stagger's open window, and the dial armour from its start. */
  staggerTicks: number;
  dialArmorTicks: number;
  /** A tied tail ring's hold (Tempered Links double it). */
  tetherTicks: number;
  /** An untied hook on her tail ring is shaken off after this. */
  shakeTicks: number;
  /** Hindsight: cycle tick she marks you, and the lance's delay. */
  hindsight: { markAt: number; delay: number };
};

/**
 * Stage 134: a four-armed regent who catches lone arrows and throws them
 * back, hexes echoes slow and dashes when hasted (`quickhandRegent.ts`).
 * Points are from his feet; `out` is sideways, `up` above the feet.
 */
export type ArrowCatchPower = {
  kind: 'arrow-catch';
  openingTicks: number;
  /** His hitbox (arrows snap on bone; bodies pass through). */
  body: { w: number; h: number };
  /** The weak point behind his crown. */
  mainspring: { up: number; radius: number };
  /** A circle: the first arrow entering it while a hand is free is caught. */
  catchZone: { up: number; radius: number };
  /** Lower wrist cuffs (shackle points while that hand holds an arrow). */
  cuffs: { out: number; up: number; radius: number };
  /** Upper pair's claws (phase 3's second catch is thrown from here). */
  upperHands: { out: number; up: number };
  /** Thrown back after `holdTicks`, px per tick, max px. */
  throwback: { holdTicks: number; pxPerTick: number; range: number };
  /** Lag Hex: reach from the catch zone's centre, telegraph, length. */
  lagHex: { range: number; telegraph: number; ticks: number };
  armourTicks: number;
  reelTicks: number;
  /** A tangle's hold (Tempered Links double it). */
  tetherTicks: number;
  /** An untied hook on a cuff is shaken off after this. */
  shakeTicks: number;
  /** Claw sweep: telegraph, reach from his centre, cooldown. */
  sweep: { telegraph: number; radius: number; cooldown: number };
  /** Haste dash: px per tick, lunge height, daze after a slam, walk home. */
  dash: { pxPerTick: number; h: number; dazeTicks: number; returnPx: number };
};

/**
 * Stage 126: a bride split between the now-layer (only you touch her) and
 * the echo-layer (only your echoes do). World-owned chains and the bell
 * reach both (`phaseDuchess.ts`). Points are from her feet (hem).
 */
export type PhaseLayersPower = {
  kind: 'phase-layers';
  openingTicks: number;
  /** Her figure (matching arrows snap on it; bodies pass through). */
  body: { w: number; h: number };
  /** The veil-pin (weak point) above her feet. */
  pin: { up: number; radius: number };
  /** The brass train ring (shackle point): behind her, above the floor. */
  ring: { behind: number; up: number };
  /** Torn: her echo-self stands this far ahead of her solid self. */
  ghostOffset: number;
  /** A tether's hold once she's torn (Tempered Links double it). */
  tetherTicks: number;
  /** An untied hook on her train is shaken off after this. */
  shakeTicks: number;
  /** A layer's pin is armoured this long after a stagger. */
  armourTicks: number;
  reelTicks: number;
  /** Both halves of a paired strike must land within this. */
  strikeWindow: number;
  /** Bell ring-out: reach from the bell to her body's centre, and hold. */
  ringOut: { radius: number; ticks: number };
  /** Veil orb (now-layer): wind-up, px per tick, radius, range. */
  orb: { windup: number; speed: number; radius: number; range: number };
  /** Wail (echo-layer): telegraph, cone range and half-angle (deg). */
  wail: { telegraph: number; range: number; halfAngle: number };
  /** Last Dance (echo-layer): telegraph, waltz, orbit radius and turn. */
  dance: {
    telegraph: number;
    waltzTicks: number;
    pxPerTick: number;
    orbitR: number;
    orbitTicks: number;
  };
  /** Both brides tied (phase 3): torn for this long. */
  tornTicks: number;
};

/**
 * Stage 118: three stitched porcelain masks on an organ. Every note they
 * sing snaps each echo back half a second to replay it; they fall silent
 * only in the hymn's order (`stutterChoir.ts`). Mask boxes are from the
 * organ's foot (the console top, centre): `dx`/`dy` the face's top left,
 * `mouth` the band from the face's top.
 */
export type StutterPower = {
  kind: 'stutter';
  beatTicks: number;
  /** Snap-back per singing mask (a chord: per singer). */
  stutterTicks: number;
  /** A note's red-stitch wind-up (drawn; the Hymn Staff shows it too). */
  windupTicks: number;
  masks: Record<
    'crescent' | 'star' | 'bell',
    { dx: number; dy: number; w: number; h: number; mouth: [number, number] }
  >;
  /** Shard Chorus: aim-line telegraph and shard speed (px per tick). */
  chorus: { telegraph: number; shardSpeed: number };
  /** Refrain: its ring's telegraph; the console edge it measures from. */
  refrain: { telegraph: number; consoleDx: number };
  discord: { screamTicks: number };
  /** A chord's two masks must be hit within this. */
  chordWindow: number;
  /** The Amen: note length, a snap every `every`, its glow, its stitches. */
  amen: { ticks: number; every: number; telegraph: number; stitches: number };
};

/**
 * Stage 114: two jesters joined at the wrists who never walk: they trade
 * places with each other and with your bodies, and take seals only from
 * paired hits (`jesters.ts`). Points are from each jester's feet.
 */
export type TwinSwapPower = {
  kind: 'twin-swap';
  /** Each jester's figure (arrows snap on it; bodies pass through). */
  body: { w: number; h: number };
  mask: { up: number; radius: number };
  /** The tangle heap (P3 Bind): its box and the two low masks. */
  heap: {
    w: number;
    h: number;
    maskUp: number;
    maskApart: number;
    maskRadius: number;
    /** Its masks' partner window (tighter: one bow can't double-tap it). */
    windowTicks: number;
  };
  /** Their brass ankle rings (shackle points) and the hook catch box. */
  ankle: { up: number; catchH: number };
  openingTicks: number;
  /** Jingle-ball: wind-up, flight, impact zone, chime (purify) radius. */
  toss: {
    windup: number;
    flight: number;
    zone: { w: number; h: number };
    chime: number;
  };
  exposeTicks: number;
  tradeTelegraph: number;
  bowTicks: number;
  /** A traded body stalls (you lose the attempt) this long after the swap. */
  tradeStallTicks: number;
  dodgeTicks: number;
  windowTicks: number;
  armourTicks: number;
  /** Fumble (a tether) and tangle (a Bind): doubled by Tempered Links. */
  tetherTicks: number;
  tangleTicks: number;
  yankTicks: number;
  tripTicks: number;
  shakeTicks: number;
  /** Jump rope: zone inset from each jester, longest span, hit half-window. */
  rope: { inset: number; maxSpan: number; hitHalf: number; hupLead: number };
};

/**
 * Stage 110: an antlered, skull-faced shepherd whose eye-lantern turns
 * echoes Feral (the Feral Beam). Put the lantern out and he walks blind to
 * a lit crystal or to his feral flock, where his antlers can be tied
 * (`lanternShepherd.ts`). Offsets are from his feet, `ahead` along his
 * facing.
 */
export type FeralBeamPower = {
  kind: 'feral-beam';
  /** His figure (feet-anchored); arrows pass through his robe. */
  body: { w: number; h: number };
  /** The band: from the lantern along the floor; exposure ticks to Feral. */
  beam: {
    length: number;
    height: number;
    exposureTicks: number;
    swingTicks: number;
    lanternAhead: number;
  };
  /** The eye-lantern held low, and raised (exposed) while he Kindles. */
  lantern: {
    held: { ahead: number; up: number };
    raised: { ahead: number; up: number };
    radius: number;
  };
  kindleTicks: number;
  darknessTicks: number;
  relightTicks: number;
  /** Search speed (px per tick); a feral is approached to this distance. */
  search: { speed: number; feralStop: number };
  /** Brass rings on the antler tips (shackle points while searching). */
  antlers: {
    front: { ahead: number; up: number };
    rear: { ahead: number; up: number };
  };
  /** P1's Bound target and P3's dark lantern (from in front of him). */
  skull: { ahead: number; up: number; radius: number };
  darkLantern: { ahead: number; up: number; radius: number };
  /** Bound (Tempered Links: doubled). */
  tetherTicks: number;
  /** A knot nobody keeps (24 px) longer than this is wrenched off. */
  guard: { graceTicks: number };
  /** Herd Call: the red-line telegraph and the longest charge. */
  herd: { telegraph: number; chargeTicks: number };
  /** P2: the tip crystal's flare reaches his head within this. */
  flareRange: number;
  /** In his Darkness a feral senses bodies only this near (or in a light). */
  sense: number;
};

/**
 * Stage 102: a hunched bell-forger who rings the cracked bell on his back on
 * a fixed clock; every ring you don't hush (crown loop and clapper ring tied
 * at the strike) turns a law of the tower backwards (`bellringer.ts`).
 */
export type ReversalPower = {
  kind: 'reversal';
  /** The unavoidable peal (phase tick) and its telegraph. */
  peal: number;
  pealTelegraph: number;
  /** A ring's telegraph: the shackle points are offered through it. */
  windup: number;
  /** Unhushed rings purify echoes this near the bell; Unring Loops them. */
  purifyRadius: number;
  unringRadius: number;
  /** A Hush: the two chains hold this long, then snap. */
  holdTicks: number;
  staggerTicks: number;
  damageWindowTicks: number;
  staggerCooldownTicks: number;
  /** Crack hits per window. */
  windowCap: number;
  /** Points and boxes, from his feet (he faces east, the bell on his back). */
  crown: { dx: number; dy: number };
  clapper: { dx: number; dy: number };
  crack: { dx: number; dy: number; r: number };
  ringCentre: { dx: number; dy: number };
  body: { dx: number; dy: number; w: number; h: number };
  bell: { dx: number; dy: number; w: number; h: number };
  /** Mallet Sweep: reach in front of him, telegraph, recover, zone height. */
  mallet: { reach: number; telegraph: number; recover: number; height: number };
  /** P3's great weight: px/tick² and px/tick. */
  weightFall: { accel: number; maxSpeed: number };
};

/**
 * Stage 95: an armoured diver who wades the aqueduct channel and collects
 * anything loose within reach while he is in water (item theft), throws
 * his anchors at whoever stands nearest on a bank, and is hauled out by
 * his own anchors tied to rising buoys (`leadenCollector.ts`).
 */
export type CollectorPower = {
  kind: 'collector';
  /** Wading speed (px per tick). */
  speed: number;
  /** His box wading (feet on the channel floor), kneeling, dangling. */
  body: { w: number; h: number };
  kneelBody: { w: number; h: number };
  dangleBody: { w: number; h: number };
  /** Collect: a circle around his chest (this far up from his feet). */
  aura: { radius: number; chestUp: number; pickpocketTicks: number };
  /** Anchor Cast: telegraph, flight, the landing's reach, how long it lies. */
  anchor: {
    telegraph: number;
    flight: number;
    killRadius: number;
    lieTicks: number;
    reelTicks: number;
    /** Its crown ring, up from the bank; a hook entering its box bites it. */
    ringUp: number;
    catchW: number;
    catchH: number;
  };
  /** The buoy haul (all ticks; px of buoy rise). */
  haul: {
    risePx: number;
    holdPx: number;
    dragTicks: number;
    tetherTicks: number;
    /** A tier keeps watch within this of its buoy (x), or the tie slips. */
    watchPx: number;
    unwatchedTicks: number;
    returnTicks: number;
  };
  /** The helmet valve (weak point) when kneeling or dangling. */
  valve: {
    kneel: { ahead: number; up: number };
    dangle: { ahead: number; up: number };
    radius: number;
  };
  /** The brass ring on the valve wheel (P2 yank), from the valve. */
  wheel: { ahead: number; up: number; yankTicks: number; strength: number };
  staggerTicks: number;
  damageWindowTicks: number;
  staggerCooldownTicks: number;
};

/**
 * Stage 88: a drowned abbot who stands only in full basins, where his
 * water runs echoes on a half clock (`slowField.ts`). He rolls Undertow
 * waves; drain his basin while no other is full and he is Stranded
 * (`slowtideAbbot.ts`).
 */
export type SlowTidePower = {
  kind: 'slow-tide';
  /** Standing, his feet at the water line (arrows snap on his robes). */
  bodyW: number;
  bodyH: number;
  /** Stranded: kneeling on the dry basin floor. */
  strandedW: number;
  strandedH: number;
  /** The hourglass (weak point) in the wind-up, and while Stranded. */
  hourglass: {
    windup: { ahead: number; up: number };
    /** Up from the water line (the bank's top), not the basin floor. */
    stranded: { ahead: number; up: number };
    radius: number;
  };
  /** The brass ring on his planted staff (P2 Phase Break). */
  staffRing: { ahead: number; up: number };
  /** The Undertow: telegraph (wind-up + charged), recover, the wave. */
  undertow: {
    windup: number;
    charged: number;
    recover: number;
    waveHeight: number;
    waveWidth: number;
    /** px per tick (300 px/s). */
    speed: number;
    range: number;
  };
  sinkTicks: number;
  emergeTicks: number;
  /** P3: the emergency refill's telegraph. */
  refillTelegraph: number;
  staggerTicks: number;
  damageWindowTicks: number;
  staggerCooldownTicks: number;
};

/**
 * Stage 80: a grinning pickpocket who steals your newest echo and walks it
 * as his puppet (the hijack strain); stagger him and every puppet stalls
 * where it stands, and his dropped sack can be robbed (`echoThief.ts`).
 */
export type HijackPower = {
  kind: 'hijack';
  /** His body (presentation, and the band stone or a stall blocks). */
  bodyW: number;
  bodyH: number;
  /** Walls stop his feet this far from his centre. */
  feetHalf: number;
  walkPxPerTick: number;
  /** A theft's thread snakes to its echo this long first. */
  theftTelegraph: number;
  /** His eye (thefts, sight) this far above his feet. */
  eyeUp: number;
  /** Puppets: Carry at his heel, Shield in front of him. */
  carryBehind: number;
  shieldAhead: number;
  /** A clean body this close in front: wind-up, swipe, recover. */
  claw: { reach: number; windup: number; recover: number };
  /** The face (weak point): ahead of his centre, up from the floor. */
  face: { ahead: number; up: number; radius: number };
  /** The drawstring ring: ahead of his centre, up from the floor. */
  ring: { ahead: number; up: number };
  /** The sack (offered or dropped) and its mouth. */
  sack: { halfW: number; h: number; mouthUp: number; mouthRadius: number };
  /** A tied ring holds him this long; red for the last `strainShowTicks`. */
  tetherTicks: number;
  strainShowTicks: number;
  staggerTicks: number;
  /** The sack lies on the floor this long after a stagger. */
  sackDropTicks: number;
  /** The white rim after a stagger: arrows snap off the face. */
  staggerCooldownTicks: number;
};

/**
 * Stage 73: a two-faced dowager who gives every body a lethal glass
 * Reflection, hexes the one she watches with Mirror shards and, on her
 * Waltz, swaps everyone with their Reflections (`mirrorMatron.ts`). Only
 * her screaming back face, her Looking Pools and her heartglass hurt her.
 */
export type MirrorPower = {
  kind: 'mirror';
  /** The hall's mirror line: a Reflection stands at 2·axisX − x. */
  axisX: number;
  /** Stage 146: her feet's y (else the chamber boss placement's). */
  feetY?: number;
  /** She turns to a new watched side over this long. */
  turnTicks: number;
  /** An arrow or a beam shatters a Reflection for this long. */
  reflectionShatterTicks: number;
  /** Bodies overlapping a Reflection by more than this inset die. */
  reflectionInset: number;
  /** The Shard Volley: wind-up, cast (released at its end), recover. */
  volley: {
    windup: number;
    cast: number;
    recover: number;
    shards: number;
    spreadDeg: number;
    pxPerTick: number;
    /** Her hand: ahead of her along her facing, up from her feet. */
    hand: { ahead: number; up: number };
  };
  /** The Waltz's dotted lines show this long before the swap. */
  waltzTelegraph: number;
  /** A stagger opens this window (pools cloud, the heartglass shows). */
  damageWindowTicks: number;
  /** The back face is armoured (white) this long after a stagger. */
  staggerCooldownTicks: number;
  /** Weak points from her feet (back face behind her facing, heart ahead). */
  backFace: { behind: number; up: number; radius: number };
  heart: { ahead: number; up: number; radius: number };
  /** Arrows snap on her head and on her body's core. */
  head: { up: number; radius: number };
  core: { halfW: number; top: number };
};

/**
 * Stage 62: a giant hollow echo that hunts your echoes, stomps what it can
 * reach and drips Stall puddles as it walks; lamplight burns it to its knees
 * (`hollowTwin.ts`).
 */
export type RiftWalkerPower = {
  kind: 'rift-walker';
  /** Its body (presentation, and the stone that stops its walk). */
  bodyW: number;
  bodyH: number;
  kneelH: number;
  /**
   * A stomp at a target within `radius` whose feet are ≤ `reachFeetPx`
   * above the floor: `windup` ticks of ring, then impact, then `recover`.
   */
  stomp: {
    radius: number;
    reachFeetPx: number;
    windup: number;
    recover: number;
  };
  /** Its drips: Stall fields this big, living `ttl` ticks, at most `max`. */
  puddle: { w: number; h: number; ttl: number; max: number };
  /** Ticks in one lit cone that burn it. */
  burnTicks: number;
  kneelTicks: number;
  flinchTicks: number;
  /** P2: a scorch lasts this long (burn the other side within it). */
  scorchTicks: number;
  /** After a rise: no burns for this long (its white shell). */
  lampProofTicks: number;
  riseTicks: number;
  /** A tied ankle holds it this long; red for the last `strainShowTicks`. */
  tetherTicks: number;
  strainShowTicks: number;
  staggerTicks: number;
  /** The ankle ring: behind its facing, up from the floor. */
  ankle: { behind: number; up: number };
  /** The chest crack (kneeling): up from the floor. */
  crack: { up: number; radius: number };
};

/**
 * Stage 66: an upside-down bishop who censes the stillest echo
 * (`graveboundBishop.ts`). His brass censer slams where a still echo
 * invites it and rests there, pouring Loop smoke; pinned by a chain, his
 * face turns away from the pin.
 */
export type CenserPower = {
  kind: 'censer';
  /** An echo still this long is "the still" he blesses. */
  stillThreshold: number;
  /** The amber ring (slab glow, Sanctus ring) before every slam. */
  telegraph: number;
  /** The censer rests this long after a Low Mass or Sanctus slam. */
  rest: number;
  /** It hauls back up this long. */
  haul: number;
  /** A slam kills within this of its impact point. */
  slamKillRadius: number;
  /** Loop smoke round a resting censer: from `from` ticks, `linger` after. */
  smoke: { radius: number; from: number; linger: number };
  /** The censer: half its width, and its ring this far above its base. */
  censer: { halfW: number; ringUp: number };
  faceRadius: number;
  /** The tied chain shows red for its last this-many ticks. */
  strainShowTicks: number;
  /** A pin that ends without a Phase Break leaves the face armoured this long. */
  rimTicks: number;
  /** Ticks in his smoke that Loop an echo. */
  loopExposureTicks: number;
};

/**
 * Stage 58: a slug that drinks the vault's time (`hourglassLeech.ts`). Each
 * drink lurches every body with a recording (each echo, and you) a second
 * ahead of the world, which stands still for it; a spent echo is drained to
 * sand. Its sac swells a gulp per body it drank from.
 */
export type RecordingDrainPower = {
  kind: 'recording-drain';
  /** The sucker reaches for the nearest body this long before each drink. */
  telegraph: number;
  /** It takes this long to stretch out; its ring takes a hook after that. */
  extendTicks: number;
  /** How far the sucker reaches, and how far short of its target it stops. */
  suckerReachPx: number;
  suckerStopPx: number;
  /** The lurch: ticks the world stands still while recordings play on. */
  lurchTicks: number;
  /** The sac stays swollen (its gulps exposed) this long after a drink. */
  bloatTicks: number;
  sacRadius: number;
  /** Muzzled (its ring tied), it chokes this long, then rips free. */
  tetherTicks: number;
  /** The tied chain shows red for its last this-many ticks. */
  strainShowTicks: number;
  staggerTicks: number;
  /** The white rim after a stagger: arrows snap off it. */
  staggerCooldownTicks: number;
  /** Two actors' hits within this many ticks: a coordinated strike. */
  coordinatedWindowTicks: number;
};

/**
 * Stage 51: a monk whose halo magnet breathes in (attract) and out (repel)
 * on a tick schedule (`magnetPrior.ts`; the iron rules in `magnetism.ts`).
 */
export type MagnetPower = {
  kind: 'magnetism';
  /** Each pulse's warning (halo blue or red, nails turning). */
  telegraph: number;
  /** Crates and chains feel him within this (in x); a phase may set its own. */
  fieldPx: number;
  /** Iron crates: pulled in (px/s²) up to a top speed, flung out, slowing. */
  crateAccelPxPerSec2: number;
  crateMaxPxPerSec: number;
  /** This fast at impact (and it entered his field while he was staggered): a takedown. */
  crateSlamMinPxPerSec: number;
  repelPxPerSec: number;
  crateFrictionPxPerSec2: number;
  /** A sliding crate this fast kills whoever it hits. */
  crateLethalPxPerSec: number;
  /** Arrows within this of his keeper are bent toward it (or flung away). */
  arrowSteerPx: number;
  steerDegPerTick: number;
  /** The repel's burst: nails along the 8 compass lines from his chest. */
  nails: { count: number; pxPerSec: number; rangePx: number };
  /** His orbiting nails snap arrows this close to his chest. */
  shieldPx: number;
  /** The keeper (the bar across his magnet's poles): up from his feet. */
  keeper: { up: number; radius: number };
  /** His chest (the nail burst's origin), up from his feet. */
  chestUp: number;
  /** His habit: lethal to touch, solid to crates. */
  bodyW: number;
  bodyH: number;
  staggerTicks: number;
  /** The white rim after a stagger: arrows snap off it. */
  staggerCooldownTicks: number;
  /** Grounding rods: arcs build, the field collapses, then they overheat. */
  ground: { arcTicks: number; groundTicks: number; cooldownTicks: number };
};

/**
 * Stage 44: a jailer who throws two flails at the nearest actor and whose
 * padlock head opens only while both his weapons are tied down
 * (`gaoler.ts`). P3 trades a flail for shears that cut chains.
 */
export type GaolerPower = {
  kind: 'gaoler';
  /** His hitbox: lethal to touch; arrows snap on it, hooks clank off it. */
  bodyW: number;
  bodyH: number;
  /** The keyhole: this far above his feet, on his centre line. */
  keyhole: { up: number; radius: number };
  flail: {
    telegraph: number;
    /** It lands at the target's distance, clamped to this range. */
    reachMin: number;
    reachMax: number;
    embedTicks: number;
    reelTicks: number;
    /** A sweep kills along the floor up to this high; a slam on its marker. */
    bandH: number;
    slamHalf: number;
    slamH: number;
    ballR: number;
    /** Its shackle ring sits this high above the floor. */
    ringUp: number;
    /** A sweep stops this far short of a ball already in its path. */
    stackPx: number;
  };
  /** A tied flail (or gauntlet) is ripped free this long after the tie. */
  tetherTicks: number;
  /** The tied chain shows red for its last this-many ticks. */
  strainShowTicks: number;
  shears: {
    reachPx: number;
    telegraph: number;
    walkPxPerTick: number;
    /** The gauntlet ring on his reaching hand, ahead of and above his feet. */
    ahead: number;
    up: number;
    recoverTicks: number;
  };
  staggerTicks: number;
};

/**
 * Stage 41: a clockwork hound that charges whoever is nearest and never
 * stops on its own. Tied to a ring by its collar it strains at the end of
 * the chain and its throat latch opens (`shacklejaw.ts`).
 */
export type HoundPower = {
  kind: 'hound';
  growlTicks: number;
  chargePxPerTick: number;
  chargeMaxPx: number;
  /** Stopped by a crate, a wall or a pillar: dazed this long. */
  dazeTicks: number;
  recoverTicks: number;
  /** Tethered and not straining, it gnaws a chain through in this long. */
  gnawTicks: number;
  /**
   * A tied leash with nobody at its knot it bites through in this long (a
   * phase may set its own).
   */
  unguardedTicks: number;
  /** Straining at the end of a chain, it lunges: it bites this far ahead. */
  lungePx: number;
  /** Its hitbox (it bites what this touches; arrows reach it here). */
  bodyW: number;
  bodyH: number;
  /** To the top of its spine vents: hooks catch on its body this high. */
  figureH: number;
  /** Rearing between two leashes, it bites this high. */
  rearH: number;
  /** The collar ring and the throat latch: ahead of its centre, up from its feet. */
  collar: { ahead: number; up: number };
  latch: { ahead: number; up: number; radius: number };
  staggerTicks: number;
  /** The white rim after a stagger: arrows snap off it. */
  staggerCooldownTicks: number;
  /** Unstaggered, it leaps clear of a crusher about to slam on it. */
  crusherAware: boolean;
};

/**
 * Stage 36: a stone knight whose gaze makes statues and whose charge stops
 * on them; its heart is exposed after each stop or slam (`stoneheart.ts`).
 */
export type StoneSentinelPower = {
  kind: 'stone-sentinel';
  gazeTelegraph: number;
  chargeTelegraph: number;
  slamTelegraph: number;
  chargePxPerSec: number;
  walkPxPerSec: number;
  /** Charges a statue takes: it cracks, then shatters on this one. */
  statueHits: number;
  bodyW: number;
  bodyH: number;
  /** The heart: this high above its feet, this far behind its front face. */
  heartHeight: number;
  heartBehindFront: number;
  heartRadius: number;
  staggerTicks: number;
  /** The white rim after a stagger: arrows snap off it. */
  staggerCooldownTicks: number;
};

/**
 * Stage 23: an archer on the end of the orrery's arm (rules in `orrery.ts`).
 * The arm carries its perch deck on a circle round `hub`.
 */
export type OrreryPower = {
  kind: 'orrery-archer';
  hub: { x: number; y: number };
  radius: number;
  /** The perch deck (its top is the perch point). */
  deck: { w: number; h: number };
  /** Each draw: tracking, then locked on its target for the last `lockTicks`. */
  drawTicks: number;
  lockTicks: number;
  /** How fast its arrows are drawn flying (presentation; a shot lands at once). */
  arrowPxPerSec: number;
  /** After the kick: the brake screams this long, then the arm swings down. */
  slipTicks: number;
  swingTicks: number;
  /** The Meridian Bow lands on the empty deck this long after it falls. */
  bowDelayTicks: number;
};

/**
 * Stage 30: every `cycleTicks` (from `firstRewind`) the world goes back
 * `rewindTicks`; actors, quivers and seals don't. Rules in `wraith.ts`.
 */
export type WorldRewindPower = {
  kind: 'world-rewind';
  cycleTicks: number;
  firstRewind: number;
  /** The warning before each rewind (presentation only). */
  windupTicks: number;
  rewindTicks: number;
  /** The chest clasp stays open this long after each rewind. */
  exposeTicks: number;
  /** The hourglass in its clasp: arrows aimed within this radius hit it. */
  hourglassRadius: number;
  staggerTicks: number;
  /** The white rim after a stagger: arrows snap off it. */
  staggerCooldownTicks: number;
  /** Two actors' hits within this many ticks: a coordinated strike. */
  coordinatedWindowTicks: number;
  /**
   * The Hand-Spear: thrown at `first`, then every `every` ticks, at whoever
   * is nearest when it locks (`lock` ticks before the throw).
   */
  spear: {
    first: number;
    every: number;
    telegraph: number;
    lock: number;
    pxPerSec: number;
    woodStepPx: number;
    woodTicks: number;
  };
  /**
   * Daily 45: several rewinds per cycle, each `atOffset` ticks after the
   * cycle's start with its own look-back and exposure (else one rewind at
   * the start: `rewindTicks` back, `exposeTicks` open). A `lash` rewind
   * marks the actor nearest `lashFrom` at the snap; as its exposure ends
   * the Wraith's hands strike it (`wraith.ts`).
   */
  rewinds?: Array<{
    atOffset: number;
    lookBack: number;
    exposeTicks: number;
    lash?: boolean;
  }>;
  /** Where the lash measures "nearest" from (its scream-mask). */
  lashFrom?: { x: number; y: number };
};

export type CloneFreezePower = {
  /**
   * Freezes every clone: once at the start, then in timed pulses. A frozen
   * clone holds its exact position and its recording pauses, so it replays
   * the same run, only later. It keeps holding any switch it stands on.
   */
  kind: 'clone-freeze';
  /** Clones are frozen this many ticks before their recording starts. */
  openingHoldTicks: number;
  /** After the opening hold, a time-stop lands once every this many ticks… */
  pulseEveryTicks: number;
  /** …and freezes clones for this many ticks. */
  pulseHoldTicks: number;
  /** Warning before each time-stop (presentation only). */
  windupTicks: number;
};

export type BossDef = {
  id: string;
  name: string;
  epithet: string;
  /** One line shown on the card, briefing and HUD. */
  powerText: string;
  power: BossPower;
  /**
   * Animation sheet on #00FF00: 16 frames in a 4×4 grid, in this order:
   * idle ×4, emerge, rise, roar, taunt, wind-up, charged, cast, recover,
   * hit, enraged, collapse, disintegrate.
   */
  sheetUrl: string;
  sheetGrid: { cols: number; rows: number };
  /**
   * Drawn from another campaign boss's sheet (that boss's id): this one's
   * own sheet isn't downloaded again (stage 146's card is the Lagwarden).
   */
  artFrom?: string;
};

/**
 * The Last Echo (stage 150): a colossus made of every echo you overwrote.
 * Its main sheet follows the standard 16-frame order; the supplementary,
 * hands and core sheets are cut the same way (`LAST_ECHO_SHEETS`).
 */
export const THE_LAST_ECHO: BossDef = {
  id: 'the-last-echo',
  name: 'The Last Echo',
  epithet: 'Everything You Left Behind',
  powerText:
    'Copies the echoes you keep, takes the ones you throw it and corrupts the ones you guard.',
  power: { kind: 'last-echo' },
  sheetUrl: 'assets/bosses/the-last-echo.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/** Extra 4×4 sheets for the Last Echo, cut like boss sheets (texture keys `boss-<id>-f<n>`). */
export const LAST_ECHO_SHEETS = [
  { id: 'the-last-echo-supp', url: 'assets/bosses/the-last-echo-supp.jpg' },
  { id: 'the-last-echo-hands', url: 'assets/bosses/the-last-echo-hands.jpg' },
  { id: 'the-last-echo-core', url: 'assets/bosses/the-last-echo-core.jpg' },
] as const;

/** Where a boss stands in its chamber (world px, feet position) and how tall. */
export type BossPlacement = {
  boss: BossDef;
  x: number;
  y: number;
  height: number;
  /** Mirror the art so the boss faces left (the sheets face right). */
  faceLeft?: boolean;
  /**
   * Daily 49: a second warden's afterimage keeps its old beat behind the
   * boss, freezing every clone on its own `clone-freeze` schedule (the boss
   * runs its own power as well).
   */
  afterimage?: CloneFreezePower;
};

/**
 * The Copycat Automaton (stage 8): a brass mannequin with a mirror for a
 * face that walks to the reflection of its leader across the Mirror Fence.
 * Standard 16-frame sheet.
 */
export const COPYCAT_AUTOMATON: BossDef = {
  id: 'copycat-automaton',
  name: 'The Copycat Automaton',
  epithet: 'Drillmaster of the Gatehold',
  powerText:
    'Copies whoever leads it, mirrored across the fence. Walk it into its own gear hatches.',
  power: { kind: 'mirror-puppet' },
  sheetUrl: 'assets/bosses/copycat-automaton.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Rewind Wraith (stage 30): a hovering wraith of indigo ribbons with a
 * minute hand through its chest. Standard 16-frame sheet; it faces right.
 */
export const REWIND_WRAITH: BossDef & { power: WorldRewindPower } = {
  id: 'rewind-wraith',
  name: 'The Rewind Wraith',
  epithet: 'Unwinder of Nights',
  powerText:
    'Every 6 s it pulls the world back 3 s. You and your echoes stay; its clasp opens for 1 s after.',
  power: {
    kind: 'world-rewind',
    cycleTicks: 360,
    firstRewind: 300,
    windupTicks: 45,
    rewindTicks: 180,
    exposeTicks: 60,
    hourglassRadius: 18,
    staggerTicks: 120,
    staggerCooldownTicks: 240,
    coordinatedWindowTicks: 30,
    spear: {
      first: 120,
      every: 360,
      telegraph: 48,
      lock: 24,
      pxPerSec: 480,
      woodStepPx: 80,
      woodTicks: 300,
    },
  },
  sheetUrl: 'assets/bosses/rewind-wraith.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Orrery Archer (stage 23): a porcelain-and-brass archer bolted to the
 * perch deck on the end of the observatory's orrery arm. Standard 16-frame
 * sheet (plus a props sheet drawn by OrreryStage); it faces right.
 */
export const ORRERY_ARCHER: BossDef & { power: OrreryPower } = {
  id: 'orrery-archer',
  name: 'The Orrery Archer',
  epithet: 'Keeper of the Falling Stars',
  powerText:
    'Shoots the nearest thing it can see that stands still. Stone hides you; wood catches its arrows as steps.',
  power: {
    kind: 'orrery-archer',
    hub: { x: 720, y: 380 },
    radius: 260,
    deck: { w: 80, h: 16 },
    drawTicks: 45,
    lockTicks: 24,
    arrowPxPerSec: 480,
    slipTicks: 60,
    swingTicks: 40,
    bowDelayTicks: 40,
  },
  sheetUrl: 'assets/bosses/orrery-archer.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Stoneheart Knight (stage 36): a slate knight with a heart of blue
 * starlight, curator of the Pendulum Gallery. Standard 16-frame sheet; it
 * faces right.
 */
export const STONEHEART_KNIGHT: BossDef & { power: StoneSentinelPower } = {
  id: 'stoneheart-knight',
  name: 'The Stoneheart Knight',
  epithet: 'Curator of the Pendulum Gallery',
  powerText:
    'Its gaze turns echoes to stone and its charge stops on statues. Only its heart is soft, and only when it roars.',
  power: {
    kind: 'stone-sentinel',
    gazeTelegraph: 45,
    chargeTelegraph: 48,
    slamTelegraph: 48,
    chargePxPerSec: 360,
    walkPxPerSec: 120,
    statueHits: 2,
    bodyW: 100,
    bodyH: 220,
    heartHeight: 140,
    heartBehindFront: 44,
    heartRadius: 12,
    staggerTicks: 120,
    staggerCooldownTicks: 240,
  },
  sheetUrl: 'assets/bosses/stoneheart-knight.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * Shacklejaw, the Gaoler's Hound (stage 41): a clockwork wolf in a riveted
 * collar. Its 4×4 sheet faces right and isn't in the standard order (cells
 * 0–2 and 14 strain against a chain, 4–7 growl, 9 and 13 charge, 10 is
 * dazed); `ShacklejawStage` picks its frames.
 */
export const SHACKLEJAW: BossDef & { power: HoundPower } = {
  id: 'shacklejaw',
  name: 'Shacklejaw',
  epithet: 'The Gaoler’s Hound',
  powerText:
    'It charges whoever is nearest and never stops on its own. Tie its collar to a ring: at the end of the chain it strains, and its throat latch opens.',
  power: {
    kind: 'hound',
    growlTicks: 40,
    chargePxPerTick: 6,
    chargeMaxPx: 480,
    dazeTicks: 60,
    recoverTicks: 60,
    gnawTicks: 180,
    unguardedTicks: 20,
    lungePx: 40,
    bodyW: 120,
    bodyH: 80,
    figureH: 110,
    rearH: 130,
    collar: { ahead: 30, up: 50 },
    latch: { ahead: 40, up: 25, radius: 18 },
    staggerTicks: 120,
    staggerCooldownTicks: 240,
    crusherAware: true,
  },
  sheetUrl: 'assets/bosses/shacklejaw.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Ironchain Gaoler (stage 44): a jailer in black iron with a padlock
 * for a head and two spiked flails. Standard 16-frame sheet, drawn facing
 * the camera; `GaolerStage` picks its frames. Its 512 px cells hold a
 * 448 px figure, so he stands 220 world px tall (≤ 0.5×) and his keyhole
 * sits 170 px above his feet.
 */
export const IRONCHAIN_GAOLER: BossDef & { power: GaolerPower } = {
  id: 'ironchain-gaoler',
  name: 'The Ironchain Gaoler',
  epithet: 'Master of the Cell-Forge',
  powerText:
    'His flails land short of whoever is nearest. Tie down both his weapons and his keyhole opens, but only to an archer whose chain isn’t on him.',
  power: {
    kind: 'gaoler',
    bodyW: 120,
    bodyH: 215,
    keyhole: { up: 170, radius: 16 },
    flail: {
      telegraph: 48,
      reachMin: 120,
      reachMax: 240,
      embedTicks: 90,
      reelTicks: 30,
      bandH: 80,
      slamHalf: 20,
      slamH: 120,
      ballR: 14,
      ringUp: 20,
      stackPx: 40,
    },
    tetherTicks: 180,
    strainShowTicks: 50,
    shears: {
      reachPx: 160,
      telegraph: 36,
      walkPxPerTick: 1,
      ahead: 110,
      up: 150,
      recoverTicks: 30,
    },
    staggerTicks: 120,
  },
  sheetUrl: 'assets/bosses/ironchain-gaoler.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Gravebound Bishop (stage 66): a skeletal bishop hanging head-down
 * from the vault (P1–P2), upright once his chains snap (P3). Main sheet in
 * the standard order (its row 3 sits on a 5-column grid and is re-packed in
 * the client); `GraveboundBishopStage` also cuts the supplementary sheet
 * (`gravebound-bishop-supp.jpg`) for his upright walk and Sanctus. Hanging
 * frames hold a ~480 px figure (236 world px ≈ 0.49×), upright ~462 px
 * (216 world px ≈ 0.47×).
 */
export const GRAVEBOUND_BISHOP: BossDef & { power: CenserPower } = {
  id: 'gravebound-bishop',
  name: 'The Gravebound Bishop',
  epithet: 'Who Says the Mass Upside Down',
  powerText:
    'He blesses the still: his censer slams beside the stillest echo and rests there in Loop smoke. Pin it with a chain and his face turns away from the pin.',
  power: {
    kind: 'censer',
    stillThreshold: 30,
    telegraph: 60,
    rest: 150,
    haul: 40,
    slamKillRadius: 60,
    smoke: { radius: 100, from: 30, linger: 60 },
    censer: { halfW: 22, ringUp: 40 },
    faceRadius: 24,
    strainShowTicks: 50,
    rimTicks: 300,
    loopExposureTicks: 60,
  },
  sheetUrl: 'assets/bosses/gravebound-bishop.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Mirror Matron (stage 73): a Janus-headed dowager in a gown of mirror
 * shards. Standard 16-frame sheet; she faces right. Its 512 px cells hold a
 * ≈ 467 px figure, so 220 world px is ≈ 0.47× (≤ 0.5×). The back face
 * (the weak point) sits 195 px above her feet, the heartglass 120.
 */
export const MIRROR_MATRON: BossDef & { power: MirrorPower } = {
  id: 'mirror-matron',
  name: 'The Mirror Matron',
  epithet: 'Hostess of the Hall of Mirrors',
  powerText:
    'Every body gets a glass Reflection that kills on touch. She watches your oldest echo and hexes it Mirror; only her back face, her pools and her heartglass feel anything.',
  power: {
    kind: 'mirror',
    axisX: 960,
    turnTicks: 30,
    reflectionShatterTicks: 240,
    reflectionInset: 4,
    volley: {
      windup: 54,
      cast: 30,
      recover: 40,
      shards: 3,
      spreadDeg: 8,
      pxPerTick: 8,
      hand: { ahead: 30, up: 130 },
    },
    waltzTelegraph: 60,
    damageWindowTicks: 180,
    staggerCooldownTicks: 300,
    backFace: { behind: 15, up: 195, radius: 22 },
    heart: { ahead: 8, up: 120, radius: 24 },
    head: { up: 195, radius: 20 },
    core: { halfW: 16, top: 175 },
  },
  sheetUrl: 'assets/bosses/mirror-matron.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Hollow Twin (stage 62): the first echo you ever overwrote, swollen
 * with rift static. Standard 16-frame sheet; it faces right. Its 512 px
 * cells hold a ≈ 410 px figure, so 176 world px is ≈ 0.43× (≤ 0.5×).
 */
export const HOLLOW_TWIN: BossDef & { power: RiftWalkerPower } = {
  id: 'hollow-twin',
  name: 'The Hollow Twin',
  epithet: 'The First Overwritten',
  powerText:
    'It hunts your echoes first and stomps what it can reach, dripping grey static as it walks. Lamplight burns it to its knees.',
  power: {
    kind: 'rift-walker',
    bodyW: 112,
    bodyH: 176,
    kneelH: 132,
    stomp: { radius: 140, reachFeetPx: 60, windup: 48, recover: 40 },
    puddle: { w: 120, h: 32, ttl: 600, max: 6 },
    burnTicks: 30,
    kneelTicks: 180,
    flinchTicks: 60,
    scorchTicks: 600,
    lampProofTicks: 300,
    riseTicks: 30,
    tetherTicks: 180,
    strainShowTicks: 50,
    staggerTicks: 120,
    ankle: { behind: 36, up: 24 },
    crack: { up: 100, radius: 20 },
  },
  sheetUrl: 'assets/bosses/hollow-twin.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Echo Thief (stage 80): a gaunt grinning pickpocket in a tattered
 * hood with a sack of stolen wisps. Standard 16-frame sheet, facing right,
 * cleaned of its baked labels and checkerboard (`echo-thief-clean.jpg`,
 * from `echo-thief-2k.jpg`). Its 512 px cells hold a ≈ 460 px figure, so
 * he stands 190 world px tall (≈ 0.41×); the supplementary sheet in
 * art-source is another character and isn't used (effects are code-drawn).
 */
export const ECHO_THIEF: BossDef & { power: HijackPower } = {
  id: 'echo-thief',
  name: 'The Echo Thief',
  epithet: 'Keeper of Lost Things',
  powerText:
    'He steals your newest echo and walks it as his puppet. Stagger him and every puppet stalls where it stands; rob the sack he drops.',
  power: {
    kind: 'hijack',
    bodyW: 90,
    bodyH: 190,
    feetHalf: 16,
    walkPxPerTick: 2,
    theftTelegraph: 60,
    eyeUp: 160,
    carryBehind: 50,
    shieldAhead: 40,
    claw: { reach: 90, windup: 36, recover: 30 },
    face: { ahead: 10, up: 160, radius: 22 },
    ring: { ahead: 60, up: 24 },
    sack: { halfW: 20, h: 40, mouthUp: 22, mouthRadius: 20 },
    tetherTicks: 120,
    strainShowTicks: 50,
    staggerTicks: 120,
    sackDropTicks: 150,
    staggerCooldownTicks: 180,
  },
  sheetUrl: 'assets/bosses/echo-thief-clean.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Slowtide Abbot (stage 88): a drowned monk in dripping teal robes
 * with an hourglass staff, always knee-deep. Standard 16-frame sheet,
 * facing right, its baked pools cut away at the water line
 * (`slowtide-abbot-clean.jpg`, from `slowtide-abbot-2k.jpg`). Its 512 px
 * cells hold a ≈ 395 px figure (water line to hourglass), so he is drawn
 * 196 world px tall (0.496×); his hitbox stays 200. The supplementary
 * sheet in art-source is another character and isn't used (effects are
 * code-drawn).
 */
export const SLOWTIDE_ABBOT: BossDef & { power: SlowTidePower } = {
  id: 'slowtide-abbot',
  name: 'The Slowtide Abbot',
  epithet: 'Who Keeps the Hours Underwater',
  powerText:
    'Where he stands, time thickens: echoes in his water fall behind their own memory and stall. Drain the basin under him while no other is full.',
  power: {
    kind: 'slow-tide',
    bodyW: 120,
    bodyH: 200,
    strandedW: 90,
    strandedH: 120,
    hourglass: {
      windup: { ahead: 60, up: 190 },
      stranded: { ahead: 50, up: 40 },
      radius: 24,
    },
    staffRing: { ahead: 50, up: 15 },
    undertow: {
      windup: 48,
      charged: 24,
      recover: 40,
      waveHeight: 60,
      waveWidth: 40,
      speed: 5,
      range: 720,
    },
    sinkTicks: 60,
    emergeTicks: 60,
    refillTelegraph: 48,
    staggerTicks: 90,
    damageWindowTicks: 180,
    staggerCooldownTicks: 180,
  },
  sheetUrl: 'assets/bosses/slowtide-abbot-clean.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Leaden Collector (stage 95): a rotund armoured diver with porthole
 * eyes, a ledger on his belly and an anchor in each fist. Standard
 * 16-frame sheet facing right (`leaden-collector-clean.jpg`: grid lines
 * and cell 15's watermark painted out; cell 15 is blank). Its 512 px cells
 * hold a ≈ 446 px figure, so 220 world px is ≈ 0.49×. The supplementary
 * sheet in art-source is another character (a pixel-art lantern knight)
 * and isn't used; the helmet valve, anchors and effects are code-drawn.
 */
export const LEADEN_COLLECTOR: BossDef & { power: CollectorPower } = {
  id: 'leaden-collector',
  name: 'The Leaden Collector',
  epithet: "Who Keeps the Aqueduct's Accounts",
  powerText:
    'In his water he takes anything loose within reach: arrows, the key, a chain held untied. Tie his own anchor to a buoy and raise the water: the buoy hauls him out.',
  power: {
    kind: 'collector',
    speed: 1,
    body: { w: 150, h: 220 },
    kneelBody: { w: 140, h: 180 },
    dangleBody: { w: 110, h: 210 },
    aura: { radius: 160, chestUp: 120, pickpocketTicks: 30 },
    anchor: {
      telegraph: 48,
      flight: 30,
      killRadius: 40,
      lieTicks: 300,
      reelTicks: 30,
      ringUp: 22,
      catchW: 36,
      catchH: 50,
    },
    haul: {
      risePx: 30,
      holdPx: 15,
      dragTicks: 30,
      tetherTicks: 240,
      watchPx: 70,
      unwatchedTicks: 30,
      returnTicks: 40,
    },
    valve: {
      kneel: { ahead: 37, up: 192 },
      dangle: { ahead: 0, up: 225 },
      radius: 20,
    },
    wheel: { ahead: 12, up: 4, yankTicks: 6, strength: 2 },
    staggerTicks: 90,
    damageWindowTicks: 180,
    staggerCooldownTicks: 300,
  },
  sheetUrl: 'assets/bosses/leaden-collector-clean.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Bellringer of Reversal (stage 102): a hunched bald giant with a cracked
 * bronze bell strapped to his back and a barrel mallet. Standard 16-frame
 * sheet facing right (`bellringer-of-reversal-clean.jpg`: cell 15's
 * watermark painted out). Its 512 px cells hold a ≈ 455 px figure, so 224
 * world px is ≈ 0.49×. Points are measured on the idle cell (crown loop
 * (240, 65), clapper knob (118, 298), crack (150, 150); anchor x 266.7,
 * feet 498) and scaled.
 */
export const BELLRINGER_OF_REVERSAL: BossDef & { power: ReversalPower } = {
  id: 'bellringer-of-reversal',
  name: 'The Bellringer of Reversal',
  epithet: 'Forger of the Backward Bell',
  powerText:
    'Every ring turns something backwards. Tie his crown loop and clapper ring before the mallet lands and the bell is hushed.',
  power: {
    kind: 'reversal',
    peal: 120,
    pealTelegraph: 60,
    windup: 90,
    purifyRadius: 160,
    unringRadius: 320,
    holdTicks: 120,
    staggerTicks: 90,
    damageWindowTicks: 180,
    staggerCooldownTicks: 300,
    windowCap: 2,
    crown: { dx: -13, dy: -213 },
    clapper: { dx: -73, dy: -98 },
    crack: { dx: -57, dy: -171, r: 24 },
    ringCentre: { dx: -51, dy: -158 },
    body: { dx: -77, dy: -191, w: 133, h: 191 },
    bell: { dx: -114, dy: -224, w: 126, h: 131 },
    mallet: { reach: 120, telegraph: 40, recover: 40, height: 200 },
    weightFall: { accel: 1.42, maxSpeed: 24 },
  },
  sheetUrl: 'assets/bosses/bellringer-of-reversal-clean.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Lantern Shepherd (stage 110): antlered, skull-faced, in a tattered
 * violet robe, with a black crook and an iron lantern caging a magenta eye.
 * Standard 16-frame sheet facing right (`lantern-shepherd-clean.jpg`: grid
 * lines and cell 15's watermark painted out, cell 4's black field keyed to
 * green around the lantern). Its 512 px cells hold a ≈ 474 px figure
 * (antlers included), so 210 world px is ≈ 0.44×. The supplementary sheet
 * in art-source is another character (a pixel-art hooded lamplighter) and
 * isn't used: antler rings, the beam, the herd line and the Bound strain
 * are code-drawn.
 */
export const LANTERN_SHEPHERD: BossDef & { power: FeralBeamPower } = {
  id: 'lantern-shepherd',
  name: 'The Lantern Shepherd',
  epithet: 'Who Keeps the Lost Flock',
  powerText:
    'His eye-lantern turns anything that stands in its light Feral. Put it out and he walks blind to the nearest light, or to his flock: tie his antlers there.',
  power: {
    kind: 'feral-beam',
    body: { w: 110, h: 210 },
    beam: {
      length: 480,
      height: 80,
      exposureTicks: 45,
      swingTicks: 20,
      lanternAhead: 30,
    },
    lantern: {
      held: { ahead: 22, up: 75 },
      raised: { ahead: 30, up: 200 },
      radius: 22,
    },
    kindleTicks: 60,
    darknessTicks: 360,
    relightTicks: 40,
    search: { speed: 1.5, feralStop: 40 },
    antlers: {
      front: { ahead: 40, up: 140 },
      rear: { ahead: -10, up: 150 },
    },
    skull: { ahead: 20, up: 180, radius: 22 },
    darkLantern: { ahead: 30, up: 90, radius: 22 },
    tetherTicks: 240,
    guard: { graceTicks: 4 },
    herd: { telegraph: 45, chargeTicks: 120 },
    flareRange: 200,
    sense: 80,
  },
  sheetUrl: 'assets/bosses/lantern-shepherd-clean.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Stutter Choir (stage 118): three stitched porcelain masks (Crescent,
 * Star, Bell) on a fan of organ pipes. Standard 16-frame sheet
 * (`stutter-choir-clean.jpg`: the baked "1. Idle A" labels, grid lines and
 * the sparkle painted out). The masks sing apart, so in the arena each is
 * drawn on its own from `stutter-choir-masks.png` (cut from the sheet's
 * idle, emerge, roar, wind-up, charged, hit and enraged cells; drawn at
 * 0.5×, 64 × 80 world px) in front of a code-drawn organ; the whole figure
 * is the intro card and the defeat. Each mouth band meets one loft's
 * level shot.
 */
export const STUTTER_CHOIR: BossDef & { power: StutterPower } = {
  id: 'stutter-choir',
  name: 'The Stutter Choir',
  epithet: 'The Hymn That Never Ends',
  powerText:
    'Every note makes your echoes repeat their last half-second. Silence the masks in the order of the hymn.',
  power: {
    kind: 'stutter',
    beatTicks: 60,
    stutterTicks: 30,
    windupTicks: 36,
    masks: {
      crescent: { dx: -110, dy: -115, w: 60, h: 78, mouth: [45, 67] },
      star: { dx: -30, dy: -272, w: 60, h: 78, mouth: [45, 67] },
      bell: { dx: 50, dy: -193, w: 60, h: 78, mouth: [45, 67] },
    },
    chorus: { telegraph: 36, shardSpeed: 8 },
    refrain: { telegraph: 45, consoleDx: -140 },
    discord: { screamTicks: 20 },
    chordWindow: 30,
    amen: { ticks: 120, every: 30, telegraph: 60, stitches: 4 },
  },
  sheetUrl: 'assets/bosses/stutter-choir-clean.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Phase Duchess (stage 126): a ghost bride in a ball gown who flickers
 * between the now-layer (solid violet) and the echo-layer (translucent
 * cyan); `PhaseDuchessStage` draws the echo-layer look over the same cells.
 */
export const PHASE_DUCHESS: BossDef & { power: PhaseLayersPower } = {
  id: 'phase-duchess',
  name: 'The Phase Duchess',
  epithet: 'The Bride Between Moments',
  powerText:
    'In the now-layer only you can touch her. In the echo-layer only your echoes can.',
  power: {
    kind: 'phase-layers',
    openingTicks: 90,
    body: { w: 100, h: 170 },
    pin: { up: 160, radius: 16 },
    ring: { behind: 64, up: 15 },
    ghostOffset: 24,
    tetherTicks: 90,
    shakeTicks: 20,
    armourTicks: 240,
    reelTicks: 30,
    strikeWindow: 30,
    ringOut: { radius: 160, ticks: 120 },
    orb: { windup: 36, speed: 6, radius: 16, range: 720 },
    wail: { telegraph: 45, range: 360, halfAngle: 20 },
    dance: {
      telegraph: 45,
      waltzTicks: 100,
      pxPerTick: 6,
      orbitR: 70,
      orbitTicks: 50,
    },
    tornTicks: 180,
  },
  // The 2k sheet with its grid lines and sparkle watermark painted out:
  // ≈ 470 px figures drawn 180 px tall (≈ 0.38×).
  sheetUrl: 'assets/bosses/phase-duchess-clean.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Quickhand Regent (stage 134): a hunched, crowned skeleton king with
 * four clawed arms and a fan of brass gears, the biggest his mainspring.
 * Standard 16-frame sheet (`quickhand-regent-clean.jpg`: the sparkle in
 * cell 15 painted out); ≈ 460 px figures drawn 210 px tall (≈ 0.46×).
 */
export const QUICKHAND_REGENT: BossDef & { power: ArrowCatchPower } = {
  id: 'quickhand-regent',
  name: 'The Quickhand Regent',
  epithet: 'Who Never Drops a Thing',
  powerText:
    'He catches any arrow that comes alone and throws it back. He hastes himself and slows your echoes.',
  power: {
    kind: 'arrow-catch',
    openingTicks: 90,
    body: { w: 120, h: 200 },
    mainspring: { up: 185, radius: 22 },
    catchZone: { up: 120, radius: 120 },
    cuffs: { out: 70, up: 95, radius: 14 },
    upperHands: { out: 80, up: 150 },
    throwback: { holdTicks: 36, pxPerTick: 12, range: 1400 },
    lagHex: { range: 400, telegraph: 45, ticks: 240 },
    armourTicks: 240,
    reelTicks: 30,
    tetherTicks: 90,
    shakeTicks: 20,
    sweep: { telegraph: 36, radius: 100, cooldown: 45 },
    dash: { pxPerTick: 30, h: 70, dazeTicks: 120, returnPx: 8 },
  },
  sheetUrl: 'assets/bosses/quickhand-regent-clean.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Paradox Seer (stage 142): a hooded wraith whose face is four clock
 * dials in a diamond, her robe spiralling into tails. Standard 16-frame
 * sheet (`paradox-seer-clean.jpg`: the baked labels, grid lines and the
 * sparkle in cell 15 painted out); ≈ 410 px figures drawn 190 px tall.
 */
export const PARADOX_SEER: BossDef & { power: ProphecyPower } = {
  id: 'paradox-seer',
  name: 'The Paradox Seer',
  epithet: 'Oracle of the Recorded Hour',
  powerText:
    "She strikes where your echoes' recordings say they'll be. Make one arrive somewhere else.",
  power: {
    kind: 'prophecy',
    openingTicks: 120,
    body: { w: 140, h: 190 },
    crownDial: { dy: -145, r: 24 },
    heartDial: { dy: -55, r: 20 },
    tailRing: { dy: 10, r: 14 },
    markR: 28,
    breakDistance: 48,
    staggerTicks: 150,
    dialArmorTicks: 240,
    tetherTicks: 90,
    shakeTicks: 20,
    hindsight: { markAt: 200, delay: 60 },
  },
  sheetUrl: 'assets/bosses/paradox-seer-clean.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Sovereign of Hours (stage 149): an armoured king with a clock-face
 * chest, a halo crown of spear-tipped hands and a scythe-staff. Standard
 * 16-frame sheet (`sovereign-of-hours-clean.jpg`: the sparkle in cell 15
 * painted out); ≈ 473 px figures drawn 230 px tall (≈ 0.49×).
 */
export const SOVEREIGN_OF_HOURS: BossDef & { power: SovereignPower } = {
  id: 'sovereign-of-hours',
  name: 'The Sovereign of Hours',
  epithet: 'Who Stopped the Clock',
  powerText:
    "He holds every warden's power, one hour at a time: Freeze, Rewind, Haste, Stutter.",
  power: {
    kind: 'sovereign',
    body: { w: 100, h: 220 },
    chest: { up: 130, radius: 30 },
    staffRing: { dx: -125, dy: 70, radius: 16 },
    catchZone: 140,
    throwback: { holdTicks: 36, pxPerTick: 12, range: 1400 },
    lagHex: { range: 400, telegraph: 45, ticks: 240 },
    armourTicks: 240,
    reelTicks: 30,
    tetherTicks: 90,
    shakeTicks: 20,
  },
  sheetUrl: 'assets/bosses/sovereign-of-hours-clean.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Twinswap Jesters (stage 114), Tick (cyan, smiling) and Tock
 * (magenta, weeping). Their sheet is the 2k pair sheet split apart
 * (`twinswap-jesters-split.jpg`, 8 × 4): cell 2f is Tick and 2f + 1 Tock in
 * the standard frame f, each ≈ 331 px tall, so 150 world px is ≈ 0.45×.
 */
export const TWINSWAP_JESTERS: BossDef & { power: TwinSwapPower } = {
  id: 'twinswap-jesters',
  name: 'The Twinswap Jesters',
  epithet: 'Fools of the Stopped Court',
  powerText:
    'They trade places with each other and with your bodies. Hurt both inside the same half-second.',
  power: {
    kind: 'twin-swap',
    body: { w: 64, h: 150 },
    mask: { up: 112, radius: 20 },
    heap: {
      w: 120,
      h: 60,
      maskUp: 28,
      maskApart: 22,
      maskRadius: 20,
      windowTicks: 18,
    },
    ankle: { up: 10, catchH: 60 },
    openingTicks: 90,
    toss: { windup: 36, flight: 60, zone: { w: 80, h: 40 }, chime: 80 },
    exposeTicks: 72,
    tradeTelegraph: 45,
    bowTicks: 90,
    tradeStallTicks: 60,
    dodgeTicks: 30,
    windowTicks: 30,
    armourTicks: 120,
    tetherTicks: 90,
    tangleTicks: 90,
    yankTicks: 30,
    tripTicks: 120,
    shakeTicks: 30,
    rope: { inset: 30, maxSpan: 400, hitHalf: 8, hupLead: 30 },
  },
  sheetUrl: 'assets/bosses/twinswap-jesters-split.jpg',
  sheetGrid: { cols: 8, rows: 4 },
};

/**
 * The Hourglass Leech (stage 58): a violet slug with a lamprey mouth that
 * wears a stolen hourglass as a shell. In the vault it is drawn from its
 * supplementary sheet (`hourglass-leech-supp.jpg`, not in the standard
 * order; `HourglassLeechStage` picks its cells): its 512 px cells hold a
 * ~440 px figure, so 200 world px is ≈ 0.45×.
 */
export const HOURGLASS_LEECH: BossDef & { power: RecordingDrainPower } = {
  id: 'hourglass-leech',
  name: 'The Hourglass Leech',
  epithet: 'Drinker of Seconds',
  powerText:
    'It drinks a second from every recording: the world stands still while you and your echoes lurch on. A spent echo is drained to sand.',
  power: {
    kind: 'recording-drain',
    telegraph: 60,
    extendTicks: 20,
    suckerReachPx: 160,
    suckerStopPx: 28,
    lurchTicks: 60,
    bloatTicks: 90,
    sacRadius: 24,
    tetherTicks: 180,
    strainShowTicks: 50,
    staggerTicks: 120,
    staggerCooldownTicks: 240,
    coordinatedWindowTicks: 30,
  },
  sheetUrl: 'assets/bosses/hourglass-leech-supp.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * The Magnet Prior (stage 51): a hooded monk with an iron horseshoe magnet
 * for a halo and nails in orbit. Standard 16-frame sheet; it faces right.
 * Its 512 px cells hold a ≈ 460 px figure (halo included), so he stands
 * 220 world px tall (≈ 0.48×) and his keeper sits 200 px above his feet.
 */
export const MAGNET_PRIOR: BossDef & { power: MagnetPower } = {
  id: 'magnet-prior',
  name: 'The Magnet Prior',
  epithet: 'Keeper of the Lodestone Vigil',
  powerText:
    'He breathes in and every iron thing leans toward him, then breathes out and flings it away. Arrows, crates and chains are iron; tied chains hold.',
  power: {
    kind: 'magnetism',
    telegraph: 45,
    fieldPx: 480,
    crateAccelPxPerSec2: 720,
    crateMaxPxPerSec: 360,
    crateSlamMinPxPerSec: 240,
    repelPxPerSec: 300,
    crateFrictionPxPerSec2: 600,
    crateLethalPxPerSec: 120,
    arrowSteerPx: 240,
    steerDegPerTick: 3,
    nails: { count: 8, pxPerSec: 360, rangePx: 720 },
    shieldPx: 100,
    keeper: { up: 200, radius: 22 },
    chestUp: 100,
    bodyW: 90,
    bodyH: 180,
    staggerTicks: 120,
    staggerCooldownTicks: 240,
    ground: { arcTicks: 30, groundTicks: 180, cooldownTicks: 300 },
  },
  sheetUrl: 'assets/bosses/magnet-prior.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/**
 * Wardens' Reprise (stage 146): the Sovereign's memories of the Lagwarden,
 * the Ironchain Gaoler and the Mirror Matron, one after another, then all
 * three. Each is drawn from its own sheet, recoloured to static
 * (`WardensRepriseStage`); this def's sheet is the Lagwarden's (the card).
 */
export const WARDENS_REPRISE: BossDef & { power: RepriseBossPower } = {
  id: 'wardens-reprise',
  name: 'Wardens’ Reprise',
  epithet: 'The Sovereign’s Memories',
  powerText:
    'Three wardens you’ve beaten, rebuilt from memory. Beat each with what you’ve learned since, then all three at once.',
  power: {
    kind: 'reprise',
    lag: {
      height: 260,
      body: { w: 80, h: 175 },
      dial: { up: 215, radius: 40 },
      cuff: { ahead: 80, up: 150 },
      reboundTicks: 90,
      shakeTicks: 20,
      sweep: { reach: 120, telegraph: 36, cooldown: 45 },
    },
    gaoler: {
      telegraph: 45,
      rest: 45,
      reel: 15,
      slamHalf: 40,
      slamH: 120,
      shearReach: 360,
      shearAfter: 60,
      shearFlash: 36,
      bindTicks: 180,
    },
    armourTicks: 240,
    staggerTicks: 120,
    encoreTicks: 60,
  },
  sheetUrl: 'assets/bosses/lagwarden.jpg',
  sheetGrid: { cols: 4, rows: 4 },
  artFrom: 'lagwarden',
};

export const LAGWARDEN: BossDef & { power: CloneFreezePower } = {
  id: 'lagwarden',
  name: 'The Lagwarden',
  epithet: 'Jailer of the Archives',
  powerText:
    'Holds your clones for 1.5s at the start, then stops time every 5s, freezing them for 1s.',
  power: {
    kind: 'clone-freeze',
    openingHoldTicks: 90,
    pulseEveryTicks: 300,
    pulseHoldTicks: 60,
    windupTicks: 60,
  },
  sheetUrl: 'assets/bosses/lagwarden.jpg',
  sheetGrid: { cols: 4, rows: 4 },
};

/** What the boss is doing on a given tick (progress runs 0 → 1). */
export type BossPhase =
  | { kind: 'opening'; progress: number; ticksLeft: number }
  | { kind: 'calm'; ticksToWindup: number }
  | { kind: 'windup'; progress: number; ticksLeft: number }
  | { kind: 'stop'; progress: number; ticksLeft: number };

export const bossPhaseAt = (
  placement: BossPlacement,
  tick: number
): BossPhase => {
  const p = placement.boss.power;
  if (p.kind !== 'clone-freeze') {
    return { kind: 'calm', ticksToWindup: Number.MAX_SAFE_INTEGER };
  }
  if (tick < p.openingHoldTicks) {
    return {
      kind: 'opening',
      progress: tick / p.openingHoldTicks,
      ticksLeft: p.openingHoldTicks - tick,
    };
  }
  const cycle = (tick - p.openingHoldTicks) % p.pulseEveryTicks;
  const stopAt = p.pulseEveryTicks - p.pulseHoldTicks;
  const windupAt = Math.max(0, stopAt - p.windupTicks);
  if (cycle >= stopAt) {
    return {
      kind: 'stop',
      progress: (cycle - stopAt) / p.pulseHoldTicks,
      ticksLeft: p.pulseEveryTicks - cycle,
    };
  }
  if (cycle >= windupAt) {
    return {
      kind: 'windup',
      progress: (cycle - windupAt) / Math.max(1, stopAt - windupAt),
      ticksLeft: stopAt - cycle,
    };
  }
  return { kind: 'calm', ticksToWindup: windupAt - cycle };
};

/** True on ticks when a boss holds every clone still (never outside boss chambers). */
export const clonesFrozenAt = (
  placement: BossPlacement | undefined,
  tick: number
): boolean => {
  if (!placement) return false;
  if (placement.afterimage && afterimageFreezes(placement.afterimage, tick)) {
    return true;
  }
  const phase = bossPhaseAt(placement, tick).kind;
  return phase === 'opening' || phase === 'stop';
};

/** Daily 49: an afterimage's opening hold or one of its time-stops. */
export const afterimageFreezes = (
  p: CloneFreezePower,
  tick: number
): boolean => {
  if (tick < p.openingHoldTicks) return true;
  const cycle = (tick - p.openingHoldTicks) % p.pulseEveryTicks;
  return cycle >= p.pulseEveryTicks - p.pulseHoldTicks;
};
