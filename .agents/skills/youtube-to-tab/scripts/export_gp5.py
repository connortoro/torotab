"""Write a single-voice, standard-tuning GP5 and absolute video anchors."""
import argparse
import json
from pathlib import Path

import guitarpro as gp
from guitarpro import models as m


def duration(beats):
    for denominator in (1, 2, 4, 8, 16, 32, 64):
        for dotted in (False, True):
            if beats == (6 if dotted else 4) / denominator:
                return m.Duration(value=denominator, isDotted=dotted)
    raise ValueError(f"Unsupported duration in quarter notes: {beats}")


def export(score, out):
    video = score["videoId"]
    url = (f"https://www.instagram.com/reel/{video[10:]}/" if video.startswith("instagram:")
           else f"https://www.tiktok.com/player/v1/{video[7:]}" if video.startswith("tiktok:")
           else f"https://www.youtube.com/watch?v={video}")
    song = m.Song(title=score["title"], artist=score["artist"], tempo=score["bpm"],
                  notice=[url])
    track = song.tracks[0]
    track.name = "Guitar"
    track.channel.instrument = score.get("program", 24)
    points = []
    pos = 0
    for index, events in enumerate(score["bars"]):
        if index:
            song.newMeasure()
        measure = track.measures[index]
        measure.header.number = index + 1
        measure.header.start = 960 * (1 + pos)
        voice = measure.voices[0]
        for length, seconds, notes in events:
            if length <= 0 or pos + length > (index + 1) * 4:
                raise ValueError(f"Bad length in bar {index + 1} at beat {pos}")
            if seconds is not None:
                points.append(dict(beat=pos, seconds=seconds))
            elif pos == 0 or notes:
                raise ValueError(f"Missing timestamp at beat {pos}")
            beat = m.Beat(voice, start=round(960 * (1 + pos)), duration=duration(length),
                          status=m.BeatStatus.normal if notes else m.BeatStatus.rest)
            used = set()
            for string, fret in notes:
                if string not in range(1, 7) or fret not in range(0, 25) or string in used:
                    raise ValueError(f"Invalid fingering at beat {pos}: {notes}")
                used.add(string)
                beat.notes.append(m.Note(beat, string=string, value=fret, type=m.NoteType.normal))
            voice.beats.append(beat)
            pos += length
        if pos != (index + 1) * 4:
            raise ValueError(f"Incomplete bar {index + 1} ends at beat {pos}")
    if not points:
        raise ValueError("Empty score")
    points.append(dict(beat=pos, seconds=score["endSeconds"]))
    if points[0]["seconds"] < 0 or any(a["seconds"] >= b["seconds"] for a, b in zip(points, points[1:])):
        raise ValueError("Expected increasing absolute video timestamps")
    sync = json.dumps(dict(videoId=score["videoId"], points=points), indent=2, allow_nan=False)
    gp.write(song, str(out) + ".gp5", version=(5, 1, 0))
    Path(str(out) + ".json").write_text(sync + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("score", type=Path)
    parser.add_argument("output_prefix", type=Path)
    args = parser.parse_args()
    if args.score.resolve() == Path(str(args.output_prefix) + ".json").resolve():
        parser.error("Use a different output prefix to preserve the input score")
    export(json.loads(args.score.read_text(encoding="utf-8")), args.output_prefix)
