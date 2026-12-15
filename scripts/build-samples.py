"""Rebuild public/guitar from CC0 recordings and alphaTab's GM bank.
Run from repo root with numpy, soundfile, tinysoundfont and imageio-ffmpeg.
An optional argument points to a directory for caching the source audio.
"""
import base64
import json
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import quote

import imageio_ffmpeg
import numpy as np
import soundfile
import tinysoundfont

destination = Path("public/guitar")
temp = tempfile.TemporaryDirectory()
cache = Path(sys.argv[1] if len(sys.argv) > 1 else temp.name)
cache.mkdir(exist_ok=True, parents=True)
rate = 48000
meta = ("facebookincubator/Meta-open-sound/514c926efecdb3c7812bf00eedf8e5c8d61dd681/"
        "systems/instruments/meta-steel-guitar/ogg/")
freepats = ("freepats/electric-guitar-FSBS-clean/192cf0d9bf2c4ba6ead8e3524ba3f78818e4fe91/"
            "samples/bridge/")


def recording(kind, midi, take):
    pitch = "C C# D D# E F F# G G# A A# B".split()[midi % 12] + str(midi // 12 - 1)
    string = sum(midi >= p for p in [45, 50, 55, 59, 64])
    if kind == "electric":
        path = freepats + f"{pitch}_s{string + 1}_{take:02}.flac"
    else:
        name = ["LowE", "A", "D", "G", "B", "HighE"][string]
        path = meta + f"INSGuitarSteel_String{name}_Vel0{take+1}_{pitch.replace('#','s')}_01.ogg"
    file = cache / f"{kind}-{midi}-{take}{Path(path).suffix}"
    if not file.exists():
        subprocess.run(["curl", "-fsSL", "--retry", "3",
                        "https://raw.githubusercontent.com/" + quote(path), "-o", file], check=True)
    x, hz = soundfile.read(file)
    assert hz == rate
    if x.ndim == 2:
        x = x.mean(axis=1)
    # Tune to the sustained fundamental after the initial pick transient.
    target = 440 * 2 ** ((midi - 69) / 12)
    z = x[rate//10:rate*65//100]
    spectrum = abs(np.fft.rfft(z * np.hanning(len(z)), rate * 5))
    lo, hi = int(target * 4.6), int(target * 5.4)
    actual = (lo + np.argmax(spectrum[lo:hi])) / 5
    assert abs(actual / target - 1) < .03
    start = max(0, np.argmax(abs(x) > .025 * max(abs(x[:rate]))) - 65)
    return encode(x[start:], 5.5, target / actual)


def encode(x, seconds, tuning=1):
    x = x[:int(rate * seconds)].copy()
    # Keep headroom for the attack. Match early energy between sample zones.
    rms = np.sqrt(np.mean(x[:rate//6] ** 2))
    assert rms > 0
    x *= min(.12 / rms, .92 / np.max(abs(x)))
    fade = min(len(x)//3, int(rate * seconds * .18))
    x[-fade:] *= np.linspace(1, 0, fade)
    x[:24] *= np.linspace(0, 1, 24)
    data = subprocess.check_output([
        imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-f", "f32le", "-ar",
        str(round(rate * tuning)), "-ac", "1", "-i", "-", "-ar", "32000",
        "-codec:a", "libmp3lame", "-q:a", "4", "-f", "mp3", "-"
    ], input=x.astype("<f4").tobytes())
    return base64.b64encode(data).decode()


def save(kind, samples):
    (destination / f"{kind}.json").write_text(json.dumps(samples, indent=1) + "\n")


for kind, keys in [
    ("acoustic", range(40, 85, 2)),
    ("electric", [36,40,41,45,48,50,52,55,59,61,64,67,71,72,74,77,80,82,85]),
]:
    with ThreadPoolExecutor(5) as pool:
        save(kind, dict(zip(keys, pool.map(lambda k: [recording(kind, k, t) for t in (1, 2)], keys))))

def riff_sample(path):
    base = "hartmamt/riffsmith/228b801ccc8b518d0a1fb53a8e63355a2fbd153f/public/samples/"
    file = cache / Path(path).name
    if not file.exists():
        subprocess.run(["curl", "-fsSL", "--retry", "3",
                        "https://raw.githubusercontent.com/" + base + path, "-o", file], check=True)
    if path.endswith(".mp3"):
        return base64.b64encode(file.read_bytes()).decode()
    x, hz = soundfile.read(file)
    return encode(x, .4, hz / rate)


save("dead", {m: [riff_sample(f"emily/m{i}{rr}.wav") for rr in ("", "_rr2", "_rr3")]
              for i, m in enumerate([40, 45, 50, 55, 60], 1)})
save("palm", {m: [riff_sample(f"gtechs/pm{m}_s{6-sum(m >= p for p in [45,50,55,59,64])}.mp3")]
              for m in [40,43,45,48,50,53,55,58,60,63,65,68,71,74,77,80,84]})
save("bass", {m: [riff_sample(f"bass/b{m}_f_rr{t}.mp3") for t in [1, 2]]
              for m in [23,26,29,33,36,40,43,47,50,53,57,60,62]})

# Render each GM voice in isolation, including the kit's individual one-shots.
for kind, program, keys in [
    ("drums", 0, range(35, 82)),
    ("timpani", 47, range(36, 61, 4)),
    ("strings", 48, range(36, 85, 4)),
    ("keys", 0, range(32, 89, 4)),
    ("wind", 73, range(48, 85, 4)),
]:
    bank = {}
    drums = kind == "drums"
    for key in keys:
        synth = tinysoundfont.Synth(samplerate=rate)
        sf = synth.sfload("node_modules/@coderline/alphatab/dist/soundfont/sonivox.sf2")
        synth.program_select(0, sf, 128 if drums else 0, program, drums)
        synth.noteon(0, key, 105)
        x = np.frombuffer(synth.generate(rate * 5), np.float32).reshape(-1, 2).mean(axis=1)
        length = (np.flatnonzero(abs(x) > .0001)[-1] + 1) / rate if drums else 5
        bank[key] = [encode(x, length)]
    save(kind, bank)
