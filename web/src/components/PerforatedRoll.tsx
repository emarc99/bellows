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
  etudeRunState: "idle" | "running" | "complete";
  etudeFinalMetrics: SessionSummaryMetrics | null;
  canControlEtudeRun: boolean;
  showPhraseScore: boolean;
  samples: readonly ScrollSample[];
  metrics: SessionSummaryMetrics;
  activeColumn: number;
  activeDirection: BellowsDirection;
  lockedLabel?: string;
  onSelectScore: (scoreId: string) => void;
  onStartEtudeRun: () => void;
  onStopEtudeRun: () => void;
  onTogglePhraseScore: (val: boolean) => void;
}

export function PerforatedRoll({
  selectedScore,
  scoreElapsedSec,
  sessionClockSec,
  isGuidedActive,
  etudeRunState,
  etudeFinalMetrics,
  canControlEtudeRun,
  showPhraseScore,
  samples,
  metrics,
  activeColumn,
  activeDirection,
  lockedLabel,
  onSelectScore,
  onStartEtudeRun,
  onStopEtudeRun,
  onTogglePhraseScore,
}: PerforatedRollProps) {
  const ribbonHeight = 160;
  const ribbonWidth = 640;
  const strikeX = 220;
  const pxPerSec = 40;
  const recent = samples.slice(-72);

  const slots = selectedScore.slots;
  const totalCycleSec = slots.reduce((sum, s) => sum + s.durationSec, 0) || 1;
  const slotInfo = getSlotAtTime(selectedScore, scoreElapsedSec);
  const currentSlot = slotInfo?.slot ?? null;
  const currentSlotIndex = currentSlot ? slots.findIndex((s) => s.id === currentSlot.id) : -1;
  const loopCursorSec = slotInfo?.loopCursorSec ?? 0;
  const slotRemainingSec = slotInfo?.remainingSec ?? 0;
  const targetCol = currentSlot ? REED_COLUMNS[currentSlot.column] : null;
  const runElapsedClamped = Math.min(totalCycleSec, Math.max(0, scoreElapsedSec));
  const summaryMetrics = etudeRunState === "complete" && etudeFinalMetrics ? etudeFinalMetrics : metrics;
  const isDuet = selectedScore.id === "recorded-breath-duet";

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="type-heading text-[#f1f4f6]">Phrase and breath roll</h2>

        <div className="flex flex-wrap items-center gap-3">
          {canControlEtudeRun && !selectedScore.isFreeBench && (
            etudeRunState === "running" ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onStartEtudeRun}
                  className="rounded-lg border border-[#dba041] bg-[#dba041]/14 px-3 py-1.5 type-sm font-semibold text-[#dba041] hover:bg-[#dba041]/24 transition-[background-color] duration-150 ease-out cursor-pointer tabular"
                >
                  Restart {Math.round(totalCycleSec)}s run
                </button>
                <button
                  type="button"
                  onClick={onStopEtudeRun}
                  className="rounded-lg border border-[#22364a] bg-[#13212f] px-3 py-1.5 type-sm text-[#98a9b8] hover:text-[#f1f4f6] cursor-pointer"
                >
                  Free play
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onStartEtudeRun}
                className="rounded-lg bg-[#dba041] px-3.5 py-1.5 type-sm font-semibold text-[#0d161f] hover:bg-[#e7b25a] transition-[background-color] duration-150 ease-out cursor-pointer tabular"
              >
                {etudeRunState === "complete"
                  ? `Play ${Math.round(totalCycleSec)}s Etude again`
                  : `Start ${Math.round(totalCycleSec)}s Zero-Hand Etude`}
              </button>
            )
          )}

          <label className="inline-flex items-center gap-2 type-sm text-[#98a9b8] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showPhraseScore}
              onChange={(e) => onTogglePhraseScore(e.target.checked)}
              className="h-4 w-4 accent-[#2ec4a6] cursor-pointer"
            />
            <span>Show coherence metrics</span>
          </label>
        </div>
      </div>

      {/* Connected segmented tab bar (or locked Duet banner when playing against recorded sitting) */}
      <div className="space-y-2">
        {selectedScore.id === "recorded-breath-duet" || lockedLabel ? (
          <div className="rounded-lg border border-[#dba041]/55 bg-[#13212f] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 type-sm">
            <span className="font-semibold text-[#f1f4f6]">{selectedScore.title}</span>
            <span className="text-[#dba041] tabular">
              {lockedLabel ?? `${selectedScore.slots.length} real breath phrases`}
            </span>
          </div>
        ) : (
          <div
            role="tablist"
            aria-label="Concertina phrase scores"
            className="grid grid-cols-2 sm:grid-cols-4 w-full rounded-lg border border-[#22364a] bg-[#13212f] overflow-hidden"
          >
            {CONCERTINA_SCORES.map((sc, idx) => {
              const active = sc.id === selectedScore.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectScore(sc.id)}
                  className={`px-3 py-2.5 text-left type-sm transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                    idx % 2 === 1 ? "border-l border-[#22364a]" : ""
                  } ${idx >= 2 ? "border-t sm:border-t-0 border-[#22364a]" : ""} ${
                    idx > 0 ? "sm:border-l border-[#22364a]" : ""
                  } ${
                    active
                      ? "bg-[#dba041]/16 text-[#f1f4f6] font-semibold"
                      : "text-[#98a9b8] hover:bg-[#18293a] hover:text-[#f1f4f6]"
                  }`}
                >
                  <span className="block whitespace-nowrap">{sc.title}</span>
                </button>
              );
            })}
          </div>
        )}
        <p className="type-sm text-[#98a9b8]">
          {selectedScore.cadenceHint}
          {selectedScore.isFreeBench
            ? " Every sounded reed punches directly into the scroll."
            : ` (${selectedScore.slots.length} guided phrases)`}
        </p>
      </div>

      {/* Active phrase prompt line or idle / completed Etude banner */}
      {!selectedScore.isFreeBench && etudeRunState === "complete" ? (
        <div className="rounded-lg border border-[#2ec4a6]/55 bg-[#13212f] px-3.5 py-3 flex flex-wrap items-center justify-between gap-3 type-sm tabular">
          <div className="space-y-0.5">
            <div className="font-semibold text-[#f1f4f6]">
              {selectedScore.title} complete ({slots.length} {isDuet ? "real breath phrases" : `bars · ${Math.round(totalCycleSec)}s`})
            </div>
            <div className="text-[#98a9b8]">
              {isDuet ? "Duet score" : "Etude score"}{" "}
              <strong className="text-[#2ec4a6]">{summaryMetrics.phraseMatchPct ?? 0}%</strong>
              {isDuet ? (
                <>
                  {" "}
                  · Hands-off baseline <strong className="text-[#dba041]">27%</strong>
                </>
              ) : (
                <>
                  {summaryMetrics.silentHoldPct !== null && (
                    <>
                      {" "}
                      · Rest silence{" "}
                      <strong className="text-[#dba041]">{summaryMetrics.silentHoldPct}%</strong>
                    </>
                  )}{" "}
                  · Wrong reeds{" "}
                  <strong className="text-[#f1f4f6]">{summaryMetrics.wrongReedCount}</strong> · Hold
                  leaks <strong className="text-[#f1f4f6]">{summaryMetrics.holdLeakCount}</strong>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onStartEtudeRun}
            className="rounded-lg bg-[#dba041] px-3 py-1.5 font-semibold text-[#0d161f] hover:bg-[#e7b25a] cursor-pointer"
          >
            {isDuet ? "Play duet again" : lockedLabel ? "Watch again" : "Play again"}
          </button>
        </div>
      ) : !selectedScore.isFreeBench && !isGuidedActive ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-b border-[#22364a] py-2.5 type-sm text-[#98a9b8]">
          <span>
            Free-play warm-up active on steady button. Test inhale, exhale, breath-hold silence, and ~1s blink drone, then click{" "}
            <strong className="text-[#dba041]">Start {Math.round(totalCycleSec)}s Zero-Hand Etude</strong>.
          </span>
        </div>
      ) : !selectedScore.isFreeBench && currentSlot && targetCol ? (
        <div className="space-y-2 border-t border-b border-[#22364a] py-2.5 type-sm tabular">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="font-semibold"
                style={{
                  color:
                    currentSlot.direction === "draw"
                      ? "#2ec4a6"
                      : currentSlot.direction === "press"
                        ? "#eb684b"
                        : "#dba041",
                }}
              >
                {currentSlot.direction === "draw"
                  ? "Inhale (draw)"
                  : currentSlot.direction === "press"
                    ? "Exhale (press)"
                    : "Hold breath still (silent rest)"}
              </span>
              <span className="text-[#98a9b8]">·</span>
              <span className="text-[#f1f4f6] font-medium">
                Bar {currentSlotIndex + 1}/{slots.length} ({currentSlot.label}): Column{" "}
                {targetCol.roman} ({targetCol.label})
                {currentSlot.direction === "hold"
                  ? " · Silence reeds"
                  : ` · ${currentSlot.direction === "draw" ? targetCol.drawNote : targetCol.pressNote}`}
              </span>
              <span className="text-[#98a9b8]">·</span>
              {isDuet ? (
                currentSlot.direction === "hold" || activeDirection === "turnaround" ? (
                  <span className="font-semibold text-[#98a9b8]">Turnaround pause</span>
                ) : activeColumn === currentSlot.column ? (
                  <span className="font-semibold text-[#2ec4a6]">Column matched</span>
                ) : (
                  <span className="font-semibold text-[#eb684b]">
                    Press key {currentSlot.column + 1} ({targetCol.roman})
                  </span>
                )
              ) : currentSlot.direction === "hold" ? (
                <span
                  className="font-semibold"
                  style={{
                    color: activeDirection === "turnaround" ? "#2ec4a6" : "#eb684b",
                  }}
                >
                  {activeDirection === "turnaround"
                    ? "Silent rest detected"
                    : "Freeze breath now"}
                </span>
              ) : (
                <span
                  className="font-semibold"
                  style={{
                    color:
                      activeDirection === currentSlot.direction &&
                      activeColumn === currentSlot.column
                        ? "#2ec4a6"
                        : activeDirection === currentSlot.direction
                          ? "#dba041"
                          : "#98a9b8",
                  }}
                >
                  {activeDirection === currentSlot.direction && activeColumn === currentSlot.column
                    ? "Reed matched"
                    : activeDirection === currentSlot.direction
                      ? `Press key ${currentSlot.column + 1} (${targetCol.roman})`
                      : activeDirection === "turnaround"
                        ? currentSlot.direction === "draw"
                          ? "Inhale now"
                          : "Exhale now"
                        : "Reverse breath"}
                </span>
              )}
            </div>
            <span className="text-[#f1f4f6] font-medium">
              {slotRemainingSec.toFixed(1)}s bar · {runElapsedClamped.toFixed(1)}s /{" "}
              {totalCycleSec.toFixed(0)}s
            </span>
          </div>
          {canControlEtudeRun && (
            <div className="h-1.5 rounded-full bg-[#0a121a] overflow-hidden">
              <div
                className="h-full bg-[#dba041] transition-[width] duration-100 ease-linear"
                style={{
                  width: `${Math.min(100, (runElapsedClamped / totalCycleSec) * 100)}%`,
                }}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="border-t border-b border-[#22364a] py-2.5 type-sm text-[#98a9b8]">
          Open luthier bench: no scoring, every sounded reed punches into the roll.
        </div>
      )}

      {/* Music-box scroll ribbon */}
      <div className="rounded-xl border border-[#22364a] bg-[#0a121a] p-2.5 sm:p-3">
        <svg viewBox={`0 0 ${ribbonWidth} ${ribbonHeight}`} className="w-full h-auto" role="img" aria-label="Perforated breath and reed column roll">
          {REED_COLUMNS.map((col, idx) => {
            const y = ribbonHeight - 26 - idx * 26;
            const isHighlighted = idx === activeColumn && activeDirection !== "turnaround";
            return (
              <g key={`lane-${col.roman}`}>
                <line
                  x1="36"
                  y1={y}
                  x2={ribbonWidth - 10}
                  y2={y}
                  stroke={isHighlighted ? "#dba041" : "#22364a"}
                  strokeDasharray={isHighlighted ? undefined : "3 4"}
                  strokeWidth={isHighlighted ? "1.6" : "1"}
                />
                <text
                  x="10"
                  y={y + 4}
                  fontFamily="Plus Jakarta Sans, sans-serif"
                  fontSize="11.5"
                  fontWeight={isHighlighted ? "700" : "500"}
                  fill={isHighlighted ? "#f1f4f6" : "#98a9b8"}
                >
                  {col.roman}
                </text>
              </g>
            );
          })}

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
                    const y = ribbonHeight - 26 - slot.column * 26;
                    const isHold = slot.direction === "hold";
                    const color =
                      slot.direction === "draw"
                        ? "#2ec4a6"
                        : slot.direction === "press"
                          ? "#eb684b"
                          : "#dba041";
                    els.push(
                      <rect
                        key={`target-${cycle}-${sIdx}`}
                        x={clippedX}
                        y={y - 7}
                        width={clippedW}
                        height="14"
                        rx="6"
                        fill={color}
                        fillOpacity={isHold ? "0.08" : "0.2"}
                        stroke={color}
                        strokeDasharray={isHold ? "4 3" : undefined}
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
            stroke="#dba041"
            strokeWidth="2"
            strokeOpacity="0.9"
          />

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
                        const y = ribbonHeight / 2 - s.pressure * 50;
                        return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
                      })
                      .join(" ")}
                    fill="none"
                    stroke="#f1f4f6"
                    strokeWidth="1.8"
                    strokeOpacity="0.72"
                  />
                )}

                {historySamples.map((s, idx) => {
                  const x = sampleX(s, idx, historySamples.length);
                  const y = ribbonHeight - 26 - s.column * 26;
                  if (s.direction === "turnaround") {
                    const slotAtSample =
                      typeof s.scoreSec === "number" && !selectedScore.isFreeBench
                        ? getSlotAtTime(selectedScore, s.scoreSec)?.slot
                        : null;
                    if (s.etudeOutcome === "hit" || slotAtSample?.direction === "hold") {
                      return (
                        <circle
                          key={`rest-hit-${idx}`}
                          cx={x}
                          cy={y}
                          r="3.2"
                          fill="none"
                          stroke="#2ec4a6"
                          strokeWidth="1.5"
                        />
                      );
                    }
                    return null;
                  }
                  const isFault =
                    s.etudeOutcome === "wrong-reed" ||
                    s.etudeOutcome === "hold-leak" ||
                    s.etudeOutcome === "wrong-col";
                  return (
                    <g key={`punch-${idx}`}>
                      {s.phraseMatched && (
                        <circle
                          cx={x}
                          cy={y}
                          r="5.4"
                          fill="none"
                          stroke="#dba041"
                          strokeWidth="1.5"
                        />
                      )}
                      {isFault && (
                        <circle
                          cx={x}
                          cy={y}
                          r="5.8"
                          fill="none"
                          stroke="#eb684b"
                          strokeDasharray="2 2"
                          strokeWidth="1.5"
                        />
                      )}
                      <circle
                        cx={x}
                        cy={y}
                        r="3.2"
                        fill={s.direction === "draw" ? "#2ec4a6" : "#eb684b"}
                      />
                    </g>
                  );
                })}
              </>
            );
          })()}
        </svg>
      </div>

      {/* Plain typographic coherence readout (zero decorative badge chips) */}
      {showPhraseScore && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 type-sm tabular text-[#98a9b8]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {summaryMetrics.phraseMatchPct !== null && (
              <span>
                {isDuet ? "Duet score" : "Etude score"}{" "}
                <strong className="text-[#2ec4a6]">{summaryMetrics.phraseMatchPct}%</strong>
              </span>
            )}
            {summaryMetrics.silentHoldPct !== null && (
              <span>
                Rest silence{" "}
                <strong className="text-[#dba041]">{summaryMetrics.silentHoldPct}%</strong>
              </span>
            )}
            <span>
              Wrong reeds <strong className="text-[#f1f4f6]">{summaryMetrics.wrongReedCount}</strong>
            </span>
            <span>
              Hold leaks <strong className="text-[#f1f4f6]">{summaryMetrics.holdLeakCount}</strong>
            </span>
            <span>
              Turnarounds{" "}
              <strong className="text-[#f1f4f6]">{summaryMetrics.cleanTurnarounds}</strong>
            </span>
          </div>
          {summaryMetrics.badges.length > 0 && (
            <span className="text-[#dba041]">{summaryMetrics.badges.join(" · ")}</span>
          )}
        </div>
      )}
    </section>
  );
}
