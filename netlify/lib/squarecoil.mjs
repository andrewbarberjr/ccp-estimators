// SquareCoil for the estimators: find or create the SquareCoil job, send the proposal text as an
// estimate scope with material and labor lines (SquareCoil prices them), and post the work order
// as a job note. Needs env SQUARECOIL_API_KEY (the read/write key).
// Material links (estimator material -> SquareCoil catalog item) are shared per estimator in the
// Blobs store at scmap/<app>; changing them needs the admin PIN, like prices.
const SC = "https://app.squarecoil.com";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isClosed = p => !!(p && p.status && ["closed", "did_not_sell"].includes(p.status.systemKey));
const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n);

export async function handleSc(req, {data, env, json, bad, pinOk, readJson}, seg){
  const url = new URL(req.url), m = req.method, [, , a, b] = seg;
  const key = env("SQUARECOIL_API_KEY");
  // links can be read without the key, so the page can show them
  if (a === "map" && ["canopy", "sunshade"].includes(b)) {
    if (m === "GET") return json((await data.get(`scmap/${b}`, {type: "json"})) || {mat: {}});
    if (m === "PUT") {
      if (!env("ADMIN_PIN")) return bad("The admin PIN isn't set up on this site.", 503);
      if (!pinOk(req, env)) return bad("Wrong PIN.", 403);
      const body = await readJson(req), mat = {};
      for (const [k, v] of Object.entries((body && body.mat) || {})) {
        if (k.length > 200) continue;
        if (v === null) { mat[k] = null; continue; }
        if (!v || !UUID.test(String(v.id || ""))) return bad("A link isn't a SquareCoil item.", 422);
        const f = Number(v.factor); mat[k] = {id: v.id, label: str(v.label, 200), factor: f > 0 && f < 100000 ? f : 1};
      }
      await data.setJSON(`scmap/${b}`, {mat, updatedAt: Date.now()});
      return json({ok: true});
    }
  }
  if (!key) return bad("SquareCoil isn't set up on this site yet. Add the SQUARECOIL_API_KEY in Netlify.", 503);
  const hdr = {Authorization: `Bearer ${key}`, Accept: "application/json"}, jh = {...hdr, "content-type": "application/json"};
  const get = async path => { const r = await fetch(SC + path, {headers: hdr}); if (!r.ok) throw Object.assign(new Error(`SquareCoil answered ${r.status}.`), {status: 502}); return r.json(); };
  const cantWrite = w => (w.status === 401 || w.status === 403) ? bad("The SquareCoil key on this site can't write. It needs the read/write key.", 502) : null;
  const errOf = async w => { try { return (await w.json()).error || ""; } catch (e) { return ""; } };
  async function job(jobNoRaw){
    const jobNo = str(jobNoRaw, 12);
    if (!/^\d{4,8}$/.test(jobNo)) return {error: bad("Enter the SquareCoil job number first.", 422)};
    const pj = ((await get(`/api/projects?q=${encodeURIComponent(jobNo)}&limit=8`)).projects || []).find(p => String(p.displayId) === jobNo);
    if (!pj) return {error: bad(`No SquareCoil job ${jobNo}. Check the job number.`, 404)};
    return {pj};
  }

  if (a === "projects" && m === "GET") {
    const q = str(url.searchParams.get("q"), 80);
    if (!q) return json({projects: []});
    const j = await get(`/api/projects?q=${encodeURIComponent(q)}&limit=8`);
    return json({projects: (j.projects || []).map(p => ({displayId: p.displayId, name: p.name, city: p.city, state: p.state, closed: isClosed(p),
      customer: p.customer ? p.customer.name : "", salesperson: p.salespersonName || "", status: p.status ? p.status.name : ""}))});
  }
  if (a === "estimates" && m === "GET") {
    const s = await job(url.searchParams.get("jobNo")); if (s.error) return s.error;
    if (isClosed(s.pj)) return json({displayId: s.pj.displayId, name: s.pj.name, closed: true, estimates: []});
    const list = ((await get(`/api/projects/${encodeURIComponent(s.pj.id)}/estimates`)).estimates || []).map(e => ({id: e.id, displayId: e.displayId,
      description: String(e.description || "").slice(0, 400), length: String(e.description || "").length}));
    return json({displayId: s.pj.displayId, name: s.pj.name, closed: false, estimates: list});
  }
  if (a === "send" && m === "POST") {
    // Scope into an estimate description (new, replace or append), then lines, then the work order as a job note.
    const body = await readJson(req), text = String(body.text || "").trim(), mode = String(body.mode || "new"), note = String(body.note || "").trim();
    if (!text) return bad("Nothing to send.", 422);
    if (text.length > 20000 || note.length > 60000) return bad("That's too long to send.", 422);
    if (!["new", "replace", "append"].includes(mode)) return bad("Pick new, replace or append.", 422);
    const raw = Array.isArray(body.lines) ? body.lines : [];
    if (raw.length > 150) return bad("Too many lines to send at once.", 422);
    const lines = [];
    for (const l of raw) {
      const q = Number(l && l.quantity); if (!(q > 0 && q <= 100000)) continue;
      const qty = String(Math.round(q * 1000) / 1000);
      if (l.kind === "material" && UUID.test(String(l.materialId || ""))) lines.push({kind: "material", materialId: l.materialId, quantity: qty});
      else if (l.kind === "labor" && UUID.test(String(l.laborRateId || ""))) lines.push({kind: "labor", laborRateId: l.laborRateId, quantity: qty});
      else return bad("One of the lines isn't a SquareCoil item or labor rate.", 422);
    }
    const s = await job(body.jobNo); if (s.error) return s.error;
    if (isClosed(s.pj)) return bad(`SquareCoil job ${s.pj.displayId} is ${s.pj.status.name}. Reopen it in SquareCoil first.`, 409);
    const base = `${SC}/api/projects/${encodeURIComponent(s.pj.id)}/estimates`;
    let w, estDisplay, eid = "";
    if (mode === "new") {
      w = await fetch(base, {method: "POST", headers: jh, body: JSON.stringify({description: text})});
      if (w.ok) { const c = await w.clone().json(); estDisplay = c.displayId; eid = c.id; }
    } else {
      eid = str(body.estimateId, 40);
      const est = ((await get(`/api/projects/${encodeURIComponent(s.pj.id)}/estimates`)).estimates || []).find(e => e.id === eid);
      if (!est) return bad("That estimate isn't on this job anymore. Look again.", 404);
      const old = String(est.description || "").trim();
      w = await fetch(`${base}/${encodeURIComponent(eid)}`, {method: "PATCH", headers: jh, body: JSON.stringify({description: mode === "append" && old ? `${old}\n\n${text}` : text})});
      estDisplay = est.displayId;
    }
    const cw = cantWrite(w); if (cw) return cw;
    if (w.status === 409) return bad((await errOf(w)) || "SquareCoil won't change this job right now.", 409);
    if (!w.ok) return bad(`SquareCoil answered ${w.status} when saving the estimate.`, 502);
    let cleared = 0, sent = 0, failed = 0, noted = false;
    if (eid && (lines.length || body.clearLines)) {
      const lb = `${base}/${encodeURIComponent(eid)}`;
      if (body.clearLines && mode !== "new") {
        const r = await fetch(lb, {headers: hdr});
        if (r.ok) for (const l of ((await r.json()).lines || []).filter(l => l.kind === "material" || l.kind === "labor")) {
          const d = await fetch(`${lb}/lines/${encodeURIComponent(l.id)}`, {method: "DELETE", headers: hdr}); if (d.ok) cleared++; }
      }
      for (const l of lines) { const r = await fetch(`${lb}/lines`, {method: "POST", headers: jh, body: JSON.stringify(l)}); if (r.ok) sent++; else failed++; }
    }
    if (note) {
      const n = await fetch(`${SC}/api/projects/${encodeURIComponent(s.pj.id)}/notes`, {method: "POST", headers: jh, body: JSON.stringify(s.pj.status && s.pj.status.id ? {text: note, statusId: s.pj.status.id} : {text: note})});
      noted = n.ok;
    }
    return json({ok: true, mode, displayId: s.pj.displayId, name: s.pj.name, estimate: estDisplay, cleared, sent, failed, noted});
  }
  if (a === "materials" && m === "GET") {
    const q = str(url.searchParams.get("q"), 60); if (!q) return json({materials: []});
    const j = await get(`/api/inventory?q=${encodeURIComponent(q)}`);
    return json({materials: (j.materials || []).filter(x => x.isActive !== false).slice(0, 15).map(x => ({id: x.id, code: x.code, description: x.description, cost: x.cost, costUom: x.costUom}))});
  }
  if (a === "customers" && m === "GET") {
    const q = str(url.searchParams.get("q"), 60); if (!q) return json({customers: []});
    const j = await get(`/api/customers?q=${encodeURIComponent(q)}`);
    return json({customers: (j.customers || []).filter(c => c.isActive !== false).slice(0, 12).map(c => ({id: c.id, name: c.name, city: c.city, state: c.state,
      email: c.primaryContact && c.primaryContact.email, phone: c.primaryContact && c.primaryContact.phone, onHold: !!c.onHold}))});
  }
  if (a === "members" && m === "GET") {
    const has = (mb, k) => (mb.divisions || []).some(d => d.isActive !== false && d.systemKey === k);
    const list = ((await get("/api/members")).members || []).map(mb => ({id: mb.id, name: mb.fullName, sales: has(mb, "sales"), pm: has(mb, "project_management")}))
      .filter(mb => mb.sales || mb.pm).sort((x, y) => x.name.localeCompare(y.name));
    return json({members: list});
  }
  if (a === "job" && m === "POST") {
    // Create a SquareCoil job on an existing customer, or add the customer first (new customers sync to QuickBooks).
    const body = await readJson(req);
    const addr = {street: str(body.street, 120), city: str(body.city, 60), state: str(body.state, 30), zip: str(body.zip, 15)};
    const name = str(body.name, 120), salespersonId = str(body.salespersonId, 40), projectManagerId = str(body.projectManagerId, 40);
    if (!name) return bad("Give the job a name.", 422);
    if (!UUID.test(salespersonId)) return bad("Pick the salesperson.", 422);
    if (projectManagerId && !UUID.test(projectManagerId)) return bad("Pick the PM again.", 422);
    let customerId = str(body.customerId, 40), newCustomer = false, customerName = "";
    if (!customerId) {
      const nc = body.newCustomer || {}, c = {name: str(nc.name, 120), email: str(nc.email, 120), phone: str(nc.phone, 40), ...addr};
      if (!c.name) return bad("Give the new customer a name.", 422);
      for (const k of Object.keys(c)) if (!c[k]) delete c[k];
      const w = await fetch(`${SC}/api/customers`, {method: "POST", headers: jh, body: JSON.stringify(c)});
      const cw = cantWrite(w); if (cw) return cw;
      if (!w.ok) { const e = await errOf(w); return bad(e ? `SquareCoil didn't add the customer: ${e}` : `SquareCoil answered ${w.status} when adding the customer.`, 502); }
      customerId = (await w.json()).id; newCustomer = true; customerName = c.name;
      if (!customerId) return bad("SquareCoil added the customer but didn't say its id. Find it in SquareCoil before trying again.", 502);
    } else if (!UUID.test(customerId)) return bad("Pick the customer again.", 422);
    const pj = {customerId, name, salespersonId, ...addr};
    if (projectManagerId) pj.projectManagerId = projectManagerId;
    for (const k of ["street", "city", "state", "zip"]) if (!pj[k]) delete pj[k];
    const w = await fetch(`${SC}/api/projects`, {method: "POST", headers: jh, body: JSON.stringify(pj)});
    const cw = cantWrite(w); if (cw) return cw;
    if (!w.ok) { const e = await errOf(w); return bad((newCustomer ? `The customer ${customerName} was added, but ` : "") + (e ? `SquareCoil didn't make the job: ${e}` : `SquareCoil answered ${w.status} when making the job.`), 502); }
    const made = await w.json();
    return json({ok: true, displayId: made.displayId, newCustomer});
  }
  return bad("not found", 404);
}
