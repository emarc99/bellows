export type EtudeTargetDirection = "draw" | "press" | "hold";

export type EtudeOutcome =
  | "hit"
  | "wrong-reed"
  | "hold-leak"
  | "wrong-col"
  | "under-air"
  | "grace";

export const ETUDE_GRACE_SEC = 0.75;

export interface PhraseSlot {
  id: string;
  label: string;
  direction: EtudeTargetDirection;
  column: number; // 0..4
  durationSec: number;
  recommendDrone?: boolean;
}

export interface ConcertinaScore {
  id: string;
  title: string;
  subtitle: string;
  cadenceHint: string;
  isFreeBench?: boolean;
  slots: PhraseSlot[];
}

export const CONCERTINA_SCORES: readonly ConcertinaScore[] = [
  {
    id: "harbor-watch-etude",
    title: "Harbor Watch Etude",
    subtitle:
      "30-second bisonoric test of directional breath and silent breath-hold rests.",
    cadenceHint:
      "Inhale on Draw bars, exhale on Press bars, and hold completely still on Rest bars.",
    slots: [
      { id: "hw-1", label: "Bell Draw", direction: "draw", column: 2, durationSec: 3.5 },
      { id: "hw-2", label: "Same-Button Press", direction: "press", column: 2, durationSec: 3.5 },
      { id: "hw-3", label: "Stillness Rest I", direction: "hold", column: 2, durationSec: 3.0 },
      { id: "hw-4", label: "Lantern Lift", direction: "draw", column: 3, durationSec: 3.5 },
      { id: "hw-5", label: "Keel Answer", direction: "press", column: 1, durationSec: 3.5 },
      { id: "hw-6", label: "Stillness Rest II", direction: "hold", column: 1, durationSec: 3.0 },
      { id: "hw-7", label: "Skylark Crest", direction: "draw", column: 4, durationSec: 3.5 },
      { id: "hw-8", label: "Harbor Cadence", direction: "press", column: 3, durationSec: 3.5 },
      {
        id: "hw-9",
        label: "Anchor Resolve",
        direction: "draw",
        column: 0,
        durationSec: 3.0,
        recommendDrone: true,
      },
    ],
  },
  {
    id: "resonance-tide",
    title: "Resonance Tide",
    subtitle: "6 breaths per minute coherent tide with calm turnaround rests.",
    cadenceHint: "4s Inhale Draw, 1.5s Silent Hold, and 4.5s Exhale Press.",
    slots: [
      { id: "rt-1", label: "Mast Swell", direction: "draw", column: 2, durationSec: 4 },
      { id: "rt-2", label: "Tide Turn", direction: "hold", column: 2, durationSec: 1.5 },
      { id: "rt-3", label: "Harbour Ebb", direction: "press", column: 0, durationSec: 4.5 },
      { id: "rt-4", label: "Lantern Lift", direction: "draw", column: 3, durationSec: 4 },
      { id: "rt-5", label: "Still Water", direction: "hold", column: 3, durationSec: 1.5 },
      { id: "rt-6", label: "Home Ground", direction: "press", column: 2, durationSec: 4.5 },
      {
        id: "rt-7",
        label: "Mast Crest",
        direction: "draw",
        column: 2,
        durationSec: 4,
        recommendDrone: true,
      },
      {
        id: "rt-8",
        label: "Deep Anchor",
        direction: "press",
        column: 2,
        durationSec: 6,
        recommendDrone: true,
      },
    ],
  },
  {
    id: "lighthouse-waltz",
    title: "Lighthouse Waltz",
    subtitle: "Brisk push-pull Anglo concertina air across all five reed columns.",
    cadenceHint: "2.5s to 3s Draw and Press alternations with a mid-phrase rest.",
    slots: [
      {
        id: "lw-1",
        label: "Bell Draw",
        direction: "draw",
        column: 0,
        durationSec: 2.5,
        recommendDrone: true,
      },
      { id: "lw-2", label: "Step Press", direction: "press", column: 2, durationSec: 2.5 },
      { id: "lw-3", label: "Beam Sweep", direction: "draw", column: 3, durationSec: 2.5 },
      { id: "lw-4", label: "Lamp Pause", direction: "hold", column: 3, durationSec: 2.0 },
      { id: "lw-5", label: "Gull Lift", direction: "draw", column: 4, durationSec: 2.5 },
      { id: "lw-6", label: "Tide Back", direction: "press", column: 3, durationSec: 2.5 },
      { id: "lw-7", label: "Keel Lift", direction: "draw", column: 1, durationSec: 2.5 },
      {
        id: "lw-8",
        label: "Anchor Cadence",
        direction: "press",
        column: 0,
        durationSec: 3.0,
        recommendDrone: true,
      },
    ],
  },
  {
    id: "open-bench",
    title: "Open Luthier Bench",
    subtitle: "Unscripted concertina playing. Explore every reed freely while etching the scroll.",
    cadenceHint: "Free play: Inhale for Draw, exhale for Press, hold breath for silence.",
    isFreeBench: true,
    slots: [],
  },
];

