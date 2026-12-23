import { useRef, useState } from "react";
import {
  REED_COLUMNS,
  getActiveNoteForColumn,
  type BellowsDirection,
} from "../audio/concertina-synth";

interface ConcertinaSvgProps {
  bellowsPosition: number; // 0..1
  bellowsPressure: number; // -1..1
  bellowsDirection: BellowsDirection;
  reedColumn: number; // 0..4
  droneActive: boolean;
  richChord: boolean;
  talking: boolean;
  gazeScalar?: number; // 0..1
  neutralGaze?: number; // 0..1
  showGazeNeedle?: boolean;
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
  talking,
  gazeScalar = 0.5,
  neutralGaze = 0.5,
  showGazeNeedle = false,
  onSelectColumn,
  onToggleDrone,
  onDragBellows,
  onReleaseDragBellows,
}: ConcertinaSvgProps) {
  const [dragging, setDragging] = useState(false);
  const dragOriginRef = useRef<{ startX: number; startPos: number } | null>(null);
  const activeNote = getActiveNoteForColumn(reedColumn, bellowsDirection);
  const absP = Math.min(1, Math.abs(bellowsPressure));

  // Center leather pleat assembly spans smoothly with bellowsPosition (0..1)
  const centerX = 340;
  const centerY = 148;
  const halfSpan = 58 + bellowsPosition * 92; // 58px compressed -> 150px expanded
  const pleatCount = 10;
  const pleatWidth = (halfSpan * 2) / pleatCount;

  // Tilt right endplate slightly with gaze/column selection (-5deg .. +5deg)
  const colTiltDeg = (reedColumn - 2) * 2.2;
  const chamberColor =
    talking
      ? "#7f8c8d"
      : bellowsDirection === "draw"
        ? "#1f7a6b"
        : bellowsDirection === "press"
          ? "#c8553d"
          : "#c88a2e";

  const leftPlateX = centerX - halfSpan - 64;
  const rightPlateX = centerX + halfSpan;

  return (
    <section className="rounded-2xl border border-[#ddd2be] bg-[#fffaf0] p-4 sm:p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#c88a2e]">
            Bisonoric Chamber · 10-Pleat Anglo Concertina
          </span>
          <h2 className="font-serif-display text-2xl text-[#2c1810]">
            Physical Free-Reed Body
          </h2>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <span
            className="px-2.5 py-1 rounded font-semibold border"
            style={{
              backgroundColor:
                bellowsDirection === "draw"
                  ? "#ecfdf5"
                  : bellowsDirection === "press"
                    ? "#fef2f0"
                    : "#f6efe2",
              borderColor: chamberColor,
              color: chamberColor,
            }}
          >
            {talking
              ? "VALVE LOCKED (SPEAKING)"
              : bellowsDirection === "draw"
                ? `DRAWING AIR · ${activeNote?.note ?? ""}`
                : bellowsDirection === "press"
                  ? `PRESSING AIR · ${activeNote?.note ?? ""}`
                  : "TURNAROUND SILENCE"}
          </span>
        </div>
      </div>

      {/* Physical Hexagonal Concertina SVG (pointer-draggable bellows pleats) */}
      <div
        className={`rounded-xl border border-[#e5dac6] bg-[#f6efe2]/75 p-2 sm:p-3 touch-none select-none ${
          onDragBellows ? (dragging ? "cursor-grabbing" : "cursor-grab") : ""
        }`}
        title={
          onDragBellows
            ? "Drag horizontally to pull DRAW (+) or push PRESS (-) bellows manually"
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
        <svg viewBox="0 0 680 296" className="w-full h-auto max-h-[290px]">
          <defs>
            <radialGradient id="chamberGlow" cx="50%" cy="50%" r="55%">
              <stop
                offset="0%"
                stopColor={chamberColor}
                stopOpacity={talking ? 0.08 : 0.14 + absP * 0.36}
              />
              <stop offset="100%" stopColor={chamberColor} stopOpacity="0" />
            </radialGradient>
            <linearGradient id="mahoganyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#46261a" />
              <stop offset="50%" stopColor="#2c1810" />
              <stop offset="100%" stopColor="#1e100a" />
            </linearGradient>
          </defs>

          {/* Warm brass/air chamber aura */}
          <ellipse
            cx={centerX}
            cy={centerY}
            rx={halfSpan + 36}
            ry="116"
            fill="url(#chamberGlow)"
          />

          {/* 10 Leather Bellows Pleats */}
          {Array.from({ length: pleatCount }, (_, idx) => {
            const x0 = centerX - halfSpan + idx * pleatWidth;
            const xm = x0 + pleatWidth * 0.5;
            const x1 = x0 + pleatWidth;
            const yTop = 58;
            const yBot = 238;
            const shade = idx % 2 === 0 ? "#4f3a31" : "#3a2922";
            return (
              <g key={`pleat-${idx}`}>
                <polygon
                  points={`${x0},${yTop} ${xm},${yTop - 8} ${x1},${yTop} ${x1},${yBot} ${xm},${
                    yBot + 8
                  } ${x0},${yBot}`}
                  fill={shade}
                  stroke="#c88a2e"
                  strokeOpacity="0.48"
                  strokeWidth="1"
                />
                <line
                  x1={xm}
                  y1={yTop - 6}
                  x2={xm}
                  y2={yBot + 6}
                  stroke="#f6efe2"
                  strokeOpacity="0.12"
                  strokeWidth="1"
                />
              </g>
            );
          })}

          {/* Left Mahogany Endplate */}
          <g transform={`rotate(${(-colTiltDeg * 0.5).toFixed(2)}, ${leftPlateX + 32}, ${centerY})`}>
            <rect
              x={leftPlateX}
              y="34"
              width="66"
              height="228"
              rx="14"
              fill="url(#mahoganyGrad)"
              stroke="#c88a2e"
              strokeWidth="2.5"
            />
            {[74, 114, 154, 194, 224].map((cy, idx) => (
              <circle
                key={`lb-${idx}`}
                cx={leftPlateX + 33}
                cy={cy}
                r="7.5"
                fill={idx === reedColumn && bellowsDirection !== "turnaround" ? chamberColor : "#e8d6b3"}
                stroke="#c88a2e"
                strokeWidth="1.5"
              />
            ))}
          </g>

          {/* Right Mahogany Endplate */}
          <g transform={`rotate(${colTiltDeg.toFixed(2)}, ${rightPlateX + 32}, ${centerY})`}>
            <rect
              x={rightPlateX}
              y="34"
              width="66"
              height="228"
              rx="14"
              fill="url(#mahoganyGrad)"
              stroke="#c88a2e"
              strokeWidth="2.5"
            />
            {[74, 114, 154, 194, 224].map((cy, idx) => (
              <circle
                key={`rb-${idx}`}
                cx={rightPlateX + 33}
                cy={cy}
                r="7.5"
                fill={idx === reedColumn && bellowsDirection !== "turnaround" ? chamberColor : "#e8d6b3"}
                stroke="#c88a2e"
                strokeWidth="1.5"
              />
            ))}
          </g>

          {/* Center Brass Escutcheon Nameplate showing active sounded reed */}
          <g transform={`translate(${centerX - 68}, ${centerY - 34})`}>
            <rect
              width="136"
              height="68"
              rx="10"
              fill="#fffaf0"
              fillOpacity="0.96"
              stroke={chamberColor}
              strokeWidth="2"
            />
            <text
              x="68"
              y="22"
              textAnchor="middle"
              fontFamily="monospace"
              fontSize="10"
              fontWeight="700"
              fill="#5f666d"
            >
              COL {REED_COLUMNS[reedColumn]?.roman ?? "III"} ·{" "}
              {REED_COLUMNS[reedColumn]?.label.toUpperCase()}
            </text>
            <text
              x="68"
              y="47"
              textAnchor="middle"
              fontFamily="serif"
              fontSize={richChord && activeNote ? "20" : "24"}
              fontWeight="700"
              fill="#2c1810"
            >
              {activeNote
                ? richChord
                  ? `${activeNote.note}·${activeNote.harmonyNote}`
                  : activeNote.note
                : "— Rest —"}
            </text>
            <text
              x="68"
              y="60"
              textAnchor="middle"
              fontFamily="monospace"
              fontSize="9"
              fill={chamberColor}
            >
              {activeNote
                ? richChord
                  ? `${activeNote.freq.toFixed(0)}+${activeNote.harmonyFreq.toFixed(0)} Hz`
                  : `${activeNote.freq.toFixed(1)} Hz`
                : "Zero chamber flow"}
            </text>
          </g>
        </svg>
      </div>

      {/* Live Gaze Alignment Rail (hands-free webcam & replay calibration aid) */}
      {showGazeNeedle && (
        <div className="rounded-xl border border-[#ddd2be] bg-[#f6efe2]/75 px-3 py-2 space-y-1.5">
          <div className="flex items-center justify-between font-mono text-[10px] text-[#5f666d]">
            <span className="font-bold text-[#2c1810]">LIVE GAZE ALIGNMENT RAIL</span>
            <span>
              gaze {gazeScalar.toFixed(3)} · center {neutralGaze.toFixed(3)} (±0.110)
            </span>
          </div>
          <div className="relative h-6 rounded-md bg-white border border-[#d6c9b2] overflow-hidden">
            {/* Band dividers for offsets [-0.070, -0.026, +0.026, +0.070] across ±0.110 */}
            {[18.2, 38.2, 61.8, 81.8].map((pct) => (
              <div
                key={pct}
                className="absolute top-0 bottom-0 w-px bg-[#d6c9b2]"
                style={{ left: `${pct}%` }}
              />
            ))}
            {/* Active column highlight */}
            {(() => {
              const edges = [0, 18.2, 38.2, 61.8, 81.8, 100];
              const left = edges[reedColumn] ?? 38.2;
              const width = (edges[reedColumn + 1] ?? 61.8) - left;
              return (
                <div
                  className="absolute top-0 bottom-0 transition-all"
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    backgroundColor: `${chamberColor}1A`,
                  }}
                />
              );
            })()}
            {/* Center neutral tick */}
            <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-[#c88a2e]/55" />
            {/* Column labels */}
            <div className="relative z-10 flex h-full items-center font-mono text-[9px] font-semibold text-[#5f666d]">
              {REED_COLUMNS.map((col, idx) => {
                const edges = [0, 18.2, 38.2, 61.8, 81.8, 100];
                const width = edges[idx + 1] - edges[idx];
                return (
                  <span
                    key={col.roman}
                    style={{ width: `${width}%` }}
                    className={`text-center ${idx === reedColumn ? "text-[#2c1810] font-bold" : ""}`}
                  >
                    {col.roman}
                  </span>
                );
              })}
            </div>
            {/* Live gaze needle dot */}
            <div
              className="absolute top-1/2 z-20 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-sm transition-all duration-75"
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

      {/* 5 Bisonoric Brass Reed Caps + Fifth Drone Coupler Valve */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
        {REED_COLUMNS.map((col, idx) => {
          const active = idx === reedColumn;
          const soundBg =
            active && bellowsDirection === "draw"
              ? "border-[#1f7a6b] bg-[#ecfdf5]"
              : active && bellowsDirection === "press"
                ? "border-[#c8553d] bg-[#fef2f0]"
                : active
                  ? "border-[#c88a2e] bg-[#fdf6e7]"
                  : "border-[#ddd2be] bg-[#f6efe2]/60 hover:bg-[#efe6d5]";

          return (
            <button
              key={col.roman}
              type="button"
              onClick={() => onSelectColumn(idx)}
              className={`rounded-xl border-2 p-2.5 text-left transition-all cursor-pointer ${soundBg}`}
            >
              <div className="flex items-center justify-between font-mono text-[10px]">
                <span className="font-bold text-[#2c1810]">
                  {col.roman} · Key {idx + 1}
                </span>
                {active && (
                  <span className="px-1 rounded bg-[#2c1810] text-[#fffaf0] text-[9px]">
                    ACTIVE
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs font-semibold text-[#13293d]">{col.label}</div>
              <div className="mt-1.5 flex items-center justify-between font-mono text-[11px]">
                <span className="text-[#1f7a6b] font-semibold">↓ {col.drawNote}</span>
                <span className="text-[#c8553d] font-semibold">↑ {col.pressNote}</span>
              </div>
            </button>
          );
        })}

        {/* Brass Drone Coupler */}
        <button
          type="button"
          onClick={onToggleDrone}
          className={`rounded-xl border-2 p-2.5 text-left transition-all cursor-pointer ${
            droneActive
              ? "border-[#c88a2e] bg-[#f9eccd]"
              : "border-[#ddd2be] bg-[#f6efe2]/60 hover:bg-[#efe6d5]"
          }`}
        >
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span className="font-bold text-[#2c1810]">Space / Vent</span>
            <span
              className={`px-1 rounded text-[9px] ${
                droneActive ? "bg-[#c88a2e] text-white" : "bg-[#ddd2be] text-[#2c1810]"
              }`}
            >
              {droneActive ? "ON" : "OFF"}
            </span>
          </div>
          <div className="mt-1 text-xs font-semibold text-[#13293d]">Drone Valve</div>
          <div className="mt-1.5 font-mono text-[11px] text-[#7c5512]">D3 + A3 Fifth</div>
        </button>
      </div>
    </section>
  );
}
