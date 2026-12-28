import { performanceId } from "./videoSync";

export function tabPrompt(link: string) {
  const videoId = performanceId(link);
  const source = videoId
    ? `Source URL: ${link.trim()}\nUse this exact videoId: ${videoId}`
    : "Source URL: [paste a YouTube, Instagram Reel or TikTok link here]";
  return `Transcribe the guitar performance below and sync it to the original video. Return one downloadable performance.torotab file for me to upload to ToroTab. Do not publish anything.

${source}

1. Identify the performance
Resolve the exact recording and check whether it can play in an embedded player. For YouTube, videoId is the bare 11-character video ID. For Instagram, use "instagram:" followed by the case-sensitive shortcode from the public Reel URL. For TikTok, use "tiktok:" followed by the numeric post ID as a string. Preserve the full arrangement unless I request an excerpt. For a lesson with speech, repeated demonstrations or different speeds, identify the intended uninterrupted performance. Ask if the passage is ambiguous.

Work in a temporary directory. Inspect the actual audio and video using available media tools or a file I provide. One option is a temporary Python environment with yt-dlp, imageio-ffmpeg, numpy, scipy and PyGuitarPro. Get FFmpeg with imageio_ffmpeg.get_ffmpeg_exe(). If the link is missing, ask for it. If you cannot access the recording, ask me to attach it and confirm any clip offset. Never guess notes or timestamps. Keep credentials and media out of the output.

2. Transcribe and measure
Read any on-screen tab through every change. Check the player's hands and verify pitches against the audio. Capture tuning, capo, strings, frets, bass notes, chords, rests, ties and articulations. Write repeats out in performance order so each pass has its own timing.

Measure note attacks from the audio. For example, extract mono PCM at 24 kHz, compute spectral flux with a 30 ms window and 2 ms hop, then inspect peaks near each expected attack. Correct for window centering and clip offsets. Check quiet attacks, slides, repeated pitches, sustained notes and backing percussion against video frames and harmonics. Preserve written rhythm separately from measured timing. Do not substitute a fixed BPM grid for measured sync.

3. Build the score and timing map
Create a playable performance.gp5 with accurate title, artist, tempo, meter, tuning and guitar part. Use PyGuitarPro or another suitable exporter. If I supply an accurate existing score, preserve its bytes and filename and adapt the packaging code below.

For single-voice 4/4 guitar you can plan each bar as events of [durationInQuarterNotes, absoluteVideoSeconds, [[string, fret], ...]]. String 1 is the highest string. Simultaneous notes share one event. Use [] for rests. Only rests after beat zero may omit a timestamp. Each complete 4/4 bar sums to four quarter notes. Example of one illustrative bar only:
[[1, 5.063, [[1, 0]]], [1, 5.675, [[1, 1]]], [2, 6.241, [[2, 1], [1, 0]]]]
Use the actual meter, voices and techniques when they differ. With PyGuitarPro write a real GP5 using guitarpro.write(song, "performance.gp5", version=(5, 1, 0)).

Create performance.json containing {"videoId":"YOUR_ID","points":[{"beat":0,"seconds":5.063},{"beat":1,"seconds":5.675},{"beat":2,"seconds":6.241},{"beat":4,"seconds":7.48}]}. Replace the example ID and all example points with this performance's data.
- Beat is the cumulative number of quarter notes from the start of the score, including fractional beats and rests. Seconds are absolute from the start of the original video at normal speed, including any intro, even for a timestamped link.
- Start at beat 0. Anchor distinct attacks and timing changes. Give pauses their measured time. End at the exact total duration of the parsed score in quarter notes, timed to the end of the final sustain. Include the full last bar. Both coordinates must strictly increase.
- Reopen the exported score and check the instrument, bar lengths, total duration, note starts, durations, pitches and fingerings. For standard full bars, sum 4 × numerator / denominator over all bars. Account for pickups and partial bars. Compare the beginning, middle, end and expressive transitions to the recording. Check interpolated attacks between anchors and correct errors.

4. Package the verified files
Run this standalone Python code in the working directory. ToroTab reads a UTF-8 JSON file with the original binary score encoded as standard Base64 and the timing map nested under video.

\`\`\`python
import base64, json, math, re
from pathlib import Path

score = Path("performance.gp5")
raw = score.read_bytes()
sync = json.loads(Path("performance.json").read_text(encoding="utf-8"))
vid = sync["videoId"]
assert re.fullmatch(r"[A-Za-z0-9_-]{11}|instagram:[A-Za-z0-9_-]{5,20}|tiktok:[1-9][0-9]{17,19}", vid)
points = [{"beat": p["beat"], "seconds": p["seconds"]} for p in sync["points"]]
assert 0 < len(raw) <= 10 * 1024 * 1024
assert 2 <= len(points) <= 20000 and points[0]["beat"] == 0
for key in ("beat", "seconds"):
    values = [p[key] for p in points]
    assert all(type(v) in (int, float) and math.isfinite(v) and v >= 0 for v in values)
    assert all(a < b for a, b in zip(values, values[1:]))
bundle = {
    "version": 1, "fileName": score.name,
    "score": base64.b64encode(raw).decode("ascii"),
    "video": {"videoId": vid, "points": points}
}
out = Path("performance.torotab")
out.write_text(json.dumps(bundle, allow_nan=False, separators=(",", ":")), encoding="utf-8")
assert out.stat().st_size <= 18 * 1024 * 1024
saved = json.loads(out.read_text(encoding="utf-8"))
assert base64.b64decode(saved["score"], validate=True) == raw
assert saved["video"] == bundle["video"]
\`\`\`

Attach performance.torotab as a single downloadable file. Briefly report the title, artist, source link, passage, note and timing coverage, checks actually performed and any uncertainties. If you cannot create or verify the file, explain what is missing. Do not claim a successful export without a real file.`;
}
