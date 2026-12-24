# BELLOWS — Bisonoric Breath-Driven Anglo Concertina

**BELLOWS** turns an ordinary laptop webcam into a physically modeled **10-pleat Anglo-style free-reed concertina** powered by **`@smartspectra/node-sdk@3.5.0`** and Web Audio synthesis. Every inhale **draws** one pitch (`D4`, `E4`, `G4`, `A4`, `B4` + Open Dyad thirds), every exhale **presses** its bisonoric partner (`A3`, `B3`, `D4`, `F#4`, `G4`), coarse gaze or keys `1–5` pick the reed column, and a steady mouth vent or calibrated long-blink latch toggles the `D3+A3` fifth drone — with zero raw video saved or uploaded.

- **Hosted Preview (Practice Bench + Real 90s Replay):** [web-one-liard-72.vercel.app](https://web-one-liard-72.vercel.app)

![BELLOWS replaying a real 90-second Windows SmartSpectra sitting](docs/screenshots/02-bellows-webcam-replay-concertina.png)

## Architecture

![SmartSpectra 30 Hz breath and face streams drive a bisonoric Anglo concertina locally](docs/visuals/01_bellows_signal_pipeline.png)

- **Signal Processor ([`bridge/bellows-processor.mjs`](bridge/bellows-processor.mjs))**: 4.0 s OLS linear detrending on `upperTrace`, `|v| > 80` spike filtering on `lowerTrace` (rejects tracker resets peaking at `916.36`), 220 ms RC air chamber, 3-second neutral calibration (`neutralGaze`, `baselineEar`, `baselineMar`), frozen camera-edge landmark guard, steady mouth-vent vs. oscillating speech separation (`open ≥ 380 ms, std < 0.14`), and calibrated `0.85 s` long-blink latch (`clamp(0.80 × EAR, 0.16, 0.295)`).
- **Local Bridge ([`bridge/server.mjs`](bridge/server.mjs))**: Serves `http://127.0.0.1:4299`, enforces Windows `CameraSelection.default` at `960×540 @ 30fps`, removes unsupported `MetricType.APNEA`, sets `enableTelemetry: false`, keeps `cardioMetrics` off by default, and supports `--no-camera` or `--record <file.jsonl>`.
- **Deep Atlantic Luthier Chamber UI (`web/src/`)**: Built with React 19, Vite, Tailwind v4, `Fraunces` + `Plus Jakarta Sans` (`tabular-nums`), horizontal pleat drag, time-aligned perforated breath roll, and `1600×920` archival blueprint PNG + 16-bit PCM `.wav` exports.

## Real Hardware Findings (`live-sitting-v1.jsonl`, 327.55 s @ 29.77 Hz)

![Offline reprocessing of a 327.5 s real webcam sitting fixed five hardware signal bugs](docs/visuals/02_bellows_hardware_fixes_before_after.png)

- Gaze column transitions: `97 → 279` (`2.9×` range)
- Mouth-vent drone frames unlocked from visual-talking collision (`271/281` collided): `0 → 69`
- Frozen camera-edge landmark frames detected and relaxed: `358 stuck → 0 stuck`
- `lowerTrace` reset spikes (`|v| > 80`, max `916.36`) rejected: `49 raw → 0 passed`
- Calibrated long-blink drone latches (`baselineEar 0.345`): `0 → 1` (`216.09 s`)

## Quickstart & Offline Verification

```bash
cp .env.example .env      # Optional SMARTSPECTRA_API_KEY (not required for Practice/Replay)
npm install
npm --prefix web install
npm run check             # 28/28 unit tests + 349-frame sample check + TypeScript/Vite build

# Zero-camera bench:
node bridge/server.mjs --port 4299 --no-camera

# Reproduce real 90 s webcam sitting stats offline (compact numeric scalars only):
node scripts/analyze-sitting.mjs data/live-sitting-v1-window-210-300.jsonl
node scripts/compile-sitting.mjs data/live-sitting-v1-window-210-300.jsonl --reprocess
```

## Privacy & Non-Medical Scope

- Camera stays **OFF** on launch; live sensing requires explicit consent and stops immediately on **`Esc`**.
- Raw video frames never leave native memory. Committed fixtures (`data/live-sitting-v1-window-210-300.jsonl`, `web/public/sample-bellows-sitting.json`) contain only numeric scalars.
- `enableTelemetry: false`, `requestInsight()` is never called, `cardioMetrics` defaults OFF (hidden `< 40%` confidence), and per Presage §7.4 SmartSpectra sends only derived numeric summaries during live capture.
- Musical instrument and calm breath phrasing only, never clinical monitoring or diagnosis.

*MIT License. Built with Antigravity (AI coding assistant). All signal counts come directly from `live-sitting-v1.jsonl` and `npm run check`.*
