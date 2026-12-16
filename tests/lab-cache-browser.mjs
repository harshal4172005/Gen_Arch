import { passwordHash } from "../deploy/backend.mjs";
// Reproduce an old cached navigation exposing the lab, then verify security migration.
import { chromium } from "../web/node_modules/playwright/index.mjs";
import { spawn } from "node:child_process";
import { mkdir, cp, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
const root = fileURLToPath(new URL("../", import.meta.url)),
  fixture = path.join(root, "test-output/lab-cache"),
  dist = path.join(fixture, "dist"),
  base = "http://127.0.0.1:4394";
await mkdir(fixture, { recursive: true });
await cp(path.join(root, "web/dist"), dist, { recursive: true });
const currentIndex = await readFile(path.join(dist, "index.html"), "utf8"),
  currentWorker = await readFile(path.join(dist, "sw.js"), "utf8");
await writeFile(
  path.join(dist, "index.html"),
  '<html><head><title>Old GenArch</title></head><body><a href="/development">Development lab</a><script src="/old.js"></script></body></html>',
);
await writeFile(
  path.join(dist, "old.js"),
  "navigator.serviceWorker.register('/sw.js');",
);
await writeFile(
  path.join(dist, "sw.js"),
  "self.addEventListener('install',e=>e.waitUntil(caches.open('genarch-app-2-old-test').then(c=>c.add('/')).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.open('genarch-gate-v1').then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(caches.open('genarch-app-2-old-test').then(c=>c.match('/')));});",
);
await mkdir(path.join(fixture, "secrets"), { recursive: true });
await writeFile(
  path.join(fixture, "secrets/backend.json"),
  JSON.stringify({
    siteUrl: base,
    sessionSecret: "fixture-lab-session-secret-for-regression-only",
    labPasswordHash: passwordHash("fixture-pass"),
  }),
);
const server = spawn(
  process.execPath,
  [path.join(root, "deploy/static-server.mjs")],
  {
    env: {
      ...process.env,
      DIST_DIR: dist,
      GENARCH_ROOT: fixture,
      PORT: "4394",
      GENARCH_INSECURE_LOCAL: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let browser;
try {
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("error", reject);
  });
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const ctx = await browser.newContext(),
    p = await ctx.newPage();
  await p.goto(base);
  await p.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  assert.equal(
    await p.getByRole("link", { name: "Development lab", exact: true }).count(),
    1,
  );
  await writeFile(path.join(dist, "index.html"), currentIndex);
  await writeFile(path.join(dist, "sw.js"), currentWorker);
  await p.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    await r.update();
  });
  await p.getByTestId("customer-home").waitFor({ timeout: 45000 });
  assert.equal(
    await p.getByRole("link", { name: /Development lab/ }).count(),
    0,
  );
  await p.goto(base + "/development");
  await p
    .getByRole("heading", { name: "Private development lab", exact: true })
    .waitFor();
  assert.equal(
    await p.getByLabel("Password", { exact: true }).isVisible(),
    true,
  );
  await p.getByLabel("Password", { exact: true }).fill("fixture-pass");
  await p.getByRole("button", { name: "Unlock lab", exact: true }).click();
  await p.getByRole("heading", { name: "The next perspective." }).waitFor();
  const other = await ctx.newPage();
  await other.goto(base + "/development");
  await other.getByRole("heading", { name: "The next perspective." }).waitFor();
  await p.bringToFront();
  await p.getByRole("button", { name: "Lock lab", exact: true }).click();
  await p.getByTestId("customer-home").waitFor();
  await other.bringToFront();
  await other
    .getByRole("heading", { name: "Private development lab", exact: true })
    .waitFor();
  await p.bringToFront();
  await p.goBack();
  await p
    .getByRole("heading", { name: "Private development lab", exact: true })
    .waitFor();
  console.log(
    "Stale-cache regression and session locking passed: old visible lab link is replaced automatically, and cached navigation cannot bypass the server password page.",
  );
} finally {
  await browser?.close();
  server.kill();
}
