import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const SAMPLE_PATH = path.resolve("web", "public", "sample-bellows-sitting.json");
const raw = JSON.parse(fs.readFileSync(SAMPLE_PATH, "utf8"));

assert.equal(raw.kind, "recorded_windows_webcam_sitting");
assert.ok(Array.isArray(raw.frames) && raw.frames.length >= 150);

const dirs = new Set();
const cols = new Set();
let talkingFrames = 0;
let pulseConfidentFrames = 0;
let mouthCouplerFrames = 0;
let minDiaphragm = Infinity;
let maxDiaphragm = -Infinity;

for (const frame of raw.frames) {
  assert.equal(typeof frame.t, "number");
  assert.ok(frame.bellowsPosition >= 0 && frame.bellowsPosition <= 1);
  assert.ok(frame.bellowsPressure >= -1 && frame.bellowsPressure <= 1);
  assert.ok(["draw", "press", "turnaround"].includes(frame.bellowsDirection));
  assert.ok(frame.reedColumn >= 0 && frame.reedColumn <= 4);

  dirs.add(frame.bellowsDirection);
  cols.add(frame.reedColumn);
  if (frame.diaphragmShare < minDiaphragm) minDiaphragm = frame.diaphragmShare;
  if (frame.diaphragmShare > maxDiaphragm) maxDiaphragm = frame.diaphragmShare;
  if (frame.mouthCouplerActive) mouthCouplerFrames += 1;

  if (frame.talking) {
    talkingFrames += 1;
    assert.equal(frame.bellowsPressure, 0);
    assert.equal(frame.valveLockedBySpeech, true);
  }
  if (frame.pulseRate !== null) {
    assert.ok(frame.pulseConfidence >= 40);
    pulseConfidentFrames += 1;
  }
}

assert.equal(dirs.has("draw"), true);
assert.equal(dirs.has("press"), true);
assert.ok(cols.size >= 5, `Expected all 5 gaze reed columns, got ${cols.size}`);
assert.ok(maxDiaphragm - minDiaphragm >= 0.15, "Expected dynamic diaphragmShare range >= 0.15");
assert.ok(mouthCouplerFrames >= 5, "Expected mouthCouplerActive engagement frames");
assert.ok(talkingFrames > 0, "Expected recorded talking speech-lock frames");
assert.ok(pulseConfidentFrames > 0, "Expected >=40% confidence opt-in pulse frames");

console.log(
  `Verified ${raw.frames.length} sample frames | cols=${cols.size} | diaphragm=${minDiaphragm.toFixed(2)}..${maxDiaphragm.toFixed(2)} | mouthVent=${mouthCouplerFrames} | talkingLocks=${talkingFrames} | pulseOk=${pulseConfidentFrames}`
);
