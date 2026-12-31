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

const { validVideo, youtubeId, youtubeStart } = load("../src/lib/videoSync.ts");
const example = await parseTabBytes(
  readFileSync(new URL("fixtures/ode-to-joy.gp5", import.meta.url)), "ode-to-joy.gp5"
);
const video = JSON.parse(readFileSync(new URL("fixtures/ode-to-joy.json", import.meta.url)));

test("YouTube URLs are normalized and maps reject invalid or unordered anchors", () => {
  for (const url of ["https://youtu.be/", "https://www.youtube.com/watch?v=", "https://m.youtube.com/shorts/"]) {
    assert.equal(youtubeId(url + video.videoId), video.videoId);
  }
  assert.equal(youtubeId("https://youtube.com.example.net/watch?v=" + video.videoId), null);
  assert.ok(validVideo(video, example.totalBeats));
  for (const points of [[], [null], [{ beat: 1, seconds: 1 }], ...[
    [1, 3], [0, 10], [129, 10], [1, Infinity], [NaN, 10],
  ].map(([beat, seconds]) => [video.points[0], { beat, seconds }])]) {
    assert.equal(validVideo({ ...video, points }, example.totalBeats), false);
  }
});

test("attached links start at the shared timestamp or the beginning", () => {
  const url = "https://youtu.be/" + video.videoId;
  assert.equal(youtubeStart(url), 0);
  assert.equal(youtubeStart(url + "?t=1m12s"), 72);
  assert.equal(youtubeStart(url + "?start=5.063"), 5.063);
});

test("the saved map matches every Ode to Joy attack in both directions", () => {
  const engine = new TabPlaybackEngine();
  engine.loadSong(example);
  const notes = example.tracks[0].notes;
  assert.equal(notes.length, 124);
  assert.deepEqual(notes.map(n => n.startBeat), video.points.slice(0,-1).map(p => p.beat));
  engine.setPerformance(video.points);
  for (const { beat, seconds } of video.points) {
    const time = seconds - video.points[0].seconds;
    assert.equal(engine.beatToSongSec(beat), time);
    assert.equal(engine.songSecToBeat(time), beat);
  }
  engine.seek(64);
  assert.equal(engine.getMeasureAtBeat(engine.getCurrentBeat()), 16);
  engine.setTempoScale(.5);
  assert.equal(engine.getCurrentTimeSec(), (43.433 - 5.063) * 2);
  engine.setPerformance();
  assert.equal(engine.getCurrentBeat(), 64);
  assert.ok(Math.abs(engine.getTotalDurationSec() - 128 * .6 * 2) < 1e-9);
});

test("sparse points scale written tempo changes and allow long holds", () => {
  const engine = new TabPlaybackEngine();
  engine.loadSong({ ...example, measures: example.measures.map((m, i) => ({ ...m, bpm: i ? 60 : 120 })) });
  engine.setPerformance([{beat: 0, seconds: 3}, {beat: 8, seconds: 15}, {beat: 8.5, seconds: 20}]);
  assert.equal(engine.beatToSongSec(4), 4);
  assert.equal(engine.songSecToBeat(14.5), 8.25);
  assert.equal(engine.beatToSongSec(9.5), 18);
});

