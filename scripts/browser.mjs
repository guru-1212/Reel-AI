/**
 * Opens the app's code in an installed Edge or Chrome for tests. Pages come straight from disk
 * (request interception), at the same address the Android app uses: no web server, no network.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

export const HOST = "https://appassets.androidplatform.net";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".glb": "model/gltf-binary", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".txt": "text/plain", ".md": "text/plain", ".wasm": "application/wasm", ".ico": "image/x-icon" };

export async function openBrowser(folders, { viewport, mobile = false, headless = true } = {}) {
  const exe = [process.env.BROWSER_PATH, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => p && existsSync(p));
  if (!exe) throw new Error("No Edge or Chrome found. Set BROWSER_PATH.");
  const gpu = process.platform === "win32" ? ["--use-angle=d3d11"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
  const browser = await chromium.launch({ executablePath: exe, headless, args: [...gpu, "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
  const context = await browser.newContext({ viewport: viewport ?? { width: 1000, height: 800 }, hasTouch: mobile, isMobile: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== HOST) return route.abort();
    const p = decodeURIComponent(url.pathname);
    for (const dir of folders) {
      for (const c of [p, `${p}.html`, path.posix.join(p, "index.html")]) {
        const f = path.join(dir, c);
        if (existsSync(f) && statSync(f).isFile()) return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] ?? "application/octet-stream", body: readFileSync(f) });
      }
    }
    return route.fulfill({ status: 404, body: "" });
  });
  return { browser, context };
}

/** Print what goes wrong in a page. */
export function listen(page, name = "page") {
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && !/GPU stall|willReadFrequently|404/.test(m.text()) && console.log(`[${name}] ${m.type()}: ${m.text().slice(0, 400)}`));
  page.on("pageerror", (e) => console.log(`[${name}] ERROR: ${e.stack?.slice(0, 700) ?? e.message}`));
}
