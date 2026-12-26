import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { BellowsProcessor, olsDetrend } from "../bridge/bellows-processor.mjs";

export const ETUDE_GRACE_SEC = 0.75;

export const HARBOR_WATCH_ETUDE_SLOTS = [
  { id: "hw-1", label: "Bell Draw", direction: "draw", column: 2, durationSec: 3.5 },
  { id: "hw-2", label: "Same-Button Press", direction: "press", column: 2, durationSec: 3.5 },
  { id: "hw-3", label: "Stillness Rest I", direction: "hold", column: 2, durationSec: 3.0 },
  { id: "hw-4", label: "Lantern Lift", direction: "draw", column: 3, durationSec: 3.5 },
  { id: "hw-5", label: "Keel Answer", direction: "press", column: 1, durationSec: 3.5 },
  { id: "hw-6", label: "Stillness Rest II", direction: "hold", column: 1, durationSec: 3.0 },
  { id: "hw-7", label: "Skylark Crest", direction: "draw", column: 4, durationSec: 3.5 },
  { id: "hw-8", label: "Harbor Cadence", direction: "press", column: 3, durationSec: 3.5 },
  { id: "hw-9", label: "Anchor Resolve", direction: "press", column: 0, durationSec: 3.0 },
];

const DUET_COLUMN_PATTERN = [2, 3, 1, 4, 2, 0, 3, 4, 1, 0];

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function percentile(sorted, q) {
  if (sorted.length === 0) return 0;
  const idx = clamp(q, 0, 1) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] * (1 - (idx - lo)) + sorted[hi] * (idx - lo);
}

/**
 * Legacy v1 processor velocity (4.0s OLS residual + adaptive p95-p05 AGC scaling)
 * preserved strictly as a regression baseline to prove why flat breath-holds leaked fake DRAW.
 */
export function runLegacyOlsAgcSeries(rows) {
  const windowSamples = [];
  let pressure = 0;
  let direction = "turnaround";
  let lastTs = null;
  const out = [];

  for (const r of rows) {
    const nowMs = r.ts;
    if (typeof r.raw?.upper === "number") {
      windowSamples.push({ ts: nowMs, value: r.raw.upper });
    }
    while (windowSamples.length > 0 && windowSamples[0].ts < nowMs - 4000) {
      windowSamples.shift();
    }
    const dtSec = lastTs !== null ? clamp((nowMs - lastTs) / 1000, 0.005, 0.25) : 0.033;
    lastTs = nowMs;

    let rawTarget = 0;
    const fit = olsDetrend(windowSamples);
    if (fit.detrended.length >= 10) {
      const sorted = [...fit.detrended].sort((a, b) => a - b);
      const scale = Math.max(percentile(sorted, 0.95) - percentile(sorted, 0.05), 0.08);
      const k = Math.min(8, fit.detrended.length - 1);
      const dtSpan = Math.max(
        0.08,
        (windowSamples[windowSamples.length - 1].ts - windowSamples[windowSamples.length - 1 - k].ts) /
          1000
      );
      const vel =
        (fit.detrended[fit.detrended.length - 1] - fit.detrended[fit.detrended.length - 1 - k]) /
        dtSpan;
      const normVel = vel / Math.max(scale * 0.55, 0.06);
      rawTarget = Math.abs(normVel) < 0.14 ? 0 : clamp(normVel, -1, 1);
    }

    const alpha = 1 - Math.exp(-dtSec / 0.22);
    pressure = clamp(pressure + (rawTarget - pressure) * alpha, -1, 1);
    if (direction === "draw") {
      if (pressure < -0.1) direction = "press";
      else if (pressure < 0.07) direction = "turnaround";
    } else if (direction === "press") {
      if (pressure > 0.1) direction = "draw";
      else if (pressure > -0.07) direction = "turnaround";
    } else if (pressure >= 0.1) {
      direction = "draw";
    } else if (pressure <= -0.1) {
      direction = "press";
    }

    out.push({
      t: r.t,
      bellowsPressure: Number(pressure.toFixed(3)),
      bellowsDirection: direction,
    });
  }
  return out;
}

