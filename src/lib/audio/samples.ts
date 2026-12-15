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

function prepare(buffer: AudioBuffer): Sample {
  // Find the pick after encoder padding, leaving the start of the transient intact.
  const data = buffer.getChannelData(0);
  const start = Math.max(0, data.findIndex(x => Math.abs(x) > .003) - 32);
  const end = Math.min(data.length, start + Math.floor(buffer.sampleRate * .14));
  let energy = 0;
  for (let i = start; i < end; i++) energy += data[i] ** 2;
  const rms = Math.sqrt(energy / (end - start));
  return { buffer, offset: start / buffer.sampleRate, gain: Math.min(3, .095 / rms) };
}

function pitchFor(bank: Bank, note: TabNote) {
  return bank === "dead" ? 64 - note.stringIndex * 5 : note.midi;
}

type BankData = Record<number, string[]>;

export class SampleLibrary {
  private banks = new Map<Bank, Promise<BankData>>();
  private zones = new Map<Bank, Map<number, Zone>>();

  private load(name: Bank): Promise<BankData> {
    const pending = this.banks.get(name);
    if (pending) return pending;
    const request = fetch(`/guitar/${name}.json`).then(response => {
      if (!response.ok) throw new Error(`Could not load ${name}`);
      return response.json();
    }).catch(error => {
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
        const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0));
        return prepare(await ctx.decodeAudioData(bytes.buffer));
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
      else if (note.velocity >= .95) take = 1;
    }
    const rate = bank === "drums" || bank === "dead" ? 1 : 2 ** ((pitch - zone.root) / 12);
    return { ...zone.takes[take], rate, bank };
  }
}
