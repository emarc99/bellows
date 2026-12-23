import { Camera, Film, Keyboard, ShieldCheck, Volume2 } from "lucide-react";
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
    <section className="max-w-4xl mx-auto rounded-2xl border-2 border-[#2c1810] bg-[#fffaf0] p-6 sm:p-8 shadow-sm space-y-6">
      <div className="border-b border-[#ddd2be] pb-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#c88a2e] font-semibold">
            Consent-First Camera Gate · Zero Auto-Capture
          </p>
          <h2 className="font-serif-display text-3xl sm:text-4xl text-[#2c1810] mt-1">
            Sit Before the Concertina Bench
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          {isHosted && (
            <span className="px-2.5 py-1 rounded border border-[#c88a2e]/50 bg-[#fdf6e7] text-[#855612]">
              Hosted Browser Preview (Practice + Replay)
            </span>
          )}
          <span className="px-2.5 py-1 rounded border border-[#1f7a6b]/40 bg-[#ecfdf5] text-[#1f7a6b]">
            Camera: OFF by Default
          </span>
        </div>
      </div>

      {/* Concise Data Handling & §7.4 Disclosure */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed text-[#13293d]">
        <div className="rounded-xl border border-[#ddd2be] bg-[#f6efe2]/70 p-4 space-y-2">
          <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[#2c1810]">
            <ShieldCheck className="w-4 h-4 text-[#1f7a6b]" />
            <span>Local-Only Video &amp; In-Memory Envelopes</span>
          </div>
          <p className="text-[#5f666d]">
            Live webcam mode runs <code>@smartspectra/node-sdk</code> locally at{" "}
            <code>960×540 @ 30fps</code> via <code>CameraSelection.default</code>. Raw frames are
            processed in native memory and discarded immediately—no video or face images are saved
            or uploaded.
          </p>
          <p className="text-[#5f666d]">
            Exports (<code>.wav</code> audio &amp; perforated <code>.png</code> music rolls) contain
            only your music and breath trace—zero images or biometrics leave automatically.
          </p>
        </div>

        <div className="rounded-xl border border-[#ddd2be] bg-[#f6efe2]/70 p-4 space-y-2">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#2c1810]">
            Presage §7.4 &amp; Non-Medical Disclosure
          </div>
          <p className="text-[#5f666d]">
            BELLOWS sets <code>enableTelemetry: false</code>, never calls{" "}
            <code>requestInsight()</code>, and requests <code>faceMetrics + breathingMetrics</code>{" "}
            only unless you opt in to optical pulse below (reading §7.4: SmartSpectra still sends
            derived numeric summaries—never raw video—to Presage&apos;s gateway when active).
          </p>
          <p className="text-[#5f666d]">
            For musical instrument play and everyday calm breathing only—never diagnosis, clinical
            monitoring, or medical decisions.
          </p>
        </div>
      </div>

      {/* Consent & Opt-in Checkboxes */}
      <div className="space-y-3 rounded-xl border border-[#ddd2be] bg-white/70 p-4 text-xs text-[#13293d]">
        <label className="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={cameraConsent}
            onChange={(e) => onToggleCameraConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#1f7a6b] cursor-pointer"
          />
          <span>
            <strong className="text-[#2c1810]">Enable Live Webcam Sensing (Optional):</strong> I
            consent to SmartSpectra reading chest breathing, blink, mouth aperture, talking state,
            and coarse gaze locally while this session is active. Closing stops the camera at once.
          </span>
        </label>

        <label className="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={enableCardioOptIn}
            onChange={(e) => onToggleCardioOptIn(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#c88a2e] cursor-pointer"
          />
          <span>
            <strong className="text-[#2c1810]">
              Optional Optical Pulse Display (<code>cardioMetrics</code>):
            </strong>{" "}
            Default OFF. Displays pulse rate only when signal confidence is &ge; 40% (hidden
            otherwise); never alters instrument tuning or bellows physics.
          </span>
        </label>
      </div>

      {/* Three Clear Entry Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={onEnterPractice}
          className="flex flex-col items-start gap-1.5 rounded-xl border-2 border-[#2c1810] bg-[#2c1810] p-4 text-left text-[#fffaf0] hover:bg-[#3d2318] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase">
            <Keyboard className="w-4 h-4 text-[#c88a2e]" />
            <span>Practice Bench</span>
          </div>
          <p className="text-[11px] text-[#e6dac6]">
            No camera, zero SDK credits. Play via keys, pleat drag, or 6 BrPM auto-bellows.
          </p>
        </button>

        <button
          type="button"
          onClick={onEnterReplay}
          className="flex flex-col items-start gap-1.5 rounded-xl border-2 border-[#1f7a6b] bg-[#ecfdf5] p-4 text-left text-[#13293d] hover:bg-[#d8f6ea] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-[#1f7a6b]">
            <Film className="w-4 h-4" />
            <span>Replay Sitting (Recorded)</span>
          </div>
          <p className="text-[11px] text-[#42525b]">
            Stream the recorded BellowsProcessor sitting across 5 gaze columns, mouth vent, speech lock &amp; pulse gate.
          </p>
        </button>

        <button
          type="button"
          disabled={!cameraConsent || isHosted}
          onClick={onConnectWebcam}
          className="flex flex-col items-start gap-1.5 rounded-xl border-2 border-[#c88a2e] bg-[#fdf6e7] p-4 text-left text-[#2c1810] hover:bg-[#f7ebd1] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <div className="flex items-center gap-2 font-mono text-xs font-bold uppercase text-[#a36a17]">
            <Camera className="w-4 h-4" />
            <span>{isHosted ? "Local Bridge Only" : "Connect Live Camera"}</span>
          </div>
          <p className="text-[11px] text-[#5f666d]">
            {isHosted
              ? "Hosted static preview — Practice Bench & Recorded Sitting Replay work right here. Clone & run npm start locally for live SmartSpectra camera."
              : cameraConsent
                ? "Start local SmartSpectra 960×540 stream on port 4299."
                : "Tick camera consent above to unlock live bridge capture."}
          </p>
        </button>
      </div>

      <p className="flex items-center justify-center gap-1.5 font-mono text-[11px] text-[#5f666d]">
        <Volume2 className="w-3.5 h-3.5 text-[#c88a2e]" />
        <span>Clicking any entry button unlocks Web Audio musette reed synthesis cleanly.</span>
      </p>
    </section>
  );
}
