-- RUNWAY — catalogue de démarrage (reprise de la façade « Try the Look »)
-- L'URL des visuels pointe vers l'hébergement d'origine ; remplacez-les depuis
-- /admin en uploadant vos propres fichiers dans R2 (binding MEDIA).

INSERT OR IGNORE INTO products
  (id, handle, title, subtitle, vendor, description, details, price_cents, image_url, image_alt,
   image_width, image_height, option_name, status, featured, position, seo_title, seo_description)
VALUES
  (1, 'tatum-5-orbit-copy', 'Air Jordan 12 Retro', 'Basket · Lookbook 01', 'Nike',
   'Silhouette montante inspirée des archives du basket. Cuir brossé, lignes graphiques et amorti Nike Air pour un porter quotidien.',
   'Tige cuir pleine fleur et textile respirant
Semelle intermédiaire Nike Air
Finition façon défilé, édition limitée',
   14900, 'https://reel-ref-try-the-look.vercel.app/assets/source-tatum-5-orbit-copy.webp', 'Air Jordan 12 Retro',
   400, 400, 'Taille (EU)', 'active', 1, 1, 'Air Jordan 12 Retro — RUNWAY', 'Basket montante en cuir, amorti Nike Air. Édition lookbook RUNWAY.'),

  (2, 'tshirt', 'Tshirt', 'Maille · Lookbook 01', 'Nike',
   'T-shirt en coton épais, coupe boxy et épaules tombées. La base de chaque look du défilé.',
   'Jersey de coton bio 220 g/m²
Coupe boxy, épaules tombées
Col côtelé renforcé',
   19900, 'https://reel-ref-try-the-look.vercel.app/assets/source-tshirt.webp', 'Tshirt',
   400, 563, 'Taille', 'active', 0, 2, 'Tshirt coton épais — RUNWAY', 'T-shirt boxy en coton bio 220 g/m², pièce du lookbook RUNWAY.'),

  (3, 'sweatshirt', 'Sweatshirt', 'Maille · Lookbook 01', 'Nike',
   'Sweat molleton à col rond, brossé à l''intérieur. Une pièce tranquille qui structure la silhouette.',
   'Molleton coton 380 g/m²
Intérieur gratté doux
Bords côtes élasthanne',
   19900, 'https://reel-ref-try-the-look.vercel.app/assets/source-sweatshirt.webp', 'Sweatshirt',
   400, 581, 'Taille', 'active', 0, 3, 'Sweatshirt molletonné — RUNWAY', 'Sweat col rond en molleton 380 g/m², coupe décontractée.'),

  (4, 'tatum-5-orbit', 'Tatum 5 Orbit', 'Basket · Lookbook 02', 'Nike',
   'Basket basse, mesh technique et maintien latéral. Pensée pour la ville, née sur le terrain.',
   'Mesh technique et renforts soudés
Amorti réactif, semelle crantée
Langue rembourrée, laçage rapide',
   14900, 'https://reel-ref-try-the-look.vercel.app/assets/source-tatum-5-orbit.webp', 'Tatum 5 Orbit',
   400, 400, 'Taille (EU)', 'active', 1, 4, 'Tatum 5 Orbit — RUNWAY', 'Basket basse en mesh technique, amorti réactif.'),

  (5, 'hoodie-black', 'Hoodie Black', 'Maille · Lookbook 02', 'Nike',
   'Hoodie noir en molleton lourd, capuche doublée et cordon épais. Le noir qui tient le look.',
   'Molleton coton 420 g/m²
Capuche doublée, cordon plat
Poche kangourou, coupe droite',
   19900, 'https://reel-ref-try-the-look.vercel.app/assets/source-hoodie-black.webp', 'Hoodie Black',
   400, 536, 'Taille', 'active', 0, 5, 'Hoodie Black — RUNWAY', 'Hoodie noir en molleton 420 g/m², coupe droite.'),

  (6, 'sweatshirt-plus', 'Sweatshirt Plus', 'Maille · Lookbook 03', 'Nike',
   'Sweat oversize en molleton épais, épaules larges et tombées. Volume maîtrisé, matière brute.',
   'Molleton coton 420 g/m²
Coupe oversize, épaules tombées
Ourlet large, col rond renforcé',
   19900, 'https://reel-ref-try-the-look.vercel.app/assets/source-sweatshirt-plus.webp', 'Sweatshirt Plus',
   400, 610, 'Taille', 'active', 0, 6, 'Sweatshirt Plus oversize — RUNWAY', 'Sweat oversize en molleton 420 g/m².'),

  (7, 'hoodie', 'Hoodie', 'Maille · Lookbook 06', 'Nike',
   'Hoodie gris chiné, capuche simple et poche kangourou. La pièce du dimanche, portable toute la semaine.',
   'Molleton coton mélangé 380 g/m²
Capuche simple, cordon assorti
Poignets et taille côtelés',
   19900, 'https://reel-ref-try-the-look.vercel.app/assets/source-hoodie.webp', 'Hoodie',
   400, 555, 'Taille', 'active', 0, 7, 'Hoodie gris chiné — RUNWAY', 'Hoodie gris chiné en molleton 380 g/m².'),

  (8, 'air-jordan-12-retro-copy', 'Luka 5', 'Basket · Lookbook 06', 'Nike',
   'Chaussure basse au maintien précis, cuir et textile superposés. Une ligne nette sous un denim large.',
   'Cuir et textile superposés
Semelle extérieure en caoutchouc
Maintien latéral renforcé',
   14900, 'https://reel-ref-try-the-look.vercel.app/assets/source-air-jordan-12-retro-copy.webp', 'Luka 5',
   400, 400, 'Taille (EU)', 'active', 0, 8, 'Luka 5 — RUNWAY', 'Basket basse en cuir et textile, semelle en caoutchouc.');

