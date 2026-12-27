import assert from "node:assert/strict";
import test from "node:test";
import {
  BellowsProcessor,
  computeGazeScalar,
  computeMeanEar,
  computeMouthApertureRatio,
  extractSilhouette,
  olsDetrend,
} from "./bellows-processor.mjs";

function makeSyntheticLandmarks(opts = {}) {
  const ear = opts.ear ?? 0.3;
  const irisOffset = opts.irisOffset ?? 0; // negative/positive horizontal shift inside eye width
  const yawShift = opts.yawShift ?? 0; // nose shift inside cheeks
  const mar = opts.mar ?? 0.05; // mouth aperture ratio

  const pts = Array.from({ length: 478 }, () => ({ x: 480, y: 270 }));

  // Face cheeks [234..454] and nose tip [1]
  pts[234] = { x: 360, y: 270 };
  pts[454] = { x: 600, y: 270 };
  pts[1] = { x: 480 + yawShift * 120, y: 275 };

  // Left eye corners 33..133 (span = 40), vertical pairs 159-145 and 160-144, iris 468
  pts[33] = { x: 410, y: 220 };
  pts[133] = { x: 450, y: 220 };
  pts[159] = { x: 430, y: 220 - (ear * 40) / 2 };
  pts[145] = { x: 430, y: 220 + (ear * 40) / 2 };
  pts[160] = { x: 430, y: 220 - (ear * 40) / 2 };
  pts[144] = { x: 430, y: 220 + (ear * 40) / 2 };
  pts[468] = { x: 430 + irisOffset * 20, y: 220 };

  // Right eye corners 362..263 (span = 40), vertical pairs 386-374 and 385-373, iris 473
  pts[362] = { x: 510, y: 220 };
  pts[263] = { x: 550, y: 220 };
  pts[386] = { x: 530, y: 220 - (ear * 40) / 2 };
  pts[374] = { x: 530, y: 220 + (ear * 40) / 2 };
  pts[385] = { x: 530, y: 220 - (ear * 40) / 2 };
  pts[373] = { x: 530, y: 220 + (ear * 40) / 2 };
  pts[473] = { x: 530 + irisOffset * 20, y: 220 };

  // Mouth corners [78..308] (width = 60), inner lips [13..14]
  pts[78] = { x: 450, y: 330 };
  pts[308] = { x: 510, y: 330 };
  pts[13] = { x: 480, y: 330 - (mar * 60) / 2 };
  pts[14] = { x: 480, y: 330 + (mar * 60) / 2 };

  return pts;
}

test("computeMeanEar and computeMouthApertureRatio are scale-invariant", () => {
  const pts = makeSyntheticLandmarks({ ear: 0.31, mar: 0.28 });
  assert.ok(Math.abs((computeMeanEar(pts) ?? 0) - 0.31) < 0.01);
  assert.ok(Math.abs((computeMouthApertureRatio(pts) ?? 0) - 0.28) < 0.01);

  const scaled = pts.map((p) => ({ x: p.x * 0.5, y: p.y * 0.5 }));
  assert.ok(Math.abs((computeMeanEar(scaled) ?? 0) - 0.31) < 0.01);
  assert.ok(Math.abs((computeMouthApertureRatio(scaled) ?? 0) - 0.28) < 0.01);
});

test("extractSilhouette normalizes oval points into [0..1]", () => {
  const pts = makeSyntheticLandmarks();
  const sil = extractSilhouette(pts);
  assert.equal(sil.length, 36);
  for (const pt of sil) {
    assert.ok(pt.x >= 0 && pt.x <= 1);
    assert.ok(pt.y >= 0 && pt.y <= 1);
  }
});

test("olsDetrend removes strong linear drift from respiratory trace", () => {
  const samples = [];
  for (let i = 0; i < 120; i += 1) {
    const tSec = i * 0.05;
    samples.push({
      ts: 1000 + i * 50,
      value: 10 - 2.5 * tSec + 0.4 * Math.sin((2 * Math.PI * tSec) / 1.5),
    });
  }
  const fit = olsDetrend(samples);
  assert.ok(Math.abs(fit.slopePerSec + 2.5) < 0.2);
  assert.ok(fit.range > 0.65 && fit.range < 1.05);
});

