import http from "node:http";
import { createReadStream } from "node:fs";
import { stat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { createBackend } from "./backend.mjs";
const root = path.resolve(process.env.GENARCH_ROOT || process.cwd());
const fixed = process.env.DIST_DIR ? path.resolve(process.env.DIST_DIR) : null;
const backend = await createBackend({
  root,
  packageFile: fixed
    ? path.resolve(fixed, "..", "package.json")
    : path.join(root, "current", "web", "package.json"),
  secure: process.env.GENARCH_INSECURE_LOCAL !== "1",
});
const port = Number(process.env.PORT || 4325),
  host = process.env.HOST || "127.0.0.1";
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
};
const headers = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
};
function within(base, rel) {
  const dest = path.resolve(base, "." + rel);
  return dest.startsWith(base + path.sep) || dest === base ? dest : null;
}
async function file(base, rel) {
  const dest = within(base, rel);
  if (!dest) return null;
  try {
    const info = await stat(dest);
    return info.isFile() ? { dest, info } : null;
  } catch {
    return null;
  }
}
const server = http.createServer(async (req, res) => {
  try {
    Object.entries(headers).forEach(([k, v]) => res.setHeader(k, v));
    let name;
    try {
      name = decodeURIComponent(
        new URL(req.url || "/", "http://genarch.local").pathname,
      );
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }
    if (await backend.handle(req, res, name)) return;
    if (!["GET", "HEAD"].includes(req.method || "")) {
      res.writeHead(405);
      res.end();
      return;
    }
    if (/^\/\.well-known\/acme-challenge\/[A-Za-z0-9_-]{1,200}$/.test(name)) {
      const token = await file(path.join(root, "acme"), name);
      if (!token) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, {
        "Content-Type": "text/plain",
        "Cache-Control": "no-store",
      });
      createReadStream(token.dest).pipe(res);
      return;
    }
    if (
      name.includes("\0") ||
      name.includes("\\") ||
      name.split("/").some((x) => x === ".." || x.startsWith("."))
    ) {
      res.writeHead(400);
      res.end();
      return;
    }
    const dist = fixed || path.join(root, "current", "web", "dist");
    if (name === "/healthz") {
      let version = "local";
      try {
        version = await readFile(path.join(dist, "release.json"), "utf8");
      } catch {}
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(
        req.method === "HEAD"
          ? undefined
          : JSON.stringify({
              service: "genarch",
              ready: Boolean(await file(dist, "/index.html")),
              release: version,
            }),
      );
      return;
    }
    if (
      name.startsWith("/api/") ||
      name === "/admin" ||
      name === "/admin.html" ||
      name.startsWith("/admin/")
    ) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end('{"error":"This service is not configured."}');
      return;
    }
    if (name === "/privacy") {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width"><title>GenArch privacy</title><body style="font-family:system-ui;max-width:680px;margin:60px auto;padding:20px;line-height:1.8"><h1>Your room stays on your device.</h1><p>GenArch stores room photos, design conversations and projects in your browser’s IndexedDB. They remain local unless you explicitly choose AI generation and consent to sending the displayed photo and instructions to Gemini. AI jobs and results are stored privately on this server for up to 24 hours. Export a project to keep a backup; clearing site data removes local projects.</p><p>Camera access is requested only when you open guided capture. It stops when capture closes or the tab is hidden. The camera uses video only, with no microphone recording. Generated results are accessible only to the browser session that created them. No analytics are included in this workspace. Our hosting provider processes the connection information required to serve this site.</p><a href="/redesign">Return to GenArch</a></body></html>',
      );
      return;
    }
    let entry = await file(dist, name === "/" ? "/index.html" : name);
    if (!entry && name.startsWith("/assets/") && !fixed) {
      const releases = path.join(root, "releases");
      try {
        const dirs = (await readdir(releases))
          .filter((x) => /^[a-f0-9]{40}$/.test(x))
          .slice(-6);
        for (const d of dirs) {
          entry = await file(path.join(releases, d, "web", "dist"), name);
          if (entry) break;
        }
      } catch {}
    }
    if (!entry && !path.extname(name)) entry = await file(dist, "/index.html");
    if (!entry) {
      res.writeHead(404, { "Cache-Control": "no-store" });
      res.end("Not found");
      return;
    }
    const ext = path.extname(entry.dest),
      immutable = name.startsWith("/assets/");
    res.setHeader("Content-Type", types[ext] || "application/octet-stream");
    res.setHeader("Content-Length", entry.info.size);
    res.setHeader(
      "Cache-Control",
      immutable ? "public, max-age=31536000, immutable" : "no-cache",
    );
    res.writeHead(200);
    if (req.method === "HEAD") res.end();
    else {
      const stream = createReadStream(entry.dest);
      stream.on("error", () => res.destroy());
      stream.pipe(res);
    }
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end("GenArch could not serve this request.");
  }
});
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.listen(port, host, () =>
  console.log(`GenArch static workspace on ${host}:${port}`),
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => server.close(() => process.exit(0)));
