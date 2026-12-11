// ============================================================================
// admin.js - the ADMIN role (after the password): Live call, Knowledge, Sales dashboard,
// Quality and Users tabs. Uses $ / esc from call-core.js; adminApi() adds the login token.
// The SERVER enforces every permission; the page only hides what you can't use.
// ============================================================================
// The token lives only in this browser tab (sessionStorage): closing the tab logs you out.
let token = null;
try { token = sessionStorage.getItem("adminToken"); } catch (e) {}
function saveToken(t) {
  token = t;
  try { t ? sessionStorage.setItem("adminToken", t) : sessionStorage.removeItem("adminToken"); } catch (e) {}
}

async function adminApi(path, { method = "GET", body } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && path !== "/api/auth/login") { saveToken(null); showLogin("Session expired, please log in again."); throw new Error("Not logged in"); }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).detail || res.statusText);
  return res.json();
}

let toastTimer;
function toast(msg, bad = false) {
  const t = $("toast");
  t.textContent = msg; t.className = bad ? "bad" : "";
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add("hidden"), 4000);
}

// ---------------- Who am I (RBAC) ----------------
// The server enforces every permission; the page only hides what you can't use.
let me = null;
const can = (p) => !!me && me.permissions.includes(p);
const TABS = { live: "dashboard:read", kb: "docs:read", dash: "dashboard:read", quality: "quality:read", users: "users:manage" };
const SECTION = { live: "live", kb: "app", dash: "dash", quality: "quality", users: "users" };
const ADMIN_PARTS = ["live", "app", "dash", "quality", "users", "logout", "tabs", "health", "mode"];

function hideAdmin() {
  for (const id of ADMIN_PARTS) $(id).classList.add("hidden");
  $("who").textContent = "";
}

function showLogin(msg = "") {
  me = null;
  if (currentRole !== "admin") return;     // a 401 while the customer view is open: nothing to show
  if (sessionId) endCall();
  hideAdmin();
  $("login").classList.remove("hidden");
  setTimeout(() => $("password").focus(), 0);
  $("loginErr").textContent = msg; $("mode").textContent = ""; $("who").textContent = "";
  // wipe customer data from the page
  for (const id of ["stats", "salesCharts", "leads", "leadFilter", "appts", "calls", "qStatus", "qStats", "qChart", "qModelsN", "qEvalVer", "qEval", "qMix", "qMore", "qTraces", "qAudit", "uList"]) $(id).innerHTML = "";
  adminApi("/api/auth/config").then((c) => {
    $("googleBtn").classList.toggle("hidden", !c.google);
    $("loginForm").classList.toggle("hidden", !c.password);
    $("pwHint").classList.toggle("hidden", !c.password);
    $("orLine").classList.toggle("hidden", !(c.google && c.password));
    if (!c.google && !c.password && !msg) $("loginErr").textContent = "No sign-in method is configured. Set GOOGLE_CLIENT_ID/SECRET or ADMIN_PASSWORD in .env.";
  }).catch(() => {});
}
async function showApp() {
  // Signed in already: draw the console frame now, so it doesn't push the page across when /me answers.
  $("login").classList.add("hidden"); $("tabs").classList.remove("hidden");
  me = await adminApi("/api/auth/me");
  const nm = me.name || me.email || "";
  $("who").innerHTML = `<span class="av">${esc(nm.trim().charAt(0) || "?")}</span><span class="nm"><b title="${esc(me.email || "")}">${esc(nm)}</b><span class="role">${esc(me.role)}</span></span>`;
  $("login").classList.add("hidden"); $("logout").classList.remove("hidden"); $("tabs").classList.remove("hidden");
  for (const [tab, perm] of Object.entries(TABS)) $("tab-" + tab).classList.toggle("hidden", !can(perm));
  // Knowledge tab details
  $("uploadCard").classList.toggle("hidden", !can("docs:write"));        // upload box
  $("searchScope").querySelector("option[value=internal]").hidden = !can("search:internal");
  $("auditCard").classList.toggle("hidden", !can("audit:read"));
  let tab = "live";
  try { tab = sessionStorage.getItem("adminTab") || "live"; } catch (e) {}
  if (!can(TABS[tab])) tab = Object.keys(TABS).find((t) => can(TABS[t])) || "dash";
  showTab(tab);
}
function showTab(name) {
  for (const t of Object.keys(TABS)) {
    $(SECTION[t]).classList.toggle("hidden", name !== t);
    $("tab-" + t).classList.toggle("active", name === t);
  }
  $("mode").classList.toggle("hidden", name !== "kb");
  $("health").classList.toggle("hidden", name !== "live");
  try { sessionStorage.setItem("adminTab", name); } catch (e) {}
  const load = { live: async () => loadHealth(), kb: loadDocs, dash: loadDashboard, quality: loadQuality, users: loadUsers }[name];
  load().catch((err) => toast(err.message, true));
}

// ---------------- Sales dashboard ----------------
// Whole numbers with the user's separators: 128456 -> 128,456; 63.333 -> 63. Missing -> "–".
const fmt = (n) => n == null || isNaN(n) ? "–" : new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(n);
const humanize = (v) => String(v || "").replace(/_/g, " ");