test("bisonoric bellows transitions cleanly between draw, turnaround, and press even under exposure drift", () => {
  const proc = new BellowsProcessor();
  const directions = new Set();
  const pressures = [];

  // 8s at 20Hz of a 4s sine cycle + steep upward exposure drift
  for (let i = 0; i < 160; i += 1) {
    const ts = i * 50;
    const tSec = ts / 1000;
    const drift = tSec * 0.8;
    const breath = Math.sin((2 * Math.PI * tSec) / 4);
    const out = proc.process(
      {
        breathing: { upperTrace: [{ value: drift + breath }] },
      },
      ts
    );
    if (i > 40) {
      directions.add(out.bellowsDirection);
      pressures.push(out.bellowsPressure);
    }
  }

  assert.equal(directions.has("draw"), true);
  assert.equal(directions.has("press"), true);
  assert.ok(Math.max(...pressures) > 0.35);
  assert.ok(Math.min(...pressures) < -0.35);
});

test("flat breath-hold after falling exhale decays to silent turnaround without fake OLS draw", () => {
  const proc = new BellowsProcessor();
  // 2.5s of strong falling exhale, followed by 3.0s of flat breath-hold with realistic sensor jitter
  for (let i = 0; i < 50; i += 1) {
    const ts = i * 50;
    const val = 5.0 - i * 0.08; // -1.6 raw/s exhale
    proc.process({ breathing: { upperTrace: [{ value: val }] } }, ts);
  }
  let holdOut = null;
  const holdDirections = [];
  for (let i = 0; i < 60; i += 1) {
    const ts = 2500 + i * 50;
    const jitter = (i % 2 === 0 ? 1 : -1) * 0.05;
    holdOut = proc.process({ breathing: { upperTrace: [{ value: 1.0 + jitter }] } }, ts);
    if (i >= 20) {
      holdDirections.push(holdOut.bellowsDirection);
    }
  }
  assert.ok(holdDirections.every((d) => d === "turnaround"));
  assert.equal(holdOut.breathHold, true);
  assert.ok(Math.abs(holdOut.bellowsPressure) < 0.05);
});

test("direction hysteresis prevents chattering inside deadband", () => {
  const proc = new BellowsProcessor();
  proc.bellowsDirection = "draw";
  assert.equal(proc._updateDirectionHysteresis(0.085), "draw");
  assert.equal(proc._updateDirectionHysteresis(0.05), "turnaround");
  proc.bellowsDirection = "turnaround";
  assert.equal(proc._updateDirectionHysteresis(-0.085), "turnaround");
  proc.bellowsDirection = proc._updateDirectionHysteresis(-0.15);
  assert.equal(proc.bellowsDirection, "press");
  assert.equal(proc._updateDirectionHysteresis(-0.08), "press");
  assert.equal(proc._updateDirectionHysteresis(-0.05), "turnaround");
});

test("invertPolarity flips bellows draw and press polarity", () => {
  const normal = new BellowsProcessor({ invertPolarity: false });
  const inverted = new BellowsProcessor({ invertPolarity: true });
  let normLast = null;
  let invLast = null;

  // Run one full 4s cycle then stop at the rising zero-crossing (t = 4.5s) where draw velocity peaks
  for (let i = 0; i <= 90; i += 1) {
    const ts = i * 50;
    const tSec = ts / 1000;
    const wave = Math.sin((2 * Math.PI * tSec) / 4.0);
    normLast = normal.process({ breathing: { upperTrace: [{ value: wave }] } }, ts);
    invLast = inverted.process({ breathing: { upperTrace: [{ value: wave }] } }, ts);
  }

  assert.equal(normLast.bellowsDirection, "draw");
  assert.equal(invLast.bellowsDirection, "press");
  assert.ok(normLast.bellowsPressure > 0.25);
  assert.ok(invLast.bellowsPressure < -0.25);
});

