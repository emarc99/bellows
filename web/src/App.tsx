import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Download, X } from "lucide-react";
import {
  ConcertinaAudioEngine,
  getActiveNoteForColumn,
  renderPerformanceToWavBlob,
  type RecordedPerformanceFrame,
} from "./audio/concertina-synth";
import { ConcertinaSvg } from "./components/ConcertinaSvg";
import { ConsentGate } from "./components/ConsentGate";
import { PerforatedRoll } from "./components/PerforatedRoll";
import { SignalReadoutBar } from "./components/SignalReadoutBar";
import {
  CONCERTINA_SCORES,
  buildDuetScoreFromFrames,
  computeSessionMetrics,
  evaluateEtudeSlot,
  getSlotAtTime,
  type ConcertinaScore,
  type ScrollSample,
  type SessionSummaryMetrics,
} from "./data/scores";
import type {
  BellowsSignalFrame,
  BridgeEnvironment,
  BridgeStatus,
  ControlMode,
  InputSourceMode,
  ReplayMetadata,
} from "./types/bellows";
import { renderMusicRollPngDataUrl } from "./utils/exportRoll";

const NEUTRAL_FRAME: BellowsSignalFrame = {
  ts: 0,
  faceDetected: false,
  bellowsPosition: 0.5,
  bellowsPressure: 0,
  bellowsDirection: "turnaround",
  diaphragmShare: 0.42,
  breathSteadiness: 78,
  breathRate: null,
  breathConfidence: 0,
  breathHold: false,
  gazeScalar: 0.5,
  reedColumn: 2,
  mouthApertureRatio: 0.05,
  mouthCouplerActive: false,
  ear: 0.3,
  blinkPulse: false,
  blinkHold: false,
  talking: false,
  valveLockedBySpeech: false,
  pulseRate: null,
  pulseConfidence: 0,
  pulseStable: false,
  silhouette: null,
};