// ---- Sales helpers ----
const tierOf = (n) => n >= 70 ? "hot" : n >= 40 ? "warm" : "cold";
// What the lead list groups by: a booked demo or a handoff beats the score tier
const leadKind = (l) => l.status === "demo_booked" ? "demo" : l.status === "needs_human" ? "human" : tierOf(Number(l.score) || 0);
const LEAD_TAG = { demo: "Demo", human: "Needs a person", hot: "Hot", warm: "Warm", cold: "Cold" };
// Indian numbers read in groups: 9876543210 -> +91 98765 43210. Anything else is shown as stored.
const fmtPhone = (p) => {
  const d = String(p || "").replace(/\D/g, ""), ten = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 10 ? d : "";
  return ten ? `+91 ${ten.slice(0, 5)} ${ten.slice(5)}` : String(p || "");
};
const initials = (n) => (n || "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("") || "?";
// "2026-12-07T14:22:17" -> "3h ago", "yesterday", "4d ago", "26 Nov"
const ago = (iso) => {
  const t = Date.parse(iso || ""); if (isNaN(t)) return "";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "just now"; if (m < 60) return m + "m ago";
  if (m < 1440) return Math.round(m / 60) + "h ago"; if (m < 2880) return "yesterday";
  if (m < 10080) return Math.round(m / 1440) + "d ago";
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};
// Demo times are stored "2026-11-27 15:00" (IST): -> "Tomorrow, 3:00 PM" / "Thu 27 Nov, 3:00 PM"
const demoWhen = (start) => {
  const t = new Date(String(start).replace(" ", "T")); if (isNaN(t)) return String(start);
  const day = new Date(t); day.setHours(0, 0, 0, 0);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((day - today) / 86400000);
  const time = t.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const date = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : t.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  return `${date}, ${time}`;
};
let leadRows = [], leadFilter = "all", leadsShowAll = false;
const LEADS_SHOWN = 8;

function renderLeads() {
  const counts = { all: leadRows.length };
  for (const l of leadRows) counts[leadKind(l)] = (counts[leadKind(l)] || 0) + 1;
  $("leadFilter").innerHTML = ["all", "hot", "demo", "human", "warm", "cold"].filter((k) => k === "all" || counts[k])
    .map((k) => `<button class="pill ${k === leadFilter ? "on" : ""}" data-lead-filter="${k}" aria-pressed="${k === leadFilter}">${k === "all" ? "All" : LEAD_TAG[k]}<span class="c">${counts[k]}</span></button>`).join("");
  const rows = leadRows.filter((l) => leadFilter === "all" || leadKind(l) === leadFilter);
  const shown = leadsShowAll ? rows : rows.slice(0, LEADS_SHOWN);
  const filled = (v) => v && !["—", "-"].includes(String(v).trim());
  $("leads").innerHTML = !leadRows.length ? "<p class='empty-line'>No leads yet. Make a call first.</p>"
    : !rows.length ? "<p class='empty-line'>No leads in this group.</p>"
    : shown.map((l) => {
      const kind = leadKind(l), named = filled(l.name);
      const meta = [l.company, fmtPhone(l.phone), ago(l.updated_at)].filter(filled).map(esc).join(" · ");
      const detail = [l.budget, l.timeline].filter(filled).map(esc).join(" · ") || "No budget or timeline yet";
      return `<div class="lead">
        <div class="ini ${named ? "" : "unk"}">${esc(named ? initials(l.name) : "?")}</div>
        <div><div class="nm ${named ? "" : "unk"}">${esc(named ? l.name : "Name not given")}</div><div class="meta" title="${meta}">${meta}</div></div>
        <div><div class="need" title="${esc(l.need || "")}">${esc(l.need || "Need not known yet")}${l.language ? `<span class="lang">${esc(l.language)}</span>` : ""}</div><div class="meta">${detail}</div></div>
        <span class="ltag ${kind}">${LEAD_TAG[kind]}${kind === "human" ? "" : (kind === "demo" ? " · " : " ") + esc(l.score ?? 0)}</span>
        ${can("leads:link") ? `<details class="lead-menu"><summary aria-label="More actions for ${esc(named ? l.name : fmtPhone(l.phone))}">${icon("more")}</summary>
          <div class="menu"><button data-link="${esc(l.id)}">${icon("copy")}Copy customer link</button><hr>
          <button class="danger-item" data-reset="${esc(l.id)}" title="Make a new link; the old one stops working">${icon("refresh")}Reset customer link</button></div></details>` : "<span></span>"}
      </div>`;
    }).join("");
  $("leadAll").classList.toggle("hidden", rows.length <= LEADS_SHOWN);
  $("leadAll").textContent = leadsShowAll ? "Show fewer" : `Show all ${rows.length} leads ↓`;
}
document.addEventListener("click", (e) => {
  const f = e.target.closest("[data-lead-filter]");
  if (f) { leadFilter = f.dataset.leadFilter; leadsShowAll = false; renderLeads(); }
  if (e.target.closest("#leadAll")) { leadsShowAll = !leadsShowAll; renderLeads(); }
  // one row menu open at a time; a click elsewhere or on a menu item closes it
  document.querySelectorAll(".lead-menu[open]").forEach((m) => { if (!m.contains(e.target) || e.target.closest(".menu button")) m.open = false; });
});

// ---- Sales charts: all drawn from the dashboard data, in black decks like the call panel ----
const SALES_LANG_NAME = { en: "English", hi: "Hindi", te: "Telugu", kn: "Kannada", hinglish: "Hinglish" };
const STAND = [   // where each lead stands, for the donut
  { k: "demo", l: "Demo booked", c: "#ffb000" }, { k: "human", l: "Needs a person", c: "#ffc547" },
  { k: "hot", l: "Hot", c: "#ff5a3d" }, { k: "warm", l: "Warm", c: "#d8d8d2" },
  { k: "cold", l: "Cold", c: "#6c6c65" }, { k: "new", l: "Not qualified yet", c: "#33332f" },
];
const leadStand = (l) => l.status === "demo_booked" ? "demo" : l.status === "needs_human" ? "human"
  : !Number(l.score) ? "new" : tierOf(Number(l.score));
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function pipelineDeck(d) {
  const s = d.stats, leads = d.leads || [], appts = d.appointments || [];
  const score = (l) => Number(l.score) || 0, demoLeads = leads.filter((l) => l.status === "demo_booked").length;
  // Each stage is a subset of the one before, so the funnel only narrows
  const stages = [
    { l: "Leads in CRM", n: leads.length, d: "Everyone who called or was added" },
    { l: "Talked", n: leads.filter((l) => score(l) > 0).length, d: "Score above 0" },
    { l: "Warm or better", n: leads.filter((l) => score(l) >= 40).length, d: "Score 40+" },
    { l: "Hot", n: leads.filter((l) => score(l) >= 70).length, d: "Score 70+" },
    { l: "Booked a demo", n: demoLeads, d: `${fmt(s.demos_booked)} demo${s.demos_booked === 1 ? "" : "s"} in all`, goal: true },
  ];
  const W = 700, H = 150, w = W / stages.length, max = Math.max(1, stages[0].n), h = (v) => Math.max(14, v / max * H);
  const bands = stages.map((x, i) => {
    const a = h(x.n), b = h((stages[i + 1] || x).n), X = i * w, t1 = (H - a) / 2, t2 = (H - b) / 2;
    const glow = x.goal ? "filter:drop-shadow(0 0 10px rgba(255,176,0,.45));" : "";
    return `<path class="sv-band" style="${glow}animation-delay:${i * 120}ms" fill="${x.goal ? "#ffb000" : `rgba(237,237,232,${(0.1 + i * 0.06).toFixed(2)})`}"
      d="M${X + 4},${t1} L${X + w},${t2} L${X + w},${H - t2} L${X + 4},${H - t1} Z"/>`;
  }).join("");
  const labels = stages.map((x, i) => `<div class="${x.goal ? "goal" : ""}"><div class="n">${fmt(x.n)}</div><div class="l">${x.l}</div>
    <div class="d">${i && max ? Math.round(x.n / max * 100) + "% · " : ""}${x.d}</div></div>`).join("");

  // Donut: where every lead stands now
  const counts = {}; leads.forEach((l) => { counts[leadStand(l)] = (counts[leadStand(l)] || 0) + 1; });
  const parts = STAND.filter((x) => counts[x.k]), C = 2 * Math.PI * 15.9;
  let off = 0;
  const ring = `<circle cx="21" cy="21" r="15.9" fill="none" stroke="#1a1a18" stroke-width="5"/>` + parts.map((x, i) => {
    const len = counts[x.k] / Math.max(1, leads.length) * C, gap = parts.length > 1 ? 0.6 : 0;
    const seg = `<circle class="seg" cx="21" cy="21" r="15.9" stroke="${x.c}" stroke-width="5" stroke-dasharray="${(len - gap).toFixed(2)} ${(C - len + gap).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" style="animation-delay:${i * 90}ms"/>`;
    off += len; return seg;
  }).join("");
  const legend = parts.map((x) => `<div><i style="background:${x.c}"></i><span>${x.l}</span><b>${counts[x.k]}</b></div>`).join("");

  // The next demo still to come; if none, the most recent one
  const now = Date.now(), at = (a) => Date.parse(String(a.start).replace(" ", "T"));
  const next = appts.filter((a) => at(a) >= now).sort((a, b) => at(a) - at(b))[0];
  const last = appts.filter((a) => at(a) < now).sort((a, b) => at(b) - at(a))[0];
  const who = (a) => esc(a.name || fmtPhone(a.phone)) + (a.topic ? ", " + esc(a.topic) : "");
  const cal = `<div class="cal">${icon("calendar")}</div>`;
  const demo = next ? `<div class="next soon">${cal}<div style="min-width:0"><div class="k">Next demo</div><div class="v" title="${who(next)}">${esc(demoWhen(next.start))} <small>· ${who(next)}</small></div></div></div>`
    : `<div class="next">${cal}<div style="min-width:0"><div class="k">No upcoming demos</div><div class="v">${last ? `<small>Last was ${esc(demoWhen(last.start))} · ${who(last)}</small>` : "<small>None booked yet</small>"}</div></div></div>`;
  const live = s.live_calls || 0;
  return `<div class="sv-hero">
      <div>
        <div class="deck-top"><span class="lamp ${live ? "on" : ""}"></span>Pipeline<span class="r ${live ? "live" : ""}">${live ? `<span class="lamp on"></span>${live} live call${live > 1 ? "s" : ""}` : `${fmt(leads.length)} leads · ${fmt(s.calls)} calls`}</span></div>
        <svg class="sv-funnel" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Pipeline funnel">${bands}</svg>
        <div class="sv-flabels">${labels}</div>
      </div>
      <div>
        <div class="deck-top">Where leads stand</div>
        ${leads.length ? `<div class="sv-donut-wrap"><div class="sv-donut"><svg viewBox="0 0 42 42" aria-hidden="true">${ring}</svg><div class="mid"><b>${fmt(leads.length)}</b><span>leads</span></div></div>
          <div class="sv-legend">${legend}</div></div>` : `<p class="sv-empty">No leads yet.</p>`}
      </div>
    </div>
    <div class="strip">${demo}
      <div><div class="k">Handed to a person</div><div class="v">${fmt(s.handoffs)}</div></div>
      <div><div class="k">Avg lead score</div><div class="v">${fmt(s.avg_score)} <small>/ 100</small></div></div>
      <div><div class="k">Avg response time</div><div class="v">${s.avg_turn_ms ? (s.avg_turn_ms / 1000).toFixed(1) + "s <small>since restart</small>" : "<small>No turns since restart</small>"}</div></div>
    </div>`;
}

function salesCharts(d) {
  const leads = d.leads || [], calls = d.calls || [], appts = d.appointments || [];
  const today = new Date(); today.setHours(0, 0, 0, 0);

  // Calls per day, last 14 days
  const perDay = {}; calls.forEach((c) => { const k = String(c.created_at || "").slice(0, 10); perDay[k] = (perDay[k] || 0) + 1; });
  const days = Array.from({ length: 14 }, (_, i) => { const x = new Date(today); x.setDate(x.getDate() - 13 + i); return x; });
  const inRange = days.reduce((a, x) => a + (perDay[dayKey(x)] || 0), 0);
  const most = Math.max(1, ...days.map((x) => perDay[dayKey(x)] || 0));
  const bars = days.map((x, i) => { const v = perDay[dayKey(x)] || 0;
    return `<div class="b" title="${x.toDateString()}: ${v} call${v === 1 ? "" : "s"}">${v ? `<span class="num">${v}</span>` : ""}<div class="col ${v ? "has" : ""}" style="height:${v / most * 120}px;animation-delay:${i * 35}ms"></div></div>`; }).join("");
  const dayLabels = days.map((x, i) => `<span>${x.getDate()}${i === 0 || x.getDate() === 1 ? " " + x.toLocaleString(undefined, { month: "short" }) : ""}</span>`).join("");

  // Score spread: one dot per lead; dots with the same score stack up
  const stackAt = {}, zeros = leads.filter((l) => !Number(l.score)).length;
  const dots = leads.map((l, i) => {
    const sc = Math.max(0, Math.min(100, Number(l.score) || 0)), k = Math.round(sc / 4); stackAt[k] = (stackAt[k] || 0) + 1;
    const c = l.status === "demo_booked" ? "#ffb000" : sc >= 70 ? "#ff5a3d" : sc >= 40 ? "#d8d8d2" : sc > 0 ? "#6c6c65" : "#3a3a36";
    return `<span class="sv-pt" title="${esc(l.name || fmtPhone(l.phone))}: score ${sc}" style="left:${Math.min(98, Math.max(2, sc))}%;bottom:${40 + Math.min(5, stackAt[k] - 1) * 13}px;background:${c};animation-delay:${i * 40}ms"></span>`;
  }).join("");

  // How calls ended, from each call's summary
  const OUT = { needs_follow_up: ["Needs follow-up", "#d8d8d2"], interested: ["Interested", "#6cbf78"], demo_booked: ["Demo booked", "#ffb000"],
                not_interested: ["Not interested", "#5a5a54"], handoff: ["Handed to a person", "#ffc547"] };
  const outs = {}; calls.forEach((c) => { const o = (c.summary || {}).outcome || "other"; outs[o] = (outs[o] || 0) + 1; });
  const outList = Object.entries(outs).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ n, l: (OUT[k] || [humanize(k)])[0].replace(/^./, (m) => m.toUpperCase()), c: (OUT[k] || [0, "#9a9a92"])[1] }));
  const outTotal = Math.max(1, calls.length);

  // Languages the leads spoke
  const langs = {}; leads.forEach((l) => { const k = SALES_LANG_NAME[l.language] || (l.language ? humanize(l.language) : "Not detected"); langs[k] = (langs[k] || 0) + 1; });
  const langList = Object.entries(langs).sort((a, b) => (a[0] === "Not detected") - (b[0] === "Not detected") || b[1] - a[1]);
  const langMax = Math.max(1, ...langList.map((x) => x[1]));

  // Demo timeline: from the first demo (or two weeks ago) to a week past the last one or today
  const at = (a) => new Date(String(a.start).replace(" ", "T"));
  const times = appts.map(at).filter((x) => !isNaN(x));
  const from = new Date(Math.min(days[0], ...times)), to = new Date(Math.max(Date.now() + 86400000, ...times.map((x) => +x + 86400000)));
  const pos = (t) => ((t - from) / (to - from) * 100).toFixed(2);
  const perDemoDay = {};
  const pins = appts.map((a) => { const t = at(a); if (isNaN(t)) return ""; const k = dayKey(t); perDemoDay[k] = (perDemoDay[k] || 0) + 1;
    return `<span class="pin ${t >= Date.now() ? "soon" : ""}" title="${esc(demoWhen(a.start))} · ${esc(a.name || fmtPhone(a.phone))}" style="left:${pos(t)}%;top:${26 - Math.min(2, perDemoDay[k] - 1) * 20}px"></span>`; }).join("");
  const ticks = [from, new Date((+from + +to) / 2)].map((t) => `<span class="tick" style="left:${pos(t)}%">${t.toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>`).join("");
  const upcoming = times.filter((t) => t >= Date.now()).length;
  const hotNoDemo = leads.filter((l) => leadStand(l) === "hot").length;
  const demoNote = !appts.length ? "No demos booked yet."
    : upcoming ? `<b>${upcoming} coming up.</b> ${appts.length - upcoming} already happened.`
    : `All ${appts.length} demos have passed.${hotNoDemo ? ` <b>Book the next one:</b> ${hotNoDemo} hot lead${hotNoDemo > 1 ? "s have" : " has"} no demo yet.` : ""}`;

  return `<div class="deck sv-c7"><h3>Calls per day</h3><div class="hs">Last 14 days · ${fmt(inRange)} call${inRange === 1 ? "" : "s"}</div>
      <div class="sv-bars">${bars}</div><div class="sv-days">${dayLabels}</div></div>
    <div class="deck sv-c5"><h3>Lead score spread</h3><div class="hs">Each dot is a lead${zeros ? ` · ${zeros} scored 0` : ""}</div>
      <div class="sv-spread"><div class="sv-zones"><i></i><i></i><i></i></div>${dots}
        ${[0, 40, 70, 100].map((v) => `<span class="sv-axis" style="left:${v}%">${v}</span>`).join("")}
        <span class="sv-zone" style="left:20%">Cold</span><span class="sv-zone" style="left:55%">Warm</span><span class="sv-zone" style="left:85%;color:#ff8a70">Hot</span></div></div>
    <div class="deck sv-c6"><h3>How calls ended</h3><div class="hs">From each call's summary</div>
      ${calls.length ? `<div class="sv-stack">${outList.map((o, i) => `<i style="flex:${o.n};background:${o.c};animation-delay:${i * 100}ms" title="${esc(o.l)}: ${o.n}">${o.n}</i>`).join("")}</div>
      <div class="sv-keys">${outList.map((o) => `<span style="--c:${o.c}">${esc(o.l)} ${Math.round(o.n / outTotal * 100)}%</span>`).join("")}</div>` : `<p class="sv-empty">No calls yet.</p>`}
      <h3 style="margin-top:26px">Languages</h3>
      ${langList.map(([l, n], i) => `<div class="sv-lang"><span>${esc(l)}</span><div class="t"><i style="width:${n / langMax * 100}%;animation-delay:${i * 80}ms;${l === "Not detected" ? "background:#3a3a36" : ""}"></i></div><span class="v">${n}</span></div>`).join("") || `<p class="sv-empty">No leads yet.</p>`}</div>
    <div class="deck sv-c6"><h3>Demos</h3><div class="hs">${fmt(appts.length)} booked</div>
      <div class="sv-tl"><div class="rail"></div>${ticks}${pins}<span class="today" style="left:calc(${pos(new Date())}% - 1px)"><span>Today</span></span></div>
      <p class="sv-note">${demoNote}</p></div>`;
}

async function loadDashboard() {
  const d = await adminApi("/api/admin/dashboard");
  const s = d.stats;
  $("stats").innerHTML = pipelineDeck(d);
  $("salesCharts").innerHTML = salesCharts(d);
  leadRows = d.leads; renderLeads();

  // Only allow http(s) links, so a bad value can't become a javascript: link.
  const safeLink = (u) => /^https?:\/\//i.test(u || "") ? esc(u) : "#";
  $("appts").innerHTML = d.appointments.length ? d.appointments.map(a =>
    `<div class="summary-card appt"><span class="appt-date">${icon("calendar")}</span><div><b>${esc(a.start)} IST</b>
     <span class="small muted">${esc(a.name || a.phone)} · ${esc(a.topic)}</span>
     <a class="small" href="${safeLink(a.link)}" target="_blank" rel="noopener">Open in Google Calendar</a></div></div>`).join("")
    : "<p class='empty-line'>No demos booked yet.</p>";

  $("calls").innerHTML = d.calls.length ? d.calls.map(c => {
    const s = c.summary || {};
    return `<div class="summary-card">
      <div class="sc-head"><b>${esc(c.name || c.phone)}</b><span>${esc(c.created_at)}</span></div>
      ${s.summary ? `<p>${esc(s.summary)}</p>` : ""}
      <div class="sc-meta"><span class="tier ${esc(s.tier || "cold")}">${esc(s.tier || "cold")}</span>
      <span class="chip">Score ${esc(s.lead_score ?? 0)}</span>${s.outcome ? `<span class="chip">${esc(humanize(s.outcome))}</span>` : ""}${s.language ? `<span class="chip">${esc(s.language)}</span>` : ""}</div>
      ${(s.next_steps || []).length ? `<div class="sc-next">Next: ${s.next_steps.map(esc).join(" · ")}</div>` : ""}
      <details><summary>Transcript</summary><div class="transcript">
        ${(c.transcript || []).map(t => `<div><b>${t.who === "agent" ? "Aira" : "Customer"}:</b> ${esc(t.text)}</div>`).join("")}</div></details>
    </div>`;
  }).join("") : "<p class='empty-line'>No calls yet.</p>";
}

$("pwToggle").onclick = () => {
  const show = $("password").type === "password";
  $("password").type = show ? "text" : "password";
  $("pwToggle").textContent = show ? "Hide" : "Show";
  $("pwToggle").setAttribute("aria-label", show ? "Hide password" : "Show password");
  $("password").focus();
};

$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginErr").textContent = "";
  try {
    // trim(): a pasted password often carries a space or line break at the end.
    const r = await adminApi("/api/auth/login", { method: "POST", body: { password: $("password").value.trim() } });
    saveToken(r.token); $("password").value = ""; $("password").type = "password"; $("pwToggle").textContent = "Show"; showApp();
  } catch (err) {
    $("loginErr").textContent = err.message === "Wrong password"
      ? "Wrong password. If your browser filled it in, click Show to check it, or clear it and paste the value from .env."
      : err.message;
  }
});
$("logout").onclick = async () => {
  if (sessionId) await endCall();
  try { await adminApi("/api/auth/logout", { method: "POST" }); } catch (e) {}
  saveToken(null); goRole("");
};

// ---------------- Document lists ----------------
let maxUploadMb = 50;
const kb = (n) => n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(1) + " MB";

// Long file names differ at the end (v12_final.pdf), so cut the middle, not the end.
const midTrim = (n, max = 44) => n.length <= max ? n : n.slice(0, max - 18) + "…" + n.slice(-17);

async function loadDocs() {
  const r = await adminApi("/api/admin/documents");
  maxUploadMb = r.max_upload_mb || maxUploadMb;     // the server's MAX_UPLOAD_MB setting
  $("maxMb").textContent = maxUploadMb;
  $("mode").innerHTML = `Search · public <b>${esc(r.search_mode.public)}</b> · internal <b>${esc(r.search_mode.internal)}</b>`;
  $("internalCard").classList.toggle("hidden", !can("search:internal"));
  for (const scope of ["public", "internal"]) {
    const docs = r.documents[scope];
    $("list-" + scope).innerHTML = docs.length ? `<table>
      <thead><tr><th>File</th><th class="num">Size</th><th class="num">Chunks</th><th></th></tr></thead><tbody>
      ${docs.map(d => `<tr>
        <td class="name"><a data-view="${esc(d.name)}" data-scope="${scope}" title="${esc(d.name)}">${icon("file")}${esc(midTrim(d.name))}</a></td>
        <td class="num muted">${kb(d.size)}</td><td class="num">${d.chunks}</td>
        <td class="num">${can("docs:write") ? `<button class="del" data-del="${esc(d.name)}" data-scope="${scope}">Delete</button>` : ""}</td>
      </tr>`).join("")}</tbody></table>` : `<p class="empty-line">No documents yet.</p>`;
  }
}

document.addEventListener("click", async (e) => {
  const del = e.target.closest("[data-del]"), view = e.target.closest("[data-view]");
  const link = e.target.closest("[data-link]"), reset = e.target.closest("[data-reset]");
  if (link || reset) {
    // Customer's private "my calls" link, to send by SMS / WhatsApp / email.
    const id = (link || reset).dataset.link || reset.dataset.reset;
    if (reset && !confirm("Make a new link for this customer? The old link will stop working.")) return;
    try {
      const r = await adminApi(`/api/admin/leads/${encodeURIComponent(id)}/portal-link`, { method: "POST", body: { reset: !!reset } });
      const url = location.origin + r.path;
      try { await navigator.clipboard.writeText(url); toast(reset ? "New link copied. The old one no longer works." : "Customer link copied"); }
      catch (err) { prompt("Copy the customer's link:", url); }
    } catch (err) { toast(err.message, true); }
    return;
  }
  if (del) {
    const { del: name, scope } = del.dataset;
    if (!confirm(`Delete ${name} from ${scope}? This can't be undone.`)) return;
    try {
      await adminApi(`/api/admin/documents/${scope}/${encodeURIComponent(name)}`, { method: "DELETE" });
      toast(`Deleted ${name}`); loadDocs();
    } catch (err) { toast(err.message, true); }
  } else if (view) {
    const { view: name, scope } = view.dataset;
    try {
      const r = await adminApi(`/api/admin/documents/${scope}/${encodeURIComponent(name)}`);
      $("previewName").textContent = r.name;
      $("previewBadge").innerHTML = `<span class="badge ${scope}">${scope === "public" ? "Public" : "Internal"}</span>`;
      $("previewText").textContent = r.text;
      $("preview").showModal();
    } catch (err) { toast(err.message, true); }
  }
});

