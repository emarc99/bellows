import fs from "node:fs";
import path from "node:path";

// Matches web/src/data/scores.ts "harbor-lantern" (8 x 3s = 24s cycle)
const HARBOR_LANTERN_SLOTS = [
  { direction: "draw", column: 0, durationSec: 3 },
  { direction: "press", column: 1, durationSec: 3 },
  { direction: "draw", column: 2, durationSec: 3 },
  { direction: "press", column: 3, durationSec: 3 },
  { direction: "draw", column: 4, durationSec: 3 },
  { direction: "press", column: 4, durationSec: 3 },
  { direction: "draw", column: 3, durationSec: 3 },
  { direction: "press", column: 2, durationSec: 3 },
];

const HARBOR_LANTERN_CYCLE_SEC = HARBOR_LANTERN_SLOTS.reduce(
  (sum, s) => sum + s.durationSec,
  0
);

function getHarborLanternSlot(elapsedSec) {
  const cursor =
    ((elapsedSec % HARBOR_LANTERN_CYCLE_SEC) + HARBOR_LANTERN_CYCLE_SEC) %
    HARBOR_LANTERN_CYCLE_SEC;
  let acc = 0;
  for (const slot of HARBOR_LANTERN_SLOTS) {
    if (cursor >= acc && cursor < acc + slot.durationSec) {
      return slot;
    }
    acc += slot.durationSec;
  }
  return HARBOR_LANTERN_SLOTS[HARBOR_LANTERN_SLOTS.length - 1];
}

export function analyzeSitting(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      totalFrames: 0,
      durationSec: 0,
      effectiveHz: 0,
      faceDetectedPct: 0,
      faceLostPausedFrames: 0,
      drawFrames: 0,
      pressFrames: 0,
      turnaroundFrames: 0,
      columnsVisited: 0,
      columnCounts: [0, 0, 0, 0, 0],
      diaphragmMin: 0,
      diaphragmMax: 0,
      earMin: null,
      earMax: null,
      marMin: null,
      marMax: null,
      mouthVentFrames: 0,
      blinkHoldCount: 0,
      talkingLockFrames: 0,
      pulseConfidentFrames: 0,
      validationCounts: {},
      harborLanternMatchPct: null,
    };
  }

  const firstT = Number(rows[0]?.t ?? 0);
  const lastT = Number(rows[rows.length - 1]?.t ?? firstT);
  const durationSec = Number(Math.max(0, lastT - firstT).toFixed(2));
  const effectiveHz =
    durationSec > 0 ? Number(((rows.length - 1) / durationSec).toFixed(2)) : 0;

  let faceDetectedFrames = 0;
  let faceLostPausedFrames = 0;
  let drawFrames = 0;
  let pressFrames = 0;
  let turnaroundFrames = 0;
  const columnCounts = [0, 0, 0, 0, 0];
  let diaphragmMin = Infinity;
  let diaphragmMax = -Infinity;
  let earMin = Infinity;
  let earMax = -Infinity;
  let marMin = Infinity;
  let marMax = -Infinity;
  let mouthVentFrames = 0;
  let blinkHoldCount = 0;
  let talkingLockFrames = 0;
  let pulseConfidentFrames = 0;
  const validationCounts = {};
  let guidedEval = 0;
  let guidedMatch = 0;

  for (const row of rows) {
    if (row?.faceDetected) faceDetectedFrames += 1;
    if (row?.faceLostPaused) faceLostPausedFrames += 1;

    if (row?.bellowsDirection === "draw") drawFrames += 1;
    else if (row?.bellowsDirection === "press") pressFrames += 1;
    else turnaroundFrames += 1;

    const col = Number(row?.reedColumn);
    if (Number.isInteger(col) && col >= 0 && col <= 4) {
      columnCounts[col] += 1;
    }

    if (typeof row?.diaphragmShare === "number" && Number.isFinite(row.diaphragmShare)) {
      if (row.diaphragmShare < diaphragmMin) diaphragmMin = row.diaphragmShare;
      if (row.diaphragmShare > diaphragmMax) diaphragmMax = row.diaphragmShare;
    }

    const ear = typeof row?.raw?.earRaw === "number" ? row.raw.earRaw : row?.ear;
    if (typeof ear === "number" && Number.isFinite(ear)) {
      if (ear < earMin) earMin = ear;
      if (ear > earMax) earMax = ear;
    }

    const mar =
      typeof row?.raw?.marRaw === "number" ? row.raw.marRaw : row?.mouthApertureRatio;
    if (typeof mar === "number" && Number.isFinite(mar)) {
      if (mar < marMin) marMin = mar;
      if (mar > marMax) marMax = mar;
    }

    if (row?.mouthCouplerActive) mouthVentFrames += 1;
    if (row?.blinkHold) blinkHoldCount += 1;
    if (row?.talking) talkingLockFrames += 1;
    if (row?.pulseRate !== null && Number(row?.pulseConfidence ?? 0) >= 40) {
      pulseConfidentFrames += 1;
    }

    if (typeof row?.validation === "string" && row.validation) {
      validationCounts[row.validation] = (validationCounts[row.validation] ?? 0) + 1;
    }

    if (row?.bellowsDirection === "draw" || row?.bellowsDirection === "press") {
      const slot = getHarborLanternSlot(Number(row.t ?? 0) - firstT);
      guidedEval += 1;
      if (row.bellowsDirection === slot.direction && col === slot.column) {
        guidedMatch += 1;
      }
    }
  }

  const columnsVisited = columnCounts.filter((c) => c > 0).length;

  return {
    totalFrames: rows.length,
    durationSec,
    effectiveHz,
    faceDetectedPct: Number(((faceDetectedFrames / rows.length) * 100).toFixed(1)),
    faceLostPausedFrames,
    drawFrames,
    pressFrames,
    turnaroundFrames,
    columnsVisited,
    columnCounts,
    diaphragmMin: diaphragmMin === Infinity ? 0 : Number(diaphragmMin.toFixed(3)),
    diaphragmMax: diaphragmMax === -Infinity ? 0 : Number(diaphragmMax.toFixed(3)),
    earMin: earMin === Infinity ? null : Number(earMin.toFixed(3)),
    earMax: earMax === -Infinity ? null : Number(earMax.toFixed(3)),
    marMin: marMin === Infinity ? null : Number(marMin.toFixed(3)),
    marMax: marMax === -Infinity ? null : Number(marMax.toFixed(3)),
    mouthVentFrames,
    blinkHoldCount,
    talkingLockFrames,
    pulseConfidentFrames,
    validationCounts,
    harborLanternMatchPct:
      guidedEval > 0 ? Number(((guidedMatch / guidedEval) * 100).toFixed(1)) : null,
  };
}

