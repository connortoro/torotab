import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

const load = createJiti(import.meta.url);
const { buildSheetLayout, rowBeatToX, rowXToBeat } = load(
  "../src/lib/tab/layout.ts"
);

function makeNote(measureIndex, startBeat, stringIndex, fret, extra = {}) {
  return {
    id: `n-${measureIndex}-${startBeat}-${stringIndex}`,
    measureIndex,
    startBeat,
    durationBeats: extra.durationBeats ?? 0.5,
    stringIndex,
    fret,
    midi: 60,
    isDead: false,
    isGhost: false,
    isHarmonic: false,
    isPalmMuted: false,
    isTiedContinuation: false,
    velocity: 0.8,
    ...extra,
  };
}

function makeSong(measureNotes) {
  const measures = measureNotes.map((_, idx) => ({
    index: idx,
    number: idx + 1,
    startBeat: idx * 4,
    durationBeats: 4,
    timeSignature: [4, 4],
    bpm: 96,
  }));
  const notes = measureNotes.flatMap((list, idx) =>
    list.map(([relBeat, str, fret, extra]) =>
      makeNote(idx, idx * 4 + relBeat, str, fret, extra)
    )
  );
  const track = {
    index: 0,
    name: "Guitar",
    isPercussion: false,
    tuningMidi: [64, 59, 55, 50, 45, 40],
    tuningNames: ["E", "B", "G", "D", "A", "E"],
    capo: 0,
    notes,
    chords: [],
  };
  return {
    song: {
      title: "Test",
      artist: "Test",
      sourceFormat: "GP5",
      initialBpm: 96,
      totalBeats: measures.length * 4,
      measures,
      tracks: [track],
    },
    track,
  };
}

test("keeps spacing strictly linear within a bar so rolled chords stay tight", () => {
  // Mirrors Shallow bar 13: 8th notes around a 32nd/64th C-chord roll on beat 2
  const { song, track } = makeSong([
    [
      [0.0, 4, 3],
      [0.5, 3, 2],
      [1.0, 2, 0],
      [1.0, 1, 1],
      [1.5, 1, 1],
      [2.0, 4, 3, { durationBeats: 0.125 }],
      [2.125, 3, 2, { durationBeats: 0.0625 }],
      [2.1875, 2, 0, { durationBeats: 0.0625 }],
      [2.25, 1, 1, { durationBeats: 0.25 }],
      [2.5, 3, 2],
      [2.5, 2, 0],
      [2.5, 1, 1],
      [3.0, 5, 0],
      [3.5, 1, 1],
    ],
  ]);

  const rows = buildSheetLayout(song, track, 64, 1400, 4);
  assert.equal(rows.length, 1);
  const row = rows[0];

  // Every beat within the bar has identical pixel width (no speeding up/slowing down)
  const b0 = rowBeatToX(row, 0);
  const b1 = rowBeatToX(row, 1);
  const b2 = rowBeatToX(row, 2);
  const b3 = rowBeatToX(row, 3);
  const b4 = rowBeatToX(row, 4);
  const pxPerBeat = b1 - b0;
  assert.ok(Math.abs((b2 - b1) - pxPerBeat) < 1e-6);
  assert.ok(Math.abs((b3 - b2) - pxPerBeat) < 1e-6);
  assert.ok(Math.abs((b4 - b3) - pxPerBeat) < 1e-6);

  // The entire 4-note roll (2.0..2.25) is exactly half an 8th note wide,
  // while the subsequent same-string B1->B1 (2.25..2.50) has full clearance (>= 23px)
  const eighthW = rowBeatToX(row, 0.5) - rowBeatToX(row, 0);
  const rollSpan = rowBeatToX(row, 2.25) - rowBeatToX(row, 2.0);
  const rollStep64 = rowBeatToX(row, 2.1875) - rowBeatToX(row, 2.125);
  const sameStringGap = rowBeatToX(row, 2.5) - rowBeatToX(row, 2.25);

  assert.ok(Math.abs(rollSpan / eighthW - 0.5) < 1e-6);
  assert.ok(rollStep64 >= 6 - 1e-6);
  assert.ok(sameStringGap >= 23 - 1e-6);

  // Exact round-trip beat <-> X mapping
  for (const beat of [0, 0.5, 2.0, 2.125, 2.1875, 2.25, 3.5, 4.0]) {
    assert.ok(Math.abs(rowXToBeat(row, rowBeatToX(row, beat)) - beat) < 1e-6);
  }
});

