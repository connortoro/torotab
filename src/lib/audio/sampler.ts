import { Instrument, isGuitar } from "../tab/instruments";
import type { TabNote, TabTrack } from "../tab/types";
import { createChannel, createMix } from "./mix";
import { SampleLibrary } from "./samples";

interface Voice {
  source: AudioScheduledSourceNode;
  gate: GainNode;
  end: number;
}

function pitchEnvelope(param: AudioParam, note: TabNote, start: number, duration: number) {
  const points = note.bendPoints;
  if (points?.length) {
    param.setValueAtTime(points[0].semitones * 100, start);
    for (const p of points.slice(1)) {
      param.linearRampToValueAtTime(p.semitones * 100, start + duration * p.position);
    }
  } else if (note.slideOut) {
    const shift = note.slideSemitones ??
      (note.slideOut === "up" ? 4 : note.slideOut === "down" ? -4 : 0);
    param.setValueAtTime(0, start + duration - Math.min(.11, duration * .45));
    param.linearRampToValueAtTime(shift * 100, start + duration);
  } else if (note.hasVibrato) {
    for (let t = .1; t < duration; t += .01) {
      const depth = Math.min(22, (t - .1) * 160);
      param.linearRampToValueAtTime(depth * Math.sin(2 * Math.PI * 5.4 * (t - .1)), start + t);
    }
  }
}

export class Sampler {
  private ctx: AudioContext | null = null;
  private output!: AudioNode;
  private master!: GainNode;
  private volume = .8;
  private library = new SampleLibrary();
  private voices = new Set<Voice>();
  private strings = new Map<string, Voice>();
  private channels = new Map<number, ReturnType<typeof createChannel>>();
  private focus = 0;
  private backing = .25;

  public ensureContext() {
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext();
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      this.output = createMix(ctx, this.master);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  public ready(tracks: TabTrack[], sounds: Instrument[]) {
    return this.library.ready(this.ensureContext(), tracks, sounds);
  }

  public get currentTime() {
    return this.ctx?.currentTime ?? 0;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx) this.master.gain.setTargetAtTime(this.volume, this.currentTime, .015);
  }

  public setMix(focus: number, backing: number) {
    this.focus = focus;
    this.backing = backing;
    for (const [i, channel] of this.channels) {
      channel.level.gain.setTargetAtTime(i === focus ? 1 : backing, this.currentTime, .015);
      channel.pan.pan.setTargetAtTime(this.panFor(i, channel.sound), this.currentTime, .015);
    }
  }

  private panFor(i: number, sound: Instrument) {
    return i === this.focus || sound === "bass" || sound === "drums" ? 0 : i % 2 ? -.32 : .32;
  }

  private channelFor(i: number, sound: Instrument) {
    let channel = this.channels.get(i);
    if (channel?.sound !== sound) {
      channel?.pan.disconnect();
      channel = createChannel(this.ctx!, sound, this.output);
      channel.level.gain.value = i === this.focus ? 1 : this.backing;
      channel.pan.pan.value = this.panFor(i, sound);
      this.channels.set(i, channel);
    }
    return channel.input;
  }

  public resetChannels() {
    for (const channel of this.channels.values()) channel.pan.disconnect();
    this.channels.clear();
  }

  public destroy() {
    this.resetChannels();
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }

  private release(voice: Voice, when: number) {
    if (when + .015 >= voice.end) return;
    voice.gate.gain.setTargetAtTime(0, when, .0025);
    voice.end = when + .015;
    voice.source.stop(voice.end);
  }

  public stopAll() {
    for (const voice of this.voices) this.release(voice, this.currentTime);
    this.strings.clear();
  }

  private connectVoice(source: AudioScheduledSourceNode, gain: GainNode, end: number,
                       output: AudioNode, key?: string) {
    // Separate gates let pause and seek silence notes already queued ahead.
    const gate = gain.context.createGain();
    gain.connect(gate).connect(output);
    const voice = { source, gate, end };
    this.voices.add(voice);
    if (key) this.strings.set(key, voice);
    source.onended = () => {
      this.voices.delete(voice);
      if (key && this.strings.get(key) === voice) this.strings.delete(key);
      gate.disconnect();
    };
    source.stop(end);
  }

  public playNote(i: number, sound: Instrument, note: TabNote, time: number,
                  duration: number, strength: number) {
    const ctx = this.ctx!;
    const start = Math.max(ctx.currentTime, time);
    const sample = this.library.pick(sound, note);
    // Only the same physical string chokes its predecessor. Piano chords,
    // cymbals and other parts may share the same tab row.
    const key = (isGuitar(sound) || sound === "bass") && note.stringKey !== null
      ? `${i}:${note.stringKey ?? note.stringIndex}`
      : sound === "drums" && [42, 44, 46].includes(note.midi) ? `${i}:hat` : undefined;
    const previous = key && this.strings.get(key);
    if (previous) this.release(previous, start);

    const source = ctx.createBufferSource();
    source.buffer = sample.buffer;
    source.playbackRate.value = sample.rate;
    const gain = ctx.createGain();
    const legato = Boolean(note.legato);
    const level = sample.gain * note.velocity * strength * (note.isGhost ? .55 : 1) * (legato ? .84 : 1);
    const dead = sample.bank === "dead";
    const drum = sound === "drums";
    let hold = duration;
    let release = .15;
    if (drum || dead) {
      hold = dead ? .065 : sample.buffer.duration;
      release = .045;
    } else {
      pitchEnvelope(source.detune, note, start, duration);
      if (note.staccato) hold *= .45;
      else if (note.letRing) hold = Math.max(hold, 2.5);
      if (sample.bank === "palm") {
        hold = Math.min(hold, .18);
        release = .085;
      }
    }
    const sustain = start + hold;
    const end = sustain + release;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(level, start + (legato ? .012 : .0007));
    gain.gain.setValueAtTime(level, sustain);
    gain.gain.exponentialRampToValueAtTime(.00001, end);
    source.connect(gain);
    source.start(start, sample.offset + (legato ? .035 : 0));
    this.connectVoice(source, gain, end, this.channelFor(i, sound), key);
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
    this.connectVoice(osc, gain, when + 0.045, this.master);
  }
}
