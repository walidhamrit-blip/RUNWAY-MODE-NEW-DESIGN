/* RUNWAY — simulateur d'essayage (/essayage).
   Aucune requête réseau : tout est calculé à partir du catalogue injecté
   (window.__RUNWAY_FITTING__) et le panier passe par window.RWStore. */
(function () {
  "use strict";

  var root = document.querySelector("[data-fitting]");
  var data = window.__RUNWAY_FITTING__;
  if (!root || !data) return;

  var CATEGORIES = ["haut", "bas", "chaussure"];
  var items = {};
  (data.items || []).forEach(function (item) {
    items[item.id] = item;
  });

  var state = {
    audience: root.getAttribute("data-audience") === "femme" ? "femme" : "homme",
    fit: root.getAttribute("data-fit") || "",
    picks: { haut: null, bas: null, chaussure: null },
    sizes: {}
  };

  var lookImg = root.querySelector("[data-board-look]");
  var figure = root.querySelector("[data-board-figure]");
  var slots = root.querySelector("[data-board-slots]");
  var caption = root.querySelector("[data-board-caption]");
  var lines = root.querySelector("[data-board-lines]");
  var summary = root.querySelector("[data-board-summary]");
  var subtotalEl = root.querySelector("[data-board-subtotal]");
  var bundleRow = root.querySelector("[data-board-bundle-row]");
  var bundleEl = root.querySelector("[data-board-bundle]");
  var totalEl = root.querySelector("[data-board-total]");
  var addButton = root.querySelector("[data-board-add]");
  var cards = Array.prototype.slice.call(root.querySelectorAll("[data-pick]"));

  var settings = data.settings || {};
  function money(cents) {
    var amount = (isFinite(cents) ? cents : 0) / 100;
    try {
      return new Intl.NumberFormat(settings.locale || "fr-FR", {
        style: "currency",
        currency: settings.currency || "EUR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(amount);
    } catch (error) {
      return amount.toFixed(2) + " €";
    }
  }

  function selectedHandles() {
    return CATEGORIES.map(function (category) {
      return state.picks[category];
    }).filter(Boolean);
  }

  function variantOptions(item) {
    return (item.variants || []).filter(function (variant) {
      return variant.a && (variant.stock === undefined || variant.stock > 0);
    });
  }

  /* ---------- Filtre de coupe ---------- */

  function applyFit() {
    cards.forEach(function (card) {
      var hidden = state.fit !== "" && card.getAttribute("data-fit") !== state.fit;
      card.hidden = hidden;
      if (hidden && card.querySelector("input").checked) {
        card.querySelector("input").checked = false;
        state.picks[card.getAttribute("data-category")] = null;
      }
    });
    root.querySelectorAll("[data-group]").forEach(function (group) {
      var visible = group.querySelectorAll("[data-pick]:not([hidden])").length;
      group.setAttribute("data-empty", visible === 0 ? "true" : "false");
    });
  }

  /* ---------- Aperçu ---------- */

  function matchingLook() {
    var handles = selectedHandles();
    if (handles.length !== 3) return null;
    var sorted = handles.slice().sort().join("|");
    for (var i = 0; i < (data.looks || []).length; i += 1) {
      var look = data.looks[i];
      if (look.audience !== state.audience) continue;
      if ((look.products || []).slice().sort().join("|") === sorted) return look;
    }
    return null;
  }

  function renderLook(look) {
    if (lookImg) {
      lookImg.src = look.image;
      lookImg.alt = look.name + " — " + look.description;
      lookImg.hidden = false;
    }
    if (figure) figure.hidden = true;
    if (slots) {
      slots.hidden = false;
      slots.className = "board__slots board__slots--pins";
      slots.innerHTML = "";
      (look.items || []).forEach(function (item, index) {
        var product = items[item.handle];
        var pin = document.createElement("span");
        pin.className = "board__pin";
        pin.style.left = (item.pinX || 46) + "%";
        pin.style.top = (item.pinY || 30) + "%";
        var dot = document.createElement("span");
        dot.className = "board__pin-dot";
        dot.textContent = String(index + 1);
        var label = document.createElement("span");
        label.className = "board__pin-label";
        label.textContent = (product && product.name) || item.name || item.handle;
        pin.appendChild(dot);
        pin.appendChild(label);
        slots.appendChild(pin);
      });
    }
    if (caption) caption.textContent = "Look du défilé : « " + look.name + " » — " + look.description;
  }

  function renderBoard() {
    var handles = selectedHandles();
    if (lookImg) lookImg.hidden = true;
    if (figure) figure.hidden = false;
    if (slots) {
      slots.hidden = false;
      slots.className = "board__slots";
      slots.innerHTML = "";
      CATEGORIES.forEach(function (category) {
        var handle = state.picks[category];
        var slot = document.createElement("span");
        slot.className = "board__slot";
        slot.setAttribute("data-slot", category);
        if (handle && items[handle]) {
          var img = document.createElement("img");
          img.src = items[handle].image;
          img.alt = items[handle].name;
          img.loading = "lazy";
          slot.appendChild(img);
        }
        slots.appendChild(slot);
      });
    }
    if (caption) {
      var missing = CATEGORIES.filter(function (category) {
        return !state.picks[category];
      });
      caption.textContent = missing.length
        ? "Encore " +
          missing
            .map(function (category) {
              return category === "haut" ? "un haut" : category === "bas" ? "un bas" : "une paire";
            })
            .join(", ") +
          " pour compléter la tenue."
        : "Votre tenue : " +
          CATEGORIES.map(function (category) {
            return items[state.picks[category]].name;
          }).join(" · ");
    }
  }

  /* ---------- Lignes + total ---------- */

  function renderLines() {
    if (!lines) return;
    lines.innerHTML = "";
    var total = 0;
    var count = 0;
    CATEGORIES.forEach(function (category) {
      var handle = state.picks[category];
      if (!handle || !items[handle]) return;
      var item = items[handle];
      total += item.priceCents;
      count += 1;

      var row = document.createElement("li");
      row.className = "board__line";

      var name = document.createElement("span");
      name.className = "board__line-name";
      name.textContent = item.name;
      row.appendChild(name);

      var options = variantOptions(item);
      if (options.length > 1) {
        var select = document.createElement("select");
        select.className = "board__line-size";
        select.setAttribute("aria-label", "Taille pour " + item.name);
        options.forEach(function (variant) {
          var option = document.createElement("option");
          option.value = variant.id;
          option.textContent = variant.o[0];
          select.appendChild(option);
        });
        if (state.sizes[handle]) select.value = state.sizes[handle];
        state.sizes[handle] = select.value;
        select.addEventListener("change", function () {
          state.sizes[handle] = select.value;
        });
        row.appendChild(select);
      } else if (options.length === 1) {
        state.sizes[handle] = options[0].id;
      }

      var price = document.createElement("span");
      price.className = "board__line-price";
      price.textContent = money(item.priceCents);
      row.appendChild(price);
      lines.appendChild(row);
    });

    var complete = count === 3;
    var discount = complete
      ? Math.round((total * (settings.bundleDiscountPercent || 10)) / 100)
      : 0;

    if (subtotalEl) subtotalEl.textContent = money(total);
    if (bundleEl) bundleEl.textContent = "−" + money(discount);
    if (bundleRow) bundleRow.hidden = !complete;
    if (totalEl) totalEl.textContent = money(total - discount);
    if (summary) summary.hidden = total === 0;
    if (addButton) {
      var ready =
        complete &&
        CATEGORIES.every(function (category) {
          return !!state.sizes[state.picks[category]];
        });
      addButton.disabled = !ready;
    }
  }

  function render() {
    applyFit();
    var look = matchingLook();
    if (look) renderLook(look);
    else renderBoard();
    renderLines();
  }

  /* ---------- Ajout au panier ---------- */

  if (addButton) {
    addButton.addEventListener("click", function () {
      var entries = CATEGORIES.map(function (category) {
        return { variantId: state.sizes[state.picks[category]], quantity: 1 };
      }).filter(function (entry) {
        return !!entry.variantId;
      });
      if (entries.length !== 3) return;
      if (window.RWStore && typeof window.RWStore.addEntries === "function") {
        window.RWStore.addEntries(entries);
        addButton.textContent = "Tenue ajoutée ✓";
        window.setTimeout(function () {
          addButton.textContent = "Ajouter la tenue au panier";
        }, 2200);
      }
    });
  }

  /* ---------- Écouteurs ---------- */

  root.querySelectorAll('input[name="audience"]').forEach(function (input) {
    input.addEventListener("change", function () {
      state.audience = input.value;
      render();
    });
  });

  root.querySelectorAll('input[name="fit"]').forEach(function (input) {
    input.addEventListener("change", function () {
      state.fit = input.value;
      render();
    });
  });

  cards.forEach(function (card) {
    card.querySelector("input").addEventListener("change", function () {
      var category = card.getAttribute("data-category");
      state.picks[category] = card.getAttribute("data-handle");
      state.sizes[card.getAttribute("data-handle")] = null;
      render();
    });
  });

  render();
})();
