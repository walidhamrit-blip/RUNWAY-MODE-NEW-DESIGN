# RUNWAY — boutique e-commerce sur Cloudflare

La façade « **Try the Look** » (défilé interactif, 6 looks, panier façon styling bag) est
désormais une **vraie boutique** servie entièrement par Cloudflare :

| Brique | Rôle |
| --- | --- |
| **Cloudflare Workers** | rendu des pages (produit, collection, panier, checkout, commande) et API JSON |
| **Workers Static Assets** | façade historique (`public/index.html`), CSS et JS |
| **D1** | catalogue, variantes, stocks, looks, commandes, réglages, abonnés |
| **R2** | visuels produits uploadés depuis l'admin, servis sous `/media/…` |
| **Cloudflare Access** | protection de `/admin*` (Zero Trust) + vérification du JWT dans le Worker |

Plus aucune redirection ni dépendance Shopify : les liens produits pointent vers
`/products/<handle>`, le panier est stocké côté navigateur puis **recalculé et validé
côté serveur** avant de créer une commande en base.

---

## 1. Démarrage local

```bash
npm install
cp .dev.vars.example .dev.vars   # ENVIRONMENT=development => admin accessible sans Access
npm run db:migrate               # crée et remplit la D1 locale (8 produits, 6 looks)
npm run dev                      # http://localhost:8787
```

| URL | Description |
| --- | --- |
| `/` | façade « Try the Look » avec le catalogue D1 injecté |
| `/collections/all` | grille boutique (filtres `?coupe=slim|regular|ample` et `?categorie=haut|bas|chaussure`) |
| `/essayage` | simulateur : mannequin, coupe, haut + bas + chaussures → aperçu et total |

> Toute route est traitée par le Worker (`"run_worker_first": true` dans
> `wrangler.jsonc`) : une page ajoutée plus tard fonctionne sans toucher à la config.
> Après une modification de `wrangler.jsonc`, **redémarrez** `npm run dev`.
| `/products/<handle>` | fiche produit (variantes, stock, ajout au panier) |
| `/cart` | panier + récapitulatif serveur (remise look, livraison) |
| `/checkout` | formulaire de commande |
| `/order/RW-…?token=…` | confirmation / suivi de commande |
| `/pages/suivi` | retrouver une commande (numéro + e-mail) |
| `/pages/…` | livraison, retours, guide des tailles, contact, mentions, CGV, confidentialité |
| `/admin` | administration (produits, variantes, commandes, médias, réglages, abonnés) |
| `/api/store`, `/api/quote`, `/api/checkout`, `/api/newsletter` | API JSON |
| `/sitemap.xml`, `/robots.txt`, `/healthz` | SEO & supervision |

> **Aperçu qui refuse de s'afficher ?** `wrangler dev` renvoie le HTML en
> `Transfer-Encoding: chunked` + gzip, ce que certains proxys d'aperçu (ou antivirus
> d'entreprise) rejettent. Lancez le miroir à longueur fixe et ouvrez le port 8080 :
>
> ```bash
> node tools/dev-preview.mjs        # http://localhost:8080 → 127.0.0.1:8787
> ```

Commandes utiles :

```bash
npm run typecheck   # TypeScript strict
npm test            # 73 tests (prix, remises, stock, panier, JWT Access, façade jsdom,
                    #           cohérence défilé ↔ articles, simulateur, ressources first-party)
npm run db:studio   # inspecte les produits locaux
```

> Les visuels de démonstration sont servis par le site lui-même
> (`/assets/lookbook/look-1…6.webp`, `/assets/products/*.webp`) : aucun domaine tiers
> n'est contacté. Pour utiliser vos propres photos, passez par
> **Admin → Produits → Visuel** : elles sont stockées dans R2 et servies sous `/media/…`.

---

## 2. Fonctionnement du panier et des prix