export interface ActiveScoreSlot {
  slotIndex: number;
  slot: PhraseSlot;
  elapsedInSlotSec: number;
  remainingSec: number;
  cycleSec: number;
  loopCursorSec: number;
}

const DUET_COLUMN_PATTERN = [2, 3, 1, 4, 2, 0, 3, 4, 1, 0] as const;
const DUET_LABELS: Record<EtudeTargetDirection, readonly string[]> = {
  draw: ["Inhale Draw", "Harbor Lift", "Skylark Draw", "Lantern Swell"],
  press: ["Exhale Press", "Keel Press", "Anchor Press", "Cadence Press"],
  hold: ["Turnaround Rest", "Silent Pause"],
};

/**
 * Derive a deterministic ConcertinaScore directly from a recorded SmartSpectra sitting's
 * real breath phases so zero-camera Duet mode stays 100% locked to the recorded bellows.
 */
export function buildDuetScoreFromFrames(
  frames: ReadonlyArray<{ t?: number; bellowsDirection: "draw" | "press" | "turnaround" }>
): ConcertinaScore {
  if (frames.length < 4) {
    return CONCERTINA_SCORES[0];
  }

  const rawRuns: Array<{ dir: EtudeTargetDirection; startT: number; endT: number }> = [];
  const firstT = Number(frames[0]?.t ?? 0);

  for (let i = 0; i < frames.length; i += 1) {
    const f = frames[i];
    const t = Math.max(0, Number(f.t ?? i * 0.25) - firstT);
    const nextT =
      i + 1 < frames.length
        ? Math.max(t + 0.05, Number(frames[i + 1].t ?? (i + 1) * 0.25) - firstT)
        : t + 0.25;
    const dir: EtudeTargetDirection =
      f.bellowsDirection === "turnaround" ? "hold" : f.bellowsDirection;

    const prev = rawRuns[rawRuns.length - 1];
    if (prev && prev.dir === dir) {
      prev.endT = nextT;
    } else {
      rawRuns.push({ dir, startT: t, endT: nextT });
    }
  }

  // Merge micro-transitions (< 0.8s) into the preceding run so finger targets stay playable
  const merged: Array<{ dir: EtudeTargetDirection; durationSec: number }> = [];
  for (const run of rawRuns) {
    const dur = Math.max(0.05, run.endT - run.startT);
    if (merged.length > 0 && dur < 0.8) {
      merged[merged.length - 1].durationSec += dur;
    } else if (merged.length > 0 && merged[merged.length - 1].dir === run.dir) {
      merged[merged.length - 1].durationSec += dur;
    } else {
      merged.push({ dir: run.dir, durationSec: dur });
    }
  }

  let activeStrokeIdx = 0;
  let prevCol = 2;
  const slots: PhraseSlot[] = merged.map((seg, idx) => {
    const col =
      seg.dir === "hold"
        ? prevCol
        : DUET_COLUMN_PATTERN[activeStrokeIdx % DUET_COLUMN_PATTERN.length];
    if (seg.dir !== "hold") {
      activeStrokeIdx += 1;
      prevCol = col;
    }
    const bank = DUET_LABELS[seg.dir];
    return {
      id: `duet-${idx + 1}`,
      label: bank[idx % bank.length],
      direction: seg.dir,
      column: col,
      durationSec: Number(seg.durationSec.toFixed(2)),
    };
  });

  return {
    id: "recorded-breath-duet",
    title: "Recorded Breath Duet",
    subtitle:
      "Real Windows SmartSpectra breathing drives the bellows. Finger keys 1 to 5 to match each column.",
    cadenceHint:
      "Press keys 1 to 5 (or click brass buttons I to V) as each real recorded breath stroke reaches the strike line. Hands-off baseline: 27%.",
    slots,
  };
}

