// ============================================================================
// cockpit.js - the ADMIN "Live call" tab: the same call (call-core.js) + the live cockpit
// on the right (lead score, sentiment, BANT, latency, reasoning trace, insights).
// ============================================================================
let pollTimer = null;

const COCKPIT_HOOKS = {
  startBody: () => ({ phone: $("phone").value, mode: "demo" }),
  onStart(r) {
    $("trace").innerHTML = "";
    resetCockpit();
    resetDoing(r);
    if (r.returning) {
      // The earlier summary stays on the server: anyone can type a phone number, so the page never shows it.
      addBanner("memory", `<b>Returning caller</b>${r.previous_date ? " (last call " + esc(r.previous_date) + ")" : ""}. Aira remembers the last call; the details stay in the CRM.`);
    }
    clearInterval(pollTimer);
    pollTimer = setInterval(pollLive, 1200);
  },
  turnMeta: (r) => r.sources
    ? [r.language, r.sources.length ? r.sources.length + (r.sources.length === 1 ? " source" : " sources") : ""].filter(Boolean).join(" · ")
    : (r.voice ? `voice: ${r.voice}` : ""),
  onTurn: (r) => { showTurnDetails(r); showDoing(r); },
  beforeEnd: () => clearInterval(pollTimer),
  onEnd: (r) => showSummary(r.summary, r.lead, r.portal_url),
  endedStatus: "Call ended and saved to CRM.",
  handoffText: "<b>Handed over to a human consultant.</b> Lead flagged in the CRM with full context.",
};

// Per-turn details (from the reply)
function showTurnDetails(r) {
  const L = r.latency, max = Math.max(L.total_ms, 1);
  const row = (name, ms, cls = "") => `<div class="lat-row ${cls}"><span>${name}</span><div class="bar"><div style="width:${Math.min(100, ms / max * 100)}%"></div></div><span>${ms} ms</span></div>`;
  $("latency").innerHTML = row("RAG", L.rag_ms) + row("LLM", L.llm_ms) + row("Voice", L.tts_ms || 0) + row("Total", L.total_ms, "total");
  const tok = r.tokens ? ` · ${r.tokens.in + r.tokens.out} tokens` : "";
  $("provider").textContent = `LLM: ${r.provider} · route: ${r.route || "-"}${tok} · voice: ${r.voice}${r.trace_id ? " · trace " + r.trace_id : ""}`;

  // Reasoning trace: guardrails -> RAG -> router/cache -> tools -> thought (newest turn on top)
  const step = (cls, tag, body) => `<div class="step ${cls}"><span class="tag">${tag}</span><div>${body}</div></div>`;
  let html = "";
  for (const e of r.events) {
    if (e.type === "guard") html += step("guard", "Guard", esc(e.detail));
    if (e.type === "route") html += step("route", "Route", esc(e.detail));
    if (e.type === "cache") html += step("cache", "Cache", esc(e.detail));
    if (e.type === "rag") html += step("rag", "RAG", `${esc(e.detail)} <span class="muted">· ${e.ms} ms</span>` + (e.sources.length
      ? `<div class="chips">${e.sources.map(s => `<span class="chip">${esc(s)}</span>`).join("")}</div>`
      : `<span class="res">No matching facts, so the agent must not guess</span>`));
    if (e.type === "tool") html += step("tool", "Tool", `<code>${esc(e.detail)}</code> <span class="res">${esc(JSON.stringify(e.args || {}))} → ${esc(JSON.stringify(e.result).slice(0, 220))}</span>`);
  }
  html += r.thoughts.filter(Boolean).map(t => step("thought", "Think", esc(t))).join("");
  if (!$("trace").querySelector(".turn")) $("trace").innerHTML = "";
  $("trace").insertAdjacentHTML("afterbegin", `<div class="turn">${html}</div>`);
}