// ---------------- Upload ----------------
const drop = $("drop");
drop.onclick = () => $("file").click();
drop.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("file").click(); } };
$("file").onchange = () => { uploadFiles([...$("file").files]); $("file").value = ""; };
drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
drop.addEventListener("dragleave", () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); uploadFiles([...e.dataTransfer.files]); });

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(new Error("Could not read the file"));
    r.readAsDataURL(file);
  });
}

async function uploadFiles(files) {
  const scope = document.querySelector("input[name=scope]:checked").value;
  for (const f of files) {
    const line = document.createElement("div");
    line.textContent = `Uploading ${f.name} to ${scope}…`;
    $("queue").prepend(line);
    try {
      if (f.size > maxUploadMb * 1024 * 1024) throw new Error(`larger than ${maxUploadMb} MB`);
      const r = await adminApi("/api/admin/documents", { method: "POST",
        body: { filename: f.name, content_b64: await toBase64(f), scope } });
      line.className = "ok";
      line.innerHTML = icon("check") + esc(`${r.name} added to ${r.scope} · ${r.chunks} chunks${r.replaced ? " · replaced old version" : ""}`);
    } catch (err) {
      line.className = "bad";
      line.innerHTML = icon("x") + esc(`${f.name}: ${err.message}`);
    }
  }
  loadDocs();
}

