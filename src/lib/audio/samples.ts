import { Instrument, isGuitar } from "../tab/instruments";
import type { TabNote, TabTrack } from "../tab/types";

type Bank = Exclude<Instrument, "drive"> | "palm" | "dead";
type Zone = { root: number; takes: Sample[]; next: number };
type Sample = { buffer: AudioBuffer; offset: number; gain: number };

function bankFor(sound: Instrument, note: TabNote): Bank {
  if (note.isDead && (isGuitar(sound) || sound === "bass")) return "dead";
  if (note.isPalmMuted && isGuitar(sound)) return "palm";
  return sound === "drive" ? "electric" : sound;
}

function decodeBase64(value: string): ArrayBuffer {
  const binary = atob(value);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function prepare(buffer: AudioBuffer): Sample {
  // Find the pick after encoder padding, leaving the start of the transient intact.
  const data = buffer.getChannelData(0);
  let idx = -1;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    if (v > 0.003 || v < -0.003) {
      idx = i;
      break;
    }
  }
  const start = Math.max(0, idx - 32);
  const end = Math.min(data.length, start + Math.floor(buffer.sampleRate * .14));
  let energy = 0;
  for (let i = start; i < end; i++) {
    const v = data[i];
    energy += v * v;
  }
  const rms = Math.sqrt(energy / Math.max(1, end - start));
  return { buffer, offset: start / buffer.sampleRate, gain: Math.min(3, .095 / rms) };
}

function pitchFor(bank: Bank, note: TabNote) {
  return bank === "dead" ? 64 - note.stringIndex * 5 : note.midi;
}

type BankData = Record<number, string[]>;

function parseBank(name: Bank, data: unknown): BankData {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error(`Invalid ${name} sample bank`);
  }
  const bank: BankData = {};
  for (const [key, value] of Object.entries(data)) {
    if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) > 127) continue;
    // One recording per pitch and multiple alternate takes are both supported.
    const takes = typeof value === "string" ? [value] : value;
    if (!Array.isArray(takes) || !takes.length ||
        !takes.every(take => typeof take === "string" && take.trim().length > 0)) {
      throw new Error(`Invalid ${name} sample at MIDI note ${key}`);
    }
    bank[Number(key)] = takes;
  }
  if (!Object.keys(bank).length) throw new Error(`Empty ${name} sample bank`);
  return bank;
}

async function fetchBank(name: Bank, retry = false): Promise<BankData> {
  try {
    const response = await fetch(`/guitar/${name}.json`, {
      cache: retry ? "reload" : "default",
    });
    if (!response.ok) throw new Error(`Could not load ${name} (HTTP ${response.status})`);
    return parseBank(name, await response.json());
  } catch (error) {
    if (retry) throw error;
    // A transient failure in one part shouldn't interrupt the whole score.
    await new Promise(resolve => setTimeout(resolve, 250));
    return fetchBank(name, true);
  }
}

export class SampleLibrary {
  private banks = new Map<Bank, Promise<BankData>>();
  private zones = new Map<Bank, Map<number, Zone>>();

  private load(name: Bank): Promise<BankData> {
    const pending = this.banks.get(name);
    if (pending) return pending;
    const request = fetchBank(name).catch(error => {
      this.banks.delete(name);
      throw error;
    });
    this.banks.set(name, request);
    return request;
  }

  private async prepareBank(ctx: AudioContext, name: Bank, pitches: Set<number>) {
    const data = await this.load(name);
    const roots = Object.keys(data).map(Number);
    const zones = this.zones.get(name) ?? new Map<number, Zone>();
    this.zones.set(name, zones);
    // Nearby pitches share one recording. Decode only the zones this score
    // uses, which saves most of the memory on small tabs and sparse drum kits.
    const required = new Map<number, number>();
    for (const pitch of pitches) {
      const root = roots.reduce((a, b) =>
        Math.abs(pitch - a) <= Math.abs(pitch - b) ? a : b);
      required.set(pitch, root);
    }
    await Promise.all([...new Set(required.values())].map(async root => {
      if (zones.has(root)) return;
      const takes = await Promise.all(data[root].map(async value => {
        return prepare(await ctx.decodeAudioData(decodeBase64(value)));
      }));
      zones.set(root, { root, takes, next: 0 });
    }));
    for (const [pitch, root] of required) zones.set(pitch, zones.get(root)!);
  }

  async ready(ctx: AudioContext, tracks: TabTrack[], sounds: Instrument[]) {
    const needed = new Map<Bank, Set<number>>();
    function add(bank: Bank, pitch: number) {
      if (!needed.has(bank)) needed.set(bank, new Set());
      needed.get(bank)!.add(pitch);
    }
    tracks.forEach((track, i) => {
      for (const note of track.notes) {
        if (note.isTiedContinuation) continue;
        const bank = bankFor(sounds[i], note);
        add(bank, pitchFor(bank, note));
        // Tone changes must work mid-phrase without stopping the transport.
        if (bank === "electric" || bank === "acoustic") {
          add(bank === "electric" ? "acoustic" : "electric", note.midi);
        }
      }
    });
    await Promise.all([...needed].map(([bank, pitches]) => this.prepareBank(ctx, bank, pitches)));
  }

  pick(sound: Instrument, note: TabNote) {
    const bank = bankFor(sound, note);
    const pitch = pitchFor(bank, note);
    const zone = this.zones.get(bank)!.get(pitch)!;
    // Alternate pick recordings on repeats. Reserve the gentler acoustic
    // attack for quiet or legato notes and the hard pick for accents.
    let take = zone.next++ % zone.takes.length;
    if (bank === "acoustic") {
      if (note.velocity < .7 || note.legato || note.isGhost) take = 0;
      else if (note.velocity >= .95 && zone.takes.length > 1) take = 1;
    }
    const rate = bank === "drums" || bank === "dead" ? 1 : 2 ** ((pitch - zone.root) / 12);
    return { ...zone.takes[take], rate, bank };
  }
}