// ---------------------------------------------------------------------------
// "What Aira is doing": the same turn data as the trace, said in plain words for a
// client watching the demo. Newest turn on top; score changes land on the latest turn.
// ---------------------------------------------------------------------------
const LANG_NAME = { en: "English", hi: "Hindi", hinglish: "Hinglish", kn: "Kannada", te: "Telugu" };
let doingLang = "", doingScore = null, doingBant = {};

// "02_services_pricing.md > 1. AI Voice agents - price" -> "Services pricing › AI Voice agents - price"
function docName(src) {
  const [file, section] = String(src).split(" > ");
  const doc = file.replace(/\.[a-z0-9]+$/i, "").replace(/^\d+[_-]/, "").replace(/[_-]+/g, " ");
  const name = (doc.charAt(0).toUpperCase() + doc.slice(1)).replace(/\bfaq\b/i, "FAQ");
  return section ? `${name} › ${section.replace(/^\d+\.\s*/, "")}` : name;
}

function doingLine(kind, iconName, html) {
  return `<li class="do ${kind}"><span class="do-ic">${icon(iconName)}</span><span>${html}</span></li>`;
}

function doingTool(e) {
  const a = e.args || {}, res = e.result || {};
  switch (e.detail) {
    case "save_lead_info": {
      const saved = Object.entries(a).filter(([, v]) => v).map(([k, v]) => `${k} <b>${esc(v)}</b>`);
      return saved.length ? doingLine("crm", "user", `Saved to the CRM: ${saved.join(" · ")}`) : "";
    }
    case "check_availability": return doingLine("cal", "calendar", "Checked the calendar for free demo times");
    case "book_appointment": return res.booked
      ? doingLine("cal good", "calendar", `Booked a demo for <b>${esc(res.slot)} IST</b> and created the calendar invite`)
      : doingLine("cal", "calendar", "Tried to book a time that wasn't free, so she offers others");
    case "handoff_to_human": return doingLine("warn", "user", "Handed the call to a human consultant, with the full context");
    case "search_knowledge": return doingLine("kb", "search", `Searched the documents for “${esc(a.query || "")}”`);
    default: return doingLine("kb", "sparkle", `Used ${esc(e.detail)}`);
  }
}

function showDoing(r) {
  const lines = [];
  const lang = r.language || "";
  if (lang && lang !== doingLang) {
    lines.push(doingLine("lang", "switch", doingLang
      ? `Switched to <b>${LANG_NAME[lang] || esc(lang)}</b>, the language the caller spoke`
      : `Answering in <b>${LANG_NAME[lang] || esc(lang)}</b>`));
    doingLang = lang;
  }
  for (const e of r.events || []) {
    if (e.type === "rag") {
      const docs = [...new Set((e.sources || []).map(docName))].slice(0, 3);
      lines.push(docs.length
        ? doingLine("kb", "book", `Looked up ${docs.map((d) => `<b>${esc(d)}</b>`).join(", ")}`)
        : doingLine("warn", "book", "Found nothing on this in the documents, so she won't guess"));
    }
    if (e.type === "cache") lines.push(doingLine("kb", "check", "Reused an answer she already checked, so it was instant"));
    if (e.type === "tool") lines.push(doingTool(e));
    if (e.type === "guard") lines.push(doingLine("warn", "shield", `Safety check: ${esc(e.detail)}`));
  }
  if (r.latency?.total_ms) lines.push(doingLine("time", "activity", `Replied in <b>${(r.latency.total_ms / 1000).toFixed(1)} s</b>`));
  const said = (r.customer_en || "").trim();
  const quote = said.length > 90 ? said.slice(0, 88) + "…" : said;
  if (!$("doing").querySelector(".do-turn")) $("doing").innerHTML = "";
  $("doing").insertAdjacentHTML("afterbegin", `<div class="do-turn">
    ${quote ? `<div class="do-said">Caller: “${esc(quote)}”</div>` : ""}
    <ul>${lines.filter(Boolean).join("")}</ul></div>`);
}

