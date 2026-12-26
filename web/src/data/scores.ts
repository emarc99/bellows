export type EtudeTargetDirection = "draw" | "press" | "hold";

export type EtudeOutcome =
  | "hit"
  | "wrong-reed"
  | "hold-leak"
  | "wrong-col"
  | "under-air"
  | "grace";

export const ETUDE_GRACE_SEC = 0.45;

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
        direction: "press",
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
  actualColumn: number
): { outcome: EtudeOutcome; matched: boolean | null } {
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

export function computeSessionMetrics(samples: readonly ScrollSample[]): SessionSummaryMetrics {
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

  if (drawFrames >= 4 && flowCoherencePct >= 72) badges.push("Silken Draw");
  if (silentHoldPct !== null && silentHoldPct >= 85) badges.push("Silent Rest");
  if (phraseMatchPct !== null && phraseMatchPct >= 70) badges.push("Etude Keeper");
  if (cleanTurnarounds >= 1) badges.push("Clean Reversal");
  if (droneFrames >= 4) badges.push("Drone Anchor");
  if (pressFrames >= 4 && drawFrames >= 4 && badges.length === 0) badges.push("First Phrase");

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
