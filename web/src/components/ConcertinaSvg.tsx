import { useRef, useState } from "react";
import {
  REED_COLUMNS,
  getActiveNoteForColumn,
  type BellowsDirection,
} from "../audio/concertina-synth";
import type { ControlMode } from "../types/bellows";

interface ConcertinaSvgProps {
  bellowsPosition: number;
  bellowsPressure: number;
  bellowsDirection: BellowsDirection;
  reedColumn: number;
  droneActive: boolean;
  richChord: boolean;
  controlMode: ControlMode;
  isEtudeAutoStepping?: boolean;
  etudeProgressLabel?: string | null;
  gazeScalar?: number;
  neutralGaze?: number;
  showGazeNeedle?: boolean;
  duetTargetColumn?: number | "rest" | null;
  caption?: string;
  onSelectColumn: (col: number) => void;
  onToggleDrone: () => void;
  onDragBellows?: (pressure: number, position: number) => void;
  onReleaseDragBellows?: () => void;
}

export function ConcertinaSvg({
  bellowsPosition,
  bellowsPressure,
  bellowsDirection,
  reedColumn,
  droneActive,
  richChord,
  controlMode,
  isEtudeAutoStepping = false,
  etudeProgressLabel = null,
  gazeScalar = 0.5,
  neutralGaze = 0.5,
  showGazeNeedle = false,
  duetTargetColumn = null,
  caption,
  onSelectColumn,
  onToggleDrone,
  onDragBellows,
  onReleaseDragBellows,
}: ConcertinaSvgProps) {
  const [dragging, setDragging] = useState(false);
  const dragOriginRef = useRef<{ startX: number; startPos: number } | null>(null);
  const activeNote = getActiveNoteForColumn(reedColumn, bellowsDirection);
  const absP = Math.min(1, Math.abs(bellowsPressure));

  const centerX = 340;
  const centerY = 148;
  const halfSpan = 58 + bellowsPosition * 92;
  const pleatCount = 10;
  const pleatWidth = (halfSpan * 2) / pleatCount;

  const colTiltDeg = (reedColumn - 2) * 2.1;
  const chamberColor =
    bellowsDirection === "draw"
      ? "#2ec4a6"
      : bellowsDirection === "press"
        ? "#eb684b"
        : "#dba041";

  const leftPlateX = centerX - halfSpan - 64;
  const rightPlateX = centerX + halfSpan;

  const statusText =
    bellowsDirection === "draw"
      ? `Drawing air · ${activeNote?.note ?? ""}`
      : bellowsDirection === "press"
        ? `Pressing air · ${activeNote?.note ?? ""}`
        : "Turnaround silence";

  const columnEdges = [0, 18.2, 38.2, 61.8, 81.8, 100];

  return (
    <section className="space-y-4 border-b border-[#22364a] pb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="type-heading text-[#f1f4f6]">Free-reed concertina</h2>
        <span
          className="type-sm font-semibold tabular inline-flex items-center gap-2"
          style={{ color: chamberColor }}
        >
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: chamberColor }}
          />
          {statusText}
        </span>
      </div>

      {/* Physical hexagonal concertina stage */}
      <div
        className={`rounded-xl border border-[#22364a] bg-[#0a121a] p-2 sm:p-3 touch-none select-none ${
          onDragBellows ? (dragging ? "cursor-grabbing" : "cursor-grab") : ""
        }`}
        title={
          onDragBellows
            ? "Drag horizontally to pull Draw or push Press bellows manually"
            : undefined
        }
        onPointerDown={(e) => {
          if (!onDragBellows) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          dragOriginRef.current = { startX: e.clientX, startPos: bellowsPosition };
          setDragging(true);
        }}
        onPointerMove={(e) => {
          if (!onDragBellows || !dragOriginRef.current) return;
          const offsetX = e.clientX - dragOriginRef.current.startX;
          const pressure = Math.max(-1, Math.min(1, offsetX / 88));
          const pos = Math.max(
            0.05,
            Math.min(0.95, dragOriginRef.current.startPos + offsetX / 240)
          );
          onDragBellows(pressure, pos);
        }}
        onPointerUp={() => {
          if (!dragOriginRef.current) return;
          dragOriginRef.current = null;
          setDragging(false);
          onReleaseDragBellows?.();
        }}
        onPointerCancel={() => {
          if (!dragOriginRef.current) return;
          dragOriginRef.current = null;
          setDragging(false);
          onReleaseDragBellows?.();
        }}
      >
        <svg viewBox="0 0 680 296" className="w-full h-auto max-h-[296px]" role="img" aria-label="Interactive ten-pleat Anglo concertina">
          <defs>
            <radialGradient id="chamberAura" cx="50%" cy="50%" r="54%">
              <stop
                offset="0%"
                stopColor={chamberColor}
                stopOpacity={0.16 + absP * 0.28}
              />
              <stop offset="100%" stopColor={chamberColor} stopOpacity="0" />
            </radialGradient>
            <linearGradient id="walnutPlate" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#563122" />
              <stop offset="50%" stopColor="#341c13" />
              <stop offset="100%" stopColor="#1e100b" />
            </linearGradient>
            <linearGradient id="brassFrame" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e8ba68" />
              <stop offset="55%" stopColor="#dba041" />
              <stop offset="100%" stopColor="#9f6f22" />
            </linearGradient>
          </defs>

          {/* Subtle ambient chamber glow */}
          <ellipse
            cx={centerX}
            cy={centerY}
            rx={halfSpan + 48}
            ry="120"
            fill="url(#chamberAura)"
          />

          {/* Subtle floor horizon line */}
          <line x1="60" y1="266" x2="620" y2="266" stroke="#18293a" strokeWidth="1" />

          {/* 10 dark-leather bellows pleats */}
          {Array.from({ length: pleatCount }, (_, idx) => {
            const x0 = centerX - halfSpan + idx * pleatWidth;
            const xm = x0 + pleatWidth * 0.5;
            const x1 = x0 + pleatWidth;
            const yTop = 58;
            const yBot = 238;
            const shade = idx % 2 === 0 ? "#243342" : "#182430";
            return (
              <g key={`pleat-${idx}`}>
                <polygon
                  points={`${x0},${yTop} ${xm},${yTop - 8} ${x1},${yTop} ${x1},${yBot} ${xm},${yBot + 8} ${x0},${yBot}`}
                  fill={shade}
                  stroke="#dba041"
                  strokeOpacity="0.4"
                  strokeWidth="1"
                />
                <line
                  x1={xm}
                  y1={yTop - 6}
                  x2={xm}
                  y2={yBot + 6}
                  stroke="#f1f4f6"
                  strokeOpacity="0.09"
                  strokeWidth="1"
                />
              </g>
            );
          })}

          {/* Left walnut endplate */}
          <g transform={`rotate(${(-colTiltDeg * 0.5).toFixed(2)}, ${leftPlateX + 32}, ${centerY})`}>
            <rect
              x={leftPlateX}
              y="34"
              width="66"
              height="228"
              rx="14"
              fill="url(#walnutPlate)"
              stroke="url(#brassFrame)"
              strokeWidth="2.2"
            />
            {[74, 114, 154, 194, 224].map((cy, idx) => {
              const lit = idx === reedColumn && bellowsDirection !== "turnaround";
              return (
                <circle
                  key={`lb-${idx}`}
                  cx={leftPlateX + 33}
                  cy={cy}
                  r="7.5"
                  fill={lit ? chamberColor : "#ece1ca"}
                  stroke="#dba041"
                  strokeWidth="1.4"
                />
              );
            })}
          </g>

          {/* Right walnut endplate */}
          <g transform={`rotate(${colTiltDeg.toFixed(2)}, ${rightPlateX + 32}, ${centerY})`}>
            <rect
              x={rightPlateX}
              y="34"
              width="66"
              height="228"
              rx="14"
              fill="url(#walnutPlate)"
              stroke="url(#brassFrame)"
              strokeWidth="2.2"
            />
            {[74, 114, 154, 194, 224].map((cy, idx) => {
              const lit = idx === reedColumn && bellowsDirection !== "turnaround";
              return (
                <circle
                  key={`rb-${idx}`}
                  cx={rightPlateX + 33}
                  cy={cy}
                  r="7.5"
                  fill={lit ? chamberColor : "#ece1ca"}
                  stroke="#dba041"
                  strokeWidth="1.4"
                />
              );
            })}
          </g>

          {/* Center engraved brass escutcheon */}
          <g transform={`translate(${centerX - 78}, ${centerY - 38})`}>
            <rect
              width="156"
              height="76"
              rx="10"
              fill="#0d161f"
              fillOpacity="0.96"
              stroke={chamberColor}
              strokeWidth="2"
            />
            <text
              x="78"
              y="22"
              textAnchor="middle"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontSize="11.5"
              fontWeight="600"
              fill="#98a9b8"
            >
              Column {REED_COLUMNS[reedColumn]?.roman ?? "III"} · {REED_COLUMNS[reedColumn]?.label}
            </text>
            <text
              x="78"
              y="49"
              textAnchor="middle"
              fontFamily="Fraunces, Georgia, serif"
              fontSize={richChord && activeNote ? "22" : "25"}
              fontWeight="600"
              fill="#f1f4f6"
            >
              {activeNote
                ? richChord
                  ? `${activeNote.note} · ${activeNote.harmonyNote}`
                  : activeNote.note
                : "Rest"}
            </text>
            <text
              x="78"
              y="66"
              textAnchor="middle"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontSize="11.5"
              fill={chamberColor}
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {activeNote
                ? richChord
                  ? `${activeNote.freq.toFixed(0)} + ${activeNote.harmonyFreq.toFixed(0)} Hz`
                  : `${activeNote.freq.toFixed(1)} Hz`
                : "Zero chamber flow"}
            </text>
          </g>
        </svg>
      </div>

      {/* Gaze alignment rail */}
      {showGazeNeedle && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 type-sm text-[#98a9b8] tabular">
            <span className="font-semibold text-[#f1f4f6]">Gaze alignment</span>
            <span>
              Current {gazeScalar.toFixed(3)} · Center {neutralGaze.toFixed(3)} (±0.110)
            </span>
          </div>
          <div className="relative h-8 rounded-lg bg-[#13212f] border border-[#22364a] overflow-hidden">
            {[18.2, 38.2, 61.8, 81.8].map((pct) => (
              <div
                key={pct}
                className="absolute top-0 bottom-0 w-px bg-[#22364a]"
                style={{ left: `${pct}%` }}
              />
            ))}
            {(() => {
              const left = columnEdges[reedColumn] ?? 38.2;
              const width = (columnEdges[reedColumn + 1] ?? 61.8) - left;
              return (
                <div
                  className="absolute top-0 bottom-0 transition-[left,width,background-color] duration-150 ease-out"
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    backgroundColor: `${chamberColor}26`,
                  }}
                />
              );
            })()}
            <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-[#dba041]/70" />
            <div className="relative z-10 flex h-full items-center type-sm font-medium text-[#98a9b8]">
              {REED_COLUMNS.map((col, idx) => {
                const width = columnEdges[idx + 1] - columnEdges[idx];
                return (
                  <span
                    key={col.roman}
                    style={{ width: `${width}%` }}
                    className={`text-center ${idx === reedColumn ? "text-[#f1f4f6] font-semibold" : ""}`}
                  >
                    {col.roman}
                  </span>
                );
              })}
            </div>
            <div
              className="absolute top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0d161f] transition-[left,background-color] duration-100 ease-out"
              style={{
                left: `${Math.min(
                  98,
                  Math.max(2, ((gazeScalar - (neutralGaze - 0.11)) / 0.22) * 100)
                )}%`,
                backgroundColor: chamberColor,
              }}
            />
          </div>
        </div>
      )}

      {/* Explicit 1-line button ownership caption + 5 reed column buttons + drone valve */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 type-sm tabular">
          {duetTargetColumn === "rest" ? (
            <span className="text-base font-semibold text-[#dba041]">Rest bar: no key needed</span>
          ) : duetTargetColumn !== null ? (
            <span
              aria-live="polite"
              className={`text-base font-semibold ${
                reedColumn === duetTargetColumn ? "text-[#2ec4a6]" : "text-[#eb684b]"
              }`}
            >
              {reedColumn === duetTargetColumn
                ? `✓ ${REED_COLUMNS[duetTargetColumn]?.roman} · ${REED_COLUMNS[duetTargetColumn]?.label} matched`
                : `Press ${duetTargetColumn + 1} or tap ${REED_COLUMNS[duetTargetColumn]?.roman} · ${REED_COLUMNS[duetTargetColumn]?.label}`}
            </span>
          ) : caption ? (
            <span className="text-[#98a9b8]">{caption}</span>
          ) : isEtudeAutoStepping ? (
            <span className="text-[#dba041] font-medium">
              Buttons auto-stepped by 30s Etude{etudeProgressLabel ? ` (${etudeProgressLabel})` : ""} · You control breath &amp; blink drone
            </span>
          ) : controlMode === "gaze-lab" ? (
            <span className="text-[#dba041] font-medium">
              Gaze (lab) active · Looking left or right switches buttons I to V
            </span>
          ) : (
            <span className="text-[#98a9b8]">
              Manual button: <strong className="text-[#f1f4f6]">{REED_COLUMNS[reedColumn]?.roman} · {REED_COLUMNS[reedColumn]?.label}</strong> (click or press keys 1 to 5)
            </span>
          )}
          {droneActive ? (
            <span className="text-[#dba041] font-medium">
              Drone active (D3 + A3) · 1s blink or Space to close
            </span>
          ) : (
            <span className="text-[#98a9b8]">
              Drone off · Close eyes ~1s &amp; reopen, or press Space
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2" role="group" aria-label="Reed columns and drone valve">
          {REED_COLUMNS.map((col, idx) => {
            const active = idx === reedColumn;
            const activeStyle =
              active && bellowsDirection === "draw"
                ? "border-[#2ec4a6] bg-[#2ec4a6]/12"
                : active && bellowsDirection === "press"
                  ? "border-[#eb684b] bg-[#eb684b]/12"
                  : active
                    ? "border-[#dba041] bg-[#dba041]/14"
                    : "border-[#22364a] bg-[#13212f] hover:border-[#35516d] hover:bg-[#18293a]";

            return (
              <button
                key={col.roman}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectColumn(idx)}
                className={`rounded-lg border px-3 py-2.5 text-left transition-[background-color,border-color] duration-150 ease-out cursor-pointer ${activeStyle} ${
                  duetTargetColumn === idx && !active
                    ? "outline-2 outline-dashed outline-offset-1 outline-[#dba041]"
                    : ""
                }`}
              >
                <div className="type-sm font-semibold text-[#f1f4f6] tabular">
                  {col.roman} · {col.label}
                </div>
                <div className="mt-1 flex items-center justify-between gap-1 type-sm tabular">
                  <span className="text-[#2ec4a6]">↓ {col.drawNote}</span>
                  <span className="text-[#eb684b]">↑ {col.pressNote}</span>
                </div>
              </button>
            );
          })}

          <button
            type="button"
            aria-pressed={droneActive}
            onClick={onToggleDrone}
            className={`rounded-lg border px-3 py-2.5 text-left transition-[background-color,border-color] duration-150 ease-out cursor-pointer ${
              droneActive
                ? "border-[#dba041] bg-[#dba041]/18"
                : "border-[#22364a] bg-[#13212f] hover:border-[#35516d] hover:bg-[#18293a]"
            }`}
          >
            <div className="type-sm font-semibold text-[#f1f4f6]">Drone valve</div>
            <div
              className="mt-1 type-sm tabular"
              style={{ color: droneActive ? "#dba041" : "#98a9b8" }}
            >
              {droneActive ? "On · D3 + A3" : "Off · 1s blink"}
            </div>
          </button>
        </div>
      </div>
    </section>
  );
}
