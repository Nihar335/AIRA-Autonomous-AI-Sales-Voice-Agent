// ============================================================================
// dev-worstcase.js - DEV ONLY. Loaded only on localhost with ?data=worst|empty|one.
// Swaps the API responses (the data boundary) for worst-case fixtures, so the UI
// can be checked against realistic bad data. A switch at the bottom of the page
// flips between Demo (real server) / Worst case / Empty / One. Never used in production.
// ============================================================================
(function () {
  const params = new URLSearchParams(location.search);
  const mode = params.get("data") || "demo";
  const LONG_EMAIL = "bartholomew.fitzgerald@northwind-industries-holdings.example.com";
  const LONG_URL = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=Aira%20AI%20demo%20with%20Aleksandra&dates=20261210T053000Z/20261210T060000Z";

  // ---------- Worst-case fixtures ----------
  const worst = {
    dashboard: {
      stats: { calls: 128456, leads: 1284, hot_leads: 1, demos_booked: 0, handoffs: 17, avg_score: 63.333333333, avg_turn_ms: 12873, live_calls: 0 },
      leads: [
        { id: "l1", name: "Aleksandra Wiśniewska-Kowalczyk", phone: "+91 98765 43210 ext 4412", company: "Northwind Industries Holdings Private Limited (Bengaluru Regional Office)", score: 100, status: "demo_booked",
          need: "Wants an AI receptionist that answers missed calls for 14 dental clinics across Karnataka and Telangana, in Kannada, Telugu and English, with WhatsApp follow-ups", budget: "₹4,50,000 per year, needs board approval", timeline: "Before the end of Q1 FY2027", language: "kn" },
        { id: "l2", name: "Jo", phone: "9876", company: "", score: 0, status: "new", need: "", budget: "", timeline: "", language: "en" },
        { id: "l3", name: "श्रीमती राजलक्ष्मी वेंकटरमणन", phone: "+91 80 2345 6789", company: "ಶ್ರೀ ವೆಂಕಟೇಶ್ವರ ಆಸ್ಪತ್ರೆ", score: 71, status: "handoff_requested", need: "कीमत जानना चाहती हैं", budget: "—", timeline: "జనవరి", language: "hi" },
        { id: "l4", name: null, phone: "+1 (415) 555-0172", company: null, score: null, status: "new", need: null, budget: null, timeline: null, language: null },
      ],
      appointments: [
        { start: "2026-12-10 11:00", name: "Aleksandra Wiśniewska-Kowalczyk", phone: "+91 98765 43210", topic: "AI voice agent for 14 dental clinics with WhatsApp follow-ups and Kannada/Telugu support", link: LONG_URL },
        { start: "2026-12-11 09:30", name: "", phone: "9876", topic: "Demo", link: "javascript:alert(1)" },
      ],
      calls: [
        { name: "Aleksandra Wiśniewska-Kowalczyk", phone: "+91 98765 43210", created_at: "2026-12-08 18:42:07",
          summary: { summary: "Aleksandra runs 14 dental clinics and loses roughly 40% of after-hours calls. She asked about pricing for multi-location deployments, Kannada and Telugu support, WhatsApp follow-ups and whether Aira can hand over to a human receptionist during working hours. She booked a demo for Thursday and wants a written quote for the board before the meeting.", tier: "hot", lead_score: 100, outcome: "demo_booked", language: "kn",
            next_steps: ["Send a written quote for 14 locations", "Confirm Kannada and Telugu voices", "Share the WhatsApp integration guide", "Invite the operations head to the demo"] },
          transcript: [{ who: "customer", text: "Visit " + LONG_URL + " and tell me if that works" }, { who: "agent", text: "ನಮಸ್ಕಾರ! ಖಂಡಿತ, ನಾನು ಸಹಾಯ ಮಾಡುತ್ತೇನೆ." }] },
        { name: "", phone: "9876", created_at: "2026-12-08 09:01:00", summary: { summary: "", tier: null, lead_score: 0, outcome: "", language: "", next_steps: [] }, transcript: [] },
      ],
    },
    users: {
      users: [
        { email: LONG_EMAIL, name: "Bartholomew Fitzgerald-Montgomery III", role: "sales_rep", active: 1, last_login: "2026-12-08 18:42:07" },
        { email: "jo@x.io", name: "", role: "admin", active: 0, last_login: null },
        { email: "rajalakshmi.venkataramanan@ಆಸ್ಪತ್ರೆ.example.in", name: "राजलक्ष्मी", role: "manager", active: 1, last_login: "2026-11-30 07:15:00" },
      ],
      roles: { admin: ["dashboard:read", "docs:read", "docs:write", "search:internal", "quality:read", "audit:read", "users:manage", "leads:link"], manager: ["dashboard:read", "docs:read", "search:internal", "quality:read", "leads:link"], sales_rep: ["dashboard:read", "docs:read"], viewer: ["dashboard:read"] },
    },
    documents: {
      max_upload_mb: 50, search_mode: { public: "hybrid", internal: "keyword" },
      documents: {
        public: [
          { name: "Aira_AI_Services_and_Pricing_for_Multi_Location_Healthcare_Providers_FY2027_v12_final_FINAL.pdf", size: 52428000, chunks: 1284 },
          { name: "a.md", size: 3, chunks: 1 },
        ],
        internal: [{ name: "discount-policy.md", size: 0, chunks: 0 }],
      },
    },
    portal: {
      name: "Aleksandra Wiśniewska-Kowalczyk",
      appointments: [{ start: "Thursday, 10 December 2026, 11:00", topic: "AI voice agent for 14 dental clinics with WhatsApp follow-ups and Kannada/Telugu support", link: LONG_URL }],
      calls: [
        { date: "2026-12-08T18:42:07", summary: "You asked about pricing for 14 clinics, Kannada and Telugu voices, and WhatsApp follow-ups. Aira explained the multi-location plan and booked your demo for Thursday at 11:00.", next_steps: ["We'll email a written quote for 14 locations before Thursday", "Bring your operations head to the demo"],
          transcript: [{ who: "customer", text: LONG_URL }, { who: "agent", text: "ನಮಸ್ಕಾರ! ಖಂಡಿತ, ನಾನು ಸಹಾಯ ಮಾಡುತ್ತೇನೆ." }] },
        { date: "not-a-date", summary: "", next_steps: [], transcript: [] },
      ],
    },
    recap: { recap: "You asked how Aira handles after-hours calls for 14 dental clinics across Karnataka and Telangana, whether it speaks Kannada and Telugu, and how WhatsApp follow-ups work.", points: ["Multi-location pricing: ₹4,50,000 per year for 14 clinics", "ಕನ್ನಡ ಮತ್ತು తెలుగు supported", LONG_URL, "Demo booked for Thursday 11:00"] },
  };
  const empty = {
    dashboard: { stats: { calls: 0, leads: 0, hot_leads: 0, demos_booked: 0, handoffs: 0, avg_score: 0, avg_turn_ms: 0, live_calls: 0 }, leads: [], appointments: [], calls: [] },
    users: { users: [], roles: {} },
    documents: { max_upload_mb: 50, search_mode: { public: "keyword", internal: "keyword" }, documents: { public: [], internal: [] } },
    portal: { name: "", appointments: [], calls: [] },
    recap: { recap: "", points: [] },
  };
  const one = {
    dashboard: { stats: { calls: 1, leads: 1, hot_leads: 1, demos_booked: 1, handoffs: 1, avg_score: 1, avg_turn_ms: 1, live_calls: 1 },
      leads: [worst.dashboard.leads[1]], appointments: [worst.dashboard.appointments[0]], calls: [worst.dashboard.calls[0]] },
    users: { users: [worst.users.users[1]], roles: { admin: ["users:manage"] } },
    documents: { max_upload_mb: 1, search_mode: { public: "keyword", internal: "keyword" }, documents: { public: [{ name: "a.md", size: 1, chunks: 1 }], internal: [] } },
    portal: { name: "Jo", appointments: [], calls: [worst.portal.calls[0]] },
    recap: { recap: "One thing.", points: ["One point"] },
  };
  const sets = { worst, empty, one };
  const me = { name: "Aleksandra Wiśniewska-Kowalczyk", email: LONG_EMAIL, role: "admin", permissions: worst.users.roles.admin };

  // ---------- Swap the data at the fetch boundary ----------
  if (sets[mode]) {
    const data = sets[mode];
    try { sessionStorage.setItem("adminToken", "dev-fixture"); } catch (e) {}
    // &slow=1 delays every fixture like a slow API, for layout-shift checks.
    const delay = params.get("slow") ? 1500 : 0;
    const json = (o) => new Promise((r) => setTimeout(() => r(new Response(JSON.stringify(o), { status: 200, headers: { "Content-Type": "application/json" } })), delay));
    const real = window.fetch.bind(window);
    window.fetch = (url, opts) => {
      const p = String(url);
      if (p.startsWith("/api/auth/me")) return json(me);
      if (p.startsWith("/api/auth/config")) return json({ google: true, password: true });
      if (p.startsWith("/api/admin/dashboard")) return json(data.dashboard);
      if (p.startsWith("/api/admin/users")) return json(data.users);
      if (p === "/api/admin/documents") return json(data.documents);
      if (p.startsWith("/api/portal")) return json(data.portal);
      if (/\/api\/call\/[^/]+\/recap/.test(p)) return json(data.recap);
      return real(url, opts);
    };
  }

  // ---------- The switch (chrome, not design) ----------
  document.addEventListener("DOMContentLoaded", () => {
    const bar = document.createElement("div");
    bar.setAttribute("style", "position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:9999;display:flex;gap:2px;padding:3px;border-radius:999px;background:#e5e5e5;font:500 12px system-ui;box-shadow:0 1px 3px rgba(0,0,0,.2)");
    for (const [key, label] of [["demo", "Demo data"], ["worst", "Worst case"], ["empty", "Empty"], ["one", "One"]]) {
      const b = document.createElement("button");
      b.textContent = label;
      b.setAttribute("style", `border:0;border-radius:999px;padding:5px 12px;cursor:pointer;font:inherit;color:#222;background:${key === mode ? "#fff" : "transparent"}`);
      b.onclick = () => { const q = new URLSearchParams(location.search); q.set("data", key); location.search = q.toString(); };
      bar.appendChild(b);
    }
    document.body.appendChild(bar);
  });
})();
