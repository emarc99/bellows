# BELLOWS — Bisonoric Breath-Driven Anglo Concertina & Luthier Bench

**BELLOWS** turns an ordinary laptop webcam into a physically modeled **10-pleat Anglo-style free-reed concertina** powered by **`@smartspectra/node-sdk@3.5.0`** and Web Audio synthesis. Every inhale **draws** an open folk reed (`D4`, `E4`, `G4`, `A4`, `B4` + Open Dyad thirds), every exhale **presses** its bisonoric partner (`A3`, `B3`, `D4`, `F#4`, `G4`), coarse gaze or keyboard keys choose the brass reed column, and an open mouth vent or intentional `1.1s` long-blink latch engages the warm `D3+A3` Fifth Drone coupler—with zero raw video saved or uploaded.

---

## Core Architecture

- **Air-Chamber Signal Processor ([`bridge/bellows-processor.mjs`](bridge/bellows-processor.mjs))**:
  - **Dual Respiratory Channels (`breathing.upperTrace` + `breathing.lowerTrace`)**: 4.0s rolling Ordinary Least Squares (OLS) linear detrending eliminates Windows MediaFoundation auto-exposure ramp drift while keeping respiratory curvature intact (`18/18` automated physics & compiler tests passing).
  - **Bisonoric Hysteresis & Viscous Chamber (`τ ≈ 220 ms`)**: Computes velocity pressure `P(t) ∈ [-1..+1]` from detrended chest excursion scaled dynamically by each player's 5th–95th percentile range, gating cleanly between **`draw`** (`≥ +0.11`), **`turnaround`** silence, and **`press`** (`≤ -0.11`). Diaphragmatic `lowerTrace` amplitude modulates mahogany body warmth (`diaphragmShare`).
  - **Hands-Free Accessibility Controls**: Scale-invariant normalized eye/head `gazeScalar` selects the 5 brass reed columns (`I–V`) with `0.022` hysteresis. **Mouth-Aperture Ratio (`13↔14 / 78↔308 ≥ 0.22`)** acts as a momentary mouth vent and intentional **`1.1 s` long-blink hold (`blinkHold`)** latches the `D3+A3` Fifth Drone—deliberately ignoring involuntary `15–20/min` quick reading blinks so note sight-reading never flickers audio accidentally.
  - **Speech-Artifact Valve Lock (`face.talking`)**: Locks new air-pressure surges and blocks mouth-coupler misfires whenever the player talks (`≥ 5` consecutive frames, `900 ms` hold).
- **Local Node Bridge ([`bridge/server.mjs`](bridge/server.mjs))**:
  - Runs on `http://127.0.0.1:4299`, enforces Windows `CameraSelection.default` at `960×540 @ 30fps`, skips blocking `checkDeviceReadiness()` stalls, sets `enableTelemetry: false`, keeps `cardioMetrics` **OFF by default**, and supports `--no-camera` for instant zero-credit practice/replay or `--record <file.jsonl>` to record live sessions for [`scripts/compile-sitting.mjs`](scripts/compile-sitting.mjs).
- **Open-Dyad Musette Audio & Time-Aligned Roll ([`web/src/audio/concertina-synth.ts`](web/src/audio/concertina-synth.ts), [`web/src/components/PerforatedRoll.tsx`](web/src/components/PerforatedRoll.tsx), [`web/src/utils/exportRoll.ts`](web/src/utils/exportRoll.ts))**:
  - Zero-dependency Web Audio paired steel-reed synth (`+4.5` cents folk beating, toggleable **Open Dyad (Folk)** harmony reed voice, `4 ms` valve transitions, `390 Hz` mahogany formant, subtle air-rush wind, `12 ms` felt button click), offline **16-bit PCM `.wav` renderer**, horizontal **pointer-drag bellows pleats** in Practice Bench, real-time **Phrase Match %** scoring against future vellum target bars scrolling toward the brass strike bar (`x = 220`), and **`1600×920` archival Perforated Music Roll `.png` exporter**.

---

## Consent & Privacy Defaults

1. **Camera OFF on Launch:** Nothing initializes `SmartSpectraSDK` until the user reads the disclosure, ticks camera consent, and clicks **Connect Live Camera**.
2. **Practice & Replay Built In:** **Practice Bench** (`1–5` keys, horizontal pleat drag, `W`/`S` bellows, or `6 BrPM` Auto-Breathe) and **Replay Sitting** ([`web/public/sample-bellows-sitting.json`](web/public/sample-bellows-sitting.json), `230` `BellowsProcessor` calibration keyframes spanning all 5 columns, dynamic `diaphragmShare` `22%–69%`, `42` mouth-vent frames, `17` speech-lock frames, and `162` confident opt-in pulse frames) never open the camera or consume SDK credits.
3. **Presage §7.4 Transparency:** `enableTelemetry: false`, `requestInsight()` is never called, `cardioMetrics` stays OFF by default (and hides any pulse reading `< 40%` confidence as `null`), and exported `.wav` / `.png` files contain zero face images or biometrics.
4. **Non-Medical Tool:** Built strictly for musical expression and calm breathing phrasing—never clinical measurement or diagnosis.

---

## Setup & Verification

```bash
cp .env.example .env
# Add SMARTSPECTRA_API_KEY=your_presage_api_key (optional for Practice & Replay modes)

npm install
npm --prefix web install
npm run check     # Runs 18 unit tests, validates calibration sitting, builds web UI
npm start         # Serves BELLOWS on http://127.0.0.1:4299
# Zero-camera launch:
node bridge/server.mjs --port 4299 --no-camera
# Record & compile a live 60s webcam sitting into Replay mode:
node bridge/server.mjs --port 4299 --record recordings/live-sitting.jsonl
node scripts/compile-sitting.mjs recordings/live-sitting.jsonl
```