test("diaphragmatic lowerTrace raises diaphragmShare over upperTrace-only breathing", () => {
  const chestOnly = new BellowsProcessor();
  const bellyDeep = new BellowsProcessor();
  let cOut = null;
  let bOut = null;

  for (let i = 0; i < 60; i += 1) {
    const ts = i * 50;
    const s = Math.sin(i * 0.15);
    cOut = chestOnly.process({ breathing: { upperTrace: [{ value: s * 1.2 }] } }, ts);
    bOut = bellyDeep.process(
      {
        breathing: {
          upperTrace: [{ value: s * 0.4 }],
          lowerTrace: [{ value: s * 1.8 }],
        },
      },
      ts
    );
  }

  assert.equal(cOut.diaphragmShare, 0.35);
  assert.ok(bOut.diaphragmShare > 0.72);
});

test("gazeScalar maps cleanly into 5 reed columns with hysteresis", () => {
  const proc = new BellowsProcessor({ gazeAlpha: 1, mirrorX: false });
  const leftPts = makeSyntheticLandmarks({ irisOffset: -0.6, yawShift: -0.3 });
  const rightPts = makeSyntheticLandmarks({ irisOffset: 0.6, yawShift: 0.3 });

  const gLeft = computeGazeScalar(leftPts, false);
  const gRight = computeGazeScalar(rightPts, false);
  assert.ok(gLeft < 0.35);
  assert.ok(gRight > 0.65);

  const lOut = proc.process({ face: { landmarks: [{ value: leftPts }] } }, 100);
  assert.equal(lOut.reedColumn, 0);

  const rOut = proc.process({ face: { landmarks: [{ value: rightPts }] } }, 150);
  assert.equal(rOut.reedColumn, 4);

  // Near boundary 0.57, stays in column 4 until clearing hysteresis (0.57 - 0.008 = 0.562)
  assert.equal(proc._updateReedColumn(0.565), 4);
  assert.equal(proc._updateReedColumn(0.55), 3);
});

test("talking speech-artifact lock mutes air pressure surges and blocks mouth coupler", () => {
  const proc = new BellowsProcessor();
  const wideMouth = makeSyntheticLandmarks({ mar: 0.32 });

  // Warm breathing first
  for (let i = 0; i < 30; i += 1) {
    proc.process(
      {
        face: { landmarks: [{ value: makeSyntheticLandmarks({ mar: 0.05 }) }] },
        breathing: { upperTrace: [{ value: Math.sin(i * 0.2) }] },
      },
      i * 50
    );
  }

  // Trigger 6 frames of talking=true alongside sharp chest jitter and wide mouth
  let out = null;
  for (let i = 30; i < 36; i += 1) {
    out = proc.process(
      {
        face: {
          landmarks: [{ value: wideMouth }],
          talking: [{ detected: true }],
        },
        breathing: { upperTrace: [{ value: i * 1.5 }] },
      },
      i * 50
    );
  }

  assert.equal(out.talking, true);
  assert.equal(out.valveLockedBySpeech, true);
  assert.equal(out.bellowsPressure, 0);
  assert.equal(out.bellowsDirection, "turnaround");
  assert.equal(out.mouthCouplerActive, false);
});

test("open mouth without talking triggers hands-free mouthCouplerActive drone valve", () => {
  const proc = new BellowsProcessor();
  const wideMouth = makeSyntheticLandmarks({ mar: 0.3 });
  let out = null;
  for (let i = 0; i < 6; i += 1) {
    out = proc.process(
      {
        face: {
          landmarks: [{ value: wideMouth }],
          talking: [{ detected: false }],
        },
      },
      i * 50
    );
  }
  assert.equal(out.mouthCouplerActive, true);
  assert.ok(out.mouthApertureRatio > 0.22);
});