test("expands dense bars onto fewer measures per row and enforces same-string and bend clearance", () => {
  const normalBar = [
    [0, 4, 3],
    [1, 3, 2],
    [2, 2, 0],
    [3, 1, 1],
  ];
  const tripletBar = [
    [0, 5, 3],
    [1, 3, 2, { hasBend: true, bendType: "bend" }],
    [1.5, 2, 5],
    [2.5, 0, 0, { durationBeats: 1 / 6 }],
    [2.5 + 1 / 6, 0, 2, { durationBeats: 1 / 6, legato: "hammer" }],
    [2.5 + 2 / 6, 0, 0, { durationBeats: 1 / 6, legato: "pull" }],
  ];
  const { song, track } = makeSong([normalBar, tripletBar, normalBar, normalBar]);

  const rows = buildSheetLayout(song, track, 64, 1300, 4);
  assert.equal(rows.length, 2);

  // Wrap before the triplets would squeeze neighboring bars.
  const row0 = rows[0];
  const mNormal = row0.measures[0];
  const mTriplet = row0.measures[1];
  assert.equal(mNormal.width, 650);
  assert.equal(mTriplet.width, mNormal.width);
  assert.deepEqual(rows[1].measures.map(m => m.width), [650, 650]);

  const leg0 = rowBeatToX(row0, 4 + 2.5);
  const leg1 = rowBeatToX(row0, 4 + 2.5 + 1 / 6);
  assert.ok(leg1 - leg0 >= 25.5 - 1e-6);

  // Bend on string 3 at beat 1.0 clears note on string 2 at beat 1.5
  const bendX = rowBeatToX(row0, 4 + 1.0);
  const aboveX = rowBeatToX(row0, 4 + 1.5);
  assert.ok(aboveX - bendX >= 43 - 1e-6);
});

test("shares one beat grid across slides, rests, and different fret widths", () => {
  const { song, track } = makeSong([
    [[0, 1, 4, { slideOut: "shift" }], [0.25, 1, 5]],
    [[0, 1, 12]],
    [],
    [[1, 3, 2]],
    [[0, 0, 3]],
  ]);
  const rows = buildSheetLayout(song, track, 64, 1650, 4);
  assert.deepEqual(rows.map(r => r.measures.length), [3, 2]);
  const beatWidth = rowBeatToX(rows[0], 1) - rowBeatToX(rows[0], 0);
  for (const row of rows) {
    for (const m of row.measures) {
      assert.equal(m.width, 550);
      const start = m.measure.startBeat;
      const x = rowBeatToX(row, start);
      assert.equal(rowBeatToX(row, start + 1) - x, beatWidth);
      assert.equal(rowXToBeat(row, x), start);
    }
  }
  assert.ok(rowBeatToX(rows[0], 0.25) - rowBeatToX(rows[0], 0) >= 32);
});

test("keeps short measures proportional to their beat count", () => {
  const { song, track } = makeSong([[], []]);
  song.measures[1].durationBeats = 2;
  song.measures[1].timeSignature = [2, 4];
  song.totalBeats = 6;
  const [row] = buildSheetLayout(song, track, 64, 900, 2);
  assert.equal(row.endX, 964);
  const twoBeats = rowBeatToX(row, 2) - rowBeatToX(row, 0);
  assert.ok(Math.abs(row.endX - rowBeatToX(row, 4) - twoBeats) < 1e-6);
});

test("wraps ordinary bars before they get cramped without shrinking mobile text", () => {
  const { song, track } = makeSong(Array(4).fill([[0, 0, 1]]));
  const rows = buildSheetLayout(song, track, 64, 1200, 4);
  assert.deepEqual(rows.map(r => r.measures.length), [3, 1]);
  assert.equal(rows[1].measures[0].width, 400);
  const narrow = buildSheetLayout(song, track, 64, 270, 4);
  assert.equal(narrow.length, 4);
  assert.ok(narrow.every(row => row.measures[0].fontScale === 1));
});

test("scales fontScale gracefully when a single dense bar exceeds a narrow viewport", () => {
  const shredBar = Array.from({ length: 16 }, (_, i) => [
    i * 0.25,
    0,
    12 + (i % 3),
    { durationBeats: 0.25 },
  ]);
  const { song, track } = makeSong([shredBar]);

  const rows = buildSheetLayout(song, track, 64, 340, 4);
  assert.equal(rows.length, 1);
  assert.ok(rows[0].measures[0].fontScale < 1);
  assert.ok(rows[0].measures[0].fontScale >= 0.62);
  assert.ok(Math.abs(rows[0].endX - (64 + 340)) < 1e-6);
});

test("held notes span rows without repeated frets or extra spacing", () => {
  const { sheetNotesByRow } = load("../src/lib/tab/layout.ts");
  const tie = { isTiedContinuation: true };
  const { song, track } = makeSong([
    [[3.75, 1, 3, { tiedDurationBeats: 1 }], [3.875, 1, 3, tie]],
    [[0, 1, 3, tie], [0.25, 1, 3, tie], [0.75, 1, 3]],
  ]);
  const rows = buildSheetLayout(song, track, 64, 800, 1);
  const attacks = [track.notes[0], track.notes.at(-1)];
  assert.deepEqual(rows, buildSheetLayout(song, { ...track, notes: attacks }, 64, 800, 1));
  assert.deepEqual(sheetNotesByRow(rows, track.notes), [[attacks[0]], attacks]);
  assert.equal(track.notes.length, 5);
});
