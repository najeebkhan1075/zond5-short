# Voice notes — Zond 5

- Voice: `avocado_v2:vdc_3756` (tts `--voice default`), speed 135, English.
- Text: `spoken_text.txt` — 219 words, 18 sentences.
- Raw: `voice_raw135.wav`; `voice.wav` 48 kHz mono, 64.283 s.
- Pace: 219 / 64.283 ≈ 3.41 words/s. Total frames at 30 fps: 1929.
- `words.json`/`sentences.json` from `make_words.py`: 18 sentences
  re-synthesised same voice/speed (sum 67.236 s), scaled 0.9561 to full
  duration; sentence starts reliable anchors, word boundaries estimates.
