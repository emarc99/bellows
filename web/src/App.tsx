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
  computeSessionMetrics,
  getSlotAtTime,
  type ScrollSample,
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
  const [showPhraseScore, setShowPhraseScore] = useState(true);
  const [controlMode, setControlMode] = useState<ControlMode>("hands-free");
  const [autoBreathe, setAutoBreathe] = useState(true);
  const [muted, setMuted] = useState(false);
  const [richChord, setRichChord] = useState(true);
  const [invertPolarity, setInvertPolarity] = useState(false);
  const [selectedCameraId, setSelectedCameraId] = useState("");

  const [frame, setFrame] = useState<BellowsSignalFrame>(NEUTRAL_FRAME);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus | null>(null);
  const [samples, setSamples] = useState<ScrollSample[]>([]);
  const [scoreElapsedSec, setScoreElapsedSec] = useState(0);
  const [sessionClockSec, setSessionClockSec] = useState(0);
  const [replayProgressPct, setReplayProgressPct] = useState(0);

  const [scrollPreviewUrl, setScrollPreviewUrl] = useState<string | null>(null);
  const [isExportingWav, setIsExportingWav] = useState(false);

  // Live state refs read inside WebSocket callbacks and high-frequency audio loops
  const controlModeRef = useRef<ControlMode>(controlMode);
  const mutedRef = useRef<boolean>(muted);
  const richChordRef = useRef<boolean>(richChord);
  const selectedScoreRef = useRef(CONCERTINA_SCORES[0]);
  const scoreElapsedRef = useRef<number>(0);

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

  const selectedScore = useMemo(
    () => CONCERTINA_SCORES.find((s) => s.id === selectedScoreId) ?? CONCERTINA_SCORES[0],
    [selectedScoreId]
  );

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

  const metrics = useMemo(() => computeSessionMetrics(samples), [samples]);

  function getAudioEngine(): ConcertinaAudioEngine {
    if (!audioRef.current) {
      audioRef.current = new ConcertinaAudioEngine();
    }
    return audioRef.current;
  }

  function applyLiveFrame(next: BellowsSignalFrame, forceCol?: number, forceDrone?: boolean) {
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

    const nowMs = Date.now();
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
      const activeSlotInfo = getSlotAtTime(selectedScoreRef.current, scoreElapsedRef.current);
      const phraseMatched =
        activeSlotInfo && merged.bellowsDirection !== "turnaround"
          ? merged.bellowsDirection === activeSlotInfo.slot.direction &&
            effCol === activeSlotInfo.slot.column
          : null;

      setSamples((prev) => [
        ...prev.slice(-260),
        {
          tSec: clockSec,
          scoreSec: Number(scoreElapsedRef.current.toFixed(2)),
          pressure: merged.bellowsPressure,
          direction: merged.bellowsDirection,
          column: effCol,
          note: activeNote?.note ?? null,
          diaphragmShare: merged.diaphragmShare,
          breathSteadiness: merged.breathSteadiness,
          phraseMatched,
          talking: merged.talking,
          droneActive: effDrone,
          pulseRate: merged.pulseRate,
        },
      ]);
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

  function resetSessionCounters() {
    sessionStartMsRef.current = Date.now();
    lastSamplePushMsRef.current = 0;
    perfFramesRef.current = [];
    dragStateRef.current.active = false;
    scoreElapsedRef.current = 0;
    setSamples([]);
    setScoreElapsedSec(0);
    setSessionClockSec(0);
    setReplayProgressPct(0);
  }

  async function enterPractice() {
    teardownSource();
    resetSessionCounters();
    await getAudioEngine().unlock();
    manualColumnRef.current = 2;
    manualDroneRef.current = false;
    manualForceRef.current = "idle";
    setSourceMode("practice");
  }

  async function enterReplay() {
    teardownSource();
    resetSessionCounters();
    await getAudioEngine().unlock();
    manualColumnRef.current = 2;
    manualDroneRef.current = false;
    setSourceMode("replay");
  }

  async function enterWebcam() {
    if (!cameraConsent) return;
    teardownSource();
    resetSessionCounters();
    await getAudioEngine().unlock();
    setSourceMode("webcam");

    const wsProto = window.location.protocol === "https:" ? "wss" : "ws";
    const ws = new WebSocket(`${wsProto}://${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: "list_cameras" }));
      ws.send(
        JSON.stringify({
          type: "start",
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
          // Toggle drone latch ONLY on intentional 1.1s long-blink hold (never involuntary quick blinks)
          if (sig.blinkHold && !sig.talking && controlModeRef.current === "hands-free") {
            manualDroneRef.current = !manualDroneRef.current;
          }
          const col =
            controlModeRef.current === "keys-plus-breath"
              ? manualColumnRef.current
              : sig.reedColumn;
          const drone =
            controlModeRef.current === "keys-plus-breath"
              ? manualDroneRef.current
              : sig.mouthCouplerActive || manualDroneRef.current;
          applyLiveFrame(sig, col, drone);
        }
      } catch {
        // ignore malformed packets
      }
    };
  }

  // Live Webcam Guided Phrase Scroll Clock (10Hz)
  useEffect(() => {
    if (sourceMode !== "webcam") return;
    const timer = setInterval(() => {
      const tSec = (Date.now() - sessionStartMsRef.current) / 1000;
      scoreElapsedRef.current = tSec;
      setScoreElapsedSec(tSec);
      setSessionClockSec(tSec);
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
      const tSec = (now - sessionStartMsRef.current) / 1000;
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
        // Smooth 10s (6 BrPM) respiratory tide (inhale draw / exhale press)
        const phase = Math.sin((2 * Math.PI * tSec) / 10);
        pressure = phase * 0.78;
        bellowsPos = 0.5 - Math.cos((2 * Math.PI * tSec) / 10) * 0.36;
      }

      const direction =
        pressure >= 0.11 ? "draw" : pressure <= -0.11 ? "press" : "turnaround";

      // When in hands-free mode + autoBreathe (and not dragging), follow selected score columns
      let effCol = manualColumnRef.current;
      if (
        controlModeRef.current === "hands-free" &&
        autoBreathe &&
        !dragStateRef.current.active &&
        selectedScore.slots.length > 0
      ) {
        const slotInfo = getSlotAtTime(selectedScore, tSec);
        if (slotInfo) {
          effCol = slotInfo.slot.column;
        }
      }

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

  // Replay 4Hz Recorded Calibration / Sitting loop
  useEffect(() => {
    if (sourceMode !== "replay") return;
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    fetch("/sample-bellows-sitting.json")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const frames = (data.frames ?? []) as BellowsSignalFrame[];
        if (frames.length === 0) return;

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

        let idx = 0;
        timer = setInterval(() => {
          const current = frames[idx];
          const tVal = current.t ?? idx * 0.25;
          scoreElapsedRef.current = tVal;
          setScoreElapsedSec(tVal);
          setReplayProgressPct(((idx + 1) / frames.length) * 100);
          if (
            current.blinkHold &&
            !current.talking &&
            controlModeRef.current === "hands-free"
          ) {
            manualDroneRef.current = !manualDroneRef.current;
          }
          const col =
            controlModeRef.current === "keys-plus-breath"
              ? manualColumnRef.current
              : current.reedColumn;
          const drone =
            controlModeRef.current === "keys-plus-breath"
              ? manualDroneRef.current
              : current.mouthCouplerActive || manualDroneRef.current;
          applyLiveFrame(current, col, drone);
          idx = (idx + 1) % frames.length;
        }, 250);
      })
      .catch(() => {
        // Ignore fetch abort on quick mode switch
      });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [sourceMode]);

  // Keyboard bindings for concertina columns (1-5 / A-G), Bellows (W/S/Up/Down), Drone (Space)
  useEffect(() => {
    if (sourceMode === "gate") return;

    function onKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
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
    if (sourceMode === "webcam" && wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(
        JSON.stringify({
          type: "start",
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
    if (wsRef.current && wsRef.current.readyState === 1) {
      wsRef.current.send(
        JSON.stringify({
          type: "start",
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

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Masthead */}
      <header className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 border-b-2 border-[#2c1810] pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#c88a2e] font-semibold">
            Anglo-Style Free-Reed Breath Concertina · Presage SmartSpectra SDK
          </p>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#2c1810] mt-1">
            BELLOWS
          </h1>
          <p className="mt-1 text-sm text-[#5f666d] max-w-2xl">
            Bisonoric folk phrasing where every inhale draws an open chord, every exhale presses its
            resolution, and hands-free gaze or mouth-vent valves blend the mahogany reed chamber.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          {sourceMode !== "gate" && (
            <button
              type="button"
              onClick={() => {
                teardownSource();
                setSourceMode("gate");
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2c1810]/30 bg-[#fffaf0] px-3 py-1.5 text-[#2c1810] hover:bg-[#efe6d5] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Consent Gate</span>
            </button>
          )}
          {sourceMode === "webcam" && (
            <button
              type="button"
              onClick={() => {
                teardownSource();
                setSourceMode("gate");
              }}
              className="inline-flex items-center gap-1.5 rounded border border-[#c8553d] bg-[#fef2f0] px-2.5 py-1.5 font-semibold text-[#c8553d] hover:bg-[#fde3df] cursor-pointer"
            >
              <span className="h-2 w-2 rounded-full bg-[#c8553d] animate-pulse" />
              <span>CAMERA ON · ESC TO STOP</span>
            </button>
          )}
          <span className="px-2.5 py-1.5 rounded border border-[#1f7a6b]/35 bg-[#ecfdf5] text-[#1f7a6b]">
            Source: {sourceMode.toUpperCase()}
          </span>
        </div>
      </header>

      {sourceMode === "gate" ? (
        <ConsentGate
          bridgeEnv={bridgeEnv}
          cameraConsent={cameraConsent}
          enableCardioOptIn={enableCardioOptIn}
          onToggleCameraConsent={setCameraConsent}
          onToggleCardioOptIn={setEnableCardioOptIn}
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
              talking={frame.talking}
              gazeScalar={frame.gazeScalar}
              neutralGaze={
                frame.calibration?.neutralGaze ?? bridgeStatus?.calibration?.neutralGaze ?? 0.5
              }
              showGazeNeedle={sourceMode === "webcam" || sourceMode === "replay"}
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
              isGuidedActive={true}
              showPhraseScore={showPhraseScore}
              samples={samples}
              metrics={metrics}
              activeColumn={frame.reedColumn}
              activeDirection={frame.bellowsDirection}
              onSelectScore={setSelectedScoreId}
              onTogglePhraseScore={setShowPhraseScore}
            />
          </div>

          <div className="lg:col-span-4">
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
              isExportingWav={isExportingWav}
              onChangeControlMode={(nextMode) => {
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
        <div className="fixed inset-0 z-50 bg-[#2c1810]/65 flex items-center justify-center p-4">
          <div className="max-w-4xl w-full rounded-2xl border-2 border-[#2c1810] bg-[#fffaf0] p-4 sm:p-5 space-y-3 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-serif-display text-2xl text-[#2c1810]">
                Archival Perforated Concertina Scroll
              </h3>
              <div className="flex items-center gap-2">
                <a
                  href={scrollPreviewUrl}
                  download={`bellows-scroll-${selectedScore.id}.png`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1f7a6b] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#176053]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PNG</span>
                </a>
                <button
                  type="button"
                  onClick={() => setScrollPreviewUrl(null)}
                  className="rounded-lg border border-[#ddd2be] p-1.5 text-[#5f666d] hover:text-[#2c1810] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <img
              src={scrollPreviewUrl}
              alt="Rendered Archival Perforated Concertina Music Roll"
              className="w-full h-auto rounded-lg border border-[#ddd2be]"
            />
          </div>
        </div>
      )}
    </main>
  );
}
