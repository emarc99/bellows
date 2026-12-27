// Pure, scale-invariant SmartSpectra free-reed bellows & hands-free control processor.
// Zero native SDK dependency so unit tests and browser/replay simulation share identical physics.

const LEFT_EYE_CORNERS = [33, 133];
const LEFT_EYE_VERT = [
  [159, 145],
  [160, 144],
];
const RIGHT_EYE_CORNERS = [263, 362];
const RIGHT_EYE_VERT = [
  [386, 374],
  [385, 373],
];
const LEFT_IRIS = 468;
const RIGHT_IRIS = 473;
const NOSE_TIP = 1;
const CHEEK_A = 234;
const CHEEK_B = 454;

// Inner lip vertical opening & mouth corners (MediaPipe 478-landmark indices)
const LIP_UPPER = 13;
const LIP_LOWER = 14;
const MOUTH_LEFT = 78;
const MOUTH_RIGHT = 308;

const SILHOUETTE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288,
  397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136,
  172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

const COLUMN_OFFSETS = [-0.070, -0.026, 0.026, 0.070];
const COLUMN_HYSTERESIS = 0.008;

function dist(a, b) {
  const dx = (a?.x ?? 0) - (b?.x ?? 0);
  const dy = (a?.y ?? 0) - (b?.y ?? 0);
  return Math.hypot(dx, dy);
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function percentile(sortedArr, q) {
  if (sortedArr.length === 0) return 0;
  const idx = clamp(q, 0, 1) * (sortedArr.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sortedArr[lo];
  const frac = idx - lo;
  return sortedArr[lo] * (1 - frac) + sortedArr[hi] * frac;
}

export function computeEarFromEye(pts, corners, verts) {
  if (!pts || pts.length <= Math.max(corners[1], verts[1][1])) return null;
  const width = dist(pts[corners[0]], pts[corners[1]]);
  if (width <= 1e-6) return null;
  const v1 = dist(pts[verts[0][0]], pts[verts[0][1]]);
  const v2 = dist(pts[verts[1][0]], pts[verts[1][1]]);
  return (v1 + v2) / (2 * width);
}

export function computeMeanEar(pts) {
  const left = computeEarFromEye(pts, LEFT_EYE_CORNERS, LEFT_EYE_VERT);
  const right = computeEarFromEye(pts, RIGHT_EYE_CORNERS, RIGHT_EYE_VERT);
  if (left !== null && right !== null) return (left + right) / 2;
  return left ?? right;
}

export function computeMouthApertureRatio(pts) {
  if (!pts || pts.length <= Math.max(LIP_UPPER, LIP_LOWER, MOUTH_LEFT, MOUTH_RIGHT)) {
    return null;
  }
  const width = dist(pts[MOUTH_LEFT], pts[MOUTH_RIGHT]);
  if (width <= 1e-6) return null;
  const opening = dist(pts[LIP_UPPER], pts[LIP_LOWER]);
  return opening / width;
}

export function computeGazeScalar(pts, mirrorX = true) {
  if (!pts || pts.length <= CHEEK_B) return null;
  const samples = [];

  if (pts.length > RIGHT_IRIS) {
    const lSpan = pts[LEFT_EYE_CORNERS[1]].x - pts[LEFT_EYE_CORNERS[0]].x;
    if (Math.abs(lSpan) > 1e-6) {
      samples.push((pts[LEFT_IRIS].x - pts[LEFT_EYE_CORNERS[0]].x) / lSpan);
    }
    const rSpan = pts[RIGHT_EYE_CORNERS[1]].x - pts[RIGHT_EYE_CORNERS[0]].x;
    if (Math.abs(rSpan) > 1e-6) {
      samples.push((pts[RIGHT_EYE_CORNERS[1]].x - pts[RIGHT_IRIS].x) / rSpan);
    }
  }

  const irisRatio =
    samples.length > 0
      ? samples.reduce((acc, v) => acc + clamp(v, 0, 1), 0) / samples.length
      : 0.5;

  const cA = pts[CHEEK_A].x;
  const cB = pts[CHEEK_B].x;
  const cheekSpan = cB - cA;
  let yawRatio = 0.5;
  if (Math.abs(cheekSpan) > 1e-6) {
    yawRatio = clamp((pts[NOSE_TIP].x - cA) / cheekSpan, 0, 1);
  }

  const raw = clamp(0.5 + (irisRatio - 0.5) * 0.95 + (yawRatio - 0.5) * 0.55, 0, 1);
  return mirrorX ? 1 - raw : raw;
}

export function extractSilhouette(pts) {
  if (!pts || pts.length <= CHEEK_B) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const idx of SILHOUETTE_OVAL) {
    const p = pts[idx];
    if (!p) continue;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const spanX = Math.max(maxX - minX, 1e-6);
  const spanY = Math.max(maxY - minY, 1e-6);
  return SILHOUETTE_OVAL.map((idx) => {
    const p = pts[idx];
    return {
      x: Number(((p.x - minX) / spanX).toFixed(3)),
      y: Number(((p.y - minY) / spanY).toFixed(3)),
    };
  });
}

export function olsDetrend(samples) {
  const n = samples.length;
  if (n < 6) {
    return { detrended: [], range: 0, slopePerSec: 0 };
  }

  const t0 = samples[0].ts;
  const timesSec = new Array(n);
  let meanT = 0;
  let meanY = 0;

  for (let i = 0; i < n; i += 1) {
    const tSec = (samples[i].ts - t0) / 1000;
    timesSec[i] = tSec;
    meanT += tSec;
    meanY += samples[i].value;
  }
  meanT /= n;
  meanY /= n;

  let covTY = 0;
  let varT = 0;
  for (let i = 0; i < n; i += 1) {
    const dt = timesSec[i] - meanT;
    covTY += dt * (samples[i].value - meanY);
    varT += dt * dt;
  }

  const slope = varT > 1e-9 ? covTY / varT : 0;
  const intercept = meanY - slope * meanT;

  const detrended = new Array(n);
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < n; i += 1) {
    const residual = samples[i].value - (intercept + slope * timesSec[i]);
    detrended[i] = residual;
    if (residual < minV) minV = residual;
    if (residual > maxV) maxV = residual;
  }

  return { detrended, range: maxV - minV, slopePerSec: slope };
}

export const BREATH_VEL_WINDOW_MS = 260;
export const BREATH_STILL_WINDOW_MS = 450;
export const BREATH_INSTANT_FREEZE_MS = 140;
export const BREATH_INSTANT_FREEZE_SPAN = 0.085;
export const BREATH_STILL_SPAN = 0.46;
export const BREATH_RAW_FREEZE_SPAN = 0.22;
export const BREATH_VEL_DEADBAND = 0.68;
export const BREATH_VEL_FULLSCALE = 2.0;
export const BREATH_DRIFT_WINDOW_MS = 8000;
export const BREATH_DRIFT_MIN_SPAN_MS = 5500;
// SmartSpectra's native upperTrace applies an ~2.0s AC high-pass filter; holding breath at
// deep lung deflection (|uCentered| >= 2.6) relaxes u toward equilibrium at -u / tau.
export const BREATH_AC_RELAX_TAU_SEC = 1.65;

/**
 * Estimate true monotonic exposure drift across an 8s buffer without mistaking an
 * asymmetric breath wave for camera drift: requires both halves of the buffer to share
 * the same drift sign (>= 0.18 units/s each) before returning the full-window OLS slope.
 */
export function estimateMonotonicDrift(samples) {
  if (!samples || samples.length < 12) return 0;
  const tStart = samples[0].ts;
  const tEnd = samples[samples.length - 1].ts;
  if (tEnd - tStart < BREATH_DRIFT_MIN_SPAN_MS) return 0;
  const tMid = (tStart + tEnd) * 0.5;
  const firstHalf = [];
  const secondHalf = [];
  for (let i = 0; i < samples.length; i += 1) {
    if (samples[i].ts <= tMid) firstHalf.push(samples[i]);
    else secondHalf.push(samples[i]);
  }
  if (firstHalf.length < 6 || secondHalf.length < 6) return 0;
  const s1 = olsDetrend(firstHalf).slopePerSec;
  const s2 = olsDetrend(secondHalf).slopePerSec;
  if (s1 * s2 <= 0 || Math.min(Math.abs(s1), Math.abs(s2)) < 0.18) return 0;
  return olsDetrend(samples).slopePerSec;
}

/**
 * Physical stillness-gated breath pressure from chest samples ({ts, value}).
 * Compensates both monotonic exposure drift and SmartSpectra's internal ~1.85s AC high-pass
 * relaxation when holding breath at empty or full lungs (|uCentered| > 0.45 returning toward 0).
 */
export function computeBreathPressure(
  samples,
  nowMs,
  polarity = 1,
  driftSlopePerSec = 0,
  uCentered = 0,
  acHoldActive = false
) {
  if (!samples || samples.length < 4) return 0;
  const instantCut = nowMs - BREATH_INSTANT_FREEZE_MS;
  const velCut = nowMs - BREATH_VEL_WINDOW_MS;
  const stillCut = nowMs - BREATH_STILL_WINDOW_MS;
  const drift = Number.isFinite(driftSlopePerSec) ? driftSlopePerSec : 0;
  let first = null;
  const last = samples[samples.length - 1];
  const tRef = last.ts;
  let rawMin = Infinity;
  let rawMax = -Infinity;
  let instantMin = Infinity;
  let instantMax = -Infinity;
  let instantCount = 0;
  let velCount = 0;
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const s = samples[i];
    if (s.ts < stillCut) break;
    if (s.value < rawMin) rawMin = s.value;
    if (s.value > rawMax) rawMax = s.value;
    if (s.ts >= instantCut) {
      if (s.value < instantMin) instantMin = s.value;
      if (s.value > instantMax) instantMax = s.value;
      instantCount += 1;
    }
    if (s.ts >= velCut) {
      first = s;
      velCount += 1;
    }
  }
  if (instantCount >= 4 && instantMax - instantMin < BREATH_INSTANT_FREEZE_SPAN) {
    return 0;
  }
  if (!first || velCount < 4 || rawMax - rawMin < BREATH_RAW_FREEZE_SPAN) {
    return 0;
  }
  const dt = Math.max((last.ts - first.ts) / 1000, 0.05);
  const rawVel = (last.value - first.value) / dt - drift;
  let acSlope = 0;
  if (
    acHoldActive &&
    Number.isFinite(uCentered) &&
    Math.abs(uCentered) >= 0.85 &&
    uCentered * rawVel < 0
  ) {
    const maxAc = Math.abs(uCentered) / BREATH_AC_RELAX_TAU_SEC;
    acSlope = -Math.sign(uCentered) * Math.min(Math.abs(rawVel), maxAc);
  }
  const totalDrift = drift + acSlope;
  let min = Infinity;
  let max = -Infinity;
  for (let i = samples.length - 1; i >= 0; i -= 1) {
    const s = samples[i];
    if (s.ts < stillCut) break;
    const adj = s.value - totalDrift * ((s.ts - tRef) / 1000);
    if (adj < min) min = adj;
    if (adj > max) max = adj;
  }
  if (max - min < BREATH_STILL_SPAN) {
    return 0;
  }
  const vel = (rawVel - acSlope) * polarity;
  const mag = Math.max(0, Math.abs(vel) - BREATH_VEL_DEADBAND);
  if (mag === 0) return 0;
  return clamp((Math.sign(vel) * mag) / BREATH_VEL_FULLSCALE, -1, 1);
}

