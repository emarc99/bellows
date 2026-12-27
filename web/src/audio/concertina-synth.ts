export type BellowsDirection = "draw" | "press" | "turnaround";

export interface ReedColumnSpec {
  index: number;
  roman: string;
  label: string;
  drawNote: string;
  drawFreq: number;
  drawHarmonyNote: string;
  drawHarmonyFreq: number;
  pressNote: string;
  pressFreq: number;
  pressHarmonyNote: string;
  pressHarmonyFreq: number;
}

export const REED_COLUMNS: readonly ReedColumnSpec[] = [
  {
    index: 0,
    roman: "I",
    label: "Harbour",
    drawNote: "D4",
    drawFreq: 293.66,
    drawHarmonyNote: "F#4",
    drawHarmonyFreq: 369.99,
    pressNote: "A3",
    pressFreq: 220.0,
    pressHarmonyNote: "E4",
    pressHarmonyFreq: 329.63,
  },
  {
    index: 1,
    roman: "II",
    label: "Keel",
    drawNote: "E4",
    drawFreq: 329.63,
    drawHarmonyNote: "G4",
    drawHarmonyFreq: 392.0,
    pressNote: "B3",
    pressFreq: 246.94,
    pressHarmonyNote: "D4",
    pressHarmonyFreq: 293.66,
  },
  {
    index: 2,
    roman: "III",
    label: "Mast",
    drawNote: "G4",
    drawFreq: 392.0,
    drawHarmonyNote: "B4",
    drawHarmonyFreq: 493.88,
    pressNote: "D4",
    pressFreq: 293.66,
    pressHarmonyNote: "F#4",
    pressHarmonyFreq: 369.99,
  },
  {
    index: 3,
    roman: "IV",
    label: "Lantern",
    drawNote: "A4",
    drawFreq: 440.0,
    drawHarmonyNote: "C5",
    drawHarmonyFreq: 523.25,
    pressNote: "F#4",
    pressFreq: 369.99,
    pressHarmonyNote: "A4",
    pressHarmonyFreq: 440.0,
  },
  {
    index: 4,
    roman: "V",
    label: "Skylark",
    drawNote: "B4",
    drawFreq: 493.88,
    drawHarmonyNote: "D5",
    drawHarmonyFreq: 587.33,
    pressNote: "G4",
    pressFreq: 392.0,
    pressHarmonyNote: "B4",
    pressHarmonyFreq: 493.88,
  },
];

export interface ActiveNoteInfo {
  column: number;
  roman: string;
  note: string;
  harmonyNote: string;
  freq: number;
  harmonyFreq: number;
  direction: "draw" | "press";
}

export function getActiveNoteForColumn(
  column: number,
  direction: BellowsDirection
): ActiveNoteInfo | null {
  if (direction === "turnaround") return null;
  const spec = REED_COLUMNS[Math.max(0, Math.min(REED_COLUMNS.length - 1, column))];
  if (direction === "draw") {
    return {
      column: spec.index,
      roman: spec.roman,
      note: spec.drawNote,
      harmonyNote: spec.drawHarmonyNote,
      freq: spec.drawFreq,
      harmonyFreq: spec.drawHarmonyFreq,
      direction: "draw",
    };
  }
  return {
    column: spec.index,
    roman: spec.roman,
    note: spec.pressNote,
    harmonyNote: spec.pressHarmonyNote,
    freq: spec.pressFreq,
    harmonyFreq: spec.pressHarmonyFreq,
    direction: "press",
  };
}

export interface SynthUpdateParams {
  column: number;
  direction: BellowsDirection;
  pressure: number; // [-1..1]
  diaphragmShare: number; // [0..1]
  droneActive: boolean;
  richChord: boolean;
  breathHold: boolean;
  muted: boolean;
}

export interface RecordedPerformanceFrame {
  tMs: number;
  column: number;
  direction: BellowsDirection;
  pressure: number;
  diaphragmShare: number;
  droneActive: boolean;
  richChord: boolean;
}

