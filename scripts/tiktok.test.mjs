import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

const load = createJiti(import.meta.url, { jsx: true, alias: { "@": new URL("../src", import.meta.url).pathname } });
const { performanceId, validVideo } = load("@/lib/videoSync.ts");
const { tabPrompt } = load("@/lib/tabPrompt.ts");
const { connectTikTok } = load("@/components/TikTokPlayer.tsx");
const origin = "https://www.tiktok.com";
const post = "7159735345217621250";
const videoId = "tiktok:" + post;
const url = origin + "/@chickinpickin420/video/" + post + "?lang=en";

test("TikTok links preserve every digit in sync maps and prompts", () => {
  for (const link of [url, origin + "/player/v1/" + post, origin + "/embed/v2/" + post + "/"]) {
    assert.equal(performanceId(link), videoId);
  }
  assert.ok(tabPrompt(url).includes("Use this exact videoId: " + videoId));
  for (const link of [url.replace(".com", ".com.example.com"), url.replace(post, "123"),
    url.replace("https", "ftp"), url.replace("video", "photo"), url.replace(post, post + "x")]) {
    assert.equal(performanceId(link), null);
  }
  const points = [{ beat: 0, seconds: 0 }];
  assert.ok(validVideo({ videoId, points }, 4));
  assert.equal(validVideo({ videoId: videoId + "/bad", points }, 4), false);
});

test("TikTok adapter scopes messages to the frame, syncs playback and handles errors", t => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const bus = new EventTarget();
  bus.setTimeout = setTimeout;
  globalThis.window = bus;
  const sent = [];
  const source = { postMessage: (...args) => sent.push(args) };
  const frame = { contentWindow: source, removeAttribute(key) { delete this[key]; } };
  let player, state, unavailable;
  const disconnect = connectTikTok(frame, { current: {
    videoId,
    onReady(p) { player = p; },
    onState(p, value) { assert.equal(p, player); state = value; },
    onError(message, fatal = false) { unavailable = fatal; },
  } });
  t.after(() => { disconnect(); delete globalThis.window; });
  const srcUrl = new URL(frame.src);
  assert.equal(srcUrl.pathname, "/player/v1/" + post);
  assert.equal(srcUrl.searchParams.get("autoplay"), "1");
  assert.equal(srcUrl.searchParams.get("loop"), "0");
  assert.equal(srcUrl.searchParams.get("rel"), "0");
  function emit(type, value, overrides = {}) {
    bus.dispatchEvent(Object.assign(new Event("message"), {
      origin, source, data: { "x-tiktok-player": true, type, value }, ...overrides,
    }));
  }
  emit("onPlayerReady", null, { source: {} });
  emit("onPlayerReady", null, { origin: "https://example.com" });
  emit("onPlayerReady", null, { data: { type: "onPlayerReady" } });
  assert.equal(player, undefined);
  emit("onPlayerReady");
  assert.equal(player.setPlaybackRate, undefined);
  player.seekTo(2.125, true);
  assert.equal(sent.length, 0);
  player.playVideo();
  emit("onStateChange", 1);
  now = 375;
  emit("onCurrentTime", { currentTime: 2.5 });
  emit("onCurrentTime", { currentTime: NaN });
  assert.equal(player.getCurrentTime(), 2.5);
  assert.equal(state, 1);
  player.pauseVideo();
  assert.deepEqual(sent.map(([data, target]) => [data.type, data.value, target]), [
    ["play", undefined, origin], ["seekTo", 2.125, origin], ["pause", undefined, origin],
  ]);
  for (const value of [{ errorCode: 3002 }, "3002", { code: "3001" }]) {
    emit("onPlayerError", value);
    assert.equal(unavailable, false);
    assert.ok(player);
  }
  emit("onPlayerError", { errorCode: 1001 });
  assert.equal(unavailable, true);
  emit("onPlayerReady");
  assert.equal(player, null);
  assert.equal(frame.src, undefined);
});

