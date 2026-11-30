import type { DrumSoundId, KitId } from '../types/drum';

interface ActiveVoice {
  stop: (time: number) => void;
}

/**
 * Low-latency Web Audio Drum Engine
 * - Uses a single shared AudioContext (latencyHint: 'interactive') as master clock.
 * - Supports 2 procedural kits (Acoustic & Electro) with velocity-sensitive dynamics & filtering.
 * - Supports Hi-Hat choke group (Closed/Pedal HH chokes ringing Open HH).
 * - Supports per-pad custom WAV/MP3 AudioBuffer overrides.
 * - Supports DAW mute mode (skips audio output while keeping MIDI/UI active).
 */
class DrumEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private kit: KitId = 'acoustic';
  private volume = 0.85;
  private muted = false;

  /** Per-pad custom sample overrides (padIndex -> AudioBuffer) */
  private customSamples = new Map<number, AudioBuffer>();
  /** Currently ringing open hi-hat voices for choke behavior */
  private openHiHatVoices = new Set<ActiveVoice>();

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.002;
      this.compressor.release.value = 0.12;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public getOutputLatencyMs(): number {
    if (!this.ctx) return 0;
    const base = this.ctx.baseLatency ?? 0;
    const out = this.ctx.outputLatency ?? 0;
    return Math.round((base + out) * 1000 * 10) / 10;
  }

  public setKit(kit: KitId): void {
    this.kit = kit;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.01);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.008);
    }
  }

  public async loadCustomSample(padIndex: number, arrayBuffer: ArrayBuffer): Promise<void> {
    const ctx = this.ensureContext();
    // Copy buffer because decodeAudioData detaches the ArrayBuffer
    const copy = arrayBuffer.slice(0);
    const decoded = await ctx.decodeAudioData(copy);
    this.customSamples.set(padIndex, decoded);
  }

  public clearCustomSample(padIndex: number): void {
    this.customSamples.delete(padIndex);
  }

  public clearAllCustomSamples(): void {
    this.customSamples.clear();
  }

  public hasCustomSample(padIndex: number): boolean {
    return this.customSamples.has(padIndex);
  }

  /**
   * Trigger a drum hit immediately or at a scheduled AudioContext time.
   */
  public triggerPad(padIndex: number, soundId: DrumSoundId, velocity: number, time?: number): void {
    if (this.muted) return;

    const ctx = this.ensureContext();
    const out = this.compressor!;
    const now = time ?? ctx.currentTime;
    const vel = Math.max(1, Math.min(127, velocity)) / 127;
    // Musical velocity curve (slightly exponential for natural feel)
    const gainCurve = 0.12 + 0.88 * Math.pow(vel, 1.45);

    // Choke open hi-hat when closed or pedal hi-hat is struck
    if (soundId === 'hihat_closed' || soundId === 'hihat_pedal') {
      this.chokeOpenHiHat(now);
    }

    // Use custom WAV/MP3 sample if assigned to this pad
    const customBuffer = this.customSamples.get(padIndex);
    if (customBuffer) {
      this.playSampleBuffer(ctx, out, customBuffer, gainCurve, vel, now);
      return;
    }

    if (this.kit === 'electro') {
      this.triggerElectroSound(ctx, out, soundId, gainCurve, vel, now);
    } else {
      this.triggerAcousticSound(ctx, out, soundId, gainCurve, vel, now);
    }
  }

  private chokeOpenHiHat(time: number): void {
    for (const voice of this.openHiHatVoices) {
      voice.stop(time);
    }
    this.openHiHatVoices.clear();
  }

  private playSampleBuffer(
    ctx: AudioContext,
    out: AudioNode,
    buffer: AudioBuffer,
    gainCurve: number,
    vel: number,
    time: number
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    // Velocity-sensitive brightness on custom samples
    filter.frequency.setValueAtTime(2400 + vel * 17600, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainCurve, time);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(time);
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  // ---------------------------------------------------------------------------
  // ACOUSTIC KIT SYNTHESIS
  // ---------------------------------------------------------------------------
  private triggerAcousticSound(
    ctx: AudioContext,
    out: AudioNode,
    soundId: DrumSoundId,
    gain: number,
    vel: number,
    t: number
  ): void {
    switch (soundId) {
      case 'kick':
        this.synthAcousticKick(ctx, out, gain, vel, t);
        break;
      case 'snare':
        this.synthAcousticSnare(ctx, out, gain, vel, t);
        break;
      case 'rimshot':
        this.synthRimshot(ctx, out, gain, vel, t);
        break;
      case 'clap':
        this.synthClap(ctx, out, gain, vel, t, false);
        break;
      case 'hihat_closed':
        this.synthHiHat(ctx, out, gain, vel, t, 0.048, false);
        break;
      case 'hihat_pedal':
        this.synthHiHat(ctx, out, gain, vel, t, 0.075, false, 6200);
        break;
      case 'hihat_open':
        this.synthHiHat(ctx, out, gain, vel, t, 0.38, true);
        break;
      case 'tom_high':
        this.synthTom(ctx, out, gain, vel, t, 210, 118, 0.24);
        break;
      case 'tom_mid':
        this.synthTom(ctx, out, gain, vel, t, 155, 86, 0.30);
        break;
      case 'tom_low':
        this.synthTom(ctx, out, gain, vel, t, 112, 60, 0.38);
        break;
      case 'crash':
        this.synthCymbal(ctx, out, gain, vel, t, 1.15, 4200);
        break;
      case 'ride':
        this.synthRide(ctx, out, gain, vel, t);
        break;
      case 'cowbell':
        this.synthCowbell(ctx, out, gain, vel, t);
        break;
      case 'tambourine':
        this.synthTambourine(ctx, out, gain, vel, t);
        break;
      case 'perc_high':
        this.synthTom(ctx, out, gain, vel, t, 460, 310, 0.11);
        break;
      case 'perc_low':
        this.synthTom(ctx, out, gain, vel, t, 280, 170, 0.15);
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // ELECTRO (808 / 909) KIT SYNTHESIS
  // ---------------------------------------------------------------------------
  private triggerElectroSound(
    ctx: AudioContext,
    out: AudioNode,
    soundId: DrumSoundId,
    gain: number,
    vel: number,
    t: number
  ): void {
    switch (soundId) {
      case 'kick':
        this.synthElectroKick(ctx, out, gain, vel, t);
        break;
      case 'snare':
        this.synthElectroSnare(ctx, out, gain, vel, t);
        break;
      case 'rimshot':
        this.synthRimshot(ctx, out, gain, vel, t, 1.35);
        break;
      case 'clap':
        this.synthClap(ctx, out, gain, vel, t, true);
        break;
      case 'hihat_closed':
        this.synthHiHat(ctx, out, gain, vel, t, 0.036, false, 9500);
        break;
      case 'hihat_pedal':
        this.synthHiHat(ctx, out, gain, vel, t, 0.06, false, 7800);
        break;
      case 'hihat_open':
        this.synthHiHat(ctx, out, gain, vel, t, 0.34, true, 8800);
        break;
      case 'tom_high':
        this.synthTom(ctx, out, gain, vel, t, 260, 125, 0.22);
        break;
      case 'tom_mid':
        this.synthTom(ctx, out, gain, vel, t, 185, 88, 0.27);
        break;
      case 'tom_low':
        this.synthTom(ctx, out, gain, vel, t, 125, 55, 0.35);
        break;
      case 'crash':
        this.synthCymbal(ctx, out, gain, vel, t, 0.95, 5800);
        break;
      case 'ride':
        this.synthRide(ctx, out, gain, vel, t, 1.15);
        break;
      case 'cowbell':
        this.synthCowbell(ctx, out, gain, vel, t);
        break;
      case 'tambourine':
        this.synthTambourine(ctx, out, gain, vel, t);
        break;
      case 'perc_high':
        this.synthTom(ctx, out, gain, vel, t, 640, 290, 0.09);
        break;
      case 'perc_low':
        this.synthTom(ctx, out, gain, vel, t, 360, 150, 0.13);
        break;
    }
  }

  private synthAcousticKick(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    vel: number,
    t: number
  ): void {
    // Low body sine
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145 + vel * 35, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.055);
    osc.frequency.exponentialRampToValueAtTime(38, t + 0.26);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gainVal * 1.15, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.30);

    osc.connect(amp);
    amp.connect(out);
    osc.start(t);
    osc.stop(t + 0.32);

    // Beater click transient
    const click = ctx.createBufferSource();
    click.buffer = this.noiseBuffer!;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600 + vel * 1800, t);
    bp.Q.value = 1.4;

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(gainVal * 0.38 * vel, t);
    clickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.018);

    click.connect(bp);
    bp.connect(clickGain);
    clickGain.connect(out);
    click.start(t);
    click.stop(t + 0.025);
  }

  private synthElectroKick(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    vel: number,
    t: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175 + vel * 30, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.045);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.45);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gainVal * 1.2, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.48);

    osc.connect(amp);
    amp.connect(out);
    osc.start(t);
    osc.stop(t + 0.5);
  }

  private synthAcousticSnare(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    vel: number,
    t: number
  ): void {
    // Shell tone
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220 + vel * 25, t);
    osc.frequency.exponentialRampToValueAtTime(145, t + 0.075);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(gainVal * 0.72, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

    osc.connect(oscGain);
    oscGain.connect(out);
    osc.start(t);
    osc.stop(t + 0.16);

    // Snare wires (band-shaped noise)
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer!;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1100, t);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(4200 + vel * 8500, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(gainVal * (0.55 + vel * 0.4), t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.19);

    noise.connect(hp);
    hp.connect(lp);
    lp.connect(noiseGain);
    noiseGain.connect(out);
    noise.start(t);
    noise.stop(t + 0.21);
  }

  private synthElectroSnare(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    vel: number,
    t: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(250, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.05);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(gainVal * 0.75, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    osc.connect(oscGain);
    oscGain.connect(out);
    osc.start(t);
    osc.stop(t + 0.12);

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer!;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1800, t);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(gainVal * (0.65 + vel * 0.35), t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    noise.connect(hp);
    hp.connect(noiseGain);
    noiseGain.connect(out);
    noise.start(t);
    noise.stop(t + 0.18);
  }

  private synthRimshot(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    vel: number,
    t: number,
    pitchMult = 1
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480 * pitchMult, t);
    osc.frequency.exponentialRampToValueAtTime(260 * pitchMult, t + 0.025);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400 * pitchMult, t);
    bp.Q.value = 3;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gainVal * (0.7 + vel * 0.3), t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.042);

    osc.connect(bp);
    bp.connect(amp);
    amp.connect(out);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  private synthClap(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    vel: number,
    t: number,
    tight: boolean
  ): void {
    const bursts = tight ? [0, 0.011, 0.022] : [0, 0.012, 0.024, 0.034];
    bursts.forEach((offset, idx) => {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer!;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1150 + vel * 600, t + offset);
      bp.Q.value = 1.6;

      const isLast = idx === bursts.length - 1;
      const decay = isLast ? (tight ? 0.14 : 0.19) : 0.02;

      const amp = ctx.createGain();
      amp.gain.setValueAtTime(gainVal * (isLast ? 0.85 : 0.65), t + offset);
      amp.gain.exponentialRampToValueAtTime(0.001, t + offset + decay);

      noise.connect(bp);
      bp.connect(amp);
      amp.connect(out);
      noise.start(t + offset);
      noise.stop(t + offset + decay + 0.02);
    });
  }

  private synthHiHat(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    vel: number,
    t: number,
    decay: number,
    isOpen: boolean,
    hpFreq = 7500
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer!;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(hpFreq, t);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(9800 + vel * 2200, t);
    bp.Q.value = 0.8;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gainVal * 0.55, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + decay);

    noise.connect(hp);
    hp.connect(bp);
    bp.connect(amp);
    amp.connect(out);

    noise.start(t);
    noise.stop(t + decay + 0.03);

    if (isOpen) {
      const voice: ActiveVoice = {
        stop: (stopTime: number) => {
          try {
            amp.gain.cancelScheduledValues(stopTime);
            amp.gain.setValueAtTime(Math.max(amp.gain.value, 0.001), stopTime);
            amp.gain.exponentialRampToValueAtTime(0.0001, stopTime + 0.018);
            noise.stop(stopTime + 0.025);
          } catch {
            // Already stopped
          }
        },
      };
      this.openHiHatVoices.add(voice);
      noise.onended = () => {
        this.openHiHatVoices.delete(voice);
      };
    }
  }

  private synthTom(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    vel: number,
    t: number,
    startFreq: number,
    endFreq: number,
    decay: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq + vel * 18, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + decay * 0.55);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gainVal * 0.9, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + decay);

    osc.connect(amp);
    amp.connect(out);
    osc.start(t);
    osc.stop(t + decay + 0.02);
  }

  private synthCymbal(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    vel: number,
    t: number,
    decay: number,
    hpFreq: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer!;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(hpFreq, t);

    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.setValueAtTime(6000, t);
    shelf.gain.setValueAtTime(vel * 4, t);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gainVal * 0.52, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + decay);

    noise.connect(hp);
    hp.connect(shelf);
    shelf.connect(amp);
    amp.connect(out);

    noise.start(t);
    noise.stop(t + decay + 0.05);
  }

  private synthRide(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    vel: number,
    t: number,
    pitchMult = 1
  ): void {
    // Metallic ping + shimmer tail
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 * pitchMult, t);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(gainVal * 0.16 * vel, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

    osc.connect(oscGain);
    oscGain.connect(out);
    osc.start(t);
    osc.stop(t + 0.38);

    this.synthCymbal(ctx, out, gainVal * 0.72, vel, t, 0.75, 5800);
  }

  private synthCowbell(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    _vel: number,
    t: number
  ): void {
    const freqs = [560, 845];
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(750, t);
    bp.Q.value = 2.4;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gainVal * 0.48, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    bp.connect(amp);
    amp.connect(out);

    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      osc.connect(bp);
      osc.start(t);
      osc.stop(t + 0.18);
    }
  }

  private synthTambourine(
    ctx: AudioContext,
    out: AudioNode,
    gainVal: number,
    vel: number,
    t: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer!;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(8200, t);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gainVal * (0.4 + vel * 0.2), t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

    noise.connect(hp);
    hp.connect(amp);
    amp.connect(out);
    noise.start(t);
    noise.stop(t + 0.16);
  }
}

export const drumEngine = new DrumEngine();
