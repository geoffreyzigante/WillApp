// Formatters d'affichage purs (pas de hook React, pas de side effect).
// Utilises a la fois cote screen et cote composants UI.

// Shutter format : EXIF stocke en seconds. Photographes lisent en 1/N.
// Au-dela d'1s, on garde la notation "Xs" par securite -- jamais vu en pratique
// vu qu'on cap le shutter cote AVCapture.
export function formatShutter(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  if (seconds >= 1) return `${seconds.toFixed(1)}s`;
  return `1/${Math.round(1 / seconds)}`;
}

// EV BrightnessValue : peut etre negatif (faible lumiere) ou positif (plein
// jour). Signe explicite pour lecture rapide cote voyant luminosite.
export function formatEV(ev) {
  if (!Number.isFinite(ev)) return '—';
  const sign = ev >= 0 ? '+' : '−';
  return `EV ${sign}${Math.abs(ev).toFixed(1)}`;
}

// "il y a quelques secondes" / "il y a 3 min" / "hier" / "le 11/5" -- alerte
// de reprise au demarrage du screen photographe (queue non vide).
export function formatTimeAgo(ts) {
  if (!ts) return '';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'il y a quelques secondes';
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'hier';
  if (days < 7) return `il y a ${days} jours`;
  try {
    const d = new Date(ts);
    return `le ${d.getDate()}/${d.getMonth() + 1}`;
  } catch { return ''; }
}

// Mois en francais accentues. Utilises par formatDateLong / formatDateForForm.
export const MONTHS_FULL = ['JANVIER','FÉVRIER','MARS','AVRIL','MAI','JUIN','JUILLET','AOÛT','SEPTEMBRE','OCTOBRE','NOVEMBRE','DÉCEMBRE'];
export const MONTHS_SHORT = ['JANV','FÉVR','MARS','AVR','MAI','JUIN','JUIL','AOÛT','SEPT','OCT','NOV','DÉC'];

// Dates events : single ou plage avec optimisation lecture (memoire dates
// communes : meme mois / meme annee). Tolere isoEnd identique a iso (event 1 jour).
export const formatDateLong = (iso, isoEnd) => {
  if (!iso) return 'Date à venir';
  const ds = new Date(iso);
  if (isNaN(ds.getTime())) return 'Date à venir';
  const single = (d) => `${d.getDate()} ${MONTHS_FULL[d.getMonth()]} ${d.getFullYear()}`;
  if (!isoEnd || isoEnd === iso) return single(ds);
  const de = new Date(isoEnd);
  if (isNaN(de.getTime())) return single(ds);
  const sameYear = ds.getFullYear() === de.getFullYear();
  const sameMonth = sameYear && ds.getMonth() === de.getMonth();
  if (sameMonth) {
    return `Du ${ds.getDate()} au ${de.getDate()} ${MONTHS_FULL[de.getMonth()]} ${de.getFullYear()}`;
  }
  if (sameYear) {
    return `Du ${ds.getDate()} ${MONTHS_FULL[ds.getMonth()]} au ${de.getDate()} ${MONTHS_FULL[de.getMonth()]} ${de.getFullYear()}`;
  }
  return `Du ${ds.getDate()} ${MONTHS_FULL[ds.getMonth()]} ${ds.getFullYear()} au ${de.getDate()} ${MONTHS_FULL[de.getMonth()]} ${de.getFullYear()}`;
};

// Meme date, mois en minuscules : « 29 mars 2026 ». La fiche event coureur
// l utilise depuis que le lieu a rejoint la ligne de date (user 2026-10-20) —
// deux mots en capitales suivis d une ville, ca criait. Les autres surfaces
// (accueil, panier, espace organisateur) gardent MONTHS_FULL en capitales.
export const formatDateLongMinuscule = (iso, isoEnd) => {
  let t = formatDateLong(iso, isoEnd);
  for (const m of MONTHS_FULL) t = t.replace(m, m.toLocaleLowerCase('fr-FR'));
  return t;
};

// Variante affichage formulaire creation event : sur 1 jour on prefixe par le
// jour de la semaine court ("VEN. 15 MAI 2026").
export const formatDateForForm = (iso, isoEnd) => {
  if (!iso) return '';
  const start = new Date(iso); start.setHours(0, 0, 0, 0);
  if (isNaN(start.getTime())) return '';
  if (!isoEnd || isoEnd === iso) {
    const wd = start.toLocaleDateString('fr-FR', { weekday: 'short' }).replace(/\./g, '').toUpperCase();
    return `${wd}. ${formatDateLong(iso, null)}`;
  }
  return formatDateLong(iso, isoEnd);
};

