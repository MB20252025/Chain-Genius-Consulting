# Narration with Kokoro (Apache-2.0, runs offline on CPU): one WAV per scene, plus sentence timings for captions.
import json, re, os, soundfile as sf, numpy as np, sys
from kokoro_onnx import Kokoro
T = "/home/claude/video/tts/"  # the folder holding kokoro-v1.0.onnx and voices-v1.0.bin
k = Kokoro(T + "kokoro-v1.0.onnx", T + "voices-v1.0.bin")
VOICE, SPEED = "bf_emma", 0.98
FILM = sys.argv[1]; FD = f"films/{FILM}/"; os.makedirs(FD + "audio", exist_ok=True)
ONLY = set(sys.argv[2:])
out = json.load(open(FD + "audio/timing.json")) if ONLY and os.path.exists(FD + "audio/timing.json") else {}
for seg in json.load(open(FD + "narration.json")):
    if ONLY and seg["id"] not in ONLY: continue
    # sentence by sentence, so captions can follow the voice; short pauses between sentences
    spoken = [s for s in re.split(r'(?<=[.?!])\s+|(?<=:)(?<!Diagnostic:)\s+', seg["text"]) if s]
    shown = [s for s in re.split(r'(?<=[.?!])\s+|(?<=:)(?<!Diagnostic:)\s+', seg["caption"]) if s]
    assert len(spoken) == len(shown), seg["id"]
    parts, timing, t = [], [], 0.0
    for sp, sh in zip(spoken, shown):
        a, sr = k.create(sp, voice=VOICE, speed=SPEED, lang="en-gb")
        a = np.trim_zeros(np.where(np.abs(a) < 1e-4, 0, a)) if len(a) else a
        gap = 0.32 if sp.endswith((".", "?", "!")) else 0.18
        timing.append({"text": sh, "start": round(t, 3), "end": round(t + len(a) / sr, 3)})
        parts += [a, np.zeros(int(sr * gap), dtype=a.dtype)]; t += len(a) / sr + gap
    audio = np.concatenate(parts)
    sf.write(f"{FD}audio/{seg['id']}.wav", audio, sr)
    out[seg["id"]] = {"duration": round(len(audio) / sr, 3), "sentences": timing}
    print(seg["id"], out[seg["id"]]["duration"], file=sys.stderr)
json.dump(out, open(FD + "audio/timing.json", "w"), indent=1)