- Le navigateur ne stocke que `{ variantId, quantity }` (`runway-bag-v4`).
- `POST /api/quote` recalcule **tout** à partir de D1 : prix unitaires, disponibilité,
  remise « look complet » (-10 % dès que les 3 pièces d'un look sont réunies), seuil de
  livraison offerte, total.
- `POST /api/checkout` refait le calcul, vérifie le stock, crée la commande et décrémente
  les stocks dans un **batch D1**. Les prix envoyés par le navigateur ne sont jamais utilisés.
- Idempotence : l'en-tête `Idempotency-Key` (généré par la page checkout) empêche les
  doubles commandes en cas de double clic / réseau instable.
- La remise s'applique au nombre de pièces commun aux trois produits du look (2 t-shirts +
  1 sweat + 1 casquette ⇒ remise sur 1 ensemble).

## 3. Administration

Toutes les pages `/admin*` sont protégées par **Cloudflare Access** (Zero Trust) et le
Worker vérifie en plus la signature du JWT (`Cf-Access-Jwt-Assertion` ou cookie
`CF_Authorization`, RS256 + JWKS mis en cache 1 h). Sans configuration Access, l'accès est
**refusé** (sauf en développement local).

Fonctions disponibles :

- **Produits** : création/édition, statut (en ligne/brouillon/archivé), prix, prix barré,
  description, détails, SEO, image (URL ou upload R2), ordre d'affichage.
- **Variantes** : tailles, SKU, prix spécifique, stock, disponibilité, suppression.
- **Commandes** : liste filtrable, détail client/livraison, statut et statut de paiement.
- **Médias** : upload R2, liste, taille, usage par un produit, suppression protégée.
- **Réglages** : nom, accroche, bandeau, devise + locale, frais de port, seuil de gratuité,
  remise look, modes de paiement, coordonnées de virement, mentions légales.
- **Abonnés** : liste + export CSV.

## 4. Paiement

Deux modes sont actifs par défaut, sans prestataire ni donnée bancaire :

- **Virement bancaire** — instructions affichées sur la confirmation, commande en attente
  jusqu'à validation manuelle dans l'admin.
- **Paiement à la livraison** — la commande reste en attente, encaissement par le transporteur.

Pour ajouter un paiement par carte (Stripe, SumUp, Mollie…), branchez le prestataire dans
`POST /api/checkout` (créer une session puis rediriger) et dans un webhook qui passe la
commande en `paid`. La structure `orders` (statut + statut de paiement) est prête.

## 5. Variables et secrets

| Variable | Rôle |
| --- | --- |
| `ENVIRONMENT` | `production` par défaut ; `development` autorise l'admin sans Access |
| `ACCESS_TEAM_DOMAIN` | ex. `mon-equipe.cloudflareaccess.com` |
| `ACCESS_AUD` | Application Audience tag de l'app Access sur `/admin*` |
| `ACCESS_ALLOW_EMAILS` | optionnel : liste blanche d'e-mails séparés par des virgules |
| `ORDER_WEBHOOK_URL` | optionnel : webhook POST JSON à chaque commande (Resend, Make, n8n…) |

Placez les valeurs non sensibles dans `wrangler.jsonc` et les secrets
(`ORDER_WEBHOOK_URL`) via `npx wrangler secret put ORDER_WEBHOOK_URL`.

## 6. Déploiement

Voir **[docs/DEPLOY.md](docs/DEPLOY.md)** : création de la D1 et du bucket R2, migrations,
application Access, domaine custom, sauvegardes et rollback. Le workflow
`.github/workflows/deploy.yml` enchaîne tests, migrations et déploiement.

## 7. Structure

```
public/                  façade, CSS boutique, panier client, admin.js
src/index.ts             routeur du Worker (pages + API)
src/lib/                 pricing, catalogue, commandes, Access JWT, R2, réglages
src/pages/               rendu HTML (layout, produit, collection, panier, checkout, pages légales)
src/admin/               back-office (produits, commandes, médias, réglages)
migrations/              schéma D1 + catalogue de démarrage
test/                    tests unitaires (vitest)
docs/DEPLOY.md           mise en production pas à pas
```

## 8. Défilé, articles et simulateur d'essayage

Trois idées distinctes, désormais reliées par les mêmes données D1 :

