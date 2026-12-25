/* Yassir Aurora — prototype behaviour (no dependencies) */
(() => {
  "use strict";

  const $  = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const fmt = (n) => new Intl.NumberFormat("en-US").format(n);
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ------------------------------------------------------------------ notes */
  const NOTES = {
    home: {
      title: "Home — “Today”, not a catalogue",
      lede: "One live card, one search field, four services, one wallet strip. The home screen answers “what now?” instead of listing everything.",
      bullets: [
        "Voice entry sits where typing is slowest.",
        "Magenta is reserved for live state and the primary action.",
        "Promos are capped at two; no infinite tile grid."
      ],
      metric: "Time to first action",
      evidence: "Store listing + REA capture: 6 ride tiers, cash-first payments, violet canvas, App Check before OTP."
    },
    ride: {
      title: "Ride — price is the hero",
      lede: "Three tiers are visible, the rest are disclosed on demand. The fare breakdown and cancellation window appear before commitment, not after.",
      bullets: [
        "Price repeated inside the CTA to remove ambiguity.",
        "ETA shown as a range, not false precision.",
        "Fee and cancellation policy inline, not buried in help."
      ],
      metric: "Request conversion",
      evidence: "Screenshots show a 6-tier list with small prices; reviews cite price disputes with drivers."
    },
    trip: {
      title: "In-trip — calm, with safety always visible",
      lede: "The driver card carries a verification ribbon. Message, call, share and SOS are 48px targets that never move.",
      bullets: [
        "Verification is shown as a product feature, not a legal page.",
        "Timeline replaces a spinner; users see what happened.",
        "Receipt is itemized so the fare can be explained."
      ],
      metric: "Perceived safety",
      evidence: "KYC, vehicle and insurance checks exist but are invisible in the current UI."
    },
    food: {
      title: "Food — honest ETAs and resolved substitutions",
      lede: "No 10-minute promises. Stores show a realistic window, and substitutions are explained with a price delta before payment.",
      bullets: [
        "Substitution policy is surfaced, not discovered at the door.",
        "Cart persists across tabs; the total is always visible.",
        "Store cards lead with time and fee honesty."
      ],
      metric: "On-time delivery",
      evidence: "Merchant app is the lowest-rated surface (3.3★); address failures recur in reviews."
    },
    wallet: {
      title: "Wallet — the ledger is the product",
      lede: "Balance is the largest number in the app. Every movement is a signed ledger row with a reference, and savings are earmarked without interest claims.",
      bullets: [
        "Signed amounts, tabular numerals, explicit currency.",
        "Savings goals are sub-balances, not a separate product.",
        "Agent float is visible before you walk to the shop."
      ],
      metric: "Wallet share of GMV",
      evidence: "Wallet pays for Travel; agent network exists; no savings/credit surface observed."
    },
    driver: {
      title: "Driver — earnings first, offer second",
      lede: "Every offer shows a server-timed countdown and the net fare. Cash owed is visible daily, not discovered at settlement.",
      bullets: [
        "Net earnings, not gross, is the primary number.",
        "Countdown removes the “offer disappeared” complaint.",
        "One coaching signal per week, not a dashboard."
      ],
      metric: "Offer acceptance rate",
      evidence: "Driver reviews explicitly report offers vanishing before 15 seconds."
    },
    business: {
      title: "Business — policy made visible",
      lede: "Budget, team spend and policy live on one screen, with out-of-policy requests routed for approval instead of silently blocked.",
      bullets: [
        "Budget consumption is a bar, not a number in a report.",
        "Policy is readable by employees, not only admins.",
        "Out-of-policy is a queue, not a rejection."
      ],
      metric: "Seats per account",
      evidence: "Yassir Business exists (budget control, dashboards) but no SSO/policy/ERP surface was observed."
    },
    system: {
      title: "System — tokens, not screenshots",
      lede: "Colour, type, components and motion are encoded once. Everything you clicked in this prototype is built from these tokens.",
      bullets: [
        "Magenta = signal. Ink = surface. Mint = money-positive.",
        "Tabular numerals on every price, ETA and amount.",
        "Arabic line-height and RTL are first-class, not an afterthought."
      ],
      metric: "Design consistency",
      evidence: "Observed fonts: Gellix (Latin) + TheSansArab (Arabic). The system keeps both."
    }
  };

  /* ------------------------------------------------------------- navigation */
  const screens = $$(".screen");
  const railButtons = $$(".rail-btn");
  const tabButtons = $$(".tab");
  let current = "home";

  function go(name) {
    if (!name || !NOTES[name]) return;
    current = name;
    if (history.replaceState) history.replaceState(null, "", `#${name}`);
    screens.forEach((s) => s.classList.toggle("is-active", s.dataset.screen === name));
    railButtons.forEach((b) => {
      const active = b.dataset.go === name;
      b.classList.toggle("is-active", active);
      if (active) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    tabButtons.forEach((b) => b.classList.toggle("is-active", b.dataset.go === name));
    renderNotes(name);
    const scr = $(`.screen[data-screen="${name}"]`);
    if (scr) scr.scrollTop = 0;
  }

  function renderNotes(name) {
    const n = NOTES[name];
    if (!n) return;
    $("#notesTitle").textContent = n.title;
    $("#notesLede").textContent = n.lede;
    $("#notesList").innerHTML = n.bullets.map((b) => `<li>${esc(b)}</li>`).join("");
    $("#metricLabel").textContent = "Primary metric";
    $("#metricValue").textContent = n.metric;
    $("#notesEvidence").textContent = n.evidence;
  }

  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-go]");
    if (btn) {
      e.preventDefault();
      go(btn.dataset.go);
    }
  });

  document.addEventListener("keydown", (e) => {
    const order = ["home", "ride", "trip", "food", "wallet", "driver", "business", "system"];
    if (e.key >= "1" && e.key <= "8") go(order[Number(e.key) - 1]);
    if (e.key === "ArrowRight") go(order[Math.min(order.length - 1, order.indexOf(current) + 1)]);
    if (e.key === "ArrowLeft") go(order[Math.max(0, order.indexOf(current) - 1)]);
  });

  /* ------------------------------------------------------------ theme / rtl */
  const root = document.documentElement;
  const themeBtn = $("#themeBtn");
  const themeLabel = $("#themeLabel");
  themeBtn.addEventListener("click", () => {
    const dark = root.dataset.theme === "dark";
    root.dataset.theme = dark ? "light" : "dark";
    themeBtn.setAttribute("aria-pressed", String(dark));
    themeLabel.textContent = dark ? "Light" : "Dark";
  });

  const rtlBtn = $("#rtlBtn");
  rtlBtn.addEventListener("click", () => {
    const rtl = root.dir !== "rtl";
    root.dir = rtl ? "rtl" : "ltr";
    rtlBtn.setAttribute("aria-pressed", String(rtl));
  });

  /* --------------------------------------------------------------- voice ui */
  const voiceBtn = $("#voiceBtn");
  const voiceHint = $("#voiceHint");
  voiceBtn.addEventListener("click", () => {
    voiceHint.hidden = !voiceHint.hidden;
    voiceBtn.setAttribute("aria-pressed", String(!voiceHint.hidden));
  });

  /* ----------------------------------------------------------------- ride */
  const tiers = $$(".tier");
  const requestBtn = $("#requestBtn");
  let selected = { tier: "Classic", price: 1850 };

  tiers.forEach((t) => {
    t.addEventListener("click", () => {
      tiers.forEach((x) => {
        x.classList.remove("is-selected");
        x.setAttribute("aria-checked", "false");
      });
      t.classList.add("is-selected");
      t.setAttribute("aria-checked", "true");
      selected = { tier: t.dataset.tier, price: Number(t.dataset.price) };
      requestBtn.innerHTML = `<span>Request ${esc(selected.tier)}</span><span class="btn-price">${fmt(selected.price)} DZD</span>`;
    });
  });

  $("#moreTiers").addEventListener("click", (e) => {
    const extra = $("#tierExtra");
    extra.hidden = !extra.hidden;
    e.currentTarget.setAttribute("aria-expanded", String(!extra.hidden));
  });

  let tripTimer = null;
  requestBtn.addEventListener("click", () => {
    $("#homeLive").hidden = false;
    go("trip");
    let eta = 4;
    $("#tripEta").textContent = `${eta} min`;
    clearInterval(tripTimer);
    tripTimer = setInterval(() => {
      eta = Math.max(1, eta - 1);
      $("#tripEta").textContent = `${eta} min`;
      if (eta === 1) clearInterval(tripTimer);
    }, 6000);
  });

  $("#endTripBtn").addEventListener("click", () => {
    $("#receipt").hidden = false;
    clearInterval(tripTimer);
  });
  $("#closeReceipt").addEventListener("click", () => {
    $("#receipt").hidden = true;
    $("#homeLive").hidden = true;
    $("#tripEta").textContent = "4 min";
    go("home");
  });

  /* ----------------------------------------------------------------- food */
  const cart = { count: 0, total: 0 };
  const cartBar = $("#cartBar");
  const cartCount = $("#cartCount");

  $$("[data-add]").forEach((btn) => {
    btn.addEventListener("click", () => {
      cart.count += 1;
      cart.total += Number(btn.dataset.price);
      cartCount.hidden = false;
      cartCount.textContent = String(cart.count);
      cartBar.hidden = false;
      $("#cartTotal").textContent = `${fmt(cart.total)} DZD`;
      $("#cartItems").textContent = `${cart.count} item${cart.count > 1 ? "s" : ""} · ${btn.dataset.add}`;
      btn.animate(
        [{ transform: "scale(1)" }, { transform: "scale(.86)" }, { transform: "scale(1)" }],
        { duration: 220, easing: "cubic-bezier(.2,0,0,1)" }
      );
    });
  });

  $("#cartBtn").addEventListener("click", () => {
    if (cartBar.hidden) {
      cartBar.hidden = false;
      return;
    }
    cartBar.scrollIntoView({ behavior: "smooth", block: "nearest" });
  });

  /* --------------------------------------------------------------- wallet */
  let balance = 1250;
  function paintBalance() {
    $$("[data-wallet-balance]").forEach((el) => {
      if (el.querySelector("small")) el.innerHTML = `${fmt(balance)} <small>DZD</small>`;
      else el.textContent = `${fmt(balance)} DZD`;
    });
  }

  $("#topupBtn").addEventListener("click", (e) => {
    balance += 500;
    paintBalance();
    const row = document.createElement("div");
    row.className = "ledger-row";
    row.innerHTML =
      '<span class="l-ico"><svg class="ico" viewBox="0 0 24 24"><use href="#i-plus"/></svg></span>' +
      "<div><strong>Top-up · card</strong><small>Just now</small></div>" +
      '<span class="amt pos">+500</span>';
    const ledger = $("#ledger");
    ledger.prepend(row);
    row.animate(
      [{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }],
      { duration: 260, easing: "cubic-bezier(.16,1,.3,1)" }
    );
    e.currentTarget.animate(
      [{ transform: "scale(1)" }, { transform: "scale(.94)" }, { transform: "scale(1)" }],
      { duration: 240, easing: "cubic-bezier(.2,0,0,1)" }
    );
  });

  let saved = 680;
  const SAVED_TARGET = 2500;
  $("#saveBtn").addEventListener("click", (e) => {
    saved = Math.min(SAVED_TARGET, saved + 200);
    const pct = Math.round((saved / SAVED_TARGET) * 100);
    const ring = $(".ring");
    ring.style.setProperty("--p", pct);
    ring.querySelector("span").textContent = `${pct}%`;
    $(".savings p").textContent = `${fmt(saved)} of ${fmt(SAVED_TARGET)} DZD`;
    e.currentTarget.textContent = saved === SAVED_TARGET ? "Goal reached" : "Add 200";
    e.currentTarget.disabled = saved === SAVED_TARGET;
  });

  /* --------------------------------------------------------------- driver */
  const onlineToggle = $("#onlineToggle");
  onlineToggle.addEventListener("click", () => {
    const online = onlineToggle.getAttribute("aria-checked") !== "true";
    onlineToggle.setAttribute("aria-checked", String(online));
    $("#driverState").textContent = online ? "Online" : "Offline";
    $("#offerCard").style.opacity = online ? "1" : ".4";
    $("#offerCard").style.pointerEvents = online ? "auto" : "none";
  });

  let offerLeft = 12;
  const countdownEl = $("#countdown");
  const offerTimer = setInterval(() => {
    if (offerLeft <= 0) {
      clearInterval(offerTimer);
      countdownEl.innerHTML = "<b>0</b>s · expired";
      $("#acceptBtn").disabled = true;
      return;
    }
    offerLeft -= 1;
    countdownEl.innerHTML = `<b>${offerLeft}</b>s`;
  }, 1000);

  $("#acceptBtn").addEventListener("click", () => {
    clearInterval(offerTimer);
    $("#offerCard").classList.add("is-taken");
    $("#acceptBtn").querySelector("span").textContent = "Accepted";
    $("#countdown").innerHTML = "<b>✓</b> trip";
  });

  $("#declineBtn").addEventListener("click", () => {
    clearInterval(offerTimer);
    $("#offerCard").classList.add("is-taken");
    $("#declineBtn").textContent = "Declined";
    $("#countdown").innerHTML = "<b>—</b> next offer";
  });

  /* ------------------------------------------------------------- business */
  let reviewed = false;
  $("#reviewBtn").addEventListener("click", (e) => {
    reviewed = !reviewed;
    e.currentTarget.textContent = reviewed
      ? "3 requests approved · policy updated"
      : "Review 3 out-of-policy requests";
  });

  /* --------------------------------------------------------------- initial */
  paintBalance();

  const params = new URLSearchParams(location.search);
  if (params.get("dir") === "rtl") {
    root.dir = "rtl";
    rtlBtn.setAttribute("aria-pressed", "true");
  }
  if (params.get("theme") === "light") {
    root.dataset.theme = "light";
    themeBtn.setAttribute("aria-pressed", "true");
    themeLabel.textContent = "Light";
  }

  const initial = (location.hash || "").replace("#", "");
  if (NOTES[initial]) {
    current = "";
    go(initial);
  } else {
    renderNotes("home");
  }
  window.addEventListener("hashchange", () => {
    const name = (location.hash || "").replace("#", "");
    if (NOTES[name]) go(name);
  });
})();