// ---------------- Search ----------------
$("searchForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("hits").innerHTML = `<p class="empty-line">Searching…</p>`;
  try {
    const r = await adminApi("/api/admin/search", { method: "POST", body: { query: $("q").value, scope: $("searchScope").value } });
    $("hits").innerHTML = r.hits.length ? r.hits.map(h => `<div class="hit">
        <div class="src"><span>${esc(h.source)}</span><span>score ${h.score}</span></div>
        <pre>${esc(h.text)}</pre></div>`).join("")
      : `<p class="empty-line">Nothing relevant found in ${esc(r.scope)} (${esc(r.mode)} search).</p>`;
  } catch (err) { $("hits").innerHTML = `<p class="err-box">${esc(err.message)}</p>`; }
});

// ---------------- Quality: observability + evals ----------------
const pct = (x) => Math.round((x || 0) * 100) + "%";

// A voice reply slower than this feels broken on a call: the "slowest 5%" number turns red above it.
const SLOW_REPLY_MS = 8000;
const secs = (ms) => ms >= 100000 ? (ms / 1000).toFixed(0) : (ms / 1000).toFixed(1);
const pctOf = (xs, p) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.round(p * (s.length - 1)))]; };
const qRow = (name, value, width, cls = "", title = "") =>
  `<div class="q-row"><span class="nm" title="${esc(title || name)}">${esc(name)}</span><div class="q-track ${cls}"><i style="width:${Math.max(width, 2)}%"></i></div><span class="v">${esc(value)}</span></div>`;