// From the live analysis: say why the lead score moved, on the latest turn.
function doingScoreChange(a) {
  const score = Number(a.score);
  if (isNaN(score)) return;
  const bant = a.bant || {};
  const nowClear = ["need", "budget", "authority", "timeline"].filter((k) => (bant[k] || {}).status === "clear" && (doingBant[k] || {}).status !== "clear");
  if (doingScore !== null && score !== doingScore) {
    const up = score > doingScore;
    const why = nowClear.length ? `: ${nowClear.join(" and ")} confirmed` : up ? "" : ": the caller sounded less sure";
    const ul = $("doing").querySelector(".do-turn ul");
    ul?.insertAdjacentHTML("beforeend", doingLine(up ? "score good" : "score warn", "chart",
      `Lead score <b>${doingScore} → ${score}</b>${esc(why)}`));
  }
  doingScore = score; doingBant = bant;
}

function resetDoing(r) {
  doingLang = ""; doingScore = null; doingBant = {};
  $("doing").innerHTML = "<p class='empty-line'>Listening for the caller. Each answer shows here: what Aira looked up, what she saved, and why.</p>";
  if (r && r.language) doingLang = r.language;
}

// Live analysis (polling)
async function pollLive() {
  if (!sessionId) return;
  try {
    const d = await api(`/api/call/${sessionId}/live`);
    const a = d.analysis || {};
    if (a.score === undefined) return;
    doingScoreChange(a);
    $("score").textContent = a.score;
    $("scoreBar").style.width = Math.max(0, Math.min(100, Number(a.score) || 0)) + "%";
    $("tier").textContent = a.tier; $("tier").className = "tier " + a.tier;
    $("intent").textContent = a.intent ? "Intent: " + a.intent : "";
    $("sentiment").textContent = a.sentiment || "–";
    $("sentiment").style.color = a.sentiment === "positive" ? "var(--good)" : a.sentiment === "negative" ? "var(--bad)" : "var(--text)";
    $("emotion").textContent = a.emotion ? "Emotion: " + a.emotion : "";
    $("alert").textContent = a.alert || "";
    drawSparkline(a.sentiment_history || []);
    const bant = a.bant || {};
    $("bant").innerHTML = ["need", "budget", "authority", "timeline"].map(k => {
      const b = bant[k] || {}, st = b.status || "unknown";
      return `<div class="bant-row"><span><b>${k[0].toUpperCase() + k.slice(1)}</b><span class="v" title="${esc(b.value || "")}">${esc(b.value || "—")}</span></span><span class="st st-${esc(st)}">${esc(st)}</span></div>`;
    }).join("");
    const list = (arr) => (arr || []).map(x => `<span class="chip">${esc(x)}</span>`).join("") || "<span class='muted'>—</span>";
    $("insights").className = "";
    $("insights").innerHTML = `<dl class="insights"><dt>Buying signals</dt><dd>${list(a.buying_signals)}</dd>
      <dt>Objections</dt><dd>${list(a.objections)}</dd>
      <dt>Next best action</dt><dd>${esc(a.next_best_action || "—")}</dd>
      ${a.recap ? `<dt>Customer sees</dt><dd>${esc(a.recap)}</dd>` : ""}</dl>`;
  } catch (e) { /* call may have ended */ }
}

function drawSparkline(values) {
  // Sentiment from -1 (bottom) to +1 (top), one point per customer turn.
  if (values.length < 1) { $("spark").innerHTML = ""; return; }
  const pts = values.map((v, i) => [values.length === 1 ? 100 : i * 200 / (values.length - 1), 20 - v * 18]);
  $("spark").innerHTML = `<line x1="0" y1="20" x2="200" y2="20" style="stroke:var(--border-strong)" stroke-dasharray="3" vector-effect="non-scaling-stroke"/>
    <polyline fill="none" style="stroke:var(--accent)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke" points="${pts.map(p => p.join(",")).join(" ")}"/>`;
}

