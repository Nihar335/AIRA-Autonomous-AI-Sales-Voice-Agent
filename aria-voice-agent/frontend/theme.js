// theme.js - light / dark mode. Loaded in <head> (not deferred) so the right theme
// is set before the first paint. Order: the viewer's saved choice, else the OS setting.
// The toggle buttons call toggleTheme(); the choice is remembered in this browser.
(function () {
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function saved() { try { return localStorage.getItem("theme"); } catch (e) { return null; } }
  function apply(theme) { root.setAttribute("data-theme", theme); }

  apply(saved() || (mq && mq.matches ? "dark" : "light"));

  // Follow the OS while the viewer hasn't picked a theme themselves.
  if (mq && mq.addEventListener) {
    mq.addEventListener("change", function (e) { if (!saved()) apply(e.matches ? "dark" : "light"); });
  }

  window.toggleTheme = function () {
    var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    root.classList.add("theme-switching");          // swap colours instantly, no half-animated frames
    apply(next);
    try { localStorage.setItem("theme", next); } catch (e) {}
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.remove("theme-switching"); }); });
  };
})();
