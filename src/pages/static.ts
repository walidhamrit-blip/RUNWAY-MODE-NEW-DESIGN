/** Pages éditoriales et légales. */

import { escapeHtml } from "../lib/http";
import { formatMoney } from "../lib/money";
import type { StoreSettings } from "../lib/settings";
import { breadcrumb, renderLayout } from "./layout";

export interface StaticPageInput {
  settings: StoreSettings;
  origin: string;
  error?: string;
}

type PageBody = (settings: StoreSettings) => string;

interface StaticPage {
  title: string;
  description: string;
  body: PageBody;
}

export const STATIC_PAGES: Record<string, StaticPage> = {
  livraison: {
    title: "Livraison",
    description: "Délais, tarifs et zones de livraison RUNWAY.",
    body: (settings) => {
      const flat = formatMoney(settings.shippingFlatCents, settings.currency, settings.locale);
      const free = formatMoney(settings.freeShippingThresholdCents, settings.currency, settings.locale);
      return `<div class="prose">
        <p>Chaque commande est préparée dans notre atelier sous 24 h ouvrées (hors week-end et jours fériés).</p>
        <h2>Tarifs</h2>
        <ul>
          <li>France métropolitaine : ${flat} — offerte dès ${free} d'achat.</li>
          <li>Belgique, Luxembourg, Suisse : ${flat} — offerte dès ${free} d'achat.</li>
          <li>Autres destinations : tarif calculé au moment de la commande, confirmé par e-mail.</li>
        </ul>
        <h2>Délais</h2>
        <p>2 à 4 jours ouvrés en France, 3 à 6 jours en Europe. Un numéro de suivi vous est envoyé dès l'expédition.</p>
        <h2>Douane</h2>
        <p>Les éventuels frais de douane restent à la charge du destinataire hors Union européenne.</p>
      </div>`;
    },
  },
  retours: {
    title: "Retours & échanges",
    description: "Retours gratuits sous 30 jours.",
    body: () => `<div class="prose">
      <p>Vous disposez de 30 jours après réception pour retourner une pièce non portée, dans son emballage d'origine.</p>
      <h2>Comment retourner une pièce</h2>
      <ul>
        <li>Écrivez-nous à l'adresse de contact en indiquant votre numéro de commande.</li>
        <li>Nous vous envoyons une étiquette de retour prépayée.</li>
        <li>Le remboursement est effectué sous 5 jours ouvrés après réception.</li>
      </ul>
      <h2>Échanges</h2>
      <p>Pour une autre taille, le plus rapide est de passer une nouvelle commande et de retourner la pièce initiale.</p>
      <h2>Pièces non éligibles</h2>
      <p>Les articles portés, lavés ou sans étiquette ne peuvent pas être repris.</p>
    </div>`,
  },
  "guide-des-tailles": {
    title: "Guide des tailles",
    description: "Trouver la bonne taille.",
    body: () => `<div class="prose">
      <p>Les pièces de la collection ont une coupe ample et tombante. Si vous hésitez entre deux tailles, prenez la plus petite pour un rendu ajusté.</p>
      <h2>Maille (t-shirts, sweats, hoodies)</h2>
      <ul>
        <li>S — tour de poitrine 94 cm</li>
        <li>M — tour de poitrine 102 cm</li>
        <li>L — tour de poitrine 110 cm</li>
        <li>XL — tour de poitrine 118 cm</li>
      </ul>
      <h2>Chaussures</h2>
      <p>Les pointures sont exprimées en EU. Prenez votre pointure habituelle ; pour un pied large, une demi-pointure au-dessus.</p>
    </div>`,
  },
  contact: {
    title: "Contact",
    description: "Parler à l'équipe RUNWAY.",
    body: (settings) => `<div class="prose">
      <p>Une question sur une commande, une taille ou une pièce ? Écrivez-nous, nous répondons sous 24 h ouvrées.</p>
      <p><a class="link-arrow" href="mailto:${escapeHtml(settings.supportEmail)}">${escapeHtml(settings.supportEmail)}</a></p>
      ${settings.instagram ? `<p>Instagram : <a class="link-arrow" href="${escapeHtml(settings.instagram)}" target="_blank" rel="noopener noreferrer">${escapeHtml(settings.instagram)}</a></p>` : ""}
      <p>${escapeHtml(settings.legalCompany)}${settings.legalAddress ? ` — ${escapeHtml(settings.legalAddress)}` : ""}</p>
    </div>`,
  },
  "mentions-legales": {
    title: "Mentions légales",
    description: "Éditeur et hébergement du site.",
    body: (settings) => `<div class="prose">
      <h2>Éditeur</h2>
      <p>${escapeHtml(settings.legalCompany)}${settings.legalAddress ? ` — ${escapeHtml(settings.legalAddress)}` : ""}<br>
      Contact : <a href="mailto:${escapeHtml(settings.supportEmail)}">${escapeHtml(settings.supportEmail)}</a></p>
      <h2>Hébergement</h2>
      <p>Site servi par Cloudflare, Inc. — 101 Townsend Street, San Francisco, CA 94107, États-Unis.</p>
      <h2>Propriété intellectuelle</h2>
      <p>L'ensemble des contenus (textes, visuels, vidéos) est protégé. Toute reproduction sans autorisation est interdite.</p>
      <p class="field__error">Complétez les informations légales (raison sociale, immatriculation, TVA) depuis /admin/settings avant la mise en ligne.</p>
    </div>`,
  },
  cgv: {
    title: "Conditions générales de vente",
    description: "Conditions de vente RUNWAY.",
    body: (settings) => `<div class="prose">
      <h2>1. Objet</h2>
      <p>Les présentes conditions régissent les ventes conclues sur ce site entre ${escapeHtml(settings.legalCompany)} et ses clients.</p>
      <h2>2. Prix</h2>
      <p>Les prix sont indiqués toutes taxes comprises dans la devise affichée, hors frais de livraison. ${formatMoney(settings.shippingFlatCents, settings.currency, settings.locale)} de frais de port, offerts à partir de ${formatMoney(settings.freeShippingThresholdCents, settings.currency, settings.locale)}.</p>
      <h2>3. Commande</h2>
      <p>La commande est enregistrée après validation du formulaire. Une confirmation est affichée immédiatement, avec un lien de suivi.</p>
      <h2>4. Paiement</h2>
      <p>Les moyens de paiement proposés sont affichés au moment de la commande. Selon le mode choisi, le règlement intervient à la livraison ou par virement.</p>
      <h2>5. Livraison</h2>
      <p>Les délais sont indicatifs et courent à compter de la préparation de la commande.</p>
      <h2>6. Rétractation</h2>
      <p>Vous disposez de 30 jours pour retourner une pièce non portée, conformément à la page Retours.</p>
      <h2>7. Litiges</h2>
      <p>Le droit applicable est le droit français. En cas de litige, une solution amiable sera recherchée en priorité.</p>
      <p class="field__error">Ce document est un modèle à compléter et à faire valider juridiquement avant la mise en ligne.</p>
    </div>`,
  },
  confidentialite: {
    title: "Confidentialité",
    description: "Données collectées et droits.",
    body: () => `<div class="prose">
      <h2>Données collectées</h2>
      <p>Nous collectons uniquement les données nécessaires au traitement de votre commande : nom, e-mail, téléphone, adresse de livraison et contenu du panier.</p>
      <h2>Hébergement</h2>
      <p>Les données sont stockées dans Cloudflare D1. Les visuels sont stockés dans Cloudflare R2. Aucune donnée bancaire n'est stockée sur ce site.</p>
      <h2>Conservation</h2>
      <p>Les commandes sont conservées 10 ans (obligation comptable). Vous pouvez demander la suppression de votre compte e-mail à tout moment.</p>
      <h2>Vos droits</h2>
      <p>Accès, rectification, effacement et opposition : écrivez à l'adresse de contact de la boutique.</p>
      <h2>Cookies</h2>
      <p>Le panier est enregistré localement dans votre navigateur. Aucun cookie publicitaire n'est utilisé.</p>
    </div>`,
  },
};

