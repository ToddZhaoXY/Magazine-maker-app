import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { loadDotEnv } from "./env.js";
import { generateWithCopilotSdk } from "./skillRunner.js";

const appRoot = normalize(join(dirname(fileURLToPath(import.meta.url)), ".."));
loadDotEnv(appRoot);

const port = Number(process.env.PORT || 4321);
const publicDir = join(appRoot, "src");
const projectRoot = normalize(join(appRoot, ".."));
const imagesDir = join(projectRoot, "images");

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 25 * 1024 * 1024) {
      throw Object.assign(new Error("File too large. Limit is 25MB."), { status: 413 });
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  return JSON.parse(text || "{}");
}

function sendJson(res, status, payload) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
  if (pathname.startsWith("/images/")) {
    const imagePath = normalize(join(imagesDir, pathname.slice("/images/".length)));
    if (!imagePath.startsWith(imagesDir) || !existsSync(imagePath)) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "content-type": mime[extname(imagePath)] || "application/octet-stream" });
    createReadStream(imagePath).pipe(res);
    return;
  }
  const filePath = normalize(join(publicDir, pathname));
  if (!filePath.startsWith(publicDir) || !existsSync(filePath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  res.writeHead(200, { "content-type": mime[extname(filePath)] || "application/octet-stream" });
  createReadStream(filePath).pipe(res);
}

const server = createServer(async (req, res) => {
  try {
    if (req.method === "GET" && req.url === "/api/health") {
      sendJson(res, 200, { ok: true });
      return;
    }
    if (req.method === "GET" && req.url === "/api/example") {
      const example = await readFile(join(appRoot, "examples", "home_builder_homepage_dreeshomes.json"), "utf8");
      sendJson(res, 200, { ok: true, fileName: "home_builder_homepage_dreeshomes.json", content: example });
      return;
    }
    if (req.method === "POST" && req.url === "/api/generate") {
      const body = await readJsonBody(req);
      if (!body.content || typeof body.content !== "string") {
        sendJson(res, 400, { ok: false, error: { code: "missing_content", message: "Request must include file content." } });
        return;
      }
      const result = await generateWithCopilotSdk({
        appRoot,
        fileName: body.fileName || "input.json",
        content: body.content,
        shellMode: body.shellMode === "overlay" ? "overlay" : "below-gallery"
      });
      sendJson(res, 200, result);
      return;
    }
    if (req.method === "GET") {
      serveStatic(req, res);
      return;
    }
    sendJson(res, 405, { ok: false, error: { code: "method_not_allowed", message: "Method not allowed." } });
  } catch (error) {
    const status = error.status || 500;
    sendJson(res, status, {
      ok: false,
      error: {
        code: error.code || "generation_failed",
        message: error.message || String(error)
      }
    });
  }
});

server.listen(port, () => {
  console.log(`Magazine Maker App running at http://localhost:${port}`);
});
