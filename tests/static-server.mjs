import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
test("static host serves the SPA, protects private paths and restricts methods", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "genarch-static-test-"));
  await writeFile(path.join(dir, "index.html"), "<h1>GenArch fixture</h1>");
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL("../deploy/static-server.mjs", import.meta.url))],
    {
      env: { ...process.env, DIST_DIR: dir, PORT: "4397" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  try {
    await new Promise((resolve, reject) => {
      child.stdout.once("data", resolve);
      child.once("error", reject);
      setTimeout(
        () => reject(Error("Static server did not start")),
        8000,
      ).unref();
    });
    const base = "http://127.0.0.1:4397";
    const home = await fetch(base + "/redesign");
    assert.equal(home.status, 200);
    assert.match(await home.text(), /GenArch fixture/);
    assert.match(home.headers.get("permissions-policy"), /camera=\(self\)/);
    assert.match(
      home.headers.get("content-security-policy"),
      /connect-src 'self'/,
    );
    assert.equal(home.headers.get("cache-control"), "no-cache");
    assert.equal((await fetch(base + "/api/auth")).status, 404);
    assert.equal((await fetch(base + "/.env")).status, 400);
    assert.equal((await fetch(base + "/missing.png")).status, 404);
    assert.equal(
      (await fetch(base + "/", { method: "POST", body: "private photo" }))
        .status,
      405,
    );
    const health = await (await fetch(base + "/healthz")).json();
    assert.equal(health.service, "genarch");
    assert.equal(health.ready, true);
    assert.equal((await fetch(base + "/privacy")).status, 200);
    const head = await fetch(base + "/", { method: "HEAD" });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), "");
  } finally {
    child.kill();
    await new Promise((r) => child.once("exit", r));
    if (
      path
        .resolve(dir)
        .startsWith(
          path.resolve(os.tmpdir()) + path.sep + "genarch-static-test-",
        )
    )
      await rm(dir, { recursive: true, force: true });
  }
});