// Reply time over the recent turns, oldest on the left: each point is a group of turns (median and 95th percentile).
function qChart(turns) {
  const pts = turns.filter((x) => (x.kind || "turn") === "turn" && x.total_ms != null).reverse();
  if (pts.length < 4) return `<p class="empty-line">The chart appears after a few more turns.</p>`;
  const groups = Math.min(24, Math.floor(pts.length / 2)), size = pts.length / groups, rows = [];
  for (let g = 0; g < groups; g++) {
    const ms = pts.slice(Math.round(g * size), Math.round((g + 1) * size)).map((x) => x.total_ms);
    rows.push({ p50: pctOf(ms, 0.5), p95: pctOf(ms, 0.95) });
  }
  const step = [1, 2, 3, 5, 10, 15, 20, 30, 40, 60, 90, 120].find((s) => s * 2000 >= Math.max(...rows.map((r) => r.p95))) || 60;
  const top = step * 2000, W = 1000, H = 190, pad = 6;
  const y = (ms) => (pad + (1 - ms / top) * (H - 2 * pad)).toFixed(1);
  const line = (k) => rows.map((r, i) => `${(i / (rows.length - 1) * W).toFixed(1)},${y(r[k])}`).join(" ");
  const when = (x) => (x.created_at || "").slice(5, 16).replace("T", " ");
  return `<div class="q-chart">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Reply time across the last ${pts.length} turns">
      ${[0, 1, 2].map((i) => `<line x1="0" x2="${W}" y1="${y(i * step * 1000)}" y2="${y(i * step * 1000)}" stroke="var(--border)" vector-effect="non-scaling-stroke"/>`).join("")}
      <polyline points="${line("p95")}" fill="none" stroke="var(--faint)" stroke-width="1.5" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/>
      <polyline points="${line("p50")}" fill="none" stroke="var(--amber)" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    </svg>
    ${[0, 1, 2].map((i) => `<span class="yl" style="top:${(y(i * step * 1000) / H * 190).toFixed(1)}px">${i * step}s</span>`).join("")}
    <span class="xl" style="left:0">${esc(when(pts[0]))}</span><span class="xl" style="right:44px">${esc(when(pts[pts.length - 1]))}</span>
  </div>`;
}

