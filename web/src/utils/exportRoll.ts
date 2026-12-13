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

  // Archival vellum background
  ctx.fillStyle = "#f6efe2";
  ctx.fillRect(0, 0, width, height);

  // Outer brass & mahogany double border
  ctx.strokeStyle = "#2c1810";
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, width - 48, height - 48);
  ctx.strokeStyle = "#c88a2e";
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  // Header metadata
  ctx.fillStyle = "#c88a2e";
  ctx.font = "600 18px monospace";
  ctx.fillText("BELLOWS · ARCHIVAL PERFORATED CONCERTINA MUSIC ROLL", 70, 86);

  ctx.fillStyle = "#2c1810";
  ctx.font = "44px Georgia, serif";
  ctx.fillText(input.scoreTitle, 70, 140);

  const phrasePiece =
    input.metrics.phraseMatchPct !== null
      ? `   |   Phrase Match: ${input.metrics.phraseMatchPct}%`
      : "";
  ctx.fillStyle = "#5f666d";
  ctx.font = "18px monospace";
  ctx.fillText(
    `Source: ${input.sourceLabel}   |   Samples: ${input.samples.length}   |   Coherence: ${
      input.metrics.flowCoherencePct
    }%${phrasePiece}   |   Diaphragm Avg: ${input.metrics.diaphragmAvgPct}%   |   Speech Locks: ${
      input.metrics.speechLockFrames
    }`,
    70,
    182
  );

  // Perforated Reel Box (top panel)
  const rollX = 70;
  const rollY = 220;
  const rollW = width - 140;
  const rollH = 340;
  ctx.fillStyle = "#fffaf0";
  ctx.fillRect(rollX, rollY, rollW, rollH);
  ctx.strokeStyle = "#d6c9b2";
  ctx.lineWidth = 2;
  ctx.strokeRect(rollX, rollY, rollW, rollH);

  // Stave lanes V..I
  for (let idx = 0; idx < REED_COLUMNS.length; idx += 1) {
    const col = REED_COLUMNS[idx];
    const y = rollY + rollH - 54 - idx * 58;
    ctx.strokeStyle = "#e4dac7";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rollX + 95, y);
    ctx.lineTo(rollX + rollW - 24, y);
    ctx.stroke();

    ctx.fillStyle = "#2c1810";
    ctx.font = "bold 16px monospace";
    ctx.fillText(`${col.roman} ${col.label}`, rollX + 16, y + 6);
  }

  const samples = input.samples.slice(-180);
  if (samples.length > 0) {
    const plotLeft = rollX + 115;
    const plotW = rollW - 145;
    for (let i = 0; i < samples.length; i += 1) {
      const s = samples[i];
      if (s.direction === "turnaround") continue;
      const x = plotLeft + (i / Math.max(1, samples.length - 1)) * plotW;
      const y = rollY + rollH - 54 - s.column * 58;
      if (s.phraseMatched) {
        ctx.strokeStyle = "#c88a2e";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, 9.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = s.direction === "draw" ? "#1f7a6b" : "#c8553d";
      ctx.beginPath();
      ctx.arc(x, y, 6.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Continuous Respiratory Draw/Press Trace (bottom panel)
  const waveX = 70;
  const waveY = 595;
  const waveW = width - 140;
  const waveH = 220;
  ctx.fillStyle = "#fffaf0";
  ctx.fillRect(waveX, waveY, waveW, waveH);
  ctx.strokeStyle = "#d6c9b2";
  ctx.strokeRect(waveX, waveY, waveW, waveH);

  const midY = waveY + waveH / 2;
  ctx.strokeStyle = "#d6c9b2";
  ctx.beginPath();
  ctx.moveTo(waveX + 20, midY);
  ctx.lineTo(waveX + waveW - 20, midY);
  ctx.stroke();

  ctx.fillStyle = "#1f7a6b";
  ctx.font = "bold 14px monospace";
  ctx.fillText("DRAW (+1)", waveX + 18, waveY + 28);
  ctx.fillStyle = "#c8553d";
  ctx.fillText("PRESS (-1)", waveX + 18, waveY + waveH - 14);

  if (samples.length > 1) {
    ctx.strokeStyle = "#2c1810";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < samples.length; i += 1) {
      const x = waveX + 115 + (i / Math.max(1, samples.length - 1)) * (waveW - 140);
      const y = midY - samples[i].pressure * (waveH * 0.38);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Footer Badges & Honest Opt-in Pulse Summary
  const validPulses = samples
    .map((s) => s.pulseRate)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const avgPulseStr =
    validPulses.length > 0
      ? `Opt-In Pulse Avg: ${(
          validPulses.reduce((a, b) => a + b, 0) / validPulses.length
        ).toFixed(1)} BPM (§7.4)`
      : "Opt-In Pulse: OFF / Below 40% Confidence Gate";

  ctx.fillStyle = "#5f666d";
  ctx.font = "16px monospace";
  const badgeStr =
    input.metrics.badges.length > 0 ? input.metrics.badges.join(" · ") : "Open Phrase Session";
  ctx.fillText(`Badges: ${badgeStr}   |   ${avgPulseStr}`, 70, 862);

  return canvas.toDataURL("image/png");
}
