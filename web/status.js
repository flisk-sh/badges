// Asks Flisk Learn whether a badge is still good, and shows valid, expired, withdrawn or "could not check".
// It never shows "valid" unless Learn said so in an answer it understood. No cookies are sent or stored.
(function (root) {
  "use strict";

  // The pure part: an HTTP status and a parsed body in, one of four states out. `endless` is for a certificate, which has no end date.
  function classify(status, body, expectedBadge, now, endless) {
    if (!body || typeof body !== "object") return { state: "unknown" };
    if (status === 404 && body.status === "withdrawn") return { state: "withdrawn" };
    if (status !== 200) return { state: "unknown" };
    if (body.badge !== expectedBadge) return { state: "unknown" };
    if (endless && body.validUntil === undefined) return { state: body.status === "valid" ? "valid" : "unknown" };
    var until = typeof body.validUntil === "string" ? Date.parse(body.validUntil) : NaN;
    if (isNaN(until)) return { state: "unknown" };
    if (body.status === "expired") return { state: "expired", validUntil: body.validUntil };
    // Learn says valid, but its own date is already past: believe the date.
    if (body.status === "valid") return { state: until <= now ? "expired" : "valid", validUntil: body.validUntil };
    return { state: "unknown" };
  }

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function longDay(iso) {
    var d = new Date(iso);
    return d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear();
  }

  var UK_MONTHS = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"];
  function ukrainianDay(iso) {
    var d = new Date(iso);
    return d.getUTCDate() + " " + UK_MONTHS[d.getUTCMonth()] + " " + d.getUTCFullYear() + " р.";
  }

  // The same in Ukrainian. A certificate has no end date, so an answer with a date does not confirm it.
  function ukrainian(result, builtAt, endless) {
    if (result.state === "valid" && !result.validUntil) return "Підтверджено Flisk Learn";
    if (result.state === "valid" && !endless) return "Дійсний до " + ukrainianDay(result.validUntil);
    if (result.state === "expired" && !endless) return "Термін дії минув " + ukrainianDay(result.validUntil);
    if (result.state === "withdrawn") return "Відкликано. Цей " + (endless ? "сертифікат" : "бейдж") + " приватний, його прибрали або його ніколи не було.";
    if (result.state === "checking") return "Запитуємо Flisk Learn\u2026";
    return "Зараз не вдалося перевірити. " + (endless ? "Сторінка показує" : "Дані нижче показують") + " лише те, що було відомо під час " + (endless ? "її збірки" : "збірки сторінки") + " (" + builtAt + ").";
  }

  // The words for each state. None of the "could not check" words may say the badge is good.
  function words(result, builtAt, endless, lang) {
    if (lang === "uk") return ukrainian(result, builtAt, endless);
    if (result.state === "valid" && !result.validUntil) return "Confirmed by Flisk Learn";
    if (result.state === "valid") return "Valid until " + longDay(result.validUntil);
    if (result.state === "expired") return "Expired on " + longDay(result.validUntil);
    if (result.state === "withdrawn") return "Withdrawn. This " + (endless ? "certificate" : "badge") + " is private, was taken down, or never existed.";
    if (result.state === "checking") return "Checking with Flisk Learn\u2026";
    if (endless) return "Could not check right now. This page shows only what was known when it was built (" + builtAt + ")."; // the certificate is above these words
    return "Could not check right now. The details below are only what was known when this page was built (" + builtAt + ").";
  }

  function check(doc, fetchFn) {
    var box = doc.getElementById("status");
    if (!box) return;
    var pill = box.querySelector(".pill");
    var note = box.querySelector(".note");
    var button = doc.getElementById("recheck");
    var print = doc.getElementById("print"); // only on a certificate
    var title = doc.title;
    var privateParts = doc.querySelectorAll("[data-private]");
    var api = box.getAttribute("data-api");
    var code = box.getAttribute("data-code");
    var badge = box.getAttribute("data-badge");
    var builtAt = box.getAttribute("data-built");
    var endless = box.getAttribute("data-endless") === "yes";
    var lang = doc.documentElement && doc.documentElement.lang;

    function show(result, extra) {
      pill.setAttribute("data-state", result.state);
      pill.textContent = words(result, builtAt, endless, lang);
      note.textContent = extra || "";
      doc.body.setAttribute("data-state", result.state);
      for (var i = 0; i < privateParts.length; i++) privateParts[i].hidden = result.state === "withdrawn";
      doc.title = result.state === "withdrawn" ? (lang === "uk" ? "Відкликано" : "Withdrawn") + " \u00b7 Flisk badges" : title; // the title has the name too
      if (print) {
        print.disabled = result.state === "checking";
        print.hidden = result.state !== "valid" && result.state !== "checking";
      }
    }

    function run() {
      show({ state: "checking" });
      if (button) button.disabled = true;
      var control = typeof AbortController === "function" ? new AbortController() : null;
      var timer = setTimeout(function () { if (control) control.abort(); }, 8000);
      var done = function (result) {
        clearTimeout(timer);
        if (button) button.disabled = false;
        var at = new Date().toISOString().slice(11, 16) + " UTC";
        show(result, result.state === "unknown" ? "" : (lang === "uk" ? "Flisk Learn відповів о " : "Asked Flisk Learn at ") + at + ".");
      };
      try {
        fetchFn(api + "/api/badge/" + encodeURIComponent(code), { credentials: "omit", signal: control ? control.signal : undefined })
          .then(function (response) {
            return response.json().then(
              function (body) { return classify(response.status, body, badge, Date.now(), endless); },
              function () { return { state: "unknown" }; },
            );
          })
          .then(done, function () { done({ state: "unknown" }); });
      } catch (e) {
        done({ state: "unknown" });
      }
    }

    if (button) {
      button.hidden = false;
      button.addEventListener("click", run);
    }
    if (print) print.addEventListener("click", function () { root.print(); });
    run();
  }

  var api = { classify: classify, words: words, check: check };
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root && root.document && typeof root.fetch === "function") {
    root.FliskBadge = api;
    var start = function () { check(root.document, root.fetch.bind(root)); };
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window === "object" ? window : null);
