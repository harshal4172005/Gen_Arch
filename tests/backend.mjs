import assert from "node:assert/strict";
import http from "node:http";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import os from "node:os";
import path from "node:path";
import { createBackend, passwordHash } from "../deploy/backend.mjs";
const pkg = fileURLToPath(new URL("../web/package.json", import.meta.url)),
  sharp = createRequire(pkg)("sharp");
const root = await mkdtemp(path.join(os.tmpdir(), "genarch-backend-")),
  image = await sharp({
    create: { width: 80, height: 60, channels: 3, background: "#aea089" },
  })
    .jpeg()
    .toBuffer();
let calls = 0;
const config = {
  enabled: true,
  geminiKey: "test-only-never-a-real-key",
  sessionSecret: "test-session-secret-with-sufficient-entropy",
  labPasswordHash: passwordHash("fixture-pass"),
  dailyLimit: 10,
};
await mkdir(path.join(root, "secrets"));
const api = await createBackend({
  root,
  packageFile: pkg,
  secure: false,
  fetcher: async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 100));
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "image/jpeg",
                    data: image.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      }),
    );
  },
});
const server = http.createServer(async (req, res) => {
  try {
    if (
      !(await api.handle(req, res, new URL(req.url, "http://local").pathname))
    ) {
      res.writeHead(404);
      res.end();
    }
  } catch {
    res.writeHead(500);
    res.end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port;
config.siteUrl = base;
const save = () =>
  writeFile(path.join(root, "secrets/backend.json"), JSON.stringify(config));
await save();
let checks = 0;
const check = (v) => {
  assert.ok(v);
  checks++;
};
try {
  check((await fetch(base + "/development")).status === 401);
  check((await fetch(base + "/architecture")).status === 401);
  check((await fetch(base + "/redesign")).status === 401);
  const unlock = await fetch(base + "/lab/unlock", {
    method: "POST",
    redirect: "manual",
    headers: {
      Origin: base,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "password=fixture-pass",
  });
  check(unlock.status === 303);
  const labCookie = unlock.headers.get("set-cookie").split(";")[0];
  check(
    (await fetch(base + "/api/lab/session", { headers: { Cookie: labCookie } }))
      .status === 200,
  );
  check((await fetch(base + "/api/lab/session")).status === 401);
  const locked=await fetch(base+'/lab/lock',{method:'POST',redirect:'manual',headers:{Origin:base,Cookie:labCookie}});
  check(locked.status===303);
  check((await fetch(base+'/api/lab/session',{headers:{Cookie:labCookie}})).status===401);
  const payload = {
    image: "data:image/jpeg;base64," + image.toString("base64"),
    prompt: "A calm room with warm lighting",
    consent: true,
  };
  const post = (body, origin = base) =>
    fetch(base + "/api/room-designs", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  check((await post(payload, "https://untrusted.invalid")).status === 403);
  check((await post({ ...payload, consent: false })).status === 400);
  const response = await post(payload);
  check(response.status === 202);
  const session = response.headers.get("set-cookie").split(";")[0],
    job = (await response.json()).job;
  check((await fetch(base + "/api/room-designs/" + job.id)).status === 404);
  let result;
  for (let i = 0; i < 100; i++) {
    result = await fetch(base + "/api/room-designs/" + job.id, {
      headers: { Cookie: session },
    }).then((r) => r.json());
    if (result.job.status === "done") break;
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.equal(result.job.status,'done',JSON.stringify(result.job));checks++;
  check(calls === 1);
  check(
    (
      await fetch(base + result.job.resultUrl, { headers: { Cookie: session } })
    ).headers.get("content-type") === "image/jpeg",
  );
  check((await fetch(base + result.job.resultUrl)).status === 404);
  config.enabled = false;
  await save();
  check((await post(payload)).status === 503);
  check(calls === 1);
  console.log(
    `Generation backend: ${checks} checks passed (lab auth, consent, origin, private jobs/results, image normalization, mock provider and disabled-provider isolation). No paid API used.`,
  );
} finally {
  await new Promise((r) => server.close(r));
  if (root.startsWith(path.join(os.tmpdir(), "genarch-backend-")))
    await rm(root, { recursive: true, force: true });
}