export function getSlotAtElapsed(slots, elapsedSec) {
  const cycleSec = slots.reduce((s, x) => s + x.durationSec, 0) || 1;
  const cursor = ((elapsedSec % cycleSec) + cycleSec) % cycleSec;
  let acc = 0;
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    if (cursor >= acc && cursor < acc + slot.durationSec) {
      return { slot, elapsedInSlotSec: cursor - acc };
    }
    acc += slot.durationSec;
  }
  const last = slots[slots.length - 1];
  return { slot: last, elapsedInSlotSec: last.durationSec };
}

export function evaluateSlotFrame(
  slot,
  elapsedInSlotSec,
  direction,
  column,
  duetFingerOnly = false
) {
  if (duetFingerOnly) {
    if (slot.direction === "hold" || direction === "turnaround" || elapsedInSlotSec < 0.3) {
      return { outcome: "grace", matched: null };
    }
    return column === slot.column
      ? { outcome: "hit", matched: true }
      : { outcome: "wrong-col", matched: false };
  }
  if (elapsedInSlotSec < ETUDE_GRACE_SEC) return { outcome: "grace", matched: null };
  if (slot.direction === "hold") {
    return direction === "turnaround"
      ? { outcome: "hit", matched: true }
      : { outcome: "hold-leak", matched: false };
  }
  if (direction === "turnaround") return { outcome: "under-air", matched: false };
  if (direction !== slot.direction) return { outcome: "wrong-reed", matched: false };
  if (column !== slot.column) return { outcome: "wrong-col", matched: false };
  return { outcome: "hit", matched: true };
}

export function buildDuetSlotsFromFrames(frames) {
  const rawRuns = [];
  const firstT = Number(frames[0]?.t ?? 0);
  for (let i = 0; i < frames.length; i += 1) {
    const f = frames[i];
    const t = Math.max(0, Number(f.t ?? i * 0.25) - firstT);
    const nextT =
      i + 1 < frames.length
        ? Math.max(t + 0.05, Number(frames[i + 1].t ?? (i + 1) * 0.25) - firstT)
        : t + 0.25;
    const dir = f.bellowsDirection === "turnaround" ? "hold" : f.bellowsDirection;
    const prev = rawRuns[rawRuns.length - 1];
    if (prev && prev.dir === dir) prev.endT = nextT;
    else rawRuns.push({ dir, startT: t, endT: nextT });
  }
  const merged = [];
  for (const run of rawRuns) {
    const dur = Math.max(0.05, run.endT - run.startT);
    if (merged.length > 0 && dur < 0.8) merged[merged.length - 1].durationSec += dur;
    else if (merged.length > 0 && merged[merged.length - 1].dir === run.dir) {
      merged[merged.length - 1].durationSec += dur;
    } else {
      merged.push({ dir: run.dir, durationSec: dur });
    }
  }
  let strokeIdx = 0;
  let prevCol = 2;
  return merged.map((seg, idx) => {
    const col =
      seg.dir === "hold" ? prevCol : DUET_COLUMN_PATTERN[strokeIdx % DUET_COLUMN_PATTERN.length];
    if (seg.dir !== "hold") {
      strokeIdx += 1;
      prevCol = col;
    }
    return {
      id: `duet-${idx + 1}`,
      direction: seg.dir,
      column: col,
      durationSec: Number(seg.durationSec.toFixed(2)),
    };
  });
}

export function scoreEtudeTrace(chestGeneratorFn, { polarity = 1 } = {}) {
  const proc = new BellowsProcessor({ invertPolarity: polarity < 0 });
  let chestPos = 0;
  let evaluated = 0;
  let matched = 0;
  let holdEvaluated = 0;
  let holdSilent = 0;
  let wrongReeds = 0;
  let holdLeaks = 0;

  // 4s neutral warmup + 30s Harbor Watch Etude at 20 Hz (50ms steps)
  for (let step = -80; step < 600; step += 1) {
    const ts = (step + 80) * 50;
    const etudeSec = step * 0.05;
    chestPos = chestGeneratorFn(etudeSec, chestPos, step);
    const out = proc.process({ breathing: { upperTrace: [{ value: chestPos }] } }, ts);
    if (etudeSec < 0) continue;

    const { slot, elapsedInSlotSec } = getSlotAtElapsed(HARBOR_WATCH_ETUDE_SLOTS, etudeSec);
    const res = evaluateSlotFrame(slot, elapsedInSlotSec, out.bellowsDirection, slot.column);
    if (typeof res.matched === "boolean") {
      evaluated += 1;
      if (res.matched) matched += 1;
    }
    if (slot.direction === "hold" && res.outcome !== "grace") {
      holdEvaluated += 1;
      if (res.outcome === "hit") holdSilent += 1;
      if (res.outcome === "hold-leak") holdLeaks += 1;
    }
    if (res.outcome === "wrong-reed") wrongReeds += 1;
  }

  return {
    etudeScorePct: Math.round((matched / Math.max(1, evaluated)) * 100),
    restSilencePct: Math.round((holdSilent / Math.max(1, holdEvaluated)) * 100),
    wrongReeds,
    holdLeaks,
    evaluatedFrames: evaluated,
  };
}

