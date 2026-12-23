import {
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  FileAudio,
  Heart,
  MicOff,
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
  isExportingWav: boolean;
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
  isExportingWav,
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
    <aside className="rounded-2xl border border-[#ddd2be] bg-[#fffaf0] p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ddd2be]">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#c88a2e]">
            Luthier Gauges &amp; Hands-Free Valve Control
          </span>
          <h2 className="font-serif-display text-2xl text-[#2c1810]">Signal Bench</h2>
        </div>

        <button
          type="button"
          onClick={onToggleMuted}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs cursor-pointer ${
            muted
              ? "border-[#c8553d]/40 bg-[#fef2f0] text-[#c8553d]"
              : "border-[#1f7a6b]/40 bg-[#ecfdf5] text-[#1f7a6b]"
          }`}
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span>{muted ? "Muted" : "Reeds Live"}</span>
        </button>
      </div>

      {/* Mode-specific Controls */}
      {sourceMode === "practice" && (
        <div className="rounded-xl border border-[#ddd2be] bg-[#f6efe2]/80 p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] font-bold text-[#2c1810]">
              PRACTICE BELLOWS CONTROLS
            </span>
            <label className="inline-flex items-center gap-1.5 font-mono text-[11px] cursor-pointer">
              <input
                type="checkbox"
                checked={autoBreathe}
                onChange={(e) => onToggleAutoBreathe(e.target.checked)}
                className="accent-[#1f7a6b]"
              />
              <span>Auto-Breathe (6 BrPM)</span>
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
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1f7a6b] bg-[#ecfdf5] px-2.5 py-2 font-mono text-xs font-semibold text-[#1f7a6b] hover:bg-[#d8f6ea] cursor-pointer select-none"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              <span>Hold Draw (W / ↑)</span>
            </button>
            <button
              type="button"
              onMouseDown={() => onManualBellowsForce("press")}
              onMouseUp={() => onManualBellowsForce("idle")}
              onMouseLeave={() => onManualBellowsForce("idle")}
              onTouchStart={() => onManualBellowsForce("press")}
              onTouchEnd={() => onManualBellowsForce("idle")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#c8553d] bg-[#fef2f0] px-2.5 py-2 font-mono text-xs font-semibold text-[#c8553d] hover:bg-[#fde3df] cursor-pointer select-none"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <span>Hold Press (S / ↓)</span>
            </button>
          </div>
          <p className="text-[11px] text-[#5f666d]">
            Drag the bellows pleats horizontally, use <code>W / S</code>, switch columns with{" "}
            <code>1–5</code>, and latch the Drone Coupler with <code>Space</code>.
          </p>
        </div>
      )}

      {sourceMode === "replay" && (
        <div className="rounded-xl border border-[#1f7a6b]/35 bg-[#ecfdf5]/75 p-3 space-y-2">
          <div className="flex items-center justify-between font-mono text-[11px] text-[#13293d]">
            <span className="font-bold text-[#1f7a6b]">CALIBRATION &amp; CAPTURE REPLAY</span>
            <span>{Math.round(replayProgressPct)}%</span>
          </div>
          <div className="h-2 rounded-full bg-white border border-[#ddd2be] overflow-hidden">
            <div
              className="h-full bg-[#1f7a6b] transition-all"
              style={{ width: `${Math.min(100, Math.max(0, replayProgressPct))}%` }}
            />
          </div>
          <p className="text-[11px] text-[#42525b]">
            Streaming <code>{replayMeta?.frameCount ?? "—"}</code> keyframes
            {replayMeta?.durationSec ? ` (${replayMeta.durationSec}s)` : ""} across 5 gaze columns,
            dynamic diaphragm depth, mouth-vent drone, speech lock &amp; opt-in pulse gate.
          </p>
        </div>
      )}

      {sourceMode === "webcam" && bridgeStatus && (
        <div className="rounded-xl border border-[#c88a2e]/50 bg-[#fdf6e7] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
            <span className="font-bold text-[#2c1810]">
              SDK: {bridgeStatus.state.toUpperCase()} · {frame.fps ?? 0} Hz
            </span>
            <span className="text-[#5f666d]">{bridgeStatus.validation}</span>
          </div>
          {bridgeStatus.validationHint && (
            <p className="text-[11px] text-[#855612]">Hint: {bridgeStatus.validationHint}</p>
          )}
          {bridgeStatus.error && (
            <p className="text-[11px] text-[#c8553d] font-medium">{bridgeStatus.error}</p>
          )}
          {bridgeStatus.cameras.length > 0 && (
            <select
              aria-label="Webcam Device"
              value={selectedCameraId}
              onChange={(e) => onSelectCameraId(e.target.value)}
              className="w-full rounded-md border border-[#d6c9b2] bg-white px-2 py-1 text-xs font-mono text-[#13293d]"
            >
              <option value="">CameraSelection.default</option>
              {bridgeStatus.cameras.map((cam) => (
                <option key={cam.id} value={cam.id}>
                  {cam.name || cam.id}
                </option>
              ))}
            </select>
          )}
          {frame.faceLostPaused && (
            <div className="rounded border border-[#c88a2e] bg-[#fef3c7] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#92400e]">
              Face out of view — reeds paused
            </div>
          )}
          {frame.landmarksFrozen && (
            <div className="rounded border border-[#d97706] bg-[#fef3c7] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#92400e]">
              Head turned past camera edge — look slightly back toward center
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={Boolean(calStatus?.active)}
              onClick={onCalibrateNeutral}
              className="inline-flex items-center gap-1 rounded border border-[#1f7a6b] bg-[#ecfdf5] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#1f7a6b] hover:bg-[#d8f6ea] cursor-pointer disabled:opacity-60"
            >
              <span>
                {calStatus?.active
                  ? `Calibrating (${Math.ceil((calStatus.remainingMs ?? 0) / 1000)}s)...`
                  : calStatus?.calibrated
                    ? `Calibrated (center ${calStatus.neutralGaze.toFixed(2)})`
                    : "Calibrate Neutral (3s)"}
              </span>
            </button>
            {calStatus?.calibrated && (
              <button
                type="button"
                onClick={onResetCalibration}
                className="rounded border border-[#d6c9b2] bg-white px-2 py-1 font-mono text-[10px] text-[#5f666d] hover:text-[#2c1810] cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
          {calStatus?.note && (
            <p className="text-[11px] font-medium text-[#92400e]">{calStatus.note}</p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onTogglePolarity}
                className="inline-flex items-center gap-1.5 rounded border border-[#d6c9b2] bg-white px-2.5 py-1 font-mono text-[11px] text-[#13293d] cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Polarity: {invertPolarity ? "Inverted" : "Standard"}</span>
              </button>
              <button
                type="button"
                onClick={onReconnectCamera}
                className="inline-flex items-center gap-1.5 rounded border border-[#c88a2e]/60 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#855612] hover:bg-[#f7ebd1] cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Reconnect Camera</span>
              </button>
            </div>

            {frame.silhouette && frame.silhouette.length > 0 && (
              <svg
                viewBox="0 0 60 60"
                aria-label="Privacy-safe 36pt face silhouette"
                className="w-12 h-12 rounded border border-[#ddd2be] bg-white"
              >
                <polygon
                  points={frame.silhouette
                    .map((p) => `${(10 + p.x * 40).toFixed(1)},${(10 + p.y * 40).toFixed(1)}`)
                    .join(" ")}
                  fill="#1f7a6b"
                  fillOpacity="0.14"
                  stroke="#1f7a6b"
                  strokeWidth="1.3"
                />
              </svg>
            )}
          </div>
        </div>
      )}

      {/* Chamber Pressure Meter */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between font-mono text-[11px]">
          <span className="text-[#c8553d] font-semibold">PRESS (-1)</span>
          <span className="font-bold text-[#2c1810]">
            Chamber Pressure: {frame.bellowsPressure >= 0 ? "+" : ""}
            {frame.bellowsPressure.toFixed(2)}
          </span>
          <span className="text-[#1f7a6b] font-semibold">DRAW (+1)</span>
        </div>
        <div className="relative h-3 rounded-full bg-[#efe6d5] border border-[#d6c9b2] overflow-hidden">
          <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-[#2c1810]/35" />
          <div
            className="absolute top-0 bottom-0 transition-all"
            style={{
              left: frame.bellowsPressure >= 0 ? "50%" : `${50 + frame.bellowsPressure * 50}%`,
              width: `${Math.abs(frame.bellowsPressure) * 50}%`,
              backgroundColor: frame.bellowsPressure >= 0 ? "#1f7a6b" : "#c8553d",
            }}
          />
        </div>
      </div>

      {/* Chest vs Diaphragm Resonance */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between font-mono text-[11px] text-[#5f666d]">
          <span>Chest Upper ({chestPct}%)</span>
          <span>Diaphragm Deep ({diaphragmPct}%)</span>
        </div>
        <div className="h-2.5 rounded-full bg-[#efe6d5] overflow-hidden flex border border-[#d6c9b2]">
          <div className="bg-[#5f666d]/55 h-full" style={{ width: `${chestPct}%` }} />
          <div className="bg-[#c88a2e] h-full" style={{ width: `${diaphragmPct}%` }} />
        </div>
      </div>

      {/* Hands-Free vs Hybrid Accessibility Mode */}
      <div className="space-y-1.5">
        <span className="block font-mono text-[10px] uppercase tracking-wider text-[#5f666d]">
          Note Selection Mode
        </span>
        <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => onChangeControlMode("hands-free")}
            className={`rounded-md border px-2 py-1.5 cursor-pointer ${
              controlMode === "hands-free"
                ? "border-[#2c1810] bg-[#2c1810] text-white"
                : "border-[#ddd2be] bg-[#f6efe2] text-[#2c1810]"
            }`}
          >
            Hands-Free Gaze
          </button>
          <button
            type="button"
            onClick={() => onChangeControlMode("keys-plus-breath")}
            className={`rounded-md border px-2 py-1.5 cursor-pointer ${
              controlMode === "keys-plus-breath"
                ? "border-[#2c1810] bg-[#2c1810] text-white"
                : "border-[#ddd2be] bg-[#f6efe2] text-[#2c1810]"
            }`}
          >
            Keys 1-5 + Breath
          </button>
        </div>
      </div>

      {/* Voicing Stop: Open Dyad Harmony vs Solo Steel Reed */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-[#ddd2be] bg-[#f6efe2]/60 px-2.5 py-2 font-mono text-[11px]">
        <span className="text-[#5f666d]">Reed Voicing Stop</span>
        <button
          type="button"
          onClick={onToggleRichChord}
          className={`rounded border px-2 py-0.5 font-semibold cursor-pointer ${
            richChord
              ? "border-[#c88a2e] bg-[#f9eccd] text-[#7c5512]"
              : "border-[#2c1810]/30 bg-white text-[#2c1810]"
          }`}
        >
          {richChord ? "Open Dyad (Folk)" : "Solo Steel Reed"}
        </button>
      </div>

      {/* Speech Valve Guard & Opt-in Pulse Status */}
      <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
        <div
          className={`rounded-lg border p-2.5 flex items-center gap-2 ${
            frame.talking
              ? "border-[#c8553d] bg-[#fef2f0] text-[#c8553d]"
              : "border-[#ddd2be] bg-[#f6efe2]/60 text-[#5f666d]"
          }`}
        >
          <MicOff className="w-3.5 h-3.5 shrink-0" />
          <div className="leading-tight">
            <div className="font-bold">{frame.talking ? "SPEAKING LOCKED" : "Valve Open"}</div>
            <div className="text-[10px]">Steadiness {frame.breathSteadiness}%</div>
          </div>
        </div>

        <div className="rounded-lg border border-[#ddd2be] bg-[#f6efe2]/60 p-2.5 flex items-center gap-2 text-[#5f666d]">
          <Heart className="w-3.5 h-3.5 shrink-0 text-[#c8553d]" />
          <div className="leading-tight">
            <div className="font-bold">
              {!enableCardioOptIn && sourceMode !== "replay"
                ? "Pulse OFF (§7.4)"
                : frame.pulseRate !== null
                  ? `${frame.pulseRate} BPM`
                  : "Hidden (<40%)"}
            </div>
            <div className="text-[10px]">
              {frame.breathRate ? `${frame.breathRate} BrPM` : "Warming rate"}
            </div>
          </div>
        </div>
      </div>

      {/* Keepsake Exports */}
      <div className="pt-2 border-t border-[#ddd2be] grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onPreviewScrollPng}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#2c1810] bg-[#2c1810] px-3 py-2 text-xs font-semibold text-[#fffaf0] hover:bg-[#3d2318] cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5 text-[#c88a2e]" />
          <span>Preview Scroll (.png)</span>
        </button>

        <button
          type="button"
          disabled={isExportingWav}
          onClick={onDownloadWav}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-[#c88a2e] bg-[#fdf6e7] px-3 py-2 text-xs font-semibold text-[#2c1810] hover:bg-[#f7ebd1] cursor-pointer disabled:opacity-50"
        >
          {isExportingWav ? (
            <Download className="w-3.5 h-3.5 animate-pulse" />
          ) : (
            <FileAudio className="w-3.5 h-3.5 text-[#a36a17]" />
          )}
          <span>{isExportingWav ? "Rendering WAV..." : "Export Audio (.wav)"}</span>
        </button>
      </div>
    </aside>
  );
}