test("blink-on-reopen emits blinkPulse while suppressing 42ms native descent race and long holds", () => {
  const proc = new BellowsProcessor();
  const openPts = makeSyntheticLandmarks({ ear: 0.3 });
  const fallingPts = makeSyntheticLandmarks({ ear: 0.22 }); // < 0.25 floor
  const closedPts = makeSyntheticLandmarks({ ear: 0.16 }); // < 0.21 threshold

  proc.process({ face: { landmarks: [{ value: openPts }] } }, 100);
  // Native blinking spike during eyelid descent at ear 0.22 MUST NOT misfire
  const descent = proc.process(
    {
      face: {
        landmarks: [{ value: fallingPts }],
        blinking: [{ detected: true }],
      },
    },
    140
  );
  assert.equal(descent.blinkPulse, false);

  // Deliberate quick blink (< 620ms) emits blinkPulse on reopen
  proc.process({ face: { landmarks: [{ value: closedPts }] } }, 200);
  proc.process({ face: { landmarks: [{ value: closedPts }] } }, 360);
  const reopen = proc.process({ face: { landmarks: [{ value: openPts }] } }, 450);
  assert.equal(reopen.blinkPulse, true);

  // Long eye closure (>= 1100ms) fires blinkHold instead of blinkPulse
  proc.process({ face: { landmarks: [{ value: closedPts }] } }, 1000);
  const hold = proc.process({ face: { landmarks: [{ value: closedPts }] } }, 2200);
  assert.equal(hold.blinkHold, true);
  const afterHold = proc.process({ face: { landmarks: [{ value: openPts }] } }, 2250);
  assert.equal(afterHold.blinkPulse, false);
});

test("apnea / quiescent hold sets breathHold and preserves chamber steadiness", () => {
  const proc = new BellowsProcessor();
  for (let i = 0; i < 25; i += 1) {
    proc.process({ breathing: { upperTrace: [{ value: i * 0.2 }] } }, i * 50);
  }
  const sdkApnea = proc.process(
    { breathing: { upperTrace: [{ value: 5 }], apnea: [{ detected: true }] } },
    1300
  );
  assert.equal(sdkApnea.breathHold, true);
});

test("opt-in cardio pulseRate stays null below 40% confidence and emits >= 40%", () => {
  const proc = new BellowsProcessor();
  const lowConf = proc.process(
    { cardio: { pulseRate: [{ value: 78.4, confidence: 28, stable: false }] } },
    100
  );
  assert.equal(lowConf.pulseRate, null);

  const valid = proc.process(
    { cardio: { pulseRate: [{ value: 72.6, confidence: 64, stable: true }] } },
    150
  );
  assert.equal(valid.pulseRate, 72.6);
  assert.equal(valid.pulseConfidence, 64);
});

test("flatline breath signal drops steadiness toward 22 without NaN", () => {
  const proc = new BellowsProcessor();
  let last = null;
  for (let i = 0; i < 40; i += 1) {
    last = proc.process({ breathing: { upperTrace: [{ value: 1.5 }] } }, i * 50);
  }
  assert.equal(last.breathSteadiness, 22);
  assert.ok(Number.isFinite(last.bellowsPressure));
});

test("quiescent breath pause triggers breathHold after >= 900ms following active air", () => {
  const proc = new BellowsProcessor();
  for (let i = 0; i < 70; i += 1) {
    const tSec = (i * 50) / 1000;
    proc.process(
      { breathing: { upperTrace: [{ value: Math.sin((2 * Math.PI * tSec) / 3.5) }] } },
      i * 50
    );
  }
  let last = null;
  for (let ms = 3550; ms <= 6200; ms += 50) {
    last = proc.process({ breathing: { upperTrace: [{ value: 0 }] } }, ms);
  }
  assert.equal(last.breathHold, true);
});

test("mouth aperture coupler hysteresis holds until dropping below marReleaseThreshold", () => {
  const proc = new BellowsProcessor();
  const wide = makeSyntheticLandmarks({ mar: 0.28 });
  const middle = makeSyntheticLandmarks({ mar: 0.195 });
  const closed = makeSyntheticLandmarks({ mar: 0.06 });

  for (let i = 0; i < 5; i += 1) {
    proc.process({ face: { landmarks: [{ value: wide }] } }, i * 50);
  }
  const midOut = proc.process({ face: { landmarks: [{ value: middle }] } }, 300);
  assert.equal(midOut.mouthCouplerActive, true);

  let closedOut = null;
  for (let i = 0; i < 5; i += 1) {
    closedOut = proc.process({ face: { landmarks: [{ value: closed }] } }, 350 + i * 50);
  }
  assert.equal(closedOut.mouthCouplerActive, false);
});

