// CCP Estimators site services: the tab bar, the admin PIN, and the shared price list
// (a stand-in for the Claude page database the estimators were first built on).
(() => {
  const APP = window.CCP_APP, PIN_KEY = "ccp-admin-pin";
  try { localStorage.setItem("ccp-last-tab", APP); } catch (e) {}
  const getPin = () => { try { return sessionStorage.getItem(PIN_KEY) || ""; } catch (e) { return ""; } };
  const setPin = p => { try { p ? sessionStorage.setItem(PIN_KEY, p) : sessionStorage.removeItem(PIN_KEY); } catch (e) {} };

  // ---- tab bar ----
  const css = `.ccp-tabs{background:#10263a;color:#fff;font:600 14px Barlow,system-ui,sans-serif;position:relative;z-index:20}
.ccp-tabs .in{max-width:1320px;margin:0 auto;padding:0 16px;display:flex;gap:4px;align-items:stretch;flex-wrap:wrap}
.ccp-tabs a{color:#c9d4df;text-decoration:none;padding:10px 14px;border-bottom:3px solid transparent;letter-spacing:.04em;text-transform:uppercase}
.ccp-tabs a:hover{color:#fff}.ccp-tabs a.on{color:#fff;border-color:#d9692b}
.ccp-tabs .sp{flex:1}
.ccp-tabs button{background:transparent;color:#c9d4df;border:1px solid rgba(255,255,255,.3);border-radius:6px;font:500 13px Barlow,system-ui,sans-serif;padding:5px 10px;margin:6px 0;cursor:pointer}
.ccp-tabs button.on{color:#fff;border-color:#d9692b}
.ccp-pin{position:fixed;inset:0;background:rgba(10,20,30,.55);display:flex;align-items:center;justify-content:center;z-index:70}
.ccp-pin form{background:#fff;color:#14222e;border-radius:10px;padding:20px;width:min(340px,92vw);font:15px Barlow,system-ui,sans-serif}
.ccp-pin h4{margin:0 0 6px;font:700 18px "Barlow Condensed",sans-serif;text-transform:uppercase}
.ccp-pin input{width:100%;font:18px "IBM Plex Mono",monospace;padding:8px;margin:8px 0;border:1px solid #d7dee4;border-radius:6px}
.ccp-pin .row{display:flex;gap:8px;justify-content:flex-end}.ccp-pin .err{color:#b33a2e;font-size:13px;min-height:18px}
.ccp-pin button{border:1px solid #d7dee4;background:#fff;border-radius:6px;padding:7px 12px;font:inherit;cursor:pointer}.ccp-pin button.p{background:#d9692b;border-color:#d9692b;color:#fff}`;
  const tabs = [["canopy", "Metal canopies", "canopy.html"], ["sunshade", "Sunshades", "sunshade.html"]];
  function drawBar(){
    const n = document.createElement("nav"); n.className = "ccp-tabs"; n.setAttribute("aria-label", "Estimators");
    n.innerHTML = `<style>${css}</style><div class="in">${tabs.map(([k, t, h]) => `<a href="${h}" class="${k === APP ? "on" : ""}"${k === APP ? ' aria-current="page"' : ""}>${t}</a>`).join("")}<span class="sp"></span><button type="button" id="ccpPinBtn"></button></div>`;
    document.body.prepend(n);
    const b = n.querySelector("#ccpPinBtn");
    const label = () => { const on = !!getPin(); b.textContent = on ? "Price editing on · Lock" : "Unlock price editing"; b.classList.toggle("on", on); };
    b.addEventListener("click", async () => { if (getPin()) { setPin(""); label(); } else { await askPin(); label(); } });
    label(); window.__ccpPinLabel = label;
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", drawBar) : drawBar();

  // ---- admin PIN dialog ----
  let asking = null;
  function askPin(){
    if (asking) return asking;
    asking = new Promise(resolve => {
      const w = document.createElement("div"); w.className = "ccp-pin";
      w.innerHTML = `<form><h4>Admin PIN</h4><div>Changing shared prices, overhead or labor times needs the admin PIN.</div><input type="password" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" aria-label="Admin PIN"><div class="err"></div><div class="row"><button type="button" class="c">Cancel</button><button type="submit" class="p">Unlock</button></div></form>`;
      document.body.appendChild(w);
      const f = w.querySelector("form"), i = w.querySelector("input"), er = w.querySelector(".err");
      const done = v => { w.remove(); asking = null; if (window.__ccpPinLabel) window.__ccpPinLabel(); resolve(v); };
      w.querySelector(".c").onclick = () => done("");
      f.onsubmit = async e => { e.preventDefault(); const p = i.value.trim(); if (!p) return;
        try { const r = await fetch("/api/pin", {method: "POST", headers: {"x-ccp-pin": p}});
          if (r.ok) { setPin(p); done(p); } else { er.textContent = r.status === 403 ? "That PIN is not right." : "Could not check the PIN. Try again."; i.select(); } }
        catch (e2) { er.textContent = "No connection."; } };
      setTimeout(() => i.focus(), 0);
    });
    return asking;
  }

  // ---- Eastern snapshot: a Netlify form submission the monthly price request reads ----
  let snapTimer = null;
  function snapshot(body){
    clearTimeout(snapTimer);
    snapTimer = setTimeout(() => {
      const p = new URLSearchParams({"form-name": "pricebook-snapshot", app: APP, updated: new Date().toISOString(), data: JSON.stringify(body)});
      fetch("/__forms.html", {method: "POST", headers: {"content-type": "application/x-www-form-urlencoded"}, body: p.toString()}).catch(() => {});
    }, 15000);
  }

  // ---- shared price list (db.doc("settings/pricebook")) ----
  const listeners = new Set(); let last = "", loaded = null;
  const snapOf = d => ({exists: !!d, data: () => d, metadata: {fromCache: false, hasPendingWrites: false}});
  async function load(force){
    try {
      const r = await fetch("/api/pricebook/" + APP, {cache: "no-store", credentials: "same-origin"});
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json(), key = JSON.stringify(j.data);
      loaded = j.data;
      if (force || key !== last) { last = key; listeners.forEach(l => { try { l.next(snapOf(j.data)); } catch (e) { console.error(e); } }); }
    } catch (e) { listeners.forEach(l => l.err && l.err(e)); }
  }
  setInterval(() => { if (document.visibilityState === "visible" && listeners.size) load(); }, 60000);
  const doc = path => ({
    path,
    onSnapshot(next, err){ const l = {next, err}; listeners.add(l); load(true); return () => listeners.delete(l); },
    async set(body){
      let pin = getPin();
      if (!pin) pin = await askPin();
      if (!pin) { last = ""; setTimeout(() => load(true), 300); throw Object.assign(new Error("Price editing is locked."), {code: "locked"}); }
      const r = await fetch("/api/pricebook/" + APP, {method: "PUT", headers: {"content-type": "application/json", "x-ccp-pin": pin}, body: JSON.stringify(body)});
      if (r.status === 403) { setPin(""); if (window.__ccpPinLabel) window.__ccpPinLabel(); last = ""; setTimeout(() => load(true), 300); throw new Error("Wrong PIN"); }
      if (!r.ok) throw new Error("HTTP " + r.status);
      last = JSON.stringify(body); snapshot(body);
    }
  });
  window.claude = {use: async n => n === "db" ? {doc} : null};
  window.ccpPin = {get: getPin, ask: askPin, clear: () => { setPin(""); if (window.__ccpPinLabel) window.__ccpPinLabel(); }};
})();

// ---- Eastern Metal price request: one table, copied as a real table for Outlook (plain text as fallback) ----
(() => {
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const COLS = ["Part #", "Item", "Stock length", "Priced", "Our last price", "Last quoted", "New price"];
  function build(sections){
    const th = 'style="border:1px solid #999;padding:4px 8px;background:#1b3a52;color:#fff;text-align:left"';
    const td = 'style="border:1px solid #999;padding:4px 8px"';
    const tdr = 'style="border:1px solid #999;padding:4px 8px;text-align:right"';
    let html = `<p>Hi Mark,</p><p>Please send updated pricing on the items below. Same material and stock lengths as before. Prices before tax, please. You can fill in the New price column and send it back.</p>`;
    let text = "Hi Mark,\n\nPlease send updated pricing on the items below. Same material and stock lengths as before. Prices before tax, please.\n";
    for (const s of sections) {
      html += `<p><b>${esc(s.title)}</b>${s.quote ? " (last quote " + esc(s.quote) + ")" : ""}</p><table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:13px"><tr>${COLS.map(c => `<th ${th}>${c}</th>`).join("")}</tr>`;
      text += `\n${s.title}${s.quote ? " (last quote " + s.quote + ")" : ""}\n${COLS.join("\t")}\n`;
      for (const r of s.rows) {
        const last = r.last > 0 ? "$" + Number(r.last).toFixed(r.decimals || 2) : "need price";
        html += `<tr><td ${td}>${esc(r.pn || "")}</td><td ${td}>${esc(r.item)}</td><td ${td}>${esc(r.stock || "")}</td><td ${td}>${esc(r.unit || "")}</td><td ${tdr}>${last}</td><td ${td}>${esc(r.date || "")}</td><td ${td}></td></tr>`;
        text += [r.pn || "", r.item, r.stock || "", r.unit || "", last, r.date || "", ""].join("\t") + "\n";
      }
      html += "</table>";
    }
    const sig = ["Thank you,", "Andrew Barber", "Coastal Canvas Products", "912-236-2417"];
    html += `<p>${sig.map(esc).join("<br>")}</p>`;
    text += "\n" + sig.join("\n");
    return {html, text};
  }
  async function copy(sections, btn, io){
    const {html, text} = build(sections), label = btn.textContent;
    try {
      if (window.ClipboardItem) await navigator.clipboard.write([new ClipboardItem({"text/html": new Blob([html], {type: "text/html"}), "text/plain": new Blob([text], {type: "text/plain"})})]);
      else await navigator.clipboard.writeText(text);
      btn.textContent = "Copied. Paste into your email";
    } catch (e) { if (io) { io.hidden = false; io.value = text; io.select(); } btn.textContent = "Selected below. Press Ctrl+C"; }
    setTimeout(() => btn.textContent = label, 2500);
  }
  window.ccpEastern = {build, copy};
})();
