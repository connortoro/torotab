import type { SyncPoint } from "../videoSync";
import { Sampler } from "./sampler";
import { GuitarTone, Instrument, instrumentFor, isGuitar } from "../tab/instruments";
import type { TabSong, TabTrack } from "../tab/types";

// Match the iframe event codes without requiring the YouTube script for native video.
export enum PlayerState { UNSTARTED = -1, ENDED = 0, PLAYING = 1, PAUSED = 2, BUFFERING = 3, CUED = 5 }

export type PerformancePlayer = Pick<YT.Player,
  "getCurrentTime" | "getPlayerState" | "playVideo" | "pauseVideo" | "seekTo"
> & Partial<Pick<YT.Player, "setPlaybackRate" | "cueVideoById" | "getVideoData">> & {
  /** getCurrentTime already advances between player events. */
  interpolatesTime?: boolean;
};

export const DEFAULT_BACKING = .25;

// Spread a chord over the pick stroke, keeping the first string on the beat.
// A written brush overrides the small default spread.
function stroke(track: TabTrack, index: number, secondsPerBeat: number) {
  const notes = track.notes;
  const note = notes[index];
  let first = index;
  while (first > 0 && notes[first - 1].startBeat === note.startBeat) first--;
  let count = 0, dead = 0, before = 0;
  for (let i = first; i < notes.length && notes[i].startBeat === note.startBeat; i++) {
    const other = notes[i];
    if (other.isTiedContinuation) continue;
    count++;
    if (other.isDead) dead++;
    if (other.stringIndex > note.stringIndex) before++;
  }
  const delay = note.brushDelayBeats !== undefined
    ? note.brushDelayBeats * secondsPerBeat : before * .0035;
  return {
    delay: Math.min(delay, note.durationBeats * secondsPerBeat * .6),
    strength: note.isDead
      ? (dead === count ? .58 : .3) / Math.sqrt(dead)
      : 1 / Math.pow(count, .22),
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
 * High-precision tempo-map playback engine driving a multitrack sampler
 * and glitch-free beat/second conversion across arbitrary mid-song BPM changes.
 */
export class TabPlaybackEngine {
  private synth = new Sampler();
  private song: TabSong | null = null;
  private trackIndex = 0;

  private segments: TempoSegment[] = [];
  private written: TempoSegment[] = [];
  private player: PerformancePlayer | null = null;
  private offset = 0;
  private pendingSeek: { seconds: number; until: number } | null = null;
  private pendingRate: { rate: number; until: number } | null = null;
  private deferredCueSec: number | null = null;
  private deferredCueTimer: number | null = null;
  private lastVideoSeekAt = 0;
  private trailingSeekTimer: number | null = null;
  private lastVideoRawTime = -1;
  private lastVideoSampleAt = 0;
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

  private cursors: number[] = [];
  private sounds: Instrument[] = [];
  private backing = DEFAULT_BACKING;
  private nextMetronomeBeat = 0;
  private schedulerTimer: number | null = null;

  private onEndedCallback: (() => void) | null = null;
  private listeners = new Set<() => void>();

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private clearSeekTimers() {
    if (this.deferredCueTimer !== null) {
      clearTimeout(this.deferredCueTimer);
      this.deferredCueTimer = null;
    }
    this.deferredCueSec = null;
    if (this.trailingSeekTimer !== null) {
      clearTimeout(this.trailingSeekTimer);
      this.trailingSeekTimer = null;
    }
  }

  public setOnEnded(cb: (() => void) | null) {
    this.onEndedCallback = cb;
  }

  public loadSong(song: TabSong | null, trackIndex = 0) {
    this.pause();
    this.clearSeekTimers();
    this.player = null;
    this.pendingSeek = null;
    this.pendingRate = null;
    this.lastVideoRawTime = -1;
    this.lastVideoSampleAt = 0;
    this.offset = 0;
    this.synth.resetChannels();
    this.song = song;
    this.sounds = song?.tracks.map(instrumentFor) ?? [];
    this.cursors = this.sounds.map(() => 0);
    this.synth.setMix(trackIndex, this.backing);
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

    this.written = this.segments;
    this.pausedSongSec = 0;
    this.anchorSongSec = 0;
    this.nextMetronomeBeat = 0;
    this.notify();
  }

  // The video and synthesized fallback share a timeline. Between anchors, scale
  // the written tempo changes proportionally. After the last, retain score tempo.
  public setPerformance(points: SyncPoint[] = [], player: PerformancePlayer | null = null) {
    const beat = this.getCurrentBeat();
    this.pause();
    this.clearSeekTimers();
    this.player = player;
    this.pendingSeek = null;
    this.pendingRate = null;
    this.lastVideoRawTime = -1;
    this.lastVideoSampleAt = 0;
    this.offset = points[0]?.seconds ?? 0;
    this.segments = this.written;
    if (points.length > 1) {
      const anchors = points.map(p => ({
        ...p, writtenSec: this.beatToSongSec(p.beat),
      }));
      const mapped: TempoSegment[] = [];
      let i = 0;
      let elapsed = 0;
      for (const m of this.written) {
        let startBeat = m.startBeat;
        while (startBeat < m.endBeat) {
          while (anchors[i+1]?.beat <= startBeat) i++;
          const a = anchors[i], b = anchors[i+1];
          const endBeat = Math.min(m.endBeat, b?.beat ?? Infinity);
          const bpm = b ? m.bpm * (b.writtenSec - a.writtenSec) / (b.seconds - a.seconds) : m.bpm;
          // Preserve exact anchor times so a seek to a downbeat never rounds
          // into the preceding measure after many segments.
          const endSec = b && endBeat === b.beat
            ? b.seconds - this.offset
            : elapsed + (endBeat - startBeat) * 60 / bpm;
          mapped.push({ ...m, startBeat, endBeat, bpm, startSec: elapsed, endSec });
          elapsed = endSec;
          startBeat = endBeat;
        }
      }
      this.segments = mapped;
    }
    this.totalSongSec = this.segments.at(-1)?.endSec ?? 0;
    this.seek(beat);
    this.pushPlayerRate(this.tempoScale);
    this.notify();
  }

  private pushPlayerRate(rate: number) {
    if (!this.player?.setPlaybackRate) return;
    this.pendingRate = { rate, until: performance.now() + 800 };
    this.player.setPlaybackRate(rate);
  }

  /**
   * Filters asynchronous playback-rate echoes from embedded video players
   * (e.g. YouTube iframe postMessage lag while dragging the tempo slider)
   * while still accepting genuine user-initiated rate changes from the player UI.
   */
  public acceptPlayerRate(rate: number): boolean {
    if (!this.player || !Number.isFinite(rate)) return false;
    if (this.pendingRate) {
      if (Math.abs(rate - this.pendingRate.rate) < 1e-4) {
        this.pendingRate = null;
        return false;
      }
      if (performance.now() < this.pendingRate.until) {
        return false;
      }
      this.pendingRate = null;
    }
    return Math.abs(rate - this.tempoScale) > 1e-4;
  }

  private readVideoTime() {
    const raw = this.player!.getCurrentTime();
    const seconds = raw - this.offset;
    // The iframe can report the old position briefly after seekTo, especially
    // at a loop boundary. Hold the requested beat until the seek is acknowledged.
    if (!this.player!.interpolatesTime && this.pendingSeek && performance.now() < this.pendingSeek.until &&
        Math.abs(seconds - this.pendingSeek.seconds) > .35) return this.pendingSeek.seconds;
    this.pendingSeek = null;

    if (this.isPlaying && !this.player!.interpolatesTime && this.player!.getPlayerState() === PlayerState.PLAYING) {
      const now = performance.now();
      if (raw !== this.lastVideoRawTime || this.lastVideoSampleAt === 0) {
        this.lastVideoRawTime = raw;
        this.lastVideoSampleAt = now;
        return Math.max(0, Math.min(this.totalSongSec, seconds));
      }
      const dt = (now - this.lastVideoSampleAt) / 1000;
      const extrapolated = dt > 0.002 ? Math.min(0.28, dt) * this.tempoScale : 0;
      return Math.max(0, Math.min(this.totalSongSec, seconds + extrapolated));
    }

    this.lastVideoRawTime = raw;
    this.lastVideoSampleAt = 0;
    return Math.max(0, Math.min(this.totalSongSec, seconds));
  }

  public detachPlayer(player: PerformancePlayer) {
    if (this.player !== player) return;
    this.setPerformance();
  }

  public videoStateChanged(player: PerformancePlayer, state: YT.PlayerState) {
    if (player !== this.player) return;
    if (state === PlayerState.PLAYING) {
      this.deferredCueSec = null;
      if (this.deferredCueTimer !== null) {
        clearTimeout(this.deferredCueTimer);
        this.deferredCueTimer = null;
      }
      this.lastVideoSampleAt = 0;
      this.isPlaying = true;
      this.watchVideo();
      this.notify();
    } else if (state === PlayerState.PAUSED) {
      this.pausedSongSec = this.readVideoTime();
      this.isPlaying = false;
      this.clearTimer();
      this.notify();
    } else if (state === PlayerState.ENDED) {
      this.finishVideo();
    }
  }

  private watchVideo() {
    if (this.schedulerTimer !== null) return;
    this.schedulerTimer = window.setInterval(() => {
      if (!this.player) return;
      const sec = this.readVideoTime();
      if (this.isPlaying && sec >= this.totalSongSec) this.finishVideo();
    }, 80);
  }

  private finishVideo() {
    if (this.loopEnabled) {
      this.seek(0);
      this.player?.playVideo();
    } else {
      this.pause();
      this.pausedSongSec = this.totalSongSec;
      this.onEndedCallback?.();
    }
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
    if (this.player) {
      if (!this.isPlaying && this.deferredCueSec !== null) {
        return this.pausedSongSec;
      }
      if (this.isPlaying || this.player.getPlayerState() === PlayerState.PAUSED) {
        return this.readVideoTime();
      }
    }
    if (!this.isPlaying) return this.pausedSongSec;

    const elapsedAudio = Math.max(0, this.synth.currentTime - this.anchorAudioTime);
    const sec = this.anchorSongSec + elapsedAudio * this.tempoScale;
    if (sec >= this.totalSongSec) {
      return this.totalSongSec;
    }
    return sec;
  }

  public getCurrentBeat(): number {
    if (!this.song) return 0;
    return this.songSecToBeat(this.getCurrentSongSec());
  }

  public setTrackIndex(trackIndex: number) {
    this.trackIndex = trackIndex;
    this.synth.setMix(trackIndex, this.backing);
  }

  public setBacking(value: number) {
    this.backing = Math.max(0, Math.min(1, value));
    this.synth.setMix(this.trackIndex, this.backing);
  }

  public setGuitarTone(index: number, tone: GuitarTone) {
    if (isGuitar(this.sounds[index])) this.sounds[index] = tone;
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

  public setTempoScale(scale: number, options?: { fromPlayer?: boolean }) {
    const clamped = Math.max(0.25, Math.min(2.0, scale));
    if (this.player) {
      if (!options?.fromPlayer || Math.abs(clamped - scale) > 1e-4) {
        this.pushPlayerRate(clamped);
      }
    } else if (this.isPlaying) {
      this.anchorSongSec = this.getCurrentSongSec();
      this.anchorAudioTime = this.synth.currentTime;
    }
    this.tempoScale = clamped;
    this.notify();
  }

  public getTempoScale(): number {
    return this.tempoScale;
  }

  public getIsLoadingSounds(): boolean {
    return this.pendingStart !== null;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying || this.pendingStart !== null;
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
    if (this.segments !== this.written && this.segments.length > 0) {
      let lo = 0;
      let hi = this.segments.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (this.segments[mid].endBeat <= beat) lo = mid + 1;
        else hi = mid;
      }
      return this.segments[lo]?.bpm ?? this.segments[this.segments.length - 1].bpm;
    }
    const mIdx = this.getMeasureAtBeat(beat);
    return this.song.measures[mIdx]?.bpm || this.song.initialBpm || 120;
  }

  public seek(beat: number, options?: { preview?: boolean; interactive?: boolean }) {
    if (!this.song) return;
    const clampedBeat = Math.max(0, Math.min(this.song.totalBeats, beat));
    const sec = this.beatToSongSec(clampedBeat);
    this.pausedSongSec = sec;
    this.anchorSongSec = sec;
    this.lastVideoSampleAt = 0;
    if (this.player) {
      const targetVideoSec = sec + this.offset;
      this.pendingSeek = { seconds: sec, until: performance.now() + 1400 };
      const state = this.player.getPlayerState();
      const needsCue = Boolean(
        this.player.cueVideoById &&
          this.player.getVideoData &&
          !this.isPlaying &&
          (state === PlayerState.UNSTARTED || state === PlayerState.CUED || state === PlayerState.ENDED)
      );

      if (options?.preview) {
        // Dragging playhead: update visuals immediately at 120fps, throttle keyframe seeks,
        // and never trigger full YouTube cueVideoById reloads mid-drag.
        if (needsCue) {
          this.deferredCueSec = targetVideoSec;
        } else {
          const now = performance.now();
          if (now - this.lastVideoSeekAt >= 160) {
            this.lastVideoSeekAt = now;
            this.player.seekTo(targetVideoSec, false);
          }
        }
        this.notify();
        return;
      }

      if (options?.interactive) {
        if (needsCue) {
          // Debounce cueVideoById so clicking around while paused is 0ms instant
          // instead of forcing YouTube to re-cue over the network on every click.
          this.deferredCueSec = targetVideoSec;
          if (this.deferredCueTimer !== null) clearTimeout(this.deferredCueTimer);
          const expectedPlayer = this.player;
          this.deferredCueTimer = Number(setTimeout(() => {
            this.deferredCueTimer = null;
            if (this.player !== expectedPlayer || this.isPlaying || this.deferredCueSec === null) return;
            const cueSec = this.deferredCueSec;
            this.deferredCueSec = null;
            const curState = expectedPlayer.getPlayerState();
            if (expectedPlayer.cueVideoById && expectedPlayer.getVideoData &&
                (curState === PlayerState.UNSTARTED || curState === PlayerState.CUED || curState === PlayerState.ENDED)) {
              const vid = expectedPlayer.getVideoData()?.video_id;
              if (vid) expectedPlayer.cueVideoById(vid, cueSec);
            }
          }, 350));
          this.notify();
          return;
        }

        // Playing or paused: coalesce rapid clicks so YouTube's postMessage queue never backs up.
        const now = performance.now();
        if (this.trailingSeekTimer !== null) {
          clearTimeout(this.trailingSeekTimer);
          this.trailingSeekTimer = null;
        }
        if (now - this.lastVideoSeekAt >= 65) {
          this.lastVideoSeekAt = now;
          this.player.seekTo(targetVideoSec, true);
        } else {
          const expectedPlayer = this.player;
          this.trailingSeekTimer = Number(setTimeout(() => {
            this.trailingSeekTimer = null;
            if (this.player !== expectedPlayer) return;
            this.lastVideoSeekAt = performance.now();
            expectedPlayer.seekTo(this.pausedSongSec + this.offset, true);
          }, 65 - (now - this.lastVideoSeekAt)));
        }
        this.notify();
        return;
      }

      // Non-interactive programmatic seek (initial sync, loop wrap, unit tests): synchronous.
      this.clearSeekTimers();
      // seekTo on a fresh iframe can implicitly start playback. Queue the
      // position instead until the listener actually presses Play.
      if (needsCue && this.player.cueVideoById && this.player.getVideoData) {
        this.player.cueVideoById(this.player.getVideoData().video_id, targetVideoSec);
      } else {
        this.player.seekTo(targetVideoSec, true);
      }
      this.notify();
      return;
    }
    if (this.isPlaying) {
      this.synth.stopAll();
      this.anchorAudioTime = this.synth.currentTime;
    }
    this.syncNoteCursor(clampedBeat);
    this.nextMetronomeBeat = Math.ceil(clampedBeat);
    this.notify();
  }

  public async play() {
    if (!this.song || this.getIsPlaying()) return;
    if (this.player) {
      if (this.pausedSongSec >= this.totalSongSec - .01) this.seek(0);
      const pendingCue = this.deferredCueSec;
      this.clearSeekTimers();
      if (pendingCue !== null) {
        this.pendingSeek = { seconds: this.pausedSongSec, until: performance.now() + 1400 };
        this.player.seekTo(pendingCue, true);
      }
      this.lastVideoSampleAt = 0;
      this.isPlaying = true;
      this.player.playVideo();
      this.pushPlayerRate(this.tempoScale);
      this.watchVideo();
      this.notify();
      return;
    }
    const request = this.pendingStart = Symbol();
    try {
      await this.synth.ready(this.song.tracks, this.sounds);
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
    this.anchorAudioTime = ctx.currentTime + .025;
    const startBeat = this.songSecToBeat(this.anchorSongSec);
    this.syncNoteCursor(startBeat);
    this.nextMetronomeBeat = Math.ceil(startBeat);

    this.scheduleAhead();
    this.schedulerTimer = window.setInterval(() => this.scheduleAhead(), 25);
    this.notify();
  }

  public pause() {
    this.pendingStart = null;
    if (this.isPlaying) {
      this.pausedSongSec = this.getCurrentSongSec();
      this.isPlaying = false;
      if (this.player) this.player.pauseVideo();
      else this.synth.stopAll();
    }
    this.clearTimer();
    this.notify();
  }

  private clearTimer() {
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
    this.clearSeekTimers();
    this.pause();
    this.listeners.clear();
    this.synth.destroy();
  }

  private syncNoteCursor(beat: number) {
    const target = Math.max(0, beat - .005);
    this.cursors = this.song?.tracks.map(({ notes }) => {
      let lo = 0, hi = notes.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (notes[mid].startBeat < target) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    }) ?? [];
  }

  private scheduleAhead() {
    if (!this.isPlaying || !this.song) return;

    const nowAudio = this.synth.currentTime;
    let currentSongSec = this.getCurrentSongSec();

    if (currentSongSec >= this.totalSongSec - 0.005) {
      if (this.loopEnabled) {
        currentSongSec = 0;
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

    this.song.tracks.forEach((track, i) => {
      const sound = this.sounds[i];
      const notes = track.notes;
      while (this.cursors[i] < notes.length && notes[this.cursors[i]].startBeat <= horizonBeat) {
        const index = this.cursors[i]++;
        const note = notes[index];
        if (note.isTiedContinuation) continue;
        const start = this.beatToSongSec(note.startBeat);
        const when = this.anchorAudioTime + (start - this.anchorSongSec) / this.tempoScale;
        if (when < nowAudio - .05) continue;

        const beats = note.tiedDurationBeats ?? note.durationBeats;
        const duration = (this.beatToSongSec(note.startBeat + beats) - start) / this.tempoScale;
        const { delay, strength } = isGuitar(sound) || sound === "bass"
          ? stroke(track, index, duration / beats) : { delay: 0, strength: 1 };
        this.synth.playNote(i, sound, note, when + delay, Math.max(.035, duration - delay), strength);
      }
    });
  }
}