export function renderStaticPage(slug: string, { settings, origin }: StaticPageInput): string | null {
  const entry = STATIC_PAGES[slug];
  if (!entry) return null;
  const content = `<div class="wrap page">
    ${breadcrumb([{ href: "/", label: "Accueil" }, { label: entry.title }])}
    <div class="collection-head">
      <div>
        <p class="eyebrow">Informations</p>
        <h1 class="page-title">${escapeHtml(entry.title)}</h1>
      </div>
    </div>
    ${entry.body(settings)}
  </div>`;
  return renderLayout({
    settings,
    origin,
    path: `/pages/${slug}`,
    title: `${entry.title} — ${settings.storeName}`,
    description: entry.description,
    content,
    active: "shop",
  });
}

export function renderOrderLookupPage({ settings, origin, error }: StaticPageInput): string {
  const content = `<div class="wrap page">
    ${breadcrumb([{ href: "/", label: "Accueil" }, { label: "Suivre ma commande" }])}
    <div class="collection-head">
      <div>
        <p class="eyebrow">Suivi</p>
        <h1 class="page-title">Retrouver ma commande</h1>
        <p class="page-intro">Indiquez votre numéro de commande (RW-…) et l'e-mail utilisé lors de l'achat.</p>
      </div>
    </div>
    ${error ? `<div class="alert alert--error">${escapeHtml(error)}</div>` : ""}
    <form method="post" action="/order/lookup" style="max-width:460px">
      <div class="field">
        <label for="lk-number">Numéro de commande</label>
        <input id="lk-number" name="number" type="text" placeholder="RW-2026-01001" required>
      </div>
      <div class="field">
        <label for="lk-email">E-mail</label>
        <input id="lk-email" name="email" type="email" required>
      </div>
      <button class="btn btn--primary" type="submit">Retrouver ma commande</button>
    </form>
  </div>`;
  return renderLayout({
    settings,
    origin,
    path: "/pages/suivi",
    title: `Suivre ma commande — ${settings.storeName}`,
    description: "Retrouvez le détail de votre commande RUNWAY.",
    content,
    active: "shop",
    robots: "noindex,follow",
  });
}

export function renderErrorPage(
  status: number,
  { settings, origin }: StaticPageInput,
): string {
  const titles: Record<number, string> = {
    400: "Requête invalide",
    401: "Accès restreint",
    403: "Accès refusé",
    404: "Page introuvable",
    409: "Conflit",
    500: "Erreur serveur",
    503: "Service indisponible",
  };
  const title = titles[status] ?? "Une erreur est survenue";
  const content = `<div class="wrap page">
    <div class="empty-state">
      <p class="eyebrow">Erreur ${status}</p>
      <h1 class="page-title">${escapeHtml(title)}</h1>
      <p>La page demandée n'est pas disponible.</p>
      <a class="btn" href="/">Retour à l'accueil</a>
    </div>
  </div>`;
  return renderLayout({
    settings,
    origin,
    path: "/404",
    title: `${title} — ${settings.storeName}`,
    description: title,
    content,
    robots: "noindex,nofollow",
  });
}
