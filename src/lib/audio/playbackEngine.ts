import { AcousticGuitarSynth } from "./acousticGuitar";
import { TabNote, TabSong, TabTrack } from "../tab/types";

// Xs surrounding a picked note are incidental string contact. A fully
// muted rake is louder, but its energy should not scale with string count.
function deadStroke(notes: TabNote[], index: number) {
  const note = notes[index];
  let first = index;
  while (first > 0 && notes[first - 1].startBeat === note.startBeat) first--;
  let count = 0;
  let mixed = false;
  let lowest = note.stringIndex;
  for (let i = first; i < notes.length && notes[i].startBeat === note.startBeat; i++) {
    if (notes[i].isTiedContinuation) continue;
    if (notes[i].isDead) count++;
    else mixed = true;
    lowest = Math.max(lowest, notes[i].stringIndex);
  }
  return {
    level: (mixed ? 0.85 : 2.1) / Math.sqrt(count),
    delay: (lowest - note.stringIndex) * 0.003,
  };
}

interface TempoSegment {
  measureIndex: number;
  startBeat: number;
  endBeat: number;
  startSec: number; // cumulative seconds at 1.0x tempoScale
  endSec: number;
  bpm: number;
}

/**
 * High-precision tempo-map playback engine driving sampled acoustic guitar audio
 * and glitch-free beat/second conversion across arbitrary mid-song BPM changes.
 */
export class TabPlaybackEngine {
  private synth = new AcousticGuitarSynth();
  private song: TabSong | null = null;
  private trackIndex = 0;

  private segments: TempoSegment[] = [];
  private totalSongSec = 0;

  private isPlaying = false;
  private pendingStart: symbol | null = null;
  private tempoScale = 1.0;
  private metronomeEnabled = false;
  private loopEnabled = false;

  // Clock anchor in song-seconds (at 1.0x speed):
  // currentSongSec = anchorSongSec + (ctx.currentTime - anchorAudioTime) * tempoScale
  private anchorAudioTime = 0;
  private anchorSongSec = 0;
  private pausedSongSec = 0;

  private nextNoteIdx = 0;
  private nextMetronomeBeat = 0;
  private schedulerTimer: number | null = null;

  private onEndedCallback: (() => void) | null = null;

  public setOnEnded(cb: (() => void) | null) {
    this.onEndedCallback = cb;
  }

  public loadSong(song: TabSong | null, trackIndex = 0) {
    this.pause();
    this.song = song;
    this.trackIndex = trackIndex;
    this.segments = [];
    this.totalSongSec = 0;

    if (song) {
      let accSec = 0;
      for (const m of song.measures) {
        const bpm = m.bpm > 0 ? m.bpm : song.initialBpm || 120;
        const durSec = (m.durationBeats * 60) / bpm;
        this.segments.push({
          measureIndex: m.index,
          startBeat: m.startBeat,
          endBeat: m.startBeat + m.durationBeats,
          startSec: accSec,
          endSec: accSec + durSec,
          bpm,
        });
        accSec += durSec;
      }
      this.totalSongSec = accSec;
    }

    this.pausedSongSec = 0;
    this.anchorSongSec = 0;
    this.nextNoteIdx = 0;
    this.nextMetronomeBeat = 0;
  }

