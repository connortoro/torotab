import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createJiti } from "jiti";

const load = createJiti(import.meta.url);
const { TabPlaybackEngine } = load("../src/lib/audio/playbackEngine.ts");
const { parseTabBytes, pickDefaultTrackIndex } = load("../src/lib/tab/parser.ts");
const { instrumentFor } = load("../src/lib/tab/instruments.ts");
const song = await parseTabBytes(readFileSync(new URL("../canon.gp", import.meta.url)));

test("recognizes the scored parts and picks a guitar ahead of strings or drums", () => {
  assert.deepEqual(song.tracks.map(instrumentFor), ["drive", "strings", "strings", "drums"]);
  assert.equal(pickDefaultTrackIndex({ ...song, tracks: [...song.tracks].reverse() }), 3);
  assert.equal(instrumentFor({ name: "Acoustic Guitar" }), "acoustic");
  assert.equal(instrumentFor({ name: "Solo", program: 27 }), "electric");
  assert.equal(instrumentFor({ name: "Bass", program: 33 }), "bass");
  assert.equal(song.tracks[3].notes[0].midi, 57);
});

test("all parts share a clock through focus, tone, tempo and seek changes", async t => {
  const engine = new TabPlaybackEngine();
  const played = [];
  const clock = { currentTime: 0 };
  let tick;
  globalThis.window = {
    setInterval(fn) { tick = fn; return 1; },
    clearInterval() {},
  };
  t.after(() => { engine.destroy(); delete globalThis.window; });
  const synth = engine.synth;
  t.mock.method(synth, "ready", async () => {});
  t.mock.method(synth, "ensureContext", () => clock);
  t.mock.method(synth, "playNote", (...args) => played.push(args));
  t.mock.getter(synth, "currentTime", () => clock.currentTime);

  const tracks = [25, 27, 33, 0].map((program, i) => ({
    ...song.tracks[i], program,
    notes: [0, 1, 2].map(startBeat => ({
      ...song.tracks[i].notes[0], startBeat, durationBeats: 1,
      isTiedContinuation: i === 0 && startBeat === 1,
    })),
  }));
  engine.loadSong({ ...song, tracks });
  engine.setTempoScale(.5);
  await engine.play();
  assert.deepEqual(played.map(x => x[1]), ["acoustic", "electric", "bass", "drums"]);
  assert.equal(new Set(played.map(x => x[3])).size, 1);
  assert.equal(played[0][4], engine.beatToSongSec(1) * 2);
  engine.setTrackIndex(1);
  assert.equal(synth.focus, 1);
  assert.equal(synth.backing, .25);
  engine.setBacking(0);
  assert.equal(synth.backing, 0);
  engine.setGuitarTone(1, "drive");
  tick();
  assert.equal(played.length, 4);
  clock.currentTime = engine.beatToSongSec(1) * 2;
  tick();
  assert.deepEqual(played.slice(4).map(x => x[1]), ["drive", "bass", "drums"]);
  engine.seek(2);
  tick();
  assert.deepEqual(played.slice(7).map(x => x[2].startBeat), [2, 2, 2, 2]);
  engine.pause();
  tick();
  assert.equal(played.length, 11);
});

test("sample selection covers live tone changes, kit hits and guitar articulations", async t => {
  const { SampleLibrary } = load("../src/lib/audio/samples.ts");
  const library = new SampleLibrary();
  const base = song.tracks[0].notes[0];
  const palm = { ...base, isPalmMuted: true };
  const dead = { ...base, isDead: true };
  const kick = { ...base, midi: 36 };
  t.mock.method(globalThis, "fetch", async url =>
    new Response(readFileSync(new URL("../public" + url, import.meta.url))));
  const context = {
    async decodeAudioData(data) {
      assert.ok(data.byteLength > 100);
      return { sampleRate: 44100, getChannelData: () => Float32Array.of(.1) };
    },
  };
  await library.ready(context, [{ notes: [base, palm, dead] }, { notes: [kick] }], ["drive", "drums"]);
  const first = library.pick("drive", base);
  assert.equal(first.bank, "electric");
  assert.notEqual(first.buffer, library.pick("electric", base).buffer);
  assert.equal(library.pick("acoustic", base).bank, "acoustic");
  assert.equal(library.pick("drive", palm).bank, "palm");
  assert.equal(library.pick("electric", dead).bank, "dead");
  assert.equal(library.pick("drums", kick).rate, 1);
});