function loadRowsFromFile(filePath) {
  const rawText = fs.readFileSync(filePath, "utf8");
  if (filePath.endsWith(".json")) {
    const parsed = JSON.parse(rawText);
    return Array.isArray(parsed) ? parsed : parsed.frames ?? [];
  }
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

const isEntry =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isEntry) {
  const target = process.argv[2];
  if (!target || !fs.existsSync(path.resolve(target))) {
    console.error("Usage: node scripts/analyze-sitting.mjs <path.jsonl|path.json>");
    process.exit(1);
  }
  const absPath = path.resolve(target);
  const rows = loadRowsFromFile(absPath);
  const summary = analyzeSitting(rows);

  console.log(`Sitting Analysis: ${path.basename(absPath)}`);
  console.log(`  Frames / Duration : ${summary.totalFrames} frames | ${summary.durationSec}s (${summary.effectiveHz} Hz)`);
  console.log(`  Face Detected     : ${summary.faceDetectedPct}% | Ghost-face pauses: ${summary.faceLostPausedFrames}`);
  console.log(`  Bellows Directions: draw=${summary.drawFrames} press=${summary.pressFrames} turnaround=${summary.turnaroundFrames}`);
  console.log(`  Reed Columns      : ${summary.columnsVisited}/5 visited | counts=[${summary.columnCounts.join(", ")}]`);
  console.log(`  Diaphragm Share   : ${summary.diaphragmMin}..${summary.diaphragmMax}`);
  console.log(`  EAR / MAR Ranges  : ear=${summary.earMin ?? "n/a"}..${summary.earMax ?? "n/a"} | mar=${summary.marMin ?? "n/a"}..${summary.marMax ?? "n/a"}`);
  console.log(`  Discrete Guards   : mouthVent=${summary.mouthVentFrames} | blinkHold=${summary.blinkHoldCount} | talkingLock=${summary.talkingLockFrames} | pulseOk=${summary.pulseConfidentFrames}`);
  console.log(`  Harbor Match %    : ${summary.harborLanternMatchPct ?? "n/a"}%`);
  const valKeys = Object.keys(summary.validationCounts);
  if (valKeys.length > 0) {
    console.log(
      `  Validation Codes  : ${valKeys.map((k) => `${k}=${summary.validationCounts[k]}`).join(", ")}`
    );
  }
}
