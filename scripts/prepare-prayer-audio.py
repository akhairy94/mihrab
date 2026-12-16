"""Build audio resources from the attributed source video and Piper model.

Usage: python scripts/prepare-prayer-audio.py PATH_TO_SOURCE_VIDEO PATH_TO_ONNX

Preferred adhan source (Public Domain): Archive item AzanbySheikhAliAhmedMullah
  https://archive.org/download/AzanbySheikhAliAhmedMullah/AzanBySheikhAliAhmedMullah_512kb.mp4

Requires imageio-ffmpeg and piper-tts; the model config sits next to the model.
"""

from pathlib import Path
import subprocess
import sys
import tempfile
import wave

from imageio_ffmpeg import get_ffmpeg_exe
from piper import PiperVoice

out = Path(__file__).resolve().parents[1] / "assets/prayer-sounds/raw"
out.mkdir(parents=True, exist_ok=True)
ffmpeg = [get_ffmpeg_exe(), "-hide_banner", "-loglevel", "error", "-y"]

subprocess.run([
    *ffmpeg, "-i", sys.argv[1], "-map", "0:a:0", "-map_metadata", "-1",
    "-ac", "1", "-ar", "44100", "-b:a", "96k", str(out / "mihrab_adhan.mp3"),
], check=True)

with tempfile.TemporaryDirectory() as work:
    spoken = Path(work) / "spoken.wav"
    with wave.open(str(spoken), "wb") as file:
        PiperVoice.load(sys.argv[2]).synthesize_wav("الاِسْتِعْدَادُ لِلصَّلَاةِ.", file)
    subprocess.run([
        *ffmpeg, "-i", str(spoken), "-af", "loudnorm=I=-18:LRA=7:TP=-2",
        "-ac", "1", "-ar", "44100", "-c:a", "pcm_s16le", str(out / "mihrab_preparation.wav"),
    ], check=True)
