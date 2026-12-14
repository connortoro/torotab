import type { TabBendPoint } from "../tab/types";

export interface PluckOptions {
  midi: number;
  time: number;
  durationSec: number;
  velocity: number;
  stringIndex: number;
  deadStroke?: { level: number; delay: number };
  isPalmMuted?: boolean;
  isLegato?: boolean;
  electric?: boolean;
  bendPoints?: TabBendPoint[];
}

interface Sample {
  buffer: AudioBuffer;
  offset: number;
  gain: number;
}

interface Voice {
  source: AudioScheduledSourceNode;
  gate: GainNode;
  end: number;
}

// Remove MP3 encoder padding before scheduling the attack. Match the energy
// of the first 80 ms across sample zones without amplifying individual peaks.
function prepareSample(buffer: AudioBuffer): Sample {
  const data = buffer.getChannelData(0);
  const start = Math.max(0, data.findIndex(x => Math.abs(x) > 0.002) - 16);
  const end = Math.min(data.length, start + Math.floor(buffer.sampleRate * 0.08));
  let energy = 0;
  let peak = 0;
  for (let i = start; i < end; i++) {
    energy += data[i] ** 2;
    peak = Math.max(peak, Math.abs(data[i]));
  }
  const rms = Math.sqrt(energy / (end - start));
  return {
    buffer,
    offset: start / buffer.sampleRate,
    gain: Math.min(5, 0.32 / peak, 0.085 / rms),
  };
}

function scheduleBend(
  detune: AudioParam, points: TabBendPoint[], when: number, duration: number
) {
  // Absolute cents on one voice. The first point can already be bent, and
  // tied notes can hold or release it without another pick attack.
  detune.setValueAtTime(points[0].semitones * 100, when);
  for (const point of points.slice(1)) {
    detune.linearRampToValueAtTime(point.semitones * 100, when + duration * point.position);
  }
}

export class AcousticGuitarSynth {
  private ctx: AudioContext | null = null;
  private output!: AudioNode;
  private master!: GainNode;
  private volume = 0.8;
  private loading?: Promise<void>;
  private samples = new Map<string, Sample>();
  private voices = new Set<Voice>();
  private strings = new Map<number, Voice>();

  public ensureContext() {
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 12;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.1;
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      compressor.connect(this.master).connect(ctx.destination);
      this.output = compressor;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  public ready() {
    const ctx = this.ensureContext();
    return this.loading ??= this.load(ctx).catch(error => {
      this.loading = undefined;
      throw error;
    });
  }

  private async load(ctx: AudioContext) {
    const response = await fetch("/guitar/bank.json");
    if (!response.ok) throw new Error("Guitar samples unavailable");
    const bank: Record<string, string> = await response.json();
    await Promise.all(Object.entries(bank).map(async ([key, encoded]) => {
      const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
      const sample = prepareSample(await ctx.decodeAudioData(bytes.buffer));
      this.samples.set(key, sample);
    }));
  }

  public get currentTime() {
    return this.ctx?.currentTime ?? 0;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx) this.master.gain.setTargetAtTime(this.volume, this.currentTime, 0.015);
  }

  private release(voice: Voice, when: number) {
    if (when + 0.012 >= voice.end) return;
    voice.gate.gain.setTargetAtTime(0, when, 0.002);
    voice.end = when + 0.012;
    voice.source.stop(voice.end);
  }

  public stopAll() {
    for (const voice of this.voices) this.release(voice, this.currentTime);
    this.strings.clear();
  }

  private connectVoice(source: AudioScheduledSourceNode, gain: GainNode, end: number, string?: number) {
    // A separate gate lets pause, seek and string changes fade even voices
    // already scheduled in the lookahead window, without editing their envelopes.
    const gate = gain.context.createGain();
    gain.connect(gate).connect(this.output);
    const voice = { source, gate, end };
    this.voices.add(voice);
    if (string !== undefined) this.strings.set(string, voice);
    source.onended = () => {
      this.voices.delete(voice);
      if (string !== undefined && this.strings.get(string) === voice) this.strings.delete(string);
      gate.disconnect();
    };
    source.stop(end);
  }

  public pluck(opts: PluckOptions) {
    const ctx = this.ensureContext();
    const { stringIndex, deadStroke, isPalmMuted, durationSec } = opts;
    const when = Math.max(ctx.currentTime, opts.time);
    const previous = this.strings.get(stringIndex);
    if (previous) this.release(previous, when);

    const kind = deadStroke || isPalmMuted ? "mute" : opts.electric ? "clean" : "steel";
    const midi = opts.midi;
    const root = Math.max(36, Math.min(deadStroke || isPalmMuted ? 81 : 87, Math.round(midi / 3) * 3));
    const sample = this.samples.get(kind + root)!;
    const source = ctx.createBufferSource();
    source.buffer = sample.buffer;
    source.playbackRate.value = 2 ** ((midi - root) / 12);
    if (!deadStroke && opts.bendPoints?.length) {
      scheduleBend(source.detune, opts.bendPoints, when, durationSec);
    }

    const gain = ctx.createGain();
    const level = sample.gain * opts.velocity * (deadStroke?.level ?? (opts.isLegato ? 0.83 : 1));
    const start = when + (deadStroke?.delay ?? 0);
    const attack = opts.isLegato ? 0.009 : 0.001;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + attack);
    let end: number;
    if (deadStroke) {
      // Keep the recorded pick scraping the string. Suppress the ringing
      // fundamental and let the upper partials die away under the fretting hand.
      const filter = ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 650;
      filter.Q.value = -3;
      source.connect(filter).connect(gain);
      gain.gain.exponentialRampToValueAtTime(level * 0.18, start + 0.023);
      end = start + 0.055;
    } else {
      source.connect(gain);
      if (isPalmMuted) {
        end = start + Math.min(0.21, durationSec + 0.025);
        gain.gain.exponentialRampToValueAtTime(level * 0.32, start + (end - start) * 0.55);
      } else {
        gain.gain.setValueAtTime(level, start + durationSec);
        end = start + durationSec + 0.11;
      }
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    source.start(start, sample.offset + (!deadStroke && opts.isLegato ? 0.018 : 0));
    this.connectVoice(source, gain, end, stringIndex);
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

    osc.start(when);
    this.connectVoice(osc, gain, when + 0.045);
  }
}