export function getSlotAtTime(
  score: ConcertinaScore,
  elapsedSec: number
): ActiveScoreSlot | null {
  if (score.isFreeBench || score.slots.length === 0) return null;
  const cycleSec = score.slots.reduce((sum, s) => sum + s.durationSec, 0) || 1;
  const loopCursorSec = ((elapsedSec % cycleSec) + cycleSec) % cycleSec;
  let acc = 0;
  for (let i = 0; i < score.slots.length; i += 1) {
    const slot = score.slots[i];
    if (loopCursorSec >= acc && loopCursorSec < acc + slot.durationSec) {
      return {
        slotIndex: i,
        slot,
        elapsedInSlotSec: Math.max(0, loopCursorSec - acc),
        remainingSec: Math.max(0, acc + slot.durationSec - loopCursorSec),
        cycleSec,
        loopCursorSec,
      };
    }
    acc += slot.durationSec;
  }
  const last = score.slots[score.slots.length - 1];
  return {
    slotIndex: score.slots.length - 1,
    slot: last,
    elapsedInSlotSec: last.durationSec,
    remainingSec: 0,
    cycleSec,
    loopCursorSec,
  };
}

export function evaluateEtudeSlot(
  slot: PhraseSlot,
  elapsedInSlotSec: number,
  actualDirection: "draw" | "press" | "turnaround",
  actualColumn: number,
  duetFingerOnly = false
): { outcome: EtudeOutcome; matched: boolean | null } {
  if (duetFingerOnly) {
    // In zero-camera Duet mode, the recording drives airflow; judge is scored purely on 1-5 column timing during active air
    if (slot.direction === "hold" || actualDirection === "turnaround" || elapsedInSlotSec < 0.3) {
      return { outcome: "grace", matched: null };
    }
    return actualColumn === slot.column
      ? { outcome: "hit", matched: true }
      : { outcome: "wrong-col", matched: false };
  }
  if (elapsedInSlotSec < ETUDE_GRACE_SEC) {
    return { outcome: "grace", matched: null };
  }
  if (slot.direction === "hold") {
    if (actualDirection === "turnaround") {
      return { outcome: "hit", matched: true };
    }
    return { outcome: "hold-leak", matched: false };
  }
  if (actualDirection === "turnaround") {
    return { outcome: "under-air", matched: false };
  }
  if (actualDirection !== slot.direction) {
    return { outcome: "wrong-reed", matched: false };
  }
  if (actualColumn !== slot.column) {
    return { outcome: "wrong-col", matched: false };
  }
  return { outcome: "hit", matched: true };
}

export interface ScrollSample {
  tSec: number;
  scoreSec?: number;
  pressure: number;
  direction: "draw" | "press" | "turnaround";
  column: number;
  note: string | null;
  diaphragmShare: number;
  breathSteadiness: number;
  phraseMatched?: boolean | null;
  etudeOutcome?: EtudeOutcome | null;
  talking: boolean;
  droneActive: boolean;
  pulseRate: number | null;
}

export interface SessionSummaryMetrics {
  flowCoherencePct: number;
  phraseMatchPct: number | null;
  silentHoldPct: number | null;
  wrongReedCount: number;
  holdLeakCount: number;
  cleanTurnarounds: number;
  diaphragmAvgPct: number;
  speechLockFrames: number;
  badges: string[];
}

