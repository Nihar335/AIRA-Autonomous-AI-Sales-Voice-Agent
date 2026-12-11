// ============================================================================
// app.js - the single page's router.
//   #customer         -> talk to Aira: the call + live chat summary (customer.js)
//   home or #admin    -> Team sign in (password or Google) -> console tabs, incl. the Live call cockpit (admin.js, cockpit.js)
// The ONE call panel (#callPanel) is moved into whichever view is open, with that role's hooks.
// ============================================================================
let currentRole = null;

const INTRO = {
  customer: `<div class="empty"><span class="empty-icon">${icon("mic")}</span>
    <h4>Start a conversation</h4>
    <p>Enter your phone number and press <b>Start call</b>, then allow the microphone. You can also type your questions.</p>
    <div class="tries"><span class="chip">“What does an AI voice agent cost?”</span><span class="chip">“Can it answer my missed calls?”</span><span class="chip">“Book a demo for tomorrow”</span></div></div>`,
  admin: `<div class="empty"><span class="empty-icon">${icon("phone")}</span>
    <h4>Place a test call</h4>
    <p>Press <b>Start call</b>, allow the microphone and talk to Aira like a customer would.<span class="try-lead"> Try:</span></p>
    <div class="tries"><span class="chip">“I run a dental clinic, can AI answer my calls?”</span><span class="chip">“kitna kharcha hoga?”</span><span class="chip">“Book a demo tomorrow”</span></div></div>`,
};

function placeCallPanel(role) {
  if (sampleRun) stopSample();             // a sample call never follows you to another view
  const panel = $("callPanel");
  $(role === "admin" ? "adminCallSlot" : "customerCallSlot").appendChild(panel);
  window.CALL_HOOKS = role === "admin" ? COCKPIT_HOOKS : CUSTOMER_HOOKS;
  $("chat").innerHTML = INTRO[role];
  $("banners").innerHTML = ""; setStatus("");
  $("phone").value = role === "admin" ? "9876543210" : "";
  $("phone").placeholder = role === "admin" ? "Caller phone number" : "Your phone number";
  $("privacyNote").classList.toggle("hidden", role === "admin");
}

async function showRole(role, force) {
  role = role === "customer" ? "customer" : "admin";   // anything else (incl. no hash) is the admin home
  if (role === currentRole && !force) return;
  if (sessionId) await endCall();          // switching role ends the call in progress
  $("modal").classList.add("hidden");
  currentRole = role;

  for (const id of ["login", "view-customer"]) $(id).classList.add("hidden");
  hideAdmin();
  $("teamSignIn").classList.toggle("hidden", role === "admin");
  $("subtitle").textContent = role === "admin" ? "Team sign in" : "";
  document.title = role === "admin" ? "Admin · Aira AI" : "Aira AI";

  if (role === "customer") {
    placeCallPanel("customer");
    resetCustomerView();
    $("view-customer").classList.remove("hidden");
  } else {
    placeCallPanel("admin");
    if (token) showApp().catch(() => {}); else showLogin();
  }
}

// Changing the hash (buttons, back/forward) is what switches the view. goRole("") = the home page (admin).
function goRole(role) {
  if (!role) {                               // home = admin, at a clean URL
    history.pushState(null, "", location.pathname);
    showRole("admin", true);
    return;
  }
  if (location.hash.slice(1) === role) showRole(role);
  else location.hash = role;                 // -> hashchange -> showRole
}
window.addEventListener("hashchange", () => showRole(location.hash.slice(1)));

// ---------------- Start ----------------
// Google sign-in comes back as /#token=... (or #error=...). The fragment never reaches a server.
(function start() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("token")) saveToken(h.get("token"));
  if (h.get("token") || h.get("error")) {
    history.replaceState(null, "", location.pathname + "#admin");
    showRole("admin").then(() => { if (h.get("error")) { saveToken(null); showLogin(h.get("error")); } });
    return;
  }
  showRole(location.hash.slice(1));
})();
