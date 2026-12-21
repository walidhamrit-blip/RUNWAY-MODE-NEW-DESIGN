-- RUNWAY — correspondance défilé ↔ articles + base du simulateur d'essayage
--
-- 1) Les produits gagnent une catégorie (haut / bas / chaussure) et une coupe
--    (slim / regular / ample) : c'est ce qui alimente les sélecteurs du simulateur.
-- 2) Les looks gagnent un public (homme / femme) : le défilé et le simulateur
--    filtrent les mannequins sur ce champ.
-- 3) Les articles d'un look portent leur position de pin (en % de l'image), pour
--    que le point cliquable corresponde vraiment au vêtement porté sur la photo.
-- 4) Trois bas rejoignent le catalogue : sans eux, une tenue reste incomplète et
--    le choix « slim / ample » n'a pas de sens.

ALTER TABLE products ADD COLUMN category TEXT NOT NULL DEFAULT 'haut';
ALTER TABLE products ADD COLUMN fit TEXT NOT NULL DEFAULT 'regular';
ALTER TABLE looks ADD COLUMN audience TEXT NOT NULL DEFAULT 'mixte';
ALTER TABLE look_items ADD COLUMN pin_x REAL;
ALTER TABLE look_items ADD COLUMN pin_y REAL;

-- Catégories et coupes du catalogue existant
UPDATE products SET category = 'chaussure' WHERE handle IN ('tatum-5-orbit-copy', 'tatum-5-orbit', 'air-jordan-12-retro-copy');
UPDATE products SET category = 'bas' WHERE handle IN ('jean-slim', 'jean-ample', 'chino-regular');
UPDATE products SET fit = 'ample' WHERE handle IN ('tshirt', 'sweatshirt-plus');

-- Bas du catalogue
INSERT OR IGNORE INTO products
  (id, handle, title, subtitle, vendor, description, details, price_cents, image_url, image_alt,
   image_width, image_height, option_name, status, featured, position, seo_title, seo_description,
   category, fit)
VALUES
  (9, 'jean-slim', 'Jean Slim', 'Denim · Coupe ajustée', 'RUNWAY',
   'Denim brut 13 oz, coupe ajustée qui suit la jambe sans mouler. La base de la silhouette au défilé.',
   'Denim de coton 13 oz, légèrement stretché
Coupe ajustée, taille mi-haute
Cinq poches, surpiqûres ton sur ton',
   12900, '/assets/products/jean-slim.webp', 'Jean Slim', 800, 1000, 'Taille', 'active', 0, 9,
   'Jean Slim denim brut — RUNWAY', 'Jean ajusté en denim 13 oz, taille mi-haute, coupe nette.',
   'bas', 'slim'),

  (10, 'jean-ample', 'Jean Ample', 'Denim · Coupe large', 'RUNWAY',
   'Denim délavé au tombé large, taille haute et jambe droite. L''ampleur maîtrisée du lookbook.',
   'Denim délavé 12 oz
Coupe large, taille haute
Jambe droite, ourlet brut',
   13900, '/assets/products/jean-ample.webp', 'Jean Ample', 800, 1000, 'Taille', 'active', 0, 10,
   'Jean Ample denim délavé — RUNWAY', 'Jean large en denim délavé, taille haute, jambe droite.',
   'bas', 'ample'),

  (11, 'chino-regular', 'Chino Regular', 'Coton · Coupe droite', 'RUNWAY',
   'Chino de coton noir, coupe droite et tombé net. La pièce qui calme une tenue de molleton.',
   'Coton sergé 320 g/m²
Coupe droite, taille normale
Poches italiennes, ceinture doublée',
   11900, '/assets/products/chino-regular.webp', 'Chino Regular', 800, 1000, 'Taille', 'active', 0, 11,
   'Chino Regular coton noir — RUNWAY', 'Chino en coton sergé, coupe droite, taille normale.',
   'bas', 'regular');

-- Tailles des bas (28 → 36)
INSERT OR IGNORE INTO variants (id, product_id, sku, option_value, stock, available, position) VALUES
  (42, 9,  'RW-JS-28', '28', 6, 1, 0),
  (43, 9,  'RW-JS-30', '30', 9, 1, 1),
  (44, 9,  'RW-JS-32', '32', 11, 1, 2),
  (45, 9,  'RW-JS-34', '34', 8, 1, 3),
  (46, 9,  'RW-JS-36', '36', 4, 1, 4),
  (47, 10, 'RW-JA-28', '28', 5, 1, 0),
  (48, 10, 'RW-JA-30', '30', 8, 1, 1),
  (49, 10, 'RW-JA-32', '32', 10, 1, 2),
  (50, 10, 'RW-JA-34', '34', 7, 1, 3),
  (51, 10, 'RW-JA-36', '36', 3, 1, 4),
  (52, 11, 'RW-CH-28', '28', 7, 1, 0),
  (53, 11, 'RW-CH-30', '30', 9, 1, 1),
  (54, 11, 'RW-CH-32', '32', 12, 1, 2),
  (55, 11, 'RW-CH-34', '34', 8, 1, 3),
  (56, 11, 'RW-CH-36', '36', 5, 1, 4);

-- Looks : chaque photo ne montre que des pièces réellement présentes au catalogue
UPDATE looks SET name = 'Le Classique',
  description = 'Le tee blanc, le jean ajusté, la basket montante.',
  audience = 'femme', image_url = '/assets/lookbook/look-1.webp', position = 0 WHERE id = 1;

UPDATE looks SET name = 'Le Décontracté',
  description = 'Molleton gris chiné, denim large, basket basse.',
  audience = 'femme', image_url = '/assets/lookbook/look-2.webp', position = 1 WHERE id = 2;

UPDATE looks SET name = 'Le Urbain',
  description = 'Hoodie noir, denim large délavé, basket claire.',
  audience = 'homme', image_url = '/assets/lookbook/look-3.webp', position = 2 WHERE id = 3;

UPDATE looks SET name = 'Le Minimal',
  description = 'Molleton sable oversize, chino noir, basket basse.',
  audience = 'homme', image_url = '/assets/lookbook/look-4.webp', position = 3 WHERE id = 4;

UPDATE looks SET name = 'Le Sportif',
  description = 'Hoodie gris, jean ajusté, basket montante.',
  audience = 'femme', image_url = '/assets/lookbook/look-5.webp', position = 4 WHERE id = 5;

UPDATE looks SET name = 'Le Soir',
  description = 'Molleton gris, chino noir, basket claire.',
  audience = 'homme', image_url = '/assets/lookbook/look-6.webp', position = 5 WHERE id = 6;

-- Correspondance article ↔ pin (positions en % de l'image du look)
DELETE FROM look_items;
INSERT INTO look_items (look_id, product_id, position, pin_x, pin_y) VALUES
  (1, 2,  0, 46, 29), (1, 9,  1, 48, 61), (1, 1,  2, 46, 90),
  (2, 3,  0, 46, 28), (2, 10, 1, 48, 60), (2, 8,  2, 46, 90),
  (3, 5,  0, 46, 28), (3, 10, 1, 49, 62), (3, 4,  2, 46, 90),
  (4, 6,  0, 46, 28), (4, 11, 1, 48, 61), (4, 8,  2, 46, 90),
  (5, 7,  0, 46, 27), (5, 9,  1, 48, 60), (5, 1,  2, 46, 90),
  (6, 3,  0, 46, 28), (6, 11, 1, 48, 61), (6, 4,  2, 46, 90);