// Date d un jour, en heure LOCALE, au format AAAA-MM-JJ.
//
// A ne PAS remplacer par toISOString().slice(0, 10) : les selecteurs rendent
// un Date a minuit local, et minuit a Paris c est 22 h la veille en UTC. Le
// 28 aout partait donc en base comme le 27 — l event se retrouvait classe
// dans les passes le jour meme de sa creation.
export const isoJourLocal = (d) => {
  if (!d) return '';
  const j = d instanceof Date ? d : new Date(d);
  if (isNaN(j.getTime())) return '';
  return `${j.getFullYear()}-${String(j.getMonth() + 1).padStart(2, '0')}-${String(j.getDate()).padStart(2, '0')}`;
};

// "a venir / en cours" tant que end (ou start si pas d end) n est pas passe.
// Tolerance 1 jour pour eviter qu un event en cours disparaisse a minuit pile.
export const isUpcoming = (iso, isoEnd) => {
  const ref = isoEnd || iso;
  if (!ref) return true;
  const d = new Date(ref);
  if (isNaN(d.getTime())) return true;
  return d.getTime() >= Date.now() - 86400000;
};

// Label affiche pour event_type ; la valeur stockee reste sans accent ("Velo").
// Types d event proposes a la saisie (espace orga mobile). Slugs stockes,
// libelles resolus par displayEventType — meme table que le site et le
// dashboard, ou il manquait "course a pied" et "vtt".
export const EVENT_TYPES = [
  'trail', 'course', 'route', 'cross', 'triathlon', 'velo', 'vtt', 'marche', 'autre',
];

const LIBELLES_TYPE = {
  trail: 'Trail',
  course: 'Course à pied',
  'course a pied': 'Course à pied',
  'course à pied': 'Course à pied',
  route: 'Course sur route',
  'course sur route': 'Course sur route',
  cross: 'Cross-country',
  triathlon: 'Triathlon',
  velo: 'Vélo de route',
  vtt: 'VTT',
  marche: 'Marche',
  autre: 'Autre',
};

export const displayEventType = (t) => {
  const k = String(t || '').toLowerCase().trim();
  return LIBELLES_TYPE[k] || (t === 'Velo' ? 'Vélo' : t);
};

// "Louviers (27400)" -> "Louviers (27)". Code postal raccourci pour
// l affichage compact dans EventCard.
export const cityLabel = (location) => {
  if (!location) return '';
  return String(location).replace(/\((\d{2})\d{3}\)/, '($1)');
};

// Types d un event, dans l ordre : celui de l event, puis ceux de ses
// epreuves (lus dans leur libelle, « Trail 21 km » -> Trail). Avec plusieurs
// types, les cartes affichent une pastille par type (1er dec.). Jumeau de
// typesDeLEvent() du dashboard (eventDisplay.js) et du site.
export const typesDeLEvent = (ev) => {
  const vus = new Set();
  const out = [];
  const pousser = (brut) => {
    const lab = displayEventType(brut);
    const k = String(lab || '').toLowerCase().trim();
    if (!k || vus.has(k)) return;
    vus.add(k);
    out.push(lab);
  };
  pousser(ev?.event_type);
  (Array.isArray(ev?.distances) ? ev.distances : []).forEach((d) => {
    if (!d || typeof d !== 'object' || d.label_only) return;
    const l = String(d.label || '').trim().toLowerCase();
    const t = EVENT_TYPES.find((x) => x === l || displayEventType(x).toLowerCase() === l);
    if (t) pousser(t);
  });
  return out;
};
// Texte des types sur une carte, borne quelle que soit la liste :
//   1 type  -> « Trail »            2 types -> « Trail & Marche »
//   3 et +  -> « Trail, Marche +2 » (les deux premiers, puis le nombre restant)
// Au-dela de deux noms la ligne ne tient plus a cote de la ville sur un
// telephone. Meme regle dans l app, le site et le dashboard.
export const libelleTypes = (types) => {
  const t = Array.isArray(types) ? types.filter(Boolean) : [];
  if (t.length <= 2) return t.join(' & ');
  return `${t.slice(0, 2).join(', ')} +${t.length - 2}`;
};
