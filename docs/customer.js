// ============================================================================
// customer.js - the CUSTOMER role: the call + a live "Chat summary" panel.
// The server runs these calls in mode "customer" and never sends internal data
// (score, reasoning, sources, objections). The summary panel shows:
//   during the call  a short recap written for the customer (GET /api/call/{id}/recap),
//                    plus any demo that was booked
//   after the call   the customer's summary, next steps, demo and private summary link
// ============================================================================
let recapTimer = null;
let recapTurns = 0;            // customer turns so far (to know when a recap is due)
let bookings = [];

const CUSTOMER_HOOKS = {
  startBody() {
    const phone = $("phone").value.trim();
    if (phone.replace(/\D/g, "").length < 4) { $("phone").focus(); throw new Error("please enter your phone number"); }
    return { phone, mode: "customer" };    // customer mode: the server sends no internal data
  },
  onStart(r) {
    if (r.returning) addBanner("memory", "<b>Welcome back.</b> Aira remembers your last call.");
    recapTurns = 0; bookings = [];
    renderLiveSummary({ recap: "", points: [] });
    clearInterval(recapTimer);
    recapTimer = setInterval(refreshRecap, 2500);
  },
  onTurn(r) {
    recapTurns++;
    if (r.booking) bookings.push(r.booking);
  },
  beforeEnd() { clearInterval(recapTimer); $("sumBody").innerHTML = `<p class="muted">Writing your call summary…</p>`; },
  handoffText: "<b>An Aira AI consultant will call you back shortly.</b>",
  endedStatus: "Call ended. Thank you for calling Aira AI!",
  onEnd: (r) => showFinalSummary(r),
};

async function refreshRecap() {
  if (!sessionId) return;
  try {
    const r = await api(`/api/call/${sessionId}/recap`);
    renderLiveSummary(r);
  } catch (e) { /* the call may just have ended */ }
}

function bookingHtml(list) {
  return list.map(b => `<div class="banner booked">${icon("calendar")}<div><b>Demo booked</b>
    <span class="muted">${esc(b.slot || b.start)} IST</span>
    <a href="${safeLink(b.calendar_link || b.link)}" target="_blank" rel="noopener">Add to Google Calendar</a></div></div>`).join("");
}

let lastLive = "";
function renderLiveSummary(r) {
  const points = (r.points || []).map(p => `<li>${esc(p)}</li>`).join("");
  const html = `<span class="live-dot">Updates as you talk</span>
    ${r.recap ? `<p class="sum-lead">${esc(r.recap)}</p>`
              : `<p class="muted">${recapTurns ? "Summarising your conversation…" : "Ask Aira anything. A short summary of what you discussed will build up here."}</p>`}
    ${points ? `<h4>Key points</h4><ul>${points}</ul>` : ""}
    ${bookingHtml(bookings)}`;
  if (html !== lastLive) { $("sumBody").innerHTML = html; lastLive = html; }
}

// After the call: only what was written FOR the customer (same as their private "my calls" page).
function showFinalSummary(r) {
  lastLive = "";
  const s = r.summary || {};
  const steps = (s.customer_next_steps || []).map(x => `<li>${esc(x)}</li>`).join("");
  const demos = (r.appointments || []).length ? bookingHtml(r.appointments) : bookingHtml(bookings);
  const link = r.portal_url ? location.origin + r.portal_url : "";
  $("sumBody").innerHTML = `
    <div class="done-head">${icon("check-circle")}Call ended. Thanks for calling Aira AI.</div>
    <p class="sum-lead">${esc(s.customer_summary || "Our team will follow up with you soon.")}</p>
    ${steps ? `<h4>What happens next</h4><ul>${steps}</ul>` : ""}
    ${demos}
    ${link ? `<div class="banner memory">${icon("file")}<div><b>Your private summary page</b>
        <span class="muted">Open it any time to read your call summaries. Keep the link private.</span>
        <div class="link-row"><a class="ghost-link" href="${esc(link)}" target="_blank" rel="noopener">Open summary page</a>
        <button class="ghost sm" id="copyLink">${icon("copy")}Copy link</button></div></div></div>`
      : r.returning ? `<p class="muted small">Your private summary page is the link you got after your first call. Lost it? Our team can send you a new one.</p>` : ""}`;
  if (link) $("copyLink").onclick = () => navigator.clipboard.writeText(link).then(() => { $("copyLink").innerHTML = icon("check") + "Copied"; });
  if (window.innerWidth < 900) $("summaryPanel").scrollIntoView({ behavior: "smooth" });
}

function resetCustomerView() {
  lastLive = "";
  $("sumBody").innerHTML = `<p class="muted">Once the call starts, a short summary builds here as you talk:
    what you asked, what Aira told you, and anything you booked.</p>`;
}
