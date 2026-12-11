// ============================================================================
// sample-call.js - "Hear a sample call" on the home page.
// Plays a recorded call (a dental clinic owner talks to Aira) through the real call
// deck: the chat fills line by line, the VU meter follows each voice, and the
// summary panel builds up as it would on a live call. English or Hindi, following
// the language picked on the page. Lines and voices: samples/script.json.
// Nothing is sent to the server: no session, no lead, no CRM entry.
// ============================================================================
let sampleScript = null;
let sampleRun = null;        // { stopped, audio, wake } while a sample is playing

const sampleLang = () => ($("lang").value === "hi" ? "hi" : "en");
const SAMPLE_TEXT = {
  en: { sub: "Dental clinic · English · 1 min", live: "Sample call · builds as they talk", wait: "The summary builds here as they talk.",
        booked: "Demo booked", ended: "Sample call ended", status: "That was a sample. Press Start call to talk to Aira yourself." },
  hi: { sub: "डेंटल क्लिनिक · हिन्दी · 1 मिनट", live: "सैंपल कॉल · बातचीत के साथ बनता है", wait: "बातचीत के साथ सारांश यहाँ बनता है।",
        booked: "डेमो बुक हो गया", ended: "सैंपल कॉल खत्म", status: "यह एक सैंपल था। खुद बात करने के लिए Start call दबाएँ।" },
};

function updateSampleLabel() {
  const sub = $("sampleSub");
  if (sub && !sampleRun) { sub.textContent = SAMPLE_TEXT[sampleLang()].sub; sub.lang = sampleLang(); }
}
document.addEventListener("DOMContentLoaded", () => { $("lang").addEventListener("change", updateSampleLabel); updateSampleLabel(); });

function toggleSample() { sampleRun ? stopSample() : playSample(); }

// A pause the Stop button can cut short.
function samplePause(run, ms) {
  return new Promise((done) => { const t = setTimeout(done, ms); run.wake = () => { clearTimeout(t); done(); }; });
}

// Play one recorded line; the meter follows it. Resolves when it ends (or is stopped).
function sampleClip(run, src, who) {
  return new Promise((done) => {
    const a = new Audio(src);
    run.audio = a; run.wake = done;
    const metered = meterVoice(a);
    setDeck(who === "agent" ? (metered ? "speaking" : "speaking-synth") : "");
    a.onended = a.onerror = () => done();
    a.play().catch(() => setTimeout(done, 2500));    // no sound allowed: still show the line
  }).finally(() => { stopVoiceMeter(); setDeck(""); run.audio = null; });
}

function sampleSummary(lang, sum, bookedAt, ended) {
  const t = SAMPLE_TEXT[lang];
  const when = bookedAt ? new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long" })
    .format(new Date(Date.now() + 864e5)) + " · " + bookedAt + " IST" : "";
  $("sumBody").innerHTML = `
    ${ended ? `<div class="done-head">${icon("check-circle")}${t.ended}</div>` : `<span class="live-dot">${t.live}</span>`}
    ${sum ? `<p class="sum-lead" lang="${lang}">${esc(sum.recap)}</p><ul lang="${lang}">${sum.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>`
          : `<p class="muted">${t.wait}</p>`}
    ${bookedAt ? `<div class="banner booked">${icon("calendar")}<div><b>${t.booked}</b><span class="muted">${esc(when)}</span></div></div>` : ""}`;
}

async function playSample() {
  if (sessionId || sampleRun) return;           // never over a real call
  const lang = sampleLang();
  primeVoiceMeter();                            // inside the click, so the meter can hear the audio
  const run = sampleRun = { stopped: false, audio: null, wake: null };
  const panel = $("callPanel"), btn = $("sampleBtn");
  panel.dataset.sample = "on";
  btn.setAttribute("aria-pressed", "true");
  $("sampleTitle").textContent = "Stop sample";
  $("startBtn").disabled = true;
  try {
    sampleScript = sampleScript || await fetch("samples/script.json").then((r) => r.json());
    const s = sampleScript[lang];
    $("chat").innerHTML = ""; $("banners").innerHTML = "";
    setStatus(s.caller);
    let sum = null, bookedAt = "";
    sampleSummary(lang, sum, bookedAt, false);
    if (window.innerWidth < 900) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    for (const [i, line] of s.lines.entries()) {
      if (run.stopped) break;
      if (line.who === "agent") { setDeck("thinking"); await samplePause(run, i ? 650 : 350); setDeck(""); }   // Aira "thinks" before she answers
      if (run.stopped) break;
      const msg = addMessage(line.who, line.text);
      msg.lang = lang;
      await sampleClip(run, `samples/${lang}-${String(i + 1).padStart(2, "0")}.mp3`, line.who);
      if (run.stopped) break;
      if (line.summary) sum = line.summary;
      if (line.booking) { bookedAt = line.booking; addBanner("booked", `<b>${SAMPLE_TEXT[lang].booked}</b> · ${esc(bookedAt)} IST`); }
      if (line.summary || line.booking) sampleSummary(lang, sum, bookedAt, false);
      await samplePause(run, 300);
    }
    if (!run.stopped) { sampleSummary(lang, sum, bookedAt, true); setStatus(SAMPLE_TEXT[lang].status); }
  } catch (e) {
    setStatus("The sample call could not load.");
  }
  if (sampleRun === run) endSample();
}

function stopSample() {
  const run = sampleRun;
  if (!run) return;
  run.stopped = true;
  if (run.audio) run.audio.pause();
  run.wake?.();
  endSample();
  setStatus("");
}

function endSample() {
  sampleRun = null;
  stopVoiceMeter(); setDeck("");
  delete $("callPanel").dataset.sample;
  $("sampleBtn").setAttribute("aria-pressed", "false");
  $("sampleTitle").textContent = "Hear a sample call";
  $("startBtn").disabled = false;
  updateSampleLabel();
}
