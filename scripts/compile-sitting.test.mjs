import assert from "node:assert/strict";
import test from "node:test";
import { analyzeSitting } from "./analyze-sitting.mjs";
import { compileKeyframes, reprocessRawRows } from "./compile-sitting.mjs";

test("compileKeyframes downsamples 30Hz stream to 4Hz while keeping discrete gesture edges", () => {
  const raw = [];
  for (let i = 0; i <= 60; i += 1) {
    const t = i / 30; // 0..2.0s at 30Hz
    raw.push({
      t,
      faceDetected: true,
      bellowsPosition: 0.55,
      bellowsPressure: i >= 12 && i <= 25 ? 0 : 0.42,
      bellowsDirection: i >= 12 && i <= 25 ? "turnaround" : "draw",
      diaphragmShare: 0.48,
      breathSteadiness: 88,
      breathRate: 8.2,
      breathConfidence: 90,
      breathHold: false,
      gazeScalar: 0.5,
      reedColumn: 2,
      mouthApertureRatio: i === 22 ? 0.28 : 0.05,
      mouthCouplerActive: i >= 22 && i <= 25,
      ear: 0.3,
      blinkPulse: false,
      blinkHold: i === 40, // triggers off-beat at t = 1.333s
      talking: i >= 12 && i <= 16,
      valveLockedBySpeech: i >= 12 && i <= 16,
      pulseRate: 74.2,
      pulseConfidence: i < 30 ? 35 : 68, // <40 must stay suppressed as null
      pulseStable: i >= 30,
    });
  }

  const keyframes = compileKeyframes(raw, { minIntervalSec: 0.25 });
  assert.ok(keyframes.length >= 8 && keyframes.length <= 15);
  assert.equal(keyframes.some((k) => k.blinkHold), true, "Long blink hold edge must be preserved");
  assert.equal(keyframes.some((k) => k.talking), true, "Speech lock edge must be preserved");
  assert.equal(
    keyframes.some((k) => k.mouthCouplerActive),
    true,
    "Mouth vent coupler edge must be preserved"
  );
  for (const k of keyframes) {
    if (k.pulseConfidence < 40) {
      assert.equal(k.pulseRate, null);
    } else {
      assert.equal(k.pulseRate, 74.2);
    }
  }
});

test("reprocessRawRows shifts column assignments offline with neutralGaze calibration", () => {
  const rows = Array.from({ length: 18 }, (_, i) => ({
    t: i * 0.05,
    fps: 20,
    faceDetected: true,
    validation: "kOk",
    raw: {
      upper: Math.sin((2 * Math.PI * (i * 0.05)) / 4),
      lower: Math.sin((2 * Math.PI * (i * 0.05)) / 4) * 1.1,
      gazeRaw: 0.62,
      earRaw: 0.29,
      marRaw: 0.06,
      nativeBlink: false,
      nativeTalking: false,
    },
  }));

  const uncalibrated = reprocessRawRows(rows);
  const calibrated = reprocessRawRows(rows, {
    calibration: { neutralGaze: 0.62, baselineEar: 0.29, baselineMar: 0.06 },
  });

  // Resting at 0.62 drifts to column 4 uncalibrated, lands in column 2 when calibrated
  assert.ok(uncalibrated.at(-1).reedColumn >= 3);
  assert.equal(calibrated.at(-1).reedColumn, 2);
});

test("analyzeSitting summarizes durations, columns, discrete guards, and validation counts", () => {
  const rows = [
    {
      t: 0,
      faceDetected: true,
      faceLostPaused: false,
      bellowsDirection: "draw",
      reedColumn: 0,
      diaphragmShare: 0.3,
      ear: 0.29,
      mouthApertureRatio: 0.05,
      mouthCouplerActive: false,
      blinkHold: false,
      talking: false,
      pulseRate: null,
      pulseConfidence: 20,
      validation: "kOk",
    },
    {
      t: 1,
      faceDetected: true,
      faceLostPaused: false,
      bellowsDirection: "draw",
      reedColumn: 0,
      diaphragmShare: 0.55,
      ear: 0.16,
      mouthApertureRatio: 0.27,
      mouthCouplerActive: true,
      blinkHold: true,
      talking: false,
      pulseRate: 72,
      pulseConfidence: 65,
      validation: "kOk",
    },
    {
      t: 2,
      faceDetected: false,
      faceLostPaused: true,
      bellowsDirection: "turnaround",
      reedColumn: 0,
      diaphragmShare: 0.55,
      ear: null,
      mouthApertureRatio: 0.05,
      mouthCouplerActive: false,
      blinkHold: false,
      talking: true,
      pulseRate: 72,
      pulseConfidence: 65,
      validation: "kNoFace",
    },
  ];

  const stats = analyzeSitting(rows);
  assert.equal(stats.totalFrames, 3);
  assert.equal(stats.durationSec, 2);
  assert.equal(stats.faceLostPausedFrames, 1);
  assert.equal(stats.mouthVentFrames, 1);
  assert.equal(stats.blinkHoldCount, 1);
  assert.equal(stats.talkingLockFrames, 1);
  assert.equal(stats.pulseConfidentFrames, 2);
  assert.equal(stats.validationCounts.kOk, 2);
  assert.equal(stats.validationCounts.kNoFace, 1);
  assert.equal(stats.harborLanternMatchPct, 100);
});
