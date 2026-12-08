// Design tokens couleurs.
//
// Toute reference au rose Will doit utiliser C.pinkPill, pas le hex brut.
// La brand mobile est volontairement desalignee de la brand officielle
// sRGB #D67CF8 utilisee par landing/dashboard/vitrine -- realignement
// cross-surface planifie (cf ~/WILL/DECISIONS_PRODUIT_EN_ATTENTE.md BRAND-02).
//
// Pose en sRGB brut, aucune compensation P3 appliquee. Sur ecran P3 iOS,
// la couleur rendue est legerement plus saturee/vive que la valeur sRGB
// brute (shift typique gamut P3, plus marque sur les magentas). Si la
// perception sur device s avere trop agressive, introduire une valeur
// compensee apres test reel a l oeil (comme #E476FF -> #D67CF8 en 2026-06-02).
//
// Semantiques UI-09 (2026-06-04). Rouge canonique = #B42318 (unifie le
// 2026-11-25 : #EF4444 echouait au contraste, 3,8 sur blanc). Toute reference success/error/
// warning doit utiliser ces tokens, pas les hex bruts.

// Charte partagee avec le site : WILL/charte/tokens.json.
import { T } from './tokens';

export const C = {
  bg: '#FFFFFF',
  // Le fond de l app, pose en dur dans styles.js root, PanierScreen,
  // PhotosUnauthScreen et OrganizerEventPhotosScreen. Nomme ici pour que
  // les nouveaux ecrans cessent de recopier le hex ; les quatre anciens
  // restent a migrer.
  fondApp: '#F5F3FF',
  primary: T.couleur.primaire,
  primaryDark: '#5A1FCC',
  primaryLight: T.couleur.primaireClair,
  text: '#1A1426',
  // Etait rgba(123,47,255,0.3) — un violet a 30 % illisible sur blanc,
  // constate sur tous les ecrans (2026-08-31). Regle : texte secondaire en
  // gris moyen ; les placeholders et etats vides utilisent #A89CB8 en dur.
  textSoft: '#5a5468',
  white: '#FFFFFF',
  // Gris des placeholders, icones et textes desactives (unifie #A89CB8 / #8B83A0 / #9CA3AF).
  muted: '#A89CB8',
  pillBg: '#EFE7FF',
  pinkPill: T.couleur.rose,
  pinkPillText: '#FFFFFF',
  pinkPillBg: '#FDECFF',
  pinkPillActive: '#f4a6ff',
  // Foreground icones sur fond pinkPill (blanc rose). Symetrique de
  // pinkPillText pour le texte sur le meme fond.
  pinkPillFg: '#FFF5FF',
  violetAccent: '#7C3AED',
  card: '#FFFFFF',
  shadow: 'rgba(123,47,255, 0.08)',
  success: '#10B981',
  error: '#B42318',
  warning: '#F59E0B',
  // Espaces organisateur et photographe : noir de la charte a la place du
  // violet (decision Geoffrey, 26/11). Le violet reste la couleur du coureur.
  // Texte blanc sur orga, texte orga sur orgaClair : contrastes > 15.
  orga: T.couleur.orga.accent,
  orgaSurvol: T.couleur.orga.accentSurvol,
  orgaClair: T.couleur.orga.accentClair,
};

// Palette arc-en-ciel synchronisee avec dashboard (src/orga/pages/
// EventCard.js -> TYPE_TINTS) et landing (will-app.com section "Pour qui").
// Toute modification doit etre repercutee sur les trois surfaces.
// Cles en lowercase pour que le lookup soit insensible a la casse + aux
// espaces parasites du champ event_type stocke en R2 -- utiliser
// colorForType() au lieu d'indexer directement TYPE_COLORS.
export const TYPE_COLORS = {
  trail: '#22C55E',
  course: '#14B8A6',
  'course a pied': '#14B8A6',
  'course à pied': '#14B8A6',
  route: '#3B82F6',
  'course sur route': '#3B82F6',
  cross: '#A855F7',
  triathlon: '#6366F1',
  velo: '#F97316',
  vtt: '#EC4899',
  marche: '#EAB308',
  // Palette decorative TYPE_COLORS, distincte du C.error semantique
  // (UI-09). "autre" porte le violet de la charte #7B2FFF (1er dec. 2026 ; avant : rouge #EF4444) ; n est pas une
  // signalisation d erreur mais une categorie event_type non classifiee.
  autre: '#7B2FFF',
};

