import test from "node:test";
import assert from "node:assert/strict";
import { runFullEvaluation } from "./eval-bellows.mjs";

test("real webcam breath-holds stay >=90% silent on v2 vs heavy fake-DRAW leak on legacy OLS/AGC v1", () => {
  const res = runFullEvaluation();
  const h1 = res.hardwareBenchmark.hold1_173_178s;
  const h2 = res.hardwareBenchmark.hold2_395_401s;
  const active = res.hardwareBenchmark.activeBreathing_180_190s.stillnessGatedV2;

  assert.ok(h1.stillnessGatedV2.silentPct >= 90, `hold1 v2 silent=${h1.stillnessGatedV2.silentPct}%`);
  assert.ok(h2.stillnessGatedV2.silentPct >= 90, `hold2 v2 silent=${h2.stillnessGatedV2.silentPct}%`);
  assert.ok(
    h1.stillnessGatedV2.silentPct > h1.legacyOlsAgcV1.silentPct + 35,
    "v2 should reduce hold1 reed leak by >35 percentage points over legacy OLS/AGC"
  );
  assert.ok(
    h2.stillnessGatedV2.silentPct > h2.legacyOlsAgcV1.silentPct + 35,
    "v2 should reduce hold2 reed leak by >35 percentage points over legacy OLS/AGC"
  );
  assert.ok(active.maxPressure > 0.85 && active.minPressure < -0.85);
});

test("Harbor Watch Etude separates intentional directional phrasing from inverted-phase and blind-sine controls", () => {
  const { intentionalPhrasing, invertedPhaseControl, blind6BrpmSineControl } =
    runFullEvaluation().etudeNegativeControls;

  assert.ok(intentionalPhrasing.etudeScorePct >= 90);
  assert.equal(intentionalPhrasing.wrongReeds, 0);
  assert.ok(intentionalPhrasing.restSilencePct >= 95);

  assert.ok(invertedPhaseControl.etudeScorePct <= 30);
  assert.ok(invertedPhaseControl.wrongReeds > 200);

  assert.ok(blind6BrpmSineControl.restSilencePct <= 35);
  assert.ok(blind6BrpmSineControl.etudeScorePct < intentionalPhrasing.etudeScorePct - 35);
});

test("Zero-camera Recorded Breath Duet separates active 1-5 column fingering from hands-off baseline", () => {
  const { activeKeys1To5, handsOffFixedColumn3 } = runFullEvaluation().duetZeroCameraControls;
  assert.ok(activeKeys1To5.scorePct >= 95);
  assert.ok(handsOffFixedColumn3.scorePct <= 45);
  assert.ok(activeKeys1To5.scorePct - handsOffFixedColumn3.scorePct >= 50);
});
