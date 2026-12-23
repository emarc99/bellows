import fs from "node:fs";
import path from "node:path";
import { BellowsProcessor } from "../bridge/bellows-processor.mjs";

/**
 * Re-run compact raw numeric capture rows through BellowsProcessor offline
 * so threshold/calibration adjustments can be verified without re-recording.
 */
export function reprocessRawRows(rawRows, options = {}) {
  const processor = new BellowsProcessor({
    mirrorX: true,
    invertPolarity: Boolean(options.invertPolarity),
  });
  if (options.calibration && Object.keys(options.calibration).length > 0) {
    processor.setCalibration(options.calibration);
  }

  return rawRows.map((row) => {
    const tSec = Number(row?.t ?? 0);
    const nowMs = Math.round(tSec * 1000);
    const raw = row?.raw ?? {};

    const gazeRaw =
      typeof raw.gazeRaw === "number"
        ? raw.gazeRaw
        : typeof row?.gazeScalar === "number"
          ? row.gazeScalar
          : null;
    const earRaw =
      typeof raw.earRaw === "number"
        ? raw.earRaw
        : typeof row?.ear === "number"
          ? row.ear
          : null;
    const marRaw =
      typeof raw.marRaw === "number"
        ? raw.marRaw
        : typeof row?.mouthApertureRatio === "number"
          ? row.mouthApertureRatio
          : null;

    const decoded = {
      rawScalars: {
        faceDetected: Boolean(row?.faceDetected),
        gazeRaw,
        earRaw,
        marRaw,
      },
      face: {
        blinking: raw.nativeBlink ? [{ detected: true }] : [],
        talking: (raw.nativeTalking ?? row?.talking) ? [{ detected: true }] : [],
      },
      breathing: {
        upperTrace:
          typeof raw.upper === "number" ? [{ value: raw.upper }] : [],
        lowerTrace:
          typeof raw.lower === "number" ? [{ value: raw.lower }] : [],
        rate:
          typeof raw.breathRate === "number"
            ? [{ value: raw.breathRate, confidence: raw.breathConfidence ?? 0 }]
            : typeof row?.breathRate === "number"
              ? [{ value: row.breathRate, confidence: row.breathConfidence ?? 0 }]
              : [],
        apnea: raw.apnea ? [{ detected: true }] : [],
      },
      cardio:
        typeof raw.pulseRate === "number"
          ? {
              pulseRate: [
                {
                  value: raw.pulseRate,
                  confidence: raw.pulseConfidence ?? 0,
                  stable: Boolean(raw.pulseStable),
                },
              ],
            }
          : typeof row?.pulseRate === "number"
            ? {
                pulseRate: [
                  {
                    value: row.pulseRate,
                    confidence: row.pulseConfidence ?? 0,
                    stable: Boolean(row.pulseStable),
                  },
                ],
              }
            : undefined,
    };

    const out = processor.process(decoded, nowMs);
    const { silhouette: _omitSil, ...rest } = out;
    return {
      t: tSec,
      fps: row?.fps ?? 0,
      validation: row?.validation ?? "unknown",
      ...rest,
      raw: {
        ...out.raw,
        breathRate: decoded.breathing.rate[0]?.value ?? null,
        breathConfidence: decoded.breathing.rate[0]?.confidence ?? 0,
        pulseRate: decoded.cardio?.pulseRate?.[0]?.value ?? null,
        pulseConfidence: decoded.cardio?.pulseRate?.[0]?.confidence ?? 0,
        pulseStable: Boolean(decoded.cardio?.pulseRate?.[0]?.stable),
        apnea: Boolean(raw.apnea),
      },
    };
  });
}

/**
 * Downsample 30Hz BELLOWS live-capture frames to ~4Hz keyframes while preserving
 * discrete gesture edges (blinkHold, talking transitions, mouthCouplerActive edges,
 * and faceLostPaused transitions).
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
  let prevFaceLost = null;
  const out = [];

  for (const row of filtered) {
    const edgeChanged =
      Boolean(row.blinkHold) ||
      (prevTalking !== null && Boolean(row.talking) !== prevTalking) ||
      (prevCoupler !== null && Boolean(row.mouthCouplerActive) !== prevCoupler) ||
      (prevFaceLost !== null && Boolean(row.faceLostPaused) !== prevFaceLost);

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
        faceLostPaused: Boolean(row.faceLostPaused),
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
    prevFaceLost = Boolean(row.faceLostPaused);
  }

  return out;
}

function parseCli(argv) {
  let input = null;
  let out = path.resolve("web", "public", "sample-bellows-sitting.json");
  let startT = 0;
  let endT = Infinity;
  let reprocess = false;
  let invertPolarity = false;
  const calibration = {};

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--out" && argv[i + 1]) {
      out = path.resolve(argv[++i]);
    } else if (arg === "--start" && argv[i + 1]) {
      startT = Number(argv[++i]);
    } else if (arg === "--end" && argv[i + 1]) {
      endT = Number(argv[++i]);
    } else if (arg === "--reprocess") {
      reprocess = true;
    } else if (arg === "--invert-polarity") {
      invertPolarity = true;
      reprocess = true;
    } else if (arg === "--neutral-gaze" && argv[i + 1]) {
      calibration.neutralGaze = Number(argv[++i]);
      reprocess = true;
    } else if (arg === "--baseline-ear" && argv[i + 1]) {
      calibration.baselineEar = Number(argv[++i]);
      reprocess = true;
    } else if (arg === "--baseline-mar" && argv[i + 1]) {
      calibration.baselineMar = Number(argv[++i]);
      reprocess = true;
    } else if (!arg.startsWith("-") && !input) {
      input = path.resolve(arg);
    }
  }
  return { input, out, startT, endT, reprocess, invertPolarity, calibration };
}

const isEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isEntry) {
  const { input, out, startT, endT, reprocess, invertPolarity, calibration } = parseCli(
    process.argv.slice(2)
  );
  if (!input || !fs.existsSync(input)) {
    console.error(
      "Usage: node scripts/compile-sitting.mjs <recordings/bellows-capture.jsonl> [--start 0] [--end 60] [--reprocess] [--neutral-gaze 0.5] [--baseline-ear 0.29] [--baseline-mar 0.06] [--invert-polarity] [--out web/public/sample-bellows-sitting.json]"
    );
    process.exit(1);
  }
  const lines = fs
    .readFileSync(input, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));

  const sourceRows = reprocess
    ? reprocessRawRows(lines, { invertPolarity, calibration })
    : lines;
  const frames = compileKeyframes(sourceRows, { startT, endT });
  const durationSec =
    frames.length > 0 ? Number((frames[frames.length - 1].t - frames[0].t).toFixed(2)) : 0;

  fs.mkdirSync(path.dirname(out), { recursive: true });
  const payload = {
    kind: "recorded_windows_webcam_sitting",
    source: `BELLOWS native SmartSpectra capture (${path.basename(input)}, 960x540 @ 30Hz -> 4Hz keyframes)`,
    fps: 4,
    durationSec,
    keyframeCount: frames.length,
    reprocessed: Boolean(reprocess),
    frames,
  };
  fs.writeFileSync(out, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(
    `Compiled ${frames.length} keyframes (${durationSec}s, reprocessed=${Boolean(reprocess)}) -> ${out}`
  );
}