test("linked playback follows the iframe, including paused seeks, buffering, rate and looping", async t => {
  let tick, time = 0, rate, state = 5;
  globalThis.YT = { PlayerState: { UNSTARTED: -1, CUED: 5, PLAYING: 1, PAUSED: 2, ENDED: 0 } };
  globalThis.window = { setInterval(fn) { tick = fn; return 1; }, clearInterval() {} };
  const player = {
    getPlayerState: () => state, getVideoData: () => ({ video_id: video.videoId }),
    cueVideoById(_, sec) { time = sec; }, seekTo(sec) { time = sec; },
    getCurrentTime: () => time, setPlaybackRate(value) { rate = value; },
    playVideo() { state = 1; }, pauseVideo() { state = 2; },
  };
  const engine = new TabPlaybackEngine();
  t.after(() => { engine.destroy(); delete globalThis.window; delete globalThis.YT; });
  engine.loadSong(example);
  engine.setPerformance(video.points, player);
  assert.equal(state, 5);
  assert.equal(time, 5.063);
  await engine.play();
  tick();
  time = 43.433;
  state = 3;
  tick();
  assert.equal(engine.getCurrentBeat(), 64);
  engine.setTempoScale(.75);
  assert.equal(rate, .75);
  engine.pause();
  time = 80.507;
  assert.equal(engine.getCurrentBeat(), 126);
  engine.seek(64);
  assert.equal(time, 43.433);
  await engine.play();
  tick();
  engine.setLoop(true);
  time = 84.2;
  tick();
  assert.equal(time, 5.063);
  tick();
  engine.setLoop(false);
  time = 84.2;
  tick();
  assert.equal(engine.getIsPlaying(), false);
  assert.equal(engine.getCurrentBeat(), 128);
  engine.seek(64);
  engine.setPerformance(video.points);
  assert.equal(engine.getCurrentBeat(), 64);
  assert.equal(engine.getCurrentTimeSec(), (43.433 - 5.063) / .75);
  engine.seek(0);
  assert.equal(time, 43.433, "fallback playback is independent of YouTube");
});

test("fixed-rate video can hand off to half-speed synth and resume at the same beat", async t => {
  globalThis.window = { setInterval() { return 1; }, clearInterval() {} };
  const engine = new TabPlaybackEngine();
  t.after(() => { engine.destroy(); delete globalThis.window; });
  const clock = { currentTime: 0 };
  t.mock.method(engine.synth, "ready", async () => {});
  t.mock.method(engine.synth, "ensureContext", () => clock);
  t.mock.method(engine.synth, "playNote", () => {});
  t.mock.getter(engine.synth, "currentTime", () => clock.currentTime);

  let time = 0, state = 2;
  const player = {
    interpolatesTime: true,
    getCurrentTime: () => time, getPlayerState: () => state,
    seekTo(sec) { time = sec; },
    playVideo() { state = 1; }, pauseVideo() { state = 2; },
  };
  const points = [{ beat: 0, seconds: 3 }, { beat: 8, seconds: 11 }];
  engine.loadSong(example);
  engine.setPerformance(points, player);
  await engine.play();
  time = 5;
  engine.setPerformance(points);
  engine.detachPlayer(player); // iframe cleanup
  assert.equal(state, 2);
  assert.equal(engine.getCurrentBeat(), 2);

  engine.setTempoScale(.5);
  await engine.play();
  clock.currentTime = engine.anchorAudioTime + 4;
  assert.equal(engine.getCurrentBeat(), 4);
  assert.equal(time, 5);
  engine.pause();
  engine.setTempoScale(1);
  engine.setPerformance(points, player);
  assert.equal(time, 7);
  assert.equal(engine.getCurrentBeat(), 4);
});

test("Canon retries only the failed instrument bank and reuses successful downloads", async t => {
  const { SampleLibrary } = load("../src/lib/audio/samples.ts");
  const library = new SampleLibrary();
  const counts = new Map();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    counts.set(url, (counts.get(url) ?? 0) + 1);
    if (url === "/guitar/strings.json") {
      if (counts.get(url) === 1) return new Response(null, { status: 500 });
      assert.equal(options.cache, "reload");
    }
    return new Response(readFileSync(new URL("../public" + url, import.meta.url)));
  });
  const context = {
    async decodeAudioData() {
      return { sampleRate: 44100, getChannelData: () => Float32Array.of(.1) };
    },
  };
  const sounds = song.tracks.map(instrumentFor);
  await library.ready(context, song.tracks, sounds);
  await library.ready(context, song.tracks, sounds);
  assert.equal(counts.get("/guitar/strings.json"), 2);
  assert.equal(counts.get("/guitar/electric.json"), 1);
  assert.equal(library.pick(sounds[1], song.tracks[1].notes[0]).bank, "strings");
});

