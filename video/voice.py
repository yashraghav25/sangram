"""Voice video/script.md with Amazon Polly and write studio/src/voice.json.

One MP3 per sentence, so captions and scene timing come from real audio lengths.
    uvx --with boto3 --with mutagen python video/voice.py
"""

import json
import re
from pathlib import Path

import boto3
from mutagen.mp3 import MP3

HERE = Path(__file__).resolve().parent
OUT = HERE / "studio" / "public" / "voice"
# Generative voices are not offered in ap-south-1; only the script text leaves India.
polly = boto3.Session(profile_name="personal", region_name="us-east-1").client("polly")


def scenes(text: str):
    for block in re.split(r"^## ", text, flags=re.M)[1:]:
        title, _, body = block.partition("\n")
        sentences = re.findall(r"[^.?!।]+[.?!।]", " ".join(body.split()))
        yield re.sub(r"^\d+\.\s*", "", title.strip()), [s.strip() for s in sentences]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    result = []
    for si, (title, sentences) in enumerate(scenes((HERE / "script.md").read_text(encoding="utf-8"))):
        lines = []
        for li, sentence in enumerate(sentences):
            name = f"{si + 1:02d}-{li + 1:02d}.mp3"
            # Arjun reads romanized Hindi with English sounds, so Hindi lines are written in
            # Devanagari and voiced with his Hindi model.
            lang = "hi-IN" if re.search(r"[\u0900-\u097F]", sentence) else "en-IN"
            audio = polly.synthesize_speech(
                Engine="generative", VoiceId="Arjun", LanguageCode=lang, OutputFormat="mp3", Text=sentence
            )["AudioStream"].read()
            (OUT / name).write_bytes(audio)
            lines.append({"file": f"voice/{name}", "text": sentence, "seconds": round(MP3(OUT / name).info.length, 3)})
        result.append({"title": title, "lines": lines})
        print(title, round(sum(line["seconds"] for line in lines), 1), "s")
    (HERE / "studio" / "src" / "voice.json").write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print("total", round(sum(line["seconds"] for s in result for line in s["lines"]), 1), "s")


if __name__ == "__main__":
    main()
