---
**Proposed DEV Title:** BELLOWS: Breathing Life Into a Bisonoric Anglo Concertina with Presage SmartSpectra
**Proposed Tags:** `devchallenge`, `presagechallenge`, `webaudio`, `accessibility`
---

*This is a submission for the [Presage SmartSpectra SDK Challenge: Round Two](https://dev.to/challenges/presage-2026-12-09)*

## What I Built

**BELLOWS** is a consent-first, physically modeled **Anglo-style free-reed breath concertina** and hands-free folk phrase instrument built around the Presage SmartSpectra SDK (`@smartspectra/node-sdk@3.5.0`), Web Audio synthesis, and a maritime luthier bench interface.

Unlike single-note breath sliders that simply modulate brightness, a real Anglo concertina is **bisonoric**—each brass button produces **two different pitches** depending on whether air is **drawn** (inhale) or **pressed** (exhale), with an optional **Open Dyad** harmony reed voice blended gently by diaphragmatic depth:

| Reed Column | Landmark / Key | Inhale (`DRAW`) | Exhale (`PRESS`) |
| --- | --- | --- | --- |
| **I · Harbour** | Left Glance / `1` | `D4` + `F#4` (`293.66 Hz`) | `A3` + `E4` (`220.00 Hz`) |
| **II · Keel** | Left-Center / `2` | `E4` + `G4` (`329.63 Hz`) | `B3` + `D4` (`246.94 Hz`) |
| **III · Mast** | Center Gaze / `3` | `G4` + `B4` (`392.00 Hz`) | `D4` + `F#4` (`293.66 Hz`) |
| **IV · Lantern** | Right-Center / `4` | `A4` + `C5` (`440.00 Hz`) | `F#4` + `A4` (`369.99 Hz`) |
| **V · Skylark** | Right Glance / `5` | `B4` + `D5` (`493.88 Hz`) | `G4` + `B4` (`392.00 Hz`) |
| **Drone Valve** | Mouth Vent (`MAR ≥ 0.22`) · `1.1s` Long-Blink · `Space` | `D3 + A3` Fifth Drone | `D3 + A3` Fifth Drone |

```mermaid
flowchart LR
  Cam["Webcam / Practice (Drag & Keys) / Calibration Replay"] --> Gate["Consent Gate (Camera OFF on Launch · cardio OFF)"]
  Gate --> SDK["SmartSpectra Bridge (CameraSelection.default · 960x540)"]
  SDK --> Phys["BellowsProcessor: 4s OLS Detrend + Viscous RC + Hysteresis + Talk Lock"]
  Phys --> Audio["Open-Dyad Musette Web Audio Synth + 16-bit WAV Renderer"]
  Phys --> UI["10-Pleat Draggable Concertina + Time-Aligned Scroll + 1600x920 PNG Export"]
```

## Demo

- **Demo Video:** `[TODO_BEFORE_PUBLISH: Record 2-minute YouTube demo showing live camera concertina play via "node bridge/server.mjs --port 4299 --record recordings/live-sitting.jsonl" + Practice/Replay modes]`

![BELLOWS Consent and Calibration Gate](C:/Users/LENOVO/.gemini/antigravity/brain/2db5a2c5-d2c8-4400-8719-cf1662e69be6/01-bellows-consent-gate.png)

Streaming the **230-keyframe `BellowsProcessor` calibration bench sitting** (`Harbor Lantern Air`) across all 5 gaze reed columns shows dynamic `Diaphragm Deep (%)` resonance shifts, mouth-vent `Drone Valve ON`, live opt-in pulse gating (`73.5 BPM`), time-aligned perforations trailing left of the brass strike bar (`x ≤ 220`), and real-time `Phrase Match %` tracking:

![BELLOWS Calibration Sitting Replay and Time-Aligned Music Roll](C:/Users/LENOVO/.gemini/antigravity/brain/2db5a2c5-d2c8-4400-8719-cf1662e69be6/02-bellows-webcam-replay-concertina.png)

In **Practice Bench** (`Lighthouse Keeper's Waltz`), players can pull/push the 10 leather pleats directly with pointer-drag, keyboard keys (`1–5`, `W`/`S`, `Space`), or `6 BrPM` auto-bellows—and export a music-only 16-bit PCM `.wav` or a **`1600×920` Archival Perforated Concertina Scroll PNG** highlighting matched target notes in brass rings:

![BELLOWS Practice Bench and Archival Music Scroll Export](C:/Users/LENOVO/.gemini/antigravity/brain/2db5a2c5-d2c8-4400-8719-cf1662e69be6/03-bellows-practice-and-music-roll.png)

## Code

- **Repository:** `[TODO_BEFORE_PUBLISH: Add public GitHub repository URL once pushed]` (MIT licensed)

```bash
cp .env.example .env      # Optional SMARTSPECTRA_API_KEY (not needed for Practice/Replay)
npm install && npm --prefix web install
npm run check             # 18 unit tests + sample verification + TypeScript/Vite build
node bridge/server.mjs --port 4299 --no-camera   # Zero-camera Practice/Replay bench
# Record & compile a live 60s Windows webcam sitting:
node bridge/server.mjs --port 4299 --record recordings/live-sitting.jsonl
node scripts/compile-sitting.mjs recordings/live-sitting.jsonl
```

| File | Purpose |
| --- | --- |
| [`bridge/bellows-processor.mjs`](bridge/bellows-processor.mjs) | Pure JS respiratory detrending, air-chamber RC physics, 5-column gaze hysteresis, mouth aperture & long-blink gating, speech lock |
| [`bridge/bellows-processor.test.mjs`](bridge/bellows-processor.test.mjs) | 17 automated physics tests verifying drift removal, polarity flip, `42 ms` blink race guard, and `< 40%` pulse suppression |
| [`scripts/compile-sitting.mjs`](scripts/compile-sitting.mjs) | Edge-preserving 30 Hz → 4 Hz keyframe compiler for live `--record` captures (+ [`compile-sitting.test.mjs`](scripts/compile-sitting.test.mjs)) |
| [`bridge/server.mjs`](bridge/server.mjs) | Local WebSocket + HTTP bridge with Windows camera safe-defaults and opt-in cardio toggle |
| [`web/src/audio/concertina-synth.ts`](web/src/audio/concertina-synth.ts) | Real-time Open-Dyad musette paired-reed Web Audio synth (`4 ms` valve switching) + `OfflineAudioContext` `.wav` exporter |
| [`web/src/components/PerforatedRoll.tsx`](web/src/components/PerforatedRoll.tsx) | Time-aligned vellum scroll (`x ≤ 220` left-trailing history, approaching targets, and `Phrase Match %` rings) |
| [`web/src/utils/exportRoll.ts`](web/src/utils/exportRoll.ts) | `1600×920` Canvas generator for archival Perforated Music Roll PNG keepsakes |

## How It Responds to Human Signals

1. **Dual Respiratory Channels (`breathing.upperTrace` & `breathing.lowerTrace`) Without 20s Warmup Stalls:**
   Because `breathing.rate` takes ~20 seconds to stabilize on startup, **BELLOWS** runs a rolling **4.0s Ordinary Least Squares (OLS) linear detrender** directly on the 30 Hz displacement trace (`upperTrace`)—removing Windows MediaFoundation auto-exposure ramp drift—and computes normalized velocity pressure smoothed through an RC viscous chamber (`τ ≈ 220 ms`). Hysteresis gates (`±0.11` engage, `±0.07` hold) turn gentle inhales into **DRAW** reeds and exhales into **PRESS** reeds, with silence at the turnaround and quiet hold (`breathing.apnea`) keeping a warm fade. When `lowerTrace` is available, `diaphragmShare` boosts the `390 Hz` mahogany body formant and Open-Dyad harmony warmth.
2. **Scale-Invariant 478-Point Face Landmarks (`face.landmarks`) & Ergonomic Drone Gating:**
   `@smartspectra/node-sdk` emits raw frame pixels on Windows (`960×540`) rather than normalized `[0..1]` coords. Dividing iris center & nose-yaw displacement by eye-corner and cheek spans maps `gazeScalar` cleanly across **5 brass reed columns (`I–V`)** with `0.022` hysteresis; dividing inner-lip vertical opening (`13↔14`) by mouth corner width (`78↔308`) drives a hands-free **Mouth-Vent Drone Coupler (`MAR ≥ 0.22`)**, while intentional **`1.1 s` long-blink holds (`blinkHold`)** latch the `D3+A3` Fifth Drone. Involuntary `15–20/min` quick blinks (`blinkPulse`) are intentionally **not** wired to toggle audio so reading the music roll never causes accidental drone flicker.
3. **`face.talking` Speech-Artifact Lock & Windows Capture Safe-Defaults:**
   Speech throws off chest-displacement respiratory curves, so **BELLOWS** requires `5` consecutive `talking: true` frames (`900 ms` hold) and immediately locks `bellowsPressure = 0` (`VALVE LOCKED (SPEAKING)`), preventing conversational speech from blasting unintended reed notes. On Windows x64 (`USB\VID_13D3`), the bridge always uses `CameraSelection.default` at `960×540 @ 30fps` (avoiding `CameraSelection.front`'s `kInputUnavailable` failure) and skips `sdk.checkDeviceReadiness()`'s 30-second teardown stall.

## Prize Categories

Entering **Best Game or Interactive Experience** AND **Best Accessibility or Wellbeing Use** (in addition to Overall consideration):

- **Best Game or Interactive Experience:** Plays like a tactile physical folk instrument—guiding players through *Harbor Lantern Air* and *Lighthouse Keeper's Waltz* on a time-aligned vellum music-box ribbon with real **Phrase Match %** feedback, **Open Dyad (Folk)** vs **Solo Steel Reed** stops, pointer-draggable bellows pleats, felt button clicks, and downloadable `.wav` / `.png` keepsakes.
- **Best Accessibility or Wellbeing Use:** Supports **both** zero-hand musical play (**Hands-Free Gaze + Mouth Vent + `1.1s` Long-Blink Latch + Breath**) and hybrid play (**Keyboard `1–5` + Camera Breath**, ref-synchronized safely inside the live WebSocket stream), includes an `Invert Polarity` switch, opens gently on **Resonance Tide (`4s Draw · 6s Press`, 6 breaths/min)** without harsh failure penalties, and provides a full zero-camera **Practice Bench** + **Replay Sitting**.

## Consent and Data Handling

- **Explicit Consent Before Camera Access:** On load, **BELLOWS** opens at the Consent Gate with camera OFF (`Source: GATE`). Nothing constructs `SmartSpectraSDK` until the user ticks the consent box and clicks **Connect Live Camera**; **Practice Bench** and **Replay Sitting** never touch the camera.
- **Video Never Saved or Uploaded:** Frames capture locally at `960×540` in native memory and drop immediately after metric extraction; the optional live preview renders only a normalized **36-point face oval silhouette**—never pixels or video.
- **In-Memory Envelopes & Clean Exports:** Performance samples stay in browser memory for the current session only. **Export Audio (`.wav`)** synthesizes pure music audio, and **Preview Scroll (`.png`)** renders only note punches and breath curve—no images, identity, or audio recordings.
- **SDK Telemetry, Presage §7.4 & API Key Hygiene:** `enableTelemetry: false`, `sdk.requestInsight()` is never called, and `cardioMetrics` is **OFF by default** (and suppressed below `40%` confidence when opted in). When live camera sensing runs, `SMARTSPECTRA_API_KEY` stays in a local gitignored `.env` and SmartSpectra connects over TLS for API key / credit validation and automatic §7.4 derived numeric summaries (never raw video).
- **Non-Medical Disclaimer:** **BELLOWS** is solely an interactive musical instrument and calming breath-phrasing experience—not a medical device, vital monitor, diagnostic tool, or clinical wellness verdict.