test("Canon accepts single recordings and reloads malformed sample data before caching", async t => {
  const { SampleLibrary } = load("../src/lib/audio/samples.ts");
  const library = new SampleLibrary();
  let stringsRequests = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "/guitar/strings.json") {
      if (++stringsRequests === 1) return Response.json({ 60: {} });
      assert.equal(options.cache, "reload");
    }
    const bank = JSON.parse(readFileSync(new URL("../public" + url, import.meta.url)));
    for (const root in bank) bank[root] = bank[root][0];
    return Response.json(bank);
  });
  const context = {
    async decodeAudioData(bytes) {
      assert.ok(bytes.byteLength > 100);
      return { sampleRate: 44100, getChannelData: () => Float32Array.of(.1) };
    },
  };
  const sounds = song.tracks.map(instrumentFor);
  await library.ready(context, song.tracks, sounds);
  assert.equal(stringsRequests, 2);
  for (const [i, track] of song.tracks.entries()) {
    for (const note of track.notes) {
      if (!note.isTiedContinuation) assert.ok(library.pick(sounds[i], note).buffer);
    }
  }
  const accent = { ...song.tracks[0].notes[0], velocity: 1, isPalmMuted: false, isDead: false };
  assert.ok(library.pick("acoustic", accent).buffer);
});

test("Instagram links share a stable ID separate from YouTube and sync the capo-six reel", async () => {
  const { performanceId } = load("../src/lib/videoSync.ts");
  const sync = JSON.parse(readFileSync(new URL("fixtures/cannonball.json", import.meta.url)));
  const score = await parseTabBytes(readFileSync(new URL("fixtures/cannonball.gp5", import.meta.url)));
  for (const path of ["p", "reel", "reels"]) {
    assert.equal(performanceId(`https://www.instagram.com/${path}/DdTcnAmCDEn/?igsh=123`), sync.videoId);
  }
  assert.equal(performanceId("https://instagram.com.example.com/p/DdTcnAmCDEn/"), null);
  assert.equal(performanceId("https://youtu.be/DdTcnAmCDEn"), "DdTcnAmCDEn");
  assert.equal(validVideo(sync, score.totalBeats), true);
  assert.equal(validVideo({ ...sync, videoId: "instagram:../bad" }, score.totalBeats), false);
  assert.equal(score.tracks[0].capo, 6);
  assert.equal(score.tracks[0].notes[0].midi, 46);
  const engine = new TabPlaybackEngine();
  engine.loadSong(score);
  let time = 0;
  engine.setPerformance(sync.points, {
    getPlayerState: () => 2, getCurrentTime: () => time,
    seekTo(seconds) { time = seconds; }, setPlaybackRate() {}, pauseVideo() {},
  });
  for (const {beat, seconds} of sync.points) {
    engine.seek(beat);
    assert.ok(Math.abs(time - seconds) < 1e-6);
    assert.ok(Math.abs(engine.getCurrentBeat() - beat) < 1e-6);
  }
  engine.destroy();
});

test("Instagram resolver redirects only to signed media hosts and never caches the redirect", async t => {
  const app = createJiti(import.meta.url, { alias: { "@": new URL("../src", import.meta.url).pathname } });
  const { GET } = app("../src/app/api/instagram/route.ts");
  const request = id => new Request("https://example.org/api/instagram?id=" + encodeURIComponent(id));
  const media = "https://scontent.cdninstagram.com/path/video.mp4?a=1&b=2";
  let url = media;
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    const payload = JSON.stringify({video_url: url}).replaceAll("/", "\\/");
    return new Response(JSON.stringify(payload));
  });
  assert.equal((await GET(request("instagram:../bad"))).status, 400);
  assert.equal(fetchMock.mock.callCount(), 0);
  const link = request("instagram:DdTcnAmCDEn");
  const response = await GET(link);
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"), media);
  assert.match(response.headers.get("cache-control"), /no-store/);
  url = "https://cdninstagram.com.example.org/bad";
  assert.equal((await GET(link)).status, 502);
  url = null;
  assert.equal((await GET(link)).status, 502);
});

