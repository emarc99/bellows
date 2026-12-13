import fs from "node:fs";
import path from "node:path";

/**
 * Downsample 30Hz BELLOWS live-capture frames to ~4Hz keyframes while preserving
 * discrete gesture edges (blinkHold, talking transitions, mouthCouplerActive edges).
 */
export function compileKeyframes(rawFrames, options = {}) {
  const startT = Number.isFinite(options.startT) ? options.startT : 0;
  const endT = Number.isFinite(options.endT) ? options.endT : Infinity;
  const minIntervalSec = Number.isFinite(options.minIntervalSec) ? options.minIntervalSec : 0.25;

  const filtered = rawFrames.filter(
    (f) => typeof f?.t === "number" && f.t >= startT && f.t <= endT
  );
  if (filtered.length === 0) return [];

  const tBase = filtered[0].t;
  let lastEmitT = -Infinity;
  let prevTalking = null;
  let prevCoupler = null;
  const out = [];

  for (const row of filtered) {
    const edgeChanged =
      Boolean(row.blinkHold) ||
      (prevTalking !== null && Boolean(row.talking) !== prevTalking) ||
      (prevCoupler !== null && Boolean(row.mouthCouplerActive) !== prevCoupler);

    if (row.t - lastEmitT >= minIntervalSec - 1e-6 || edgeChanged) {
      lastEmitT = row.t;
      const conf = Number(row.pulseConfidence ?? 0);
      const safePulse =
        typeof row.pulseRate === "number" && Number.isFinite(row.pulseRate) && conf >= 40
          ? Number(row.pulseRate.toFixed(1))
          : null;

      out.push({
        t: Number((row.t - tBase).toFixed(2)),
        faceDetected: Boolean(row.faceDetected),
        bellowsPosition: Number(Number(row.bellowsPosition ?? 0.5).toFixed(3)),
        bellowsPressure: Number(Number(row.bellowsPressure ?? 0).toFixed(3)),
        bellowsDirection: row.bellowsDirection ?? "turnaround",
        diaphragmShare: Number(Number(row.diaphragmShare ?? 0.35).toFixed(3)),
        breathSteadiness: Math.round(Number(row.breathSteadiness ?? 70)),
        breathRate:
          typeof row.breathRate === "number" ? Number(row.breathRate.toFixed(1)) : null,
        breathConfidence: Math.round(Number(row.breathConfidence ?? 0)),
        breathHold: Boolean(row.breathHold),
        gazeScalar: Number(Number(row.gazeScalar ?? 0.5).toFixed(3)),
        reedColumn: Number(row.reedColumn ?? 2),
        mouthApertureRatio: Number(Number(row.mouthApertureRatio ?? 0.05).toFixed(3)),
        mouthCouplerActive: Boolean(row.mouthCouplerActive),
        ear: typeof row.ear === "number" ? Number(row.ear.toFixed(3)) : null,
        blinkPulse: Boolean(row.blinkPulse),
        blinkHold: Boolean(row.blinkHold),
        talking: Boolean(row.talking),
        valveLockedBySpeech: Boolean(row.valveLockedBySpeech ?? row.talking),
        pulseRate: safePulse,
        pulseConfidence: Math.round(conf),
        pulseStable: Boolean(row.pulseStable),
      });
    }

    prevTalking = Boolean(row.talking);
    prevCoupler = Boolean(row.mouthCouplerActive);
  }

  return out;
}

function parseCli(argv) {
  let input = null;
  let out = path.resolve("web", "public", "sample-bellows-sitting.json");
  let startT = 0;
  let endT = Infinity;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--out" && argv[i + 1]) {
      out = path.resolve(argv[++i]);
    } else if (arg === "--start" && argv[i + 1]) {
      startT = Number(argv[++i]);
    } else if (arg === "--end" && argv[i + 1]) {
      endT = Number(argv[++i]);
    } else if (!arg.startsWith("-") && !input) {
      input = path.resolve(arg);
    }
  }
  return { input, out, startT, endT };
}

const isEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isEntry) {
  const { input, out, startT, endT } = parseCli(process.argv.slice(2));
  if (!input || !fs.existsSync(input)) {
    console.error(
      "Usage: node scripts/compile-sitting.mjs <recordings/bellows-capture.jsonl> [--start 0] [--end 60] [--out web/public/sample-bellows-sitting.json]"
    );
    process.exit(1);
  }
  const lines = fs
    .readFileSync(input, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  const frames = compileKeyframes(lines, { startT, endT });
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const payload = {
    kind: "recorded_windows_webcam_sitting",
    source: `BELLOWS native SmartSpectra capture (${path.basename(input)}, 960x540 @ 30Hz -> 4Hz keyframes)`,
    fps: 4,
    frames,
  };
  fs.writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`Compiled ${frames.length} keyframes -> ${out}`);
}
