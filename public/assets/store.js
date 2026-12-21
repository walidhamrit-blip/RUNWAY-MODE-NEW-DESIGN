/* RUNWAY — panier client partagé par toutes les pages boutique.
   Le panier vit dans localStorage ; les prix sont TOUJOURS recalculés par le
   serveur (/api/quote, /api/checkout). */
(function () {
  "use strict";

  var BAG_KEY = "runway-bag-v4";
  var MAX_QTY = 20;
  var MAX_LINES = 50;

  /** Normalise un identifiant de variante (« 12 », "v12" -> "v12"). */
  function normalizeVariantId(value) {
    if (typeof value !== "string" && typeof value !== "number") return null;
    var match = /^\s*v?(\d{1,12})\s*$/.exec(String(value));
    return match ? "v" + match[1] : null;
  }

  function readEntries() {
    var out = [];
    try {
      var raw = localStorage.getItem(BAG_KEY);
      if (!raw) return out;
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return out;
      var seen = {};
      for (var i = 0; i < parsed.length; i += 1) {
        var entry = parsed[i];
        if (!entry) continue;
        var variantId = normalizeVariantId(entry.variantId);
        if (!variantId || seen[variantId]) continue;
        seen[variantId] = true;
        var qty = Math.floor(Number(entry.quantity));
        if (!isFinite(qty) || qty < 1) qty = 1;
        out.push({ variantId: variantId, quantity: Math.min(MAX_QTY, qty) });
        if (out.length >= MAX_LINES) break;
      }
    } catch (error) {
      return [];
    }
    return out;
  }

  function writeEntries(entries) {
    try {
      localStorage.setItem(BAG_KEY, JSON.stringify(entries));
    } catch (error) {
      /* quota / mode privé : le panier reste en mémoire */
    }
  }

  function count(entries) {
    entries = entries || readEntries();
    return entries.reduce(function (sum, entry) { return sum + entry.quantity; }, 0);
  }

  function updateCartCount() {
    var total = count();
    var targets = document.querySelectorAll("[data-cart-count]");
    for (var i = 0; i < targets.length; i += 1) {
      targets[i].textContent = String(total);
      targets[i].setAttribute("data-empty", total === 0 ? "true" : "false");
    }
    document.dispatchEvent(new CustomEvent("rw:cart", { detail: { count: total } }));
    return total;
  }

  function addEntries(items) {
    var merged = {};
    var order = [];
    var entries = readEntries();
    for (var i = 0; i < entries.length; i += 1) {
      merged[entries[i].variantId] = entries[i].quantity;
      order.push(entries[i].variantId);
    }
    for (var j = 0; j < items.length; j += 1) {
      var item = items[j];
      if (!item) continue;
      var itemId = normalizeVariantId(item.variantId || item.id);
      if (!itemId) continue;
      var qty = Math.floor(Number(item.quantity || 1));
      if (!isFinite(qty) || qty < 1) qty = 1;
      if (merged[itemId] === undefined) order.push(itemId);
      var current = merged[itemId] || 0;
      merged[itemId] = Math.min(MAX_QTY, current + qty);
    }
    var next = [];
    for (var k = 0; k < order.length && next.length < MAX_LINES; k += 1) {
      next.push({ variantId: order[k], quantity: merged[order[k]] });
    }
    writeEntries(next);
    updateCartCount();
    return count(next);
  }

  function setQuantity(variantId, quantity) {
    var qty = Math.floor(Number(quantity));
    var entries = readEntries();
    var next = [];
    for (var i = 0; i < entries.length; i += 1) {
      if (entries[i].variantId !== variantId) { next.push(entries[i]); continue; }
      if (qty > 0) next.push({ variantId: variantId, quantity: Math.min(MAX_QTY, qty) });
    }
    writeEntries(next);
    updateCartCount();
    return count(next);
  }

  function remove(variantId) {
    return setQuantity(variantId, 0);
  }

  function clear() {
    writeEntries([]);
    updateCartCount();
  }

  function formatMoney(cents, currency, locale) {
    var amount = (isFinite(cents) ? cents : 0) / 100;
    try {
      return new Intl.NumberFormat(locale || "fr-FR", {
        style: "currency",
        currency: currency || "EUR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(amount);
    } catch (error) {
      return amount.toFixed(2) + " " + (currency || "EUR");
    }
  }

  function requestJSON(url, options) {
    return fetch(url, options).then(function (response) {
      return response
        .json()
        .catch(function () { return {}; })
        .then(function (body) {
          if (!response.ok) {
            var error = new Error((body && body.error) || "Une erreur est survenue.");
            error.status = response.status;
            error.body = body;
            throw error;
          }
          return body;
        });
    });
  }

  function quote(entries) {
    return requestJSON("/api/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: (entries || readEntries()).map(function (entry) {
          return { variantId: entry.variantId, quantity: entry.quantity };
        })
      })
    });
  }

  var storePromise = null;
  function getStore() {
    if (!storePromise) {
      storePromise = requestJSON("/api/store").catch(function () { return null; });
    }
    return storePromise;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  var toastEl = null;
  var toastTimer = null;
  function toast(message) {
    if (!message) return;
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.setAttribute("data-open", "true");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.setAttribute("data-open", "false");
    }, 2600);
  }

  function wireMenu() {
    var toggle = document.querySelector("[data-menu-toggle]");
    var nav = document.querySelector("[data-site-nav]");
    if (!toggle || !nav) return;
    toggle.addEventListener("click", function () {
      var open = nav.getAttribute("data-open") === "true";
      nav.setAttribute("data-open", open ? "false" : "true");
      toggle.setAttribute("aria-expanded", open ? "false" : "true");
    });
  }

  function wireNewsletter() {
    var forms = document.querySelectorAll("[data-newsletter]");
    for (var i = 0; i < forms.length; i += 1) {
      (function (form) {
        var message = form.querySelector("[data-newsletter-msg]");
        form.addEventListener("submit", function (event) {
          event.preventDefault();
          var input = form.querySelector('input[type="email"]');
          if (!input) return;
          var email = input.value.trim();
          if (!email) return;
          var button = form.querySelector("button");
          if (button) button.disabled = true;
          requestJSON("/api/newsletter", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: email })
          })
            .then(function () {
              if (message) {
                message.textContent = "Merci, vous êtes inscrit(e).";
                message.setAttribute("data-state", "ok");
              }
              form.reset();
            })
            .catch(function (error) {
              if (message) {
                message.textContent = error.message || "Inscription impossible.";
                message.setAttribute("data-state", "error");
              }
            })
            .then(function () {
              if (button) button.disabled = false;
            });
        });
      })(forms[i]);
    }
  }

  function init() {
    updateCartCount();
    wireMenu();
    wireNewsletter();
    window.addEventListener("storage", function (event) {
      if (event.key === BAG_KEY) updateCartCount();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.RWStore = {
    key: BAG_KEY,
    readEntries: readEntries,
    addEntries: addEntries,
    setQuantity: setQuantity,
    remove: remove,
    clear: clear,
    count: count,
    updateCartCount: updateCartCount,
    formatMoney: formatMoney,
    normalizeVariantId: normalizeVariantId,
    quote: quote,
    getStore: getStore,
    toast: toast,
    escapeHtml: escapeHtml,
    requestJSON: requestJSON
  };
})();
