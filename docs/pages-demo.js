// ============================================================================
// pages-demo.js - loaded ONLY in the GitHub Pages build (scripts/build_pages.py).
// GitHub Pages serves static files, so there is no Python server, no API keys and
// no AI behind this copy of the page. What still works: the whole interface, the
// language picker, light/dark mode and "Hear a sample call" (a recorded call played
// through the real call panel). Live calls and the admin console need the server,
// so this file points them to the live server on Hugging Face instead.
// ============================================================================
(function () {
  const LIVE = "https://nihar335-aira.hf.space/#customer";   // the full server, on Hugging Face

  // Any call to the server gets a clear answer instead of a network error.
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : (input && input.url) || "";
    if (/^\/api\//.test(url) || url.indexOf(location.origin + "/api/") === 0) {
      return Promise.reject(new Error("this online preview has no server. Open live Aira on Hugging Face to use it."));
    }
    return realFetch(input, init);
  };

  function previewNotice() {
    return `<div class="empty"><span class="empty-icon">${icon("wave")}</span>
      <h4>Talk to Aira live</h4>
      <p>This page is the online preview: it plays a recorded sample call but has no AI server behind it.
      The live Aira runs on Hugging Face, where you can call her with your microphone.</p>
      <a class="primary live-link" href="${LIVE}" target="_blank" rel="noopener">${icon("phone")}<span>Open live Aira</span></a>
      <p class="muted">If it's been asleep, it takes about a minute to wake up.</p></div>`;
  }

  // Start call: explain, without asking for the microphone.
  window.startCall = function () {
    if (typeof sampleRun !== "undefined" && sampleRun) stopSample();
    $("chat").innerHTML = previewNotice();
    setStatus("Online preview: live calls run on Hugging Face.");
  };

  document.addEventListener("DOMContentLoaded", () => {
    // A small label in the top bar, linking to the live app.
    const right = document.querySelector(".topbar .right");
    if (right) {
      const a = document.createElement("a");
      a.className = "ghost sm preview-pill";
      a.href = LIVE; a.target = "_blank"; a.rel = "noopener";
      a.title = "This page is a preview with a recorded sample call. Live Aira runs on Hugging Face.";
      a.innerHTML = `${icon("phone")}<span>Talk to live Aira</span>`;
      right.insertBefore(a, right.firstChild);
    }
    // Admin sign-in: say why it can't work here.
    const hint = $("pwHint");
    if (hint) hint.innerHTML = `The admin console runs on the live server:
      <a href="${LIVE.replace("#customer", "#admin")}" target="_blank" rel="noopener">open it on Hugging Face</a>.`;
    const g = $("googleBtn"); if (g) g.classList.add("hidden");
  });
})();
