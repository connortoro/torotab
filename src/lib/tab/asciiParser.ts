import {
  BendType,
  TabBendPoint,
  TabChord,
  TabMeasure,
  TabNote,
  TabSong,
  midiToTuningLabel,
} from "./types";

const STANDARD_TUNING_MIDI = [64, 59, 55, 50, 45, 40];

const PITCH_CLASS_MAP: Record<string, number> = {
  c: 0,
  "c#": 1,
  db: 1,
  d: 2,
  "d#": 3,
  eb: 3,
  e: 4,
  f: 5,
  "f#": 6,
  gb: 6,
  g: 7,
  "g#": 8,
  ab: 8,
  a: 9,
  "a#": 10,
  bb: 10,
  b: 11,
};

function parseStringLabelToMidi(label: string, stringIndex: number): number {
  const cleaned = label.trim().toLowerCase().replace("♭", "b").replace("♯", "#");
  const pc = PITCH_CLASS_MAP[cleaned];
  const baseMidi = STANDARD_TUNING_MIDI[stringIndex] ?? 40;
  if (pc === undefined) return baseMidi;
  // Find nearest octave to standard string pitch
  let best = baseMidi;
  let bestDist = 999;
  for (let oct = 1; oct <= 5; oct++) {
    const candidate = oct * 12 + 12 + pc;
    const dist = Math.abs(candidate - baseMidi);
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best;
}

const STRING_LINE_REGEX = /^([A-Ga-g][#b♭♯]?)\s*\|([-0-9a-zA-Z|/\\~^()*\s]+)\|?\s*$/;

/**
 * Parses standard 6-string ASCII guitar tablature (.txt / .tab) into our normalized TabSong format.
 */
export function parseAsciiTab(text: string, fileName?: string): TabSong {
  const rawLines = text.replace(/\r\n/g, "\n").split("\n");

  // Extract optional metadata from header lines
  let title = fileName ? fileName.replace(/\.[^/.]+$/, "") : "Untitled Tab";
  let artist = "Unknown Artist";
  let bpm = 100;

  for (const line of rawLines.slice(0, 15)) {
    const titleMatch = line.match(/^(?:title|song)\s*:\s*(.+)$/i);
    if (titleMatch) title = titleMatch[1].trim();
    const artistMatch = line.match(/^(?:artist|band|by)\s*:\s*(.+)$/i);
    if (artistMatch) artist = artistMatch[1].trim();
    const bpmMatch = line.match(/(?:tempo|bpm)\s*[:=]?\s*(\d{2,3})/i);
    if (bpmMatch) bpm = Math.max(40, Math.min(260, parseInt(bpmMatch[1], 10)));
  }

  // Group consecutive 6-string blocks
  interface Block {
    labels: string[];
    rows: string[];
    chordLine?: string;
  }

  const blocks: Block[] = [];
  let i = 0;
  while (i < rawLines.length) {
    const match = rawLines[i].match(STRING_LINE_REGEX);
    if (match) {
      const labels: string[] = [];
      const rows: string[] = [];
      const prevLine = i > 0 ? rawLines[i - 1] : undefined;
      let j = i;
      while (j < rawLines.length && rows.length < 6) {
        const m = rawLines[j].match(STRING_LINE_REGEX);
        if (!m) break;
        labels.push(m[1]);
        rows.push(m[2]);
        j++;
      }
      if (rows.length >= 4) {
        blocks.push({
          labels,
          rows,
          chordLine:
            prevLine && !STRING_LINE_REGEX.test(prevLine) && /[A-G]/.test(prevLine)
              ? prevLine
              : undefined,
        });
        i = j;
        continue;
      }
    }
    i++;
  }

  if (blocks.length === 0) {
    throw new Error(
      "Could not detect guitar tab lines. Supported formats: Guitar Pro (.gp, .gp3, .gp4, .gp5, .gpx), MusicXML (.xml, .musicxml), AlphaTex (.atex), or 6-string ASCII tab (.txt)."
    );
  }

  const numStrings = blocks[0].rows.length;
  const tuningMidi = blocks[0].labels.map((lbl, idx) =>
    parseStringLabelToMidi(lbl, idx)
  );
  const tuningNames = tuningMidi.map((m) => midiToTuningLabel(m, true));

  const notes: TabNote[] = [];
  const chords: TabChord[] = [];
  const measures: TabMeasure[] = [];

  let currentBeat = 0;
  let measureIdx = 0;
  let noteCounter = 0;

  for (const block of blocks) {
    const maxLen = Math.max(...block.rows.map((r) => r.length));
    const padded = block.rows.map((r) => r.padEnd(maxLen, "-"));

    // Split block into measures by column positions where most strings have '|'
    const barCols: number[] = [];
    for (let col = 0; col < maxLen; col++) {
      let pipeCount = 0;
      for (let s = 0; s < numStrings; s++) {
        if (padded[s][col] === "|") pipeCount++;
      }
      if (pipeCount >= Math.ceil(numStrings * 0.6)) {
        barCols.push(col);
      }
    }

    const segments: Array<[number, number]> = [];
    let start = 0;
    for (const col of barCols) {
      if (col > start + 1) {
        segments.push([start, col]);
      }
      start = col + 1;
    }
    if (maxLen > start + 1) {
      segments.push([start, maxLen]);
    }
    if (segments.length === 0) {
      segments.push([0, maxLen]);
    }

    for (const [segStart, segEnd] of segments) {
      const segLen = Math.max(1, segEnd - segStart);
      const durationBeats = 4; // assume 4/4 for ASCII tab
      measures.push({
        index: measureIdx,
        number: measureIdx + 1,
        startBeat: currentBeat,
        durationBeats,
        timeSignature: [4, 4],
        bpm,
      });

      // Parse chord labels above this measure if present
      if (block.chordLine) {
        const prefixOffset = (block.labels[0]?.length ?? 1) + 1;
        const chordSlice = block.chordLine.slice(
          Math.max(0, segStart + prefixOffset),
          segEnd + prefixOffset
        );
        const chordRegex = /\b([A-G][#b]?(?:m|maj|min|dim|aug|sus|add)?[0-9]?(?:\/[A-G][#b]?)?)\b/g;
        let cm: RegExpExecArray | null;
        while ((cm = chordRegex.exec(chordSlice)) !== null) {
          const beatOffset = (cm.index / segLen) * durationBeats;
          chords.push({
            beat: currentBeat + beatOffset,
            name: cm[1],
          });
        }
      }

      // Parse notes on each string
      for (let s = 0; s < numStrings; s++) {
        const slice = padded[s].slice(segStart, segEnd);
        let col = 0;
        let lastNoteOnString: TabNote | null = null;
        let pendingLegato: "hammer" | "pull" | undefined;

        while (col < slice.length) {
          const ch = slice[col];
          if (ch === "h" || ch === "H") {
            pendingLegato = "hammer";
            col++;
            continue;
          }
          if (ch === "p" || ch === "P") {
            pendingLegato = "pull";
            col++;
            continue;
          }
          if (ch === "x" || ch === "X") {
            const beatPos = currentBeat + (col / segLen) * durationBeats;
            const note: TabNote = {
              id: `ascii-${noteCounter++}`,
              measureIndex: measureIdx,
              startBeat: beatPos,
              durationBeats: 0.25,
              stringIndex: s,
              fret: 0,
              midi: tuningMidi[s],
              isDead: true,
              isGhost: false,
              isHarmonic: false,
              isPalmMuted: false,
              isTiedContinuation: false,
              velocity: 0.7,
            };
            notes.push(note);
            lastNoteOnString = note;
            pendingLegato = undefined;
            col++;
            continue;
          }
          if (ch >= "0" && ch <= "9") {
            let numStr = ch;
            if (col + 1 < slice.length && slice[col + 1] >= "0" && slice[col + 1] <= "9") {
              const twoDigit = parseInt(ch + slice[col + 1], 10);
              if (twoDigit <= 24) {
                numStr += slice[col + 1];
              }
            }
            const fret = parseInt(numStr, 10);
            const beatPos = currentBeat + (col / segLen) * durationBeats;

            // Estimate sustain duration until next symbol or end of measure
            let endCol = col + numStr.length;
            let slideOut: TabNote["slideOut"];
            let hasVibrato = false;
            let hasBend = false;
            let bendType: BendType | undefined;
            let bendPoints: TabBendPoint[] | undefined;

            while (endCol < slice.length) {
              const nextCh = slice[endCol];
              if (nextCh === "/") {
                slideOut = "up";
                endCol++;
                break;
              }
              if (nextCh === "\\") {
                slideOut = "down";
                endCol++;
                break;
              }
              if (nextCh === "~") {
                hasVibrato = true;
                endCol++;
                continue;
              }
              if (nextCh === "b") {
                hasBend = true;
                endCol++;
                // Check for optional target fret after 'b', e.g., 7b9 or 7b9r7
                let targetSemitones = 2;
                if (
                  endCol < slice.length &&
                  slice[endCol] >= "0" &&
                  slice[endCol] <= "9"
                ) {
                  let targetStr = slice[endCol];
                  if (
                    endCol + 1 < slice.length &&
                    slice[endCol + 1] >= "0" &&
                    slice[endCol + 1] <= "9"
                  ) {
                    const twoDigit = parseInt(targetStr + slice[endCol + 1], 10);
                    if (twoDigit <= 24) {
                      targetStr += slice[endCol + 1];
                    }
                  }
                  const targetFret = parseInt(targetStr, 10);
                  if (targetFret > fret && targetFret - fret <= 4) {
                    targetSemitones = targetFret - fret;
                  }
                  endCol += targetStr.length;
                }
                let hasRelease = false;
                if (endCol < slice.length && slice[endCol] === "r") {
                  hasRelease = true;
                  endCol++;
                  // Skip optional release fret digits
                  while (
                    endCol < slice.length &&
                    slice[endCol] >= "0" &&
                    slice[endCol] <= "9"
                  ) {
                    endCol++;
                  }
                }
                bendType = hasRelease ? "bendRelease" : "bend";
                bendPoints = hasRelease
                  ? [
                      { position: 0, semitones: 0 },
                      { position: 0.4, semitones: targetSemitones },
                      { position: 0.55, semitones: targetSemitones },
                      { position: 0.95, semitones: 0 },
                    ]
                  : [
                      { position: 0, semitones: 0 },
                      { position: 0.35, semitones: targetSemitones },
                    ];
                continue;
              }
              if (nextCh === "-") {
                endCol++;
                continue;
              }
              break;
            }

            const rawDur = ((endCol - col) / segLen) * durationBeats;
            const note: TabNote = {
              id: `ascii-${noteCounter++}`,
              measureIndex: measureIdx,
              startBeat: beatPos,
              durationBeats: Math.max(0.25, Math.min(durationBeats, rawDur)),
              stringIndex: s,
              fret,
              midi: tuningMidi[s] + fret,
              isDead: false,
              isGhost: false,
              isHarmonic: false,
              isPalmMuted: false,
              isTiedContinuation: false,
              legato: pendingLegato,
              legatoFromBeat:
                pendingLegato && lastNoteOnString
                  ? lastNoteOnString.startBeat
                  : undefined,
              slideOut,
              hasBend,
              bendType,
              bendPoints,
              hasVibrato,
              velocity: 0.85,
            };
            notes.push(note);
            lastNoteOnString = note;
            pendingLegato = undefined;
            col = hasBend ? endCol : col + numStr.length;
            continue;
          }
          col++;
        }
      }

      currentBeat += durationBeats;
      measureIdx++;
    }
  }

  notes.sort((a, b) => a.startBeat - b.startBeat || a.stringIndex - b.stringIndex);

  return {
    title,
    artist,
    sourceFormat: "ASCII",
    fileName,
    initialBpm: bpm,
    totalBeats: Math.max(4, currentBeat),
    measures,
    tracks: [
      {
        index: 0,
        name: "Acoustic Guitar",
        isPercussion: false,
        tuningMidi,
        tuningNames,
        capo: 0,
        notes,
        chords,
      },
    ],
  };
}
