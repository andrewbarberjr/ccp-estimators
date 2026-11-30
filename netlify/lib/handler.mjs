// CCP Estimators API. One shared price list per estimator, kept in the Netlify Blobs store "estimator-data":
//   pricebook/canopy, pricebook/sunshade -> {data, updatedAt}
// Anyone signed in to the site can read prices. Changing them needs the admin PIN (env ADMIN_PIN).
import { SEED } from "./seed.mjs";
import { handleSc } from "./squarecoil.mjs";

const APPS = new Set(["canopy", "sunshade"]);
const MAX_JSON = 256 * 1024;
const json = (d, s = 200) => new Response(JSON.stringify(d), {status: s, headers: {"content-type": "application/json", "cache-control": "no-store"}});
const bad = (msg, s = 400) => json({error: msg}, s);
// The PIN is compared ignoring letter case and surrounding spaces, so a phone keyboard's capitals or a
// space pasted into the Netlify setting don't lock people out.
const normPin = v => String(v == null ? "" : v).trim().toLowerCase();
const pinOk = (req, env) => { const want = normPin(env("ADMIN_PIN")); return !!want && normPin(req.headers.get("x-ccp-pin")) === want; };

async function readJson(req){
  const t = await req.text();
  if (t.length > MAX_JSON) throw Object.assign(new Error("too large"), {status: 413});
  const v = JSON.parse(t);
  if (!v || typeof v !== "object" || Array.isArray(v)) throw Object.assign(new Error("body must be an object"), {status: 400});
  return v;
}

export async function handle(req, {data, env}){
  const url = new URL(req.url), seg = url.pathname.split("/").filter(Boolean), m = req.method;
  try {
    if (seg[0] !== "api") return bad("not found", 404);
    const [, a, b] = seg;
    if (a === "sc") return await handleSc(req, {data, env, json, bad, pinOk, readJson}, seg);
    if (a === "pin" && m === "POST") {
      if (!env("ADMIN_PIN")) return bad("The admin PIN isn't set up on this site.", 503);
      return pinOk(req, env) ? json({ok: true}) : bad("Wrong PIN.", 403);
    }
    if (a === "pricebook" && APPS.has(b)) {
      if (m === "GET") {
        const v = await data.get(`pricebook/${b}`, {type: "json"});
        return json(v ? {exists: true, data: v.data, updatedAt: v.updatedAt} : {exists: true, data: SEED[b], updatedAt: null, seed: true});
      }
      if (m === "PUT") {
        if (!env("ADMIN_PIN")) return bad("The admin PIN isn't set up on this site.", 503);
        if (!pinOk(req, env)) return bad("Wrong PIN.", 403);
        const t = await req.text();
        if (t.length > MAX_JSON) return bad("too large", 413);
        const body = JSON.parse(t);
        if (!body || typeof body !== "object" || Array.isArray(body)) return bad("bad price list");
        await data.setJSON(`pricebook/${b}`, {data: body, updatedAt: Date.now()});
        return json({ok: true});
      }
    }
    return bad("not found", 404);
  } catch (e) {
    return bad(e.status ? e.message : "Server error: " + (e.message || e), e.status || 500);
  }
}
