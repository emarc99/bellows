import type { ReactNode } from "react";
import { REED_COLUMNS, type BellowsDirection } from "../audio/concertina-synth";
import {
  CONCERTINA_SCORES,
  getSlotAtTime,
  type ConcertinaScore,
  type ScrollSample,
  type SessionSummaryMetrics,
} from "../data/scores";

interface PerforatedRollProps {
  selectedScore: ConcertinaScore;
  scoreElapsedSec: number;
  sessionClockSec: number;
  isGuidedActive: boolean;
  showPhraseScore: boolean;
  samples: readonly ScrollSample[];
  metrics: SessionSummaryMetrics;
  activeColumn: number;
  activeDirection: BellowsDirection;
  onSelectScore: (scoreId: string) => void;
  onTogglePhraseScore: (val: boolean) => void;
}

export function PerforatedRoll({
  selectedScore,
  scoreElapsedSec,
  sessionClockSec,
  isGuidedActive,
  showPhraseScore,
  samples,
  metrics,
  activeColumn,
  activeDirection,
  onSelectScore,
  onTogglePhraseScore,
}: PerforatedRollProps) {
  const ribbonHeight = 152;
  const ribbonWidth = 640;
  const strikeX = 220;
  const pxPerSec = 40;
  const recent = samples.slice(-72);

  // Locate current phrase slot using shared cyclic helper
  const slots = selectedScore.slots;
  const totalCycleSec = slots.reduce((sum, s) => sum + s.durationSec, 0) || 1;
  const slotInfo = getSlotAtTime(selectedScore, scoreElapsedSec);
  const currentSlot = slotInfo?.slot ?? null;
  const loopCursorSec = slotInfo?.loopCursorSec ?? 0;
  const slotRemainingSec = slotInfo?.remainingSec ?? 0;
  const targetCol = currentSlot ? REED_COLUMNS[currentSlot.column] : null;

  return (
    <section className="rounded-2xl border border-[#ddd2be] bg-[#fffaf0] p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#c88a2e]">
            Perforated Vellum Scroll · Guided Air &amp; Trace Ribbon
          </span>
          <h2 className="font-serif-display text-2xl text-[#2c1810]">
            Music-Box Phrase &amp; Pressure Roll
          </h2>
        </div>

        <label className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#5f666d] cursor-pointer">
          <input
            type="checkbox"
            checked={showPhraseScore}
            onChange={(e) => onTogglePhraseScore(e.target.checked)}
            className="accent-[#1f7a6b] cursor-pointer"
          />
          <span>Show Coherence Metrics</span>
        </label>
      </div>

      {/* 4 Score Tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        {CONCERTINA_SCORES.map((sc) => {
          const active = sc.id === selectedScore.id;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => onSelectScore(sc.id)}
              className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                active
                  ? "border-[#2c1810] bg-[#f4ead7]"
                  : "border-[#ddd2be] bg-[#f6efe2]/55 hover:bg-[#efe6d5]"
              }`}
            >
              <div className="font-mono text-[10px] font-bold text-[#c88a2e] uppercase">
                {sc.isFreeBench ? "Free Play" : `${sc.slots.length} Phrases`}
              </div>
              <div className="text-xs font-semibold text-[#2c1810] mt-0.5 leading-snug">
                {sc.title}
              </div>
              <div className="text-[10px] text-[#5f666d] mt-1">{sc.cadenceHint}</div>
            </button>
          );
        })}
      </div>

      {/* Active Phrase Prompt Ribbon */}
      {!selectedScore.isFreeBench && currentSlot && targetCol ? (
        <div className="rounded-xl border border-[#ddd2be] bg-[#f6efe2]/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`font-mono font-bold px-2 py-0.5 rounded text-white ${
                currentSlot.direction === "draw" ? "bg-[#1f7a6b]" : "bg-[#c8553d]"
              }`}
            >
              {currentSlot.direction === "draw" ? "INHALE · DRAW" : "EXHALE · PRESS"}
            </span>
            <span className="font-semibold text-[#2c1810]">
              {currentSlot.label}: Col {targetCol.roman} ({targetCol.label}) ·{" "}
              {currentSlot.direction === "draw" ? targetCol.drawNote : targetCol.pressNote}
            </span>
            {currentSlot.recommendDrone && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#f9eccd] text-[#7c5512] border border-[#c88a2e]/40">
                + Fifth Drone
              </span>
            )}
          </div>
          <span className="font-mono text-xs text-[#5f666d]">
            {isGuidedActive ? `${slotRemainingSec.toFixed(1)}s left` : "Ready"}
          </span>
        </div>
      ) : (
        <div className="rounded-xl border border-[#ddd2be] bg-[#f6efe2]/70 px-3.5 py-2.5 text-xs text-[#5f666d]">
          Open Luthier Bench active — breathe or pump bellows freely while every sounded reed
          punches straight into the paper scroll below.
        </div>
      )}

      {/* Perforated Vellum Paper Roll SVG */}
      <div className="rounded-xl border border-[#d6c9b2] bg-[#f8f1e4] p-2.5">
        <svg viewBox={`0 0 ${ribbonWidth} ${ribbonHeight}`} className="w-full h-auto">
          {/* Stave lines for Columns V (top) down to I (bottom) */}
          {REED_COLUMNS.map((col, idx) => {
            const y = ribbonHeight - 24 - idx * 24;
            const isHighlighted = idx === activeColumn && activeDirection !== "turnaround";
            return (
              <g key={`lane-${col.roman}`}>
                <line
                  x1="34"
                  y1={y}
                  x2={ribbonWidth - 10}
                  y2={y}
                  stroke={isHighlighted ? "#c88a2e" : "#d6c9b2"}
                  strokeDasharray={isHighlighted ? undefined : "3 4"}
                  strokeWidth={isHighlighted ? "1.6" : "1"}
                />
                <text
                  x="8"
                  y={y + 3}
                  fontFamily="monospace"
                  fontSize="9"
                  fontWeight="700"
                  fill={isHighlighted ? "#2c1810" : "#5f666d"}
                >
                  {col.roman}
                </text>
              </g>
            );
          })}

          {/* Guided future target slots scrolling left across the brass strike line */}
          {!selectedScore.isFreeBench &&
            (() => {
              const els: ReactNode[] = [];
              let acc = 0;
              for (let cycle = 0; cycle < 2; cycle += 1) {
                for (let sIdx = 0; sIdx < slots.length; sIdx += 1) {
                  const slot = slots[sIdx];
                  const slotStart = acc + cycle * totalCycleSec;
                  const dt = slotStart - loopCursorSec;
                  const x = strikeX + dt * pxPerSec;
                  const w = Math.max(14, slot.durationSec * pxPerSec - 4);
                  if (x + w >= strikeX - 18 && x <= ribbonWidth) {
                    const clippedX = Math.max(strikeX - 12, x);
                    const clippedW = Math.max(4, x + w - clippedX);
                    const y = ribbonHeight - 24 - slot.column * 24;
                    els.push(
                      <rect
                        key={`target-${cycle}-${sIdx}`}
                        x={clippedX}
                        y={y - 7}
                        width={clippedW}
                        height="14"
                        rx="6"
                        fill={slot.direction === "draw" ? "#1f7a6b" : "#c8553d"}
                        fillOpacity="0.18"
                        stroke={slot.direction === "draw" ? "#1f7a6b" : "#c8553d"}
                        strokeWidth="1.2"
                      />
                    );
                  }
                  acc += slot.durationSec;
                }
                acc = 0;
              }
              return els;
            })()}

          {/* Brass strike line */}
          <line
            x1={strikeX}
            y1="8"
            x2={strikeX}
            y2={ribbonHeight - 8}
            stroke="#c88a2e"
            strokeWidth="2"
            strokeOpacity="0.75"
          />

          {/* Past bellows waveform & punched perforations: trail left from strikeX in guided scores */}
          {(() => {
            const historySamples = selectedScore.isFreeBench
              ? recent
              : recent.filter((s) => sessionClockSec - s.tSec <= (strikeX - 38) / pxPerSec);

            const sampleX = (s: ScrollSample, idx: number, total: number) =>
              selectedScore.isFreeBench
                ? 42 + (idx / Math.max(1, total - 1)) * (ribbonWidth - 58)
                : Math.max(38, Math.min(strikeX, strikeX - (sessionClockSec - s.tSec) * pxPerSec));

            return (
              <>
                {historySamples.length > 1 && (
                  <path
                    d={historySamples
                      .map((s, idx) => {
                        const x = sampleX(s, idx, historySamples.length);
                        const y = ribbonHeight / 2 - s.pressure * 48;
                        return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
                      })
                      .join(" ")}
                    fill="none"
                    stroke="#2c1810"
                    strokeWidth="1.8"
                    strokeOpacity="0.55"
                  />
                )}

                {historySamples.map((s, idx) => {
                  if (s.direction === "turnaround") return null;
                  const x = sampleX(s, idx, historySamples.length);
                  const y = ribbonHeight - 24 - s.column * 24;
                  return (
                    <g key={`punch-${idx}`}>
                      {s.phraseMatched && (
                        <circle
                          cx={x}
                          cy={y}
                          r="5.2"
                          fill="none"
                          stroke="#c88a2e"
                          strokeWidth="1.4"
                        />
                      )}
                      <circle
                        cx={x}
                        cy={y}
                        r="3.2"
                        fill={s.direction === "draw" ? "#1f7a6b" : "#c8553d"}
                      />
                    </g>
                  );
                })}
              </>
            );
          })()}
        </svg>
      </div>

      {/* Optional Coherence Summary & Badges */}
      {showPhraseScore && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-mono text-[11px]">
          <div className="flex flex-wrap items-center gap-3 text-[#13293d]">
            <span>Flow Coherence: {metrics.flowCoherencePct}%</span>
            {metrics.phraseMatchPct !== null && (
              <span className="font-semibold text-[#1f7a6b]">
                Phrase Match: {metrics.phraseMatchPct}%
              </span>
            )}
            <span>Turnarounds: {metrics.cleanTurnarounds}</span>
            <span>Diaphragm Avg: {metrics.diaphragmAvgPct}%</span>
            <span>Speech Locks: {metrics.speechLockFrames}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {metrics.badges.map((b) => (
              <span
                key={b}
                className="px-2 py-0.5 rounded bg-[#f4ead7] border border-[#c88a2e]/40 text-[#2c1810]"
              >
                {b}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