-- Variantes (la valeur de l'option est la taille ; l'id sert d'identifiant panier « v<id> »)
INSERT OR IGNORE INTO variants (id, product_id, sku, option_value, stock, available, position) VALUES
  (1,  1, 'RW-AJ12-40', '40', 6, 1, 0),
  (2,  1, 'RW-AJ12-41', '41', 8, 1, 1),
  (3,  1, 'RW-AJ12-42', '42', 10, 1, 2),
  (4,  1, 'RW-AJ12-43', '43', 9, 1, 3),
  (5,  1, 'RW-AJ12-44', '44', 7, 1, 4),
  (6,  1, 'RW-AJ12-45', '45', 5, 1, 5),
  (7,  1, 'RW-AJ12-46', '46', 3, 1, 6),
  (8,  2, 'RW-TS-S', 'S', 14, 1, 0),
  (9,  2, 'RW-TS-L', 'L', 12, 1, 1),
  (10, 2, 'RW-TS-M', 'M', 0, 1, 2),
  (11, 2, 'RW-TS-XL', 'XL', 9, 1, 3),
  (12, 3, 'RW-SW-S', 'S', 10, 1, 0),
  (13, 3, 'RW-SW-L', 'L', 11, 1, 1),
  (14, 3, 'RW-SW-M', 'M', 12, 1, 2),
  (15, 3, 'RW-SW-XL', 'XL', 6, 1, 3),
  (16, 4, 'RW-T5-40', '40', 5, 1, 0),
  (17, 4, 'RW-T5-41', '41', 7, 1, 1),
  (18, 4, 'RW-T5-42', '42', 9, 1, 2),
  (19, 4, 'RW-T5-43', '43', 8, 1, 3),
  (20, 4, 'RW-T5-44', '44', 6, 1, 4),
  (21, 4, 'RW-T5-45', '45', 4, 1, 5),
  (22, 4, 'RW-T5-46', '46', 2, 1, 6),
  (23, 5, 'RW-HB-S', 'S', 11, 1, 0),
  (24, 5, 'RW-HB-L', 'L', 13, 1, 1),
  (25, 5, 'RW-HB-M', 'M', 10, 1, 2),
  (26, 5, 'RW-HB-XL', 'XL', 7, 1, 3),
  (27, 6, 'RW-SP-S', 'S', 8, 1, 0),
  (28, 6, 'RW-SP-L', 'L', 9, 1, 1),
  (29, 6, 'RW-SP-M', 'M', 8, 1, 2),
  (30, 6, 'RW-SP-XL', 'XL', 5, 1, 3),
  (31, 7, 'RW-HD-S', 'S', 12, 1, 0),
  (32, 7, 'RW-HD-L', 'L', 12, 1, 1),
  (33, 7, 'RW-HD-M', 'M', 9, 1, 2),
  (34, 7, 'RW-HD-XL', 'XL', 6, 1, 3),
  (35, 8, 'RW-LK5-40', '40', 4, 1, 0),
  (36, 8, 'RW-LK5-41', '41', 6, 1, 1),
  (37, 8, 'RW-LK5-42', '42', 8, 1, 2),
  (38, 8, 'RW-LK5-43', '43', 7, 1, 3),
  (39, 8, 'RW-LK5-44', '44', 5, 1, 4),
  (40, 8, 'RW-LK5-45', '45', 3, 1, 5),
  (41, 8, 'RW-LK5-46', '46', 2, 1, 6);

-- Looks du défilé
INSERT OR IGNORE INTO looks (id, name, description, image_url, position) VALUES
  (1, 'The City Edit', 'A charcoal knit and easy denim.', 'https://reel-ref-try-the-look.vercel.app/assets/original-look-1.webp', 0),
  (2, 'Gallery Opening', 'A clean white tee and relaxed denim.', 'https://reel-ref-try-the-look.vercel.app/assets/original-look-5.webp', 1),
  (3, 'Gallery Opening', 'Olive knitwear. A grounded palette.', 'https://reel-ref-try-the-look.vercel.app/assets/original-look-4.webp', 2),
  (4, 'Studio Day', 'Black, white and laid-back denim.', 'https://reel-ref-try-the-look.vercel.app/assets/original-look-6.webp', 3),
  (5, 'Studio Day', 'Burgundy layers. A tailored perspective.', 'https://reel-ref-try-the-look.vercel.app/assets/original-look-3.webp', 4),
  (6, 'Studio Day', 'A grey crew and your favourite denim.', 'https://reel-ref-try-the-look.vercel.app/assets/original-look-2.webp', 5);

INSERT OR IGNORE INTO look_items (look_id, product_id, position) VALUES
  (1, 1, 0), (1, 2, 1), (1, 3, 2),
  (2, 4, 0), (2, 5, 1), (2, 2, 2),
  (3, 6, 0), (3, 4, 1), (3, 2, 2),
  (4, 5, 0), (4, 1, 1), (4, 2, 2),
  (5, 3, 0), (5, 4, 1), (5, 2, 2),
  (6, 7, 0), (6, 8, 1), (6, 2, 2);
