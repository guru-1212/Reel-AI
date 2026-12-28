/**
 * Builds the phone version of the app: a static site (no server) in out-mobile/.
 * The Android app (android/) packs this folder; GitHub Actions copies it into the APK's assets.
 *
 *   npm run build:mobile
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { copyFileSync, existsSync, rmSync } from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);
rmSync("out-mobile", { recursive: true, force: true });
// The engine that runs the app's own voices. The voices themselves come from tools/voices/pack.py.
const engine = path.dirname(require.resolve("onnxruntime-web"));
copyFileSync(path.join(engine, "ort.wasm.bundle.min.mjs"), "public/voice/ort.js");
copyFileSync(path.join(engine, "ort-wasm-simd-threaded.wasm"), "public/voice/ort.wasm");
const nextBin = require.resolve("next/dist/bin/next");
const r = spawnSync(process.execPath, [nextBin, "build"], {
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_LOCAL_MODE: "1", NEXT_TELEMETRY_DISABLED: "1" },
});
if (r.status !== 0) process.exit(r.status ?? 1);
for (const need of ["index.html", "models/people", "models/moves", "voice/ort.wasm", "voice/voices.bin", "voice/vector_estimator.onnx", "voice/vocoder.onnx", "voice/text_encoder.onnx", "voice/duration_predictor.onnx", "voice/letters.json"]) {
  if (!existsSync(`out-mobile/${need}`)) {
    console.error(`build:mobile: out-mobile/${need} is missing${need.startsWith("voice/") ? ". Run: python tools/voices/pack.py public/voice" : ""}`);
    process.exit(1);
  }
}
console.log("Phone build ready in out-mobile/");