export class BellowsProcessor {
  constructor(options = {}) {
    this.mirrorX = options.mirrorX ?? true;
    this.invertPolarity = Boolean(options.invertPolarity);
    this.breathWindowMs = options.breathWindowMs ?? 4000;
    this.baseEarBlinkThreshold = options.earBlinkThreshold ?? 0.21;
    this.baseNativeBlinkEarFloor = options.nativeBlinkEarFloor ?? 0.25;
    this.minBlinkGapMs = options.minBlinkGapMs ?? 360;
    this.maxQuickBlinkMs = options.maxQuickBlinkMs ?? 520;
    this.longBlinkMs = options.longBlinkMs ?? 850;
    this.reopenLongBlinkMinMs = options.reopenLongBlinkMinMs ?? 620;
    this.maxLongBlinkHoldMs = options.maxLongBlinkHoldMs ?? 2800;
    this.relativeBlinkDip = options.relativeBlinkDip ?? 0.024;
    this.relativeBlinkRebound = options.relativeBlinkRebound ?? 0.018;
    this.blinkGapBridgeMs = options.blinkGapBridgeMs ?? 180;
    this.blinkFaceLossBridgeMs = options.blinkFaceLossBridgeMs ?? 380;
    this.talkingOnsetFrames = options.talkingOnsetFrames ?? 5;
    this.talkingHoldMs = options.talkingHoldMs ?? 900;
    this.baseMarThreshold = options.marThreshold ?? 0.22;
    this.baseMarReleaseThreshold = options.marReleaseThreshold ?? 0.18;
    this.marOnsetFrames = options.marOnsetFrames ?? 4;
    this.gazeAlpha = options.gazeAlpha ?? 0.40;
    this.pulseConfidenceMin = options.pulseConfidenceMin ?? 40;
    this.missingFacePauseMs = options.missingFacePauseMs ?? 900;
    this.reset();
  }

