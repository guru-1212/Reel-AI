import { describe, expect, it } from "vitest";
import { buildOf, newestRelease, updateFor } from "@/lib/client/app-update";

const rel = (n: number, apk = true) => ({
  tag_name: `android-v1.0.${n}`,
  html_url: `https://github.com/guru-1212/Reel-AI/releases/tag/android-v1.0.${n}`,
  assets: apk ? [{ name: `ReelStory-1.0.${n}.apk`, browser_download_url: `https://github.com/guru-1212/Reel-AI/releases/download/android-v1.0.${n}/ReelStory-1.0.${n}.apk` }] : [],
});

describe("app updates", () => {
  it("reads build numbers", () => {
    expect(buildOf("1.0.18")).toBe(18);
    expect(buildOf("dev")).toBeNull();
    expect(buildOf("2.1.0")).toBeNull();
  });

  it("finds the newest Android release and its APK", () => {
    const u = newestRelease([rel(17), rel(20), { tag_name: "v3.0.0" }, rel(19), { ...rel(25), draft: true }]);
    expect(u).toMatchObject({ version: "1.0.20", build: 20 });
    expect(u?.url).toMatch(/ReelStory-1\.0\.20\.apk$/);
  });

  it("falls back to the release page when there is no APK", () => {
    expect(newestRelease([rel(21, false)])?.url).toMatch(/releases\/tag\/android-v1\.0\.21$/);
    expect(newestRelease({ message: "rate limited" })).toBeNull();
  });

  it("only offers newer builds, never in dev", () => {
    const n = newestRelease([rel(20)]);
    expect(updateFor("1.0.18", n)?.version).toBe("1.0.20");
    expect(updateFor("1.0.20", n)).toBeNull();
    expect(updateFor("1.0.22", n)).toBeNull();
    expect(updateFor("dev", n)).toBeNull();
  });
});

