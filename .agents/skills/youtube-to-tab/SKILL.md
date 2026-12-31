---
name: youtube-to-tab
description: Transcribe a YouTube, Instagram Reel or TikTok guitar performance into a playable Guitar Pro tab, measure note timing against the recording, and automatically publish and verify the linked tab in ToroTab’s Vercel Blob library. Use for requests to convert, sync, or add a YouTube, Instagram Reel or TikTok performance to ToroTab.
---

# YouTube to ToroTab

Produce a playable score and a timing map for the exact recording. After validation, automatically publish every completed transcription and sync map to the ToroTab library and verify the saved result. This applies even when the user supplies only a link or asks for a transcription. Skip publishing only if the user explicitly requests local files only or asks you to withhold publication. Publishing a tab does not require a Git push or a deployment.

## Work from the performance

- Resolve the exact YouTube video ID, Instagram Reel shortcode or TikTok post ID and requested passage. Check that the video allows embedding. For a lesson with speech, repeated demonstrations or multiple speeds, identify the intended uninterrupted performance. Preserve the full arrangement requested and label any excerpt accurately.
- Work in a fresh temporary directory. Inspect the actual recording using available media tools or a supplied file. For accessible media, one option is a temporary Python environment with `yt-dlp`, `imageio-ffmpeg`, `numpy`, `scipy` and `PyGuitarPro`. The bundled FFmpeg binary is available from `imageio_ffmpeg.get_ffmpeg_exe()`. Keep source media and credentials out of the repository and Blob. If the recording cannot be accessed, request a usable file or link rather than inventing timestamps.
- Read on-screen tablature across every change. Check the player's hands and the audio for tuning, capo, string choices, frets, bass notes, chords, rests, ties and articulations. Verify pitches against the recording. Unroll repeats in performance order so each pass can have different timing.
- Measure note attacks from the audio. For example, extract mono PCM at 24 kHz, calculate spectral flux with a 30 ms window and 2 ms hop, and inspect peaks near each expected attack. Correct for window centering and any clip offset. Check sustained notes, slides, repeated pitches, backing percussion and quiet attacks manually against frames and harmonics. Preserve the written rhythm separately from the measured timing.

## Build the score and map

Run commands from the repo root with the project's Node dependencies installed.

```sh
skill=.agents/skills/youtube-to-tab/scripts
work=$(mktemp -d)
```

For standard-tuning, single-voice 4/4 guitar, use `export_gp5.py` with PyGuitarPro. Create `$work/events.json` from the transcription. Each bar is a list of `[quarterNoteDuration, absoluteVideoSeconds, [[string, fret], ...]]`. String 1 is the high E. Simultaneous notes share a timestamp. Use an empty note list for a rest. Only rests after beat zero can use a null timestamp. Each bar must sum to four beats. Example input for one illustrative bar follows.

```json
{
  "title": "Example phrase",
  "artist": "Example guitarist",
  "bpm": 100,
  "videoId": "abcdefghijk",
  "bars": [
    [[1, 5.063, [[1, 0]]], [1, 5.675, [[1, 1]]], [2, 6.241, [[2, 1], [1, 0]]]]
  ],
  "endSeconds": 7.48
}
```

```sh
python3 "$skill/export_gp5.py" "$work/events.json" "$work/performance"
```

For alternate tunings, different meters, multiple voices or techniques outside that helper, author the GP file directly with a suitable exporter or use an existing accurate score. Preserve the musical details. If adding a performance to an existing tab, use the original bytes from `getTabWithBytes` in `src/lib/storage/tabStore.ts` so the hash matches.

The companion JSON follows `src/lib/videoSync.ts` and `scripts/fixtures/ode-to-joy.json`. For YouTube use the bare 11-character ID. For Instagram use `instagram:SHORTCODE` from the canonical public Reel URL in both events and sync JSON. For TikTok use `tiktok:POST_ID` in both files. Copy the numeric string after `/video/` without query parameters or conversion to a number. Check the public embed at `https://www.tiktok.com/player/v1/POST_ID`. Include `videoId` and ordered `points` with numeric `beat` and `seconds`. Beats are quarter notes from zero in ToroTab's parsed score. Seconds are absolute offsets from the start of the original video at 1×. Start at beat zero, anchor distinct attacks and timing changes, and end at the parsed `totalBeats` at the end of the final sustain. Both coordinates must increase strictly. Give pauses their measured time. Do not use a fixed BPM grid as measured sync.

## Check and publish

```sh
tab="$work/performance.gp5"
sync="$work/performance.json"
node "$skill/publish.mjs" "$tab" "$sync" --bundle "$work/performance.torotab"
```

This offline validation step creates a downloadable .torotab bundle with the original score, source ID and timing map. It runs ToroTab's actual parser and playback engine. Check the reported title, artist, bars, instrument, duration and interpolated attacks. Compare parsed note starts, durations, pitches and fingerings with the transcription. Check the beginning, middle, end and expressive transitions against the source. The timing round-trip checks math only. Correct errors before publishing.

Unless the user opted out, continue from validation to the following upload command without asking for confirmation. Use the configured Blob store. Omit the env-file flag if the token is already in the environment. Never print credentials. Run one import at a time because the library uses a shared index.

```sh
node --env-file=.env.local "$skill/publish.mjs" "$tab" "$sync" --publish
```

The helper reuses identical score bytes, attaches the video by ID and verifies the downloaded bytes, saved map, other links and search metadata. If the same video already has a different map, inspect it before using `--replace-sync` for an authorized correction. If a write is interrupted, check state with `--verify` in place of `--publish`. Reuse the same files to finish a missing link. Stop on unresolved conflicts or unexpected changes. Never clear or rebuild the shared index to retry a single import.

If publishing or verification fails, return the local bundle and explain what remains unverified. Report the searchable title and artist, source link, passage, note and timing coverage, saved ID when published and any uncertainties. If browser testing is requested, open the search result, press Play, check the actual video against the sheet and fretboard, seek across a tempo change, change speed and test looping. Distinguish storage verification from live playback testing.