  setInvertPolarity(invert) {
    this.invertPolarity = Boolean(invert);
  }

  startCalibration(nowMs = Date.now(), durationMs = 3000) {
    this.calibratingUntilMs = nowMs + durationMs;
    this.calibrationNote = "";
    this._calGaze = [];
    this._calEar = [];
    this._calMar = [];
  }

  setCalibration({ neutralGaze, baselineEar, baselineMar } = {}) {
    if (typeof neutralGaze === "number" && Number.isFinite(neutralGaze)) {
      this.neutralGaze = Number(clamp(neutralGaze, 0.25, 0.75).toFixed(3));
    }
    if (typeof baselineEar === "number" && Number.isFinite(baselineEar) && baselineEar > 0.1) {
      this.baselineEar = Number(baselineEar.toFixed(3));
      this.earBlinkThreshold = Number(clamp(baselineEar * 0.80, 0.16, 0.295).toFixed(3));
      this.nativeBlinkEarFloor = Number(clamp(this.earBlinkThreshold + 0.03, 0.20, 0.33).toFixed(3));
    }
    if (typeof baselineMar === "number" && Number.isFinite(baselineMar) && baselineMar >= 0) {
      this.baselineMar = Number(baselineMar.toFixed(3));
      this.marThreshold = Number(clamp(Math.max(0.2, baselineMar + 0.14), 0.2, 0.42).toFixed(3));
      this.marReleaseThreshold = Number(clamp(this.marThreshold - 0.04, 0.14, 0.38).toFixed(3));
    }
    this.calibrated = true;
    this.calibrationNote = "";
    this.calibratingUntilMs = null;
    this._calGaze = [];
    this._calEar = [];
    this._calMar = [];
  }

  resetCalibration() {
    this.neutralGaze = 0.5;
    this.baselineEar = null;
    this.baselineMar = null;
    this.calibrated = false;
    this.calibrationNote = "";
    this.calibratingUntilMs = null;
    this._calGaze = [];
    this._calEar = [];
    this._calMar = [];
    this.earBlinkThreshold = this.baseEarBlinkThreshold;
    this.nativeBlinkEarFloor = this.baseNativeBlinkEarFloor;
    this.marThreshold = this.baseMarThreshold;
    this.marReleaseThreshold = this.baseMarReleaseThreshold;
  }

  tickCalibration(nowMs = Date.now()) {
    if (this.calibratingUntilMs === null || nowMs < this.calibratingUntilMs) {
      return false;
    }
    if (this._calGaze.length >= 5) {
      const sortedGaze = [...this._calGaze].sort((a, b) => a - b);
      const calPayload = { neutralGaze: percentile(sortedGaze, 0.5) };
      if (this._calEar.length >= 5) {
        const sortedEar = [...this._calEar].sort((a, b) => a - b);
        calPayload.baselineEar = percentile(sortedEar, 0.5);
      }
      if (this._calMar.length >= 5) {
        const sortedMar = [...this._calMar].sort((a, b) => a - b);
        calPayload.baselineMar = percentile(sortedMar, 0.5);
      }
      this.setCalibration(calPayload);
      return true;
    }
    this.calibratingUntilMs = null;
    this._calGaze = [];
    this._calEar = [];
    this._calMar = [];
    this.calibrationNote = "No face seen during 3s window — center face & upper chest, then retry.";
    return true;
  }

  getCalibration(nowMs = Date.now()) {
    return {
      active: this.calibratingUntilMs !== null,
      calibrated: this.calibrated,
      remainingMs:
        this.calibratingUntilMs !== null ? Math.max(0, this.calibratingUntilMs - nowMs) : 0,
      neutralGaze: this.neutralGaze,
      baselineEar: this.baselineEar,
      baselineMar: this.baselineMar,
      earBlinkThreshold: this.earBlinkThreshold,
      marThreshold: this.marThreshold,
      note: this.calibrationNote,
    };
  }

