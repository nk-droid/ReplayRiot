export class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (
      !this.ctx &&
      typeof window !== 'undefined' &&
      'AudioContext' in window
    ) {
      this.ctx = new window.AudioContext();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, freqEnd),
      now + durationSec
    );

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playJump(): void {
    this.playTone(220, 540, 0.14, 'triangle', 0.14);
  }

  public playSwitchOn(): void {
    this.playTone(523.25, 659.25, 0.12, 'sine', 0.14, 0);
    this.playTone(659.25, 1046.5, 0.18, 'triangle', 0.12, 0.06);
  }

  /** A clone hit the switch for you: bright rising arpeggio + airy shimmer. */
  public playGhostAssist(): void {
    this.playTone(659.25, 659.25, 0.12, 'triangle', 0.11, 0);
    this.playTone(830.61, 830.61, 0.12, 'triangle', 0.11, 0.07);
    this.playTone(987.77, 987.77, 0.14, 'triangle', 0.12, 0.14);
    this.playTone(1318.5, 1318.5, 0.32, 'sine', 0.13, 0.21);
    this.playTone(2637, 3951, 0.3, 'sine', 0.035, 0.23);
  }

  /** A boss lets your held clones go: chain clank, then a rising release. */
  public playCloneRelease(): void {
    this.playTone(190, 120, 0.07, 'square', 0.06, 0);
    this.playTone(250, 160, 0.07, 'square', 0.05, 0.06);
    this.playTone(392, 784, 0.24, 'triangle', 0.12, 0.12);
  }

  /** A boss winds up: one dry clock tick. */
  public playClockTick(): void {
    this.playTone(1800, 1400, 0.03, 'square', 0.05, 0);
  }

  /** Time stops: a deep falling sweep with a glassy shimmer. */
  public playTimeStop(): void {
    this.playTone(520, 70, 0.55, 'sawtooth', 0.09, 0);
    this.playTone(1320, 990, 0.35, 'sine', 0.05, 0.02);
  }

  /** A seal breaks and the boss flinches. */
  public playBossHit(): void {
    this.playTone(160, 60, 0.22, 'square', 0.1, 0);
    this.playTone(520, 260, 0.16, 'triangle', 0.08, 0.03);
  }

  /** A burst of filtered noise, swept from one cutoff to another. */
  private playNoise(
    cutoffStart: number,
    cutoffEnd: number,
    durationSec: number,
    volume = 0.1,
    delaySec = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const length = Math.ceil(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffStart, now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(30, cutoffEnd),
      now + durationSec
    );
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
    source.stop(now + durationSec + 0.02);
  }

  /** The boss roars on its entrance: a growling, falling rumble. */
  public playBossRoar(): void {
    this.playNoise(900, 160, 0.9, 0.16, 0);
    this.playTone(110, 55, 0.85, 'sawtooth', 0.1, 0);
    this.playTone(82, 41, 0.9, 'square', 0.05, 0.05);
  }

  /** You fell and the boss laughs: four mocking, descending barks. */
  public playBossLaugh(): void {
    const notes = [196, 185, 165, 147];
    notes.forEach((f, i) => {
      this.playTone(f * 1.06, f, 0.11, 'sawtooth', 0.07, i * 0.14);
    });
  }

  /** You land on a clone's head: a soft, hollow bonk. */
  public playEchoStep(): void {
    this.playTone(330, 440, 0.08, 'triangle', 0.09, 0);
    this.playTone(660, 880, 0.1, 'sine', 0.05, 0.03);
  }

  /** A clone runs into a laser: glassy shatter and a fizzing short. */
  public playCloneShatter(): void {
    this.playNoise(6000, 1200, 0.35, 0.12, 0);
    this.playTone(1760, 2640, 0.12, 'triangle', 0.07, 0);
    this.playTone(2200, 1100, 0.18, 'sine', 0.05, 0.05);
    this.playTone(220, 90, 0.3, 'sawtooth', 0.05, 0.08);
  }

  /** A clone turns to stone: a heavy grinding thud. */
  public playPetrify(): void {
    this.playNoise(700, 120, 0.4, 0.14, 0);
    this.playTone(140, 60, 0.35, 'square', 0.07, 0);
  }

  /** A sentinel eats a clone: chomp, then a sleepy slide down. */
  public playDevour(): void {
    this.playTone(260, 110, 0.09, 'square', 0.09, 0);
    this.playTone(240, 100, 0.09, 'square', 0.08, 0.11);
    this.playTone(523.25, 261.63, 0.5, 'sine', 0.06, 0.25);
  }

  /** Someone walks through a tripwire: a taut twang. */
  public playTripwire(): void {
    this.playTone(620, 410, 0.18, 'triangle', 0.08, 0);
    this.playTone(1240, 820, 0.12, 'sine', 0.04, 0.01);
  }

  /** A gargoyle fires: a short airy whoosh. */
  public playArrowFire(): void {
    this.playNoise(5200, 1800, 0.16, 0.08, 0);
    this.playTone(900, 420, 0.1, 'triangle', 0.04, 0);
  }

  /** An arrow sinks into wood: a dull thunk. */
  public playArrowStick(): void {
    this.playTone(240, 120, 0.09, 'square', 0.08, 0);
    this.playNoise(900, 300, 0.08, 0.06, 0);
  }

  /** An arrow breaks on stone. */
  public playArrowSnap(): void {
    this.playNoise(3800, 900, 0.07, 0.06, 0);
    this.playTone(1400, 700, 0.05, 'square', 0.03, 0);
  }

  /** A clone takes an arrow for you. */
  public playCloneShot(): void {
    this.playNoise(5000, 1100, 0.25, 0.1, 0);
    this.playTone(660, 220, 0.22, 'sawtooth', 0.06, 0.02);
  }

  /** A rope is cut. */
  public playRopeSnap(): void {
    this.playNoise(2600, 600, 0.12, 0.09, 0);
    this.playTone(320, 180, 0.08, 'triangle', 0.05, 0);
  }

  /** A drawbridge slams down. */
  public playDrawbridgeSlam(): void {
    this.playNoise(900, 80, 0.45, 0.16, 0);
    this.playTone(110, 45, 0.4, 'square', 0.08, 0);
  }

  /** A crumbling ledge starts to give way. */
  public playCrumbleShake(): void {
    this.playNoise(500, 200, 0.25, 0.07, 0);
  }

  /** A crumbling ledge falls apart. */
  public playCrumbleFall(): void {
    this.playNoise(1200, 90, 0.45, 0.13, 0);
    this.playTone(120, 50, 0.3, 'triangle', 0.06, 0.02);
  }

  /** A crumbling ledge grows back. */
  public playCrumbleRestore(): void {
    this.playTone(392, 587.33, 0.16, 'triangle', 0.05, 0);
  }

  /** A shorted laser powers back up. */
  public playLaserRestore(): void {
    this.playTone(180, 900, 0.18, 'sawtooth', 0.05, 0);
  }

  /** A hound has seen you on a ledge: a low, rising growl. */
  public playHoundGrowl(): void {
    this.playNoise(420, 180, 0.42, 0.07, 0);
    this.playTone(92, 128, 0.4, 'sawtooth', 0.06, 0);
  }

  /** A hound pounces: a quick scrape and a lunge. */
  public playHoundLeap(): void {
    this.playNoise(2600, 900, 0.14, 0.07, 0);
    this.playTone(180, 360, 0.14, 'square', 0.05, 0.02);
  }

  /** A stun arrow drops a sentinel or hound: a dull thunk, then a daze chime. */
  public playStunHit(): void {
    this.playTone(200, 90, 0.1, 'square', 0.08, 0);
    this.playTone(988, 1318, 0.16, 'sine', 0.05, 0.08);
    this.playTone(1318, 988, 0.2, 'sine', 0.04, 0.2);
  }

  /** A sentinel wakes from its nap. */
  public playSentinelWake(): void {
    this.playTone(220, 440, 0.12, 'square', 0.06, 0);
    this.playTone(330, 660, 0.12, 'square', 0.05, 0.1);
  }

  /** The boss shatters: falling crash into a bright rising chord. */
  public playBossDefeat(): void {
    this.playTone(300, 40, 0.6, 'sawtooth', 0.1, 0);
    this.playTone(523.25, 1046.5, 0.4, 'triangle', 0.1, 0.25);
    this.playTone(659.25, 1318.5, 0.45, 'triangle', 0.09, 0.35);
    this.playTone(783.99, 1567.98, 0.55, 'sine', 0.09, 0.45);
  }

  public playKeyPickup(): void {
    this.playTone(783.99, 987.77, 0.1, 'sine', 0.15, 0);
    this.playTone(987.77, 1318.5, 0.12, 'sine', 0.15, 0.07);
    this.playTone(1318.5, 1567.98, 0.22, 'triangle', 0.15, 0.14);
  }

  public playPortalUnlock(): void {
    this.playTone(440, 554.37, 0.22, 'sine', 0.12, 0);
    this.playTone(554.37, 659.25, 0.25, 'sine', 0.12, 0.08);
    this.playTone(659.25, 880, 0.35, 'triangle', 0.15, 0.16);
  }

  public playRecordClone(): void {
    this.playTone(660, 330, 0.1, 'sawtooth', 0.08, 0);
    this.playTone(330, 880, 0.18, 'triangle', 0.14, 0.08);
  }

  public playLaserDeath(): void {
    this.playTone(380, 75, 0.28, 'sawtooth', 0.18, 0);
    this.playTone(190, 48, 0.34, 'square', 0.12, 0.04);
  }

  public playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.26, 'triangle', 0.15, idx * 0.09);
    });
  }

  /** A bright golden chord when collecting a hidden Gold Fragment. */
  public playGoldFragmentPickup(): void {
    this.playTone(880, 1174.66, 0.1, 'sine', 0.12, 0);
    this.playTone(1174.66, 1567.98, 0.14, 'triangle', 0.12, 0.06);
    this.playTone(1567.98, 2093, 0.24, 'sine', 0.1, 0.12);
  }

  /** A warm three-voice harmonic triad when the Lightning Organ chord locks in. */
  public playOrganChord(): void {
    this.playTone(261.63, 261.63, 0.45, 'triangle', 0.11, 0);
    this.playTone(329.63, 329.63, 0.45, 'triangle', 0.1, 0.03);
    this.playTone(392.0, 392.0, 0.55, 'sine', 0.1, 0.06);
  }

  /**
   * A struck sanctum bell (`BellRenderer`): the clapper's bright strike,
   * then inharmonic partials (hum, prime, minor-third tierce, quint,
   * nominal) each fading at its own rate. A large bell rings an octave
   * lower. A Resonance strike adds a beating shimmer and a glassy rise
   * above; a bell that must never ring (`failOnRing`) sounds a deep,
   * flattening, sour note instead.
   */
  public playBell(
    size: 'small' | 'large' = 'small',
    kind: 'plain' | 'resonance' | 'silent' = 'plain'
  ): void {
    const f = size === 'large' ? 330 : 660;
    if (kind === 'silent') {
      this.playTone(f * 0.5, f * 0.46, 2.4, 'sine', 0.12, 0);
      this.playTone(f * 1.06, f * 0.97, 1.8, 'triangle', 0.07, 0);
      this.playTone(f * 1.41, f * 1.31, 1.4, 'sine', 0.05, 0.01);
      this.playTone(f * 0.25, f * 0.23, 2.8, 'sawtooth', 0.035, 0.02);
      return;
    }
    this.playTone(f * 4, f * 3.6, 0.05, 'triangle', 0.05, 0);
    this.playTone(f * 0.5, f * 0.5, 2.0, 'sine', 0.05, 0);
    this.playTone(f, f, 1.6, 'sine', 0.09, 0);
    this.playTone(f * 1.19, f * 1.19, 1.1, 'sine', 0.045, 0);
    this.playTone(f * 1.5, f * 1.5, 0.9, 'sine', 0.035, 0);
    this.playTone(f * 2, f * 2, 1.3, 'sine', 0.05, 0);
    if (kind === 'resonance') {
      this.playTone(f * 3, f * 3, 1.5, 'sine', 0.035, 0.04);
      this.playTone(f * 3.02, f * 3.02, 1.5, 'sine', 0.035, 0.04);
      this.playTone(f * 4, f * 6, 0.6, 'sine', 0.025, 0.08);
    }
  }

  public playUiClick(): void {
    this.playTone(640, 820, 0.06, 'sine', 0.08, 0);
  }
}

export const soundManager = new SoundManager();
