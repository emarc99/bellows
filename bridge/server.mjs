import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import {
  SmartSpectraSDK,
  CameraSelection,
  MetricType,
  SmartSpectraErrorCode,
  ValidationCode,
  ProcessingStatus,
} from "@smartspectra/node-sdk";

const BASE_METRICS = [
  MetricType.FACE_LANDMARKS,
  MetricType.BLINKING,
  MetricType.CHEST_BREATHING,
  MetricType.ABDOMEN_BREATHING,
  MetricType.BREATHING_RATE,
];

const VALIDATION_FALLBACK_HINTS = {
  kNoFaceFound:
    "No face detected — check camera privacy shutter, sit ~50 cm back with face & upper chest lit.",
  kChestNotVisible: "Tilt screen slightly down so your upper chest is in frame.",
  kTooDark: "Room is too dim — add front lighting on face and chest.",
  kFaceTooClose: "Move back slightly so face and shoulders fit in frame.",
  kFaceTooFar: "Move closer to the camera.",
  kFaceNotCentered: "Center your face and shoulders in the frame.",
  kCameraTuning: "Camera auto-exposure tuning — hold still for a moment.",
  kFrameRateTooLow: "Camera FPS low — plug laptop in or close heavy apps.",
};
import { decodeMetrics } from "@smartspectra/node-sdk/messages";
import { BellowsProcessor } from "./bellows-processor.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "web", "dist");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".wav": "audio/wav",
  ".ico": "image/x-icon",
};

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseArgs(argv) {
  const opts = {
    port: Number(process.env.PORT) || 4299,
    noCamera: false,
    file: null,
    record: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--port" && argv[i + 1]) {
      const p = Number(argv[++i]);
      if (Number.isInteger(p) && p > 0 && p < 65536) opts.port = p;
    } else if (a === "--no-camera") {
      opts.noCamera = true;
    } else if (a === "--file" && argv[i + 1]) {
      opts.file = argv[++i];
    } else if (a === "--record" && argv[i + 1]) {
      opts.record = argv[++i];
    }
  }
  return opts;
}

function makeReverseMap(enumObj) {
  const rev = new Map();
  for (const [k, v] of Object.entries(enumObj || {})) {
    if (typeof v === "number" && !rev.has(v)) rev.set(v, k);
  }
  return rev;
}

const VALIDATION_NAMES = makeReverseMap(ValidationCode);
const ERROR_NAMES = makeReverseMap(SmartSpectraErrorCode);
const STATUS_NAMES = makeReverseMap(ProcessingStatus);

function getApiKey() {
  const raw = (
    process.env.SMARTSPECTRA_API_KEY ||
    process.env.PRESAGE_API_KEY ||
    process.env.PRESAGE_SMARTSPECTRA_API_KEY ||
    ""
  ).trim();
  if (!raw || raw === "your_presage_api_key_here") return "";
  return raw;
}

function listCamerasSafe() {
  try {
    return SmartSpectraSDK.availableCameras().map((c) => ({
      id: c.id,
      name: c.name,
      facing: c.facing,
      lensType: c.lensType,
    }));
  } catch {
    return [];
  }
}

function resolveStaticFile(reqUrl) {
  const cleanPath = (reqUrl || "/").split("?")[0];
  const rel = cleanPath === "/" ? "index.html" : cleanPath.replace(/^\/+/, "");
  const full = path.resolve(DIST_DIR, rel);
  if (!full.startsWith(DIST_DIR)) return null;
  if (fs.existsSync(full) && fs.statSync(full).isFile()) return full;
  if (!path.extname(rel)) {
    const fallback = path.join(DIST_DIR, "index.html");
    if (fs.existsSync(fallback)) return fallback;
  }
  return null;
}