  reset() {
    this.upperSamples = [];
    this.driftSamples = [];
    this.lowerSamples = [];
    this.bellowsPosition = 0.5;
    this.bellowsPressure = 0;
    this.bellowsDirection = "turnaround";
    this.lastPressureUpdateMs = null;
    this.lastBreathSteadiness = 55;
    this.hasComputedBreath = false;
    this.latestBreathRate = null;
    this.latestBreathConfidence = 0;
    this.diaphragmShare = 0.35;
    this.quiescentSinceMs = null;
    this.turnaroundSinceMs = null;
    this.acHoldLatched = false;
    this.hadActiveAir = false;

    this.gazeEma = 0.5;
    this.reedColumn = 2;

    this.lastEar = null;
    this.earOpenHistory = [];
    this.preBlinkEar = null;
    this.minClosedEar = null;
    this.wasLowEar = false;
    this.eyesClosedSinceMs = null;
    this.lastLowEarMs = null;
    this.longBlinkFired = false;
    this.lastBlinkEmitMs = -Infinity;

    this.talkingStreak = 0;
    this.lastTalkingMs = -Infinity;
    this.talking = false;

    this.marEma = 0;
    this.marHistory = [];
    this.mouthOpenSinceMs = null;
    this.marOpenStreak = 0;
    this.mouthCouplerActive = false;

    this.lastLandmarkSig = null;
    this.lastLandmarkTs = null;
    this.frozenLandmarkStreak = 0;
    this.landmarksFrozen = false;

    this.latestPulseRate = null;
    this.latestPulseConfidence = 0;
    this.latestPulseStable = false;
    this.lastSilhouette = null;

    this.lastFaceDetectedMs = null;
    this.faceLostPaused = false;
    this.resetCalibration();
  }

  _updateReedColumn(gazeScalar) {
    const bounds = COLUMN_OFFSETS.map((off) => clamp(this.neutralGaze + off, 0.08, 0.92));
    let col = this.reedColumn;
    while (col > 0 && gazeScalar < bounds[col - 1] - COLUMN_HYSTERESIS) {
      col -= 1;
    }
    while (col < bounds.length && gazeScalar > bounds[col] + COLUMN_HYSTERESIS) {
      col += 1;
    }
    this.reedColumn = col;
    return col;
  }

  _updateDirectionHysteresis(pressure) {
    const dir = this.bellowsDirection;
    if (dir === "turnaround") {
      if (pressure >= 0.11) return "draw";
      if (pressure <= -0.11) return "press";
      return "turnaround";
    }
    if (dir === "draw") {
      if (pressure <= -0.11) return "press";
      if (pressure < 0.07) return "turnaround";
      return "draw";
    }
    if (pressure >= 0.11) return "draw";
    if (pressure > -0.07) return "turnaround";
    return "press";
  }

