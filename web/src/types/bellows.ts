import type { BellowsDirection } from "../audio/concertina-synth";

export interface SilhouettePoint {
  x: number;
  y: number;
}

export interface CameraInfo {
  id: string;
  name: string;
  facing: string;
  lensType: string;
}

export interface CalibrationStatus {
  active: boolean;
  calibrated: boolean;
  remainingMs: number;
  neutralGaze: number;
  baselineEar: number | null;
  baselineMar: number | null;
  earBlinkThreshold: number;
  marThreshold: number;
  note?: string;
}

export interface BellowsSignalFrame {
  ts: number;
  t?: number;
  fps?: number;
  faceDetected: boolean;
  faceLostPaused?: boolean;
  landmarksFrozen?: boolean;
  bellowsPosition: number; // 0..1
  bellowsPressure: number; // -1..1
  bellowsDirection: BellowsDirection;
  diaphragmShare: number; // 0..1
  hasLowerTrace?: boolean;
  breathSteadiness: number; // 12..98
  breathRate: number | null;
  breathConfidence: number;
  breathHold: boolean;
  gazeScalar: number; // 0..1
  reedColumn: number; // 0..4
  mouthApertureRatio: number;
  mouthCouplerActive: boolean;
  ear: number | null;
  blinkPulse: boolean;
  blinkHold: boolean;
  talking: boolean;
  valveLockedBySpeech: boolean;
  pulseRate: number | null;
  pulseConfidence: number;
  pulseStable: boolean;
  silhouette?: SilhouettePoint[] | null;
  calibration?: CalibrationStatus;
}

export interface ReplayMetadata {
  source: string;
  kind: string;
  frameCount: number;
  durationSec: number;
}

export interface BridgeStatus {
  state: "idle" | "starting" | "running" | "stopping" | "error";
  fps?: number;
  cameras: CameraInfo[];
  apiKeyConfigured: boolean;
  sdkAvailable: boolean;
  enableCardio: boolean;
  invertPolarity: boolean;
  recording: boolean;
  recordedCount: number;
  validation: string;
  validationHint: string;
  error: string | null;
  errorCode: string | null;
  calibration?: CalibrationStatus;
}

export type BridgeEnvironment = "checking" | "local" | "hosted";
export type InputSourceMode = "gate" | "practice" | "duet" | "replay" | "webcam";
export type ControlMode = "zero-hand-etude" | "keys-plus-breath" | "gaze-lab";
