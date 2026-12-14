import { Soundfont } from "smplr";
import { TabBendPoint } from "../tab/types";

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
  hasBend?: boolean;
  bendPoints?: TabBendPoint[];
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function resolveBendPoints(opts: PluckOptions): TabBendPoint[] | null {
  if (opts.bendPoints && opts.bendPoints.length > 0) {
    return opts.bendPoints;
  }
  if (opts.hasBend) {
    return [
      { position: 0, semitones: 0 },
      { position: 0.3, semitones: 2 },
    ];
  }
  return null;
}

/**
 * Sampled Steel-String Acoustic Guitar powered by `smplr` Soundfont,
 * with a clean lightweight Web Audio fallback if samples are still loading or offline.
 */
export class AcousticGuitarSynth {
  private ctx: AudioContext | null = null;
  private outputBus: AudioNode | null = null;
  private masterGain: GainNode | null = null;
  private soundfont: Soundfont | null = null;
  private soundfontReady = false;
  private soundfontLoading = false;
  // 3 string registers (high, mid, low) x 4 subtle variations for natural dead-note strumming
  private deadNoteBuffers: AudioBuffer[][] | null = null;
  private deadNoteCounter = 0;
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
      this.outputBus = compressor;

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

  /**
   * Generates heavily damped Karplus-Strong string-choke buffers across 3 string registers
   * (high plain strings, mid strings, low wound strings) with 4 variations each.
   * Produces a crisp, percussive acoustic guitar "chk/tchk" with zero sub-bass kick thump.
   */
  private getDeadNoteBuffers(ctx: AudioContext): AudioBuffer[][] {
    if (this.deadNoteBuffers) return this.deadNoteBuffers;

    const sampleRate = ctx.sampleRate;
    // Registers: 0 = high strings (e/B), 1 = mid strings (G/D), 2 = low wound strings (A/E)
    const registerConfigs = [
      { durSec: 0.036, baseFreq: 680, damping: 0.44, brightness: 0.62, pickMix: 0.52 },
      { durSec: 0.044, baseFreq: 420, damping: 0.48, brightness: 0.48, pickMix: 0.44 },
      { durSec: 0.052, baseFreq: 265, damping: 0.52, brightness: 0.36, pickMix: 0.36 },
    ];

    this.deadNoteBuffers = registerConfigs.map((cfg) => {
      const variants: AudioBuffer[] = [];
      for (let v = 0; v < 4; v++) {
        const totalSamples = Math.floor(sampleRate * cfg.durSec);
        const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
        const out = buffer.getChannelData(0);

        const freqJitter = 1 + (v - 1.5) * 0.055;
        const delayLen = Math.max(
          16,
          Math.round(sampleRate / (cfg.baseFreq * freqJitter))
        );
        const delay = new Float32Array(delayLen);

        // Seed delay line with band-limited pick excitation (no DC / sub-bass)
        let prevNoise = 0;
        for (let i = 0; i < delayLen; i++) {
          const white = Math.random() * 2 - 1;
          const hp = white - prevNoise * 0.85;
          prevNoise = white;
          delay[i] = hp * 0.7;
        }

        let ptr = 0;
        let lpState = 0;
        let prevPickWhite = 0;
        let hpX = 0;
        let hpY = 0;
        let maxAbs = 0.001;

        for (let i = 0; i < totalSamples; i++) {
          const t = i / totalSamples;
          const nextPtr = (ptr + 1) % delayLen;
          // Heavily damped string reflection (fretting finger absorbs energy quickly)
          const rawString = 0.5 * (delay[ptr] + delay[nextPtr]);
          lpState = lpState * (1 - cfg.brightness) + rawString * cfg.brightness;
          delay[ptr] = lpState * cfg.damping;
          ptr = nextPtr;

          // Crisp pick-on-string scratch transient (decays in ~4ms)
          const pickEnv = Math.exp(-i / (sampleRate * 0.0038));
          const white = Math.random() * 2 - 1;
          const pickClick = (white - prevPickWhite) * pickEnv * cfg.pickMix;
          prevPickWhite = white;

          // Overall damped string envelope
          const env = Math.pow(1 - t, 2.4);
          const mixed = (lpState * 0.78 + pickClick) * env;

          // 1-pole high-pass (~220Hz) to guarantee zero low-end kick-drum boom
          const hpOut = mixed - hpX + 0.96 * hpY;
          hpX = mixed;
          hpY = hpOut;

          out[i] = hpOut;
          const abs = Math.abs(hpOut);
          if (abs > maxAbs) maxAbs = abs;
        }

        // Normalize peak to a consistent, natural level
        const norm = 0.42 / maxAbs;
        for (let i = 0; i < totalSamples; i++) {
          out[i] *= norm;
        }
        variants.push(buffer);
      }
      return variants;
    });

    return this.deadNoteBuffers;
  }