async function loadQuality() {
  if (!$("qStats").innerHTML) {      // first load: placeholders the size of the real thing
    $("qStats").innerHTML = ["Typical reply time", "Slowest 5% of replies", "Evals passing"]
      .map((l) => `<div class="q-hero skel"><div class="l">${l}</div><div class="n">–</div><div class="d">&nbsp;</div></div>`).join("");
  }
  const [q, tr] = await Promise.all([adminApi("/api/admin/quality"), adminApi("/api/admin/traces?limit=200")]);
  const t = q.traces, e = q.eval, s = e && e.summary;
  const evalOk = !s || s.passed === s.total;
  const slow = t.turns && t.p95_ms > SLOW_REPLY_MS;

  // One sentence on whether anything needs attention
  const watch = [];
  if (s && !evalOk) watch.push(`${s.total - s.passed} eval${s.total - s.passed > 1 ? "s" : ""} failing`);
  if (slow) watch.push(`the slowest 5% of replies take ${secs(t.p95_ms)}s`);
  if (t.errors) watch.push(`${t.errors} turn${t.errors > 1 ? "s" : ""} hit an error`);
  const status = !t.turns ? "No turns yet. Place a call from Live call to see how Aira performs."
    : !watch.length ? "Healthy. Replies are quick, evals pass and there are no errors."
    : `${evalOk ? "Healthy overall, but " : "Needs attention: "}${watch.length > 1 ? watch.slice(0, -1).join(", ") + " and " + watch.at(-1) : watch[0]}.`;
  $("qStatus").className = "q-status" + (!t.turns || !watch.length ? "" : evalOk ? " watch" : " bad");
  $("qStatus").innerHTML = `<span class="dot"></span><span>${esc(status)}</span>` +
    (watch.length ? `<button class="link-btn" onclick="$('qTurnsCard').scrollIntoView({behavior:'smooth'})">See recent turns →</button>` : "");

  // The three numbers that matter
  const hero = (label, n, unit, note, cls = "") =>
    `<div class="q-hero"><div class="l">${label}</div><div class="n">${n}${unit ? `<small>${unit}</small>` : ""}</div><div class="d ${cls}">${note}</div></div>`;
  $("qStats").innerHTML = !t.turns
    ? hero("Typical reply time", "–", "", "No turns yet") + hero("Slowest 5% of replies", "–", "", "No turns yet")
    : hero("Typical reply time", secs(t.p50_ms), "s", `Median of ${fmt(t.turns)} turns`) +
      hero("Slowest 5% of replies", secs(t.p95_ms), "s", slow ? `Over the ${SLOW_REPLY_MS / 1000}s target` : `Within the ${SLOW_REPLY_MS / 1000}s target`, slow ? "bad" : "good");
  $("qStats").innerHTML += s
    ? hero("Evals passing", s.passed, "/ " + s.total, `Last run ${esc(s.date.slice(0, 16))}`, evalOk ? "" : "bad")
    : hero("Evals passing", "–", "", "No eval run yet");

  $("qChart").innerHTML = qChart(tr.traces);

  // Models: the same model from different providers counts once; the provider shows on hover
  const models = {};
  for (const [k, v] of Object.entries(t.models || {})) {
    if (k === "none") continue;
    const name = k.split("/").slice(-1)[0], m = models[name] ||= { n: 0, via: [] };
    m.n += v; m.via.push(`${k.split("/")[0]} ${v}`);
  }
  const ranked = Object.entries(models).sort((a, b) => b[1].n - a[1].n), most = ranked.length ? ranked[0][1].n : 1;
  const noModel = (t.models || {}).none || 0;
  $("qModelsN").textContent = t.turns ? `${fmt(t.turns)} turns` : "";
  $("qMix").innerHTML = ranked.length
    ? ranked.slice(0, 6).map(([name, m]) => qRow(name, fmt(m.n), m.n / most * 100, "", `${name} · ${m.via.join(", ")}`)).join("") +
      `<p class="q-note">The same model from different providers counts once. Hover for the provider.${ranked.length > 6 ? ` ${ranked.length - 6} more models not shown.` : ""}${noModel ? ` ${noModel} turn${noModel > 1 ? "s" : ""} answered without a model (cache or a fixed reply).` : ""}</p>`
    : `<p class="empty-line">No model has answered yet.</p>`;

  // Evals by category
  $("qEvalVer").innerHTML = s ? `<code>${esc(s.prompt_version)}</code>` : "";
  $("qEval").innerHTML = !s ? `<p class="empty-line">No eval run yet. Run <code>python evals/run.py</code> on the server.</p>` :
    Object.entries(s.by_category || {}).map(([cat, v]) => {
      const [p, n] = String(v).split("/").map(Number);
      return qRow(humanize(cat).replace(/^./, (c) => c.toUpperCase()), v, n ? p / n * 100 : 0, p === n ? "pass" : "fail");
    }).join("") +
    e.cases.filter((c) => !c.pass).map((c) => `<div class="q-fail"><b>${esc(c.id)} failed</b>
      ${c.checks.filter((x) => !x.pass).map((x) => `<div class="muted">${esc(x.check)}: ${esc(x.detail)}</div>`).join("")}
      ${c.reply ? `<div>“${esc(c.reply)}”</div>` : ""}</div>`).join("") +
    ((e.history || []).length > 1 ? `<p class="q-note">Pass rate over the last ${e.history.length} runs: ${e.history.map((h) => pct(h.pass_rate)).join(" → ")}</p>` : "");

  // Everything else, folded away
  const top = (obj) => Object.entries(obj || {}).sort((a, b) => b[1] - a[1]);
  const routes = top(t.routes), guards = top(t.guard_hits), cost = t.total_cost_usd || 0;
  const mini = (label, v, sub) => `<div><div class="l">${label}</div><div class="v">${v}</div><div class="s">${sub}</div></div>`;
  $("qMore").innerHTML = `<div class="q-minis">
    ${mini("Routes", routes.length ? `${esc(humanize(routes[0][0]))} ${fmt(routes[0][1])}` : "–", routes.slice(1).map(([k, v]) => `${esc(humanize(k))} ${fmt(v)}`).join(" · ") || "&nbsp;")}
    ${mini("Avg tokens per turn", fmt(t.avg_tokens), `${fmt(t.turns)} turns traced`)}
    ${mini("LLM cost", cost ? "$" + cost.toFixed(cost < 1 ? 4 : 2) : "Free", cost ? "Priced models only" : "No priced models used")}
    ${mini("Errors", fmt(t.errors), t.turns ? `${(t.errors / t.turns * 100).toFixed(1)}% of turns` : "&nbsp;")}
    ${mini("Guardrail hits", fmt(guards.reduce((a, [, v]) => a + v, 0)), guards.map(([k, v]) => `${esc(humanize(k))} ${fmt(v)}`).join(" · ") || "None")}
    ${mini("Answer cache", pct(t.cache_hit_rate), `${fmt(q.cache.entries)} entries · ${fmt(q.cache.hits)} hits · ${fmt(q.cache.semantic_hits)} semantic since restart`)}
    ${mini("Prompt versions", fmt(Object.keys(t.prompt_versions || {}).length), top(t.prompt_versions).slice(0, 1).map(([k, v]) => `Most used <code>${esc(k)}</code>, ${fmt(v)} turns`).join("") || "&nbsp;")}
  </div>`;

  const recent = tr.traces.slice(0, 40);
  $("qTraces").innerHTML = recent.length ? `<table><thead><tr><th>Time</th><th>Customer said</th><th>Route</th><th>Model</th><th class="num">ms</th><th class="num">Tokens</th><th>Guard</th></tr></thead><tbody>
    ${recent.map(x => `<tr class="click" data-trace="${esc(x.id)}"><td class="muted">${esc((x.created_at || "").slice(11))}</td>
      <td>${esc((x.input || "").slice(0, 60))}</td><td><span class="chip">${esc(x.route)}</span>${x.cache_hit ? '<span class="chip">cache</span>' : ""}</td>
      <td class="small">${esc((x.model || "").split("/").slice(-1)[0])}</td><td class="num">${x.total_ms}</td>
      <td class="num">${(x.input_tokens || 0) + (x.output_tokens || 0)}</td>
      <td class="small">${(x.guard || []).map(g => esc(g.rule)).join(", ")}${x.error ? ' <span class="fail">error</span>' : ""}</td></tr>`).join("")}</tbody></table>`
    : "<p class='empty-line'>No turns yet. Place a call from Live call.</p>";

  if (can("audit:read")) {
    const a = await adminApi("/api/admin/audit?limit=50");
    $("qAudit").innerHTML = a.audit.length ? `<table><thead><tr><th>Time</th><th>Who</th><th>Role</th><th>Action</th><th>Detail</th></tr></thead><tbody>
      ${a.audit.map(x => `<tr><td class="muted" style="white-space:nowrap">${esc(x.created_at)}</td><td>${esc(x.actor)}</td><td><span class="role">${esc(x.role)}</span></td>
        <td><span class="chip">${esc(x.action)}</span></td><td class="small">${esc(x.detail)}</td></tr>`).join("")}</tbody></table>`
      : "<p class='empty-line'>Nothing logged yet.</p>";
  }
}

