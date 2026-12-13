export interface PhraseSlot {
  id: string;
  label: string;
  direction: "draw" | "press";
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
    id: "resonance-tide",
    title: "Resonance Tide (4s Draw · 6s Press)",
    subtitle: "6-breaths/min coherent tide across soothing open chords.",
    cadenceHint: "Easy 4s Inhale Draw · Smooth 6s Exhale Press",
    slots: [
      { id: "rt-1", label: "Mast Swell", direction: "draw", column: 2, durationSec: 4 },
      { id: "rt-2", label: "Harbour Ebb", direction: "press", column: 0, durationSec: 6 },
      { id: "rt-3", label: "Lantern Lift", direction: "draw", column: 3, durationSec: 4 },
      { id: "rt-4", label: "Home Ground", direction: "press", column: 2, durationSec: 6 },
      { id: "rt-5", label: "Harbour Open", direction: "draw", column: 0, durationSec: 4 },
      { id: "rt-6", label: "Keel Drift", direction: "press", column: 1, durationSec: 6 },
      { id: "rt-7", label: "Mast Crest", direction: "draw", column: 2, durationSec: 4, recommendDrone: true },
      { id: "rt-8", label: "Deep Rest", direction: "press", column: 2, durationSec: 6, recommendDrone: true },
    ],
  },
  {
    id: "harbor-lantern",
    title: "Harbor Lantern Air",
    subtitle: "Gentle D Mixolydian sea air built for alternating Draw/Press breath phrasing.",
    cadenceHint: "Equal 3s Draw & 3s Press phrasing across columns I–V",
    slots: [
      { id: "hl-1", label: "Step I", direction: "draw", column: 0, durationSec: 3 },
      { id: "hl-2", label: "Step II", direction: "press", column: 1, durationSec: 3 },
      { id: "hl-3", label: "Mast Rise", direction: "draw", column: 2, durationSec: 3 },
      { id: "hl-4", label: "Lantern Warm", direction: "press", column: 3, durationSec: 3 },
      { id: "hl-5", label: "Skylark Peak", direction: "draw", column: 4, durationSec: 3 },
      { id: "hl-6", label: "Sail Fold", direction: "press", column: 4, durationSec: 3 },
      { id: "hl-7", label: "Lantern Draw", direction: "draw", column: 3, durationSec: 3, recommendDrone: true },
      { id: "hl-8", label: "Home Anchor", direction: "press", column: 2, durationSec: 3, recommendDrone: true },
    ],
  },
  {
    id: "lighthouse-waltz",
    title: "Lighthouse Keeper's Waltz",
    subtitle: "Crisp push-pull accordion dance cadence with Fifth Drone accents.",
    cadenceHint: "2.5s–3s brisk Draw/Press alternations",
    slots: [
      { id: "lw-1", label: "Bell Draw", direction: "draw", column: 0, durationSec: 2.5, recommendDrone: true },
      { id: "lw-2", label: "Step Press", direction: "press", column: 2, durationSec: 2.5 },
      { id: "lw-3", label: "Beam Sweep", direction: "draw", column: 3, durationSec: 2.5 },
      { id: "lw-4", label: "Stone Turn", direction: "press", column: 1, durationSec: 2.5 },
      { id: "lw-5", label: "Gull Lift", direction: "draw", column: 4, durationSec: 2.5, recommendDrone: true },
      { id: "lw-6", label: "Tide Back", direction: "press", column: 3, durationSec: 2.5 },
      { id: "lw-7", label: "Keel Lift", direction: "draw", column: 1, durationSec: 2.5 },
      { id: "lw-8", label: "Anchor Cadence", direction: "press", column: 0, durationSec: 3.5, recommendDrone: true },
    ],
  },
  {
    id: "open-bench",
    title: "Open Luthier Bench",
    subtitle: "Unscripted concertina playing — explore every reed freely while etching the scroll.",
    cadenceHint: "Free expression · Inhale Draw / Exhale Press / Open Mouth or Space for Drone",
    isFreeBench: true,
    slots: [],
  },
];

export interface ActiveScoreSlot {
  slotIndex: number;
  slot: PhraseSlot;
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
        remainingSec: Math.max(0, acc + slot.durationSec - loopCursorSec),
        cycleSec,
        loopCursorSec,
      };
    }
    acc += slot.durationSec;
  }
  return {
    slotIndex: score.slots.length - 1,
    slot: score.slots[score.slots.length - 1],
    remainingSec: 0,
    cycleSec,
    loopCursorSec,
  };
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
  talking: boolean;
  droneActive: boolean;
  pulseRate: number | null;
}

export interface SessionSummaryMetrics {
  flowCoherencePct: number;
  phraseMatchPct: number | null;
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
  const diaphragmAvgPct = Math.round((diaphragmSum / samples.length) * 100);
  const badges: string[] = [];

  if (drawFrames >= 4 && flowCoherencePct >= 72) badges.push("Silken Draw");
  if (flowCoherencePct >= 82) badges.push("Steady Chamber");
  if (phraseMatchPct !== null && phraseMatchPct >= 60) badges.push("Phrase Keeper");
  if (cleanTurnarounds >= 1) badges.push("Clean Reversal");
  if (diaphragmAvgPct >= 55) badges.push("Deep Bellows");
  if (droneFrames >= 4) badges.push("Drone Anchor");
  if (pressFrames >= 4 && drawFrames >= 4 && badges.length === 0) badges.push("First Phrase");

  return {
    flowCoherencePct,
    phraseMatchPct,
    cleanTurnarounds,
    diaphragmAvgPct,
    speechLockFrames,
    badges,
  };
}
