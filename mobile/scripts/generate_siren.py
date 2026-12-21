#!/usr/bin/env python3
"""Generate a placeholder siren loop at assets/siren.mp3.

The tone is a simple two-tone wail (880 Hz <-> 660 Hz) with short fades, mono,
44.1 kHz, about 2.4 s. It loops seamlessly, so it works as a deterrent alarm.

Usage (from the mobile/ folder):
    python3 -m pip install lameenc
    python3 scripts/generate_siren.py

`lameenc` is only needed to build the MP3. The app itself does not need it.
To use a real royalty-free siren instead, replace assets/siren.mp3 with your
file (keep the same file name) and skip this script.
"""

from __future__ import annotations

import math
import struct
import sys
import wave
from array import array
from io import BytesIO
from pathlib import Path

SAMPLE_RATE = 44_100
TONE_A_HZ = 880.0
TONE_B_HZ = 660.0
TONE_SECONDS = 0.6
FADE_SECONDS = 0.02
AMPLITUDE = 0.85
BITRATE_KBPS = 128


def build_samples() -> array:
    samples = array("h")
    fade_len = int(SAMPLE_RATE * FADE_SECONDS)
    for freq in (TONE_A_HZ, TONE_B_HZ, TONE_A_HZ, TONE_B_HZ):
        tone_len = int(SAMPLE_RATE * TONE_SECONDS)
        for i in range(tone_len):
            # Short fade in/out on every tone avoids clicks at loop boundaries.
            if i < fade_len:
                env = i / fade_len
            elif i >= tone_len - fade_len:
                env = (tone_len - 1 - i) / fade_len
            else:
                env = 1.0
            # Mix the fundamental with a soft 2nd harmonic so it cuts through noise.
            value = math.sin(2 * math.pi * freq * i / SAMPLE_RATE)
            value += 0.25 * math.sin(4 * math.pi * freq * i / SAMPLE_RATE)
            value *= AMPLITUDE * env / 1.25
            samples.append(int(max(-1.0, min(1.0, value)) * 32767))
    return samples


def to_wav_bytes(samples: array) -> bytes:
    buffer = BytesIO()
    with wave.open(buffer, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SAMPLE_RATE)
        wav.writeframes(struct.pack(f"<{len(samples)}h", *samples))
    return buffer.getvalue()


def encode_mp3(wav_bytes: bytes) -> bytes:
    try:
        import lameenc  # type: ignore[import-not-found]
    except ImportError:
        sys.exit(
            "lameenc is not installed. Run: python3 -m pip install lameenc\n"
            "Or drop your own royalty-free siren at assets/siren.mp3."
        )
    encoder = lameenc.Encoder()
    encoder.set_bit_rate(BITRATE_KBPS)
    encoder.set_in_sample_rate(SAMPLE_RATE)
    encoder.set_channels(1)
    encoder.set_quality(2)
    mp3 = encoder.encode(wav_bytes)
    mp3 += encoder.flush()
    return bytes(mp3)


def main() -> None:
    target = Path(__file__).resolve().parent.parent / "assets" / "siren.mp3"
    samples = build_samples()
    mp3 = encode_mp3(to_wav_bytes(samples))
    if len(mp3) < 1000:
        sys.exit("MP3 encoding produced too little data; check lameenc.")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(mp3)
    print(f"Wrote {target} ({len(mp3):,} bytes, {len(samples) / SAMPLE_RATE:.2f}s loop)")


if __name__ == "__main__":
    main()