test("setInvertPolarity mutates live polarity cleanly and reset restores neutral chamber", () => {
  const proc = new BellowsProcessor();
  proc.setInvertPolarity(true);
  assert.equal(proc.invertPolarity, true);
  proc.bellowsPressure = 0.72;
  proc.bellowsDirection = "draw";
  proc.reset();
  assert.equal(proc.bellowsPressure, 0);
  assert.equal(proc.bellowsDirection, "turnaround");
  assert.equal(proc.reedColumn, 2);
});

test("setCalibration shifts off-center gaze boundaries and scales EAR and MAR thresholds", () => {
  const proc = new BellowsProcessor({ gazeAlpha: 1, mirrorX: false });
  proc.setCalibration({ neutralGaze: 0.62, baselineEar: 0.25, baselineMar: 0.1 });

  assert.equal(proc.earBlinkThreshold, 0.2);
  assert.equal(proc.marThreshold, 0.24);
  assert.equal(proc.calibrated, true);

  // Off-center resting gaze at 0.62 lands cleanly in Center Column 2 (III · Mast)
  const out = proc.process(
    { rawScalars: { faceDetected: true, gazeRaw: 0.62, earRaw: 0.25, marRaw: 0.1 } },
    100
  );
  assert.equal(out.reedColumn, 2);

  // MAR of 0.22 stays closed under scaled 0.24 threshold
  let mouthClosed = null;
  for (let i = 0; i < 6; i += 1) {
    mouthClosed = proc.process(
      { rawScalars: { faceDetected: true, gazeRaw: 0.62, earRaw: 0.25, marRaw: 0.22 } },
      150 + i * 50
    );
  }
  assert.equal(mouthClosed.mouthCouplerActive, false);

  proc.resetCalibration();
  assert.equal(proc.neutralGaze, 0.5);
  assert.equal(proc.earBlinkThreshold, 0.21);
  assert.equal(proc.marThreshold, 0.22);
  assert.equal(proc.calibrated, false);
});

test("3s startCalibration computes medians ignoring brief blink outliers", () => {
  const proc = new BellowsProcessor({ gazeAlpha: 1, mirrorX: false });
  proc.startCalibration(0, 3000);

  let out = null;
  for (let i = 0; i <= 30; i += 1) {
    const ts = i * 100;
    const isBriefBlink = i === 10 || i === 11;
    out = proc.process(
      {
        rawScalars: {
          faceDetected: true,
          gazeRaw: 0.58,
          earRaw: isBriefBlink ? 0.12 : 0.28,
          marRaw: 0.06,
        },
      },
      ts
    );
  }

  assert.equal(out.calibration.active, false);
  assert.equal(out.calibration.calibrated, true);
  assert.equal(out.calibration.neutralGaze, 0.58);
  assert.equal(out.calibration.baselineEar, 0.28);
  assert.equal(out.calibration.earBlinkThreshold, 0.224);
  assert.equal(out.calibration.marThreshold, 0.2);
});

test("ghost-face pause guard silences pressure after >= 900ms missing face and resumes cleanly", () => {
  const proc = new BellowsProcessor();
  const facePts = makeSyntheticLandmarks({ ear: 0.3, mar: 0.05 });

  // Warm active breath WITH valid face
  for (let i = 0; i <= 40; i += 1) {
    const ts = i * 50;
    const wave = Math.sin((2 * Math.PI * (ts / 1000)) / 4);
    proc.process(
      {
        face: { landmarks: [{ value: facePts }] },
        breathing: { upperTrace: [{ value: wave }] },
      },
      ts
    );
  }

  // Face disappears for 1000ms while stale respiratory samples keep arriving
  let absentOut = null;
  for (let ts = 2100; ts <= 3100; ts += 100) {
    absentOut = proc.process(
      { breathing: { upperTrace: [{ value: ts * 0.01 }] } },
      ts
    );
  }
  assert.equal(absentOut.faceLostPaused, true);
  assert.equal(absentOut.bellowsPressure, 0);
  assert.equal(absentOut.bellowsDirection, "turnaround");
  assert.equal(absentOut.mouthCouplerActive, false);

  // Face returns -> guard clears cleanly
  const resumed = proc.process(
    {
      face: { landmarks: [{ value: facePts }] },
      breathing: { upperTrace: [{ value: 0.2 }] },
    },
    3200
  );
  assert.equal(resumed.faceLostPaused, false);
});