function encodeWavFromMonoPcm(samples: Float32Array, sampleRate: number): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataByteLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataByteLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export async function renderPerformanceToWavBlob(
  frames: readonly RecordedPerformanceFrame[]
): Promise<Blob> {
  if (frames.length < 2) {
    // Emit 1.0s silent valid WAV if clicked before playing notes
    return encodeWavFromMonoPcm(new Float32Array(22050), 22050);
  }

  const sampleRate = 22050;
  const startMs = frames[0].tMs;
  const totalSec = Math.min(
    180,
    Math.max(1.5, (frames[frames.length - 1].tMs - startMs) / 1000 + 0.6)
  );
  const offline = new OfflineAudioContext(1, Math.ceil(totalSec * sampleRate), sampleRate);

  const oscPrimary = offline.createOscillator();
  const oscMusette = offline.createOscillator();
  const oscHarmony = offline.createOscillator();
  const oscDroneRoot = offline.createOscillator();
  const oscDroneFifth = offline.createOscillator();

  oscPrimary.type = "sawtooth";
  oscMusette.type = "triangle";
  oscHarmony.type = "triangle";
  oscDroneRoot.type = "triangle";
  oscDroneFifth.type = "sawtooth";

  oscDroneRoot.frequency.value = 146.83; // D3
  oscDroneFifth.frequency.value = 220.0; // A3

  const reedFilter = offline.createBiquadFilter();
  reedFilter.type = "lowpass";
  reedFilter.frequency.value = 1100;
  reedFilter.Q.value = 1.4;

  const bodyFormant = offline.createBiquadFilter();
  bodyFormant.type = "peaking";
  bodyFormant.frequency.value = 390;
  bodyFormant.Q.value = 2.2;
  bodyFormant.gain.value = 3.5;

  const reedGain = offline.createGain();
  const harmonyGain = offline.createGain();
  const droneGain = offline.createGain();
  const masterGain = offline.createGain();

  reedGain.gain.value = 0;
  harmonyGain.gain.value = 0;
  droneGain.gain.value = 0;
  masterGain.gain.value = 0.35;

  oscPrimary.connect(reedFilter);
  oscMusette.connect(reedFilter);
  reedFilter.connect(bodyFormant);
  bodyFormant.connect(reedGain);
  reedGain.connect(masterGain);

  oscHarmony.connect(harmonyGain);
  harmonyGain.connect(reedFilter);

  oscDroneRoot.connect(droneGain);
  oscDroneFifth.connect(droneGain);
  droneGain.connect(bodyFormant);
  masterGain.connect(offline.destination);

  for (const frame of frames) {
    const tSec = Math.max(0, (frame.tMs - startMs) / 1000);
    if (tSec >= totalSec - 0.1) break;
    const spec =
      REED_COLUMNS[Math.max(0, Math.min(REED_COLUMNS.length - 1, frame.column))];
    const freq = frame.direction === "press" ? spec.pressFreq : spec.drawFreq;
    const harmFreq =
      frame.direction === "press" ? spec.pressHarmonyFreq : spec.drawHarmonyFreq;
    const absP = Math.min(1, Math.abs(frame.pressure));
    const speak = frame.direction === "turnaround" ? 0 : Math.pow(absP, 0.85);

    oscPrimary.frequency.setValueAtTime(freq, tSec);
    oscMusette.frequency.setValueAtTime(freq * Math.pow(2, 4.5 / 1200), tSec);
    oscHarmony.frequency.setValueAtTime(harmFreq, tSec);
    reedFilter.frequency.setValueAtTime(420 + absP * 2100, tSec);
    bodyFormant.gain.setValueAtTime(1.5 + frame.diaphragmShare * 5, tSec);
    reedGain.gain.setTargetAtTime(speak * 0.55, tSec, 0.04);
    harmonyGain.gain.setTargetAtTime(
      frame.richChord ? speak * (0.18 + frame.diaphragmShare * 0.22) : 0,
      tSec,
      0.045
    );
    droneGain.gain.setTargetAtTime(
      frame.droneActive ? Math.max(0.06, speak * 0.24) : 0,
      tSec,
      0.06
    );
  }

  const endSec = Math.max(0.2, totalSec - 0.25);
  reedGain.gain.setTargetAtTime(0, endSec, 0.05);
  harmonyGain.gain.setTargetAtTime(0, endSec, 0.05);
  droneGain.gain.setTargetAtTime(0, endSec, 0.05);

  oscPrimary.start(0);
  oscMusette.start(0);
  oscHarmony.start(0);
  oscDroneRoot.start(0);
  oscDroneFifth.start(0);
  oscPrimary.stop(totalSec);
  oscMusette.stop(totalSec);
  oscHarmony.stop(totalSec);
  oscDroneRoot.stop(totalSec);
  oscDroneFifth.stop(totalSec);

  const rendered = await offline.startRendering();
  return encodeWavFromMonoPcm(rendered.getChannelData(0), sampleRate);
}

