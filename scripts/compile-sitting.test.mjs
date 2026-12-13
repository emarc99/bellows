import assert from "node:assert/strict";
import test from "node:test";
import { compileKeyframes } from "./compile-sitting.mjs";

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