test("rawScalars offline reprocessing matches landmark column, mouth vent, and blink logic", () => {
  const lmProc = new BellowsProcessor({ gazeAlpha: 1, mirrorX: false });
  const rawProc = new BellowsProcessor({ gazeAlpha: 1, mirrorX: false });
  const openPts = makeSyntheticLandmarks({ ear: 0.31, irisOffset: 0.4, yawShift: 0.2, mar: 0.28 });
  const closedPts = makeSyntheticLandmarks({ ear: 0.16, irisOffset: 0.4, yawShift: 0.2, mar: 0.28 });

  let lmOut = null;
  let rawOut = null;
  for (let i = 0; i < 6; i += 1) {
    const ts = i * 60;
    lmOut = lmProc.process({ face: { landmarks: [{ value: openPts }] } }, ts);
    rawOut = rawProc.process(
      {
        rawScalars: {
          faceDetected: true,
          gazeRaw: lmOut.raw.gazeRaw,
          earRaw: lmOut.raw.earRaw,
          marRaw: lmOut.raw.marRaw,
        },
      },
      ts
    );
    assert.equal(rawOut.reedColumn, lmOut.reedColumn);
    assert.equal(rawOut.mouthCouplerActive, lmOut.mouthCouplerActive);
  }

  // Trigger quick blink through both paths
  lmOut = lmProc.process({ face: { landmarks: [{ value: closedPts }] } }, 400);
  rawOut = rawProc.process(
    { rawScalars: { faceDetected: true, gazeRaw: lmOut.raw.gazeRaw, earRaw: lmOut.raw.earRaw, marRaw: lmOut.raw.marRaw } },
    400
  );
  lmOut = lmProc.process({ face: { landmarks: [{ value: openPts }] } }, 550);
  rawOut = rawProc.process(
    { rawScalars: { faceDetected: true, gazeRaw: lmOut.raw.gazeRaw, earRaw: lmOut.raw.earRaw, marRaw: lmOut.raw.marRaw } },
    550
  );
  assert.equal(rawOut.blinkPulse, true);
  assert.equal(lmOut.blinkPulse, true);
});

test("tickCalibration cancels cleanly with note when 0 face frames arrive during 3s window", () => {
  const proc = new BellowsProcessor();
  proc.startCalibration(0, 3000);
  assert.equal(proc.tickCalibration(1500), false);
  assert.equal(proc.getCalibration(1500).active, true);

  assert.equal(proc.tickCalibration(3100), true);
  const status = proc.getCalibration(3100);
  assert.equal(status.active, false);
  assert.equal(status.calibrated, false);
  assert.match(status.note, /No face seen during 3s window/i);
});

test("frozen edge landmarks relax gaze toward neutral and suppress blink/mouth triggers until fresh frame", () => {
  const proc = new BellowsProcessor({ gazeAlpha: 1, mirrorX: false });
  proc.setCalibration({ neutralGaze: 0.519, baselineEar: 0.35, baselineMar: 0 });
  let out = null;
  for (let i = 0; i < 15; i += 1) {
    out = proc.process(
      {
        rawScalars: { faceDetected: true, gazeRaw: 0.7614, earRaw: 0.352, marRaw: 0.02 },
      },
      i * 33
    );
  }
  assert.equal(out.landmarksFrozen, true);
  assert.ok(out.gazeScalar < 0.7614);
  assert.equal(out.blinkPulse, false);
  assert.equal(out.mouthCouplerActive, false);

  const fresh = proc.process(
    {
      rawScalars: { faceDetected: true, gazeRaw: 0.53, earRaw: 0.348, marRaw: 0.02 },
    },
    15 * 33
  );
  assert.equal(fresh.landmarksFrozen, false);
});

