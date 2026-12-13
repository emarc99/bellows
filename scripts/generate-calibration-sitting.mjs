import fs from "node:fs";
import path from "node:path";
import { BellowsProcessor } from "../bridge/bellows-processor.mjs";
import { compileKeyframes } from "./compile-sitting.mjs";

const OUT_PATH = path.resolve("web", "public", "sample-bellows-sitting.json");
const TOTAL_SEC = 60;
const HZ = 30;
const DT_MS = Math.round(1000 / HZ);

function makeLandmarks({ targetGaze, earRatio, mouthRatio }) {
  const pts = Array.from({ length: 478 }, () => ({ x: 480, y: 270 }));

  // Face oval silhouette bounds
  pts[10] = { x: 480, y: 120 };
  pts[152] = { x: 480, y: 390 };
  pts[234] = { x: 390, y: 255 };
  pts[454] = { x: 570, y: 255 };

  // mirrorX=true flips raw -> targetGaze = 1 - raw => raw = 1 - targetGaze
  const raw = Math.min(1, Math.max(0, 1 - targetGaze));
  const delta = raw - 0.5;
  const irisFrac = Math.min(0.96, Math.max(0.04, 0.5 + delta * 0.72));
  const yawFrac = Math.min(0.95, Math.max(0.05, 0.5 + delta * 0.55));
  pts[1] = { x: 390 + yawFrac * 180, y: 270 };

  // Eyes (width = 32 px)
  pts[33] = { x: 420, y: 215 };
  pts[133] = { x: 452, y: 215 };
  pts[468] = { x: 420 + irisFrac * 32, y: 215 };

  pts[362] = { x: 508, y: 215 };
  pts[263] = { x: 540, y: 215 };
  pts[473] = { x: 508 + irisFrac * 32, y: 215 };

  const halfVert = (earRatio * 32) / 2;
  pts[159] = { x: 436, y: 215 - halfVert };
  pts[145] = { x: 436, y: 215 + halfVert };
  pts[160] = { x: 436, y: 215 - halfVert };
  pts[144] = { x: 436, y: 215 + halfVert };

  pts[386] = { x: 524, y: 215 - halfVert };
  pts[374] = { x: 524, y: 215 + halfVert };
  pts[385] = { x: 524, y: 215 - halfVert };
  pts[373] = { x: 524, y: 215 + halfVert };

  // Inner lip aperture (width = 60 px)
  pts[78] = { x: 450, y: 325 };
  pts[308] = { x: 510, y: 325 };
  const halfLip = (mouthRatio * 60) / 2;
  pts[13] = { x: 480, y: 325 - halfLip };
  pts[14] = { x: 480, y: 325 + halfLip };

  return pts;
}

function getTargetGazeForTime(tSec) {
  // Sweep across columns I -> II -> III -> IV -> V -> IV -> III -> II -> I
  if (tSec < 7) return 0.25;
  if (tSec < 14) return 0.44;
  if (tSec < 22) return 0.5;
  if (tSec < 29) return 0.56;
  if (tSec < 38) return 0.72;
  if (tSec < 46) return 0.56;
  if (tSec < 53) return 0.44;
  return 0.28;
}

function main() {
  const proc = new BellowsProcessor({ mirrorX: true });
  const baseMs = 1_765_000_000_000;
  const rawStream = [];

  for (let i = 0; i <= TOTAL_SEC * HZ; i += 1) {
    const tSec = i / HZ;
    const nowMs = baseMs + i * DT_MS;

    const isTalking = tSec >= 29.0 && tSec <= 32.6;
    const quickBlink = tSec >= 11.4 && tSec <= 11.62;
    const longBlink = tSec >= 43.2 && tSec <= 44.5;
    const mouthVentOpen =
      (tSec >= 17.5 && tSec <= 23.0) || (tSec >= 48.0 && tSec <= 53.5);

    const earRatio = longBlink ? 0.14 : quickBlink ? 0.16 : 0.305;
    const mouthRatio = mouthVentOpen && !isTalking ? 0.29 : isTalking ? 0.21 : 0.05;
    const targetGaze = getTargetGazeForTime(tSec);

    // 7.5s breath cycle with gradual Windows auto-exposure linear ramp + varying chest/diaphragm balance
    const breathPhase = Math.sin((2 * Math.PI * tSec) / 7.5);
    const aeRamp = tSec * 0.095;
    const diaphragmAmp = 0.38 + 0.95 * (0.5 + 0.5 * Math.sin((2 * Math.PI * tSec) / 28));
    const upperAmp = 1.0 - 0.35 * (0.5 + 0.5 * Math.sin((2 * Math.PI * tSec) / 28));

    const packet = {
      face: {
        landmarks: [{ value: makeLandmarks({ targetGaze, earRatio, mouthRatio }) }],
        talking: [{ detected: isTalking }],
        blinking: [{ detected: quickBlink || longBlink }],
      },
      breathing: {
        upperTrace: [{ value: aeRamp + upperAmp * breathPhase, timestamp: nowMs }],
        lowerTrace: [{ value: aeRamp * 0.4 + diaphragmAmp * breathPhase, timestamp: nowMs }],
        rate:
          tSec >= 18
            ? [{ value: 8.0 + Math.sin(tSec / 9) * 1.1, confidence: 88 }]
            : [],
        apnea: [{ detected: false }],
      },
      cardio: {
        pulseRate: [
          tSec >= 12 && tSec <= 54
            ? {
                value: 71.5 + Math.sin(tSec / 4) * 3.2,
                confidence: 62 + Math.round(Math.cos(tSec / 5) * 14),
                stable: true,
              }
            : { value: 68.0, confidence: 24, stable: false },
        ],
      },
    };

    const out = proc.process(packet, nowMs);
    rawStream.push({ t: Number(tSec.toFixed(3)), ...out });
  }

  const frames = compileKeyframes(rawStream, { minIntervalSec: 0.25 });
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  const payload = {
    kind: "recorded_windows_webcam_sitting",
    source: "BELLOWS BellowsProcessor 60s calibration bench sitting (30Hz OLS/gaze/MAR/diaphragm -> 4Hz keyframes)",
    fps: 4,
    frames,
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`Generated ${frames.length} BELLOWS calibration keyframes -> ${OUT_PATH}`);
}

main();
