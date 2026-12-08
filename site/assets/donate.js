/* Prism File Hero: the donation page.
   The only script in this product that starts a payment, and the only thing it may start is a one-time
   donation that unlocks nothing. It talks to this site's own Worker routes and to nothing else; PayPal is
   reached by following the approval link the Worker hands back, never by a script loaded from paypal.com.

   Two rules the states exist to enforce:
   - never claim success without a capture that came back COMPLETED, and
   - never claim "no donation was captured" when the answer is simply unknown (a network failure or a 5xx
     after a capture may mean money moved). Both are wrong in different directions, and only one of them can
     be fixed by the visitor. */
(function () {
  "use strict";

  var PRESETS = { "3.00": "$3", "5.00": "$5", "10.00": "$10" };
  // The same shape the Worker validates. Duplicated on purpose: this is the redirect that leaves the site with
  // a payer's attention on it, and two independent checks cost nothing.
  var ORDER_ID = /^[A-Z0-9]{10,32}$/;
  var APPROVAL_HOSTS = { "www.paypal.com": 1, "www.sandbox.paypal.com": 1 };

  var COPY = {
    success: "Thank you — PayPal confirmed your donation.",
    pending: "PayPal is still processing this donation. Keep your PayPal receipt for confirmation.",
    cancelled: "Donation cancelled. No donation was captured.",
    unconfirmed: "PayPal did not confirm this donation. No donation was captured.",
    unknown: "We couldn’t confirm this donation right now. Check your PayPal activity before trying again.",
    failedStart: "Couldn’t start PayPal. Please try again.",
    didntOpen: "PayPal didn’t open. If you’re in an in-app browser, open this page in your phone’s browser.",
  };

  var form = document.getElementById("donate-form");
  var button = document.getElementById("donate-submit");
  var status = document.getElementById("donate-status");
  if (!form || !button || !status) return;

  var params = new URLSearchParams(window.location.search);
  var donation = params.get("donation");
  var token = params.get("token");
  var createStarted = false;
  var captureStarted = false;
  var leaveTimer = null;

  function say(text) {
    status.textContent = text || "";
  }

  function api(path) {
    var worker = (window.PRISM && window.PRISM.WORKER) || "";
    return worker + "/api/donations/paypal" + path;
  }

  function chosenAmount() {
    var picked = form.querySelector('input[name="amount"]:checked');
    return picked && PRESETS[picked.value] ? picked.value : "5.00";
  }

  function relabel() {
    button.textContent = "Donate " + PRESETS[chosenAmount()] + " with PayPal";
  }

  /** Only an https link on PayPal's own approval host may be followed, whatever any response said. */
  function approvalTarget(url) {
    if (typeof url !== "string" || !url) return null;
    var parsed;
    try {
      parsed = new URL(url, window.location.origin);
    } catch (error) {
      return null;
    }
    if (parsed.protocol !== "https:") return null;
    return APPROVAL_HOSTS[parsed.hostname] ? parsed.href : null;
  }

  function startDonation() {
    createStarted = true;
    button.disabled = true;
    say("");
    fetch(api("/orders"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ amount: chosenAmount() }),
    })
      .then(function (response) {
        if (!response.ok) throw new Error("create refused");
        return response.json();
      })
      .then(function (data) {
        var target = approvalTarget(data && data.approvalUrl);
        if (!target) {
          createStarted = false;
          button.disabled = false;
          say(COPY.failedStart);
          return;
        }
        // The button stays disabled: this page is leaving, and a second order behind it would be a second charge.
        window.location.assign(target);
        // Some in-app browsers refuse to leave and keep the payer on this page. The button is only dead
        // because this page believes it is leaving; if it is still here after 8 seconds, say why and let
        // the payer retry somewhere that will open PayPal. The uncaptured order expires on its own.
        leaveTimer = window.setTimeout(function () {
          leaveTimer = null;
          createStarted = false;
          button.disabled = false;
          say(COPY.didntOpen);
        }, 8000);
      })
      .catch(function () {
        createStarted = false;
        button.disabled = false;
        say(COPY.failedStart);
      });
  }

  function reportCapture(response) {
    if (response.status === 202) return say(COPY.pending);
    if (response.status === 400 || response.status === 409) return say(COPY.unconfirmed);
    if (!response.ok) return say(COPY.unknown);
    return response
      .json()
      .then(function (data) {
        say(data && data.status === "COMPLETED" ? COPY.success : COPY.unknown);
      })
      .catch(function () {
        say(COPY.unknown);
      });
  }

  function captureDonation(orderId) {
    captureStarted = true;
    fetch(api("/orders/" + encodeURIComponent(orderId) + "/capture"), { method: "POST" })
      .then(reportCapture)
      .catch(function () {
        // A failed request here says nothing about whether the donation happened.
        say(COPY.unknown);
      });
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (createStarted || captureStarted) return;
    startDonation();
  });

  form.addEventListener("change", relabel);

  // A hidden page is not "still here": the navigation happened, or the tab is being frozen into the
  // back/forward cache. Either way the 8-second sentence is a claim this page can no longer make.
  window.addEventListener("pagehide", function () {
    if (leaveTimer === null) return;
    window.clearTimeout(leaveTimer);
    leaveTimer = null;
  });

  // Restored from the back/forward cache, the order this button was waiting on is behind us and the page
  // that comes back is a fresh visit — so it starts over as the idle form instead of a dead button.
  window.addEventListener("pageshow", function (event) {
    if (!event || !event.persisted) return;
    createStarted = false;
    button.disabled = false;
    say("");
  });

  Array.prototype.forEach.call(form.querySelectorAll('input[name="amount"]'), function (input) {
    input.addEventListener("change", relabel);
  });

  relabel();

  // The return flow, in the order the plan sets: read the parameters, remove them, then act once. A later
  // refresh sees a clean URL and shows the idle form — which is correct, because the confirmation was already
  // given once and a re-visited "thank you" is evidence of nothing.
  try {
    window.history.replaceState(null, "", window.location.pathname);
  } catch (error) {
    // A browser that refuses replaceState keeps the parameters; the capture guard still stops a second call.
  }

  if (donation === "cancelled") {
    say(COPY.cancelled);
  } else if (donation === "returned") {
    if (typeof token === "string" && ORDER_ID.test(token) && !captureStarted) {
      captureDonation(token);
    } else {
      say(COPY.unconfirmed);
    }
  }
})();