test("the playhead runs between one-second TikTok samples and stops on pause and buffering", t => {
  const { TabPlaybackEngine } = load("@/lib/audio/playbackEngine.ts");
  const engine = new TabPlaybackEngine();
  let now = 0;
  t.mock.method(performance, "now", () => now);
  globalThis.window = Object.assign(new EventTarget(), {
    setTimeout, setInterval: () => 1, clearInterval() {},
  });
  engine.loadSong({
    initialBpm: 60, totalBeats: 16, tracks: [],
    measures: [{ startBeat: 0, durationBeats: 16, bpm: 60 }],
  });
  const source = { postMessage() {} };
  const disconnect = connectTikTok({ contentWindow: source, removeAttribute() {} }, { current: {
    videoId,
    onReady(player) { if (player) engine.setPerformance([{ beat: 0, seconds: 2 }], player); },
    onState(player, state) { engine.videoStateChanged(player, state); },
  } });
  t.after(() => { disconnect(); engine.destroy(); delete globalThis.window; });
  function emit(type, value) {
    window.dispatchEvent(Object.assign(new Event("message"), {
      origin, source, data: { "x-tiktok-player": true, type, value },
    }));
  }
  const time = currentTime => emit("onCurrentTime", { currentTime });
  const state = value => emit("onStateChange", value);
  emit("onPlayerReady");
  time(2);
  state(1);
  for (now = 0; now < 1000; now += 10) {
    assert.ok(Math.abs(engine.getCurrentBeat() - now / 1000) < 1e-6);
  }
  time(2.96);
  assert.equal(engine.getCurrentBeat(), 1);
  now = 1500;
  assert.ok(Math.abs(engine.getCurrentBeat() - 1.48) < 1e-6);
  state(3);
  const buffered = engine.getCurrentBeat();
  now += 900;
  assert.equal(engine.getCurrentBeat(), buffered);
  state(1);
  now += 500;
  state(2);
  now += 1000;
  assert.equal(engine.getCurrentBeat(), buffered + 0.5);
  engine.seek(6);
  time(4);
  assert.equal(engine.getCurrentBeat(), 6);
  time(8);
  state(1);
  now += 800;
  assert.ok(Math.abs(engine.getCurrentBeat() - 6.8) < 1e-6);
  time(13);
  assert.equal(engine.getCurrentBeat(), 11);
});

test("cold TikTok startup waits to seek, retries a dropped Play and bounds the wait", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  globalThis.window = Object.assign(new EventTarget(), { setTimeout });
  const commands = [], errors = [], states = [];
  const source = { postMessage({ type, value }) { commands.push([type, value]); } };
  let player;
  const disconnect = connectTikTok({ contentWindow: source, removeAttribute() {} }, { current: {
    videoId,
    onReady(p) { player = p; },
    onState(_, state) { states.push(state); },
    onError(message) { errors.push(message); },
  } });
  t.after(() => { disconnect(); delete globalThis.window; });
  function emit(type, value) {
    window.dispatchEvent(Object.assign(new Event("message"), {
      origin, source, data: { "x-tiktok-player": true, type, value },
    }));
  }

  emit("onPlayerReady");
  player.seekTo(0);
  player.playVideo();
  emit("onStateChange", 2);
  assert.deepEqual(states, []);
  t.mock.timers.tick(1000);
  assert.deepEqual(commands, [["play", undefined], ["play", undefined]]);
  t.mock.timers.tick(6000);
  assert.equal(errors.length, 1);

  player.playVideo();
  player.pauseVideo();
  t.mock.timers.tick(8000);
  assert.equal(commands.length, 4);
  assert.equal(errors.length, 1);

  player.seekTo(4);
  player.seekTo(7.25);
  player.playVideo();
  emit("onCurrentTime", { currentTime: 0 });
  emit("onStateChange", 3);
  emit("onStateChange", 1);
  t.mock.timers.tick(8000);
  assert.deepEqual(commands.slice(4), [["play", undefined], ["seekTo", 7.25]]);
  assert.equal(errors.length, 1);
});


test("TikTok deprecated onError(1) before onPlayerError(3001/3002) never kills the iframe", t => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const bus = Object.assign(new EventTarget(), { setTimeout });
  globalThis.window = bus;
  const source = { postMessage() {} };
  const frame = { contentWindow: source, removeAttribute(key) { delete this[key]; } };
  let player;
  const errors = [];
  const disconnect = connectTikTok(frame, { current: {
    videoId,
    onReady(p) { player = p; },
    onState() {},
    onError(message, fatal = false) { errors.push({ message, fatal }); },
  } });
  t.after(() => { disconnect(); delete globalThis.window; });
  function emit(type, value) {
    bus.dispatchEvent(Object.assign(new Event("message"), {
      origin, source, data: { "x-tiktok-player": true, type, value },
    }));
  }

  emit("onPlayerReady");
  player.playVideo();
  // Real TikTok C.Ey(3001) emits onError(1) immediately followed by onPlayerError({ errorCode: 3001 }).
  emit("onError", 1);
  emit("onPlayerError", { errorCode: 3001, errorType: "PLAYBACK_ERROR" });
  assert.equal(errors.length, 1);
  assert.equal(errors[0].fatal, false);
  assert.ok(player);
  assert.ok(frame.src);

  // Rapid Play -> Pause AbortError (3001) is suppressed silently.
  player.playVideo();
  player.pauseVideo();
  emit("onError", 1);
  emit("onPlayerError", { errorCode: 3001, errorType: "PLAYBACK_ERROR" });
  assert.equal(errors.length, 1);

  // Fatal code 2005 (rate limit) still disconnects after onError(1) with a rate-limit message.
  emit("onError", 1);
  emit("onPlayerError", { errorCode: 2005, errorType: "TOO_MANY_REQUESTS" });
  assert.equal(errors.length, 2);
  assert.equal(errors[1].fatal, true);
  assert.match(errors[1].message, /rate-limited/i);
  assert.equal(player, null);
  assert.equal(frame.src, undefined);
});

