---
**Proposed DEV Title:** BELLOWS: An Anglo concertina you pump with your breathing (inhale draws one note, exhale presses another)
**Proposed Tags:** `devchallenge`, `presagechallenge`, `webaudio`, `accessibility`
---

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

**BELLOWS** turns a laptop webcam into a physically modeled **Anglo-style free-reed breath concertina** using `@smartspectra/node-sdk@3.5.0` and zero-dependency Web Audio synthesis.

Unlike single-note breath sliders that only sweep filter cutoff, a real Anglo concertina is **bisonoric**: each brass button plays **two different pitches** depending on whether air is **drawn** (inhale) or **pressed** (exhale). Lower diaphragmatic breathing blends in an optional **Open Dyad** harmony reed and warms the mahogany body formant:

| Reed Column | Gaze / Key | Inhale (`DRAW`) | Exhale (`PRESS`) |
| --- | --- | --- | --- |
| **I · Harbour** | Left glance / `1` | `D4` + `F#4` (`293.66 Hz`) | `A3` + `E4` (`220.00 Hz`) |
| **II · Keel** | Left-center / `2` | `E4` + `G4` (`329.63 Hz`) | `B3` + `D4` (`246.94 Hz`) |
| **III · Mast** | Center / `3` | `G4` + `B4` (`392.00 Hz`) | `D4` + `F#4` (`293.66 Hz`) |
| **IV · Lantern** | Right-center / `4` | `A4` + `C5` (`440.00 Hz`) | `F#4` + `A4` (`369.99 Hz`) |
| **V · Skylark** | Right glance / `5` | `B4` + `D5` (`493.88 Hz`) | `G4` + `B4` (`392.00 Hz`) |
| **Drone Valve** | Steady mouth vent / `1.1s` long-blink / `Space` | `D3 + A3` fifth drone | `D3 + A3` fifth drone |

