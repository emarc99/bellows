import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  FileAudio,
  Heart,
  RefreshCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type {
  BellowsSignalFrame,
  BridgeStatus,
  ControlMode,
  InputSourceMode,
  ReplayMetadata,
} from "../types/bellows";

interface SignalReadoutBarProps {
  sourceMode: InputSourceMode;
  frame: BellowsSignalFrame;
  bridgeStatus: BridgeStatus | null;
  controlMode: ControlMode;
  autoBreathe: boolean;
  muted: boolean;
  invertPolarity: boolean;
  selectedCameraId: string;
  enableCardioOptIn: boolean;
  richChord: boolean;
  replayMeta: ReplayMetadata | null;
  replayProgressPct: number;
  duetScorePct?: number | null;
  duetComplete?: boolean;
  onRestartDuet?: () => void;
  isExportingWav: boolean;
  blinkNotice?: { label: string; kind: "quick" | "hold" } | null;
  onChangeControlMode: (mode: ControlMode) => void;
  onToggleAutoBreathe: (val: boolean) => void;
  onManualBellowsForce: (dir: "draw" | "press" | "idle") => void;
  onToggleMuted: () => void;
  onToggleRichChord: () => void;
  onTogglePolarity: () => void;
  onCalibrateNeutral: () => void;
  onResetCalibration: () => void;
  onReconnectCamera: () => void;
  onSelectCameraId: (id: string) => void;
  onPreviewScrollPng: () => void;
  onDownloadWav: () => void;
}

