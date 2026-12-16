import { passwordHash } from "../deploy/backend.mjs";
// Isolated software acceptance tests. Uses synthetic camera frames, never the user's camera.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { chromium } from "../web/node_modules/playwright/index.mjs";
const root = fileURLToPath(new URL("../", import.meta.url)),
  out =
    process.env.GENARCH_TEST_OUTPUT ||
    path.join(root, "test-output", "redesign");
await mkdir(out, { recursive: true });
const video = path.join(out, "synthetic-camera.y4m"),
  width = 320,
  height = 240,
  y = Buffer.alloc(width * height),
  uv = Buffer.alloc((width * height) / 2, 128);
for (let row = 0; row < height; row++)
  for (let col = 0; col < width; col++)
    y[row * width + col] =
      (Math.floor(row / 20) + Math.floor(col / 20)) % 2 ? 185 : 65;
const frame = Buffer.concat([Buffer.from("FRAME\n"), y, uv]);
await writeFile(
  video,
  Buffer.concat([
    Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`),
    ...Array.from({ length: 30 }, () => frame),
  ]),
);
const publicBase = process.env.GENARCH_TEST_BASE;
const fixtureRoot = path.join(out, "fixture-server");
await mkdir(path.join(fixtureRoot, "secrets"), { recursive: true });
const labPassword =
  process.env.GENARCH_TEST_LAB_PASSWORD || "fixture-lab-password";
await writeFile(
  path.join(fixtureRoot, "secrets/backend.json"),
  JSON.stringify({
    siteUrl: "http://127.0.0.1:4398",
    sessionSecret: "fixture-session-secret-not-for-production",
    labPasswordHash: passwordHash(labPassword),
  }),
);
async function unlock(ctx) {
  const r = await ctx.request.post(base + "/lab/unlock", {
    form: { password: labPassword },
    headers: { Origin: base },
  });
  if (r.status() !== 200) throw Error("Test lab login failed");
}
const base = publicBase || "http://127.0.0.1:4398";
const server = publicBase
  ? null
  : spawn(process.execPath, [path.join(root, "deploy/static-server.mjs")], {
      env: {
        ...process.env,
        DIST_DIR: path.join(root, "web", "dist"),
        GENARCH_ROOT: fixtureRoot,
        GENARCH_INSECURE_LOCAL: "1",
        PORT: "4398",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
let browser;
const errors = [];
let assertions = 0;
const check = (value, message) => {
  assert.ok(value, message);
  assertions++;
};
const wait = async (locator) =>
  locator.waitFor({ state: "visible", timeout: 12000 });
try {
  if (server)
    await new Promise((resolve, reject) => {
      server.stdout.once("data", resolve);
      server.once("error", reject);
      setTimeout(
        () => reject(Error("Test server startup timed out")),
        8000,
      ).unref();
    });
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${video}`,
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    serviceWorkers: "block",
    permissions: ["camera"],
    acceptDownloads: true,
  });
  await unlock(context);
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const mutations = [];
  page.on("request", (r) => {
    if (r.method() !== "GET") mutations.push(r.url());
  });
  await page.goto(base + "/redesign");
  const shareImage = await page
    .locator('meta[property="og:image"]')
    .getAttribute("content");
  check(
    /^https?:\/\//.test(shareImage) && !shareImage.includes("%"),
    "Share preview has a real absolute image URL",
  );
  await wait(page.getByRole("button", { name: "Open guided camera" }));
  await page.getByRole("button", { name: /Or explore a sample room/ }).click();
  await wait(page.getByAltText(/^Original room reference/));
  await page.screenshot({
    path: path.join(out, "desktop-initial.png"),
    fullPage: true,
  });
  check(
    await page
      .getByAltText(/^Original room reference/)
      .getAttribute("src")
      .then((s) => s.startsWith("data:image/jpeg")),
    "Sample is processed into a local image",
  );
  await page
    .getByLabel("Project name", { exact: true })
    .fill("Living room refresh");
  await page.getByRole("button", { name: "Mark an area", exact: true }).click();
  const bounds = await page.locator(".r-photo-frame").boundingBox();
  check(bounds?.width > 100, "Photo has a usable drawing surface");
  await page.mouse.move(
    bounds.x + bounds.width * 0.15,
    bounds.y + bounds.height * 0.3,
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds.x + bounds.width * 0.55,
    bounds.y + bounds.height * 0.75,
    { steps: 6 },
  );
  await page.mouse.up();
  check(
    (await page.locator(".r-zone-list>span").count()) === 1,
    "Marked area is saved",
  );
  await page
    .getByRole("button", { name: "Finish marking", exact: true })
    .click();
  await page
    .locator(".r-panel-tabs")
    .getByRole("button", { name: "Room brief", exact: true })
    .click();
  await page
    .getByLabel("Design direction", { exact: true })
    .selectOption("Soft minimal");
  await page
    .getByLabel("What should stay?")
    .fill("Keep windows, doors and my sofa");
  await page
    .getByLabel("What would you like to change?")
    .fill("Add warm lamps and natural colours");
  await page.getByRole("button", { name: /Continue in chat/ }).click();
  await page
    .getByLabel("Describe your room redesign")
    .fill("Keep my sofa and make the room feel calm, with warm lamps.");
  await page
    .getByRole("button", { name: "Prepare design request", exact: true })
    .click();
  await wait(
    page.getByText(/Your design brief is ready with 1 reference photo/),
  );
  await page.getByRole("button", { name: /Review design request/ }).click();
  await wait(
    page.getByRole("button", {
      name: "Export request with photos",
      exact: true,
    }),
  );
  const requestDownload = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export request with photos", exact: true })
    .click();
  const requestFile = await requestDownload;
  await requestFile.saveAs(path.join(out, "request.json"));
  const payload = JSON.parse(
    await readFile(path.join(out, "request.json"), "utf8"),
  );
  check(
    payload.images.length === 1 && payload.regions.length === 1,
    "Export contains photo and marked region",
  );
  check(
    payload.instructions.style === "Soft minimal",
    "Brief settings are attached to the request",
  );
  check(
    payload.status === "awaiting-provider",
    "Unconfigured generation is reported honestly",
  );
  check(
    Math.abs(payload.regions[0].x - 0.15) < 0.02,
    "Region coordinates are normalized to the actual image",
  );
  await page.getByText("Saved on this device", { exact: true }).waitFor();
  await page.reload();
  await wait(page.getByAltText(/^Original room reference/));
  check(
    (await page.getByLabel("Project name", { exact: true }).inputValue()) ===
      "Living room refresh",
    "Project reload restores persisted data",
  );
  await page.getByRole("button", { name: "Add a view", exact: true }).click();
  await wait(page.getByText("● CAMERA ON", { exact: true }));
  await page
    .getByRole("button", { name: "Auto capture off", exact: true })
    .click();
  await wait(
    page.getByText("1 of 3 suggested views · Hold still to capture", {
      exact: true,
    }),
  );
  check(
    (await page.locator(".r-capture-thumbs img").count()) === 1,
    "Auto capture accepts a stable clear synthetic frame",
  );
  const track = await page
    .locator("video")
    .evaluateHandle((v) => v.srcObject.getVideoTracks()[0]);
  await page
    .getByRole("button", { name: "Review photos", exact: false })
    .click();
  check(
    (await track.evaluate((t) => t.readyState)) === "ended",
    "Camera stops when entering review",
  );
  await page.getByRole("button", { name: "Use 1 photo", exact: false }).click();
  await wait(page.getByRole("button", { name: /View photo 2:/ }));
  check(
    (await page.locator(".r-photo-tray img").count()) === 2,
    "Reviewed camera photo joins the project",
  );
  check(
    mutations.length === 0,
    "No photos or prompts are uploaded to the server",
  );
  await page.screenshot({
    path: path.join(out, "desktop-1440.png"),
    fullPage: true,
  });
  const projectDownload = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export project", exact: false })
    .click();
  await (
    await projectDownload
  ).saveAs(path.join(out, "project.genarch-room.json"));
  await page
    .getByRole("button", { name: "Saved projects", exact: false })
    .click();
  await page
    .getByRole("button", { name: "Import project JSON", exact: true })
    .click();
  // Cancelling the native picker is avoided by setting this owned test input directly.
  await page
    .locator('input[type=file][accept="application/json,.json"]')
    .setInputFiles(path.join(out, "project.genarch-room.json"));
  await wait(page.getByLabel("Project name", { exact: true }));
  await page.waitForFunction(() =>
    document
      .querySelector('input[aria-label="Project name"]')
      .value.includes("(imported)"),
  );
  check(
    (await page.locator(".r-photo-tray img").count()) === 2,
    "Portable project import restores the room photos",
  );
  await context.close();
  for (const [label, width, height] of [
    ["phone", 390, 844],
    ["small-phone", 360, 780],
    ["tablet", 820, 1180],
    ["tablet-landscape", 1180, 820],
  ]) {
    const ctx = await browser.newContext({
      viewport: { width, height },
      serviceWorkers: "block",
      acceptDownloads: true,
    });
    await unlock(ctx);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(base + "/redesign");
    await wait(
      p.getByRole("button", { name: "Open guided camera", exact: true }),
    );
    check(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      label + " has no horizontal overflow",
    );
    await p.screenshot({
      path: path.join(out, label + "-welcome.png"),
      fullPage: true,
    });
    await p.getByRole("button", { name: /Or explore a sample room/ }).click();
    await wait(p.getByAltText(/^Original room reference/));
    if (width <= 760) {
      await p
        .locator(".r-mobile-nav")
        .getByRole("button", { name: "Room brief", exact: true })
        .click();
      check(
        await p.getByLabel("Design direction", { exact: true }).isVisible(),
        label + " brief is reachable through mobile navigation",
      );
      await p
        .locator(".r-mobile-nav")
        .getByRole("button", { name: "Design chat", exact: true })
        .click();
    }
    await p
      .getByLabel("Describe your room redesign")
      .fill("A calm room with warm lighting");
    await p
      .getByRole("button", { name: "Prepare design request", exact: true })
      .click();
    await wait(p.getByText(/Your design brief is ready/));
    check(
      await p.getByLabel("Describe your room redesign").isVisible(),
      label + " chat stays usable",
    );
    await p.screenshot({
      path: path.join(out, label + "-chat.png"),
      fullPage: true,
    });
    await ctx.close();
  }
  check(
    errors.length === 0,
    "No application runtime errors: " + errors.join("; "),
  );
  console.log(
    `Photo studio browser: ${assertions} assertions passed across desktop, phone and tablet, including synthetic camera capture, local persistence, import/export and no upload traffic. Screenshots: ${out}`,
  );
} catch (error) {
  const page = browser?.contexts().at(-1)?.pages()[0];
  if (page) {
    await page
      .screenshot({ path: path.join(out, "failure.png"), fullPage: true })
      .catch(() => {});
    await writeFile(path.join(out, "failure.html"), await page.content()).catch(
      () => {},
    );
  }
  throw error;
} finally {
  await browser?.close();
  server?.kill();
}
