/* RUNWAY — tunnel de commande : récapitulatif serveur + création de commande D1. */
(function () {
  "use strict";
  var root = document.querySelector("[data-checkout-page]");
  if (!root || !window.RWStore) return;

  var form = root.querySelector("[data-checkout-form]");
  var summaryEl = root.querySelector("[data-checkout-summary]");
  var alertEl = root.querySelector("[data-checkout-alert]");
  var submitBtn = root.querySelector("[data-checkout-submit]");
  var money = window.RWStore.formatMoney;
  var currentQuote = null;
  var idempotencyKey = getKey();

  function getKey() {
    try {
      var existing = sessionStorage.getItem("runway-checkout-key");
      if (existing) return existing;
      var key = (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random().toString(16).slice(2);
      sessionStorage.setItem("runway-checkout-key", key);
      return key;
    } catch (error) {
      return String(Date.now()) + Math.random().toString(16).slice(2);
    }
  }

  function resetKey() {
    try { sessionStorage.removeItem("runway-checkout-key"); } catch (error) {}
    idempotencyKey = getKey();
  }

  function showAlert(message, kind) {
    if (!alertEl) return;
    alertEl.textContent = message;
    alertEl.className = "alert alert--" + (kind || "error");
    alertEl.hidden = !message;
  }

  function summaryTemplate(quote) {
    if (!quote || quote.lines.length === 0) {
      return '<p class="summary__note">Votre panier est vide.</p>';
    }
    var items = quote.lines
      .map(function (line) {
        return (
          '<div class="summary__row summary__row--muted"><span>' +
          RWStore.escapeHtml(line.title) + " · " + RWStore.escapeHtml(line.variantTitle) +
          " × " + line.quantity + "</span><span>" +
          money(line.lineTotalCents, quote.currency, quote.locale) + "</span></div>"
        );
      })
      .join("");
    var discount = quote.discountCents > 0
      ? '<div class="summary__row"><span>Remise look complet</span><span>−' +
        money(quote.discountCents, quote.currency, quote.locale) + "</span></div>"
      : "";
    return (
      "<h2>Votre commande</h2>" +
      items +
      '<div class="summary__row"><span>Sous-total</span><span>' +
      money(quote.subtotalCents, quote.currency, quote.locale) + "</span></div>" +
      discount +
      '<div class="summary__row"><span>Livraison</span><span>' +
      (quote.shippingCents === 0 ? "Offerte" : money(quote.shippingCents, quote.currency, quote.locale)) +
      "</span></div>" +
      '<div class="summary__total"><span>Total</span><span>' +
      money(quote.totalCents, quote.currency, quote.locale) + "</span></div>"
    );
  }

  function loadSummary() {
    var entries = window.RWStore.readEntries();
    if (entries.length === 0) {
      showAlert("Votre panier est vide.", "error");
      if (submitBtn) submitBtn.disabled = true;
      if (summaryEl) summaryEl.innerHTML = summaryTemplate(null);
      return;
    }
    window.RWStore.quote(entries)
      .then(function (quote) {
        currentQuote = quote;
        if (summaryEl) summaryEl.innerHTML = summaryTemplate(quote);
        if (quote.issues.length) {
          showAlert(quote.issues.map(function (issue) { return issue.message; }).join(" "), "error");
          if (submitBtn) submitBtn.disabled = true;
        }
      })
      .catch(function (error) {
        showAlert(error.message || "Impossible de charger votre panier.", "error");
        if (submitBtn) submitBtn.disabled = true;
      });
  }

  function payload() {
    var entries = window.RWStore.readEntries();
    var data = new FormData(form);
    return {
      items: entries,
      customer: {
        name: data.get("name") || "",
        email: data.get("email") || "",
        phone: data.get("phone") || "",
        line1: data.get("line1") || "",
        line2: data.get("line2") || "",
        postalCode: data.get("postalCode") || "",
        city: data.get("city") || "",
        country: data.get("country") || "FR",
        notes: data.get("notes") || ""
      },
      paymentMethod: data.get("paymentMethod") || "",
      newsletter: data.get("newsletter") === "on"
    };
  }

  if (form) {
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!currentQuote || currentQuote.lines.length === 0) {
        showAlert("Votre panier est vide.", "error");
        return;
      }
      var data = payload();
      if (!data.paymentMethod) {
        showAlert("Choisissez un mode de paiement.", "error");
        return;
      }
      showAlert("", "ok");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Enregistrement…";
      }

      window.RWStore.requestJSON("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey
        },
        body: JSON.stringify(data)
      })
        .then(function (result) {
          window.RWStore.clear();
          resetKey();
          window.location.href = result.redirect;
        })
        .catch(function (error) {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = "Confirmer la commande";
          }
          var message = error.message || "Commande impossible.";
          if (error.body && error.body.fields) {
            var first = Object.keys(error.body.fields)[0];
            if (first) message = error.body.fields[first];
            var field = form.querySelector('[name="' + first + '"]');
            if (field && field.focus) field.focus();
          }
          showAlert(message, "error");
          resetKey();
        });
    });
  }

  loadSummary();
})();
