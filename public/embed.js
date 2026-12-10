/*!
 * OnlineCount embed widget
 * Usage:
 *   <script async src="https://YOUR-APP/embed.js" data-site="SITE_KEY"></script>
 * Optional attributes:
 *   data-target="#element"     render inside this element instead of a floating badge
 *   data-label-online="online" text after the online number
 *   data-label-total="visits"  text after the total number
 *   data-render="none"         track and emit events only; draw nothing
 * Every update also fires a window event "onlinecount:update" with
 * { online, total } in event.detail, for custom UIs.
 */
(function () {
  "use strict";

  var script = document.currentScript;
  if (!script) return;
  var siteKey = script.getAttribute("data-site");
  if (!siteKey) {
    console.warn("[OnlineCount] Missing data-site attribute.");
    return;
  }
  var base = new URL(script.src).origin;
  var HEARTBEAT_MS = 25000;

  function randomId() {
    try {
      var a = new Uint8Array(16);
      crypto.getRandomValues(a);
      return Array.prototype.map
        .call(a, function (b) { return ("0" + b.toString(16)).slice(-2); })
        .join("");
    } catch (e) {
      return (Date.now().toString(36) + Math.random().toString(36).slice(2) + "00000000").slice(0, 24);
    }
  }

  function storageGet(store, key) {
    try { return store.getItem(key); } catch (e) { return null; }
  }
  function storageSet(store, key, value) {
    try { store.setItem(key, value); return true; } catch (e) { return false; }
  }

  // Anonymous random visitor id. No cookies, no personal data.
  var visitorId = storageGet(window.localStorage, "oc_vid");
  if (!visitorId) {
    visitorId = randomId();
    storageSet(window.localStorage, "oc_vid", visitorId);
  }

  // A "visit" is a browser session: counted once until the tab session ends.
  var sessionKey = "oc_s_" + siteKey;
  var newVisit = !storageGet(window.sessionStorage, sessionKey);

  var labelOnline = script.getAttribute("data-label-online") || "online";
  var labelTotal = script.getAttribute("data-label-total") || "visits";
  var renderMode = script.getAttribute("data-render");
  var targetSel = script.getAttribute("data-target");

  var host = null;
  var body = null;

  function fmt(n) {
    try { return Number(n).toLocaleString(); } catch (e) { return String(n); }
  }

  function ensureHost(state) {
    if (renderMode === "none") return null;
    if (host) return body;

    var target = targetSel ? document.querySelector(targetSel) : null;
    var inline = !!target || state.position === "inline";
    host = document.createElement("span");
    host.style.display = "inline-block";
    host.style.verticalAlign = "middle";
    host.setAttribute("data-onlinecount", "");
    var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;

    var dark = state.theme === "dark";
    var pos = state.position || "bottom-right";
    var fixed = "";
    if (!inline) {
      fixed =
        "position:fixed;z-index:2147483000;" +
        (pos.indexOf("top") === 0 ? "top:16px;" : "bottom:16px;") +
        (pos.indexOf("left") > -1 ? "left:16px;" : "right:16px;");
    }

    var style = document.createElement("style");
    style.textContent =
      ".oc{" + fixed +
      "display:inline-flex;gap:12px;align-items:center;font:500 13px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;" +
      "padding:8px 12px;border-radius:999px;" +
      (dark
        ? "background:#18181b;color:#fafafa;border:1px solid #3f3f46;"
        : "background:#ffffff;color:#18181b;border:1px solid #e4e4e7;") +
      "box-shadow:0 2px 10px rgba(0,0,0,.08);}" +
      ".item{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}" +
      ".dot{width:8px;height:8px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 0 rgba(34,197,94,.6);animation:p 2s infinite}" +
      "@keyframes p{0%{box-shadow:0 0 0 0 rgba(34,197,94,.6)}70%{box-shadow:0 0 0 6px rgba(34,197,94,0)}100%{box-shadow:0 0 0 0 rgba(34,197,94,0)}}" +
      "b{font-weight:700}";
    root.appendChild(style);

    body = document.createElement("div");
    body.className = "oc";
    body.setAttribute("role", "status");
    body.setAttribute("aria-live", "polite");
    root.appendChild(body);

    if (target) target.appendChild(host);
    else if (inline && script.parentNode && script.parentNode !== document.head) {
      script.parentNode.insertBefore(host, script.nextSibling);
    } else document.body.appendChild(host);
    return body;
  }

  function render(state) {
    var el = ensureHost(state);
    if (!el) return;
    var parts = [];
    if (state.showOnline && state.online != null) {
      parts.push('<span class="item"><span class="dot"></span><b>' + fmt(state.online) + "</b> " + escapeHtml(labelOnline) + "</span>");
    }
    if (state.showTotal && state.total != null) {
      parts.push('<span class="item"><b>' + fmt(state.total) + "</b> " + escapeHtml(labelTotal) + "</span>");
    }
    el.innerHTML = parts.join("");
    host.style.display = parts.length ? "inline-block" : "none";
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function payload(isNew) {
    return JSON.stringify({ k: siteKey, v: visitorId, n: !!isNew });
  }

  var inFlight = false;
  function beat() {
    if (inFlight) return;
    inFlight = true;
    var isNew = newVisit;
    fetch(base + "/api/track", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: payload(isNew),
      keepalive: true,
      credentials: "omit",
    })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .then(function (state) {
        if (isNew) {
          newVisit = false;
          storageSet(window.sessionStorage, sessionKey, "1");
        }
        render(state);
        try {
          window.dispatchEvent(new CustomEvent("onlinecount:update", {
            detail: { online: state.online, total: state.total },
          }));
        } catch (e) { /* old browsers */ }
      })
      .catch(function (e) {
        console.warn("[OnlineCount] " + e.message);
      })
      .then(function () { inFlight = false; });
  }

  // Heartbeats continue in background tabs (browsers may slow them to about
  // once a minute), so a visitor with the page open in any tab stays online.
  function start() {
    beat();
    setInterval(beat, HEARTBEAT_MS);
  }

  function leave() {
    try {
      navigator.sendBeacon(base + "/api/leave", new Blob([payload(false)], { type: "text/plain" }));
    } catch (e) { /* ignore */ }
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") beat();
  });
  window.addEventListener("pagehide", leave);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