  process(decodedMetrics, nowMs = Date.now()) {
    const m = decodedMetrics || {};
    let faceDetected = false;
    let blinkPulse = false;
    let blinkHold = false;
    let closedDurationOnFrame = 0;
    let earRaw = null;
    let gazeRaw = null;
    let marRaw = null;
    let explicitLandmarkTs = null;

    // 1. Face Landmarks (or rawScalars during offline reprocessing):
    //    EAR blink-on-reopen, scale-invariant Gaze Column, Mouth Aperture Coupler, Silhouette
    const landmarkFrames = m.face?.landmarks || [];
    if (landmarkFrames.length > 0) {
      const latest = landmarkFrames[landmarkFrames.length - 1];
      const pts = latest?.value || [];
      if (typeof latest?.timestamp === "number" && latest.timestamp > 0) {
        explicitLandmarkTs = latest.timestamp;
      }
      if (pts.length >= 468) {
        faceDetected = true;
        earRaw = computeMeanEar(pts);
        gazeRaw = computeGazeScalar(pts, this.mirrorX);
        marRaw = computeMouthApertureRatio(pts);
        this.lastSilhouette = extractSilhouette(pts);
      }
    } else if (m.rawScalars) {
      faceDetected = Boolean(m.rawScalars.faceDetected);
      if (typeof m.rawScalars.timestamp === "number" && m.rawScalars.timestamp > 0) {
        explicitLandmarkTs = m.rawScalars.timestamp;
      }
      if (faceDetected) {
        earRaw =
          typeof m.rawScalars.earRaw === "number" && Number.isFinite(m.rawScalars.earRaw)
            ? m.rawScalars.earRaw
            : null;
        gazeRaw =
          typeof m.rawScalars.gazeRaw === "number" && Number.isFinite(m.rawScalars.gazeRaw)
            ? m.rawScalars.gazeRaw
            : null;
        marRaw =
          typeof m.rawScalars.marRaw === "number" && Number.isFinite(m.rawScalars.marRaw)
            ? m.rawScalars.marRaw
            : null;
      }
    }

    if (faceDetected) {
      this.lastFaceDetectedMs = nowMs;
      this.faceLostPaused = false;

      const sig = `${gazeRaw !== null ? gazeRaw.toFixed(4) : "n"}|${
        earRaw !== null ? earRaw.toFixed(4) : "n"
      }|${marRaw !== null ? marRaw.toFixed(4) : "n"}`;
      const sameSig = sig === this.lastLandmarkSig;
      const sameExplicitTs =
        explicitLandmarkTs !== null &&
        this.lastLandmarkTs !== null &&
        explicitLandmarkTs === this.lastLandmarkTs;
      if (sameSig || sameExplicitTs) {
        this.frozenLandmarkStreak += 1;
      } else {
        this.frozenLandmarkStreak = 1;
        this.lastLandmarkSig = sig;
      }
      this.lastLandmarkTs = explicitLandmarkTs;
      const isEdgeGaze = gazeRaw !== null && Math.abs(gazeRaw - this.neutralGaze) >= 0.095;
      this.landmarksFrozen = this.frozenLandmarkStreak >= 12 && (isEdgeGaze || sameExplicitTs);

      if (this.landmarksFrozen) {
        // Edge-cone tracker froze on stale coordinates: relax gaze smoothly toward neutral
        // and skip calibration, blink, and mouth-vent triggers until fresh landmarks arrive.
        this.gazeEma = this.gazeEma * 0.9 + this.neutralGaze * 0.1;
        this._updateReedColumn(this.gazeEma);
        this.mouthOpenSinceMs = null;
        this.marOpenStreak = 0;
        this.mouthCouplerActive = false;
      } else {
        if (this.calibratingUntilMs !== null) {
          if (gazeRaw !== null) this._calGaze.push(gazeRaw);
          if (earRaw !== null) this._calEar.push(earRaw);
          if (marRaw !== null) this._calMar.push(marRaw);
        }

        if (earRaw !== null) {
          this.lastEar = earRaw;
          // Local 1.6s rolling open-eye reference (150ms..1600ms ago) adapts to downward screen gaze
          // while catching real ~0.022-0.045 closed-eyelid dips on 960x540 webcams.
          const recentOpen = this.earOpenHistory
            .filter((s) => nowMs - s.ts <= 1600 && nowMs - s.ts >= 120)
            .map((s) => s.ear)
            .sort((a, b) => a - b);
          const localOpenEar =
            recentOpen.length >= 6 ? percentile(recentOpen, 0.65) : null;
          const activeRefEar =
            this.eyesClosedSinceMs !== null && this.preBlinkEar !== null
              ? this.preBlinkEar
              : localOpenEar;
          const relativeCloseThresh =
            activeRefEar !== null ? activeRefEar - this.relativeBlinkDip : -Infinity;
          const effectiveCloseThresh = Math.max(this.earBlinkThreshold, relativeCloseThresh);
          const releaseThresh =
            activeRefEar !== null
              ? Math.max(this.earBlinkThreshold, activeRefEar - this.relativeBlinkDip * 0.55)
              : this.earBlinkThreshold;

          const isLow =
            this.eyesClosedSinceMs !== null
              ? earRaw < releaseThresh
              : earRaw < effectiveCloseThresh;

          if (isLow) {
            if (!this.wasLowEar) {
              const canBridge =
                this.eyesClosedSinceMs !== null &&
                this.lastLowEarMs !== null &&
                nowMs - this.lastLowEarMs < this.blinkGapBridgeMs;
              if (!canBridge) {
                this.eyesClosedSinceMs = nowMs;
                this.preBlinkEar = localOpenEar;
                this.minClosedEar = earRaw;
                this.longBlinkFired = false;
              }
            }
            if (this.minClosedEar === null || earRaw < this.minClosedEar) {
              this.minClosedEar = earRaw;
            }
            this.lastLowEarMs = nowMs;
            closedDurationOnFrame = nowMs - this.eyesClosedSinceMs;

            if (closedDurationOnFrame > this.maxLongBlinkHoldMs) {
              // Sustained downward gaze shift (>2.8s without rebound): re-seed open baseline instead of false-firing
              this.eyesClosedSinceMs = null;
              this.lastLowEarMs = null;
              this.preBlinkEar = null;
              this.minClosedEar = null;
              this.wasLowEar = false;
              this.longBlinkFired = false;
              this.earOpenHistory = [{ ts: nowMs, ear: earRaw }];
            } else {
              // Deep closure below static calibrated threshold fires immediately at >= 850ms
              const deepClosed = earRaw < this.earBlinkThreshold;
              if (!this.longBlinkFired && deepClosed && closedDurationOnFrame >= this.longBlinkMs) {
                blinkHold = true;
                this.longBlinkFired = true;
              }
              this.wasLowEar = true;
            }
          } else {
            this.earOpenHistory.push({ ts: nowMs, ear: earRaw });
            while (
              this.earOpenHistory.length > 0 &&
              nowMs - this.earOpenHistory[0].ts > 2000
            ) {
              this.earOpenHistory.shift();
            }

            if (this.eyesClosedSinceMs !== null) {
              const elapsedSinceStart = nowMs - this.eyesClosedSinceMs;
              const gapSinceLow =
                this.lastLowEarMs !== null ? nowMs - this.lastLowEarMs : Infinity;
              const rebound =
                this.minClosedEar !== null ? earRaw - this.minClosedEar : 0;
              const clearReopen =
                elapsedSinceStart >= this.reopenLongBlinkMinMs &&
                rebound >= this.relativeBlinkRebound;
              if (!clearReopen && elapsedSinceStart >= 260 && gapSinceLow < this.blinkGapBridgeMs) {
                // Bridge brief >= 260ms eyelid jitter pops above threshold (< 180ms)
                closedDurationOnFrame = elapsedSinceStart;
              } else {
                const finalizedDuration =
                  elapsedSinceStart >= 260 && this.lastLowEarMs !== null
                    ? this.lastLowEarMs - this.eyesClosedSinceMs
                    : elapsedSinceStart;
                closedDurationOnFrame = finalizedDuration;
                if (
                  !this.longBlinkFired &&
                  finalizedDuration >= this.reopenLongBlinkMinMs &&
                  finalizedDuration <= this.maxLongBlinkHoldMs &&
                  rebound >= this.relativeBlinkRebound &&
                  this.minClosedEar !== null &&
                  this.minClosedEar < Math.max(this.earBlinkThreshold + 0.025, 0.282)
                ) {
                  // Relative closed-eye hold (0.62s..2.8s) confirmed by clean reopen rebound
                  blinkHold = true;
                  this.longBlinkFired = true;
                } else if (
                  !this.longBlinkFired &&
                  finalizedDuration < this.maxQuickBlinkMs &&
                  nowMs - this.lastBlinkEmitMs >= this.minBlinkGapMs &&
                  (this.minClosedEar !== null && this.minClosedEar < this.earBlinkThreshold)
                ) {
                  blinkPulse = true;
                  this.lastBlinkEmitMs = nowMs;
                }
                this.eyesClosedSinceMs = null;
                this.lastLowEarMs = null;
                this.preBlinkEar = null;
                this.minClosedEar = null;
                this.longBlinkFired = false;
              }
            }
            this.wasLowEar = false;
          }
        }

        if (gazeRaw !== null) {
          this.gazeEma = this.gazeEma * (1 - this.gazeAlpha) + gazeRaw * this.gazeAlpha;
          this._updateReedColumn(this.gazeEma);
        }

        if (marRaw !== null) {
          this.marEma = this.marEma * 0.55 + marRaw * 0.45;
          this.marHistory.push({ ts: nowMs, mar: marRaw });
          const marCutoff = nowMs - 500;
          while (this.marHistory.length > 0 && this.marHistory[0].ts < marCutoff) {
            this.marHistory.shift();
          }
          if (marRaw >= this.marReleaseThreshold * 0.85) {
            if (this.mouthOpenSinceMs === null) {
              this.mouthOpenSinceMs = nowMs;
            }
          } else {
            this.mouthOpenSinceMs = null;
          }
        }
      }
    } else {
      this.landmarksFrozen = false;
      this.frozenLandmarkStreak = 0;
      this.lastLandmarkSig = null;
      this.lastLandmarkTs = null;
      this.mouthOpenSinceMs = null;

      // Keep an in-progress eye-close alive across brief (<380ms) face-mesh dropouts when eyelids squeeze shut
      if (
        this.eyesClosedSinceMs !== null &&
        this.lastLowEarMs !== null &&
        nowMs - this.lastLowEarMs <= this.blinkFaceLossBridgeMs &&
        nowMs - this.eyesClosedSinceMs <= this.maxLongBlinkHoldMs
      ) {
        this.lastLowEarMs = nowMs;
      }

      if (
        this.lastFaceDetectedMs !== null &&
        nowMs - this.lastFaceDetectedMs >= this.missingFacePauseMs
      ) {
        this.faceLostPaused = true;
        this.upperSamples = [];
        this.driftSamples = [];
        this.lowerSamples = [];
        this.bellowsPressure = 0;
        this.bellowsDirection = "turnaround";
        this.mouthCouplerActive = false;
        this.marOpenStreak = 0;
        this.marHistory = [];
        this.quiescentSinceMs = null;
        this.wasLowEar = false;
        this.eyesClosedSinceMs = null;
        this.lastLowEarMs = null;
        this.preBlinkEar = null;
        this.minClosedEar = null;
        this.longBlinkFired = false;
      }
    }

    this.tickCalibration(nowMs);

    // 2. Native blinking fallback (guarded against 42ms eyelid-descent race < nativeBlinkEarFloor)
    const nativeBlink = (m.face?.blinking || []).some((b) => Boolean(b?.detected));
    const closedElapsed =
      this.eyesClosedSinceMs !== null
        ? Math.max(closedDurationOnFrame, nowMs - this.eyesClosedSinceMs)
        : closedDurationOnFrame;
    const nativeEarClear =
      this.lastEar === null || this.lastEar >= this.nativeBlinkEarFloor;
    if (!this.faceLostPaused && !this.landmarksFrozen) {
      for (const b of m.face?.blinking || []) {
        if (
          b?.detected &&
          !this.wasLowEar &&
          nativeEarClear &&
          !this.longBlinkFired &&
          closedElapsed < 400 &&
          nowMs - this.lastBlinkEmitMs >= this.minBlinkGapMs
        ) {
          blinkPulse = true;
          this.lastBlinkEmitMs = nowMs;
        }
      }
    }

    // Distinguish steady open-mouth drone vent from oscillating visual speech
    let steadyMouthVent = false;
    if (faceDetected && !this.landmarksFrozen && this.mouthOpenSinceMs !== null) {
      const openDurationMs = nowMs - this.mouthOpenSinceMs;
      const recentMar = this.marHistory.filter((s) => s.ts >= nowMs - 400);
      const minHoldMar = this.marReleaseThreshold * 0.85;
      if (
        openDurationMs >= 380 &&
        recentMar.length >= 5 &&
        recentMar.every((s) => s.mar >= minHoldMar)
      ) {
        const mean = recentMar.reduce((acc, s) => acc + s.mar, 0) / recentMar.length;
        const variance =
          recentMar.reduce((acc, s) => acc + (s.mar - mean) ** 2, 0) / recentMar.length;
        if (Math.sqrt(variance) < 0.14) {
          steadyMouthVent = true;
        }
      }
    }

    // 3. Speech-Artifact Valve Lock (requires actual lip motion marEma >= 0.08 so closed-mouth visual noise never mutes air)
    const nativeTalking = (m.face?.talking || []).some((t) => Boolean(t?.detected));
    const hasLipMotion = this.marEma >= 0.08 || (marRaw !== null && marRaw >= 0.08);
    if (steadyMouthVent) {
      this.talkingStreak = 0;
      this.lastTalkingMs = -Infinity;
    } else if (nativeTalking && hasLipMotion) {
      this.talkingStreak += 1;
      if (this.talkingStreak >= this.talkingOnsetFrames) {
        this.lastTalkingMs = nowMs;
      }
    } else {
      this.talkingStreak = Math.max(0, this.talkingStreak - 1);
    }
    this.talking = !steadyMouthVent && nowMs - this.lastTalkingMs <= this.talkingHoldMs;

    // 4. Mouth-Aperture Drone Coupler (blocked whenever talking, faceLostPaused, or landmarksFrozen)
    if (this.talking || this.faceLostPaused || this.landmarksFrozen) {
      this.marOpenStreak = 0;
      this.mouthCouplerActive = false;
    } else if (steadyMouthVent) {
      this.marOpenStreak = this.marOnsetFrames;
      this.mouthCouplerActive = true;
    } else if (!this.mouthCouplerActive) {
      if (this.marEma >= this.marThreshold) {
        this.marOpenStreak += 1;
        if (this.marOpenStreak >= this.marOnsetFrames) {
          this.mouthCouplerActive = true;
        }
      } else {
        this.marOpenStreak = 0;
      }
    } else if (this.marEma < this.marReleaseThreshold) {
      this.marOpenStreak = 0;
      this.mouthCouplerActive = false;
    }

    // 5. Dual-Trace Respiratory Buffers (upper chest + lower diaphragm)
    const upperIn = m.breathing?.upperTrace || [];
    const lowerIn = m.breathing?.lowerTrace || [];
    const rawUpperSample = upperIn.length > 0 ? upperIn[upperIn.length - 1]?.value : null;
    const rawLowerSample = lowerIn.length > 0 ? lowerIn[lowerIn.length - 1]?.value : null;
    const rawUpper =
      typeof rawUpperSample === "number" &&
      Number.isFinite(rawUpperSample) &&
      Math.abs(rawUpperSample) <= 80
        ? Number(rawUpperSample.toFixed(5))
        : null;
    const rawLower =
      typeof rawLowerSample === "number" &&
      Number.isFinite(rawLowerSample) &&
      Math.abs(rawLowerSample) <= 80
        ? Number(rawLowerSample.toFixed(5))
        : null;

    if (!this.faceLostPaused) {
      for (let i = 0; i < upperIn.length; i += 1) {
        const s = upperIn[i];
        if (typeof s?.value !== "number" || !Number.isFinite(s.value) || Math.abs(s.value) > 80) {
          continue;
        }
        const ts =
          typeof s.timestamp === "number" && s.timestamp > 0 && upperIn.length === 1
            ? nowMs
            : upperIn.length > 1
              ? nowMs - (upperIn.length - 1 - i) * 33
              : nowMs;
        this.upperSamples.push({ ts, value: s.value });
        this.driftSamples.push({ ts, value: s.value });
      }
      for (let i = 0; i < lowerIn.length; i += 1) {
        const s = lowerIn[i];
        if (typeof s?.value !== "number" || !Number.isFinite(s.value) || Math.abs(s.value) > 80) {
          continue;
        }
        const ts =
          lowerIn.length > 1 ? nowMs - (lowerIn.length - 1 - i) * 33 : nowMs;
        this.lowerSamples.push({ ts, value: s.value });
      }
    }

    const cutoff = nowMs - this.breathWindowMs;
    const driftCutoff = nowMs - BREATH_DRIFT_WINDOW_MS;
    while (this.upperSamples.length > 0 && this.upperSamples[0].ts < cutoff) {
      this.upperSamples.shift();
    }
    while (this.driftSamples.length > 0 && this.driftSamples[0].ts < driftCutoff) {
      this.driftSamples.shift();
    }
    while (this.lowerSamples.length > 0 && this.lowerSamples[0].ts < cutoff) {
      this.lowerSamples.shift();
    }

    const upperFit = olsDetrend(this.upperSamples);
    const lowerFit = olsDetrend(this.lowerSamples);

    if (lowerFit.detrended.length >= 10 && lowerFit.range > 1e-4 && upperFit.range > 1e-4) {
      this.diaphragmShare = Number(
        clamp(lowerFit.range / (lowerFit.range + upperFit.range), 0.05, 0.95).toFixed(3)
      );
    }

    const dtSec =
      this.lastPressureUpdateMs !== null
        ? clamp((nowMs - this.lastPressureUpdateMs) / 1000, 0.005, 0.25)
        : 0.033;
    this.lastPressureUpdateMs = nowMs;

    let rawTargetPressure = 0;
    if (upperFit.detrended.length >= 10) {
      const sorted = [...upperFit.detrended].sort((a, b) => a - b);
      const p05 = percentile(sorted, 0.05);
      const p95 = percentile(sorted, 0.95);
      const scale = Math.max(p95 - p05, 0.08);
      const polarity = this.invertPolarity ? -1 : 1;

      const latestResidual = upperFit.detrended[upperFit.detrended.length - 1] * polarity;
      const normalizedPos = clamp((latestResidual - p05 * polarity) / scale, 0, 1);
      // Center normalizedPos cleanly inside [0..1]
      const medianPos = (percentile(sorted, 0.5) - p05) / scale;
      const centeredPos = clamp(
        0.5 + ((upperFit.detrended[upperFit.detrended.length - 1] * polarity) / Math.max(scale, 0.08)),
        0,
        1
      );
      this.bellowsPosition = Number(
        (this.bellowsPosition * 0.72 + (Number.isFinite(centeredPos) ? centeredPos : normalizedPos || medianPos) * 0.28).toFixed(3)
      );

      const driftSpanMs =
        this.driftSamples.length >= 2
          ? this.driftSamples[this.driftSamples.length - 1].ts - this.driftSamples[0].ts
          : 0;
      const latestRaw = this.upperSamples[this.upperSamples.length - 1].value;
      const eqPool = this.driftSamples.length >= 10 ? this.driftSamples : this.upperSamples;
      let poolMin = Infinity;
      let poolMax = -Infinity;
      for (let i = 0; i < eqPool.length; i += 1) {
        const v = eqPool[i].value;
        if (v < poolMin) poolMin = v;
        if (v > poolMax) poolMax = v;
      }
      const hasBipolarAcZero = poolMin <= -1.2 && poolMax >= 1.2;
      // Latch AC-relaxation compensation when a true bipolar AC-coupled signal settles into
      // turnaround at deep lung deflection (|u| >= 3.0) and relaxes exponentially toward 0.0.
      if (this.bellowsDirection === "turnaround" && hasBipolarAcZero && Math.abs(latestRaw) >= 3.0) {
        this.acHoldLatched = true;
      } else if (
        !hasBipolarAcZero ||
        Math.abs(latestRaw) < 0.85 ||
        this.bellowsDirection !== "turnaround"
      ) {
        this.acHoldLatched = false;
      }
      const slowDriftSlope = this.acHoldLatched
        ? 0
        : driftSpanMs >= BREATH_DRIFT_MIN_SPAN_MS
          ? olsDetrend(this.driftSamples).slopePerSec
          : 0;
      rawTargetPressure = computeBreathPressure(
        this.upperSamples,
        nowMs,
        polarity,
        slowDriftSlope,
        latestRaw,
        this.acHoldLatched
      );

      // 2nd-difference respiratory steadiness score
      const det = upperFit.detrended;
      let sumSq = 0;
      for (const v of det) sumSq += v * v;
      const std = Math.sqrt(sumSq / det.length);
      let d1Sq = 0;
      for (let i = 1; i < det.length; i += 1) {
        const d = det[i] - det[i - 1];
        d1Sq += d * d;
      }
      const d1Rms = Math.sqrt(d1Sq / Math.max(1, det.length - 1));
      let d2Sq = 0;
      for (let i = 2; i < det.length; i += 1) {
        const d2 = det[i] - 2 * det[i - 1] + det[i - 2];
        d2Sq += d2 * d2;
      }
      const d2Rms = Math.sqrt(d2Sq / Math.max(1, det.length - 2));
      const score =
        upperFit.range < 1e-4
          ? 22
          : Math.round(
              clamp(
                96 - (d2Rms / Math.max(d1Rms, 1e-6)) * 48 - (d2Rms / Math.max(std, 1e-6)) * 55,
                12,
                98
              )
            );

      if (!this.talking || !this.hasComputedBreath) {
        this.lastBreathSteadiness = score;
        this.hasComputedBreath = true;
      }
    }

    // Asymmetric concertina air-chamber filter: smooth 180ms swell on attack, crisp 80ms reed shutoff on rest
    const isBuildingSameSign =
      rawTargetPressure !== 0 &&
      (this.bellowsPressure === 0 ||
        (Math.sign(rawTargetPressure) === Math.sign(this.bellowsPressure) &&
          Math.abs(rawTargetPressure) >= Math.abs(this.bellowsPressure)));
    const chamberTauSec = isBuildingSameSign ? 0.18 : 0.055;
    const chamberAlpha = 1 - Math.exp(-dtSec / chamberTauSec);
    if (this.talking || this.faceLostPaused) {
      this.bellowsPressure = 0;
      this.bellowsDirection = "turnaround";
    } else {
      this.bellowsPressure = clamp(
        this.bellowsPressure + (rawTargetPressure - this.bellowsPressure) * chamberAlpha,
        -1,
        1
      );
      this.bellowsDirection = this._updateDirectionHysteresis(this.bellowsPressure);
    }

    if (this.bellowsDirection === "draw" || this.bellowsDirection === "press") {
      this.hadActiveAir = true;
      this.quiescentSinceMs = null;
      this.turnaroundSinceMs = null;
    } else {
      if (this.turnaroundSinceMs === null) {
        this.turnaroundSinceMs = nowMs;
      }
      if (!this.faceLostPaused && this.hadActiveAir && Math.abs(this.bellowsPressure) < 0.07) {
        if (this.quiescentSinceMs === null) {
          this.quiescentSinceMs = nowMs;
        }
      } else if (Math.abs(rawTargetPressure) >= 0.09) {
        this.quiescentSinceMs = null;
      }
    }

    const sdkApnea = (m.breathing?.apnea || []).some((a) => Boolean(a?.detected));
    const quiescentHold =
      this.quiescentSinceMs !== null && nowMs - this.quiescentSinceMs >= 900;
    const breathHold = !this.talking && !this.faceLostPaused && (sdkApnea || quiescentHold);

    // 6. Native breathing rate (takes ~20s warmup)
    const rates = m.breathing?.rate || [];
    if (rates.length > 0) {
      const last = rates[rates.length - 1];
      if (typeof last?.value === "number" && Number.isFinite(last.value)) {
        this.latestBreathRate = Number(last.value.toFixed(1));
        this.latestBreathConfidence = Number((last.confidence ?? 0).toFixed(0));
      }
    }

    // 7. Opt-in cardio pulse rate (strictly null unless enabled AND >=40% confidence)
    const pulseRates = m.cardio?.pulseRate || [];
    if (pulseRates.length > 0) {
      const lastPulse = pulseRates[pulseRates.length - 1];
      const conf = Number(lastPulse?.confidence ?? 0);
      this.latestPulseConfidence = Number(clamp(conf, 0, 100).toFixed(0));
      this.latestPulseStable = Boolean(lastPulse?.stable);
      if (
        typeof lastPulse?.value === "number" &&
        Number.isFinite(lastPulse.value) &&
        lastPulse.value > 25 &&
        lastPulse.value < 240 &&
        conf >= this.pulseConfidenceMin
      ) {
        this.latestPulseRate = Number(lastPulse.value.toFixed(1));
      } else {
        this.latestPulseRate = null;
      }
    }

    return {
      ts: nowMs,
      faceDetected,
      faceLostPaused: this.faceLostPaused,
      landmarksFrozen: this.landmarksFrozen,
      bellowsPosition: Number(this.bellowsPosition.toFixed(3)),
      bellowsPressure: Number(this.bellowsPressure.toFixed(3)),
      bellowsDirection: this.bellowsDirection,
      diaphragmShare: this.diaphragmShare,
      hasLowerTrace: this.lowerSamples.length >= 10,
      breathSteadiness: this.lastBreathSteadiness,
      breathRate: this.latestBreathRate,
      breathConfidence: this.latestBreathConfidence,
      breathHold,
      gazeScalar: Number(this.gazeEma.toFixed(3)),
      reedColumn: this.reedColumn,
      mouthApertureRatio: Number(this.marEma.toFixed(3)),
      mouthCouplerActive: this.mouthCouplerActive,
      ear: this.lastEar !== null ? Number(this.lastEar.toFixed(3)) : null,
      blinkPulse,
      blinkHold,
      talking: this.talking,
      valveLockedBySpeech: this.talking,
      pulseRate: this.latestPulseRate,
      pulseConfidence: this.latestPulseConfidence,
      pulseStable: this.latestPulseStable,
      silhouette: this.lastSilhouette,
      calibration: this.getCalibration(nowMs),
      raw: {
        upper: rawUpper,
        lower: rawLower,
        gazeRaw: gazeRaw !== null ? Number(gazeRaw.toFixed(4)) : null,
        earRaw: earRaw !== null ? Number(earRaw.toFixed(4)) : null,
        marRaw: marRaw !== null ? Number(marRaw.toFixed(4)) : null,
        nativeBlink,
        nativeTalking,
      },
    };
  }
}
