# BELLOWS: Bisonoric Breath-Driven Anglo Concertina & Stillness Etude

**BELLOWS** turns a standard Windows webcam into a physically modeled **10-pleat bisonoric Anglo concertina** powered by **`@smartspectra/node-sdk@3.5.0`** and zero-dependency Web Audio free-reed synthesis. Unlike an ambient synth where any chest motion sounds pleasant, an Anglo concertina is **bisonoric**: inhaling (**Draw**) and exhaling (**Press**) on the **same button** sound **different reeds**, and **holding your breath completely still** is the only way to play a silent rest without leaking a note.

- **Live Webcam Demo Video (Windows 30 Hz + Audio):** [youtu.be/4795m_WojKc](https://youtu.be/4795m_WojKc)
- **Hosted Zero-Camera Preview (Duet + Practice + my live Etude take):** [web-one-liard-72.vercel.app](https://web-one-liard-72.vercel.app) — click **Play duet challenge** to finger keys `1–5` against 25 real recorded Windows SmartSpectra breath phrases (`27%` hands-off baseline vs `100%` matched fingering), or **Watch my take** to replay my real 30-second Harbor Watch run and its `87%` score.

![BELLOWS playing against real recorded Windows SmartSpectra breathing in Recorded Breath Duet](docs/screenshots/02-bellows-webcam-replay-concertina.png)

## How It Works

```mermaid
flowchart TD
    Cam["Windows Webcam · 960x540 @ 30 Hz (CameraSelection.default)"] -->|"Opt-in local capture (Esc stops immediately)"| SDK["@smartspectra/node-sdk@3.5.0 (enableTelemetry: false, cardio off by default)"]
    SDK -->|"upperTrace · lowerTrace · face landmarks · validation"| Proc["Signal Physics · bridge/bellows-processor.mjs"]

    subgraph Physics["Stillness-Gated Bellows & Guardrails"]
        Proc --> Still{"140 ms raw freeze < 0.085 or 450 ms raw span < 0.22?"}
        Still -->|"Yes (breath-hold rest)"| Zero["0.00 Target -> 55 ms Fast Valve Shutoff"]
        Still -->|"No (active breath)"| AC["Subtract 8.0 s Drift + Empty-Lung AC Rebound (-u / 1.65 s)"]
        AC --> Dead{"450 ms span < 0.46 or |vel| <= 0.68?"}
        Dead -->|"Yes"| Zero
        Dead -->|"No"| Chamber["180 ms Swell / 55 ms Shutoff Air Chamber"]
        Proc --> Guards["Relative Pre-Dip ~1 s Blink Drone · |v| > 80 Spike Guard · Edge-Freeze Guard"]
    end

    Zero --> Mode{"Column Control Mode"}
    Chamber --> Mode
    Mode -->|"Zero-Hand Etude (default)"| AutoCol["Score Auto-Steps Columns I..V · Breath Direction & Holds Scored"]
    Mode -->|"Keys 1 to 5 / Hosted Duet"| KeyCol["Single-Hand Keys 1..5 + Live or Recorded Breath"]
    Mode -->|"Gaze (lab)"| GazeCol["Optional 5-Zone Calibrated Iris + Yaw Gaze"]

    AutoCol --> Synth["Web Audio Musette Free-Reed Synth (18 ms rest release) + .wav / .png Exports"]
    KeyCol --> Synth
    GazeCol --> Synth
```

## D Folk / Mixolydian Bisonoric Reed Tuning

Paired steel reeds (`+4.5` cents musette shimmer, `390 Hz` mahogany body formant, optional **Open Dyad** harmony reed, and `D3 + A3` fifth drone valve — Column IV Draw includes `C5` natural):

| Reed Column | Key / Auto-Etude | Inhale (`DRAW`) | Exhale (`PRESS`) |
| --- | --- | --- | --- |
| **I · Harbour** | `1` | `D4` + `F#4` (`293.66 Hz`) | `A3` + `E4` (`220.00 Hz`) |
| **II · Keel** | `2` | `E4` + `G4` (`329.63 Hz`) | `B3` + `D4` (`246.94 Hz`) |
| **III · Mast** | `3` | `G4` + `B4` (`392.00 Hz`) | `D4` + `F#4` (`293.66 Hz`) |
| **IV · Lantern** | `4` | `A4` + `C5` (`440.00 Hz`) | `F#4` + `A4` (`369.99 Hz`) |
| **V · Skylark** | `5` | `B4` + `D5` (`493.88 Hz`) | `G4` + `B4` (`392.00 Hz`) |
| **Drone Valve** | `~1 s` blink hold / `Space` | `D3 + A3` fifth drone | `D3 + A3` fifth drone |

## Real Hardware Benchmarks & Negative Controls (`npm run eval`)

Every hardware breath-hold benchmark below is reproduced from committed numeric-only trace windows (`data/live-sitting-v2-breath-holds.jsonl`, `data/live-sitting-v1-window-210-300.jsonl`, `web/public/sample-bellows-sitting.json`) in CI with zero secrets (`node scripts/eval-bellows.mjs`). Additional tuning figures from `live-sitting-v3` through `v7` (`90,137` total frames across 7 sittings at `~30 Hz`) come from local numeric recordings kept out of the public repo, except the 30-second `v7` Etude take (`web/public/etude-take.json`, no pulse data) that **Watch my take** replays.

![Seven live Windows webcam sittings exposed and fixed five hardware signal failures](docs/visuals/02_bellows_hardware_fixes_before_after.png)

### 1. Fixing the 94%–98% Breath-Hold Fake-Draw Bug (`live-sitting-v2`, 11,622 frames)

The initial `4.0 s` OLS detrender + adaptive `p95–p05` AGC kept the prior falling exhale inside the `4 s` window when holding breath motionless, fitting a negative slope that invented fake upward **Draw** while shrinking `p95–p05` amplified noise. Gating raw motion (`140 ms` instant freeze `< 0.085`, `450 ms` stillness span `< 0.46`, `0.68` velocity deadband) before subtracting an `8.0 s` slow exposure-drift estimate eliminated the leak while keeping full dynamic range:

| Real Webcam Window (`live-sitting-v2`) | Frames | Legacy 4s-OLS + AGC (`v1`) Silence | Legacy Reed Leak | Stillness-Gated (`v2`) Silence | `v2` Pressure Range |
| --- | ---: | ---: | ---: | ---: | ---: |
| **Breath-Hold 1** (`t = 173–178 s`) | 150 | `2.0%` | `98.0%` | **`100.0%` (`+98.0 pts`)** | `[0.00, 0.00]` |
| **Breath-Hold 2** (`t = 395–401 s`) | 180 | `6.1%` | `93.9%` | **`96.1%` (`+90.0 pts`)** | `[-0.20, 0.00]` |
| **Active Breathing** (`t = 180–190 s`) | 300 | — | — | `36.3%` (turnarounds) | **`[-0.99, +1.00]`** |
| **Post-Hold Recovery** (`t = 402–406 s`) | 120 | — | — | `35.0%` (turnarounds) | **`[-0.95, +0.91]`** |

### 2. Harbor Watch Etude & Duet Negative-Control Ablation (`data/eval-results.json`)

Rows 1–3 run deterministic synthetic breath traces against the live `BellowsProcessor` to prove the scoring rules reject wrong-direction and continuous breathing; row 4 runs a perfect-key script against the `349` real recorded keyframes vs. a hands-off fixed Column III baseline:

| Condition | Etude / Duet Score | Rest Silence | Wrong Reeds | Hold Leaks | What It Proves |
| --- | ---: | ---: | ---: | ---: | --- |
| **Intentional Bisonoric Phrasing** (synthetic, 30 s, 9 bars) | **`100%`** | **`100%`** | **`0`** | **`0`** | Inhale on Draw, exhale on Press, and stillness on Rest all register cleanly |
| **Inverted-Phase Negative Control** (synthetic, half-cycle shift) | `19%` | `100%` | `375` | `0` | Reversing breath direction sounds the wrong reed on every active bar |
| **Blind 6 BrPM Continuous Sine Control** (synthetic) | `52%` | `24%` | `12` | `68` | Calm breathing without intentional stillness fails silent Rest bars |
| **Zero-Camera Duet (Perfect-key script vs. Hands-Off Col III)** | **`100%` vs `27%`** | — | — | — | Active column fingering beats the hands-off baseline by `+73 pts` across 25 real breath phrases |

### 3. Additional Live Hardware Fixes (`v1` through `v7`, 90,137 frames)

- **Cutting stop-to-rest lag `6.0×` (`live-sitting-v4`, `23,833` frames):** Adding a `140 ms` instantaneous raw-freeze cut (`span < 0.085`), asymmetric air-chamber filter (`180 ms` swell, `55 ms` shutoff), and `18 ms` Web Audio reed release dropped stop-to-rest lag across `244` active strokes from `393 ms` median (`524 ms` p90) to **`66 ms` median (`129 ms` p90)**.
- **Compensating SmartSpectra's `~2.0 s` AC high-pass rebound (`live-sitting-v6` → verified live in `v7`):** SmartSpectra's native `upperTrace` runs an internal `~2.0 s` (`~0.08 Hz`) AC high-pass filter, so holding motionless at empty lungs (`u = -5.01`, `-4.51`) exponentially rebounds toward `0.0` (`du/dt = -u / 2.05 s`) and previously leaked fake Draw across Etude Rest bars (`10%` rest silence in `v6`). Latching passive `-u / 1.65 s` AC-return compensation at deep deflection (`|u| >= 3.0`) lifted `v6` Rest I from `0/67` to **`67/67` (`100%` silent)** and overall Rest Silence to **`84%`** (`0` wrong reeds). In the live demo-video sitting (`live-sitting-v7`, `21,949` frames @ `29.05 Hz`, `0` false speech locks), the 30-second Harbor Watch Etude at `t = 701.8 s` scored **`87%`** (`99` evaluated samples) with **`100%` rest silence (`0` hold leaks)** and `1` wrong reed.
- **Relative pre-dip `~1 s` blink drone latch (`live-sitting-v3` & `v6`):** Static EAR thresholds broke when glancing down from the webcam bezel (`baselineEar = 0.302`) to the concertina (`open EAR ~0.276`). Tracking a `1.6 s` rolling open-eye baseline (`-0.024` dip held `0.62–2.8 s` + `+0.018` reopen rebound, bridging `< 380 ms` face drops) turned `0` triggers into `11` clean toggles in `v3` and `3` in `v6` while ignoring quick blinks.
- **Bring-up crash, false speech cutouts, spikes, and framing:** Dropped unsupported `MetricType.APNEA` (`kConfigurationFailed`, code `3`) and noisy visual `MetricType.TALKING` (`1,221` false frames in `v3` → `0` in `v4`, `v6`, `v7`). Added a `|v| > 80` spike guard (`49` raw `lowerTrace` resets up to `916.36` → `0`), a frozen-landmark guard (`358` stuck camera-edge frames in `v1` → `0`), and plain *"Lower ribcage out of frame"* messaging when `lowerTrace` is absent on desktop framing.

## Quickstart & Offline Verification

```bash
cp .env.example .env      # Optional SMARTSPECTRA_API_KEY (not required for Duet, Practice, or Replay)
npm install
npm --prefix web install
npm run check             # 35/35 tests + 349-frame sample check + negative-control eval + Vite build

# Zero-camera local bench & Duet challenge:
node bridge/server.mjs --port 4299 --no-camera

# Live Windows webcam capture (requires opt-in consent in browser):
npm start
```

Then open [http://127.0.0.1:4299](http://127.0.0.1:4299).

## Key Files & Repository Layout

| File | Responsibility |
| --- | --- |
| [`bridge/bellows-processor.mjs`](bridge/bellows-processor.mjs) | Stillness-gated breath velocity, `140 ms` raw-freeze short-circuit, asymmetric `180 ms / 55 ms` air chamber, empty-lung `-u / 1.65 s` AC high-pass compensation, relative pre-dip `~1 s` blink drone latch |
| [`bridge/server.mjs`](bridge/server.mjs) | Local WebSocket + HTTP bridge (`127.0.0.1:4299`), Windows `CameraSelection.default`, `enableTelemetry: false`, `--no-camera`, `--record` numeric-only scalar logging |
| [`bridge/bellows-processor.test.mjs`](bridge/bellows-processor.test.mjs) | `29` signal physics, calibration, empty-lung AC-decay, and blink unit tests |
| [`scripts/eval-bellows.mjs`](scripts/eval-bellows.mjs) | Reproducible hardware breath-hold benchmark and 4-way Etude / Duet negative-control ablation (`data/eval-results.json`) |
| [`data/live-sitting-v2-breath-holds.jsonl`](data/live-sitting-v2-breath-holds.jsonl) | Committed numeric-only real Windows webcam breath-hold windows (zero video or images) |
| [`web/src/audio/concertina-synth.ts`](web/src/audio/concertina-synth.ts) | Paired steel-reed Web Audio synth (`+4.5` cents), `18 ms` rest shutoff, Open Dyad stop, `D3 + A3` drone, `OfflineAudioContext` `.wav` export |
| [`web/src/components/PerforatedRoll.tsx`](web/src/components/PerforatedRoll.tsx) | Timed 30 s Etude & Duet roll with live `Silent rest detected` / `Reed matched` cues and scorecard lock |
| [`.github/workflows/`](.github/workflows/) | Zero-secret CI running all `35/35` tests, hardware hold benchmark, and production Vite build |

## Consent, Privacy & Non-Medical Scope

- **Consent first:** Camera stays **OFF** on launch. Live sensing starts only after explicit opt-in and stops immediately on **`Esc`** or **Stop camera**.
- **Zero raw video stored or uploaded:** Frames decode in native memory at `960×540 @ 30 fps` and drop immediately. Committed fixtures (`data/*.jsonl`, `web/public/sample-bellows-sitting.json`, `web/public/etude-take.json`) and exports (`.wav`, `.png`) contain only numeric scalars and synthesized audio.
- **Presage §7.4, AI Insights & telemetry disclosure:** `enableTelemetry: false`, and `cardioMetrics` defaults **OFF** (opt-in readings `< 40%` confidence stay `null` and never affect pitch or scoring). During live capture, the SmartSpectra SDK automatically sends your derived measurements (breathing rate, and pulse if you opt in) to Presage in the US, which has Anthropic's AI write "Insights" from them. This cannot be turned off, and BELLOWS never shows or uses them. Presage also receives your IP address and hashed device identifiers, keeps Insights data while the developer account is open (deleted within 60 days of closing) and logs for up to 365 days. Email [support@presagetech.com](mailto:support@presagetech.com) to delete your data. Video and face images stay on your computer. For adults 18 and over.
- **Non-medical:** Built strictly as an accessible musical instrument and breath-phrasing game, never for diagnosis, treatment, or clinical monitoring.

*MIT License. Built with Antigravity (AI coding assistant). All metrics come directly from `npm run check` (`35/35` tests), `data/eval-results.json`, and the recorded Windows sittings.*
