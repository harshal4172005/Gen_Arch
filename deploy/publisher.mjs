// Pull-based deployment: no server SSH key or GitHub token is stored in Actions.
import {
  readFile,
  writeFile,
  mkdir,
  rename,
  symlink,
  unlink,
  open,
  stat,
} from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { spawn } from "node:child_process";
import path from "node:path";
const root = path.resolve(process.env.GENARCH_ROOT || "/workspace");
const repo = "harshal4172005/Gen_Arch";
if (
  !(await readFile(path.join(root, ".genarch-owned"), "utf8")
    .then((x) => x.trim() === "GenArch")
    .catch(() => false))
)
  throw Error("Refusing to run outside the owned GenArch directory.");
await mkdir(path.join(root, "releases"), { recursive: true });
await mkdir(path.join(root, "logs"), { recursive: true });
await mkdir(path.join(root, "cache", "npm"), { recursive: true });
const stamp = () => new Date().toISOString();
let current = await readFile(
  path.join(root, "current", "web", "dist", "release.json"),
  "utf8",
)
  .then((s) => JSON.parse(s).sha)
  .catch(() => null);
const state = async (status, extra = {}) => {
  await writeFile(
    path.join(root, "deployment-state.json"),
    JSON.stringify({ status, updatedAt: stamp(), current, ...extra }, null, 2),
  );
  console.log(stamp(), status, JSON.stringify(extra));
};
function run(command, args, cwd, log) {
  return new Promise(async (resolve, reject) => {
    const file = await open(log, "a");
    const p = spawn(command, args, {
      cwd,
      env: {
        ...process.env,
        npm_config_cache: path.join(root, "cache", "npm"),
        NODE_OPTIONS: "--max-old-space-size=900",
      },
      stdio: ["ignore", file.fd, file.fd],
    });
    p.once("error", async (e) => {
      await file.close();
      reject(e);
    });
    p.once("exit", async (code) => {
      await file.close();
      code === 0
        ? resolve()
        : reject(
            Error(`${command} failed (${code}); see ${path.basename(log)}`),
          );
    });
  });
}
async function deploy(sha) {
  if (!/^[a-f0-9]{40}$/.test(sha)) throw Error("Invalid release revision.");
  const release = path.join(root, "releases", sha),
    log = path.join(root, "logs", sha + ".log");
  await state("building", { target: sha });
  await mkdir(release, { recursive: true });
  if (
    !(await stat(path.join(release, "web", "dist", "index.html")).catch(
      () => false,
    ))
  ) {
    const archive = path.join(root, "cache", sha + ".tar.gz");
    const res = await fetch(
      `https://codeload.github.com/${repo}/tar.gz/${sha}`,
      { signal: AbortSignal.timeout(90000) },
    );
    if (!res.ok || !res.body)
      throw Error("Source download failed: " + res.status);
    if (Number(res.headers.get("content-length") || 0) > 250000000)
      throw Error("Source archive is too large.");
    await pipeline(Readable.fromWeb(res.body), createWriteStream(archive));
    await run(
      "tar",
      ["-xzf", archive, "--strip-components=1", "-C", release],
      root,
      log,
    );
    const web = path.join(release, "web");
    await run("npm", ["ci", "--no-audit", "--no-fund"], web, log);
    await run("node", ["tests/redesign.mjs"], release, log);
    await run("node", ["tests/architecture.mjs"], release, log);
    await run("node", ["tests/credential-isolation.mjs"], release, log);
    await run("npm", ["run", "build"], web, log);
  }
  if (
    !(await stat(path.join(release, "web", "dist", "index.html")).catch(
      () => false,
    ))
  )
    throw Error("Build output is missing.");
  await writeFile(
    path.join(release, "web", "dist", "release.json"),
    JSON.stringify({ sha, builtAt: stamp() }),
  );
  const link = path.join(root, "current-next");
  await unlink(link).catch((e) => {
    if (e.code !== "ENOENT") throw e;
  });
  await symlink(path.join("releases", sha), link);
  await rename(link, path.join(root, "current"));
  current = sha;
  await state("live", { sha });
}
async function poll() {
  const res = await fetch(
    `https://api.github.com/repos/${repo}/actions/workflows/genarch.yml/runs?branch=main&event=push&status=completed&per_page=5&_genarch=${Date.now()}`,
    {
      headers: {
        "User-Agent": "GenArch-release-publisher",
        Accept: "application/vnd.github+json",
      },
      signal: AbortSignal.timeout(20000),
    },
  );
  if (!res.ok) throw Error("GitHub CI status unavailable: " + res.status);
  const body = await res.json();
  const latest = body.workflow_runs?.[0];
  if (!latest) {
    await state("waiting-for-ci");
    return;
  }
  if (latest.conclusion !== "success") {
    await state("keeping-current-release", {
      reason: "Latest CI run did not pass",
      candidate: latest.head_sha,
    });
    return;
  }
  if (latest.head_sha !== current) await deploy(latest.head_sha);
  else await state("live", { sha: current });
}
for (;;) {
  try {
    await poll();
  } catch (e) {
    await state("update-failed", { reason: e.message });
  }
  await new Promise((r) => setTimeout(r, 180000));
}