async function main() {
  loadEnvFile(path.join(ROOT_DIR, ".env"));
  const opts = parseArgs(process.argv.slice(2));
  const processor = new BellowsProcessor({ mirrorX: true });

  let sdk = null;
  let activeState = "idle";
  let latestValidation = "unknown";
  let latestHint = "";
  let lastError = null;
  let lastErrorCode = null;
  let retryCount = 0;
  let activeSourceConfig = null;
  let activeEnableCardio = false;
  let disconnectTimer = null;

  let opQueue = Promise.resolve();
  function enqueueOp(fn) {
    const run = opQueue.then(fn, fn);
    opQueue = run.catch(() => {});
    return run;
  }

  let recordStream = null;
  let recordPath = null;
  let recordStartedAt = 0;
  let recordedCount = 0;

  function startRecording(targetFile) {
    if (recordStream) return recordPath;
    const recDir = path.join(ROOT_DIR, "recordings");
    const safeName = targetFile
      ? path.basename(String(targetFile)).replace(/[^a-zA-Z0-9._-]/g, "_")
      : `bellows-${new Date().toISOString().replace(/[:.]/g, "-")}.jsonl`;
    const resolved =
      opts.record && !targetFile
        ? path.resolve(opts.record)
        : path.join(recDir, safeName.endsWith(".jsonl") ? safeName : `${safeName}.jsonl`);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    recordStream = fs.createWriteStream(resolved, { flags: "a" });
    recordPath = resolved;
    recordStartedAt = Date.now();
    recordedCount = 0;
    return recordPath;
  }

  async function stopRecording() {
    if (!recordStream) return { path: null, count: 0 };
    const stream = recordStream;
    const outPath = recordPath;
    const count = recordedCount;
    recordStream = null;
    recordPath = null;
    recordStartedAt = 0;
    recordedCount = 0;
    await new Promise((resolve) => stream.end(resolve));
    return { path: outPath, count };
  }

  if (opts.record) {
    startRecording();
  }

  let packetsInWindow = 0;
  let currentFps = 0;
  let prevBroadcastFps = 0;
  const fpsTimer = setInterval(() => {
    currentFps = packetsInWindow;
    packetsInWindow = 0;
    const calChanged = processor.tickCalibration(Date.now());
    const fpsDroppedToZero = activeState === "running" && currentFps === 0 && prevBroadcastFps !== 0;
    const fpsChangedWhileIdle = activeState === "running" && currentFps !== prevBroadcastFps;
    if (calChanged || processor.calibratingUntilMs !== null || fpsDroppedToZero || fpsChangedWhileIdle) {
      const cal = processor.getCalibration();
      prevCalActive = cal.active;
      prevCalibrated = cal.calibrated;
      prevBroadcastFps = currentFps;
      broadcast(buildStatusPayload());
    }
  }, 1000);

  const clients = new Set();
  let cachedCameras = listCamerasSafe();
  let lastCameraRefreshMs = Date.now();

  function refreshCameras(force = false) {
    const now = Date.now();
    if (force || now - lastCameraRefreshMs > 10000) {
      cachedCameras = listCamerasSafe();
      lastCameraRefreshMs = now;
    }
    return cachedCameras;
  }

  function broadcast(payload) {
    const encoded = JSON.stringify(payload);
    for (const ws of clients) {
      if (ws.readyState === 1) {
        ws.send(encoded);
      }
    }
  }

  function buildStatusPayload() {
    return {
      type: "status",
      state: activeState,
      fps: currentFps,
      cameras: cachedCameras,
      apiKeyConfigured: Boolean(getApiKey()),
      sdkAvailable: !opts.noCamera,
      enableCardio: activeEnableCardio,
      invertPolarity: processor.invertPolarity,
      recording: Boolean(recordStream),
      recordedCount,
      validation: latestValidation,
      validationHint: latestHint,
      error: lastError,
      errorCode: lastErrorCode,
      calibration: processor.getCalibration(),
    };
  }

  let prevCalActive = false;
  let prevCalibrated = false;

  async function _stopCaptureInner(reason = "stopped") {
    if (!sdk) {
      activeState = "idle";
      activeSourceConfig = null;
      activeEnableCardio = false;
      broadcast(buildStatusPayload());
      return;
    }
    const current = sdk;
    sdk = null;
    activeSourceConfig = null;
    activeEnableCardio = false;
    activeState = "stopping";
    broadcast(buildStatusPayload());
    try {
      await current.stopAsync();
      if (typeof current.destroy === "function") {
        await current.destroy();
      }
    } catch (err) {
      console.error(`[bellows] stopCapture (${reason}) warning:`, err?.message || err);
    }
    activeState = "idle";
    latestValidation = "unknown";
    latestHint = "";
    processor.reset();
    broadcast(buildStatusPayload());
  }

  function stopCapture(reason = "stopped") {
    return enqueueOp(() => _stopCaptureInner(reason));
  }

  async function _startCaptureInner(config = {}) {
    if (typeof config.invertPolarity === "boolean") {
      processor.setInvertPolarity(config.invertPolarity);
    }

    if (opts.noCamera) {
      lastError = "Bridge started with --no-camera (Practice & Replay available).";
      lastErrorCode = "kInputUnavailable";
      activeState = "error";
      broadcast(buildStatusPayload());
      return;
    }

    const apiKey = getApiKey();
    if (!apiKey) {
      lastError = "SMARTSPECTRA_API_KEY is missing in .env";
      lastErrorCode = "kAuthenticationFailed";
      activeState = "error";
      broadcast(buildStatusPayload());
      return;
    }

    const nextConfig = {
      cameraId: config.cameraId || null,
      filePath: config.filePath || opts.file || null,
      enableCardio: Boolean(config.enableCardio),
    };

    const isWarm = sdk && (activeState === "starting" || activeState === "running");
    const sameConfig =
      activeSourceConfig &&
      activeSourceConfig.cameraId === nextConfig.cameraId &&
      activeSourceConfig.filePath === nextConfig.filePath &&
      activeSourceConfig.enableCardio === nextConfig.enableCardio;
    if (isWarm && sameConfig) {
      broadcast(buildStatusPayload());
      return;
    }

    await _stopCaptureInner("restart");
    lastError = null;
    lastErrorCode = null;
    activeSourceConfig = nextConfig;
    activeEnableCardio = nextConfig.enableCardio;
    activeState = "starting";
    processor.reset();
    broadcast(buildStatusPayload());

    const requestedMetrics = nextConfig.enableCardio
      ? [...BASE_METRICS, MetricType.PULSE_RATE]
      : BASE_METRICS;

    const instance = new SmartSpectraSDK({
      apiKey,
      requestedMetrics,
      enableTelemetry: false,
    });
    sdk = instance;

    if (nextConfig.filePath) {
      instance.useFile(path.resolve(nextConfig.filePath), { interframeDelayMs: 33 });
    } else {
      const selection = nextConfig.cameraId
        ? CameraSelection.byId(nextConfig.cameraId)
        : CameraSelection.default;
      instance.useCamera(selection, { width: 960, height: 540, fps: 30 });
    }

    instance.on("processingStatus", (code) => {
      const name = STATUS_NAMES.get(code) || String(code);
      if (code === ProcessingStatus.kRunning) {
        activeState = "running";
        retryCount = 0;
      } else if (code === ProcessingStatus.kStarting) {
        activeState = "starting";
      } else if (
        code === ProcessingStatus.kIdle &&
        sdk === instance &&
        activeState === "running"
      ) {
        activeState = "idle";
      } else if (name === "kError") {
        activeState = "error";
      }
      broadcast(buildStatusPayload());
    });

    instance.on("validationStatus", (code, _ts, hint) => {
      const nextValidation = VALIDATION_NAMES.get(code) || String(code);
      const rawHint = (hint || "").trim();
      const nextHint =
        !rawHint || rawHint.toLowerCase() === "no face found."
          ? VALIDATION_FALLBACK_HINTS[nextValidation] || rawHint
          : rawHint;
      if (code === ValidationCode.kOk && sdk === instance && activeState === "starting") {
        activeState = "running";
      }
      if (nextValidation === latestValidation && nextHint === latestHint) {
        return;
      }
      latestValidation = nextValidation;
      latestHint = nextHint;
      broadcast(buildStatusPayload());
    });

    instance.on("error", async (code, message, retryable) => {
      const errName = ERROR_NAMES.get(code) || `code_${code}`;
      console.error(`[bellows] SDK error ${errName} (${code}) retryable=${retryable}: ${message}`);
      const transient =
        code === SmartSpectraErrorCode.kNetworkError ||
        code === SmartSpectraErrorCode.kProcessingFailed;
      if (transient && retryCount < 2 && clients.size > 0 && sdk === instance) {
        retryCount += 1;
        const recoverCfg = activeSourceConfig ? { ...activeSourceConfig } : {};
        await stopCapture("auto-recover");
        setTimeout(() => {
          if (clients.size > 0) startCapture(recoverCfg);
        }, 1200);
        return;
      }
      lastErrorCode = errName;
      lastError = message || errName;
      activeState = "error";
      await stopCapture("error");
    });

    instance.on("metrics", (buf) => {
      packetsInWindow += 1;
      let decoded;
      try {
        decoded = decodeMetrics(buf);
      } catch {
        return;
      }
      const nowMs = Date.now();
      const out = processor.process(decoded, nowMs);
      const signalMsg = {
        type: "signal",
        fps: currentFps,
        ...out,
      };
      if (recordStream) {
        const { silhouette: _omitSil, raw: rawTelemetry, ...compact } = out;
        recordStream.write(
          `${JSON.stringify({
            t: Number(((nowMs - recordStartedAt) / 1000).toFixed(3)),
            fps: currentFps,
            validation: latestValidation,
            ...compact,
            raw: {
              ...rawTelemetry,
              breathRate: decoded?.breathing?.rate?.at(-1)?.value ?? null,
              breathConfidence: decoded?.breathing?.rate?.at(-1)?.confidence ?? 0,
              pulseRate: decoded?.cardio?.pulseRate?.at(-1)?.value ?? null,
              pulseConfidence: decoded?.cardio?.pulseRate?.at(-1)?.confidence ?? 0,
              pulseStable: Boolean(decoded?.cardio?.pulseRate?.at(-1)?.stable),
              apnea: Boolean((decoded?.breathing?.apnea || []).some((a) => Boolean(a?.detected))),
            },
          })}\n`
        );
        recordedCount += 1;
      }
      const calActive = Boolean(out.calibration?.active);
      const calDone = Boolean(out.calibration?.calibrated);
      if (calActive !== prevCalActive || calDone !== prevCalibrated) {
        prevCalActive = calActive;
        prevCalibrated = calDone;
        broadcast(buildStatusPayload());
      }
      broadcast(signalMsg);
    });

    try {
      instance.start();
    } catch (err) {
      const codeNum = typeof err?.code === "number" ? err.code : null;
      lastErrorCode = codeNum !== null ? ERROR_NAMES.get(codeNum) || `code_${codeNum}` : "start_failed";
      lastError = err?.message || String(err);
      activeState = "error";
      activeSourceConfig = null;
      activeEnableCardio = false;
      sdk = null;
      console.error(`[bellows] instance.start() failed (${lastErrorCode}): ${lastError}`);
      broadcast(buildStatusPayload());
    }
  }

  function startCapture(config = {}) {
    return enqueueOp(() => _startCaptureInner(config));
  }

  const allowedOrigins = new Set(
    [opts.port, 5173].flatMap((p) => [`http://127.0.0.1:${p}`, `http://localhost:${p}`])
  );

  const server = http.createServer((req, res) => {
    const reqOrigin = req.headers.origin || "";
    if (allowedOrigins.has(reqOrigin)) {
      res.setHeader("Access-Control-Allow-Origin", reqOrigin);
      res.setHeader("Vary", "Origin");
    }

    if (req.url?.startsWith("/health")) {
      const cams = refreshCameras(false);
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      res.end(
        JSON.stringify({
          ok: true,
          sdkAvailable: !opts.noCamera,
          apiKeyConfigured: Boolean(getApiKey()),
          state: activeState,
          enableCardio: activeEnableCardio,
          recording: Boolean(recordStream),
          camerasCount: cams.length,
        })
      );
      return;
    }

    if (fs.existsSync(DIST_DIR)) {
      const filePath = resolveStaticFile(req.url);
      if (filePath) {
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }

    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(
      '<!doctype html><html><body style="font-family:sans-serif;padding:32px">' +
        "<h2>BELLOWS SmartSpectra Bridge Running</h2>" +
        "<p>Build web UI with <code>npm run build</code> or run Vite dev server.</p>" +
        "</body></html>"
    );
  });

  const wss = new WebSocketServer({
    server,
    verifyClient: ({ origin }) => Boolean(origin && allowedOrigins.has(origin)),
  });

  wss.on("connection", (ws) => {
    clients.add(ws);
    if (disconnectTimer) {
      clearTimeout(disconnectTimer);
      disconnectTimer = null;
    }
    ws.send(JSON.stringify(buildStatusPayload()));

    ws.on("message", async (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (msg?.type === "list_cameras") {
        refreshCameras(true);
        ws.send(JSON.stringify(buildStatusPayload()));
      } else if (msg?.type === "set_polarity") {
        processor.setInvertPolarity(Boolean(msg.invertPolarity));
        broadcast(buildStatusPayload());
      } else if (msg?.type === "calibrate_neutral") {
        processor.startCalibration(Date.now(), Number(msg.durationMs) || 3000);
        prevCalActive = true;
        broadcast(buildStatusPayload());
      } else if (msg?.type === "reset_calibration") {
        processor.resetCalibration();
        prevCalActive = false;
        prevCalibrated = false;
        broadcast(buildStatusPayload());
      } else if (msg?.type === "start") {
        if (msg.consent !== true) {
          ws.send(
            JSON.stringify({
              type: "error",
              code: "consent_required",
              error: "Explicit camera consent is required before starting live capture.",
            })
          );
          return;
        }
        retryCount = 0;
        await startCapture({
          cameraId: typeof msg.cameraId === "string" && msg.cameraId ? msg.cameraId : null,
          filePath: null,
          enableCardio: Boolean(msg.enableCardio),
          invertPolarity: msg.invertPolarity,
        });
      } else if (msg?.type === "stop") {
        await stopCapture("client_stop");
      }
    });

    ws.on("close", () => {
      clients.delete(ws);
      if (clients.size === 0 && sdk) {
        disconnectTimer = setTimeout(() => {
          if (clients.size === 0) stopCapture("clients_disconnected");
        }, 3000);
      }
    });
  });

  async function cleanExit() {
    clearInterval(fpsTimer);
    if (disconnectTimer) clearTimeout(disconnectTimer);
    await stopRecording();
    await stopCapture("shutdown");
    wss.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 1500).unref();
  }

  process.on("SIGINT", cleanExit);
  process.on("SIGTERM", cleanExit);

  server.listen(opts.port, "127.0.0.1", () => {
    console.log(`BELLOWS Bridge listening on http://127.0.0.1:${opts.port}`);
    console.log(
      `API key configured: ${Boolean(getApiKey())} | noCamera: ${opts.noCamera} | web/dist present: ${fs.existsSync(DIST_DIR)}`
    );
  });
}

main().catch((err) => {
  console.error("[bellows] Fatal error:", err?.stack || err);
  process.exit(1);
});
