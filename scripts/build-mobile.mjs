/**
 * Builds the phone version of the app: a static site (no server) in out-mobile/.
 * The Android app (android/) packs this folder; GitHub Actions copies it into the APK's assets.
 *
 *   npm run build:mobile
 */
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, rmSync } from "node:fs";

const require = createRequire(import.meta.url);
rmSync("out-mobile", { recursive: true, force: true });
const nextBin = require.resolve("next/dist/bin/next");
const r = spawnSync(process.execPath, [nextBin, "build"], {
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_LOCAL_MODE: "1", NEXT_TELEMETRY_DISABLED: "1" },
});
if (r.status !== 0) process.exit(r.status ?? 1);
for (const need of ["index.html", "models/people", "models/moves"]) {
  if (!existsSync(`out-mobile/${need}`)) {
    console.error(`build:mobile: out-mobile/${need} is missing`);
    process.exit(1);
  }
}
console.log("Phone build ready in out-mobile/");
