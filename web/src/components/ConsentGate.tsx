import { Camera, Film, Keyboard, Volume2 } from "lucide-react";
import type { BridgeEnvironment } from "../types/bellows";

interface ConsentGateProps {
  bridgeEnv: BridgeEnvironment;
  cameraConsent: boolean;
  enableCardioOptIn: boolean;
  onToggleCameraConsent: (val: boolean) => void;
  onToggleCardioOptIn: (val: boolean) => void;
  onEnterPractice: () => void;
  onEnterReplay: () => void;
  onConnectWebcam: () => void;
}

export function ConsentGate({
  bridgeEnv,
  cameraConsent,
  enableCardioOptIn,
  onToggleCameraConsent,
  onToggleCardioOptIn,
  onEnterPractice,
  onEnterReplay,
  onConnectWebcam,
}: ConsentGateProps) {
  const isHosted = bridgeEnv === "hosted";

  return (
    <section className="max-w-5xl mx-auto py-1 sm:py-2 space-y-5">
      <div className="space-y-2 border-b border-[#22364a] pb-4">
        <h2 className="font-display text-[2rem] sm:text-[2.5rem] font-medium leading-[1.1] tracking-[-0.03em] text-[#f1f4f6]">
          Choose how to play
        </h2>
        <p className="type-body text-[#98a9b8] max-w-[65ch]">
          Camera stays off until you opt in.{" "}
          {isHosted
            ? "This hosted preview runs Practice bench and Replay of a real 90-second Windows SmartSpectra sitting directly in your browser."
            : "Pick Practice bench for zero-camera play, Replay to inspect a real 90-second sitting, or consent below to connect your local webcam."}
        </p>
      </div>

      {/* Entry actions */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="flex flex-col justify-between gap-4 rounded-xl bg-[#13212f] border border-[#22364a] p-5">
          <div className="space-y-2">
            <h3 className="type-body font-semibold text-[#f1f4f6] flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-[#dba041] shrink-0" />
              <span>Practice bench</span>
            </h3>
            <p className="type-sm text-[#98a9b8]">
              Play immediately with keyboard keys 1 to 5, pointer-dragged bellows pleats, or 6 breaths per minute auto-bellows.
            </p>
          </div>
          <button
            type="button"
            onClick={onEnterPractice}
            className="w-full rounded-lg bg-[#dba041] px-4 py-2.5 type-sm font-semibold text-[#0d161f] hover:bg-[#e7b25a] transition-[background-color,color] duration-150 ease-out cursor-pointer"
          >
            Open practice bench
          </button>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-xl bg-[#13212f] border border-[#22364a] p-5">
          <div className="space-y-2">
            <h3 className="type-body font-semibold text-[#f1f4f6] flex items-center gap-2">
              <Film className="w-4 h-4 text-[#2ec4a6] shrink-0" />
              <span>Replay real sitting</span>
            </h3>
            <p className="type-sm text-[#98a9b8]">
              Stream 349 keyframes compiled from a real 90-second Windows webcam sitting across all five reed columns, mouth vent, speech locks, and pulse gating.
            </p>
          </div>
          <button
            type="button"
            onClick={onEnterReplay}
            className="w-full rounded-lg border border-[#2ec4a6] bg-[#2ec4a6]/10 px-4 py-2.5 type-sm font-semibold text-[#2ec4a6] hover:bg-[#2ec4a6]/20 transition-[background-color,border-color,color] duration-150 ease-out cursor-pointer"
          >
            Play recorded sitting
          </button>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-xl bg-[#13212f] border border-[#22364a] p-5">
          <div className="space-y-2">
            <h3 className="type-body font-semibold text-[#f1f4f6] flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#98a9b8] shrink-0" />
              <span>{isHosted ? "Local bridge only" : "Live webcam"}</span>
            </h3>
            <p className="type-sm text-[#98a9b8]">
              {isHosted
                ? "Run npm start locally with a SmartSpectra key to connect a real webcam. Practice and Replay work fully in this browser."
                : cameraConsent
                  ? "Connect the local SmartSpectra bridge at 960 by 540 pixels and press Esc any time to stop capture."
                  : "Tick the live sensing consent box below before connecting your local webcam."}
            </p>
          </div>
          <button
            type="button"
            disabled={!cameraConsent || isHosted}
            onClick={onConnectWebcam}
            className="w-full rounded-lg border border-[#22364a] bg-[#18293a] px-4 py-2.5 type-sm font-semibold text-[#f1f4f6] hover:border-[#dba041] transition-[background-color,border-color,color,opacity] duration-150 ease-out cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            {isHosted ? "Local bridge required" : "Connect live camera"}
          </button>
        </div>
      </div>

      {/* Consent checkboxes */}
      <div className="border-t border-[#22364a] pt-4 space-y-3 max-w-[65ch]">
        <label className="flex items-start gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={cameraConsent}
            onChange={(e) => onToggleCameraConsent(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#2ec4a6] cursor-pointer shrink-0"
          />
          <span className="type-body text-[#f1f4f6]">
            Enable local webcam sensing.{" "}
            <span className="text-[#98a9b8]">
              Allows SmartSpectra to read chest breathing, blink hold, mouth aperture, talking state, and coarse gaze locally while this session is active. Pressing Esc or closing stops the camera immediately.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={enableCardioOptIn}
            onChange={(e) => onToggleCardioOptIn(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#dba041] cursor-pointer shrink-0"
          />
          <span className="type-body text-[#f1f4f6]">
            Enable optional optical pulse display (cardioMetrics).{" "}
            <span className="text-[#98a9b8]">
              Off by default. Shows pulse only when confidence is 40% or higher and never affects reed pitch or bellows airflow.
            </span>
          </span>
        </label>
      </div>

      {/* Open two-column privacy and §7.4 disclosure separated by hairline */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-[#22364a] pt-4">
        <div className="space-y-2 max-w-[60ch]">
          <h3 className="type-body font-semibold text-[#f1f4f6]">Local video handling</h3>
          <p className="type-sm text-[#98a9b8]">
            Live capture runs @smartspectra/node-sdk locally at 960 by 540 pixels and 30 frames per second through CameraSelection.default. Raw frames stay in native memory and drop right after signal extraction. No video or face images are saved or uploaded.
          </p>
          <p className="type-sm text-[#98a9b8]">
            Exported .wav audio and .png music rolls contain only synthesized music and your breath trace.
          </p>
        </div>

        <div className="space-y-2 max-w-[60ch]">
          <h3 className="type-body font-semibold text-[#f1f4f6]">Presage §7.4 and non-medical scope</h3>
          <p className="type-sm text-[#98a9b8]">
            BELLOWS sets enableTelemetry to false, never calls requestInsight(), and requests faceMetrics and breathingMetrics only unless optical pulse is ticked above. Per Presage §7.4, the SDK still transmits short derived numeric summaries (never raw video) to Presage when live capture is active.
          </p>
          <p className="type-sm text-[#98a9b8]">
            Built strictly for musical play and calm breath phrasing, not clinical monitoring or diagnosis.
          </p>
        </div>
      </div>

      <p className="flex items-center gap-2 type-sm text-[#98a9b8] border-t border-[#22364a] pt-4">
        <Volume2 className="w-4 h-4 text-[#dba041] shrink-0" />
        <span>Selecting any entry mode unlocks Web Audio musette reed synthesis cleanly.</span>
      </p>
    </section>
  );
}
