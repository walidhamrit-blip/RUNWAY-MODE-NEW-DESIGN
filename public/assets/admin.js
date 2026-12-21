/* RUNWAY — petites aides côté administration. */
(function () {
  "use strict";

  // Confirmation avant les actions destructrices.
  var forms = document.querySelectorAll("form[data-confirm]");
  for (var i = 0; i < forms.length; i += 1) {
    forms[i].addEventListener("submit", function (event) {
      var message = this.getAttribute("data-confirm") || "Confirmer cette action ?";
      if (!window.confirm(message)) event.preventDefault();
    });
  }

  // Dimensions de l'image uploadée : évite les images étirées côté boutique.
  var inputs = document.querySelectorAll("[data-image-input]");
  for (var j = 0; j < inputs.length; j += 1) {
    inputs[j].addEventListener("change", function () {
      var file = this.files && this.files[0];
      var form = this.closest("form");
      if (!file || !form) return;
      var image = new Image();
      var objectUrl = URL.createObjectURL(file);
      image.onload = function () {
        var widthInput = form.querySelector("[data-image-width]");
        var heightInput = form.querySelector("[data-image-height]");
        if (widthInput) widthInput.value = String(image.naturalWidth);
        if (heightInput) heightInput.value = String(image.naturalHeight);
        URL.revokeObjectURL(objectUrl);
      };
      image.onerror = function () { URL.revokeObjectURL(objectUrl); };
      image.src = objectUrl;
    });
  }

  // Handle généré depuis le titre si le champ reste vide.
  var title = document.getElementById("title");
  var handle = document.getElementById("handle");
  if (title && handle) {
    title.addEventListener("blur", function () {
      if (handle.value.trim()) return;
      handle.value = title.value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 80);
    });
  }
})();
