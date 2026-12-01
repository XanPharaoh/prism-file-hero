/* Prism File Hero: the checkout page between pricing and PayPal.
   Plain script, no build step — same style as site.js. The URL may name a plan; it never grants one.
   Everything about what the visitor already has, and whether a checkout exists at all, comes from the
   Worker. */
(function (g) {
  "use strict";

  var PLANS = {
    pro: {
      label: "Professional",
      price: { monthly: "10.00", annual: "7.99" },
      charge: { monthly: "$10.00 charged monthly", annual: "$95.88 charged once, annually" },
      bullets: [
        "Unlimited bank statement conversions",
        "Unlimited daily operations",
        "Advanced OCR for scanned statements",
        "Full AI Labs suite",
        "VAT & categorisation exports"
      ]
    },
    business: {
      label: "Business",
      price: { monthly: "20.00", annual: "18.99" },
      charge: { monthly: "$20.00 charged monthly", annual: "$227.88 charged once, annually" },
      bullets: [
        "Everything in Professional",
        "Highest AI-page and global caps",
        "Industry templates & workspaces",
        "Priority reconciliation support"
      ]
    }
  };

  function resolveParams(search) {
    var q = new URLSearchParams(search || "");
    var plan = q.get("plan") === "business" ? "business" : "pro";
    var cycle = q.get("cycle") === "monthly" ? "monthly" : "annual";
    return { plan: plan, cycle: cycle };
  }

  function byId(id) { return g.document ? g.document.getElementById(id) : null; }
  function put(id, html) { var n = byId(id); if (n) n.innerHTML = html; }
  function status(msg, kind) {
    var n = byId("up-status");
    if (!n) return;
    n.textContent = msg;
    n.setAttribute("data-kind", kind || "info");
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }

  function boot(deps) {
    deps = deps || {};
    var worker = deps.worker || (g.PRISM && g.PRISM.WORKER) || "";
    var getToken = deps.getToken || function () {
      return (g.PRFAuth && g.PRFAuth.getToken) ? g.PRFAuth.getToken() : Promise.resolve(null);
    };
    var navigate = deps.navigate || function (href) { g.location.href = href; };
    var mountSignIn = deps.mountSignIn || function (el) {
      // Clerk only runs on a secure origin, so a page opened over plain http cannot mount a card.
      // Say what to do instead of leaving an empty box where a sign-in form should be.
      if (g.PRFAuth && g.PRFAuth.enabled && g.PRFAuth.mountSignIn) {
        var slot = g.document.createElement("div");
        el.appendChild(slot);
        return g.PRFAuth.mountSignIn(slot);
      }
      el.innerHTML = '<a class="up-pay" href="account.html">Sign in to continue</a>';
      return Promise.resolve();
    };
    var fetchFn = deps.fetch || function (u, i) { return g.fetch(u, i); };
    if (!worker) return;

    var params = resolveParams(g.location.search);
    var plan = PLANS[params.plan];
    var pending = false;

    renderSummary(params, plan);

    function renderSummary(p, spec) {
      var html = '<p class="up-kicker">Step 2 of 2 &middot; confirm the plan</p>' +
        '<h1 class="up-title">' + esc(spec.label) + '</h1>' +
        '<p class="up-price"><span class="up-price-num">$' + spec.price[p.cycle] + '</span> per month &middot; ' +
        esc(spec.charge[p.cycle]) + '</p>' +
        '<ul class="up-bullets">' + spec.bullets.map(function (b) { return "<li>" + esc(b) + "</li>"; }).join("") + '</ul>';
      put("up-summary", html);
    }

    function askEntitlement(token) {
      return fetchFn(worker + "/api/billing/entitlement", { headers: { authorization: "Bearer " + token } })
        .then(function (r) {
          if (r.status === 401) return { unauthenticated: true };
          if (!r.ok) throw new Error("entitlement " + r.status);
          return r.json();
        });
    }

    function showSignInCard() {
      var slot = byId("up-auth");
      if (!slot) return;
      slot.textContent = "";
      mountSignIn(slot);
    }

    function signedOut(why) {
      put("up-action", "");
      showSignInCard();
      status(why || "Sign in to continue — the plan you picked is kept on this page.", "wait");
    }

    function alreadyOn(ent) {
      var through = ent && ent.paid_until ? new Date(ent.paid_until).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;
      put("up-action", "");
      status("You are already on " + (ent.plan || params.plan) + (through ? ", paid through " + through : "") +
        ". Nothing further is charged, and no second subscription was started.", "ok");
    }

    function ready() {
      put("up-auth", "");
      put("up-action", '<button type="button" class="up-pay">Continue to PayPal</button>');
      var btn = byId("up-action").querySelector("button");
      btn.addEventListener("click", function () { subscribe(btn); });
      status("You'll finish the payment with PayPal. Nothing is charged until you approve it there.", "info");
    }

    function subscribe(btn) {
      // The guard is the button's disabled state, not a visual flourish: PayPal creates a live
      // subscription per request, so a double click must not reach the Worker twice.
      if (pending) return;
      pending = true;
      btn.setAttribute("disabled", "");
      btn.setAttribute("aria-disabled", "true");
      status("Opening PayPal…", "wait");
      var settle = function (token) {
        return fetchFn(worker + "/api/billing/paypal/subscribe", {
          method: "POST",
          headers: { "content-type": "application/json", authorization: "Bearer " + token },
          body: JSON.stringify({ plan: params.plan, cycle: params.cycle }),
        });
      };
      Promise.resolve(getToken()).then(function (token) {
        if (!token) { pending = false; signedOut("Your session expired — sign in again to continue."); return; }
        return settle(token);
      }).then(function (r) {
        if (!r) return;
        if (r.status === 401) { pending = false; signedOut("Your session expired — sign in again to continue."); return; }
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.status === 201 && j && j.approveUrl) { navigate(j.approveUrl); return; }
          pending = false;
          btn.removeAttribute("disabled");
          btn.setAttribute("aria-disabled", "false");
          if (r.status === 201) { status("The server created a subscription but did not return a PayPal link, so nothing was opened. Try again; if it repeats, no payment has been taken.", "warn"); return; }
          if (r.status === 429) { status("Too many checkout requests at once — try again shortly.", "warn"); return; }
          if (r.status === 402) { status("PayPal answered 402: this plan is not available for purchase on this deployment.", "warn"); return; }
          if (r.status === 503 || j.configured === false) { status("Billing is not configured on this deployment, so no checkout can be started. Nothing was charged.", "warn"); return; }
          if (r.status >= 500) { status("PayPal refused to create the subscription" + (j.detail ? ": " + esc(String(j.detail)) : "") + ". Nothing has been charged yet.", "error"); return; }
          status("The checkout could not be started" + (j.error ? ": " + esc(String(j.error)) : "") + ". Nothing has been charged.", "error");
        });
      }).catch(function () {
        pending = false;
        btn.removeAttribute("disabled");
        btn.setAttribute("aria-disabled", "false");
        status("The checkout request could not reach the server — check the connection and try again. Nothing has been charged.", "error");
      });
    }

    Promise.resolve(getToken()).then(function (token) {
      if (!token) { signedOut(); return null; }
      return askEntitlement(token).then(function (ent) {
        if (ent.unauthenticated) { signedOut(); return; }
        var rank = { free: 0, pro: 1, business: 2 };
        if (ent.entitled && (rank[ent.plan] || 0) >= rank[params.plan]) { alreadyOn(ent); return; }
        ready();
      });
    }).catch(function () {
      status("The plan check could not reach the server — reload to try again. Nothing has been charged.", "error");
    });
  }

  g.PrismUpgrade = { resolveParams: resolveParams, boot: boot, PLANS: PLANS };

  if (g.document && g.PRISM && g.PRISM.WORKER) {
    var start = function () { if (byId("up-summary")) boot({}); };
    if (g.document.readyState === "loading") g.document.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