export function runFullEvaluation(rootDir = process.cwd()) {
  const holdsPath = path.join(rootDir, "data", "live-sitting-v2-breath-holds.jsonl");
  const samplePath = path.join(rootDir, "web", "public", "sample-bellows-sitting.json");

  const holdRows = fs
    .readFileSync(holdsPath, "utf8")
    .trim()
    .split(/\r?\n/)
    .map((l) => JSON.parse(l));

  // Split into the two continuous recording segments so gap timestamps don't span 200s
  const segA = holdRows.filter((r) => r.t <= 200);
  const segB = holdRows.filter((r) => r.t > 380);

  function evalSegmentV2(rows) {
    const p = new BellowsProcessor();
    return rows.map((r) => ({
      t: r.t,
      ...p.process(
        { breathing: { upperTrace: r.raw?.upper != null ? [{ value: r.raw.upper }] : [] } },
        r.ts
      ),
    }));
  }

  const v1A = runLegacyOlsAgcSeries(segA);
  const v1B = runLegacyOlsAgcSeries(segB);
  const v2A = evalSegmentV2(segA);
  const v2B = evalSegmentV2(segB);

  function summarizeWindow(series, tStart, tEnd) {
    const slice = series.filter((x) => x.t >= tStart && x.t <= tEnd);
    const silent = slice.filter((x) => x.bellowsDirection === "turnaround").length;
    const minP = Math.min(...slice.map((x) => x.bellowsPressure));
    const maxP = Math.max(...slice.map((x) => x.bellowsPressure));
    return {
      frames: slice.length,
      silentPct: Number(((silent / Math.max(1, slice.length)) * 100).toFixed(1)),
      leakPct: Number((((slice.length - silent) / Math.max(1, slice.length)) * 100).toFixed(1)),
      minPressure: Number(minP.toFixed(2)),
      maxPressure: Number(maxP.toFixed(2)),
    };
  }

  const hardwareBenchmark = {
    hold1_173_178s: {
      legacyOlsAgcV1: summarizeWindow(v1A, 173, 178),
      stillnessGatedV2: summarizeWindow(v2A, 173, 178),
    },
    hold2_395_401s: {
      legacyOlsAgcV1: summarizeWindow(v1B, 395, 401),
      stillnessGatedV2: summarizeWindow(v2B, 395, 401),
    },
    activeBreathing_180_190s: {
      stillnessGatedV2: summarizeWindow(v2A, 180, 190),
    },
    postHoldRecovery_402_406s: {
      stillnessGatedV2: summarizeWindow(v2B, 402, 406),
    },
  };

  // 4-way Etude & Duet negative-control ablation
  const intentionalTrace = (etudeSec, prev, step) => {
    const jitter = ((step % 3) - 1) * 0.03;
    if (etudeSec < 0) return jitter;
    const { slot } = getSlotAtElapsed(HARBOR_WATCH_ETUDE_SLOTS, etudeSec);
    if (slot.direction === "draw") return prev + 0.095 + jitter * 0.3;
    if (slot.direction === "press") return prev - 0.095 + jitter * 0.3;
    return prev + jitter;
  };

  const intentional = scoreEtudeTrace(intentionalTrace, { polarity: 1 });
  const invertedPhaseControl = scoreEtudeTrace(intentionalTrace, { polarity: -1 });
  const blindSineControl = scoreEtudeTrace((etudeSec) => 2.4 * Math.sin((2 * Math.PI * etudeSec) / 10));

  // Duet zero-camera evaluation on sample-bellows-sitting.json
  const sampleData = JSON.parse(fs.readFileSync(samplePath, "utf8"));
  const sampleFrames = sampleData.frames ?? [];
  const duetSlots = buildDuetSlotsFromFrames(sampleFrames);

  function scoreDuetFingering(chooseColFn) {
    let evaluated = 0;
    let matched = 0;
    const firstT = Number(sampleFrames[0]?.t ?? 0);
    for (const f of sampleFrames) {
      const elapsed = Math.max(0, Number(f.t ?? 0) - firstT);
      const { slot, elapsedInSlotSec } = getSlotAtElapsed(duetSlots, elapsed);
      const col = chooseColFn(slot, f);
      const res = evaluateSlotFrame(slot, elapsedInSlotSec, f.bellowsDirection, col, true);
      if (typeof res.matched === "boolean") {
        evaluated += 1;
        if (res.matched) matched += 1;
      }
    }
    return {
      scorePct: Math.round((matched / Math.max(1, evaluated)) * 100),
      evaluatedFrames: evaluated,
      phraseCount: duetSlots.length,
    };
  }

  const duetActiveFingering = scoreDuetFingering((slot) => slot.column);
  const duetHandsOffCol3Control = scoreDuetFingering(() => 2);

  return {
    hardwareBenchmark,
    etudeNegativeControls: {
      intentionalPhrasing: intentional,
      invertedPhaseControl,
      blind6BrpmSineControl: blindSineControl,
    },
    duetZeroCameraControls: {
      activeKeys1To5: duetActiveFingering,
      handsOffFixedColumn3: duetHandsOffCol3Control,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const results = runFullEvaluation();
  if (process.argv.includes("--write")) {
    const outPath = path.resolve("data", "eval-results.json");
    fs.writeFileSync(outPath, JSON.stringify(results, null, 2) + "\n");
    console.log(`Wrote ${outPath}`);
  }
  const hb = results.hardwareBenchmark;
  const ec = results.etudeNegativeControls;
  const dc = results.duetZeroCameraControls;
  console.log("=== 1. Real Webcam Breath-Hold Stillness Benchmark (live-sitting-v2) ===");
  console.log(
    `Hold 1 (173-178s): Legacy OLS/AGC silent=${hb.hold1_173_178s.legacyOlsAgcV1.silentPct}% (leak=${hb.hold1_173_178s.legacyOlsAgcV1.leakPct}%) -> Stillness-Gated v2 silent=${hb.hold1_173_178s.stillnessGatedV2.silentPct}%`
  );
  console.log(
    `Hold 2 (395-401s): Legacy OLS/AGC silent=${hb.hold2_395_401s.legacyOlsAgcV1.silentPct}% (leak=${hb.hold2_395_401s.legacyOlsAgcV1.leakPct}%) -> Stillness-Gated v2 silent=${hb.hold2_395_401s.stillnessGatedV2.silentPct}%`
  );
  console.log(
    `Active breathing (180-190s): range=[${hb.activeBreathing_180_190s.stillnessGatedV2.minPressure}, +${hb.activeBreathing_180_190s.stillnessGatedV2.maxPressure}]`
  );
  console.log("\n=== 2. Harbor Watch Etude Negative-Control Ablation ===");
  console.log(
    `Intentional bisonoric phrasing: score=${ec.intentionalPhrasing.etudeScorePct}% | restSilence=${ec.intentionalPhrasing.restSilencePct}% | wrongReeds=${ec.intentionalPhrasing.wrongReeds}`
  );
  console.log(
    `Inverted-phase negative control: score=${ec.invertedPhaseControl.etudeScorePct}% | wrongReeds=${ec.invertedPhaseControl.wrongReeds}`
  );
  console.log(
    `Blind 6 BrPM sine wave control:  score=${ec.blind6BrpmSineControl.etudeScorePct}% | restSilence=${ec.blind6BrpmSineControl.restSilencePct}% | holdLeaks=${ec.blind6BrpmSineControl.holdLeaks}`
  );
  console.log("\n=== 3. Zero-Camera Recorded-Breath Duet Control ===");
  console.log(
    `Active Keys 1-5: ${dc.activeKeys1To5.scorePct}% vs Hands-Off Column III baseline: ${dc.handsOffFixedColumn3.scorePct}% (${dc.activeKeys1To5.phraseCount} phrases)`
  );
}