  public beatToSongSec(beat: number): number {
    if (this.segments.length === 0) return 0;
    if (beat <= 0) return 0;
    const last = this.segments[this.segments.length - 1];
    if (beat >= last.endBeat) return last.endSec;

    let lo = 0;
    let hi = this.segments.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const seg = this.segments[mid];
      if (beat < seg.startBeat) {
        hi = mid - 1;
      } else if (beat >= seg.endBeat && mid < this.segments.length - 1) {
        lo = mid + 1;
      } else {
        return seg.startSec + ((beat - seg.startBeat) * 60) / seg.bpm;
      }
    }
    return last.endSec;
  }

  public songSecToBeat(sec: number): number {
    if (this.segments.length === 0) return 0;
    if (sec <= 0) return 0;
    const last = this.segments[this.segments.length - 1];
    if (sec >= last.endSec) return last.endBeat;

    let lo = 0;
    let hi = this.segments.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const seg = this.segments[mid];
      if (sec < seg.startSec) {
        hi = mid - 1;
      } else if (sec >= seg.endSec && mid < this.segments.length - 1) {
        lo = mid + 1;
      } else {
        return seg.startBeat + ((sec - seg.startSec) * seg.bpm) / 60;
      }
    }
    return last.endBeat;
  }

  public getTotalDurationSec(): number {
    return this.totalSongSec / Math.max(0.01, this.tempoScale);
  }

  public getCurrentTimeSec(): number {
    return this.getCurrentSongSec() / Math.max(0.01, this.tempoScale);
  }

  private getCurrentSongSec(): number {
    if (!this.song || this.totalSongSec <= 0) return 0;
    if (!this.isPlaying) return this.pausedSongSec;

    const elapsedAudio = Math.max(0, this.synth.currentTime - this.anchorAudioTime);
    const sec = this.anchorSongSec + elapsedAudio * this.tempoScale;
    if (sec >= this.totalSongSec) {
      return this.loopEnabled ? sec % this.totalSongSec : this.totalSongSec;
    }
    return sec;
  }

  public getCurrentBeat(): number {
    if (!this.song) return 0;
    return this.songSecToBeat(this.getCurrentSongSec());
  }

  public setTrackIndex(trackIndex: number) {
    const beat = this.getCurrentBeat();
    this.trackIndex = trackIndex;
    this.seek(beat);
  }

  public setVolume(v: number) {
    this.synth.setVolume(v);
  }

  public setMetronome(enabled: boolean) {
    this.metronomeEnabled = enabled;
    if (enabled && this.isPlaying) {
      this.nextMetronomeBeat = Math.ceil(this.getCurrentBeat());
    }
  }

  public setLoop(enabled: boolean) {
    this.loopEnabled = enabled;
  }

  public setTempoScale(scale: number) {
    const clamped = Math.max(0.25, Math.min(2.0, scale));
    if (this.isPlaying) {
      this.anchorSongSec = this.getCurrentSongSec();
      this.anchorAudioTime = this.synth.currentTime;
    }
    this.tempoScale = clamped;
  }

  public getTempoScale(): number {
    return this.tempoScale;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying || this.pendingStart !== null;
  }

  private getCurrentTrack(): TabTrack | null {
    if (!this.song) return null;
    return this.song.tracks[this.trackIndex] ?? this.song.tracks[0] ?? null;
  }

  public getMeasureAtBeat(beat: number): number {
    if (!this.song || this.song.measures.length === 0) return 0;
    const measures = this.song.measures;
    let lo = 0;
    let hi = measures.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const m = measures[mid];
      if (beat < m.startBeat) {
        hi = mid - 1;
      } else if (beat >= m.startBeat + m.durationBeats && mid < measures.length - 1) {
        lo = mid + 1;
      } else {
        return mid;
      }
    }
    return Math.max(0, Math.min(measures.length - 1, lo));
  }

  public getBaseBpmAtBeat(beat: number): number {
    if (!this.song || this.song.measures.length === 0) return 120;
    const mIdx = this.getMeasureAtBeat(beat);
    return this.song.measures[mIdx]?.bpm || this.song.initialBpm || 120;
  }

  public seek(beat: number) {
    if (!this.song) return;
    const clampedBeat = Math.max(0, Math.min(this.song.totalBeats, beat));
    const sec = this.beatToSongSec(clampedBeat);
    this.pausedSongSec = sec;
    this.anchorSongSec = sec;
    if (this.isPlaying) {
      this.synth.stopAll();
      this.anchorAudioTime = this.synth.currentTime;
    }
    this.syncNoteCursor(clampedBeat);
    this.nextMetronomeBeat = Math.ceil(clampedBeat);
  }

  public async play() {
    if (!this.song || this.getIsPlaying()) return;
    const request = this.pendingStart = Symbol();
    try {
      await this.synth.ready();
    } catch (error) {
      if (this.pendingStart !== request) return;
      this.pendingStart = null;
      throw error;
    }
    if (this.pendingStart !== request) return;
    this.pendingStart = null;
    const ctx = this.synth.ensureContext();

    if (this.pausedSongSec >= this.totalSongSec - 0.01) {
      this.pausedSongSec = 0;
    }

    this.isPlaying = true;
    this.anchorSongSec = this.pausedSongSec;
    this.anchorAudioTime = ctx.currentTime;
    const startBeat = this.songSecToBeat(this.anchorSongSec);
    this.syncNoteCursor(startBeat);
    this.nextMetronomeBeat = Math.ceil(startBeat);

    this.scheduleAhead();
    this.schedulerTimer = window.setInterval(() => this.scheduleAhead(), 25);
  }

  public pause() {
    this.pendingStart = null;
    if (!this.isPlaying) return;
    this.pausedSongSec = this.getCurrentSongSec();
    this.isPlaying = false;
    this.synth.stopAll();
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  public stop() {
    this.pause();
    this.seek(0);
  }

  public async togglePlay() {
    if (this.getIsPlaying()) {
      this.pause();
    } else {
      await this.play();
    }
  }

  public destroy() {
    this.pause();
  }

  private syncNoteCursor(beat: number) {
    const track = this.getCurrentTrack();
    if (!track) {
      this.nextNoteIdx = 0;
      return;
    }
    const notes = track.notes;
    let lo = 0;
    let hi = notes.length;
    const target = Math.max(0, beat - 0.005);
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (notes[mid].startBeat < target) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    this.nextNoteIdx = lo;
  }

  private scheduleAhead() {
    if (!this.isPlaying || !this.song) return;

    const nowAudio = this.synth.currentTime;
    const currentSongSec = this.getCurrentSongSec();

    if (currentSongSec >= this.totalSongSec - 0.005) {
      if (this.loopEnabled) {
        this.anchorSongSec = 0;
        this.anchorAudioTime = nowAudio;
        this.syncNoteCursor(0);
        this.nextMetronomeBeat = 0;
      } else {
        this.pause();
        this.pausedSongSec = this.totalSongSec;
        this.onEndedCallback?.();
        return;
      }
    }

    const lookaheadAudioSec = 0.14;
    const horizonSongSec = currentSongSec + lookaheadAudioSec * this.tempoScale;
    const horizonBeat = this.songSecToBeat(horizonSongSec);

    // Schedule metronome clicks
    if (this.metronomeEnabled) {
      while (
        this.nextMetronomeBeat <= horizonBeat &&
        this.nextMetronomeBeat < this.song.totalBeats
      ) {
        const clickSongSec = this.beatToSongSec(this.nextMetronomeBeat);
        const when =
          this.anchorAudioTime +
          (clickSongSec - this.anchorSongSec) / this.tempoScale;
        const mIdx = this.getMeasureAtBeat(this.nextMetronomeBeat);
        const measure = this.song.measures[mIdx];
        const isDownbeat =
          measure !== undefined &&
          Math.abs(this.nextMetronomeBeat - measure.startBeat) < 0.02;
        if (when >= nowAudio - 0.04) {
          this.synth.playMetronomeClick(when, isDownbeat);
        }
        this.nextMetronomeBeat += 1;
      }
    }

    // Schedule guitar notes
    const track = this.getCurrentTrack();
    if (!track || track.isPercussion) return;

    const notes = track.notes;
    while (
      this.nextNoteIdx < notes.length &&
      notes[this.nextNoteIdx].startBeat <= horizonBeat
    ) {
      const note = notes[this.nextNoteIdx];
      this.nextNoteIdx++;

      if (note.isTiedContinuation) continue;

      const playbackBeats = note.tiedDurationBeats ?? note.durationBeats;
      const noteStartSongSec = this.beatToSongSec(note.startBeat);
      const noteEndSongSec = this.beatToSongSec(
        note.startBeat + playbackBeats
      );
      const when =
        this.anchorAudioTime +
        (noteStartSongSec - this.anchorSongSec) / this.tempoScale;
      const durationSec = Math.max(
        0.06,
        (noteEndSongSec - noteStartSongSec) / this.tempoScale
      );

      if (when >= nowAudio - 0.05) {
        this.synth.pluck({
          midi: note.isDead ? track.tuningMidi[note.stringIndex] ?? note.midi : note.midi,
          time: when,
          durationSec,
          velocity: note.velocity * (note.isGhost ? 0.55 : 1),
          deadStroke: note.isDead ? deadStroke(notes, this.nextNoteIdx - 1) : undefined,
          isPalmMuted: note.isPalmMuted,
          electric: track.electric,
          isLegato: Boolean(note.legato),
          stringIndex: note.stringIndex,
          bendPoints: note.bendPoints,
        });
      }
    }
  }
}