test("TikTok 2005 rate limit on localhost points to torotab.localhost", t => {
  const bus = Object.assign(new EventTarget(), {
    setTimeout,
    location: { protocol: "http:", hostname: "localhost", port: "3000" },
  });
  globalThis.window = bus;
  const source = { postMessage() {} };
  const frame = { contentWindow: source, removeAttribute(key) { delete this[key]; } };
  const errors = [];
  const disconnect = connectTikTok(frame, { current: {
    videoId,
    onReady() {},
    onState() {},
    onError(message, fatal = false) { errors.push({ message, fatal }); },
  } });
  t.after(() => { disconnect(); delete globalThis.window; });
  bus.dispatchEvent(Object.assign(new Event("message"), {
    origin, source, data: { "x-tiktok-player": true, type: "onPlayerError", value: { errorCode: 2005, errorType: "TOO_MANY_REQUESTS" } },
  }));
  assert.equal(errors.length, 1);
  assert.equal(errors[0].fatal, true);
  assert.match(errors[0].message, /http:\/\/torotab\.localhost:3000/);
  assert.equal(frame.src, undefined);
});

test("autoplay=1 muted warm-up pauses cleanly, primes restored seeks, and never fights Space or manual mute", t => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const bus = Object.assign(new EventTarget(), { setTimeout });
  globalThis.window = bus;
  const sent = [];
  const states = [];
  const errors = [];
  const source = { postMessage({ type, value }) { sent.push([type, value]); } };
  const frame = { contentWindow: source, removeAttribute(key) { delete this[key]; } };
  let player;
  const disconnect = connectTikTok(frame, { current: {
    videoId,
    onReady(p) { player = p; },
    onState(_, s) { states.push(s); },
    onError(message, fatal = false) { errors.push({ message, fatal }); },
  } });
  t.after(() => { disconnect(); delete globalThis.window; });
  function emit(type, value) {
    bus.dispatchEvent(Object.assign(new Event("message"), {
      origin, source, data: { "x-tiktok-player": true, type, value },
    }));
  }

  emit("onPlayerReady");
  // Restored session seek while cold is held until warm-up primes media.
  player.seekTo(6.5, true);
  assert.deepEqual(sent, []);

  // TikTok's eG IntersectionObserver triggers muted autoplay on load.
  emit("onMute", true);
  emit("onStateChange", 3); // buffering during warm-up is hidden
  emit("onStateChange", 1); // warm-up plays muted -> pause, unMute, seek to 6.5
  emit("onCurrentTime", { currentTime: 0.04, duration: 24.86 }); // warm-up jitter ignored
  assert.deepEqual(states, []);
  assert.deepEqual(sent, [["pause", undefined], ["unMute", undefined], ["seekTo", 6.5]]);
  assert.equal(player.getCurrentTime(), 6.5);

  // User presses Space in the 10ms race before warm-up's PAUSED arrives.
  player.playVideo();
  emit("onStateChange", 2); // stale pause from warm-up is absorbed without cancelling Play!
  assert.deepEqual(states, []);
  emit("onMute", false);
  emit("onStateChange", 1);
  assert.deepEqual(states, [1]);
  assert.deepEqual(sent.slice(3), [["unMute", undefined], ["play", undefined]]);

  // The first tick after the warm-up seek can itself be a trailing sample.
  now = 500;
  emit("onCurrentTime", { currentTime: 6.75, duration: 24.86 });
  assert.ok(Math.abs(player.getCurrentTime() - 7) < 0.005);

  // Later manual user mute inside TikTok is respected (never auto-unmuted).
  const countBeforeManualMute = sent.length;
  emit("onMute", true);
  assert.equal(sent.length, countBeforeManualMute);
  assert.equal(errors.length, 0);
});

