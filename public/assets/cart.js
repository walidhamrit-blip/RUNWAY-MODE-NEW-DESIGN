/* RUNWAY — page panier : rendu des lignes et du récapitulatif via /api/quote. */
(function () {
  "use strict";
  var root = document.querySelector("[data-cart-page]");
  if (!root || !window.RWStore) return;

  var linesEl = root.querySelector("[data-cart-lines]");
  var summaryEl = root.querySelector("[data-cart-summary]");
  var statusEl = root.querySelector("[data-cart-status]");
  var checkoutBtn = root.querySelector("[data-cart-checkout]");
  var freeShipEl = root.querySelector("[data-free-shipping]");
  var money = window.RWStore.formatMoney;

  function lineTemplate(line, currency, locale) {
    var max = line.maxQuantity == null ? 20 : Math.max(1, line.maxQuantity);
    return (
      '<article class="cart-line" data-line="' + RWStore.escapeHtml(line.variantId) + '">' +
        '<a class="cart-line__media" href="/products/' + RWStore.escapeHtml(line.productHandle) + '">' +
          (line.imageUrl
            ? '<img src="' + RWStore.escapeHtml(line.imageUrl) + '" alt="" width="84" height="84" loading="lazy">'
            : "") +
        "</a>" +
        '<div class="cart-line__content">' +
          '<a class="cart-line__title" href="/products/' + RWStore.escapeHtml(line.productHandle) + '">' +
            RWStore.escapeHtml(line.title) +
          "</a>" +
          '<p class="cart-line__meta">Taille ' + RWStore.escapeHtml(line.variantTitle) + " · " +
            RWStore.escapeHtml(line.subtitle) + "</p>" +
          '<div class="cart-line__controls">' +
            '<div class="qty" role="group" aria-label="Quantité">' +
              '<button type="button" data-qty="-1" aria-label="Diminuer la quantité">−</button>' +
              '<input type="number" inputmode="numeric" min="1" max="' + max + '" value="' + line.quantity +
                '" aria-label="Quantité pour ' + RWStore.escapeHtml(line.title) + '" data-qty-input>' +
              '<button type="button" data-qty="1" aria-label="Augmenter la quantité">+</button>' +
            "</div>" +
            '<button type="button" class="link-quiet" data-remove>Retirer</button>' +
          "</div>" +
        "</div>" +
        '<div class="cart-line__price">' + money(line.lineTotalCents, currency, locale) + "</div>" +
      "</article>"
    );
  }

  function summaryTemplate(quote, currency, locale) {
    var rows = [];
    rows.push('<div class="summary__row"><span>Sous-total</span><span>' + money(quote.subtotalCents, currency, locale) + "</span></div>");
    if (quote.discountCents > 0) {
      var labels = quote.discounts.map(function (discount) { return discount.lookName; }).join(", ");
      rows.push(
        '<div class="summary__row summary__row--muted"><span>Remise look complet<br><small>' +
        RWStore.escapeHtml(labels) + "</small></span><span>−" + money(quote.discountCents, currency, locale) + "</span></div>"
      );
    }
    rows.push(
      '<div class="summary__row"><span>Livraison</span><span>' +
      (quote.shippingCents === 0 ? "Offerte" : money(quote.shippingCents, currency, locale)) +
      "</span></div>"
    );
    rows.push(
      '<div class="summary__total"><span>Total</span><span>' + money(quote.totalCents, currency, locale) + "</span></div>"
    );
    var note = quote.shippingCents > 0 && quote.freeShippingThresholdCents > 0
      ? "Plus que " + money(Math.max(0, quote.freeShippingThresholdCents - (quote.subtotalCents - quote.discountCents)), currency, locale) + " pour la livraison offerte."
      : "Taxes incluses. Livraison offerte.";
    return (
      "<h2>Récapitulatif</h2>" +
      rows.join("") +
      '<p class="summary__note">' + note + " Paiement sécurisé, aucune donnée bancaire stockée.</p>" +
      '<div class="summary__cta"><a class="btn btn--primary btn--block" href="/checkout">Commander</a></div>' +
      '<p class="summary__note"><a class="link-quiet" href="/collections/all">Continuer mes achats</a></p>'
    );
  }

  function emptyTemplate() {
    return (
      '<div class="empty-state">' +
        "<p>Votre panier est vide.</p>" +
        '<a class="btn" href="/collections/all">Découvrir la collection</a>' +
      "</div>"
    );
  }

  function bind() {
    if (linesEl) {
      linesEl.addEventListener("click", function (event) {
        var target = event.target;
        var article = target.closest("[data-line]");
        if (!article) return;
        var variantId = article.getAttribute("data-line");

        if (target.closest("[data-remove]")) {
          window.RWStore.remove(variantId);
          return;
        }

        var stepBtn = target.closest("[data-qty]");
        if (stepBtn) {
          var input = article.querySelector("[data-qty-input]");
          var current = input ? Number(input.value) : 1;
          var next = current + Number(stepBtn.getAttribute("data-qty"));
          window.RWStore.setQuantity(variantId, Math.max(0, next));
        }
      });

      linesEl.addEventListener("change", function (event) {
        var input = event.target.closest("[data-qty-input]");
        if (!input) return;
        var article = input.closest("[data-line]");
        if (!article) return;
        window.RWStore.setQuantity(article.getAttribute("data-line"), Number(input.value));
      });
    }
  }

  function render() {
    var entries = window.RWStore.readEntries();
    if (entries.length === 0) {
      if (linesEl) linesEl.innerHTML = emptyTemplate();
      if (summaryEl) summaryEl.innerHTML = "";
      if (checkoutBtn) checkoutBtn.setAttribute("aria-disabled", "true");
      if (freeShipEl) freeShipEl.textContent = "";
      return;
    }

    if (statusEl) statusEl.textContent = "Mise à jour…";
    window.RWStore.quote(entries)
      .then(function (quote) {
        if (statusEl) statusEl.textContent = "";
        if (quote.lines.length === 0) {
          if (linesEl) linesEl.innerHTML = emptyTemplate();
          if (summaryEl) summaryEl.innerHTML = "";
          if (checkoutBtn) checkoutBtn.setAttribute("aria-disabled", "true");
          return;
        }
        if (linesEl) {
          linesEl.innerHTML = quote.lines
            .map(function (line) { return lineTemplate(line, quote.currency, quote.locale); })
            .join("");
        }
        if (summaryEl) summaryEl.innerHTML = summaryTemplate(quote, quote.currency, quote.locale);
        if (checkoutBtn) checkoutBtn.setAttribute("aria-disabled", quote.issues.length ? "true" : "false");
        if (freeShipEl) {
          freeShipEl.textContent = quote.discountCents > 0 ? "Remise look complet appliquée." : "";
        }
        if (quote.issues.length && statusEl) {
          statusEl.textContent = quote.issues.map(function (issue) { return issue.message; }).join(" ");
        }
      })
      .catch(function (error) {
        if (statusEl) statusEl.textContent = error.message || "Panier indisponible pour le moment.";
      });
  }

  bind();
  render();
  document.addEventListener("rw:cart", render);
})();