function resetCockpit() {
  $("score").textContent = "–"; $("tier").textContent = "cold"; $("tier").className = "tier cold"; $("scoreBar").style.width = "0";
  ["intent", "emotion", "alert", "provider"].forEach(id => $(id).textContent = "");
  $("sentiment").textContent = "–"; $("spark").innerHTML = "";
  $("bant").innerHTML = "<p class='empty-line'>Updates after each customer turn.</p>";
  $("latency").innerHTML = "<p class='empty-line'>No turns yet.</p>";
  $("insights").className = "empty-line";
  $("insights").textContent = "Buying signals, objections and the next best action appear here.";
}

// End-of-call summary popup (internal view: score, objections, sales next steps)
function showSummary(s, lead, portalUrl) {
  const list = (arr) => (arr || []).length ? "<ul>" + arr.map(x => `<li>${esc(x)}</li>`).join("") + "</ul>" : "<p class='muted'>—</p>";
  const contact = [lead.phone, lead.email, lead.company].filter(Boolean).map(esc).join(" · ");
  $("modalBody").innerHTML = `
    <div class="m-head">
      <div><h2>Call summary</h2><p class="small muted">${esc(lead.name || "Unknown caller")}${contact ? " · " + contact : ""}</p></div>
      <span class="tier ${esc(s.tier)}">${esc(s.tier)}</span>
    </div>
    <div class="m-body">
      <p class="lead-text">${esc(s.summary)}</p>
      <div class="m-stats">
        <div><span>Lead score</span><b>${esc(s.lead_score)}</b></div>
        <div><span>Outcome</span><b>${esc(String(s.outcome || "—").replace(/_/g, " "))}</b></div>
        <div><span>Language</span><b>${esc(s.language)}</b></div>
        <div><span>Customer turns</span><b>${esc(s.turns)}</b></div>
      </div>
      ${portalUrl ? `<div class="banner booked">${icon("file")}<div><b>Customer's private summary page</b>
        <span class="muted">They can open it any time to read their own call summaries (no internal notes).</span>
        <div class="link-row"><a class="ghost-link" href="${esc(portalUrl)}" target="_blank" rel="noopener">Open page</a>
        <button class="ghost sm" id="copyPortal">${icon("copy")}Copy link</button></div></div></div>`
        : returningCaller ? `<div class="banner memory">${icon("history")}<div>Returning caller: their private summary page is the link from their first call. Staff can resend it from Sales.</div></div>` : ""}
      <div class="m-grid">
        <div><h4>Needs</h4>${list(s.customer_needs)}</div>
        <div><h4>Objections</h4>${list(s.objections)}</div>
      </div>
      <div><h4>Next steps for sales</h4>${list(s.next_steps)}</div>
      <div class="m-grid">
        <div><h4>Follow-up</h4><p>${esc(s.follow_up || "—")}</p></div>
        <div><h4>Agent feedback</h4><p>${esc(s.agent_feedback || "—")}</p></div>
      </div>
    </div>
    <div class="m-foot"><button class="primary" onclick="$('modal').classList.add('hidden')">Done</button></div>`;
  if (portalUrl) $("copyPortal").onclick = () => navigator.clipboard.writeText(location.origin + portalUrl).then(() => { $("copyPortal").innerHTML = icon("check") + "Copied"; });
  $("modal").classList.remove("hidden");
}

function loadHealth() {
  api("/api/health").then(h => {
    const keys = [h.gemini_key && "Gemini", h.groq_key && "Groq"].filter(Boolean);
    $("health").innerHTML = `LLM <b>${keys.length ? keys.join(" + ") : "no API keys"}</b> · RAG <b>${esc(h.rag_mode)}</b> · ${esc(h.rag_chunks)} chunks`;
  }).catch(() => $("health").textContent = "server not reachable");
}
