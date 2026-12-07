# Zond 5 Tortoises Around the Moon — build notes

Queue story #5 in ~/workspace/story-queue-2.md (user chose all 20 on
2026-12-06). Built for GitHub rendering. Blanket ALWAYS approval.
Full local render NOT run (by instruction). $0 spent. Other
projects/Drive untouched.

## Verified numbers
- Facts verified 2026-12-06 (Wikipedia Zond 5, Guinness, HowStuffWorks):
  launched 14 Sep 1968 21:42 UTC (15 Sep local) from Baikonur, Proton;
  Soyuz 7K-L1 precursor flown uncrewed; two Russian tortoises
  (0.34–0.4 kg) + flies/worms/seeds/plants/algae/bacteria, first
  terrestrial organisms to Moon vicinity and back, tortoises first
  animals/vertebrates to circle Moon; secured ~12 days pre-launch
  without food; looped far side 18 Sep, closest 1,950 km (no orbit);
  guidance failure, splashed Indian Ocean 21 Sep instead of Kazakhstan,
  recovered by Borovichy/Vasiliy Golovnin; alive, active, hungry,
  ~10% weight lost; Apollo 8 humans ~3 months later.
- Script: 219 words, 18 sentences (SCRIPT.md facts+sources).
- Voice avocado_v2:vdc_3756 speed 135, 64.283 s, 3.41 words/s,
  words.json 219 words (scale 0.9561).
- Frames: 1929 at 30 fps, composition Zond5Short, 1440×2560 2K.
- Shots 10: 1 hook capsule+tortoises+Moon golden 0-168 | 2 scientists
  pack capsule + Proton 168-466 | 3 perfect passengers/no lunch
  466-750 | 4 Proton launch 750-875 | 5 loop far side Moon 875-1028 |
  6 luckily/unluckily guidance 1028-1204 | 7 ball-around-bowl analogy
  golden 1204-1381 | 8 parachute splash Indian Ocean 1381-1520 |
  9 recovered, lettuce, hungry 1520-1739 | 10 Apollo callback golden
  tortoises+Moon 1739-1929. Flash 168.
- Audio mix.wav exact 64.283 s, -14.01 LUFS, TP -1.2 dBTP, LRA 2.4,
  music +3 / SFX -6, margins 9.4–12.0 dB. Stems + cues.md.
- tsc --noEmit clean. Look values unchanged.
- Stills: 10 shots inspected (out/stills/), fix rounds: moon/earth
  unlit pale (was purple in golden), towels+pond hidden, capsule hidden
  during launch, Moon arc tightened, bowl moved off pond + camera
  pulled back, scientists closer, recovery capsule/tortoises/lettuce
  repositioned, shot-3 tortoises smaller/wider. Final reads clearly.

## Render path (GitHub)
- Repo https://github.com/najeebkhan1075/zond5-short (public), pushed
  except .github/workflows.
- Workflow ~/workspace/zond5-workflow-render.yml: 20 ranges frames
  0–1928 (9×97 + 11×96), frames-XX backups before encode, image2
  -framerate 30 before -i, per-range count check, numpy+pillow QA,
  artifact zond5-final, no -shortest.
- Parent: add workflow via web UI, trigger, watchman, verify exactly
  1929 frames, numbered delivery + Drive "3D 2k shorts" upload +
  title/hashtags, next queue story on GitHub.
- 5-frame 2K test PASS (out/test-2k/): frames 60/600/950/1450/1850
  each exactly 1440×2560, non-blank, visually verified (29–113 s/frame
  local shared VM).