test("interactive video seeks avoid cueVideoById storms, update playhead immediately, and play from target", async t => {
  let cueCalls = 0;
  let seekCalls = [];
  let time = 5.063;
  let state = 5; // CUED
  globalThis.window = { setInterval() { return 1; }, clearInterval() {} };
  const player = {
    getPlayerState: () => state,
    getVideoData: () => ({ video_id: video.videoId }),
    cueVideoById(_, sec) { cueCalls++; time = sec; },
    seekTo(sec, allowSeekAhead) { seekCalls.push({ sec, allowSeekAhead }); time = sec; },
    getCurrentTime: () => time,
    setPlaybackRate() {},
    playVideo() { state = 1; },
    pauseVideo() { state = 2; },
  };
  const engine = new TabPlaybackEngine();
  t.after(() => { engine.destroy(); delete globalThis.window; });

  let notifications = 0;
  const unsub = engine.subscribe(() => { notifications++; });
  engine.loadSong(example);
  engine.setPerformance(video.points, player);
  assert.equal(cueCalls, 1, "initial setPerformance cues once");

  // Rapid clicks while CUED must NOT hammer cueVideoById, while playhead updates immediately
  engine.seek(16, { interactive: true });
  engine.seek(32, { interactive: true });
  engine.seek(64, { interactive: true });
  assert.equal(cueCalls, 1, "rapid interactive clicks while cued must not re-cue immediately");
  assert.equal(engine.getCurrentBeat(), 64, "playhead reflects target immediately");
  assert.ok(notifications >= 3, "subscribers notified immediately");

  // Dragging preview while CUED also updates playhead without re-cueing
  engine.seek(48, { preview: true });
  assert.equal(cueCalls, 1);
  assert.equal(engine.getCurrentBeat(), 48);

  // Pressing play cancels deferred cue and seeks directly to the latest clicked position
  await engine.play();
  assert.equal(state, 1);
  assert.equal(seekCalls.length, 1);
  assert.equal(seekCalls[0].allowSeekAhead, true);
  assert.ok(Math.abs(time - (engine.beatToSongSec(48) + video.points[0].seconds)) < 1e-6);

  // Binary search BPM lookup returns valid finite tempo across mapped sync segments
  const bpm = engine.getBaseBpmAtBeat(64);
  assert.ok(Number.isFinite(bpm) && bpm > 0);
  unsub();
});

test("video playback-rate echoes during rapid slider drags are ignored while player-initiated changes sync without looping", t => {
  const sentRates = [];
  const player = {
    getPlayerState: () => 2,
    getVideoData: () => ({ video_id: video.videoId }),
    cueVideoById() {},
    seekTo() {},
    getCurrentTime: () => video.points[0].seconds,
    setPlaybackRate(rate) { sentRates.push(rate); },
    playVideo() {},
    pauseVideo() {},
  };
  const engine = new TabPlaybackEngine();
  t.after(() => engine.destroy());

  engine.loadSong(example);
  engine.setPerformance(video.points, player);
  sentRates.length = 0;

  // Simulate dragging the tempo slider rapidly across steps
  engine.setTempoScale(0.75);
  engine.setTempoScale(0.5);
  engine.setTempoScale(0.25);
  assert.deepEqual(sentRates, [0.75, 0.5, 0.25]);

  // Stale async onPlaybackRateChange events from earlier steps must be ignored
  assert.equal(engine.acceptPlayerRate(0.75), false);
  assert.equal(engine.acceptPlayerRate(0.5), false);
  // Final acknowledgement clears pending state without re-triggering
  assert.equal(engine.acceptPlayerRate(0.25), false);
  assert.equal(engine.getTempoScale(), 0.25);

  // Genuine user change from the player UI is accepted and synced without echoing back
  assert.equal(engine.acceptPlayerRate(1.25), true);
  engine.setTempoScale(1.25, { fromPlayer: true });
  assert.equal(engine.getTempoScale(), 1.25);
  assert.deepEqual(sentRates, [0.75, 0.5, 0.25]);
});
