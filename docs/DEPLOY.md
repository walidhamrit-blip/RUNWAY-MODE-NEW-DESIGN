# Mise en production — Cloudflare Workers + D1 + R2 + Access

Ce guide part d'un compte Cloudflare avec un domaine actif (zone). Toutes les commandes
s'exécutent à la racine du dépôt, connectées avec `npx wrangler login`.

## 0. Pré-requis

- Node.js ≥ 20 et `npm ci`
- Un compte Cloudflare avec un domaine (ex. `runway.store`)
- Un abonnement Cloudflare Zero Trust (gratuit jusqu'à 50 utilisateurs) pour Access

## 1. Créer la base D1

```bash
npx wrangler d1 create runway-db
```

La commande affiche un `database_id`. Remplacez le placeholder dans `wrangler.jsonc` :

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "runway-db",
    "database_id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
    "migrations_dir": "migrations"
  }
]
```

## 2. Créer le bucket R2

```bash
npx wrangler r2 bucket create runway-media
```

Le binding `MEDIA` est déjà déclaré dans `wrangler.jsonc`. Les images sont servies par le
Worker sous `/media/<clé>` avec un cache d'un an (ETag + 304).

## 3. Appliquer le schéma et le catalogue

```bash
npm run db:migrate:remote
```

Cette commande applique `0001_init.sql` (schéma + réglages) puis `0002_seed.sql`
(8 produits, 41 variantes, 6 looks). Pour repartir vierge :

```bash
npx wrangler d1 execute runway-db --remote --command="DELETE FROM look_items; DELETE FROM looks; DELETE FROM variants; DELETE FROM products;"
```

## 4. Configurer Cloudflare Access (obligatoire)

1. **Zero Trust → Access → Applications → Add an application → Self-hosted.**
2. Nom : `RUNWAY — Administration`.
3. Domaine : `boutique.runway.store` (ou votre domaine) et chemin `admin` — ajoutez les
   deux entrées `admin` et `admin/*` pour couvrir toutes les sous-pages.
4. Politique : `Allow` + règle `Emails` avec les adresses de l'équipe.
5. Enregistrez puis récupérez :
   - **Application Audience (AUD) Tag** → `ACCESS_AUD`
   - **Team domain**, ex. `mon-equipe.cloudflareaccess.com` → `ACCESS_TEAM_DOMAIN`

Renseignez-les dans `wrangler.jsonc` (section `vars`), et éventuellement la liste blanche
d'e-mails :

```jsonc
"vars": {
  "ENVIRONMENT": "production",
  "ACCESS_TEAM_DOMAIN": "mon-equipe.cloudflareaccess.com",
  "ACCESS_AUD": "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "ACCESS_ALLOW_EMAILS": "vous@runway.store,associe@runway.store"
}
```

Le Worker **vérifie la signature du JWT** de son côté : même si quelqu'un atteint l'URL
`/workers.dev`, l'administration reste fermée. Sans `ACCESS_AUD`/`ACCESS_TEAM_DOMAIN` en
production, `/admin` renvoie une page 503 d'explication (fail-closed).

## 5. Secret optionnel : webhook de commande

Pour recevoir un e-mail / une notification à chaque commande (Resend, Make, n8n, Zapier) :

```bash
npx wrangler secret put ORDER_WEBHOOK_URL
# collez https://hooks.example.com/runway-orders
```

Le Worker envoie un POST JSON `order.created` (numéro, total, articles, client).

## 6. Déployer

```bash
npm run typecheck && npm test
npm run deploy
```

Wrangler affiche l'URL `https://runway-store.<compte>.workers.dev`. Ajoutez votre domaine :

**Workers & Pages → runway-store → Settings → Domains & Routes → Add custom domain**
(`boutique.runway.store`). Le domaine doit être dans la même zone Cloudflare.

## 7. Vérifications post-déploiement

| Test | Attendu |
| --- | --- |
| `curl https://boutique.runway.store/healthz` | `{"ok":true}` |
| `https://boutique.runway.store/` | façade + footer boutique |
| `/collections/all` | 8 produits |
| `/products/tshirt` | fiche + tailles (M épuisé par défaut) |
| `/admin` | page de connexion Cloudflare Access, puis tableau de bord |
| `/sitemap.xml` | URLs produits + pages |
| Commande test | numéro `RW-…`, page de confirmation, commande visible dans l'admin |
| `curl -I https://boutique.runway.store/` | en-tête `content-security-policy` avec `default-src 'self'` |
| Outils du navigateur → Réseau | uniquement des requêtes vers `boutique.runway.store` |

Après une commande test, remettez le stock à niveau dans **Admin → Produits → Variantes**.

### Ressources et en-têtes de sécurité

- Aucune ressource externe : visuels sous `/assets/*` (dépôt) ou `/media/*` (R2),
  polices système (Helvetica/Arial), aucun script tiers.
- Pages HTML : CSP stricte + `X-Frame-Options: DENY` + `nosniff` + HSTS
  (`src/lib/http.ts`).
- Fichiers statiques : en-têtes via `public/_headers` (supporté par Workers
  Static Assets), avec cache `max-age=3600` sous `/assets/*`.
- Vérification automatique : `npm test` exécute `test/first-party.test.ts`, qui
  échoue si une URL externe, une police distante ou une lecture de pixels canvas
  réapparaît dans `public/` ou dans le seed SQL.

## 8. Sauvegardes et restauration D1

```bash
# Export logique
npx wrangler d1 export runway-db --remote --output=backup-$(date +%F).sql

# Restauration (base vide ou après nettoyage)
npx wrangler d1 execute runway-db --remote --file=backup-2026-01-01.sql
```

Programmez l'export dans une GitHub Action planifiée si nécessaire, et conservez aussi le
bucket R2 (`npx wrangler r2 object get runway-media <clé>`) en cas de suppression d'images.

## 9. Migrations suivantes

1. Ajoutez un fichier numéroté, ex. `migrations/0003_add_promotions.sql`.
2. Testez en local : `npm run db:migrate`.
3. Appliquez en production : `npm run db:migrate:remote` **avant** `npm run deploy`.

## 10. Rollback

```bash
npx wrangler deployments list
npx wrangler rollback [deployment-id]
```

Les données D1/R2 ne sont pas versionnées avec le Worker : une migration destructive doit
être sauvegardée au préalable (§8).

## 11. CI/CD GitHub

Deux workflows sont fournis :

- `.github/workflows/ci.yml` — typecheck + tests à chaque push / pull request.
- `.github/workflows/deploy.yml` — sur `main` ou manuel : tests, migrations distantes, deploy.

Secrets à créer dans **GitHub → Settings → Secrets and variables → Actions** :

| Secret | Contenu |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | token API avec les droits *Workers Scripts:Edit*, *D1:Edit*, *R2:Edit* |
| `CLOUDFLARE_ACCOUNT_ID` | ID de compte Cloudflare |

Le token se crée dans **My Profile → API Tokens → Create Token → Custom token**.

## 12. Checklist avant ouverture

- [ ] `database_id` réel commité dans `wrangler.jsonc`
- [ ] Migrations appliquées en remote
- [ ] Application Access `admin` + `admin/*` active, `ACCESS_AUD` et `ACCESS_TEAM_DOMAIN` renseignés
- [ ] `.dev.vars` **absent** du dépôt (ignoré par git)
- [ ] Visuels remplacés par vos uploads R2
- [ ] Mentions légales, CGV et politique de confidentialité complétées
- [ ] Modes de paiement réellement disponibles (virement / livraison / PSP branché)
- [ ] Commande test de bout en bout + export D1 de sauvegarde