  private playDeadNote(ctx: AudioContext, opts: PluckOptions, when: number, vel: number) {
    if (!this.masterGain) return;
    const banks = this.getDeadNoteBuffers(ctx);

    // Choose register from stringIndex (0 = highest string) or fall back to midi pitch
    let reg = 1;
    if (opts.stringIndex !== undefined) {
      reg = opts.stringIndex <= 1 ? 0 : opts.stringIndex <= 3 ? 1 : 2;
    } else if (opts.midi >= 59) {
      reg = 0;
    } else if (opts.midi <= 47) {
      reg = 2;
    }

    const variants = banks[reg];
    const buffer = variants[this.deadNoteCounter++ % variants.length];

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    // Slight natural pitch variation + subtle pitch scaling by midi within the register
    const registerCenterMidi = reg === 0 ? 62 : reg === 1 ? 52 : 43;
    const midiRatio = Math.pow(
      2,
      Math.max(-5, Math.min(5, opts.midi - registerCenterMidi)) / 28
    );
    src.playbackRate.setValueAtTime(
      midiRatio * (0.97 + Math.random() * 0.06),
      when
    );

    // High-pass ensures zero sub-bass thump; bandpass adds acoustic string/body woody character
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(reg === 0 ? 420 : reg === 1 ? 300 : 220, when);

    const tone = ctx.createBiquadFilter();
    tone.type = "bandpass";
    tone.frequency.setValueAtTime(reg === 0 ? 1950 : reg === 1 ? 1350 : 880, when);
    tone.Q.setValueAtTime(0.85, when);

    const g = ctx.createGain();
    g.gain.setValueAtTime(vel * 0.58, when);

    src.connect(hp);
    hp.connect(tone);
    tone.connect(g);
    g.connect(this.outputBus ?? this.masterGain);
    src.start(when);
  }

  private playFallbackPluck(ctx: AudioContext, opts: PluckOptions, when: number) {
    if (!this.masterGain) return;
    const midi = opts.isHarmonic ? opts.midi + 12 : opts.midi;
    const bendPoints = resolveBendPoints(opts);
    const initialSemitones = bendPoints ? bendPoints[0].semitones : 0;
    const baseFreq = midiToFreq(midi);
    const startFreq = midiToFreq(midi + initialSemitones);
    const vel = Math.max(0.1, Math.min(1, opts.velocity ?? 0.8));
    const dur = opts.isPalmMuted
      ? Math.min(0.2, opts.durationSec)
      : Math.min(4.0, Math.max(0.22, opts.durationSec + 0.22));

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = "triangle";
    osc2.type = "sine";
    osc1.frequency.setValueAtTime(startFreq, when);
    osc2.frequency.setValueAtTime(startFreq * 2, when);

    if (bendPoints && bendPoints.length > 1) {
      const bendSpanSec = Math.max(0.06, opts.durationSec);
      let prevPoint = bendPoints[0];
      for (let i = 1; i < bendPoints.length; i++) {
        const curr = bendPoints[i];
        if (Math.abs(curr.semitones - prevPoint.semitones) > 1e-3) {
          const segStart = when + prevPoint.position * bendSpanSec;
          const segEnd = Math.max(
            segStart + 0.012,
            when + curr.position * bendSpanSec
          );
          const prevFreq = baseFreq * Math.pow(2, prevPoint.semitones / 12);
          const targetFreq = baseFreq * Math.pow(2, curr.semitones / 12);
          osc1.frequency.setValueAtTime(prevFreq, segStart);
          osc1.frequency.exponentialRampToValueAtTime(targetFreq, segEnd);
          osc2.frequency.setValueAtTime(prevFreq * 2, segStart);
          osc2.frequency.exponentialRampToValueAtTime(targetFreq * 2, segEnd);
        }
        prevPoint = curr;
      }
    }

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(opts.isPalmMuted ? 750 : 2800, when);
    filter.frequency.exponentialRampToValueAtTime(
      opts.isPalmMuted ? 320 : 420,
      when + dur
    );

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
      this.playDeadNote(ctx, opts, when, vel);
      return;
    }

    if (this.soundfont && this.soundfontReady) {
      const noteMidi = Math.max(
        28,
        Math.min(108, opts.isHarmonic ? opts.midi + 12 : opts.midi)
      );
      const bendPoints = resolveBendPoints(opts);
      const initialSemitones = bendPoints ? bendPoints[0].semitones : 0;

      const dur = opts.isPalmMuted
        ? Math.min(0.16, Math.max(0.06, opts.durationSec * 0.55))
        : Math.min(4.5, Math.max(0.18, opts.durationSec + 0.25));
      const velScale = opts.isLegato ? 88 : opts.isPalmMuted ? 102 : 112;
      const midiVel = Math.round(Math.max(25, Math.min(127, vel * velScale)));

      const palmMuteCutoff = opts.isPalmMuted
        ? Math.round(Math.min(1350, Math.max(650, midiToFreq(noteMidi) * 3.0)))
        : undefined;

      try {
        const handle = this.soundfont.start({
          note: noteMidi,
          time: when,
          duration: dur,
          velocity: midiVel,
          detune: initialSemitones !== 0 ? initialSemitones * 100 : undefined,
          lpfCutoffHz: palmMuteCutoff,
          ampRelease: opts.isPalmMuted ? 0.055 : undefined,
        });

        if (bendPoints && bendPoints.length > 1) {
          const bendSpanSec = Math.max(0.06, opts.durationSec);
          let prevPoint = bendPoints[0];
          let lastScheduledEnd = when;
          for (let i = 1; i < bendPoints.length; i++) {
            const curr = bendPoints[i];
            if (Math.abs(curr.semitones - prevPoint.semitones) > 1e-3) {
              const rawStart = when + prevPoint.position * bendSpanSec;
              const rawEnd = when + curr.position * bendSpanSec;
              // Offset slightly from any previous ramp's end so smplr's ParamRamp
              // cancelScheduledValues(t0) does not cancel the prior ramp's endpoint.
              const segStart = Math.max(
                rawStart,
                lastScheduledEnd > when ? lastScheduledEnd + 0.0005 : when
              );
              const segDur = Math.max(0.015, rawEnd - segStart);
              handle.glideTo(
                curr.semitones - initialSemitones,
                segDur,
                segStart
              );
              lastScheduledEnd = segStart + segDur;
            }
            prevPoint = curr;
          }
        }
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