test("blocked background autoplay=1 warm-up (3002) stays silent and ready for Space/Play", t => {
  const bus = Object.assign(new EventTarget(), { setTimeout });
  globalThis.window = bus;
  const sent = [];
  const errors = [];
  const states = [];
  const source = { postMessage({ type, value }) { sent.push([type, value]); } };
  const frame = { contentWindow: source, removeAttribute(key) { delete this[key]; } };
  let player;
  const disconnect = connectTikTok(frame, { current: {
    videoId,
    onReady(p) { player = p; },
    onState(_, s) { states.push(s); },
    onError(message, fatal = false) { errors.push({ message, fatal }); },
  } });
  t.after(() => { disconnect(); delete globalThis.window; });
  function emit(type, value) {
    bus.dispatchEvent(Object.assign(new Event("message"), {
      origin, source, data: { "x-tiktok-player": true, type, value },
    }));
  }

  emit("onPlayerReady");
  emit("onMute", true);
  emit("onError", 1);
  emit("onPlayerError", { errorCode: 3002, errorType: "AUTOPLAY_ERROR" });
  assert.equal(errors.length, 0);
  assert.ok(player);
  assert.deepEqual(sent, [["unMute", undefined]]);

  // User then presses Space -> plays cleanly.
  emit("onMute", false);
  player.playVideo();
  emit("onStateChange", 1);
  assert.deepEqual(states, [1]);
  assert.deepEqual(sent, [["unMute", undefined], ["play", undefined]]);
});

test("TikTok 500ms trailing-throttle timeupdate stays synced within 5ms across 24s and handles post-seek latency and replay", t => {
  const { TabPlaybackEngine } = load("@/lib/audio/playbackEngine.ts");
  const engine = new TabPlaybackEngine();
  let now = 0;
  t.mock.method(performance, "now", () => now);
  globalThis.window = Object.assign(new EventTarget(), {
    setTimeout, setInterval: () => 1, clearInterval() {},
  });
  engine.loadSong({
    initialBpm: 60, totalBeats: 25, tracks: [],
    measures: [{ startBeat: 0, durationBeats: 25, bpm: 60 }],
  });
  const source = { postMessage() {} };
  let player;
  const disconnect = connectTikTok({ contentWindow: source, removeAttribute() {} }, { current: {
    videoId,
    onReady(p) { player = p; if (p) engine.setPerformance([{ beat: 0, seconds: 0 }], p); },
    onState(p, s) { engine.videoStateChanged(p, s); },
  } });
  t.after(() => { disconnect(); engine.destroy(); delete globalThis.window; });
  function emit(type, value) {
    window.dispatchEvent(Object.assign(new Event("message"), {
      origin, source, data: { "x-tiktok-player": true, type, value },
    }));
  }

  emit("onPlayerReady");
  emit("onStateChange", 1);
  // Leading edge at t=0, followed by Chrome/Safari 250ms cadence throttled at 500ms
  // (every trailing sample arrives 250ms stale: t=500 -> 0.25, t=1000 -> 0.75, ...).
  emit("onCurrentTime", { currentTime: 0, duration: 25 });
  for (let ms = 500; ms <= 20000; ms += 500) {
    now = ms;
    emit("onCurrentTime", { currentTime: (ms - 250) / 1000, duration: 25 });
    const err = Math.abs(engine.getCurrentBeat() - ms / 1000);
    assert.ok(err < 0.005, `at ${ms}ms expected ~${ms / 1000}s, got ${engine.getCurrentBeat()} (err=${err})`);
  }

  // Seek while playing with 400ms seek latency: pre-seek message ignored, post-seek accepted!
  engine.seek(8);
  now += 100;
  emit("onCurrentTime", { currentTime: 20.1, duration: 25 }); // stale pre-seek ignored
  assert.ok(Math.abs(engine.getCurrentBeat() - 8.1) < 0.02);
  now += 300; // 400ms after seek: TikTok lands at 8.02 while estimate reached 8.40
  emit("onCurrentTime", { currentTime: 8.02, duration: 25 });
  assert.ok(Math.abs(engine.getCurrentBeat() - 8.02) < 0.01);

  // Backward scrub inside TikTok (> 550ms behind) snaps immediately.
  now += 500;
  emit("onCurrentTime", { currentTime: 3.0, duration: 25 });
  assert.ok(Math.abs(engine.getCurrentBeat() - 3.0) < 0.01);

  // Paused scrub inside TikTok notifies engine immediately.
  emit("onStateChange", 2);
  now += 100;
  emit("onCurrentTime", { currentTime: 12.0, duration: 25 });
  assert.ok(Math.abs(engine.getCurrentBeat() - 12.0) < 0.01);

  // End-of-song replay from inside TikTok resets clock to 0 cleanly.
  emit("onCurrentTime", { currentTime: 25.0, duration: 25 });
  emit("onStateChange", 0);
  now += 100;
  emit("onStateChange", 1);
  assert.ok(engine.getCurrentBeat() < 0.1);
});