export function SignalReadoutBar({
  sourceMode,
  frame,
  bridgeStatus,
  controlMode,
  autoBreathe,
  muted,
  invertPolarity,
  selectedCameraId,
  enableCardioOptIn,
  richChord,
  replayMeta,
  replayProgressPct,
  duetScorePct,
  duetComplete,
  onRestartDuet,
  isExportingWav,
  blinkNotice,
  onChangeControlMode,
  onToggleAutoBreathe,
  onManualBellowsForce,
  onToggleMuted,
  onToggleRichChord,
  onTogglePolarity,
  onCalibrateNeutral,
  onResetCalibration,
  onReconnectCamera,
  onSelectCameraId,
  onPreviewScrollPng,
  onDownloadWav,
}: SignalReadoutBarProps) {
  const calStatus = frame.calibration ?? bridgeStatus?.calibration;
  const chestPct = Math.round((1 - frame.diaphragmShare) * 100);
  const diaphragmPct = Math.round(frame.diaphragmShare * 100);

  return (
    <aside className="rounded-xl border border-[#22364a] bg-[#13212f] p-5 space-y-5">
      <div className="flex items-center justify-between gap-2 border-b border-[#22364a] pb-4">
        <h2 className="type-heading text-[#f1f4f6]">Signal bench</h2>

        <button
          type="button"
          onClick={onToggleMuted}
          aria-pressed={muted}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 type-sm font-medium transition-[background-color,border-color,color] duration-150 ease-out cursor-pointer ${
            muted
              ? "border-[#eb684b]/60 bg-[#eb684b]/12 text-[#eb684b]"
              : "border-[#2ec4a6]/55 bg-[#2ec4a6]/12 text-[#2ec4a6]"
          }`}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          <span>{muted ? "Muted" : "Reeds live"}</span>
        </button>
      </div>

      {/* Mode-specific controls (separated by hairlines, no nested card cages) */}
      {sourceMode === "practice" && (
        <div className="space-y-3 border-b border-[#22364a] pb-5">
          <div className="flex items-center justify-between gap-2">
            <span className="type-sm font-semibold text-[#f1f4f6]">Practice bellows</span>
            <label className="inline-flex items-center gap-2 type-sm text-[#98a9b8] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoBreathe}
                onChange={(e) => onToggleAutoBreathe(e.target.checked)}
                className="h-4 w-4 accent-[#2ec4a6] cursor-pointer"
              />
              <span>Auto-breathe (6 BrPM)</span>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onMouseDown={() => onManualBellowsForce("draw")}
              onMouseUp={() => onManualBellowsForce("idle")}
              onMouseLeave={() => onManualBellowsForce("idle")}
              onTouchStart={() => onManualBellowsForce("draw")}
              onTouchEnd={() => onManualBellowsForce("idle")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#2ec4a6]/70 bg-[#2ec4a6]/12 px-3 py-2 type-sm font-semibold text-[#2ec4a6] hover:bg-[#2ec4a6]/22 transition-[background-color] duration-150 ease-out cursor-pointer select-none"
            >
              <ArrowDown className="w-4 h-4" />
              <span>Draw (W)</span>
            </button>
            <button
              type="button"
              onMouseDown={() => onManualBellowsForce("press")}
              onMouseUp={() => onManualBellowsForce("idle")}
              onMouseLeave={() => onManualBellowsForce("idle")}
              onTouchStart={() => onManualBellowsForce("press")}
              onTouchEnd={() => onManualBellowsForce("idle")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#eb684b]/70 bg-[#eb684b]/12 px-3 py-2 type-sm font-semibold text-[#eb684b] hover:bg-[#eb684b]/22 transition-[background-color] duration-150 ease-out cursor-pointer select-none"
            >
              <ArrowUp className="w-4 h-4" />
              <span>Press (S)</span>
            </button>
          </div>
          <p className="type-sm text-[#98a9b8]">
            Drag the bellows pleats horizontally, press W or S, switch columns with 1 to 5, and toggle the drone with Space. Untick auto-breathe to be scored.
          </p>
        </div>
      )}

      {(sourceMode === "replay" || sourceMode === "duet") && (
        <div className="space-y-2.5 border-b border-[#22364a] pb-5">
          {sourceMode === "duet" ? (
            <>
              <div className="flex items-center justify-between type-sm tabular">
                <span className="font-semibold text-[#f1f4f6]">Duet score</span>
                <span
                  className={`font-semibold ${
                    (duetScorePct ?? 0) > 27 ? "text-[#2ec4a6]" : "text-[#dba041]"
                  }`}
                >
                  {duetScorePct !== null && duetScorePct !== undefined ? `${duetScorePct}%` : "—"} ·
                  baseline 27%
                </span>
              </div>
              <div className="flex items-center justify-between text-xs tabular text-[#98a9b8]">
                <span>{duetComplete ? "Duet complete" : "Playback progress"}</span>
                <span>{Math.round(replayProgressPct)}%</span>
              </div>
              <div className="h-2 rounded-full bg-[#0a121a] overflow-hidden">
                <div
                  className="h-full bg-[#2ec4a6] transition-[width] duration-200 ease-out"
                  style={{ width: `${Math.min(100, Math.max(0, replayProgressPct))}%` }}
                />
              </div>
              <p className="type-sm text-[#98a9b8] tabular">
                Real SmartSpectra breath drives the bellows (long pauses trimmed). Press keys 1 to 5
                to match each target column and beat the 27% hands-off baseline.
              </p>
              {duetComplete && onRestartDuet && (
                <button
                  type="button"
                  onClick={onRestartDuet}
                  className="w-full rounded-lg bg-[#dba041] px-3 py-2 type-sm font-semibold text-[#0d161f] hover:bg-[#e7b25a] cursor-pointer"
                >
                  Play duet again
                </button>
              )}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between type-sm tabular">
                <span className="font-semibold text-[#f1f4f6]">My live take, replayed</span>
                <span className="font-semibold text-[#2ec4a6]">
                  {Math.round(replayProgressPct)}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#0a121a] overflow-hidden">
                <div
                  className="h-full bg-[#2ec4a6] transition-[width] duration-200 ease-out"
                  style={{ width: `${Math.min(100, Math.max(0, replayProgressPct))}%` }}
                />
              </div>
              <p className="type-sm text-[#98a9b8] tabular">
                {replayMeta?.frameCount ?? "..."} recorded SmartSpectra frames from my live 30-second
                Harbor Watch run, at their original timing and scored the same way. It scored 87% on
                camera.
              </p>
            </>
          )}
        </div>
      )}

      {sourceMode === "webcam" && bridgeStatus && (
        <div className="space-y-3 border-b border-[#22364a] pb-5">
          <div className="flex flex-wrap items-center justify-between gap-2 type-sm tabular">
            <span className="font-semibold text-[#f1f4f6]">
              Bridge {bridgeStatus.state} · {bridgeStatus.fps ?? frame.fps ?? 0} Hz
            </span>
            <span className="text-[#98a9b8]">{bridgeStatus.validation}</span>
          </div>
          {bridgeStatus.validationHint && (
            <p className="type-sm text-[#dba041]">{bridgeStatus.validationHint}</p>
          )}
          {bridgeStatus.error && (
            <p className="type-sm text-[#eb684b] font-medium">{bridgeStatus.error}</p>
          )}
          {bridgeStatus.cameras.length > 0 && (
            <select
              aria-label="Webcam device"
              value={selectedCameraId}
              onChange={(e) => onSelectCameraId(e.target.value)}
              className="w-full rounded-lg border border-[#22364a] bg-[#0a121a] px-3 py-2 type-sm text-[#f1f4f6]"
            >
              <option value="">Default camera</option>
              {bridgeStatus.cameras.map((cam) => (
                <option key={cam.id} value={cam.id}>
                  {cam.name || cam.id}
                </option>
              ))}
            </select>
          )}
          {frame.faceLostPaused && (
            <p className="type-sm font-semibold text-[#dba041]">
              Face out of view. Reeds paused until centered.
            </p>
          )}
          {frame.landmarksFrozen && (
            <p className="type-sm font-semibold text-[#dba041]">
              Head turned past camera edge. Look slightly toward center.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={Boolean(calStatus?.active)}
              onClick={onCalibrateNeutral}
              className="rounded-lg bg-[#2ec4a6] px-3 py-1.5 type-sm font-semibold text-[#0d161f] hover:bg-[#49d3b7] transition-[background-color,opacity] duration-150 ease-out cursor-pointer disabled:opacity-55 tabular"
            >
              {calStatus?.active
                ? `Calibrating (${Math.ceil((calStatus.remainingMs ?? 0) / 1000)}s)`
                : calStatus?.calibrated
                  ? `Calibrated (${calStatus.neutralGaze.toFixed(2)})`
                  : "Calibrate neutral (3s)"}
            </button>
            {calStatus?.calibrated && (
              <button
                type="button"
                onClick={onResetCalibration}
                className="rounded-lg border border-[#22364a] bg-[#18293a] px-3 py-1.5 type-sm text-[#98a9b8] hover:text-[#f1f4f6] cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
          {calStatus?.note && <p className="type-sm text-[#dba041]">{calStatus.note}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onTogglePolarity}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#22364a] bg-[#18293a] px-3 py-1.5 type-sm text-[#f1f4f6] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Polarity: {invertPolarity ? "Inverted" : "Standard"}</span>
              </button>
              <button
                type="button"
                onClick={onReconnectCamera}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#22364a] bg-[#18293a] px-3 py-1.5 type-sm text-[#dba041] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reconnect</span>
              </button>
            </div>

            {frame.silhouette && frame.silhouette.length > 0 && (
              <svg
                viewBox="0 0 60 60"
                aria-label="Privacy-safe 36-point face silhouette"
                className="w-12 h-12 rounded-lg border border-[#22364a] bg-[#0a121a]"
              >
                <polygon
                  points={frame.silhouette
                    .map((p) => `${(10 + p.x * 40).toFixed(1)},${(10 + p.y * 40).toFixed(1)}`)
                    .join(" ")}
                  fill="#2ec4a6"
                  fillOpacity="0.18"
                  stroke="#2ec4a6"
                  strokeWidth="1.4"
                />
              </svg>
            )}
          </div>
        </div>
      )}

      {/* Chamber pressure */}
      <div className="space-y-2">
        <div className="flex items-center justify-between type-sm tabular">
          <span className="text-[#eb684b] font-medium">Press (-1)</span>
          <span className="font-semibold text-[#f1f4f6]">
            {frame.bellowsPressure >= 0 ? "+" : ""}
            {frame.bellowsPressure.toFixed(2)}
          </span>
          <span className="text-[#2ec4a6] font-medium">Draw (+1)</span>
        </div>
        <div className="relative h-2.5 rounded-full bg-[#0a121a] overflow-hidden">
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[#98a9b8]/55" />
          <div
            className="absolute top-0 bottom-0 transition-[left,width,background-color] duration-100 ease-out"
            style={{
              left: frame.bellowsPressure >= 0 ? "50%" : `${50 + frame.bellowsPressure * 50}%`,
              width: `${Math.abs(frame.bellowsPressure) * 50}%`,
              backgroundColor: frame.bellowsPressure >= 0 ? "#2ec4a6" : "#eb684b",
            }}
          />
        </div>
      </div>

      {/* Chest vs diaphragm balance */}
      <div className="space-y-2">
        {sourceMode === "webcam" && frame.hasLowerTrace === false ? (
          <div className="space-y-1">
            <div className="flex items-center justify-between type-sm text-[#98a9b8]">
              <span>Upper chest trace active</span>
              <span className="text-[#dba041]">Lower ribcage out of frame</span>
            </div>
            <p className="type-sm text-[#98a9b8]/85">
              Step back slightly to measure chest and diaphragm split.
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between type-sm tabular text-[#98a9b8]">
              <span>Chest {chestPct}%</span>
              <span>Diaphragm {diaphragmPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#0a121a] overflow-hidden flex">
              <div
                className="bg-[#5f7890] h-full transition-[width] duration-150 ease-out"
                style={{ width: `${chestPct}%` }}
              />
              <div
                className="bg-[#dba041] h-full transition-[width] duration-150 ease-out"
                style={{ width: `${diaphragmPct}%` }}
              />
            </div>
          </>
        )}
      </div>

      {/* Connected segmented controls */}
      <div className="space-y-3 border-t border-[#22364a] pt-4">
        {sourceMode !== "replay" && (
        <div className="space-y-1.5">
          <span className="block type-sm text-[#98a9b8]">Column control</span>
          <div
            role="group"
            aria-label="Column control mode"
            className="grid grid-cols-3 rounded-lg border border-[#22364a] bg-[#0a121a] overflow-hidden type-sm"
          >
            <button
              type="button"
              aria-pressed={controlMode === "zero-hand-etude"}
              onClick={() => onChangeControlMode("zero-hand-etude")}
              className={`px-2 py-2 transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                controlMode === "zero-hand-etude"
                  ? "bg-[#dba041] text-[#0d161f] font-semibold"
                  : "text-[#98a9b8] hover:text-[#f1f4f6]"
              }`}
            >
              Zero-hand
            </button>
            <button
              type="button"
              aria-pressed={controlMode === "keys-plus-breath"}
              onClick={() => onChangeControlMode("keys-plus-breath")}
              className={`px-2 py-2 border-l border-[#22364a] transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                controlMode === "keys-plus-breath"
                  ? "bg-[#dba041] text-[#0d161f] font-semibold"
                  : "text-[#98a9b8] hover:text-[#f1f4f6]"
              }`}
            >
              Keys 1 to 5
            </button>
            <button
              type="button"
              aria-pressed={controlMode === "gaze-lab"}
              onClick={() => onChangeControlMode("gaze-lab")}
              className={`px-2 py-2 border-l border-[#22364a] transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                controlMode === "gaze-lab"
                  ? "bg-[#dba041] text-[#0d161f] font-semibold"
                  : "text-[#98a9b8] hover:text-[#f1f4f6]"
              }`}
            >
              Gaze (lab)
            </button>
          </div>
          {controlMode === "zero-hand-etude" && (
            <p className="type-sm text-[#98a9b8]">
              Score steps the reed column automatically. Your breath direction and silent holds decide every note.
            </p>
          )}
          {controlMode === "gaze-lab" && (
            <p className="type-sm text-[#dba041]">
              Experimental 5-zone webcam gaze. Use Zero-hand or Keys 1 to 5 for exact phrase timing.
            </p>
          )}
        </div>
        )}

        <div className="space-y-1.5">
          <span className="block type-sm text-[#98a9b8]">Reed voicing</span>
          <div
            role="group"
            aria-label="Reed voicing stop"
            className="grid grid-cols-2 rounded-lg border border-[#22364a] bg-[#0a121a] overflow-hidden type-sm"
          >
            <button
              type="button"
              aria-pressed={richChord}
              onClick={() => {
                if (!richChord) onToggleRichChord();
              }}
              className={`px-2.5 py-2 transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                richChord
                  ? "bg-[#18293a] text-[#dba041] font-semibold"
                  : "text-[#98a9b8] hover:text-[#f1f4f6]"
              }`}
            >
              Open dyad
            </button>
            <button
              type="button"
              aria-pressed={!richChord}
              onClick={() => {
                if (richChord) onToggleRichChord();
              }}
              className={`px-2.5 py-2 border-l border-[#22364a] transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                !richChord
                  ? "bg-[#18293a] text-[#f1f4f6] font-semibold"
                  : "text-[#98a9b8] hover:text-[#f1f4f6]"
              }`}
            >
              Solo reed
            </button>
          </div>
        </div>
      </div>

      {/* Drone, stillness & pulse status rows */}
      <div className="grid grid-cols-2 gap-4 border-t border-[#22364a] pt-4 type-sm tabular">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-[#f1f4f6] font-semibold">
            <Eye
              className={`w-4 h-4 shrink-0 ${
                frame.mouthCouplerActive ? "text-[#dba041]" : "text-[#98a9b8]"
              }`}
            />
            <span>
              {frame.mouthCouplerActive
                ? "Drone on (D3 + A3)"
                : frame.breathHold
                  ? "Hold (silent)"
                  : "Drone off"}
            </span>
          </div>
          <p className={blinkNotice?.kind === "hold" ? "text-[#dba041] font-medium" : "text-[#98a9b8]"}>
            {blinkNotice
              ? blinkNotice.label
              : sourceMode === "webcam" && frame.ear !== null
                ? `EAR ${frame.ear.toFixed(2)} · ~1s blink toggles`
                : `Steadiness ${frame.breathSteadiness}%`}
          </p>
        </div>

        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-[#f1f4f6] font-semibold">
            <Heart className="w-4 h-4 shrink-0 text-[#eb684b]" />
            <span>
              {sourceMode !== "webcam" || !enableCardioOptIn
                ? "Pulse off"
                : frame.pulseRate !== null
                  ? `${frame.pulseRate} BPM`
                  : "Below 40%"}
            </span>
          </div>
          <p className="text-[#98a9b8]">
            {frame.breathRate ? `${frame.breathRate} BrPM` : "Warming rate"}
          </p>
        </div>
      </div>

      {/* Keepsake exports */}
      <div className="border-t border-[#22364a] pt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onPreviewScrollPng}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#dba041] px-3 py-2.5 type-sm font-semibold text-[#0d161f] hover:bg-[#e7b25a] transition-[background-color] duration-150 ease-out cursor-pointer"
        >
          <Eye className="w-4 h-4" />
          <span>Preview scroll</span>
        </button>

        <button
          type="button"
          disabled={isExportingWav}
          onClick={onDownloadWav}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#22364a] bg-[#18293a] px-3 py-2.5 type-sm font-semibold text-[#f1f4f6] hover:border-[#dba041] transition-[background-color,border-color,opacity] duration-150 ease-out cursor-pointer disabled:opacity-50"
        >
          {isExportingWav ? (
            <Download className="w-4 h-4" />
          ) : (
            <FileAudio className="w-4 h-4 text-[#dba041]" />
          )}
          <span>{isExportingWav ? "Rendering..." : "Export .wav"}</span>
        </button>
      </div>
    </aside>
  );
}