- **Le défilé** (`/`) est la vitrine du vendeur : six photos fixes, mais chaque photo
  correspond exactement aux articles du panneau affiché à côté. La table
  `look_items` porte les positions des pins (`pin_x`, `pin_y` en % de l'image), le
  test `test/looks.test.ts` échoue si un pin ne correspond plus à l'article vendu.
- **Les filtres boutique** (`/collections/all?coupe=slim`) s'appuient sur
  `products.fit` (`slim` / `regular` / `ample`) et `products.category`
  (`haut` / `bas` / `chaussure`). Ces deux colonnes se règlent dans l'admin.
- **Le simulateur** (`/essayage`) laisse choisir un mannequin (`homme` / `femme`,
  champ `looks.audience`), une coupe, puis un haut, un bas et une paire. Si la
  combinaison est un look du défilé, la photo du défilé s'affiche avec ses pins ;
  sinon un board composé (silhouette + les trois pièces photographiées) prend le
  relais, avec total, remise look complet et ajout au panier.

Ajouter un bas au catalogue :

```sql
INSERT INTO products (handle, title, …, category, fit) VALUES ('jean-droit', 'Jean Droit', …, 'bas', 'regular');
```

Puis Admin → Produits → Visuel pour l'image (R2), et Admin → Produits pour la
famille et la coupe.

## 8 bis. Détourage des silhouettes

Les photos de défilé sont livrées **détourées** (`public/assets/lookbook/cut/look-N.webp`,
fond transparent) : la façade et le board du simulateur placent la personne sur leur
propre fond, avec une ombre portée CSS. Le canvas 1080 × 1920 est conservé, donc les
repères de pièces (`pin_x` / `pin_y`) et l'ombre restent alignés.

Régénération (après un nouveau shooting) :

```bash
npm run assets:cutouts
```

Le script `tools/cutout-subjects.mjs` modélise le fond du studio ligne par ligne,
remplit depuis les bords en s'arrêtant sur les contours (Sobel), retire les ombres
portées et adoucit le liseré. Les visuels produits ne sont pas détourés (fond studio
conservé dans les vignettes).

## 9. Ressources 100 % first-party (sécurité)

La page ne charge **aucune ressource externe** : pas de proxy d'images, pas de police
distante, pas de CDN, et aucune lecture de pixels d'image (ni `crossOrigin` + `canvas`,
ni `getImageData`). C'est volontaire : ces motifs déclenchent des alertes « menace »
dans certains antivirus/proxys d'entreprise.

En complément, le Worker envoie sur chaque page HTML une CSP stricte
(`src/lib/http.ts` → `HTML_SECURITY_HEADERS`) :

```
default-src 'self'; img-src 'self' data: blob:; font-src 'self'; media-src 'self';
style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self';
form-action 'self'; frame-ancestors 'none'; frame-src 'none'; object-src 'none';
worker-src 'self'; manifest-src 'self'; base-uri 'self'
```

Les fichiers statiques (`/assets/*`) reçoivent leurs en-têtes via `public/_headers`.
Le test `test/first-party.test.ts` échoue si une URL externe, un `@font-face` distant,
un `crossOrigin` ou un `getImageData` réapparaît dans la façade.

Pour remplacer les visuels de démonstration :

- **Looks du défilé** : déposez les images dans `public/assets/lookbook/` (WebP 1080×1920,
  même cadrage pour tous) puis mettez à jour `looks.image_url` en D1.
- **Produits** : **Admin → Produits → Visuel** (upload R2, servi sous `/media/…`).

## 10. Limites connues / prochaines étapes

- Pas d'e-mail transactionnel intégré : utilisez `ORDER_WEBHOOK_URL` vers Resend/Make.
- Pas de paiement carte natif (voir §4).
- Les looks du défilé se gèrent en D1 (`looks`, `look_items`) ; l'admin couvre les produits,
  leur famille et leur coupe, mais pas encore l'édition des pins.
- Le sélecteur garçon / fille n'est pas exposé : le catalogue n'a pas encore de
  gammes enfants (tailles et visuels dédiés).
- Pas de comptes clients : commande en invité + lien de suivi tokenisé.
- Pensez à compléter les mentions légales / CGV (`/admin/settings` + `src/pages/static.ts`)
  et à remplacer les visuels de démonstration.