test("steady open-mouth hold overrides false-positive visual talking while oscillating speech stays locked", () => {
  const proc = new BellowsProcessor();
  proc.setCalibration({ neutralGaze: 0.5, baselineEar: 0.35, baselineMar: 0 });

  // Hold mouth steadily open at MAR 0.35 for >= 420ms even while visual talking fires
  let holdOut = null;
  for (let i = 0; i < 14; i += 1) {
    holdOut = proc.process(
      {
        rawScalars: {
          faceDetected: true,
          gazeRaw: 0.5,
          earRaw: 0.35,
          marRaw: 0.35,
        },
        face: { talking: [{ detected: true }] },
        breathing: { upperTrace: [{ value: Math.sin(i * 0.25) }] },
      },
      i * 40
    );
  }
  assert.equal(holdOut.mouthCouplerActive, true);
  assert.equal(holdOut.talking, false);

  // Oscillating speech with talking=true locks pressure at 0 and blocks mouth coupler
  const speechProc = new BellowsProcessor();
  speechProc.setCalibration({ neutralGaze: 0.5, baselineEar: 0.35, baselineMar: 0 });
  const marPattern = [0.04, 0.32, 0.05, 0.29, 0.06, 0.34, 0.04, 0.28, 0.05, 0.31, 0.04, 0.3];
  let speechOut = null;
  for (let i = 0; i < marPattern.length; i += 1) {
    speechOut = speechProc.process(
      {
        rawScalars: {
          faceDetected: true,
          gazeRaw: 0.5,
          earRaw: 0.35,
          marRaw: marPattern[i],
        },
        face: { talking: [{ detected: true }] },
        breathing: { upperTrace: [{ value: i * 0.8 }] },
      },
      i * 45
    );
  }
  assert.equal(speechOut.talking, true);
  assert.equal(speechOut.mouthCouplerActive, false);
  assert.equal(speechOut.bellowsPressure, 0);
});

test("high-EAR blink calibration bridges brief 100ms pops and fires blinkHold at >= 850ms", () => {
  const proc = new BellowsProcessor();
  proc.setCalibration({ neutralGaze: 0.5, baselineEar: 0.35, baselineMar: 0 });
  assert.equal(proc.earBlinkThreshold, 0.28);

  let holdFired = false;
  let pulseFired = false;
  const timeline = [
    { ts: 0, ear: 0.255 },
    { ts: 150, ear: 0.255 },
    { ts: 300, ear: 0.255 },
    { ts: 400, ear: 0.29 }, // 100ms flicker above 0.28 threshold (< 180ms bridge)
    { ts: 460, ear: 0.255 },
    { ts: 650, ear: 0.255 },
    { ts: 860, ear: 0.255 },
  ];
  for (const step of timeline) {
    const out = proc.process(
      {
        rawScalars: { faceDetected: true, gazeRaw: 0.5, earRaw: step.ear, marRaw: 0.02 },
        breathing: { lowerTrace: [{ value: step.ts === 300 ? 916.36 : 0.4 }] },
      },
      step.ts
    );
    if (out.blinkHold) holdFired = true;
    if (out.blinkPulse) pulseFired = true;
    if (step.ts === 300) {
      assert.equal(out.raw.lower, null);
    }
  }
  assert.equal(holdFired, true);
  assert.equal(pulseFired, false);
});

