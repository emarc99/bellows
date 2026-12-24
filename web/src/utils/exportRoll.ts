import { REED_COLUMNS } from "../audio/concertina-synth";
import type { ScrollSample, SessionSummaryMetrics } from "../data/scores";

export interface RollRenderInput {
  scoreTitle: string;
  sourceLabel: string;
  samples: readonly ScrollSample[];
  metrics: SessionSummaryMetrics;
}

export function renderMusicRollPngDataUrl(input: RollRenderInput): string {
  const width = 1600;
  const height = 920;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  // Deep Atlantic Luthier Chamber blueprint ground
  ctx.fillStyle = "#0d161f";
  ctx.fillRect(0, 0, width, height);

  // Brass double border
  ctx.strokeStyle = "#22364a";
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, width - 48, height - 48);
  ctx.strokeStyle = "#dba041";
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  // Header metadata
  ctx.fillStyle = "#dba041";
  ctx.font = "600 18px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("BELLOWS · Archival perforated concertina scroll", 70, 86);

  ctx.fillStyle = "#f1f4f6";
  ctx.font = "500 44px Georgia, serif";
  ctx.fillText(input.scoreTitle, 70, 140);

  const phrasePiece =
    input.metrics.phraseMatchPct !== null
      ? `   |   Phrase match: ${input.metrics.phraseMatchPct}%`
      : "";
  ctx.fillStyle = "#98a9b8";
  ctx.font = "18px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(
    `Source: ${input.sourceLabel}   |   Samples: ${input.samples.length}   |   Coherence: ${
      input.metrics.flowCoherencePct
    }%${phrasePiece}   |   Diaphragm avg: ${input.metrics.diaphragmAvgPct}%   |   Speech locks: ${
      input.metrics.speechLockFrames
    }`,
    70,
    182
  );

  // Perforated roll box (top panel)
  const rollX = 70;
  const rollY = 220;
  const rollW = width - 140;
  const rollH = 340;
  ctx.fillStyle = "#0a121a";
  ctx.fillRect(rollX, rollY, rollW, rollH);
  ctx.strokeStyle = "#22364a";
  ctx.lineWidth = 2;
  ctx.strokeRect(rollX, rollY, rollW, rollH);

  // Stave lanes V..I
  for (let idx = 0; idx < REED_COLUMNS.length; idx += 1) {
    const col = REED_COLUMNS[idx];
    const y = rollY + rollH - 54 - idx * 58;
    ctx.strokeStyle = "#22364a";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rollX + 110, y);
    ctx.lineTo(rollX + rollW - 24, y);
    ctx.stroke();

    ctx.fillStyle = "#f1f4f6";
    ctx.font = "600 16px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(`${col.roman} ${col.label}`, rollX + 18, y + 6);
  }

  const samples = input.samples.slice(-180);
  if (samples.length > 0) {
    const plotLeft = rollX + 128;
    const plotW = rollW - 158;
    for (let i = 0; i < samples.length; i += 1) {
      const s = samples[i];
      if (s.direction === "turnaround") continue;
      const x = plotLeft + (i / Math.max(1, samples.length - 1)) * plotW;
      const y = rollY + rollH - 54 - s.column * 58;
      if (s.phraseMatched) {
        ctx.strokeStyle = "#dba041";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, 9.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = s.direction === "draw" ? "#2ec4a6" : "#eb684b";
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Continuous respiratory draw/press trace (bottom panel)
  const waveX = 70;
  const waveY = 595;
  const waveW = width - 140;
  const waveH = 220;
  ctx.fillStyle = "#0a121a";
  ctx.fillRect(waveX, waveY, waveW, waveH);
  ctx.strokeStyle = "#22364a";
  ctx.strokeRect(waveX, waveY, waveW, waveH);

  const midY = waveY + waveH / 2;
  ctx.strokeStyle = "#22364a";
  ctx.beginPath();
  ctx.moveTo(waveX + 20, midY);
  ctx.lineTo(waveX + waveW - 20, midY);
  ctx.stroke();

  ctx.fillStyle = "#2ec4a6";
  ctx.font = "600 15px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("Draw (+1)", waveX + 18, waveY + 30);
  ctx.fillStyle = "#eb684b";
  ctx.fillText("Press (-1)", waveX + 18, waveY + waveH - 16);

  if (samples.length > 1) {
    ctx.strokeStyle = "#f1f4f6";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let i = 0; i < samples.length; i += 1) {
      const x = waveX + 128 + (i / Math.max(1, samples.length - 1)) * (waveW - 158);
      const y = midY - samples[i].pressure * (waveH * 0.38);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const validPulses = samples
    .map((s) => s.pulseRate)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const avgPulseStr =
    validPulses.length > 0
      ? `Opt-in pulse avg: ${(
          validPulses.reduce((a, b) => a + b, 0) / validPulses.length
        ).toFixed(1)} BPM (§7.4)`
      : "Opt-in pulse: off or below 40% confidence";

  ctx.fillStyle = "#98a9b8";
  ctx.font = "16px 'Plus Jakarta Sans', system-ui, sans-serif";
  const badgeStr =
    input.metrics.badges.length > 0 ? input.metrics.badges.join(" · ") : "Open phrase session";
  ctx.fillText(`Session notes: ${badgeStr}   |   ${avgPulseStr}`, 70, 862);

  return canvas.toDataURL("image/png");
}
