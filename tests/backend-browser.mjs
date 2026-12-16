import { chromium } from "../web/node_modules/playwright/index.mjs";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
const root = fileURLToPath(new URL("../", import.meta.url)),
  fixture = path.join(root, "test-output/backend-browser"),
  base = "http://127.0.0.1:4395";
await mkdir(path.join(fixture, "secrets"), { recursive: true });
await writeFile(
  path.join(fixture, "secrets/backend.json"),
  JSON.stringify({
    siteUrl: base,
    enabled: true,
    geminiKey: "fixture-not-a-real-api-key",
    sessionSecret: "fixture-private-session-secret-at-least-32-characters",
    dailyLimit: 10,
  }),
);
const sharp = createRequire(new URL("../web/package.json", import.meta.url))(
    "sharp",
  ),
  image = await sharp({
    create: { width: 100, height: 80, channels: 3, background: "#aabb99" },
  })
    .jpeg()
    .toBuffer();
const mock = path.join(fixture, "mock.mjs"),
  counter = path.join(fixture, "provider-count");
await writeFile(counter, "0");
await writeFile(
  mock,
  `import fs from 'node:fs';globalThis.fetch=async(url)=>{if(!String(url).startsWith('https://generativelanguage.googleapis.com/'))throw Error('Unexpected outbound request');const file=${JSON.stringify(counter)};fs.writeFileSync(file,String(Number(fs.readFileSync(file,'utf8'))+1));return new Response(JSON.stringify({candidates:[{content:{parts:[{inlineData:{data:${JSON.stringify(image.toString("base64"))},mimeType:'image/jpeg'}}]}}]}));};await import(${JSON.stringify(pathToFileURL(path.join(root, "deploy/static-server.mjs")).href)});`,
);
const server = spawn(process.execPath, [mock], {
  env: {
    ...process.env,
    GENARCH_ROOT: fixture,
    DIST_DIR: path.join(root, "web/dist"),
    PORT: "4395",
    GENARCH_INSECURE_LOCAL: "1",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let browser;
try {
  await new Promise((resolve, reject) => {
    server.stdout.once("data", resolve);
    server.once("error", reject);
  });
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
      serviceWorkers: "block",
      viewport: { width: 1280, height: 950 },
    }),
    p = await context.newPage();
  await p.goto(base);
  await p.getByTestId("composite").waitFor();
  await p
    .getByRole("button", { name: "Create AI design", exact: true })
    .click();
  const dialog = p.getByRole("dialog", { name: "Create a room design" });
  await dialog
    .getByLabel("What would you change?")
    .fill("Keep the windows and add natural colours.");
  assert.equal(
    await dialog
      .getByRole("button", { name: "Generate room design", exact: true })
      .isEnabled(),
    false,
  );
  await dialog.getByRole("checkbox").check();
  await dialog
    .getByRole("button", { name: "Generate room design", exact: true })
    .click();
  await dialog
    .getByAltText("AI-generated room design")
    .waitFor({ timeout: 15000 });
  assert.equal(
    await dialog
      .getByAltText("AI-generated room design")
      .evaluate((e) => e.naturalWidth),
    100,
  );
  await p.reload();
  await p.getByTestId("composite").waitFor();
  await p
    .getByRole("button", { name: "Create AI design", exact: true })
    .click();
  await p.getByAltText("AI-generated room design").waitFor();
  assert.equal(await readFile(counter, "utf8"), "1");
  console.log(
    "Browser generation flow passed: consent, real canvas upload, mock Gemini job, private result rendering, and result recovery after reload without a second provider call. No paid API used.",
  );
} finally {
  await browser?.close();
  server.kill();
}
