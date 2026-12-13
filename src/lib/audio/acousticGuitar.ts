import { Soundfont } from "smplr";

export interface PluckOptions {
  midi: number;
  time: number;
  durationSec: number;
  velocity?: number;
  isDead?: boolean;
  isPalmMuted?: boolean;
  isHarmonic?: boolean;
  isLegato?: boolean;
  stringIndex?: number;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Sampled Steel-String Acoustic Guitar powered by `smplr` Soundfont,
 * with a clean lightweight Web Audio fallback if samples are still loading or offline.
 */
export class AcousticGuitarSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private soundfont: Soundfont | null = null;
  private soundfontReady = false;
  private soundfontLoading = false;
  private deadNoteBuffer: AudioBuffer | null = null;
  private volume = 0.8;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 18;
      compressor.ratio.value = 3.5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.12;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.initSoundfont(this.ctx, compressor);
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private initSoundfont(ctx: AudioContext, destination: AudioNode) {
    if (this.soundfontLoading || this.soundfontReady) return;
    this.soundfontLoading = true;
    try {
      const sf = new Soundfont(ctx, {
        instrument: "acoustic_guitar_steel",
        destination,
        volume: 105,
      });
      this.soundfont = sf;
      sf.load
        .then(() => {
          this.soundfontReady = true;
          this.soundfontLoading = false;
        })
        .catch(() => {
          this.soundfontLoading = false;
        });
    } catch {
      this.soundfontLoading = false;
    }
  }

  public get currentTime(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.volume,
        this.ctx.currentTime,
        0.015
      );
    }
  }

  public stopAll() {
    try {
      this.soundfont?.stop();
    } catch {
      // ignore
    }
  }

  private getDeadNoteBuffer(ctx: AudioContext): AudioBuffer {
    if (this.deadNoteBuffer) return this.deadNoteBuffer;
    const sampleRate = ctx.sampleRate;
    const totalSamples = Math.floor(sampleRate * 0.055);
    const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
    const out = buffer.getChannelData(0);

    let lp = 0;
    for (let i = 0; i < totalSamples; i++) {
      const t = i / totalSamples;
      const env = Math.pow(1 - t, 3.2);
      const noise = Math.random() * 2 - 1;
      lp = lp * 0.75 + noise * 0.25;
      const thump = Math.sin(2 * Math.PI * (150 - 80 * t) * (i / sampleRate));
      out[i] = (lp * 0.5 + thump * 0.5) * env * 0.45;
    }
    this.deadNoteBuffer = buffer;
    return buffer;
  }

  private playFallbackPluck(ctx: AudioContext, opts: PluckOptions, when: number) {
    if (!this.masterGain) return;
    const midi = opts.isHarmonic ? opts.midi + 12 : opts.midi;
    const freq = midiToFreq(midi);
    const vel = Math.max(0.1, Math.min(1, opts.velocity ?? 0.8));
    const dur = opts.isPalmMuted
      ? Math.min(0.22, opts.durationSec)
      : Math.min(2.2, Math.max(0.22, opts.durationSec + 0.25));

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = "triangle";
    osc2.type = "sine";
    osc1.frequency.setValueAtTime(freq, when);
    osc2.frequency.setValueAtTime(freq * 2, when);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(opts.isPalmMuted ? 900 : 2800, when);
    filter.frequency.exponentialRampToValueAtTime(420, when + dur);

    const gain = ctx.createGain();
    const peak = (opts.isLegato ? 0.16 : 0.22) * vel;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, when + dur);

    const g2 = ctx.createGain();
    g2.gain.value = 0.28;

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + dur + 0.03);
    osc2.stop(when + dur + 0.03);
  }

  public pluck(opts: PluckOptions) {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const when = Math.max(ctx.currentTime + 0.002, opts.time);
    const vel = Math.max(0.1, Math.min(1, opts.velocity ?? 0.8));

    if (opts.isDead) {
      const src = ctx.createBufferSource();
      src.buffer = this.getDeadNoteBuffer(ctx);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vel * 0.65, when);
      src.connect(g);
      g.connect(this.masterGain);
      src.start(when);
      return;
    }

    if (this.soundfont && this.soundfontReady) {
      const noteMidi = Math.max(
        28,
        Math.min(108, opts.isHarmonic ? opts.midi + 12 : opts.midi)
      );
      const dur = opts.isPalmMuted
        ? Math.min(0.18, Math.max(0.08, opts.durationSec * 0.65))
        : Math.min(3.0, Math.max(0.18, opts.durationSec + 0.28));
      const midiVel = Math.round(
        Math.max(25, Math.min(127, vel * (opts.isLegato ? 88 : 112)))
      );

      try {
        this.soundfont.start({
          note: noteMidi,
          time: when,
          duration: dur,
          velocity: midiVel,
        });
        return;
      } catch {
        // fall through to clean fallback
      }
    }

    this.playFallbackPluck(ctx, opts, when);
  }

  public playMetronomeClick(time: number, accented: boolean) {
    const ctx = this.ensureContext();
    const when = Math.max(ctx.currentTime + 0.002, time);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(accented ? 1280 : 880, when);
    osc.frequency.exponentialRampToValueAtTime(accented ? 620 : 440, when + 0.025);

    gain.gain.setValueAtTime(accented ? 0.2 : 0.12, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(when);
    osc.stop(when + 0.045);
  }
}