export function computeSessionMetrics(
  samples: readonly ScrollSample[],
  duetFingerOnly = false
): SessionSummaryMetrics {
  if (samples.length === 0) {
    return {
      flowCoherencePct: 0,
      phraseMatchPct: null,
      silentHoldPct: null,
      wrongReedCount: 0,
      holdLeakCount: 0,
      cleanTurnarounds: 0,
      diaphragmAvgPct: 35,
      speechLockFrames: 0,
      badges: [],
    };
  }

  let steadinessSum = 0;
  let diaphragmSum = 0;
  let speechLockFrames = 0;
  let cleanTurnarounds = 0;
  let drawFrames = 0;
  let pressFrames = 0;
  let droneFrames = 0;
  let guidedEvaluated = 0;
  let guidedMatched = 0;
  let holdEvaluated = 0;
  let holdSilent = 0;
  let wrongReedCount = 0;
  let holdLeakCount = 0;

  let prevDir: "draw" | "press" | null = null;
  let sawTurnaroundGap = false;

  for (const s of samples) {
    steadinessSum += s.breathSteadiness;
    diaphragmSum += s.diaphragmShare;
    if (s.talking) speechLockFrames += 1;
    if (s.droneActive) droneFrames += 1;
    if (typeof s.phraseMatched === "boolean") {
      guidedEvaluated += 1;
      if (s.phraseMatched) guidedMatched += 1;
    }
    if (s.etudeOutcome === "wrong-reed") {
      wrongReedCount += 1;
    } else if (s.etudeOutcome === "hold-leak") {
      holdLeakCount += 1;
      holdEvaluated += 1;
    } else if (s.etudeOutcome === "hit" && s.direction === "turnaround") {
      holdEvaluated += 1;
      holdSilent += 1;
    }

    if (s.direction === "draw") {
      drawFrames += 1;
      if (prevDir === "press" && sawTurnaroundGap) cleanTurnarounds += 1;
      prevDir = "draw";
      sawTurnaroundGap = false;
    } else if (s.direction === "press") {
      pressFrames += 1;
      if (prevDir === "draw" && sawTurnaroundGap) cleanTurnarounds += 1;
      prevDir = "press";
      sawTurnaroundGap = false;
    } else {
      sawTurnaroundGap = true;
    }
  }

  const flowCoherencePct = Math.round(steadinessSum / samples.length);
  const phraseMatchPct =
    guidedEvaluated > 0 ? Math.round((guidedMatched / guidedEvaluated) * 100) : null;
  const silentHoldPct =
    holdEvaluated > 0 ? Math.round((holdSilent / holdEvaluated) * 100) : null;
  const diaphragmAvgPct = Math.round((diaphragmSum / samples.length) * 100);
  const badges: string[] = [];

  if (duetFingerOnly) {
    if (phraseMatchPct !== null && phraseMatchPct >= 70) {
      badges.push("Duet Keeper");
    } else if (phraseMatchPct !== null && phraseMatchPct > 27 && guidedEvaluated >= 25) {
      badges.push("Beat Baseline");
    }
  } else {
    if (drawFrames >= 4 && flowCoherencePct >= 72) badges.push("Silken Draw");
    if (silentHoldPct !== null && silentHoldPct >= 85) badges.push("Silent Rest");
    if (phraseMatchPct !== null && phraseMatchPct >= 70) badges.push("Etude Keeper");
    if (cleanTurnarounds >= 1) badges.push("Clean Reversal");
    if (droneFrames >= 4) badges.push("Drone Anchor");
    if (pressFrames >= 4 && drawFrames >= 4 && badges.length === 0) badges.push("First Phrase");
  }

  return {
    flowCoherencePct,
    phraseMatchPct,
    silentHoldPct,
    wrongReedCount,
    holdLeakCount,
    cleanTurnarounds,
    diaphragmAvgPct,
    speechLockFrames,
    badges,
  };
}
