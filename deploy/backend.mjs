import {
  randomBytes,
  randomUUID,
  createHmac,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import {
  mkdir,
  readFile,
  writeFile,
  rename,
  readdir,
  unlink,
  stat,
} from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
export function passwordHash(password, salt = randomBytes(16).toString("hex")) {
  return salt + ":" + scryptSync(password, salt, 32).toString("hex");
}
export async function createBackend({
  root,
  packageFile,
  fetcher = fetch,
  secure = true,
}) {
  const data = path.join(root, "data", "generation");
  await mkdir(data, { recursive: true, mode: 0o700 });
  const ephemeral = randomBytes(32).toString("hex");
  const labSessions=new Map();
  let busy = false;
  const hits = new Map();
  const config = async () => {
    try {
      return JSON.parse(
        await readFile(path.join(root, "secrets", "backend.json"), "utf8"),
      );
    } catch {
      return {};
    }
  };
  const sharp = () => createRequire(packageFile)("sharp");
  const json = (res, status, body) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(body));
  };
  const sign = (s, key) => createHmac("sha256", key).update(s).digest("hex");
  const equal = (a, b) =>
    typeof a === "string" &&
    typeof b === "string" &&
    a.length === b.length &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const cookie = (req, name) =>
    Object.fromEntries(
      (req.headers.cookie || "").split(";").map((x) => x.trim().split("=")),
    )[name];
  const valid = (value, purpose, key) => {
    if (!value) return null;
    const [id, expires, signature] = value.split(".");
    return /^[a-zA-Z0-9-]+$/.test(id || "") &&
      Number(expires) > Date.now() &&
      equal(signature, sign(purpose + ":" + id + "." + expires, key))
      ? id
      : null;
  };
  const issue = (res, name, purpose, id, key, seconds) => {
    const payload = id + "." + (Date.now() + seconds * 1000);
    res.setHeader(
      "Set-Cookie",
      `${name}=${payload}.${sign(purpose + ":" + payload, key)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${seconds}${secure ? "; Secure" : ""}`,
    );
  };
  const labPath = (name) =>
    /^\/(development|architecture|redesign)(\/|$)/.test(name);
  const read = async (req, limit = 6500000) => {
    let size = 0;
    const chunks = [];
    for await (const c of req) {
      size += c.length;
      if (size > limit) {
        const e = Error("Photo is too large. Use a smaller image.");
        e.status = 413;
        throw e;
      }
      chunks.push(c);
    }
    return Buffer.concat(chunks).toString("utf8");
  };
  const throttle = (req, group, max, ms) => {
    if (hits.size > 10000) hits.clear();
    const key =
      group +
      ":" +
      (req.headers["x-real-ip"] || req.socket.remoteAddress || "local");
    const old = hits.get(key);
    if (!old || old.until < Date.now()) {
      hits.set(key, { n: 1, until: Date.now() + ms });
      return false;
    }
    return ++old.n > max;
  };
  const safeJob = (job) => ({
    id: job.id,
    status: job.status,
    error: job.error || null,
    errorCode:job.errorCode||null,
    createdAt: job.createdAt,
    resultUrl:
      job.status === "done" ? `/api/room-designs/${job.id}/image` : null,
  });
  const put = async (job) => {
    const dest = path.join(data, job.id + ".json");
    await writeFile(dest + ".tmp", JSON.stringify(job), { mode: 0o600 });
    for(let attempt=0;;attempt++){
      try{await rename(dest+'.tmp',dest);break;}
      catch(error){if(attempt>=5||!['EPERM','EACCES','EBUSY'].includes(error.code))throw error;await new Promise(r=>setTimeout(r,30*(attempt+1)));}
    }
  };
  const load = async (id) => {
    if (!/^[a-f0-9-]{36}$/.test(id)) return null;
    try {
      return JSON.parse(await readFile(path.join(data, id + ".json"), "utf8"));
    } catch {
      return null;
    }
  };
  // Never repeat a potentially billed request after a process restart.
  async function cleanup(recover = false) {
    for (const name of await readdir(data)) {
      if (name.endsWith(".json")) {
        const job = await load(name.slice(0, -5));
        if (!job) continue;
        if (Date.now() - Date.parse(job.createdAt) > 86400000) {
          for (const ext of [".json", ".jpg"])
            await unlink(path.join(data, job.id + ext)).catch(() => {});
        } else if (recover && ["queued", "running"].includes(job.status)) {
          job.status = "failed";
          job.error = "The service restarted. Please submit a new request.";
          await put(job);
        }
      }
    }
  }
  await cleanup(true);
  setInterval(() => cleanup().catch(() => {}), 3600000).unref();
  async function run(job, image, prompt, cfg) {
    busy = true;
    try {
      job.status = "running";
      await put(job);
      const model = cfg.model || "gemini-2.5-flash-image";
      if (!/^[a-zA-Z0-9._-]{1,90}$/.test(model)) throw Error("Invalid model");
      const response = await fetcher(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": cfg.geminiKey,
          },
          signal: AbortSignal.timeout(150000),
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text:
                      "Edit this room photo photorealistically. Preserve perspective, windows, doors and structure unless explicitly requested. Keep plausible furniture scale and natural lighting. User design brief: " +
                      prompt,
                  },
                  {
                    inlineData: {
                      mimeType: "image/jpeg",
                      data: image.toString("base64"),
                    },
                  },
                ],
              },
            ],
            generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
          }),
        },
      );
      if (!response.ok) throw Error("provider");
      let size = 0,
        chunks = [];
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 24000000) throw Error("oversized");
        chunks.push(chunk);
      }
      const body = JSON.parse(Buffer.concat(chunks).toString());
      const part = body.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data || p.inline_data?.data,
      );
      const encoded = part?.inlineData?.data || part?.inline_data?.data;
      if (!encoded) throw Error("no-image");
      const output = await sharp()(Buffer.from(encoded, "base64"), {
        limitInputPixels: 20000000,
      })
        .rotate()
        .resize({
          width: 2048,
          height: 2048,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: 90 })
        .toBuffer();
      await writeFile(path.join(data, job.id + ".jpg"), output, {
        mode: 0o600,
      });
      job.status = "done";
      await put(job);
    } catch (error) {
      job.status = "failed";
      job.errorCode=['EPERM','EACCES','EBUSY','ENOSPC','ENOENT'].includes(error?.code)?'storage_unavailable':'generation_failed';
      job.error =
        "The image service could not complete this request. Check provider billing/model access, then try a new request. No automatic paid retry was made.";
      await put(job);
    } finally {
      busy = false;
    }
  }
  async function handle(req, res, name) {
    if(labPath(name)||name.startsWith('/lab/'))res.setHeader('X-Robots-Tag','noindex, nofollow');
    const cfg = await config(),
      secret = cfg.sessionSecret || ephemeral,
      candidate = valid(cookie(req, "genarch_lab"), "lab-v2", secret),
      lab = candidate && labSessions.get(candidate)?.until>Date.now() && labSessions.get(candidate)?.hash===cfg.labPasswordHash ? candidate : null;
    const method = req.method || "GET";
    if (name === "/api/lab/session") {
      json(res, lab ? 200 : 401, { authorized: Boolean(lab) });
      return true;
    }
    if(name==='/lab/lock'&&method==='POST'){
      if(req.headers.origin!==cfg.siteUrl){json(res,403,{error:'Not allowed.'});return true;}
      if(lab)labSessions.delete(lab);
      res.setHeader('Set-Cookie',`genarch_lab=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure?'; Secure':''}`);
      res.writeHead(303,{Location:'/', 'Cache-Control':'no-store'});res.end();return true;
    }
    if (name === "/lab/unlock" && method === "POST") {
      if (req.headers.origin && req.headers.origin !== cfg.siteUrl) {
        json(res, 403, { error: "Not allowed." });
        return true;
      }
      if (throttle(req, "lab", 8, 60000)) {
        json(res, 429, { error: "Too many attempts. Try again in a minute." });
        return true;
      }
      const password =
        new URLSearchParams(await read(req, 2000)).get("password") || "";
      const [salt, hash] = (cfg.labPasswordHash || "").split(":");
      if (
        !salt ||
        !hash ||
        !equal(scryptSync(password, salt, 32).toString("hex"), hash)
      ) {
        res.writeHead(303, {
          Location: "/lab/login?error=1",
          "Cache-Control": "no-store",
        });
        res.end();
        return true;
      }
      const sessionId=randomUUID();
      if(labSessions.size>=1000)labSessions.delete(labSessions.keys().next().value);
      labSessions.set(sessionId,{until:Date.now()+1800000,hash:cfg.labPasswordHash});
      issue(res, "genarch_lab", "lab-v2", sessionId, secret, 1800);
      res.writeHead(303, {
        Location: "/development",
        "Cache-Control": "no-store",
      });
      res.end();
      return true;
    }
    if (name === "/lab/login" || (labPath(name) && !lab)) {
      res.writeHead(name === "/lab/login" ? 200 : 401, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GenArch · Private lab</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#141119;color:#eee8f7;font:16px system-ui"><form action="/lab/unlock" method="post" style="max-width:340px;padding:32px"><img src="/brand/genarch-logo.svg" width="45" alt="GenArch"><h1>Private development lab</h1><p style="color:#aaa0b9;line-height:1.7">This workspace is restricted to the GenArch team.</p><label for="password">Password</label><input id="password" name="password" type="password" required autocomplete="current-password" maxlength="120" style="box-sizing:border-box;display:block;width:100%;padding:14px;margin:12px 0;border-radius:10px;border:1px solid #58466b;background:#241e2e;color:white;font-size:16px"><button style="width:100%;padding:14px;border:0;border-radius:10px;background:#8660c0;color:white;font-size:16px">Unlock lab</button><p><a href="/" style="color:#b99cde">Return to GenArch</a></p></form></body></html>`,
      );
      return true;
    }
    if (!name.startsWith("/api/room-designs")) return false;
    if (name === "/api/room-designs/status" && method === "GET") {
      json(res, 200, {
        configured: Boolean(cfg.enabled && cfg.geminiKey && cfg.sessionSecret),
        provider: "Gemini",
        model: cfg.model || "gemini-2.5-flash-image",
      });
      return true;
    }
    let owner = valid(cookie(req, "genarch_design"), "design", secret);
    if (!owner) {
      owner = randomUUID();
      issue(res, "genarch_design", "design", owner, secret, 86400);
    }
    if (name === "/api/room-designs" && method === "POST") {
      if (req.headers.origin !== cfg.siteUrl) {
        json(res, 403, { error: "Not allowed." });
        return true;
      }
      if (!cfg.enabled || !cfg.geminiKey || !cfg.sessionSecret) {
        json(res, 503, {
          error:
            "AI generation is not connected yet. Your local editor still works.",
        });
        return true;
      }
      if (!(req.headers["content-type"] || "").includes("application/json")) {
        json(res, 415, { error: "Use JSON." });
        return true;
      }
      if (throttle(req, "generation", 3, 3600000) || busy) {
        json(res, 429, {
          error:
            "The service is busy or your hourly limit was reached. Try again later.",
        });
        return true;
      }
      const jobs = [];
      for (const file of await readdir(data)) {
        if (file.endsWith(".json")) {
          const j = await load(file.slice(0, -5));
          if (
            j &&
            j.createdAt.slice(0, 10) === new Date().toISOString().slice(0, 10)
          )
            jobs.push(j);
        }
      }
      if (
        jobs.length >= Math.min(100, Math.max(1, Number(cfg.dailyLimit) || 10))
      ) {
        json(res, 429, { error: "Today’s generation limit has been reached." });
        return true;
      }
      let body;
      try {
        body = JSON.parse(await read(req));
      } catch (e) {
        json(res, e.status || 400, {
          error: e.status ? e.message : "Invalid request.",
        });
        return true;
      }
      if (
        body.consent !== true ||
        typeof body.prompt !== "string" ||
        !body.prompt.trim() ||
        body.prompt.length > 2000 ||
        typeof body.image !== "string" ||
        !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(body.image)
      ) {
        json(res, 400, {
          error:
            "Add a valid room photo, design brief and permission to send it to Gemini.",
        });
        return true;
      }
      let image;
      try {
        image = await sharp()(Buffer.from(body.image.split(",")[1], "base64"), {
          limitInputPixels: 20000000,
        })
          .rotate()
          .resize({
            width: 1600,
            height: 1600,
            fit: "inside",
            withoutEnlargement: true,
          })
          .flatten({ background: "#fff" })
          .jpeg({ quality: 88 })
          .toBuffer();
      } catch {
        json(res, 400, {
          error:
            "This photo could not be read. Use a JPG, PNG or WebP under 20 megapixels.",
        });
        return true;
      }
      // Recheck after image decoding: parallel submissions must not overlap paid calls.
      if (busy) {
        json(res, 429, {
          error: "Another design is being prepared. Please try again shortly.",
        });
        return true;
      }
      const job = {
        id: randomUUID(),
        owner,
        status: "queued",
        createdAt: new Date().toISOString(),
      };
      busy = true;
      try {
        let daily = 0;
        for (const file of await readdir(data)) {
          if (file.endsWith(".json")) {
            const existing = await load(file.slice(0, -5));
            if (
              existing?.createdAt.slice(0, 10) ===
              new Date().toISOString().slice(0, 10)
            )
              daily++;
          }
        }
        if (daily >= Math.min(100, Math.max(1, Number(cfg.dailyLimit) || 10))) {
          busy = false;
          json(res, 429, {
            error: "Today’s generation limit has been reached.",
          });
          return true;
        }
        await put(job);
      } catch (error) {
        busy = false;
        throw error;
      }
      void run(job, image, body.prompt.trim(), cfg);
      json(res, 202, { job: safeJob(job) });
      return true;
    }
    const match = name.match(
      /^\/api\/room-designs\/([a-f0-9-]{36})(\/image)?$/,
    );
    if (match && method === "GET") {
      const job = await load(match[1]);
      if (!job || job.owner !== owner) {
        json(res, 404, { error: "Design not found." });
        return true;
      }
      if (Date.now() - Date.parse(job.createdAt) > 86400000) {
        json(res, 410, {
          error: "This design has expired. Download results within 24 hours.",
        });
        return true;
      }
      if (match[2]) {
        if (job.status !== "done") {
          json(res, 409, { error: "Design is not ready." });
          return true;
        }
        const image = await readFile(path.join(data, job.id + ".jpg"));
        res.writeHead(200, {
          "Content-Type": "image/jpeg",
          "Content-Length": image.length,
          "Cache-Control": "private, no-store",
        });
        res.end(image);
      } else json(res, 200, { job: safeJob(job) });
      return true;
    }
    json(res, 404, { error: "Not found." });
    return true;
  }
  return { handle };
}