async function showTrace(id) {
  const t = await adminApi(`/api/admin/traces/${encodeURIComponent(id)}`);
  const total = Math.max(t.total_ms, 1);
  let offset = 0;
  const spans = t.spans.map(s => {
    const left = Math.min(offset / total * 100, 100); offset += s.ms;
    return `<div class="span"><span>${esc(s.name)}${s.step !== undefined ? " " + esc(s.step) : ""}${s.tool ? " · " + esc(s.tool) : ""}</span>
      <div class="track"><i style="left:${left}%;width:${Math.min(s.ms / total * 100, 100 - left)}%"></i></div><span class="muted">${s.ms} ms</span></div>`;
  }).join("");
  $("previewName").textContent = `Trace ${t.id}`;
  $("previewBadge").innerHTML = `<span class="chip">${esc(t.route)}</span>${t.cache_hit ? '<span class="chip">cache hit</span>' : ""}`;
  $("previewText").innerHTML = `<div class="kv">
      <b>Customer</b><span>${esc(t.input)}</span><b>Aira</b><span>${esc(t.output)}</span>
      <b>Prompt</b><span><code>${esc(t.prompt_version)}</code></span><b>Model</b><span>${esc(t.model)}</span>
      <b>Tokens</b><span>${t.input_tokens} in · ${t.output_tokens} out · $${(t.cost_usd || 0).toFixed(5)}</span>
      <b>Facts used</b><span>${(t.sources || []).map(esc).join("<br>") || "—"}</span></div>
    <h3>Where the ${t.total_ms} ms went</h3>${spans}
    ${t.guard.length ? `<h3>Guardrails</h3>` + t.guard.map(g => `<div class="small">${esc(g.stage)} · <b>${esc(g.rule)}</b> → ${esc(g.action)} ${esc(g.detail)}</div>`).join("") : ""}
    ${t.tools.length ? `<h3>Tools</h3><pre class="json">${esc(JSON.stringify(t.tools, null, 2))}</pre>` : ""}
    <h3>LLM calls</h3><pre class="json">${esc(JSON.stringify(t.llm_calls, null, 2))}</pre>
    ${t.error ? `<p class="err-box">${esc(t.error)}</p>` : ""}`;
  $("preview").showModal();
}
document.addEventListener("click", (e) => {
  const row = e.target.closest("[data-trace]");
  if (row) showTrace(row.dataset.trace).catch((err) => toast(err.message, true));
});