test("relative pre-dip + reopen-rebound catches subtle 960x540 closed-eye holds while ignoring downward gaze shifts", () => {
  const proc = new BellowsProcessor();
  // Calibrated wide-eyed at 0.302 (static threshold 0.242), then user looks down at screen (open EAR ~0.276)
  proc.setCalibration({ neutralGaze: 0.54, baselineEar: 0.302, baselineMar: 0 });
  for (let i = 0; i < 20; i += 1) {
    const out = proc.process(
      { rawScalars: { faceDetected: true, gazeRaw: 0.54, earRaw: 0.276, marRaw: 0.01 } },
      i * 50
    );
    assert.equal(out.blinkHold, false);
  }

  // User closes eyes for ~900ms: EAR dips to 0.250 (above static 0.242, -0.026 below local 0.276) + 1 dropped face frame, then reopens to 0.274
  let holdOnReopen = false;
  for (let ms = 1000; ms <= 1850; ms += 50) {
    const dropped = ms === 1400;
    const out = proc.process(
      dropped
        ? { rawScalars: { faceDetected: false } }
        : { rawScalars: { faceDetected: true, gazeRaw: 0.54, earRaw: 0.25, marRaw: 0.01 } },
      ms
    );
    if (out.blinkHold) holdOnReopen = true;
  }
  const reopenOut = proc.process(
    { rawScalars: { faceDetected: true, gazeRaw: 0.54, earRaw: 0.274, marRaw: 0.01 } },
    1920
  );
  if (reopenOut.blinkHold) holdOnReopen = true;
  assert.equal(holdOnReopen, true);

  // Looking further down at EAR 0.252 for >3.0s without rebounding adapts baseline and NEVER false-fires blinkHold
  let falseHold = false;
  for (let ms = 2200; ms <= 5600; ms += 50) {
    const out = proc.process(
      { rawScalars: { faceDetected: true, gazeRaw: 0.54, earRaw: 0.252, marRaw: 0.01 } },
      ms
    );
    if (out.blinkHold) falseHold = true;
  }
  assert.equal(falseHold, false);
});

test("asymmetric breath history + fast valve release reaches silent turnaround in <=250ms on Etude rest", () => {
  const proc = new BellowsProcessor();
  // Simulate 6s of asymmetric deep exhale (+8 -> -4.5) then inhale (-4.5 -> -0.45) that leaves a steep -1.1/s 8s OLS slope
  let u = 8.0;
  for (let ms = 0; ms < 6000; ms += 33) {
    if (ms < 3500) u -= 0.118; // deep exhale down to ~-4.5
    else u += 0.053; // partial inhale back to ~-0.45
    proc.process({ breathing: { upperTrace: [{ value: u }] } }, ms);
  }
  assert.equal(proc.bellowsDirection, "draw");

  // Player suddenly freezes chest for an Etude Rest bar (tiny +/-0.03 camera noise)
  let firstTurnaroundMs = null;
  for (let ms = 6000; ms <= 6800; ms += 33) {
    const jitter = ((ms / 33) % 2 === 0 ? 1 : -1) * 0.03;
    const out = proc.process({ breathing: { upperTrace: [{ value: u + jitter }] } }, ms);
    if (firstTurnaroundMs === null && out.bellowsDirection === "turnaround") {
      firstTurnaroundMs = ms - 6000;
    }
  }
  assert.ok(
    firstTurnaroundMs !== null && firstTurnaroundMs <= 250,
    `expected turnaround <=250ms after chest freeze, got ${firstTurnaroundMs}ms`
  );
});

test("compensates SmartSpectra ~2s AC high-pass exponential relaxation on empty-lung Etude rests", () => {
  const proc = new BellowsProcessor();
  // 3.5s inhale up to +8.0, then 3.5s exhale down to -5.4 (matching live-sitting-v6 Bars 1-2)
  let u = 0;
  for (let ms = 0; ms < 7000; ms += 33) {
    if (ms < 3500) u += 0.075;
    else u -= 0.126;
    proc.process({ breathing: { upperTrace: [{ value: u }] } }, ms);
  }
  assert.equal(proc.bellowsDirection, "press");

  // 3.0s motionless empty-lung rest: chest freezes for ~200ms at bottom of exhale, then native AC high-pass relaxes u toward 0 (tau = 2.05s)
  const uStart = u; // ~ -5.4
  let leakFrames = 0;
  let evaluated = 0;
  for (let ms = 7000; ms <= 10000; ms += 33) {
    const dtSec = Math.max(0, (ms - 7200) / 1000);
    const uAc = uStart * Math.exp(-dtSec / 2.05);
    const out = proc.process({ breathing: { upperTrace: [{ value: uAc }] } }, ms);
    if (ms - 7000 >= 450) {
      evaluated += 1;
      if (out.bellowsDirection !== "turnaround") leakFrames += 1;
    }
  }
  assert.equal(leakFrames, 0, `expected 0 AC-relaxation fake-DRAW frames across ${evaluated} rest frames`);
});
