// Local stand-in for Netlify: serves public/ and routes /api to the handler with in-memory storage.
// Run: ADMIN_PIN=1234 node devserver.mjs  -> http://localhost:8898
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import { handle } from "./netlify/lib/handler.mjs";
const m = new Map();
const data = {async get(k){ return m.has(k) ? JSON.parse(m.get(k)) : null; }, async setJSON(k, v){ m.set(k, JSON.stringify(v)); }};
const env = k => process.env[k];
const types = {".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".css": "text/css"};
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname.startsWith("/api/")) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const r = await handle(new Request(url, {method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : body}), {data, env});
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); return;
  }
  if (req.method === "POST") { res.writeHead(200); res.end("ok"); return; }
  const f = path.join("public", url.pathname === "/" ? "index.html" : url.pathname);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, {"content-type": types[path.extname(f)] || "application/octet-stream"}); fs.createReadStream(f).pipe(res);
}).listen(8898, () => console.log("http://localhost:8898"));
