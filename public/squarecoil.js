// SquareCoil panel for the CCP estimators (canopy and sunshade).
// The page sets window.CCP_SC = {app, crew(), data(), job(), setJob(no, name)}; data() returns
// {scope, note, materials: [{key, label, qty, unit, part}], labor: [{task, hours}], manual: [[label, value]]}.
// Find or create the SquareCoil job, then send: the proposal text as the estimate scope, materials and
// labor as estimate lines (SquareCoil prices them from its catalog and labor rates), and the work order
// as a note on the job, with the dollar items that have to be entered in SquareCoil by hand.
(() => {
  const RATES = {
    frame: {id: "5373ab50-7e47-5068-920d-61848a5dd54e", label: "Frame Bend / Cut / Weld / Grind"},
    pan: {id: "2eae577e-4ba8-5800-8baa-9f135036e28a", label: "Frame Pan Install / Clean / Check / Inspect"},
    powder: {id: "df0f567c-05e8-5294-bbcd-1c8e542c7a07", label: "Powder-coat"},
    pack: {id: "8104c3ca-a0b8-51d9-9a3b-ea5669a68deb", label: "Frame / Powder - Pack / Wrap / Crate"},
    install1: {id: "77c00df1-47b1-51e4-b894-e05df0c3ad79", label: "Install Shop / 1 person"},
    install2: {id: "aa29602b-764e-50e2-98fd-227a54a507a4", label: "Install 2 man crew"},
    install3: {id: "36af9be5-c011-5de7-833f-3796be6ec6e9", label: "Install 3 man crew"},
    drive2: {id: "f880c1b3-c7d7-598e-b22d-b04dc98cd5f8", label: "Load / Drive 2 man"},
    drive3: {id: "beefc092-d0f4-5d3e-90e0-e1ee4ad36e9d", label: "Load / Drive 3 man"}};
  // Which SquareCoil department an estimator labor task goes to. Install and drive are man-hours,
  // sent as crew hours on the crew rate.
  const deptOf = t => /drive/i.test(t) ? "drive" : /field|install \(man/i.test(t) && !/shop/i.test(t) ? "install"
    : /powder|color/i.test(t) ? "powder" : /pans? install \(shop\)/i.test(t) ? "pan" : /final check|label|pack/i.test(t) ? "pack" : "frame";

  // Starting links (the shared links saved on the site win over these). Lags by length; canopy gutters
  // and pans by Eastern part number, priced by the foot in SquareCoil, so a 24' stick is 24 ft.
  const LAGS = {"3": ["cff66d92-1f7c-521e-997f-b9022a7fb0f3", "338ss"], "3.5": ["47ce6499-dd00-5dbc-b244-e0f2686eb14b", "3.538ss"], "4": ["3999b48e-7176-4ba7-8671-c0f089c96e3f", "438ss"], "4.5": ["f8cdcfad-5661-4c23-88b3-bdc15bc0a098", "4.538ss"], "5": ["a1f288bf-ba37-4987-b494-7cdf9abe563d", "538ss"],
    "6": ["ce79c71e-1879-42ed-91ad-c78480f86435", "638ss"], "7": ["c3b8c770-6529-4c44-b0db-7bc0f3049e5e", "738ss"], "8": ["a8b41cdb-80ef-4ef8-a455-21c44a58410b", "838ss"],
    "10": ["bf7dbfc4-590f-402f-b2a0-c34677de46ed", "1038ss"], "12": ["d338e66b-d8f2-46dd-b556-cf5d837452e5", "1238ss"]};
  const lagLinks = Object.fromEntries(Object.entries(LAGS).map(([l, [id, code]]) => [`d:3/8" x ${l}" SS lag (wood frame)`, {id, label: `${code} · ${l}" SS LAG`, factor: 1}]));
  const stick = (id, label) => ({id, label, factor: 24});
  // Wall plates: one SquareCoil item per size (Nov 29, 2026): 140002 4" $18, 140003 6" $26, 140004 8" $38, any shape.
  const PLATES = {"4": ["888e5f9f-0df1-4773-8f60-c284edd0190f", "140002"], "6": ["37b754d5-afa8-4ad3-b7aa-93d620a5d334", "140003"], "8": ["43fbba41-b60f-4bab-a4b8-de13133a3ee4", "140004"]};
  const plateLinks = Object.fromEntries(Object.entries(PLATES).flatMap(([s, [id, code]]) => ["square", "diamond", "round", "rectangle"].map(sh => [`d:Wall plate ${s}" ${sh}`, {id, label: `${code} · metal canopy wall plate ${s}"`, factor: 1}])));
  // Items added to SquareCoil Nov 29, 2026 (Eastern Metal is the vendor on the extrusions).
  const L = (id, label, factor = 1) => ({id, label, factor});
  const cutLinks = {
    'd:Splice plate 3/8" alum, water jet': L("4cc98120-a396-49ba-a843-bfd072f7a040", "140009 · Splice plate 3/8\" alum, water jet cut")};
  const anchorLinks = {
    'd:SS threaded rod thru-bolt': L("4e845906-35a7-439d-8c11-11c594172878", "140006 · SS threaded rod thru-bolt set"),
    'd:Wedge anchor (solid masonry)': L("66d0c771-175b-4a13-83fc-d9342784c978", "140007 · Wedge anchor, solid masonry"),
    'd:Hilti epoxy + threaded rod': L("30a8e05c-ccef-4e53-b106-5cc28e652d6a", "140008 · Hilti epoxy + threaded rod anchor")};
  const canopyMore = {
    "pn:52-63-14715": L("4615cf2a-1bee-45f2-aa24-8adc06512dae", "52-63-14715 · 10\" Industrial Channel Fascia x 24'", 24),
    'd:Cantilever mount plate 1/2"': L("62e432c7-e904-4069-93c7-b4716deb95c1", "140010 · Cantilever mount plate 1/2\" alum"),
    "pn:19-61-340": L("1bda0663-f44e-4ba7-be1e-749db9ed9b02", "19-61-340 · 3 x 3 x 1/4 Square Tube (cantilever arm)"),
    "d:2 x 2 angle, 3 sides": L("d2b97d6a-b4ea-5cb6-bcc9-64cfe087e8eb", "10041 · 2x2x.125 Arch Angle 20'"),
    "d:2 x 3 angle, 3 sides": L("986ff400-f749-4f92-b19a-414e20380785", "140005 · 2 x 3 x .125 Angle"),
    "d:2 x 4 angle, 3 sides": L("26881d81-4db2-5c2c-bcd0-126e5cd26522", "10085 · 2 x 4 x .125 Angle 20'")};
  // Sunshade blades are sent as sticks (16' or 24'); flat bar as 12' sticks. SquareCoil prices both by the foot.
  const sunshadeMore = {
    "pn:56-63-200": L("7ca344f5-9017-4899-ae30-c51481dc77e4", "56-63-200 · 2-1/8\" Air Foil Blade x 16'", 16),
    "pn:56-63-400": L("14e4d5d1-cf40-4a6d-a019-f76f2ecd4e57", "56-63-400 · 4\" Air Foil Blade x 24'", 24),
    "pn:56-63-600": L("8fc90881-d310-4063-81d5-c181f19fa634", "56-63-600 · 6\" Air Foil Blade x 24'", 24),
    "pn:56-63-825": L("92c3b4ff-0731-4143-8b29-dd392eba3005", "56-63-825 · 8\" Air Foil Blade (screw bosses) x 24'", 24),
    "pn:56-63-205": L("bfb2fb5f-95e4-4a49-a4a9-1c8daeffe189", "56-63-205 · 6\" x 3\" Half Round Bull Nose Blade x 24'", 24),
    "pn:56-63-905": L("27c64070-28e1-4904-82a7-678693b834c9", "56-63-905 · 5\" Shadow Box Blade x 24'", 24),
    "pn:40-63-722": L("c5292c09-6776-42aa-aa28-d9fea1f77739", "40-63-722 · 3\" Radius Tube (B&B slat) x 24'", 24),
    "pn:40-63-724": L("b7df661a-425b-45cd-8587-b2e7a176b20b", "40-63-724 · 4\" Radius Tube (B&B slat) x 24'", 24),
    "pn:40-63-723": L("fc2c6d35-19b4-4232-9b73-3fde22790434", "40-63-723 · 5\" Radius Tube (B&B slat) x 24'", 24),
    "pn:10-61-355": L("eab579cb-8abb-410e-93ac-1ba625223cd7", "10-61-355 · 1/4 x 4 Flat Bar", 12),
    "pn:10-61-360": L("48a0b9c2-6962-47a6-b6dc-9c75da82184f", "10-61-360 · 1/4 x 5 Flat Bar", 12),
    "pn:10-61-365": L("b19fa051-81b7-47e9-9259-00926a733fd8", "10-61-365 · 1/4 x 6 Flat Bar", 12),
    "pn:10-61-366": L("9c5153aa-8824-4403-8106-2e95fc8c0c43", "10-61-366 · 1/4 x 7 Flat Bar", 12),
    "pn:10-61-370": L("9a5099fc-294c-4bf5-ba1d-e70320d43653", "10-61-370 · 1/4 x 8 Flat Bar", 12),
    // Same wall plates and tie-back parts as the canopy (rod and yoke-end conversions come from ITEM_FACTORS).
    ...plateLinks,
    "d:1\" Sch 40 pipe": L("43337db8-1c1c-575b-9555-c52598722899", "11025 · 1\" Sch40 Pipe 20' MF 6063T52"),
    "d:3/8\" steel threaded rod": {id: "588fce9a-6093-4a9c-945f-234b8072726b", label: "140000 · 3/8\" Stainless Steel Threaded Rod"},
    "d:Clevis": {id: "a30b3d7f-1a38-511f-9b6e-bcfce66d69bd", label: "YA012000 · Yoke Ends (pair) L and R"},
    "d:Hanger tab": L("b1f46408-dc8c-47ea-b080-bf71ee14197d", "140001 · Metal Canopy Hanger tab"),
    "d:1/2\" self-tapping blade screws": L("6800de01-eae4-4b14-a167-284585eafc31", "10330 · 1/2\" Self-Tapping Screw"),
    "d:2 x 8 x 1/8 rect tube": L("fca107f7-7ea1-5737-a4dc-e50a151acfe9", "11490 · 2x8x.125 Rect. Tube 24' MF 6063T52", 24)};
  const DEFAULT_LINKS = {
    canopy: {...lagLinks, ...plateLinks, ...anchorLinks, ...cutLinks, ...canopyMore,
      "pn:56-63-033": stick("8a322b9b-c61c-5fa3-b560-05a9ec64282b", "56-63-033 · 4 inch X 6 inch GUTTER FASCIA"),
      "pn:56-63-039": stick("c483f96a-e971-563f-a6b7-44932269534c", "56-63-039 · 4\" x 8\" x 3\" x 24' GUTTER FASCIA 6063T6"),
      "pn:56-63-047": stick("f0777cc7-4620-5c0c-ae08-82032945fff6", "56-63-047 · 4\" x 8\" x 3\" x .135 \"C\" Channel Gutter Fascia"),
      "pn:56-63-043": stick("609957a5-b564-57b2-8d9b-eabe774d4d0a", "56-63-043 · 4 x 10 x 4 x .125 Gutter Fascia"),
      "pn:56-63-042": stick("6c52ccb3-625a-5d82-ab9d-151eb98f5d1b", "56-63-042 · 4 x 12 x 5 x .160 x 24' M/F Gutter Fascia"),
      "pn:56-63-046": stick("c4d3c314-a78b-503d-8da7-4935f0c2d76d", "56-63-046 · 6063 T6 M/F SELF-MATING CANOPY ROOF PANS 2 X 8 X 24'")},
    sunshade: {...lagLinks, ...anchorLinks, ...cutLinks, ...sunshadeMore}};

  // SquareCoil items sold in a unit the estimator doesn't count in (Nov 29, 2026, from Andrew):
  // 3/8" SS threaded rod is a 10' piece (estimator counts feet); yoke ends are a pair per arm (estimator counts 2 clevises per arm).
  const ITEM_FACTORS = {"588fce9a-6093-4a9c-945f-234b8072726b": 0.1, "a30b3d7f-1a38-511f-9b6e-bcfce66d69bd": 0.5};
  const factorOf = link => link ? ((+link.factor && +link.factor !== 1) ? +link.factor : (ITEM_FACTORS[link.id] || 1)) : 1;

  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[c]);
  const r2 = n => Math.round(n * 100) / 100;
  async function api(method, path, body, pin){
    let r;
    try { r = await fetch(path, {method, credentials: "same-origin", headers: {...(body ? {"content-type": "application/json"} : {}), ...(pin ? {"x-ccp-pin": pin} : {})}, body: body ? JSON.stringify(body) : undefined}); }
    catch (e) { throw new Error("No connection. Try again."); }
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw Object.assign(new Error(j.error || `The site answered ${r.status}.`), {status: r.status});
    return j;
  }
  // SquareCoil units per estimator unit: a 24' stick is 24 ft when SquareCoil prices it by the foot.
  const autoFactor = (unit, uom) => { const m = String(unit || "").match(/(\d+(?:\.\d+)?)'\s*stick/i); return m && /foot|ft/i.test(uom || "") ? +m[1] : 1; };

  const css = `.ccpsc{position:fixed;inset:0;background:rgba(10,20,30,.55);display:flex;align-items:flex-start;justify-content:center;z-index:60;overflow:auto;padding:24px 8px}
.ccpsc .box{background:#fff;color:#14222e;border-radius:10px;padding:18px 20px;width:min(780px,96vw);font:15px Barlow,system-ui,sans-serif;line-height:1.4}
.ccpsc h4{margin:0 0 4px;font:700 20px "Barlow Condensed",sans-serif;text-transform:uppercase;letter-spacing:.02em}
.ccpsc h5{margin:16px 0 6px;font:700 15px "Barlow Condensed",sans-serif;text-transform:uppercase;color:#1b3a52}
.ccpsc .hint{color:#5b6b78;font-size:13px}.ccpsc .err{color:#b33a2e}.ccpsc .ok{color:#2f7d4f}
.ccpsc input,.ccpsc select,.ccpsc textarea{font:inherit;padding:6px 8px;border:1px solid #d7dee4;border-radius:6px;background:#f8fafb;color:#14222e;box-sizing:border-box;max-width:100%}
.ccpsc textarea{width:100%;font:13px "IBM Plex Mono",monospace}
.ccpsc button{border:1px solid #d7dee4;background:#fff;border-radius:6px;padding:6px 11px;font:inherit;cursor:pointer;color:#14222e}
.ccpsc button.p{background:#d9692b;border-color:#d9692b;color:#fff}.ccpsc button.l{border:0;background:none;color:#1b3a52;text-decoration:underline;padding:0 2px}
.ccpsc button:disabled{opacity:.55;cursor:default}
.ccpsc .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.ccpsc .row>*{min-width:0}
.ccpsc .pick{display:flex;justify-content:space-between;gap:8px;width:100%;text-align:left;margin:3px 0}
.ccpsc table{width:100%;border-collapse:collapse;font-size:13.5px}.ccpsc td{border-top:1px solid #e6ebef;padding:4px 6px;vertical-align:top}.ccpsc td.n{text-align:right;white-space:nowrap}
.ccpsc .card{border:1px solid #d7dee4;border-radius:8px;padding:10px 12px;margin-top:6px}
.ccpsc .miss{color:#b33a2e;font-weight:600}
.ccpsc label.row{display:flex;flex-wrap:nowrap;gap:8px;align-items:center;margin:0}.ccpsc input[type=checkbox]{width:auto;flex:0 0 auto;margin:0}`;

  let C = null, MAP = {mat: {}}, members = null, ests = [], data = null, rows = [], cust = null, root = null;
  const $ = s => root.querySelector(s);
  const jobNo = () => { const j = C.job(); return /^\d{4,8}$/.test(String(j.no || "").trim()) ? String(j.no).trim() : ""; };

  function open(){
    C = window.CCP_SC; if (!C) return;
    if (!document.getElementById("ccpscCss")) { const st = document.createElement("style"); st.id = "ccpscCss"; st.textContent = css; document.head.appendChild(st); }
    root = document.createElement("div"); root.className = "ccpsc";
    root.innerHTML = `<div class="box" role="dialog" aria-label="SquareCoil"><div class="row" style="justify-content:space-between"><h4>SquareCoil</h4><button type="button" id="scX">Close</button></div>
      <div id="scJob"></div><div id="scSend"></div></div>`;
    document.body.appendChild(root);
    root.addEventListener("click", e => { if (e.target === root) close(); });
    $("#scX").onclick = close;
    drawJob();
  }
  function close(){ if (root) root.remove(); root = null; }

  // ---------- job: find or create ----------
  function drawJob(){
    const no = jobNo(), el = $("#scJob");
    if (no) {
      el.innerHTML = `<h5>SquareCoil job</h5><div class="row"><b>Job ${esc(no)}</b><span>${esc(C.job().name || "")}</span><button type="button" class="l" id="scChange">Use a different job</button></div>`;
      $("#scChange").onclick = () => { C.setJob("", C.job().name); drawJob(); };
      drawSend();
      return;
    }
    $("#scSend").innerHTML = "";
    el.innerHTML = `<h5>SquareCoil job</h5><div class="hint">Find the job in SquareCoil, or create it here.</div>
      <div class="row" style="margin-top:6px"><input id="scQ" placeholder="Job # or name" value="${esc(C.job().name || "")}" style="flex:1"><button type="button" id="scFind">Find</button></div>
      <div id="scFound"></div>
      <div class="card" id="mk"><div class="row" style="justify-content:space-between"><b>Not in SquareCoil yet?</b><button type="button" class="l" id="mkOpen">Create the SquareCoil job</button></div><div id="mkBody" hidden></div></div>`;
    const find = async () => {
      const q = $("#scQ").value.trim(), out = $("#scFound"); if (!q) return;
      out.innerHTML = `<div class="hint">Searching SquareCoil...</div>`;
      try {
        const r = await api("GET", "/api/sc/projects?q=" + encodeURIComponent(q)), ps = r.projects || [];
        out.innerHTML = ps.length ? "" : `<div class="hint">No SquareCoil job matches. Create it below.</div>`;
        for (const p of ps) {
          const b = document.createElement("button"); b.type = "button"; b.className = "pick";
          b.innerHTML = `<span><b>${esc(p.displayId)}</b> · ${esc(p.name || p.customer)}</span><span class="hint">${esc([p.customer, p.status, [p.city, p.state].filter(Boolean).join(", ")].filter(Boolean).join(" · "))}</span>`;
          b.onclick = () => { C.setJob(p.displayId, C.job().name || p.name); drawJob(); };
          out.appendChild(b);
        }
      } catch (e) { out.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    };
    $("#scFind").onclick = find;
    $("#scQ").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); find(); } };
    $("#mkOpen").onclick = () => { const b = $("#mkBody"); b.hidden = !b.hidden; if (!b.hidden && !b.innerHTML) drawCreate(); };
  }
  async function drawCreate(){
    const b = $("#mkBody"); cust = null;
    b.innerHTML = `<label class="hint">Customer</label><div class="row"><input id="mkCq" placeholder="Customer name" style="flex:1"><button type="button" id="mkCgo">Find</button></div>
      <div id="mkClist"></div><div id="mkCpick" class="hint"></div>
      <div id="mkNew" hidden><div class="hint">New customer. It's added to SquareCoil and syncs to QuickBooks.</div>
        <div class="row"><input id="mkNn" placeholder="Customer name, as it should read in SquareCoil and QuickBooks" style="flex:1 1 100%"><input id="mkNe" type="email" placeholder="Email" style="flex:1"><input id="mkNp" type="tel" placeholder="Phone" style="flex:1"></div></div>
      <label class="hint">Job name</label><input id="mkName" style="width:100%" value="${esc(C.job().name || "")}">
      <label class="hint">Job address</label><input id="mkSt" placeholder="Street" style="width:100%">
      <div class="row" style="margin-top:6px"><input id="mkCity" placeholder="City" style="flex:2"><input id="mkState" placeholder="State" style="flex:1"><input id="mkZip" placeholder="Zip" style="flex:1"></div>
      <div class="row" style="margin-top:6px"><label class="hint" style="flex:1">Salesperson<br><select id="mkSales" style="width:100%"></select></label><label class="hint" style="flex:1">PM<br><select id="mkPm" style="width:100%"></select></label></div>
      <div id="mkSum" class="hint" style="margin-top:6px"></div>
      <div class="row" style="margin-top:6px"><button type="button" class="p" id="mkGo">Create job</button><span id="mkMsg" class="hint"></span></div>`;
    const sum = () => { const s = $("#mkSales").selectedOptions[0];
      $("#mkSum").textContent = !cust ? "Find the customer first, or pick New customer." : `Creates SquareCoil job "${$("#mkName").value.trim() || "(name needed)"}" for ${cust.isNew ? "new customer " + ($("#mkNn").value.trim() || "(name needed)") : cust.name}, salesperson ${s && s.value ? s.textContent : "(pick one)"}.${cust.isNew ? " The new customer also goes to QuickBooks." : ""}`; };
    const pickC = c => { cust = c; $("#mkClist").innerHTML = ""; $("#mkNew").hidden = !c.isNew; if (c.isNew && !$("#mkNn").value) $("#mkNn").value = $("#mkCq").value.trim();
      $("#mkCpick").textContent = c.isNew ? "" : "Customer: " + c.name + (c.city ? " · " + [c.city, c.state].filter(Boolean).join(", ") : ""); sum(); };
    const findC = async () => {
      const q = $("#mkCq").value.trim(), out = $("#mkClist"); if (!q) return; out.innerHTML = `<div class="hint">Searching SquareCoil customers...</div>`;
      try {
        const cs = (await api("GET", "/api/sc/customers?q=" + encodeURIComponent(q))).customers || []; out.innerHTML = "";
        for (const c of cs) { const x = document.createElement("button"); x.type = "button"; x.className = "pick";
          x.innerHTML = `<span>${esc(c.name)}${c.onHold ? " (on hold)" : ""}</span><span class="hint">${esc([[c.city, c.state].filter(Boolean).join(", "), c.phone || c.email].filter(Boolean).join(" · "))}</span>`;
          x.onclick = () => pickC(c); out.appendChild(x); }
        const n = document.createElement("button"); n.type = "button"; n.textContent = "New customer"; n.onclick = () => pickC({isNew: true}); out.appendChild(n);
        if (!cs.length) out.insertAdjacentHTML("afterbegin", `<div class="hint">No SquareCoil customer matches. Try a shorter name, or pick New customer.</div>`);
      } catch (e) { out.innerHTML = `<div class="err">${esc(e.message)}</div>`; }
    };
    $("#mkCgo").onclick = findC; $("#mkCq").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); findC(); } };
    for (const id of ["#mkName", "#mkNn"]) $(id).oninput = sum;
    try {
      if (!members) members = (await api("GET", "/api/sc/members")).members || [];
      $("#mkSales").innerHTML = `<option value="">Pick the salesperson</option>` + members.filter(m => m.sales).map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join("");
      $("#mkPm").innerHTML = `<option value="">No PM yet</option>` + members.filter(m => m.pm).map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join("");
    } catch (e) { $("#mkMsg").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    $("#mkSales").onchange = sum; sum();
    $("#mkGo").onclick = async () => {
      const msg = $("#mkMsg"), btn = $("#mkGo");
      if (!cust) { msg.textContent = "Find the customer first, or pick New customer."; return; }
      if (cust.isNew && !$("#mkNn").value.trim()) { msg.textContent = "Type the new customer's name."; return; }
      if (!$("#mkName").value.trim()) { msg.textContent = "Give the job a name."; return; }
      if (!$("#mkSales").value) { msg.textContent = "Pick the salesperson."; return; }
      const body = {name: $("#mkName").value.trim(), street: $("#mkSt").value, city: $("#mkCity").value, state: $("#mkState").value, zip: $("#mkZip").value,
        salespersonId: $("#mkSales").value, projectManagerId: $("#mkPm").value || undefined};
      if (cust.isNew) body.newCustomer = {name: $("#mkNn").value.trim(), email: $("#mkNe").value, phone: $("#mkNp").value}; else body.customerId = cust.id;
      btn.disabled = true; msg.textContent = "Making the job in SquareCoil...";
      try { const r = await api("POST", "/api/sc/job", body); C.setJob(r.displayId, body.name); drawJob();
        $("#scJob").insertAdjacentHTML("beforeend", `<div class="ok">Made SquareCoil job ${esc(r.displayId)}${r.newCustomer ? " with the new customer" : ""}. Add contacts in SquareCoil if you need them.</div>`); }
      catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)} Check SquareCoil before trying again, so the job isn't made twice.</span>`; btn.disabled = false; }
    };
  }

  // ---------- send ----------
  async function drawSend(){
    const el = $("#scSend"), no = jobNo();
    el.innerHTML = `<div class="hint" style="margin-top:10px">Loading the job's estimates...</div>`;
    try {
      const [r, map] = await Promise.all([api("GET", "/api/sc/estimates?jobNo=" + no), api("GET", "/api/sc/map/" + C.app)]);
      MAP = {mat: {...(DEFAULT_LINKS[C.app] || {}), ...((map && map.mat) || {})}};
      if (r.closed) { el.innerHTML = `<div class="err" style="margin-top:10px">SquareCoil job ${esc(no)} is closed or did not sell. Reopen it in SquareCoil to send to it.</div>`; return; }
      ests = r.estimates || [];
    } catch (e) { el.innerHTML = `<div class="err" style="margin-top:10px">${esc(e.message)}</div>`; return; }
    data = C.data();
    el.innerHTML = `<h5>Estimate</h5>
      <div class="row"><label class="hint">Where it goes</label><select id="scPick" style="flex:1">${[`<option value="new">New estimate on job ${esc(no)}</option>`]
        .concat(ests.flatMap(e => [`<option value="replace:${e.id}">Replace the scope on ${esc(e.displayId)}${e.length ? "" : " (empty now)"}</option>`].concat(e.length ? [`<option value="append:${e.id}">Add to the end of the scope on ${esc(e.displayId)}</option>`] : []))).join("")}</select></div>
      <div id="scOld" class="hint" style="white-space:pre-wrap;max-height:6em;overflow:auto;margin-top:4px"></div>
      <label class="hint" style="display:block;margin-top:6px">Scope (the proposal text; edit before sending if you need to)</label>
      <textarea id="scText" rows="10">${esc(data.scope)}</textarea>
      <h5>Materials and labor</h5>
      <label class="row"><input type="checkbox" id="scLinesOn" checked> Add these as estimate lines</label>
      <div id="scLines"></div>
      <label class="row" id="scClearRow" hidden style="margin-top:4px"><input type="checkbox" id="scClear"> Remove the estimate's current material and labor lines first</label>
      <h5>Work order</h5>
      <label class="row"><input type="checkbox" id="scNoteOn" checked> Post the work order as a note on the job, with the items to enter by hand</label>
      <details style="margin-top:4px"><summary class="hint">Show the note</summary><textarea id="scNote" rows="10"></textarea></details>
      <div class="row" style="margin-top:12px"><button type="button" class="p" id="scGo">Send to SquareCoil</button><span id="scMsg" class="hint"></span></div>`;
    const pick = $("#scPick");
    pick.onchange = () => { const [mode, id] = pick.value.split(":"), e = ests.find(x => x.id === id);
      $("#scClearRow").hidden = mode === "new"; if (mode === "new") $("#scClear").checked = false;
      $("#scOld").textContent = e ? (mode === "replace" ? `This replaces what ${e.displayId} says now:\n` : `${e.displayId} says now, and the scope goes after it:\n`) + (e.description || "(empty)") + (e.length > e.description.length ? " ..." : "") : ""; };
    pick.onchange();
    $("#scLinesOn").onchange = () => { $("#scLines").hidden = !$("#scLinesOn").checked; };
    drawLines();
    $("#scGo").onclick = send;
  }
  function buildRows(){
    const crew = Math.max(1, Math.round(+C.crew() || 1)), div = crew >= 3 ? 3 : crew;
    rows = [];
    for (const m of data.materials) {
      if (!(m.qty > 0)) continue;
      const link = MAP.mat[m.key] || null, f = factorOf(link);
      rows.push({...m, link, scQty: r2(m.qty * f)});
    }
    const lab = {};
    for (const l of data.labor) { if (!(l.hours > 0)) continue; const d = deptOf(l.task); lab[d] = (lab[d] || 0) + l.hours; }
    const order = ["frame", "pan", "powder", "pack", "install", "drive"];
    for (const d of order) { if (!lab[d]) continue;
      const k = d === "install" ? (crew >= 3 ? "install3" : crew === 2 ? "install2" : "install1") : d === "drive" ? (crew >= 3 ? "drive3" : "drive2") : d;
      const h = d === "install" || d === "drive" ? lab[d] / div : lab[d];
      if (r2(h) > 0) rows.push({labor: true, label: RATES[k].label, rate: RATES[k], scQty: r2(h), unit: "hr", man: d === "install" || d === "drive" ? r2(lab[d]) : 0}); }
  }
  function drawLines(){
    buildRows();
    const box = $("#scLines"), miss = rows.filter(r => !r.labor && !r.link);
    box.innerHTML = `<table>${rows.map((r, i) => r.labor
      ? `<tr><td>Labor: ${esc(r.label)}</td><td class="n">${r.scQty} hr${r.man ? ` <span class="hint">(${r.man} man-hrs)</span>` : ""}</td><td></td></tr>`
      : `<tr><td>${esc(r.label)}${r.part ? ` <span class="hint">${esc(r.part)}</span>` : ""}</td><td class="n">${r2(r.qty)} ${esc(r.unit)}</td>
         <td>${r.link ? `${esc(r.link.label)}${factorOf(r.link) !== 1 ? ` <span class="hint">(= ${r.scQty}${/stick/i.test(r.unit) && factorOf(r.link) > 1 ? " ft" : ""} in SquareCoil)</span>` : ""} <button type="button" class="l" data-lk="${i}">Change</button>`
           : `<span class="miss">no SquareCoil item, not sent</span> <button type="button" class="l" data-lk="${i}">Link</button><span data-sug="${i}"></span>`}
           <div data-lkbox="${i}" hidden></div></td></tr>`).join("")}</table>`
      + (miss.length ? `<div class="hint" style="margin-top:4px">${miss.length} material${miss.length > 1 ? "s" : ""} not linked yet. Link them once and every estimate after uses the link. Linking needs the admin PIN.</div>` : "")
      + `<div class="hint" style="margin-top:4px">SquareCoil prices every line from its own catalog and labor rates.</div>`;
    box.querySelectorAll("[data-lk]").forEach(b => b.onclick = () => linkBox(+b.dataset.lk));
    // suggest SquareCoil items whose code is the Eastern part number
    rows.forEach(async (r, i) => {
      if (r.labor || r.link || !r.part) return;
      try { const ms = (await api("GET", "/api/sc/materials?q=" + encodeURIComponent(r.part))).materials || [], hit = ms.find(x => String(x.code).trim() === r.part);
        const s = box.querySelector(`[data-sug="${i}"]`); if (!hit || !s) return;
        s.innerHTML = ` <button type="button" class="l">Use ${esc(hit.code)} · ${esc(hit.description.replace(/\s+/g, " "))}</button>`;
        s.querySelector("button").onclick = () => saveLink(r, hit);
      } catch (e) {}
    });
    const note = data.note + (data.manual.length ? `\n\nENTER IN SQUARECOIL BY HAND\n${data.manual.map(([l, v]) => `  ${l}: ${v}`).join("\n")}` : "")
      + (miss.length ? `\n\nMATERIALS NOT ON THE ESTIMATE (no SquareCoil item linked)\n${miss.map(r => `  ${r.label}${r.part ? " " + r.part : ""}: ${r2(r.qty)} ${r.unit}`).join("\n")}` : "");
    $("#scNote").value = `${C.app === "canopy" ? "Canopy" : "Sunshade"} estimator, sent ${new Date().toLocaleString()}.\n\n` + note;
  }
  function linkBox(i){
    const r = rows[i], b = root.querySelector(`[data-lkbox="${i}"]`); b.hidden = !b.hidden; if (b.hidden) return;
    b.innerHTML = (r.link ? `<div class="row" style="margin-top:4px"><span class="hint">SquareCoil quantity for 1 ${esc(r.unit)}:</span><input data-f type="number" step="any" min="0" value="${factorOf(r.link)}" style="width:6rem"><button type="button" data-fs>Save</button><span class="hint">e.g. 0.1 when SquareCoil sells a 10' piece and this counts feet</span></div>` : "")
      + `<div class="row" style="margin-top:4px"><input data-q value="${esc(r.part || r.label)}" style="flex:1"><button type="button" data-go>Find</button>${r.link ? `<button type="button" class="l" data-un>Unlink</button>` : ""}</div><div data-res class="hint"></div>`;
    const go = async () => { const out = b.querySelector("[data-res]"); out.textContent = "Searching SquareCoil...";
      try { const ms = (await api("GET", "/api/sc/materials?q=" + encodeURIComponent(b.querySelector("[data-q]").value.trim()))).materials || [];
        out.innerHTML = ms.length ? "" : "Nothing in SquareCoil matches. Try a shorter word, or add the item in SquareCoil first.";
        for (const x of ms) { const d = document.createElement("div"); d.className = "row"; d.style.margin = "2px 0";
          d.innerHTML = `<button type="button">Use</button><span>${esc(x.code || "")} · ${esc(x.description)}${x.cost ? ` · $${esc(x.cost)} / ${esc(x.costUom || "")}` : ""}</span>`;
          d.querySelector("button").onclick = () => saveLink(r, x); out.appendChild(d); }
      } catch (e) { out.innerHTML = `<span class="err">${esc(e.message)}</span>`; } };
    b.querySelector("[data-go]").onclick = go;
    b.querySelector("[data-q]").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); go(); } };
    const un = b.querySelector("[data-un]"); if (un) un.onclick = () => saveLink(r, null);
    const fs = b.querySelector("[data-fs]"); if (fs) fs.onclick = () => { const f = +b.querySelector("[data-f]").value; if (f > 0) saveLink(r, {id: r.link.id, label: r.link.label, keepLabel: true, factor: f}); };
    if (!r.link) go();
  }
  async function saveLink(r, x){
    let pin = window.ccpPin && window.ccpPin.get(); if (!pin && window.ccpPin) pin = await window.ccpPin.ask();
    if (!pin) { $("#scMsg").textContent = "Linking items needs the admin PIN."; return; }
    const next = {mat: {...MAP.mat}};
    next.mat[r.key] = !x ? null : x.keepLabel ? {id: x.id, label: x.label, factor: x.factor}
      : {id: x.id, label: `${x.code ? x.code + " · " : ""}${String(x.description).replace(/\s+/g, " ").trim()}`, factor: ITEM_FACTORS[x.id] || autoFactor(r.unit, x.costUom)};
    try { await api("PUT", "/api/sc/map/" + C.app, next, pin); MAP = next; drawLines(); $("#scMsg").textContent = x ? "Linked. Saved for everyone." : "Unlinked."; }
    catch (e) { if (e.status === 403 && window.ccpPin) window.ccpPin.clear(); $("#scMsg").innerHTML = `<span class="err">${esc(e.message)}</span>`; }
  }
  async function send(){
    const msg = $("#scMsg"), btn = $("#scGo"), text = $("#scText").value.trim();
    if (!text) { msg.textContent = "The scope is empty."; return; }
    const [mode, estimateId] = $("#scPick").value.split(":"), withLines = $("#scLinesOn").checked;
    const lines = withLines ? rows.filter(r => r.labor || r.link).map(r => r.labor ? {kind: "labor", laborRateId: r.rate.id, quantity: r.scQty} : {kind: "material", materialId: r.link.id, quantity: r.scQty}) : [];
    btn.disabled = true; msg.textContent = "Sending to SquareCoil...";
    try {
      const r = await api("POST", "/api/sc/send", {jobNo: jobNo(), mode, estimateId, text, lines, clearLines: mode !== "new" && $("#scClear").checked, note: $("#scNoteOn").checked ? $("#scNote").value : ""});
      const parts = [];
      if (r.cleared) parts.push(`${r.cleared} old line${r.cleared === 1 ? "" : "s"} removed`);
      if (r.sent) parts.push(`${r.sent} material and labor line${r.sent === 1 ? "" : "s"} added`);
      if (r.failed) parts.push(`${r.failed} line${r.failed === 1 ? "" : "s"} didn't go, check the estimate in SquareCoil`);
      if ($("#scNoteOn").checked) parts.push(r.noted ? "work order posted as a job note" : "the work order note didn't post");
      msg.innerHTML = `<span class="ok">Sent. ${mode === "new" ? `New estimate ${esc(r.estimate || "")}` : `Estimate ${esc(r.estimate)}`} on job ${esc(r.displayId)}${parts.length ? ": " + esc(parts.join("; ")) : ""}.</span>`;
      ests = (await api("GET", "/api/sc/estimates?jobNo=" + jobNo())).estimates || ests;
    } catch (e) { msg.innerHTML = `<span class="err">${esc(e.message)}</span>`; }
    finally { btn.disabled = false; }
  }

  function addButton(){
    const nj = document.getElementById("newJob"); if (!nj || document.getElementById("scOpen")) return;
    const b = document.createElement("button"); b.className = nj.className; b.id = "scOpen"; b.type = "button"; b.textContent = "SquareCoil";
    b.setAttribute("style", nj.getAttribute("style") || ""); b.onclick = open; nj.parentNode.insertBefore(b, nj);
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", addButton) : addButton();
  window.ccpSquareCoil = {open};
})();
