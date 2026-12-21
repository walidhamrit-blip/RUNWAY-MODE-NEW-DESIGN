/* RUNWAY — fiche produit : sélection de variante, quantité, ajout au panier. */
(function () {
  "use strict";
  var root = document.querySelector("[data-pdp]");
  if (!root || !window.RWStore) return;

  var dataEl = root.querySelector("script[data-pdp-variants]");
  var variants = [];
  try {
    variants = JSON.parse(dataEl ? dataEl.textContent : "[]");
  } catch (error) {
    variants = [];
  }

  var inputs = root.querySelectorAll('input[name="variant"]');
  var addBtn = root.querySelector("[data-add-to-cart]");
  var qtyInput = root.querySelector("[data-qty-input]");
  var stockNote = root.querySelector("[data-stock-note]");
  var selectedEl = root.querySelector("[data-selected-label]");

  function selectedVariant() {
    for (var i = 0; i < inputs.length; i += 1) {
      if (inputs[i].checked) {
        return variants.filter(function (variant) { return variant.id === inputs[i].value; })[0] || null;
      }
    }
    return null;
  }

  function qty() {
    var value = Math.floor(Number(qtyInput ? qtyInput.value : 1));
    if (!isFinite(value) || value < 1) value = 1;
    return Math.min(20, value);
  }

  function refresh() {
    var variant = selectedVariant();
    if (selectedEl) selectedEl.textContent = variant ? variant.title : "";
    if (stockNote) {
      if (!variant) {
        stockNote.textContent = "Choisissez une taille.";
      } else if (!variant.available) {
        stockNote.textContent = "Taille épuisée.";
      } else if (variant.stock > 0 && variant.stock <= 3) {
        stockNote.textContent = "Plus que " + variant.stock + " en stock.";
      } else {
        stockNote.textContent = "En stock — expédition sous 24 h.";
      }
    }
    if (addBtn) {
      addBtn.disabled = !variant || !variant.available;
      addBtn.textContent = variant && !variant.available ? "Taille épuisée" : "Ajouter au panier";
    }
  }

  for (var i = 0; i < inputs.length; i += 1) {
    inputs[i].addEventListener("change", refresh);
  }

  var steps = root.querySelectorAll("[data-qty-step]");
  for (var j = 0; j < steps.length; j += 1) {
    steps[j].addEventListener("click", function (event) {
      event.preventDefault();
      if (!qtyInput) return;
      var next = qty() + Number(this.getAttribute("data-qty-step"));
      qtyInput.value = String(Math.max(1, Math.min(20, next)));
      refresh();
    });
  }

  if (qtyInput) qtyInput.addEventListener("change", refresh);

  if (addBtn) {
    addBtn.addEventListener("click", function () {
      var variant = selectedVariant();
      if (!variant || !variant.available) return;
      window.RWStore.addEntries([{ variantId: variant.id, quantity: qty() }]);
      window.RWStore.toast("Ajouté au panier — " + variant.title);
      addBtn.textContent = "Ajouté ✓";
      setTimeout(refresh, 1600);
    });
  }

  refresh();
})();