export const colorForType = (eventType) => {
  const k = (eventType || '').toLowerCase().trim();
  return TYPE_COLORS[k] || TYPE_COLORS.autre;
};

// Nuancier Will : les neuf teintes qu un organisateur peut donner a sa fiche
// (champ color, valide par le worker). Meme liste dans le worker, le site et
// le dashboard. couleurEvent() : la couleur choisie, sinon celle du type.
export const COULEURS_EVENT = ['#22C55E', '#14B8A6', '#3B82F6', '#6366F1', '#A855F7', '#EC4899', '#EF4444', '#F97316', '#EAB308'];
export const couleurValide = (c) => {
  const v = String(c || '').toUpperCase();
  return COULEURS_EVENT.includes(v) ? v : '';
};
export const couleurEvent = (ev) => couleurValide(ev?.color) || colorForType(ev?.event_type);

// La teinte assombrie, en gardant teinte et saturation, jusqu a 4,5:1 sur
// `fond` (tableau [r, g, b]). Meme calcul que tintTexte() du site
// (website/event/index.html).
export function teinteTexte(hex, fond = [252, 251, 255]) {
  const m = String(hex || '').match(/^#?([0-9a-f]{6})$/i);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = (rr, gg, bb) => 0.2126 * lin(rr) + 0.7152 * lin(gg) + 0.0722 * lin(bb);
  const lBg = lum(fond[0], fond[1], fond[2]);
  const ratio = (rr, gg, bb) => {
    const lFg = lum(rr, gg, bb);
    return (Math.max(lFg, lBg) + 0.05) / (Math.min(lFg, lBg) + 0.05);
  };
  const mx = Math.max(r, g, b) / 255, mn = Math.min(r, g, b) / 255;
  let L = (mx + mn) / 2;
  const d = mx - mn;
  const S = d === 0 ? 0 : d / (1 - Math.abs(2 * L - 1));
  let H = 0;
  if (d !== 0) {
    if (mx === r / 255) H = ((g - b) / 255 / d) % 6;
    else if (mx === g / 255) H = (b - r) / 255 / d + 2;
    else H = (r - g) / 255 / d + 4;
    H *= 60; if (H < 0) H += 360;
  }
  const hsl = (h, s2, l) => {
    const c = (1 - Math.abs(2 * l - 1)) * s2, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m2 = l - c / 2;
    let rr = 0, gg = 0, bb = 0;
    if (h < 60) { rr = c; gg = x; } else if (h < 120) { rr = x; gg = c; } else if (h < 180) { gg = c; bb = x; }
    else if (h < 240) { gg = x; bb = c; } else if (h < 300) { rr = x; bb = c; } else { rr = c; bb = x; }
    return [Math.round((rr + m2) * 255), Math.round((gg + m2) * 255), Math.round((bb + m2) * 255)];
  };
  for (let i = 0; i < 60 && ratio(r, g, b) < 4.5; i++) {
    L = Math.max(0, L - 0.01);
    [r, g, b] = hsl(H, S, L);
  }
  return `rgb(${r}, ${g}, ${b})`;
}

// Les filtres prennent la couleur de l event (Geoffrey, 8 dec. 2026) : fond
// de puce = teinte a 14 % sur le fond de l app, texte = teinte assombrie a
// 4,5:1 sur ce fond, puce active = teinte assombrie a 4,5:1 sous du blanc.
// Le violet de marque garde les valeurs exactes de la charte. Meme regle
// que teintesFiltres() du site.
export function teintesFiltres(hex) {
  const v = String(hex || '').toUpperCase();
  if (v === '#7B2FFF' || !/^#[0-9A-F]{6}$/.test(v)) {
    return { fond: '#E8DEFF', texte: '#7B2FFF', actif: '#7B2FFF', fond2: '#F0ECFA', texte2: '#7B2FFF' };
  }
  const n = parseInt(v.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const page = [245, 243, 255];
  const mel = (a) => c.map((x, i) => Math.round(x * a + page[i] * (1 - a)));
  const rgb = (t) => `rgb(${t[0]}, ${t[1]}, ${t[2]})`;
  const fond = mel(0.14), fond2 = mel(0.08);
  return {
    fond: rgb(fond),
    texte: teinteTexte(v, fond),
    // La couleur de la charte, telle quelle : la meme que la carte de
    // l event (Geoffrey, 8 dec. 2026), meme sous les 4,5:1 avec le blanc.
    actif: v,
    fond2: rgb(fond2),
    texte2: teinteTexte(v, fond2),
  };
}
