import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, isDeepStrictEqual } from "node:util";
import { createJiti } from "jiti";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { bundle: { type: "string" }, publish: { type: "boolean" }, verify: { type: "boolean" }, "replace-sync": { type: "boolean" } },
});
if (positionals.length !== 2 || (values.publish && values.verify) || (values["replace-sync"] && !values.publish)) {
  throw new Error("Usage: node publish.mjs score.gp5 sync.json [--bundle performance.torotab] [--verify | --publish [--replace-sync]]");
}
const [tabPath, syncPath] = positionals;
const src = fileURLToPath(new URL("../../../../src", import.meta.url));
const load = createJiti(import.meta.url, { alias: { "@": src } });
const { parseTabBytes, pickDefaultTrackIndex } = load("@/lib/tab/parser.ts");
const { validVideo } = load("@/lib/videoSync.ts");
const { TabPlaybackEngine } = load("@/lib/audio/playbackEngine.ts");

const bytes = await readFile(tabPath);
const fileName = basename(tabPath);
const song = await parseTabBytes(new Uint8Array(bytes), fileName);
const video = JSON.parse(await readFile(syncPath, "utf8"));
assert(validVideo(video, song.totalBeats), "Invalid video ID, unordered points, or beats outside score");
assert.equal(video.points.at(-1).beat, song.totalBeats, "Map must end at the parsed totalBeats");
assert(song.totalBeats > 0 && song.title?.trim() && song.artist?.trim(), "Check score metadata and duration");
const track = song.tracks[pickDefaultTrackIndex(song)];
const attacks = new Set(track?.notes.filter(n => !n.isTiedContinuation).map(n => n.startBeat));
assert(attacks.size, "No playable attacks on the default track");
const beats = new Set(video.points.map(p => p.beat));
const engine = new TabPlaybackEngine();
engine.loadSong(song);
engine.setPerformance(video.points);
for (const { beat, seconds } of video.points) {
  const elapsed = seconds - video.points[0].seconds;
  assert(Math.abs(engine.beatToSongSec(beat) - elapsed) < 1e-6, `Time mismatch at beat ${beat}`);
  assert(Math.abs(engine.songSecToBeat(elapsed) - beat) < 1e-6, `Beat mismatch at ${seconds}s`);
}
const sha256 = createHash("sha256").update(bytes).digest("hex");
console.log({ title: song.title, artist: song.artist, track: track.name, bars: song.measures.length,
  totalBeats: song.totalBeats, attacks: attacks.size, points: beats.size,
  interpolatedAttacks: [...attacks].filter(b => !beats.has(b)).length,
  videoId: video.videoId, start: video.points[0].seconds, end: video.points.at(-1).seconds, sha256 });

if (values.bundle) {
  assert(values.bundle.endsWith(".torotab"), "Use a .torotab output path");
  assert(bytes.length <= 10 * 1024 * 1024, "Score exceeds the upload limit");
  await writeFile(values.bundle, JSON.stringify({
    version: 1, fileName, score: bytes.toString("base64"),
    video: { videoId: video.videoId, points: video.points.map(({ beat, seconds }) => ({ beat, seconds })) },
  }));
  console.log("Upload file:", values.bundle);
}

if (!values.publish && !values.verify) {
  console.log("Local validation passed. No storage access.");
  process.exit(0);
}

const store = load("@/lib/storage/tabStore.ts");
assert.equal(store.getStorageMode(), "vercel-blob", "No Blob token. Refusing to fall back to local storage.");
const library = await store.listTabs();
let tab = library.find(entry => entry.sha256 === sha256);
if (!tab && values.publish) {
  const similar = library.filter(entry => entry.title === song.title && entry.artist === song.artist);
  if (similar.length) console.warn("Same title and artist, different score bytes:", similar.map(t => t.id));
  tab = (await store.saveTab(bytes, fileName)).meta;
}
assert(tab, "Score not found in Blob");
console.log("Library tab:", tab.id);
const prior = await store.getVideos(tab.id);
assert(prior, "Cannot read video metadata");
const current = prior.find(v => v.videoId === video.videoId);
const sync = { videoId: video.videoId, points: video.points.map(({ beat, seconds }) => ({ beat, seconds })) };
if (values.publish && !isDeepStrictEqual(current, sync)) {
  assert(!current || values["replace-sync"], "Existing map differs. Review before using --replace-sync.");
  const result = await store.saveVideo(tab.id, sync);
  assert(Array.isArray(result), result?.error ?? "Video save failed");
}

const saved = await store.getTabWithBytes(tab.id);
assert(saved && saved.bytes.equals(bytes), "Downloaded tab differs from the input file");
const videos = await store.getVideos(tab.id);
assert.deepEqual(videos?.find(v => v.videoId === video.videoId), sync, "Saved synchronization differs");
for (const other of prior.filter(v => v.videoId !== video.videoId)) {
  assert.deepEqual(videos.find(v => v.videoId === other.videoId), other, "Another video changed");
}
const indexed = (await store.listTabs(tab.title)).find(entry => entry.id === tab.id);
assert.equal(indexed?.videoCount, videos.length, "Search metadata mismatch");
console.log("Verified in Vercel Blob:", indexed.title, indexed.artist, indexed.id, videos.length, "video(s)");