// ---------------- Users (admin only) ----------------
let userRows = [];
async function loadUsers() {
  const r = await adminApi("/api/admin/users");
  userRows = r.users;
  $("uList").innerHTML = r.users.length ? `<table><thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead><tbody>
    ${r.users.map((u, i) => `<tr><td><b style="font-weight:500">${esc(u.email)}</b></td><td>${esc(u.name || "—")}</td><td><span class="role">${esc(u.role)}</span></td>
      <td><span class="status-dot ${u.active ? "" : "off"}">${u.active ? "Active" : "Inactive"}</span></td><td class="muted">${esc(u.last_login || "Never")}</td>
      <td class="num"><button class="ghost sm" data-edit-user="${i}">Edit</button></td></tr>`).join("")}</tbody></table>`
    : "<p class='empty-line'>No users yet. Add one above, or list an email in ADMIN_EMAILS to bootstrap the first admin.</p>";
  $("uRoles").innerHTML = `<div class="role-perms">` + Object.entries(r.roles).map(([role, perms]) =>
    `<span><span class="role">${esc(role)}</span></span><div>${perms.map(p => `<span class="chip">${esc(p)}</span>`).join("")}</div>`).join("") + `</div>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-edit-user]");
  if (!b) return;
  const u = userRows[Number(b.dataset.editUser)];
  $("uEmail").value = u.email; $("uName").value = u.name || ""; $("uRole").value = u.role; $("uActive").checked = !!u.active;
  $("uEmail").focus();
});
$("userForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await adminApi("/api/admin/users", { method: "POST", body: { email: $("uEmail").value.trim(), name: $("uName").value.trim(),
      role: $("uRole").value, active: $("uActive").checked } });
    toast("User saved"); $("userForm").reset(); $("uActive").checked = true; loadUsers();
  } catch (err) { toast(err.message, true); }
});