export class ConcertinaAudioEngine {
  private ctx: AudioContext | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscMusette: OscillatorNode | null = null;
  private oscHarmony: OscillatorNode | null = null;
  private oscDroneRoot: OscillatorNode | null = null;
  private oscDroneFifth: OscillatorNode | null = null;
  private reedFilter: BiquadFilterNode | null = null;
  private bodyFormant: BiquadFilterNode | null = null;
  private reedGain: GainNode | null = null;
  private harmonyGain: GainNode | null = null;
  private droneGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private lastColumn = -1;

  public async unlock(): Promise<void> {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = 0.28;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Mahogany chamber resonant formant filter
      const body = ctx.createBiquadFilter();
      body.type = "peaking";
      body.frequency.value = 390;
      body.Q.value = 2.2;
      body.gain.value = 3.2;
      body.connect(master);
      this.bodyFormant = body;

      // Pressure-sensitive reed brightness lowpass filter
      const reedFilter = ctx.createBiquadFilter();
      reedFilter.type = "lowpass";
      reedFilter.frequency.value = 900;
      reedFilter.Q.value = 1.6;

      const reedGain = ctx.createGain();
      reedGain.gain.value = 0;
      reedFilter.connect(reedGain);
      reedGain.connect(body);
      this.reedFilter = reedFilter;
      this.reedGain = reedGain;

      // Musette paired steel-reed oscillators (+4.5 cents folk shimmer)
      const pOsc = ctx.createOscillator();
      pOsc.type = "sawtooth";
      pOsc.frequency.value = 392.0;
      pOsc.connect(reedFilter);

      const mOsc = ctx.createOscillator();
      mOsc.type = "triangle";
      mOsc.frequency.value = 392.0 * Math.pow(2, 4.5 / 1200);
      mOsc.connect(reedFilter);

      pOsc.start();
      mOsc.start();
      this.oscPrimary = pOsc;
      this.oscMusette = mOsc;

      // Open-chord folk harmony reed stop (warm diatonic third/fifth above primary)
      const hGain = ctx.createGain();
      hGain.gain.value = 0;
      hGain.connect(reedFilter);
      this.harmonyGain = hGain;

      const hOsc = ctx.createOscillator();
      hOsc.type = "triangle";
      hOsc.frequency.value = 493.88;
      hOsc.connect(hGain);
      hOsc.start();
      this.oscHarmony = hOsc;

      // Brass fifth drone coupler (D3 + A3)
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = "lowpass";
      droneFilter.frequency.value = 760;

      const droneGain = ctx.createGain();
      droneGain.gain.value = 0;
      droneFilter.connect(droneGain);
      droneGain.connect(body);
      this.droneGain = droneGain;

      const d1 = ctx.createOscillator();
      d1.type = "triangle";
      d1.frequency.value = 146.83;
      d1.connect(droneFilter);

      const d2 = ctx.createOscillator();
      d2.type = "sawtooth";
      d2.frequency.value = 220.0;
      d2.connect(droneFilter);

      d1.start();
      d2.start();
      this.oscDroneRoot = d1;
      this.oscDroneFifth = d2;

      // Subtle bellows air-rush noise bed
      const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * 0.45;
      }
      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuf;
      windSource.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = "bandpass";
      windFilter.frequency.value = 1250;
      windFilter.Q.value = 0.9;

