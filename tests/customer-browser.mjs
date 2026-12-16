// Tests only this app, with synthetic camera frames and no live AI or identity service.
import { chromium } from "../web/node_modules/playwright/index.mjs";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
const root = fileURLToPath(new URL("../", import.meta.url)),
  out = path.join(root, "test-output/customer"),
  base = process.env.GENARCH_TEST_BASE || "http://127.0.0.1:4398";
await mkdir(out, { recursive: true });
const width = 320,
  height = 240,
  y = Buffer.alloc(width * height),
  uv = Buffer.alloc((width * height) / 2, 128);
for (let row = 0; row < height; row++)
  for (let col = 0; col < width; col++)
    y[row * width + col] =
      (Math.floor(row / 20) + Math.floor(col / 20)) % 2 ? 185 : 65;
const frame = Buffer.concat([Buffer.from("FRAME\n"), y, uv]),
  video = path.join(out, "camera.y4m");
await writeFile(
  video,
  Buffer.concat([
    Buffer.from(`YUV4MPEG2 W320 H240 F10:1 Ip A1:1 C420jpeg\n`),
    ...Array.from({ length: 30 }, () => frame),
  ]),
);
const server = process.env.GENARCH_TEST_BASE
  ? null
  : spawn(process.execPath, [path.join(root, "deploy/static-server.mjs")], {
      env: {
        ...process.env,
        DIST_DIR: path.join(root, "web/dist"),
        PORT: "4398",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
let browser;
try {
  if (server)
    await new Promise((resolve, reject) => {
      server.stdout.once("data", resolve);
      server.once("error", reject);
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
  for (const size of [390, 820, 1440]) {
    const ctx = await browser.newContext({
        viewport: { width: size, height: 950 },
        serviceWorkers: "block",
        reducedMotion: "reduce",
        permissions: ["camera"],
      }),
      page = await ctx.newPage(),
      errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const nav = async (name) =>
      page.getByRole("button", { name, exact: true }).click();
    const screenshot = async (name) => {
      assert.equal(
        await page
          .locator("#app")
          .evaluate((el) => el.scrollWidth > el.clientWidth),
        false,
        `${name} horizontal overflow`,
      );
      await page.screenshot({ path: path.join(out, `${size}-${name}.png`) });
    };
    await page.goto(base);
    await page.getByTestId("customer-home").waitFor();
    await screenshot("home");
    assert.equal(
      await page.getByLabel("Colour theme").count(),
      0,
      "theme control belongs only in Settings",
    );
    await nav("Settings");
    await page.getByLabel("Colour theme").selectOption("system");
    await page.emulateMedia({ colorScheme: "light" });
    await page.waitForFunction(
      () => document.documentElement.dataset.theme === "light",
    );
    await screenshot("settings-light");
    await page.emulateMedia({ colorScheme: "dark" });
    await page.waitForFunction(
      () => document.documentElement.dataset.theme === "dark",
    );
    await page.getByLabel("Colour theme").selectOption("dark");
    await nav("Explore account options");
    assert.equal(
      await page
        .getByRole("button", { name: "Continue with Google", exact: true })
        .isDisabled(),
      true,
    );
    await nav("Create account");
    assert.ok(await page.getByLabel("Your name", { exact: true }).isVisible());
    await screenshot("account");
    await page.goBack();
    await page.getByTestId("customer-settings").waitFor();
    await page.goForward();
    await page
      .getByRole("heading", { name: "Welcome back.", exact: true })
      .waitFor();
    await nav("Keep exploring");
    await nav("Try a sample room");
    await page.getByTestId("composite").waitFor();
    await screenshot("studio");
    const ownPhoto = await page.getByTestId("composite").screenshot();
    await nav("Create AI design");
    await page.getByRole("dialog", { name: "Create a room design" }).waitFor();
    await page.getByRole("button", { name: "Natural", exact: true }).click();
    await page
      .getByLabel("What would you change?")
      .fill("Keep my windows. Add calm natural textures.");
    assert.equal(
      await page
        .getByRole("button", { name: "Generate room design", exact: true })
        .isEnabled(),
      false,
    );
    await screenshot("brief");
    await page.keyboard.press("Escape");
    await nav("Save project");
    await page
      .getByText("Project saved on this device", { exact: true })
      .waitFor();
    await nav(size > 1100 ? "My projects" : "Projects");
    await page.locator(".customer-project-card").first().click();
    await page
      .getByLabel("Project name", { exact: true })
      .fill("My saved living room");
    await nav("Rename");
    await page.getByText("Project renamed.", { exact: true }).waitFor();
    const downloaded = page.waitForEvent("download");
    await nav("Download image");
    assert.equal(
      (await downloaded).suggestedFilename(),
      "GenArch-room-design.jpg",
    );
    await screenshot("projects");
    await page.reload();
    await page.getByTestId("customer-home").waitFor();
    await page.getByRole("button", { name: /My saved living room/ }).click();
    await page.getByTestId("composite").waitFor();
    await nav("Upload photo");
    await page.getByTestId("welcome").waitFor();
    await screenshot("capture");
    if (size === 1440) {
      await nav("Open guided camera");
      await page
        .getByRole("button", { name: "Capture room view 1", exact: true })
        .waitFor();
      await page
        .getByRole("button", { name: "Capture room view 1", exact: true })
        .click();
      const track = await page
        .locator("video")
        .evaluateHandle((video) => video.srcObject.getVideoTracks()[0]);
      await page.getByRole("button", { name: /Review photos/ }).click();
      assert.equal(await track.evaluate((track) => track.readyState), "ended");
      await page.getByRole("button", { name: /Use 1 photo/ }).click();
      await page.getByRole("button", { name: /Starting view/ }).waitFor();
      await nav("Start again");
    }
    await page
      .getByTestId("file-photo")
      .setInputFiles({
        name: "my-room.jpg",
        mimeType: "image/jpeg",
        buffer: ownPhoto,
      });
    await page.getByRole("button", { name: /Starting view/ }).waitFor();
    await page
      .getByLabel("Project name", { exact: true })
      .fill("Own room upload");
    await nav("Make it yours");
    await page.getByTestId("composite").waitFor();
    await nav("Save project");
    await page
      .getByText("Project saved on this device", { exact: true })
      .waitFor();
    await page.reload();
    await page.getByTestId("customer-home").waitFor();
    await page.getByRole("button", { name: /Own room upload/ }).click();
    await page.getByTestId("composite").waitFor();
    assert.ok(
      await page
        .getByTestId("composite")
        .evaluate((canvas) => canvas.width > 0),
    );
    await nav(size > 1100 ? "My projects" : "Projects");
    await page.getByRole("button", { name: /Own room upload/ }).click();
    await nav("Delete project");
    await page.getByRole("button", { name: "Keep it", exact: true }).waitFor();
    await page
      .locator(".customer-delete-confirm")
      .getByRole("button", { name: "Delete project", exact: true })
      .click();
    await page.getByText("Project deleted.", { exact: true }).waitFor();
    assert.equal(
      await page.getByRole("button", { name: /Own room upload/ }).count(),
      0,
    );
    assert.equal(errors.length, 0, errors.join("; "));
    await ctx.close();
  }
  console.log(
    "Customer journey passed at phone, tablet and desktop: home, Settings-only appearance with System changes, inactive account connections, real material/AI entry, project save/rename/reopen/export/delete, own-photo persistence and guided synthetic camera track cleanup. No paid calls.",
  );
} finally {
  await browser?.close();
  server?.kill();
}
