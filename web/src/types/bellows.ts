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

export interface BellowsSignalFrame {
  ts: number;
  t?: number;
  fps?: number;
  faceDetected: boolean;
  bellowsPosition: number; // 0..1
  bellowsPressure: number; // -1..1
  bellowsDirection: BellowsDirection;
  diaphragmShare: number; // 0..1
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
}

export interface BridgeStatus {
  state: "idle" | "starting" | "running" | "stopping" | "error";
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
}

export type InputSourceMode = "gate" | "practice" | "replay" | "webcam";
export type ControlMode = "hands-free" | "keys-plus-breath";
