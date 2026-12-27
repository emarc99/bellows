# BELLOWS: Bisonoric Breath-Driven Anglo Concertina & Stillness Etude

**BELLOWS** turns a laptop webcam into a physically modeled **10-pleat bisonoric Anglo concertina** powered by **`@smartspectra/node-sdk@3.5.0`** and Web Audio free-reed synthesis. Unlike an ambient synth where any chest motion sounds pleasant, an Anglo concertina is **bisonoric**: inhaling (**Draw**) and exhaling (**Press**) on the **same button** sound **different reeds** (`D4/E4/G4/A4/B4` vs `A3/B3/D4/F#4/G4`), and **holding your breath completely still** is the only way to play a silent rest without leaking a reed.

- **Live Webcam Demo Video (Windows 30 Hz + Audio):** [youtu.be/4795m_WojKc](https://youtu.be/4795m_WojKc)
- **No Camera / No API Key Hosted Duet & Bench:** [web-one-liard-72.vercel.app](https://web-one-liard-72.vercel.app) — click **Play duet challenge** to finger keys `1–5` against 25 real recorded Windows SmartSpectra breath phrases (`27%` hands-off baseline vs `100%` matched fingering).

![BELLOWS replaying a real 90-second Windows SmartSpectra sitting](docs/screenshots/02-bellows-webcam-replay-concertina.png)

## How it works

```mermaid
flowchart TD
    Cam["Windows Webcam · 960x540 @ 30 Hz (CameraSelection.default)"] -->|"Consent-gated local capture (Esc stops immediately)"| SDK["@smartspectra/node-sdk@3.5.0 (enableTelemetry: false, cardio off by default)"]
    SDK -->|"upperTrace · face landmarks · talking · validation"| Proc["Signal Physics · bridge/bellows-processor.mjs"]

    subgraph Physics["Stillness-Gated Bellows & Guardrails"]
        Proc --> Still{"140ms Freeze < 0.085 or 450ms Span < 0.46?"}
        Still -->|"Yes (breath-hold rest)"| Zero["0.00 Target -> 55ms Fast Valve Release"]
        Still -->|"No (active breath)"| Drift["Subtract 8.0s Exposure Drift -> 180ms Attack Chamber"]
        Proc --> Guards["Relative Pre-Dip Long-Blink Drone · Mouth-Open Drone · Edge-Freeze Guard"]
    end

    Zero --> Mode{"Column Control Mode"}
    Drift --> Mode
    Mode -->|"Zero-hand etude (default)"| AutoCol["Score Auto-Steps Button I..V · Breath Direction & Holds Scored"]
    Mode -->|"Keys 1 to 5 / Hosted Duet"| KeyCol["Single-Hand Keys 1..5 + Live or Recorded Breath"]
    Mode -->|"Gaze (lab)"| GazeCol["Experimental 5-Zone Calibrated Iris + Yaw Gaze"]

    AutoCol --> Synth["Web Audio Musette Free-Reed Synth + Perforated Roll (.png & 16-bit .wav)"]
    KeyCol --> Synth
    GazeCol --> Synth
```

## Real Hardware Benchmarks & Negative Controls (`npm run eval`)

Every number below is reproduced from committed numeric-only trace windows (`data/live-sitting-v2-breath-holds.jsonl`, `data/live-sitting-v1-window-210-300.jsonl`, `web/public/sample-bellows-sitting.json`) in CI with zero secrets (`node scripts/eval-bellows.mjs`):

### 1. Fixing the 94%–98% Breath-Hold Fake-Draw Bug (`live-sitting-v2`, 11,622 live frames)

Our first 4.0-second OLS detrending + adaptive `p95–p05` AGC processor had a severe physical flaw: holding your breath right after a falling exhale left the earlier exhale inside the 4s regression window, fitting a negative slope that invented fake upward **Draw** velocity while shrinking `p95–p05` amplified sensor noise. Gating raw motion on a `0.6 s` stillness window (`span < 0.62` or `|vel| < 0.72`) before subtracting an `8.0 s` slow exposure-drift estimate eliminated the leak while preserving full dynamic range:

| Real Webcam Window (`live-sitting-v2`) | Frames | Legacy 4s-OLS + AGC (`v1`) Silence | Legacy Reed Leak | Stillness-Gated + 8s Drift (`v2`) Silence | `v2` Pressure Range |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Breath-Hold 1** (`t = 173–178 s`) | 150 | `2.0%` | `98.0%` | **`100.0%` (`+98.0 pts`)** | `[0.00, 0.00]` |
| **Breath-Hold 2** (`t = 395–401 s`) | 180 | `6.1%` | `93.9%` | **`96.1%` (`+90.0 pts`)** | `[-0.20, 0.00]` |
| **Active Breathing** (`t = 180–190 s`) | 300 | — | — | `36.3%` (turnarounds) | **`[-0.99, +1.00]`** |
| **Post-Hold Recovery** (`t = 402–406 s`) | 120 | — | — | `35.0%` (turnarounds) | **`[-0.95, +0.91]`** |

### 2. Harbor Watch Etude & Duet Negative-Control Ablation (`data/eval-results.json`)

| Condition | Etude / Duet Score | Rest Silence | Wrong Reeds | Hold Leaks | What It Proves |
| --- | ---: | ---: | ---: | ---: | --- |
| **Intentional Bisonoric Phrasing** (30 s, 9 bars) | **`100%`** | **`100%`** | **`0`** | **`0`** | Inhale on Draw, exhale on Press, and stillness on Rest all register cleanly |
| **Inverted-Phase Negative Control** (half-cycle shift) | `19%` | `100%` | `375` | `0` | Reversing breath direction sounds the wrong bisonoric reed on every active bar |
| **Blind 6 BrPM Continuous Sine Control** | `52%` | `24%` | `35` | `68` | Continuous calm breathing without intentional stillness fails silent Rest bars |
| **Zero-Camera Duet (`Keys 1–5` vs Hands-Off Col III)** | **`100%` vs `27%`** | — | — | — | Active column fingering beats the hands-off baseline by `+73 pts` across 25 real breath phrases |

### 3. Additional Windows Hardware Fixes (`live-sitting-v1`, 327.55 s @ 29.77 Hz)

- **Empty-lung AC high-pass relaxation fix (`live-sitting-v6` -> verified live in `live-sitting-v7`):** SmartSpectra's native `upperTrace` applies an internal `~2.0 s` AC high-pass filter, so holding your breath motionless right after a deep exhale (`u <= -4.5`) exponentially relaxes `u` back toward `0` and previously leaked fake Draw across Etude Rest bars (`10%` rest silence in `v6`). Latching passive `-u / 1.65 s` AC-return compensation in turnaround lifted `v6` rest silence to `84%` offline, and in the subsequent live demo-video sitting (`live-sitting-v7`, `21,949` frames @ `29.05 Hz`, `0` false speech locks) the 30 s Harbor Watch Etude scored **`87%`** with **`100%` rest silence (`0` hold leaks)** and `1` wrong reed across `99` evaluated samples.
- **Speech-valve collision fix:** Separating steady open-mouth drone (`open >= 380 ms, std < 0.14`) from oscillating speech unlocked `0 -> 69` mouth-vent frames while keeping `93` real speech-lock frames muted.
- **Calibrated `0.85 s` long-blink drone latch:** Scaling EAR to `clamp(0.80 * baselineEar, 0.16, 0.295)` (`baselineEar 0.345`) bridged `< 180 ms` eyelid jitter and ignored `37` involuntary quick blinks in `live-sitting-v2` while firing `7` intentional long-blink toggles across both `Zero-hand` and `Keys 1 to 5` modes.
- **Honest lower-ribcage & gaze scope:** On desktop laptop framing (`live-sitting-v2`), `lowerTrace` was absent (`0/11,622` frames) and extreme head turns froze edge landmarks (`358` frames in `v1`). BELLOWS surfaces *"Lower ribcage out of frame"* instead of a frozen diaphragm bar, and demotes 5-zone webcam gaze to an optional `Gaze (lab)` toggle so **Zero-hand etude** and **Keys 1 to 5** stay effortless.

## Quickstart & Offline Verification

```bash
cp .env.example .env      # Optional SMARTSPECTRA_API_KEY (not required for Duet, Practice, or Replay)
npm install
npm --prefix web install
npm run check             # 35/35 tests + 349-frame sample check + negative-control eval + Vite build

# Zero-camera local bench & Duet challenge:
node bridge/server.mjs --port 4299 --no-camera

# Live Windows webcam capture (with optional numeric-only JSONL recording):
node bridge/server.mjs --port 4299 --record recordings/live-etude.jsonl
```

## Repository layout

```text
bridge/                 Zero-dependency signal physics (bellows-processor.mjs), 29 unit tests, local WS bridge
web/src/                React 19 + Vite + Web Audio musette concertina, Perforated Roll, Duet & Zero-Hand Etude
scripts/                4-way negative-control evaluator (eval-bellows.mjs), sitting compiler & analyzer
data/                   Privacy-safe numeric-only real Windows sitting windows & committed eval-results.json
.github/workflows/      Zero-secret CI running all 35 tests, hardware hold benchmark, and production build
```

## Consent, Privacy & Non-Medical Scope

- **Consent first:** Camera stays **OFF** on launch. Live sensing starts only after explicit opt-in and stops immediately on **`Esc`** or **Stop camera**.
- **Zero raw video stored or uploaded:** Frames decode in native memory at `960x540 @ 30fps` and drop immediately. Committed fixtures (`data/*.jsonl`, `web/public/sample-bellows-sitting.json`) and exports (`.wav`, `.png`) contain only numeric scalars and synthesized audio.
- **Presage §7.4 & telemetry disclosure:** `enableTelemetry: false`, `requestInsight()` is never called, and `cardioMetrics` defaults **OFF** (opt-in readings `< 40%` confidence stay `null` and never affect pitch or scoring). Per Presage §7.4, the native SDK contacts Presage over HTTPS during live capture to validate API credits and transmits short derived numeric summaries (never raw video).
- **Non-medical:** Built strictly as an accessible musical instrument and breath-phrasing game, never for diagnosis, treatment, or clinical monitoring.

*MIT License. Built with Antigravity (AI coding assistant). All metrics come directly from `npm run eval` and `npm test`.*