export default function App() {
  const [sourceMode, setSourceMode] = useState<InputSourceMode>("gate");
  const [bridgeEnv, setBridgeEnv] = useState<BridgeEnvironment>("checking");
  const [cameraConsent, setCameraConsent] = useState(false);
  const [enableCardioOptIn, setEnableCardioOptIn] = useState(false);
  const [replayMeta, setReplayMeta] = useState<ReplayMetadata | null>(null);

  const [selectedScoreId, setSelectedScoreId] = useState(CONCERTINA_SCORES[0].id);
  const [duetScore, setDuetScore] = useState<ConcertinaScore | null>(null);
  const [showPhraseScore, setShowPhraseScore] = useState(true);
  const [controlMode, setControlMode] = useState<ControlMode>("zero-hand-etude");
  const [autoBreathe, setAutoBreathe] = useState(true);
  const [muted, setMuted] = useState(false);
  const [richChord, setRichChord] = useState(true);
  const [invertPolarity, setInvertPolarity] = useState(false);
  const [selectedCameraId, setSelectedCameraId] = useState("");

  const [frame, setFrame] = useState<BellowsSignalFrame>(NEUTRAL_FRAME);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus | null>(null);
  const [samples, setSamples] = useState<ScrollSample[]>([]);
  const [etudeRunState, setEtudeRunState] = useState<"idle" | "running" | "complete">("idle");
  const [etudeFinalMetrics, setEtudeFinalMetrics] = useState<SessionSummaryMetrics | null>(null);
  const [scoreElapsedSec, setScoreElapsedSec] = useState(0);
  const [sessionClockSec, setSessionClockSec] = useState(0);
  const [replayProgressPct, setReplayProgressPct] = useState(0);
  const [playbackNonce, setPlaybackNonce] = useState(0);

  const [scrollPreviewUrl, setScrollPreviewUrl] = useState<string | null>(null);
  const [isExportingWav, setIsExportingWav] = useState(false);
  const [blinkNotice, setBlinkNotice] = useState<{
    label: string;
    kind: "quick" | "hold";
  } | null>(null);
  const blinkNoticeTimerRef = useRef<number | null>(null);

  // Live state refs read inside WebSocket callbacks and high-frequency audio loops
  const sourceModeRef = useRef<InputSourceMode>(sourceMode);
  const controlModeRef = useRef<ControlMode>(controlMode);
  const mutedRef = useRef<boolean>(muted);
  const richChordRef = useRef<boolean>(richChord);
  const selectedScoreRef = useRef(CONCERTINA_SCORES[0]);
  const scoreElapsedRef = useRef<number>(0);
  const etudeRunStateRef = useRef<"idle" | "running" | "complete">("idle");
  const etudeRunStartMsRef = useRef<number>(Date.now());
  const samplesRef = useRef<ScrollSample[]>([]);

  const audioRef = useRef<ConcertinaAudioEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const manualColumnRef = useRef<number>(2);
  const manualDroneRef = useRef<boolean>(false);
  const manualForceRef = useRef<"draw" | "press" | "idle">("idle");
  const dragStateRef = useRef<{ active: boolean; pressure: number; position: number }>({
    active: false,
    pressure: 0,
    position: 0.5,
  });
  const perfFramesRef = useRef<RecordedPerformanceFrame[]>([]);
  const sessionStartMsRef = useRef<number>(Date.now());
  const lastSamplePushMsRef = useRef<number>(0);

  const selectedScore = useMemo(() => {
    if (sourceMode === "duet" && duetScore) return duetScore;
    // The replayed take was a live run of Harbor Watch, so it is scored against that Etude only.
    if (sourceMode === "replay") return CONCERTINA_SCORES[0];
    return CONCERTINA_SCORES.find((s) => s.id === selectedScoreId) ?? CONCERTINA_SCORES[0];
  }, [sourceMode, duetScore, selectedScoreId]);

  useEffect(() => {
    sourceModeRef.current = sourceMode;
  }, [sourceMode]);

  useEffect(() => {
    controlModeRef.current = controlMode;
  }, [controlMode]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    richChordRef.current = richChord;
  }, [richChord]);

  useEffect(() => {
    selectedScoreRef.current = selectedScore;
  }, [selectedScore]);

  const metrics = useMemo(() => {
    const computed = computeSessionMetrics(samples, sourceMode === "duet");
    // No badges for input the player didn't make (the auto-breathe demo).
    const unplayed = sourceMode === "practice" && autoBreathe;
    return unplayed ? { ...computed, badges: [] } : computed;
  }, [samples, sourceMode, autoBreathe]);

  function getAudioEngine(): ConcertinaAudioEngine {
    if (!audioRef.current) {
      audioRef.current = new ConcertinaAudioEngine();
    }
    return audioRef.current;
  }

  function resolveColumnForMode(sigColumn: number, elapsedSec: number): number {
    if (controlModeRef.current === "gaze-lab") {
      return sigColumn;
    }
    if (
      controlModeRef.current === "zero-hand-etude" &&
      etudeRunStateRef.current === "running" &&
      !selectedScoreRef.current.isFreeBench
    ) {
      const slotInfo = getSlotAtTime(selectedScoreRef.current, elapsedSec);
      return slotInfo ? slotInfo.slot.column : manualColumnRef.current;
    }
    return manualColumnRef.current;
  }

  function applyLiveFrame(
    next: BellowsSignalFrame,
    forceCol?: number,
    forceDrone?: boolean,
    atMs?: number
  ) {
    const effCol = forceCol ?? next.reedColumn;
    const effDrone = forceDrone ?? next.mouthCouplerActive;
    const effRichChord = richChordRef.current;
    const merged: BellowsSignalFrame = {
      ...next,
      reedColumn: effCol,
      mouthCouplerActive: effDrone,
    };

    setFrame(merged);
    getAudioEngine().update({
      column: effCol,
      direction: merged.bellowsDirection,
      pressure: merged.bellowsPressure,
      diaphragmShare: merged.diaphragmShare,
      droneActive: effDrone,
      richChord: effRichChord,
      breathHold: merged.breathHold,
      muted: mutedRef.current,
    });

    // Replays pass the recorded frame time, so scoring samples the same frames on every run.
    const nowMs = atMs ?? Date.now();
    const clockSec = Number(((nowMs - sessionStartMsRef.current) / 1000).toFixed(2));
    setSessionClockSec(clockSec);
    perfFramesRef.current.push({
      tMs: nowMs,
      column: effCol,
      direction: merged.bellowsDirection,
      pressure: merged.bellowsPressure,
      diaphragmShare: merged.diaphragmShare,
      droneActive: effDrone,
      richChord: effRichChord,
    });
    if (perfFramesRef.current.length > 2400) {
      perfFramesRef.current.shift();
    }

    if (nowMs - lastSamplePushMsRef.current >= 220) {
      lastSamplePushMsRef.current = nowMs;
      const activeNote = getActiveNoteForColumn(effCol, merged.bellowsDirection);
      const isScoringRun =
        etudeRunStateRef.current === "running" &&
        !selectedScoreRef.current.isFreeBench &&
        !(sourceModeRef.current === "practice" && autoBreathe);
      const activeSlotInfo = isScoringRun
        ? getSlotAtTime(selectedScoreRef.current, scoreElapsedRef.current)
        : null;
      const evalRes = activeSlotInfo
        ? evaluateEtudeSlot(
            activeSlotInfo.slot,
            activeSlotInfo.elapsedInSlotSec,
            merged.bellowsDirection,
            effCol,
            sourceModeRef.current === "duet"
          )
        : null;

      const sampleRow: ScrollSample = {
        tSec: clockSec,
        scoreSec: Number(scoreElapsedRef.current.toFixed(2)),
        pressure: merged.bellowsPressure,
        direction: merged.bellowsDirection,
        column: effCol,
        note: activeNote?.note ?? null,
        diaphragmShare: merged.diaphragmShare,
        breathSteadiness: merged.breathSteadiness,
        phraseMatched: evalRes ? evalRes.matched : null,
        etudeOutcome: evalRes ? evalRes.outcome : null,
        talking: merged.talking,
        droneActive: effDrone,
        pulseRate: merged.pulseRate,
      };
      // Keep the whole Duet (about 70 s) so the final score covers every phrase.
      const keep = sourceModeRef.current === "duet" ? 600 : 260;
      const nextSamples = [...samplesRef.current.slice(-keep), sampleRow];
      samplesRef.current = nextSamples;
      setSamples(nextSamples);
    }
  }

  function teardownSource() {
    if (wsRef.current) {
      try {
        wsRef.current.send(JSON.stringify({ type: "stop" }));
        wsRef.current.close();
      } catch {
        // ignore close errors
      }
      wsRef.current = null;
    }
    audioRef.current?.silence();
  }

  function resetSessionCounters(initialRunState: "idle" | "running" = "running") {
    const now = Date.now();
    sessionStartMsRef.current = now;
    etudeRunStartMsRef.current = now;
    lastSamplePushMsRef.current = 0;
    perfFramesRef.current = [];
    dragStateRef.current.active = false;
    scoreElapsedRef.current = 0;
    samplesRef.current = [];
    etudeRunStateRef.current = initialRunState;
    setEtudeRunState(initialRunState);
    setEtudeFinalMetrics(null);
    setSamples([]);
    setScoreElapsedSec(0);
    setSessionClockSec(0);
    setReplayProgressPct(0);
  }

  function startEtudeRun() {
    const now = Date.now();
    etudeRunStartMsRef.current = now;
    scoreElapsedRef.current = 0;
    samplesRef.current = [];
    etudeRunStateRef.current = "running";
    controlModeRef.current = "zero-hand-etude";
    setControlMode("zero-hand-etude");
    setEtudeFinalMetrics(null);
    setSamples([]);
    setScoreElapsedSec(0);
    setEtudeRunState("running");
    getAudioEngine()
      .unlock()
      .then(() => getAudioEngine().triggerKeyClick(mutedRef.current));
  }

  function stopEtudeRun() {
    etudeRunStateRef.current = "idle";
    manualColumnRef.current = 2;
    controlModeRef.current = "keys-plus-breath";
    setControlMode("keys-plus-breath");
    setEtudeRunState("idle");
  }

  async function enterPractice() {
    teardownSource();
    resetSessionCounters("running");
    await getAudioEngine().unlock();
    manualColumnRef.current = 2;
    manualDroneRef.current = false;
    manualForceRef.current = "idle";
    controlModeRef.current = "zero-hand-etude";
    setControlMode("zero-hand-etude");
    setSourceMode("practice");
  }

  async function enterDuet() {
    teardownSource();
    resetSessionCounters("running");
    await getAudioEngine().unlock();
    manualColumnRef.current = 2;
    manualDroneRef.current = false;
    controlModeRef.current = "keys-plus-breath";
    setControlMode("keys-plus-breath");
    setSourceMode("duet");
    setPlaybackNonce((n) => n + 1);
  }

  async function enterReplay() {
    teardownSource();
    resetSessionCounters("running");
    await getAudioEngine().unlock();
    manualColumnRef.current = 2;
    manualDroneRef.current = false;
    controlModeRef.current = "zero-hand-etude";
    setControlMode("zero-hand-etude");
    setSourceMode("replay");
    setPlaybackNonce((n) => n + 1);
  }

  async function enterWebcam() {
    if (!cameraConsent) return;
    teardownSource();
    // Start Live Webcam in steady free-play on Column III (Mast) so buttons never jump unexpectedly
    // before the player clicks "Start 30s Zero-Hand Etude"
    resetSessionCounters("idle");
    await getAudioEngine().unlock();
    manualColumnRef.current = 2;
    manualDroneRef.current = false;
    controlModeRef.current = "keys-plus-breath";
    setControlMode("keys-plus-breath");
    setSourceMode("webcam");

    const wsProto = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${wsProto}://${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "list_cameras" }));
      ws.send(
        JSON.stringify({
          type: "start",
          consent: true,
          cameraId: selectedCameraId || null,
          enableCardio: enableCardioOptIn,
          invertPolarity,
        })
      );
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === "status") {
          setBridgeStatus(msg as BridgeStatus);
        } else if (msg.type === "signal") {
          const sig = msg as BellowsSignalFrame;
          // Toggle drone latch on intentional ~1s eye-close-and-reopen with audible brass stop click
          if (sig.blinkHold) {
            manualDroneRef.current = !manualDroneRef.current;
            getAudioEngine().triggerKeyClick(mutedRef.current);
            setBlinkNotice({
              kind: "hold",
              label: manualDroneRef.current
                ? "Long blink: Drone on (D3 + A3)"
                : "Long blink: Drone off",
            });
            if (blinkNoticeTimerRef.current !== null) {
              window.clearTimeout(blinkNoticeTimerRef.current);
            }
            blinkNoticeTimerRef.current = window.setTimeout(() => setBlinkNotice(null), 2600);
          } else if (sig.blinkPulse) {
            setBlinkNotice({
              kind: "quick",
              label: "Quick blink (ignored)",
            });
            if (blinkNoticeTimerRef.current !== null) {
              window.clearTimeout(blinkNoticeTimerRef.current);
            }
            blinkNoticeTimerRef.current = window.setTimeout(() => setBlinkNotice(null), 1400);
          }
          const tRun =
            etudeRunStateRef.current === "running"
              ? (Date.now() - etudeRunStartMsRef.current) / 1000
              : 0;
          scoreElapsedRef.current = tRun;
          const col = resolveColumnForMode(sig.reedColumn, tRun);
          const drone = sig.mouthCouplerActive || manualDroneRef.current;
          applyLiveFrame(sig, col, drone);
        }
      } catch {
        // ignore malformed packets
      }
    };
  }

  // Live Webcam Guided Phrase Scroll Clock (10Hz) with crisp 30s completion lock
  useEffect(() => {
    if (sourceMode !== "webcam") return;
    const timer = setInterval(() => {
      const clockSec = (Date.now() - sessionStartMsRef.current) / 1000;
      setSessionClockSec(clockSec);
      if (etudeRunStateRef.current === "running") {
        const runSec = (Date.now() - etudeRunStartMsRef.current) / 1000;
        const totalSec = selectedScoreRef.current.slots.reduce((s, x) => s + x.durationSec, 0);
        if (!selectedScoreRef.current.isFreeBench && totalSec > 0 && runSec >= totalSec) {
          scoreElapsedRef.current = totalSec;
          setScoreElapsedSec(totalSec);
          setEtudeFinalMetrics(computeSessionMetrics(samplesRef.current));
          etudeRunStateRef.current = "complete";
          setEtudeRunState("complete");
          manualColumnRef.current = 2;
          controlModeRef.current = "keys-plus-breath";
          setControlMode("keys-plus-breath");
          getAudioEngine().triggerKeyClick(mutedRef.current);
        } else {
          scoreElapsedRef.current = runSec;
          setScoreElapsedSec(runSec);
        }
      }
    }, 100);
    return () => clearInterval(timer);
  }, [sourceMode]);

  // Practice Bench 20Hz loop
  useEffect(() => {
    if (sourceMode !== "practice") return;
    let bellowsPos = 0.5;
    let lastTs = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const tSec =
        etudeRunStateRef.current === "running"
          ? (now - etudeRunStartMsRef.current) / 1000
          : 0;
      scoreElapsedRef.current = tSec;
      setScoreElapsedSec(tSec);

      let pressure = 0;
      if (dragStateRef.current.active) {
        pressure = dragStateRef.current.pressure;
        bellowsPos = dragStateRef.current.position;
      } else if (manualForceRef.current === "draw") {
        pressure = 0.72;
        bellowsPos = Math.min(0.95, bellowsPos + dt * 0.28);
      } else if (manualForceRef.current === "press") {
        pressure = -0.72;
        bellowsPos = Math.max(0.05, bellowsPos - dt * 0.28);
      } else if (autoBreathe) {
        const slotInfo =
          etudeRunStateRef.current === "running" ? getSlotAtTime(selectedScore, tSec) : null;
        if (slotInfo) {
          if (slotInfo.slot.direction === "hold") {
            pressure = 0;
          } else {
            const ramp = Math.min(1, slotInfo.elapsedInSlotSec / 0.45);
            pressure = (slotInfo.slot.direction === "draw" ? 0.74 : -0.74) * ramp;
            bellowsPos = Math.max(
              0.08,
              Math.min(
                0.92,
                bellowsPos + (slotInfo.slot.direction === "draw" ? 1 : -1) * dt * 0.22
              )
            );
          }
        } else {
          // Smooth 10s (6 BrPM) respiratory tide on Open Luthier Bench
          const phase = Math.sin((2 * Math.PI * tSec) / 10);
          pressure = phase * 0.78;
          bellowsPos = 0.5 - Math.cos((2 * Math.PI * tSec) / 10) * 0.36;
        }
      }

      const direction =
        pressure >= 0.11 ? "draw" : pressure <= -0.11 ? "press" : "turnaround";

      const effCol = resolveColumnForMode(manualColumnRef.current, tSec);

      applyLiveFrame(
        {
          ...NEUTRAL_FRAME,
          ts: now,
          faceDetected: true,
          bellowsPosition: Number(bellowsPos.toFixed(3)),
          bellowsPressure: Number(pressure.toFixed(3)),
          bellowsDirection: direction,
          diaphragmShare: 0.62,
          breathSteadiness: 92,
          breathRate: 6.0,
          breathConfidence: 100,
          reedColumn: effCol,
        },
        effCol,
        manualDroneRef.current
      );
    }, 50);

    return () => clearInterval(timer);
  }, [sourceMode, autoBreathe, selectedScore]);

  // Probe GET /health to distinguish Local SmartSpectra Bridge vs Hosted Static Preview
  useEffect(() => {
    let cancelled = false;
    fetch("/health", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return false;
        const ct = res.headers.get("content-type") || "";
        if (!ct.includes("application/json")) return false;
        const data = await res.json();
        return Boolean(data?.ok === true);
      })
      .then((isLocal) => {
        if (!cancelled) setBridgeEnv(isLocal ? "local" : "hosted");
      })
      .catch(() => {
        if (!cancelled) setBridgeEnv("hosted");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Live take replay: my real 30 s Harbor Watch run, played at its recorded timing and scored
  // exactly like the live camera run.
  useEffect(() => {
    if (sourceMode !== "replay") return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    fetch("/etude-take.json")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const frames = (data.frames ?? []) as Partial<BellowsSignalFrame>[];
        if (frames.length === 0) return;
        const etude = CONCERTINA_SCORES[0];
        const totalSec = etude.slots.reduce((sum, slot) => sum + slot.durationSec, 0);
        setReplayMeta({
          source: String(data.source ?? "Recorded live Etude take"),
          kind: String(data.kind ?? "recorded_live_etude_take"),
          frameCount: frames.length,
          durationSec: totalSec,
        });

        const startMs = Date.now();
        sessionStartMsRef.current = startMs;
        let next = 0;
        timer = setInterval(() => {
          const elapsed = (Date.now() - startMs) / 1000;
          while (next < frames.length && (frames[next].t ?? 0) <= Math.min(elapsed, totalSec)) {
            const f = frames[next];
            next += 1;
            const tVal = f.t ?? 0;
            scoreElapsedRef.current = tVal;
            if (f.blinkHold && !f.talking) manualDroneRef.current = !manualDroneRef.current;
            const col = getSlotAtTime(etude, tVal)?.slot.column ?? manualColumnRef.current;
            const merged = { ...NEUTRAL_FRAME, ...f, pulseRate: null, pulseConfidence: 0 };
            const drone = Boolean(f.mouthCouplerActive) || manualDroneRef.current;
            applyLiveFrame(merged, col, drone, startMs + tVal * 1000);
          }
          setScoreElapsedSec(Math.min(elapsed, totalSec));
          setReplayProgressPct(Math.min(100, (elapsed / totalSec) * 100));
          if (elapsed >= totalSec) {
            if (timer) clearInterval(timer);
            timer = null;
            audioRef.current?.silence();
            setEtudeFinalMetrics(computeSessionMetrics(samplesRef.current));
            etudeRunStateRef.current = "complete";
            setEtudeRunState("complete");
            getAudioEngine().triggerKeyClick(mutedRef.current);
          }
        }, 30);
      })
      .catch(() => {
        // Ignore fetch abort on quick mode switch
      });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [sourceMode, playbackNonce]);

  // Recorded Breath Duet: 4 Hz sitting loop
  useEffect(() => {
    if (sourceMode !== "duet") return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    fetch("/sample-bellows-sitting.json")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const frames = (data.frames ?? []) as BellowsSignalFrame[];
        if (frames.length === 0) return;

        const built = buildDuetScoreFromFrames(frames);
        selectedScoreRef.current = built;
        setDuetScore(built);

        const firstT = Number(frames[0]?.t ?? 0);
        const lastT = Number(frames[frames.length - 1]?.t ?? firstT);
        const durationSec = Number(
          typeof data.durationSec === "number"
            ? data.durationSec
            : Math.max(0, lastT - firstT).toFixed(1)
        );
        setReplayMeta({
          source:
            typeof data.source === "string" && data.source.trim()
              ? data.source
              : "Recorded Sitting (Replay)",
          kind: typeof data.kind === "string" ? data.kind : "recorded_sitting",
          frameCount: frames.length,
          durationSec,
        });

        // In Duet mode, compress dead silence gaps (> 2.0s, e.g. talking/rest stretches) down to
        // a brief 0.5s lead-in before the next real breath phrase so gameplay stays lively.
        const playbackIndices: number[] = [];
        let i = 0;
        while (i < frames.length) {
          if (frames[i].bellowsDirection !== "turnaround") {
            playbackIndices.push(i);
            i += 1;
          } else {
            let j = i;
            while (j < frames.length && frames[j].bellowsDirection === "turnaround") {
              j += 1;
            }
            const runLen = j - i;
            if (j >= frames.length) {
              // Keep at most 2 trailing turnaround frames at end of recording
              for (let k = i; k < Math.min(i + 2, j); k += 1) playbackIndices.push(k);
            } else if (runLen > 8) {
              // Keep 2 lead-in turnaround frames right before the next active stroke
              for (let k = j - 2; k < j; k += 1) playbackIndices.push(k);
            } else {
              for (let k = i; k < j; k += 1) playbackIndices.push(k);
            }
            i = j;
          }
        }

        let cursor = 0;
        timer = setInterval(() => {
          if (cursor >= playbackIndices.length) {
            if (timer) clearInterval(timer);
            timer = null;
            audioRef.current?.silence();
            setReplayProgressPct(100);
            setEtudeFinalMetrics(computeSessionMetrics(samplesRef.current, true));
            etudeRunStateRef.current = "complete";
            setEtudeRunState("complete");
            getAudioEngine().triggerKeyClick(mutedRef.current);
            return;
          }

          const frameIdx = playbackIndices[cursor];
          const current = frames[frameIdx];
          const tVal = Math.max(0, (current.t ?? frameIdx * 0.25) - firstT);
          scoreElapsedRef.current = tVal;
          setScoreElapsedSec(tVal);
          setReplayProgressPct(((cursor + 1) / playbackIndices.length) * 100);
          const col = resolveColumnForMode(current.reedColumn, tVal);
          // The player never opted into the recorded sitter's pulse, so don't show or export it.
          applyLiveFrame(
            { ...current, pulseRate: null, pulseConfidence: 0 },
            col,
            manualDroneRef.current
          );
          cursor += 1;
        }, 250);
      })
      .catch(() => {
        // Ignore fetch abort on quick mode switch
      });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [sourceMode, playbackNonce]);

  // Keyboard bindings for concertina columns (1-5 / A-G), Bellows (W/S/Up/Down), Drone (Space)
  useEffect(() => {
    if (sourceMode === "gate") return;

    function onKeyDown(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      const colMap: Record<string, number> = {
        "1": 0,
        "2": 1,
        "3": 2,
        "4": 3,
        "5": 4,
      };
      if (key in colMap && !e.repeat) {
        manualColumnRef.current = colMap[key];
        controlModeRef.current = "keys-plus-breath";
        setControlMode("keys-plus-breath");
        getAudioEngine().triggerKeyClick(mutedRef.current);
      } else if (key === "w" || e.key === "ArrowUp") {
        manualForceRef.current = "draw";
      } else if (key === "s" || e.key === "ArrowDown") {
        manualForceRef.current = "press";
      } else if (e.code === "Space" && !e.repeat) {
        if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) {
          return;
        }
        e.preventDefault();
        manualDroneRef.current = !manualDroneRef.current;
      }
    }

    function onKeyUp(e: KeyboardEvent) {
      const key = e.key.toLowerCase();
      if (key === "w" || key === "s" || e.key === "ArrowUp" || e.key === "ArrowDown") {
        manualForceRef.current = "idle";
      }
    }

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [sourceMode]);

  // Escape closes the scroll preview modal or immediately stops live webcam capture
  useEffect(() => {
    function onEscape(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      if (scrollPreviewUrl) {
        setScrollPreviewUrl(null);
        return;
      }
      if (sourceMode === "webcam") {
        teardownSource();
        setSourceMode("gate");
      }
    }
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [scrollPreviewUrl, sourceMode]);

  // Keep muted state reflected immediately when toggled
  useEffect(() => {
    if (muted) {
      audioRef.current?.silence();
    }
  }, [muted]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      teardownSource();
      audioRef.current?.dispose();
    };
  }, []);

  function handleSelectColumn(col: number) {
    manualColumnRef.current = col;
    controlModeRef.current = "keys-plus-breath";
    setControlMode("keys-plus-breath");
    getAudioEngine().unlock().then(() => {
      getAudioEngine().triggerKeyClick(mutedRef.current);
    });
    setFrame((prev) => ({ ...prev, reedColumn: col }));
  }

  function handleToggleDrone() {
    manualDroneRef.current = !manualDroneRef.current;
    setFrame((prev) => ({ ...prev, mouthCouplerActive: manualDroneRef.current }));
  }

  function handleTogglePolarity() {
    const next = !invertPolarity;
    setInvertPolarity(next);
    if (wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(JSON.stringify({ type: "set_polarity", invertPolarity: next }));
    }
  }

  function handleChangeCameraId(id: string) {
    setSelectedCameraId(id);
    if (cameraConsent && sourceMode === "webcam" && wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(
        JSON.stringify({
          type: "start",
          consent: true,
          cameraId: id || null,
          enableCardio: enableCardioOptIn,
          invertPolarity,
        })
      );
    }
  }

  function handleCalibrateNeutral() {
    if (wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(JSON.stringify({ type: "calibrate_neutral", durationMs: 3000 }));
    }
  }

  function handleResetCalibration() {
    if (wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(JSON.stringify({ type: "reset_calibration" }));
    }
  }

  function handleReconnectCamera() {
    if (!cameraConsent) return;
    if (wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(
        JSON.stringify({
          type: "start",
          consent: true,
          cameraId: selectedCameraId || null,
          enableCardio: enableCardioOptIn,
          invertPolarity,
        })
      );
      return;
    }
    void enterWebcam();
  }

  function handlePreviewScrollPng() {
    const url = renderMusicRollPngDataUrl({
      scoreTitle: selectedScore.title,
      sourceLabel:
        sourceMode === "webcam"
          ? "Live SmartSpectra Camera"
          : sourceMode === "replay"
            ? replayMeta?.source ?? "Recorded Sitting (Replay)"
            : sourceMode === "duet"
              ? "Duet with recorded SmartSpectra breath"
              : "Practice Bench",
      samples,
      metrics,
    });
    setScrollPreviewUrl(url);
  }

  async function handleDownloadWav() {
    setIsExportingWav(true);
    try {
      const blob = await renderPerformanceToWavBlob(perfFramesRef.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `bellows-${selectedScore.id}.wav`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setIsExportingWav(false);
    }
  }

  const modeLabel =
    sourceMode === "gate"
      ? "Camera off"
      : sourceMode === "practice"
        ? "Practice bench"
        : sourceMode === "duet"
          ? "Duet challenge"
          : sourceMode === "replay"
            ? "Live take replay"
            : "Live camera";

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
      {/* Compact single-line masthead */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#22364a] pb-4">
        <div className="flex items-baseline gap-4 min-w-0">
          <h1 className="font-display text-[1.9rem] sm:text-[2.25rem] font-semibold leading-none tracking-[-0.03em] text-[#f1f4f6] shrink-0">
            BELLOWS
          </h1>
          <p className="hidden md:block type-sm text-[#98a9b8] truncate">
            Bisonoric Anglo concertina driven by breath direction, silent holds, and ~1 s blink drone.
          </p>
        </div>

        <nav className="flex items-center gap-3 type-sm" aria-label="Workspace controls">
          <span className="text-[#98a9b8] tabular whitespace-nowrap">{modeLabel}</span>
          {sourceMode !== "gate" && (
            <button
              type="button"
              onClick={() => {
                teardownSource();
                setSourceMode("gate");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#22364a] bg-[#13212f] px-3 py-1.5 text-[#f1f4f6] hover:border-[#dba041] transition-[background-color,border-color] duration-150 ease-out cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Consent gate</span>
            </button>
          )}
          {sourceMode === "webcam" && (
            <button
              type="button"
              onClick={() => {
                teardownSource();
                setSourceMode("gate");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#eb684b] bg-[#eb684b]/14 px-3 py-1.5 font-semibold text-[#eb684b] hover:bg-[#eb684b]/24 transition-[background-color] duration-150 ease-out cursor-pointer whitespace-nowrap"
            >
              <span>Stop camera (Esc)</span>
            </button>
          )}
        </nav>
      </header>

      {sourceMode === "gate" ? (
        <ConsentGate
          bridgeEnv={bridgeEnv}
          cameraConsent={cameraConsent}
          enableCardioOptIn={enableCardioOptIn}
          onToggleCameraConsent={setCameraConsent}
          onToggleCardioOptIn={setEnableCardioOptIn}
          onEnterDuet={enterDuet}
          onEnterPractice={enterPractice}
          onEnterReplay={enterReplay}
          onConnectWebcam={enterWebcam}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 space-y-5">
            <ConcertinaSvg
              bellowsPosition={frame.bellowsPosition}
              bellowsPressure={frame.bellowsPressure}
              bellowsDirection={frame.bellowsDirection}
              reedColumn={frame.reedColumn}
              droneActive={frame.mouthCouplerActive}
              richChord={richChord}
              controlMode={controlMode}
              duetTargetColumn={(() => {
                if (sourceMode !== "duet" || etudeRunState !== "running") return null;
                if (selectedScore.id !== "recorded-breath-duet") return null;
                const info = getSlotAtTime(selectedScore, scoreElapsedSec);
                if (!info) return null;
                return info.slot.direction === "hold" ? "rest" : info.slot.column;
              })()}
              caption={
                sourceMode === "replay"
                  ? "My live take: the Etude steps the buttons, my recorded breath plays them"
                  : undefined
              }
              isEtudeAutoStepping={
                controlMode === "zero-hand-etude" &&
                etudeRunState === "running" &&
                !selectedScore.isFreeBench
              }
              etudeProgressLabel={
                etudeRunState === "running" && !selectedScore.isFreeBench
                  ? (() => {
                      const info = getSlotAtTime(selectedScore, scoreElapsedSec);
                      const idx = info
                        ? selectedScore.slots.findIndex((s) => s.id === info.slot.id)
                        : -1;
                      return idx >= 0 ? `Bar ${idx + 1}/${selectedScore.slots.length}` : null;
                    })()
                  : null
              }
              gazeScalar={frame.gazeScalar}
              neutralGaze={
                frame.calibration?.neutralGaze ?? bridgeStatus?.calibration?.neutralGaze ?? 0.5
              }
              showGazeNeedle={
                (sourceMode === "webcam" || sourceMode === "replay") &&
                controlMode === "gaze-lab"
              }
              onSelectColumn={handleSelectColumn}
              onToggleDrone={handleToggleDrone}
              onDragBellows={
                sourceMode === "practice"
                  ? (pressure, pos) => {
                      dragStateRef.current = { active: true, pressure, position: pos };
                    }
                  : undefined
              }
              onReleaseDragBellows={() => {
                dragStateRef.current.active = false;
              }}
            />

            <PerforatedRoll
              selectedScore={selectedScore}
              scoreElapsedSec={scoreElapsedSec}
              sessionClockSec={sessionClockSec}
              isGuidedActive={etudeRunState === "running"}
              etudeRunState={etudeRunState}
              etudeFinalMetrics={etudeFinalMetrics}
              canControlEtudeRun={sourceMode === "webcam" || sourceMode === "practice"}
              showPhraseScore={showPhraseScore}
              samples={samples}
              metrics={metrics}
              activeColumn={frame.reedColumn}
              activeDirection={frame.bellowsDirection}
              lockedLabel={sourceMode === "replay" ? "My live 30 s take" : undefined}
              onSelectScore={(nextId) => {
                setSelectedScoreId(nextId);
                const picked = CONCERTINA_SCORES.find((s) => s.id === nextId);
                if (picked?.isFreeBench) {
                  stopEtudeRun();
                } else if (sourceMode === "practice") {
                  selectedScoreRef.current = picked ?? CONCERTINA_SCORES[0];
                  startEtudeRun();
                } else {
                  setEtudeRunState("idle");
                  etudeRunStateRef.current = "idle";
                  setEtudeFinalMetrics(null);
                }
              }}
              onStartEtudeRun={() => {
                if (sourceMode === "duet") {
                  void enterDuet();
                } else if (sourceMode === "replay") {
                  void enterReplay();
                } else {
                  startEtudeRun();
                }
              }}
              onStopEtudeRun={stopEtudeRun}
              onTogglePhraseScore={setShowPhraseScore}
            />
          </div>

          <div className="lg:col-span-4 lg:sticky lg:top-5">
            <SignalReadoutBar
              sourceMode={sourceMode}
              frame={frame}
              bridgeStatus={bridgeStatus}
              controlMode={controlMode}
              autoBreathe={autoBreathe}
              muted={muted}
              richChord={richChord}
              invertPolarity={invertPolarity}
              selectedCameraId={selectedCameraId}
              enableCardioOptIn={enableCardioOptIn}
              replayMeta={replayMeta}
              replayProgressPct={replayProgressPct}
              duetScorePct={
                etudeRunState === "complete" && etudeFinalMetrics
                  ? etudeFinalMetrics.phraseMatchPct
                  : metrics.phraseMatchPct
              }
              duetComplete={sourceMode === "duet" && etudeRunState === "complete"}
              onRestartDuet={() => void enterDuet()}
              isExportingWav={isExportingWav}
              blinkNotice={blinkNotice}
              onChangeControlMode={(nextMode) => {
                if (
                  nextMode === "zero-hand-etude" &&
                  (sourceMode === "webcam" || sourceMode === "practice") &&
                  !selectedScore.isFreeBench
                ) {
                  startEtudeRun();
                  return;
                }
                if (nextMode !== "zero-hand-etude" && sourceMode === "webcam" && etudeRunState === "running") {
                  etudeRunStateRef.current = "idle";
                  setEtudeRunState("idle");
                }
                controlModeRef.current = nextMode;
                setControlMode(nextMode);
              }}
              onToggleAutoBreathe={setAutoBreathe}
              onManualBellowsForce={(dir) => {
                manualForceRef.current = dir;
              }}
              onToggleMuted={() => {
                setMuted((prev) => {
                  const next = !prev;
                  mutedRef.current = next;
                  return next;
                });
              }}
              onToggleRichChord={() => {
                setRichChord((prev) => {
                  const next = !prev;
                  richChordRef.current = next;
                  return next;
                });
              }}
              onTogglePolarity={handleTogglePolarity}
              onCalibrateNeutral={handleCalibrateNeutral}
              onResetCalibration={handleResetCalibration}
              onReconnectCamera={handleReconnectCamera}
              onSelectCameraId={handleChangeCameraId}
              onPreviewScrollPng={handlePreviewScrollPng}
              onDownloadWav={handleDownloadWav}
            />
          </div>
        </div>
      )}

      {/* Perforated Archival Scroll PNG Preview Modal */}
      {scrollPreviewUrl && (
        <div className="fixed inset-0 z-50 bg-[#070d12]/80 flex items-center justify-center p-4">
          <div className="max-w-4xl w-full rounded-xl border border-[#22364a] bg-[#13212f] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="type-heading text-[#f1f4f6]">
                Archival perforated concertina scroll
              </h3>
              <div className="flex items-center gap-2">
                <a
                  href={scrollPreviewUrl}
                  download={`bellows-scroll-${selectedScore.id}.png`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#dba041] px-3.5 py-2 type-sm font-semibold text-[#0d161f] hover:bg-[#e7b25a] transition-[background-color] duration-150 ease-out"
                >
                  <Download className="w-4 h-4" />
                  <span>Download .png</span>
                </a>
                <button
                  type="button"
                  aria-label="Close preview"
                  onClick={() => setScrollPreviewUrl(null)}
                  className="rounded-lg border border-[#22364a] bg-[#18293a] p-2 text-[#98a9b8] hover:text-[#f1f4f6] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={scrollPreviewUrl}
              alt="Rendered archival perforated concertina music roll"
              className="w-full h-auto rounded-lg border border-[#22364a]"
            />
          </div>
        </div>
      )}
    </main>
  );
}