![SmartSpectra 30 Hz breath and face streams drive a bisonoric Anglo concertina locally](https://raw.githubusercontent.com/emarc99/bellows/main/docs/visuals/01_bellows_signal_pipeline.png)
*Sources: `bridge/bellows-processor.mjs`, `bridge/server.mjs`, `web/src/audio/concertina-synth.ts`.*

## Demo

- **Hosted Browser Preview (Practice Bench + Replay of Real 90s Windows Sitting):** [web-one-liard-72.vercel.app](https://web-one-liard-72.vercel.app) — runs zero-camera Practice Bench and replays 349 keyframes compiled from a real 90-second Windows SmartSpectra sitting (`t = 210..300 s`, `89.8 s` duration). Live webcam sensing runs locally via `npm start` because `@smartspectra/node-sdk` is a native desktop binary.
- **Live Webcam Audio Demo Video (~2:00):** `[TODO_BEFORE_PUBLISH: Record 2-minute YouTube take playing Harbor Lantern Air live with audio, mouth-vent drone, speech lock, and Esc camera stop]`

![BELLOWS consent gate in Deep Atlantic Luthier Chamber theme](https://raw.githubusercontent.com/emarc99/bellows/main/docs/screenshots/01-bellows-consent-gate.png)

In **Replay real sitting** (`Harbor Lantern Air`), 349 keyframes from `live-sitting-v1.jsonl` drive the ten leather pleats, live gaze alignment needle, chest vs. diaphragm resonance balance, mouth-vent drone, talking locks, and the time-aligned perforated breath roll:

![BELLOWS replaying a real 90-second Windows SmartSpectra sitting](https://raw.githubusercontent.com/emarc99/bellows/main/docs/screenshots/02-bellows-webcam-replay-concertina.png)

In **Practice bench** (`Lighthouse Waltz`), anyone can drag the pleats horizontally, play with keys `1–5`, `W`/`S`, and `Space`, or use 6 breaths/min auto-bellows, then export a music-only 16-bit PCM `.wav` or a `1600×920` archival scroll `.png`:

![BELLOWS practice bench with active breath wave and perforated roll](https://raw.githubusercontent.com/emarc99/bellows/main/docs/screenshots/03-bellows-practice-and-music-roll.png)

## Code

- **Repository:** [github.com/emarc99/bellows](https://github.com/emarc99/bellows) (MIT)

### Quickstart & Offline Reproducibility

```bash
cp .env.example .env      # Optional SMARTSPECTRA_API_KEY (not needed for Practice/Replay)
npm install
npm --prefix web install
npm run check             # 28/28 unit tests + sample verification + Vite/TS build

# Zero-camera local bench:
node bridge/server.mjs --port 4299 --no-camera

# Reproduce real hardware sitting stats offline from committed scalar numbers (zero video/images):
node scripts/analyze-sitting.mjs data/live-sitting-v1-window-210-300.jsonl
node scripts/compile-sitting.mjs data/live-sitting-v1-window-210-300.jsonl --reprocess
```

| File | Responsibility |
| --- | --- |
| [`bridge/bellows-processor.mjs`](https://github.com/emarc99/bellows/blob/main/bridge/bellows-processor.mjs) | 4.0 s OLS detrending, `|v| > 80` spike filter, 220 ms RC air chamber, calibrated gaze/EAR/MAR, frozen-landmark guard, steady mouth-vent vs. talking separation |
| [`bridge/server.mjs`](https://github.com/emarc99/bellows/blob/main/bridge/server.mjs) | Local WebSocket + HTTP bridge (`127.0.0.1:4299`), Windows `CameraSelection.default`, `enableTelemetry: false`, `--no-camera`, `--record` raw scalar logging |
| [`bridge/bellows-processor.test.mjs`](https://github.com/emarc99/bellows/blob/main/bridge/bellows-processor.test.mjs) | 25 processor physics & calibration tests |
| [`scripts/compile-sitting.mjs`](https://github.com/emarc99/bellows/blob/main/scripts/compile-sitting.mjs) | Offline reprocessing + edge-preserving 30 Hz → 4 Hz keyframe compiler |
| [`scripts/analyze-sitting.mjs`](https://github.com/emarc99/bellows/blob/main/scripts/analyze-sitting.mjs) | Diagnostic summary for face-loss gaps, validation codes, column usage, EAR/MAR ranges, and talking collisions |
| [`data/live-sitting-v1-window-210-300.jsonl`](https://github.com/emarc99/bellows/blob/main/data/live-sitting-v1-window-210-300.jsonl) | 2,685 committed scalar rows from the real 90 s webcam sitting (zero video, zero images, zero full landmark arrays) |
| [`web/src/audio/concertina-synth.ts`](https://github.com/emarc99/bellows/blob/main/web/src/audio/concertina-synth.ts) | Paired steel-reed Web Audio synth (`+4.5` cents), Open Dyad toggle, `D3+A3` drone, `OfflineAudioContext` `.wav` export |
| [`web/src/components/PerforatedRoll.tsx`](https://github.com/emarc99/bellows/blob/main/web/src/components/PerforatedRoll.tsx) | Time-aligned perforated scroll (`x ≤ 220` history, approaching target bars, brass match rings) |
| [`web/src/utils/exportRoll.ts`](https://github.com/emarc99/bellows/blob/main/web/src/utils/exportRoll.ts) | `1600×920` archival blueprint & brass scroll PNG generator |

## How It Responds to Human Signals

1. **Dual respiratory traces without 20 s warmup lag:** Instead of waiting on `breathing.rate`, **BELLOWS** runs a rolling **4.0 s OLS linear detrender** on `breathing.upperTrace` (cancelling webcam auto-exposure ramp drift), filters tracker reset spikes (`|v| > 80`), and drives a viscous RC air chamber (`τ ≈ 220 ms`). Hysteresis (`±0.11` engage) separates **DRAW** from **PRESS** with quiet silence at turnaround. `lowerTrace` amplitude controls `diaphragmShare`, warming the `390 Hz` mahogany body formant.
2. **Scale-invariant 478-point landmark scalars:** `@smartspectra/node-sdk` emits raw frame pixels on Windows (`960×540`). Dividing iris/nose-yaw displacement by eye-corner and cheek spans yields a centered `gazeScalar` mapped across **5 reed columns** (`offsets [-0.070, -0.026, +0.026, +0.070]`, `COLUMN_HYSTERESIS = 0.008`). Inner-lip aperture (`13↔14 / 78↔308`) drives the **Mouth-Vent Drone**, and calibrated **long-blink holds (`≥ 0.85 s`, threshold `clamp(0.80 × EAR, 0.16, 0.295)`)** latch the `D3+A3` drone while ignoring involuntary quick blinks.
3. **3-second neutral calibration & ghost-face guard:** Clicking **Calibrate neutral (3s)** records resting `neutralGaze`, `baselineEar`, and `baselineMar` medians (ignoring blink outliers). When no face is seen for `900 ms`, stale chest samples stop coasting and reeds mute cleanly.

## What Broke on My Real Windows Webcam (7 Unplanted Bugs)

Capturing a **327.55 s real Windows webcam sitting** (`live-sitting-v1.jsonl`, `9,751` frames @ `29.77 Hz`; validation codes: `kOk=7,782`, `kTooDark=1,799`, `kExcessiveMotion=167`, `kFaceNotForward=3`) broke **7 real things** that passed synthetic unit tests:

### Two SDK bring-up failures

1. **`POST /v2/device_keys/rotate` SSL/TLS timeout:** On startup, SmartSpectra timed out rotating device keys, leaving remote EMD models (`expressions-inference`, `phasic-bp-inference`) failing with expired credentials while local respiratory/face models kept running.
2. **`MetricType.APNEA` crashed `instance.start()` (`kConfigurationFailed`, code 3):** Requesting `apnea` threw `"requested metrics are unavailable (the SDK does not produce them): apnea"`. Removing unsupported metrics and guarding `instance.start()` stopped the crash immediately.

### Five real-camera signal bugs (fixed and verified offline on the same recording)

| Bug found in `live-sitting-v1.jsonl` | Before fix | After fix (`neutralGaze 0.502`, `EAR 0.345`) |
| --- | ---: | ---: |
| Narrow gaze bands trapped players near center | `97` column transitions | **`279` transitions (`2.9×`)** |
| Visual `talking: true` blocked `271/281` `MAR ≥ 0.22` open-mouth frames | `0` mouth-vent frames | **`69` unlocked** (`open ≥ 380 ms, std < 0.14`) |
| SDK froze landmark coords near camera edge while `faceDetected` stayed `true` | `358` stuck frames | **`0` stuck** (detected & relaxed to neutral) |
| `lowerTrace` tracker resets spiked up to `916.36` | `49` raw spikes (`|v| > 80`) | **`0` passed** |
| Hardcoded `0.23` EAR cap missed baseline `EAR = 0.345` | `0` `blinkHold` latches | **`1` latch** (at `216.09 s`) |

![Offline reprocessing of a 327.5 s real webcam sitting fixed five hardware signal bugs](https://raw.githubusercontent.com/emarc99/bellows/main/docs/visuals/02_bellows_hardware_fixes_before_after.png)
*Sources: `recordings/live-sitting-v1.jsonl` (local, gitignored; 90 s scalar window committed at `data/live-sitting-v1-window-210-300.jsonl`), `bridge/bellows-processor.mjs`.*

## Prize Categories

Entering **Best Game or Interactive Experience** and **Best Accessibility or Wellbeing Use** (alongside Overall consideration):

- **Best Game or Interactive Experience:** A playable bisonoric folk instrument with guided phrase scrolls (*Resonance Tide*, *Harbor Lantern Air*, *Lighthouse Waltz*, *Open Luthier Bench*), horizontal pleat drag, Open Dyad vs. Solo Reed voicing, live **Phrase Match %**, and downloadable `.wav` / `.png` keepsakes.
- **Best Accessibility or Wellbeing Use:** Supports both zero-hand play (gaze + breath + steady mouth vent + long-blink latch) and hybrid play (`1–5` keys + camera breath), includes an **Invert polarity** toggle, opens gently on 6 BrPM phrasing without harsh failure states, and includes a full zero-camera Practice Bench and real-sitting Replay.

## Consent and Data Handling

- **Camera OFF on launch:** Nothing initializes `SmartSpectraSDK` until the user ticks consent and clicks **Connect live camera**. Pressing **`Esc`** stops capture at once.
- **No video saved or uploaded:** Live frames capture at `960×540` locally in native memory and drop immediately. Optional live preview draws only a 36-point face oval polygon. Only compact numeric scalars entered `data/live-sitting-v1-window-210-300.jsonl` and `web/public/sample-bellows-sitting.json` (zero video, images, or full 478-landmark arrays).
- **Presage §7.4 & telemetry hygiene:** `enableTelemetry: false`, `sdk.requestInsight()` is never called, and `cardioMetrics` stays **OFF by default** (when opted in, readings `< 40%` confidence stay `null` and never affect sound). Per Presage §7.4, SmartSpectra still sends short derived numeric summaries (never raw video) to Presage during live capture.
- **Non-medical scope:** Built strictly for musical expression and calm breathing phrasing, never clinical monitoring or diagnosis.

## Limitations

- **Lighting sensitivity in real rooms:** `1,799` of `9,751` frames (`18.4%`) in `live-sitting-v1.jsonl` returned `kTooDark` during initial dim-room capture before lighting improved (`t = 210..300 s` had `93.3%` face detection and `0` ghost-face pauses).
- **Hosted preview is replay/practice only:** Live webcam capture requires running the local Node bridge (`npm start`) with a SmartSpectra API key because `@smartspectra/node-sdk` is native desktop software.
- **Single-camera test hardware:** Thresholds were tuned on one Windows x64 laptop webcam (`CameraSelection.default`, `USB\VID_13D3`); the 3-second neutral calibration handles different seating offsets and resting eye heights, though multi-subject validation has not been run yet.
- **Lineage note:** This is a clean Round Two project built from scratch after my Round One entry *AFTERIMAGE*; no Round One code, UI, or recordings are reused here.

*AI assistance disclosure: Antigravity helped write and test the code, run offline signal analysis, redesign the UI, and draft this write-up. Every metric and bug count comes directly from `live-sitting-v1.jsonl`, `data/live-sitting-v1-window-210-300.jsonl`, `web/public/sample-bellows-sitting.json`, and `npm run check` (`28/28` tests passing).*
