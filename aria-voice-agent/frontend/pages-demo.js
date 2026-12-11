// ============================================================================
// pages-demo.js - loaded ONLY in the GitHub Pages build (scripts/build_pages.py).
// GitHub Pages serves static files, so there is no Python server, no API keys and
// no AI behind this copy of the page. What still works: the whole interface, the
// language picker, light/dark mode and "Hear a sample call" (a recorded call played
// through the real call panel). Live calls and the admin console need the server,
// so this file explains that instead of letting those buttons fail.
// ============================================================================
(function () {
  const REPO = "https://github.com/Nihar335/AIRA-Autonomous-AI-Sales-Voice-Agent";
  const RUN = REPO + "#run-it-yourself";

  // Any call to the server gets a clear answer instead of a network error.
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    if (/^\/api\//.test(url) || url.indexOf(location.origin + "/api/") === 0) {
      return Promise.reject(new Error("this online preview has no server. Run Aira locally to use it."));
    }
    return realFetch(input, init);
  };

  function previewNotice() {
    return `<div class="empty"><span class="empty-icon">${icon("wave")}</span>
      <h4>Live calls need Aira's server</h4>
      <p>This is the online preview on GitHub Pages: it has no AI server or API keys behind it.
      Press <b>Hear a sample call</b> to hear a real recorded conversation, or
      <a href="${RUN}" target="_blank" rel="noopener">run Aira on your computer</a> in about five minutes to talk to her live.</p></div>`;
  }

  // Start call: explain, without asking for the microphone.
  window.startCall = function () {
    if (typeof sampleRun !== "undefined" && sampleRun) stopSample();
    $("chat").innerHTML = previewNotice();
    setStatus("Online preview: live calls run on the local server.");
  };

  document.addEventListener("DOMContentLoaded", () => {
    // A small label in the top bar, linking back to the code.
    const right = document.querySelector(".topbar .right");
    if (right) {
      const a = document.createElement("a");
      a.className = "ghost sm preview-pill";
      a.href = REPO; a.target = "_blank"; a.rel = "noopener";
      a.title = "Online preview: the interface and a recorded sample call. Open the code on GitHub.";
      a.innerHTML = `${icon("sparkle")}<span>Online preview · View code</span>`;
      right.insertBefore(a, right.firstChild);
    }
    // Admin sign-in: say why it can't work here.
    const hint = $("pwHint");
    if (hint) hint.innerHTML = `The admin console needs Aira's server, which this online preview doesn't have.
      <a href="${RUN}" target="_blank" rel="noopener">Run it locally</a> to sign in.`;
    const g = $("googleBtn"); if (g) g.classList.add("hidden");
  });
})();