      const windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSource.start();
      this.windGain = windGain;
    }

    if (this.ctx && this.ctx.state === "suspended") {
      await this.ctx.resume();
    }
  }

  public triggerKeyClick(muted = false): void {
    if (muted || !this.ctx || !this.masterGain || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.015);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.016);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.02);
  }

  public update(params: SynthUpdateParams): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (params.column !== this.lastColumn) {
      if (this.lastColumn !== -1) {
        this.triggerKeyClick(params.muted);
      }
      this.lastColumn = params.column;
    }

    if (params.muted || this.ctx.state !== "running") {
      this.reedGain?.gain.setTargetAtTime(0, now, 0.03);
      this.harmonyGain?.gain.setTargetAtTime(0, now, 0.03);
      this.droneGain?.gain.setTargetAtTime(0, now, 0.03);
      this.windGain?.gain.setTargetAtTime(0, now, 0.03);
      return;
    }

    const spec =
      REED_COLUMNS[Math.max(0, Math.min(REED_COLUMNS.length - 1, params.column))];
    const freq = params.direction === "press" ? spec.pressFreq : spec.drawFreq;
    const harmFreq =
      params.direction === "press" ? spec.pressHarmonyFreq : spec.drawHarmonyFreq;
    const absP = Math.min(1, Math.abs(params.pressure));

    // Tight 4ms brass valve transition avoids pitch-slide smear across columns
    this.oscPrimary?.frequency.setTargetAtTime(freq, now, 0.004);
    this.oscMusette?.frequency.setTargetAtTime(
      freq * Math.pow(2, 4.5 / 1200),
      now,
      0.004
    );
    this.oscHarmony?.frequency.setTargetAtTime(harmFreq, now, 0.004);
    this.reedFilter?.frequency.setTargetAtTime(420 + absP * 2250, now, 0.04);
    this.bodyFormant?.gain.setTargetAtTime(1.5 + params.diaphragmShare * 5.2, now, 0.08);

    const isSilentRest = params.direction === "turnaround" || params.breathHold;
    const reedAmplitude = isSilentRest ? 0 : Math.pow(absP, 0.88) * 0.62;
    const gainTau = isSilentRest ? 0.018 : 0.035;

    this.reedGain?.gain.setTargetAtTime(reedAmplitude, now, gainTau);
    const harmonyAmp = params.richChord
      ? reedAmplitude * (0.18 + params.diaphragmShare * 0.22)
      : 0;
    this.harmonyGain?.gain.setTargetAtTime(harmonyAmp, now, isSilentRest ? 0.018 : 0.045);
    this.windGain?.gain.setTargetAtTime(
      isSilentRest ? 0 : absP * 0.035,
      now,
      isSilentRest ? 0.018 : 0.04
    );

    const droneAmp = params.droneActive ? Math.max(0.05, reedAmplitude * 0.36) : 0;
    this.droneGain?.gain.setTargetAtTime(droneAmp, now, 0.06);
  }

  public silence(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.reedGain?.gain.setTargetAtTime(0, now, 0.03);
    this.harmonyGain?.gain.setTargetAtTime(0, now, 0.03);
    this.droneGain?.gain.setTargetAtTime(0, now, 0.03);
    this.windGain?.gain.setTargetAtTime(0, now, 0.03);
  }

  public dispose(): void {
    try {
      this.oscPrimary?.stop();
      this.oscMusette?.stop();
      this.oscHarmony?.stop();
      this.oscDroneRoot?.stop();
      this.oscDroneFifth?.stop();
      this.ctx?.close();
    } catch {
      // ignore teardown error
    }
    this.ctx = null;
  }
}
