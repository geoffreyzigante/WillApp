// Ecran detail event coureur : hero + CTA Favoris + Infos pratiques inline +
// filtres course/poste en puces (FiltresGalerie), grid bento (1 big 2x2 + 11 small alternance
// gauche/droite par chunk de 12), pagination, recherche dossard.
//
// Wrappe dans GridErrorBoundary : si une URL malformee ou un render thrown
// dans une cellule crash, fallback avec retry au lieu de tout planter.

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, Image, ScrollView, RefreshControl, Modal,
  LayoutAnimation, ActivityIndicator, StyleSheet, Linking, Animated, Dimensions, Alert,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { GridErrorBoundary } from '../components/GridErrorBoundary';
import { EtatVidePhotos } from '../components/EtatVidePhotos';
import { CtaWill } from '../components/CtaWill';
import { Icon } from '../components/Icon';
import { SkeletonCell } from '../components/SkeletonCell';
import { FavStar } from '../components/FavStar';
import { PhotoCell } from '../components/PhotoGrid';
import { FiltresGalerie } from '../components/FiltresGalerie';
import { AppHeader } from '../components/AppHeader';
import { C, colorForType, couleurEvent } from '../constants/colors';
import { s } from '../constants/styles';
import { API_URL } from '../constants/api';
import { formatDateLong, formatDateLongMinuscule, cityLabel, displayEventType, isUpcoming, typesDeLEvent, libelleTypes } from '../utils/format';
import { extractBurstTs, extractIdx } from '../utils/photo';
import { selfieDotColor } from '../utils/styleHelpers';
import { Haptics } from '../services/haptics';
import { lh } from '../constants/typo';
import { GrainViolet } from '../components/GrainViolet';

const { width: SCREEN_W } = Dimensions.get('window');
// Les photos qu aucune course ne revendique. Meme sentinelle que le site
// (CLE_DIVERS = "none") : une valeur d interface, jamais une donnee.
const CLE_DIVERS = 'none';

// Un lien de la carte d event (Site, Itineraire, Programme) : une colonne
// qui se touche en entier, pastille de 32 au-dessus du libelle. Memes
// valeurs que le site sur telephone (.hero-liens-m .cta2, 8 dec. 2026).
function LienCarte({ label, icone, onPress, accessibilityLabel, accessibilityState }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={accessibilityState}
      style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 6 }}
    >
      <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.28)', alignItems: 'center', justifyContent: 'center' }}>
        {icone}
      </View>
      <Text style={{ color: '#fff', fontFamily: 'Montserrat-Medium', fontSize: 13 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{label}</Text>
    </TouchableOpacity>
  );
}

export function EventDetailScreen(props) {
  return (
    <GridErrorBoundary>
      <EventDetailScreenInner {...props} />
    </GridErrorBoundary>
  );
}

// sortDesc et favOnly viennent d App.js : leurs deux boutons vivent
// desormais dans la pill de recherche par dossard, qui est rendue la-bas,
// par-dessus la barre d onglets. L ecran lit l etat, il ne le detient plus.
// Premiere lettre en majuscule, le reste intact : « minimes filles » devient
// « Minimes filles » sans toucher a « 10 km Rando » ni aux sigles. La saisie
// de l organisateur n est pas normalisee, l affichage l est.
// UN SEUL NOM DE COURSE pour toute la page.
//
// Le programme et les filtres nommaient les courses chacun de leur cote. La
// regle « a defaut de nom dedie, le type de l event tient lieu de nom » a donc
// du etre posee deux fois — et la seconde avec un jour de retard, si bien que
// la meme course s affichait « Cross-country 8 km » avant l event et « 8 km »
// apres. Une seule fonction desormais, deux appelants.
//
// avecKm : le kilometrage est dans le titre. Faux quand une seconde ligne le
// porte deja — mais vrai des que deux courses partagent un libelle, sans quoi
// leurs titres seraient identiques.
// labelSeul : l organisateur a demande que son libelle s affiche tel quel,
// sans distance accolee.
function nommerCourse({ label, labelSeul = false, km, type, avecKm = true }) {
  const l = String(label || '').trim();
  const kmTxt = km !== undefined && km !== null && km !== '' ? `${km} km` : '';
  if (l) {
    if (labelSeul || !avecKm) return majusculePremiere(l);
    return majusculePremiere([l, kmTxt].filter(Boolean).join(' '));
  }
  return majusculePremiere([type, kmTxt].filter(Boolean).join(' '));
}

function majusculePremiere(t) {
  const v = String(t || '').trim();
  if (!v) return '';
  return v.charAt(0).toUpperCase() + v.slice(1);
}

function EventDetailScreenInner({ event, onClose, onLogoPress, onOpenSelfie, selfieUri, onDeleteSelfie, onOpenProfile, onOpenPhoto, isFollowing, onToggleFollow, runnerFirstName, bibQuery = '', bibResults = null, bibSearching = false, bibErreur = false, onChercherDossard, photoFavoritesSet = null, isAuthed = false, selfieUploadState = 'idle', onRetryUpload, scrollToTopSignal = 0, onPhotosCountChange, onScrolledChange, sortDesc = true, favOnly = false }) {
  const isFav = (id) => isAuthed && !!photoFavoritesSet?.has(id);
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const PAGE_SIZE = 30;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [activeRaceFilter, setActiveRaceFilter] = useState('all');
  const [activeKmFilter, setActiveKmFilter] = useState('all');
  // Mini-carte : 1 tile CartoDB Positron (sans cle, sans install RN) centree
  // sur lat/lng (issu de BAN). Marker brand violet pose en overlay au pixel
  // exact, calcule depuis la position fractionnaire dans la tile.
  // Adresse precise si l organisateur l a saisie, sinon la ville. Sert
  // desormais au seul lien « Itineraire » : le bandeau de carte a ete retire
  // (choix user 2026-10-26, variante B des maquettes). Il coutait 150 pt de
  // hauteur pour un apercu qu on quittait au premier tap, plus un geocodage
  // et six tuiles par ouverture d event. Le worker garde /geocode et
  // /map-tile : le site, lui, affiche une vraie carte Leaflet.
  const mapQuery = (event?.address || event?.location || '').trim();

  // Contact de l organisateur (13 dec. 2026) : le detail de l event seul le
  // donne, pas l annuaire.
  const [contact, setContact] = useState(null);
  useEffect(() => {
    let actif = true;
    setContact(null);
    if (event?.code) {
      fetch(`${API_URL}/public-events/${encodeURIComponent(event.code)}`)
        .then(r => (r.ok ? r.json() : null))
        .then(d => { if (actif && d) setContact({ email: d.contact_email || '', tel: d.contact_phone || '' }); })
        .catch(() => {});
    }
    return () => { actif = false; };
  }, [event?.code]);
  // Un seul bouton « Contacter » : il ecrit ou appelle, et demande lequel
  // quand les deux existent. L adresse n est pas affichee.
  const ouvrir = (url) => Linking.openURL(url).catch(() => {});
  const ecrire = contact?.email ? () => ouvrir(`mailto:${contact.email}`) : null;
  const appeler = contact?.tel ? () => ouvrir(`tel:${contact.tel.replace(/[^\d+]/g, '')}`) : null;
  const contacter = () => {
    if (ecrire && appeler) {
      Alert.alert("Contacter l'organisateur", undefined, [
        { text: 'Écrire', onPress: ecrire },
        { text: 'Appeler', onPress: appeler },
        { text: 'Annuler', style: 'cancel' },
      ]);
    } else (ecrire || appeler)?.();
  };

  const raceTabLayoutsRef = useRef({});
  const kmTabLayoutsRef = useRef({});
  const raceIndicatorX = useRef(new Animated.Value(0)).current;
  const raceIndicatorW = useRef(new Animated.Value(0)).current;
  const kmIndicatorX = useRef(new Animated.Value(0)).current;
  const kmIndicatorW = useRef(new Animated.Value(0)).current;
  const raceIndicatorInitRef = useRef(false);
  const kmIndicatorInitRef = useRef(false);
  const kmRowAnim = useRef(new Animated.Value(0)).current;
  const [showUnfollowConfirm, setShowUnfollowConfirm] = useState(false);
  // Carte repliable, comme le site sur telephone (activerHeroRepliable,
  // 8 dec. 2026) : quand l event a des photos, ce sont elles qu on vient
  // voir. La carte se replie sur la date et le nom ; un chevron deplie le
  // lieu, Site, Itineraire et Programme. Sans photos, rien ne se replie.
  // null : le coureur n a pas touche au chevron, la page decide (repliee avec
  // les photos d un event passe, depliee sinon).
  const [heroReplie, setHeroReplie] = useState(null);
  // « Programme » : un lien de la carte, qui deplie la fiche des courses
  // une fois les photos arrivees.
  const [programmeOuvert, setProgrammeOuvert] = useState(false);
  // Audit coureur 5 -- loadPhotos avalait TOUTE erreur en liste vide, et la
  // liste vide s affichait « Reviens le jour de l event ». Une panne reseau
  // sur une course deja courue racontait donc au coureur que sa course
  // n avait pas encore eu lieu. Troisieme etat, distinct des deux autres.
  const [erreurChargement, setErreurChargement] = useState(false);
  const tint = couleurEvent(event);

  const upcoming = isUpcoming(event.event_date, event.event_date_end);

  // REGLE COMMUNE DE LA PAGE. Elle est dans l un de deux registres, jamais les
  // deux, et tout le reste en decoule — aucune condition ne vise un event
  // particulier.
  //
  //   PROGRAMME, tant qu aucune photo n est arrivee : la page annonce ce qui
  //   va avoir lieu. Une ligne par course, quel qu en soit le nombre — un
  //   programme d une seule course reste un programme.
  //
  //   CHOIX, des la premiere photo : la page ne propose plus que des filtres.
  //   Un niveau de choix n existe qu a partir de deux options, sinon il ne
  //   filtre rien. Vrai des courses comme des postes.
  //
  // C est le passage d un registre a l autre qui m a coute quatre commits :
  // j ai voulu garder le programme dans le registre du choix, ou il n a pas de
  // sens, et chaque correctif ajoutait une regle au lieu d en retirer une.
  //
  // Et on ne choisit le registre qu une fois les photos CHARGEES : pendant le
  // chargement, `photos` est vide comme sur un event sans photo, et le
  // programme s affichait une fraction de seconde avant d etre remplace par
  // les vrais filtres (signale le 25 nov 2026). Tant qu on ne sait pas, on
  // ne montre ni l un ni l autre.
  const registreProgramme = !loading && photos.length === 0;
  // La carte, elle, n attend pas : un event passe a presque toujours ses
  // photos, elle part donc repliee pendant le chargement plutot que de
  // montrer l etat vide puis de se replier sous les yeux du coureur
  // (Geoffrey, 8 dec. 2026, meme regle que le site). Aucune photo a
  // l arrivee : elle se deplie.
  const avecPhotos = !erreurChargement
    && (loading ? (photos.length > 0 || !upcoming) : photos.length > 0);
  const replie = heroReplie ?? (avecPhotos && !upcoming);
  // Programme : seulement une fois les photos arrivees (avant, la fiche des
  // courses est deja affichee sous la carte) et s il y a des courses.
  const evDistancesProg = Array.isArray(event.distances) ? event.distances : [];
  // Avant l event, le programme reste deplie : pas de lien pour le plier
  // (14 dec. 2026, comme le site).
  const lienProgramme = avecPhotos && !upcoming && evDistancesProg.length > 0;
  const repliable = !!(mapQuery || event.website || lienProgramme || ecrire || appeler);
  const basculerHero = () => {
    LayoutAnimation.configureNext(LayoutAnimation.create(240, 'easeInEaseOut', 'opacity'));
    setHeroReplie(!replie);
  };

  // Bandeau visiteur, meme regle que le site (event/index.html, selfieMasque,
  // 25 nov 2026). Le selfie n agit que vers l avant : la reconnaissance tourne
  // a l arrivee de la photo, jamais a celle du selfie.
  //   - a venir : le selfie, c est la promesse du produit ;
  //   - passe, photos deja en ligne : le dossard seul. Un selfie ne
  //     retrouverait aucune d elles, « Un selfie suffit » etait faux ;
  //   - passe, pas encore de photo : le selfie reste vrai (le photographe
  //     envoie souvent le lendemain) ;
  //   - passe, en cours de chargement : rien, plutot qu un bandeau qui
  //     changerait sous les yeux.
  // Audit du 25/11 : `upcoming` reste vrai le jour J et le lendemain
  // (tolerance d un jour, utils/format.js), alors que des photos peuvent
  // deja etre en ligne. Les photos chargees passent donc AVANT la date.
  // Seul un event strictement futur (J-n) affiche le selfie sans attendre
  // le chargement. Erreur de chargement : aucun bandeau, plutot qu une
  // promesse que l erreur juste dessous contredit.
  const futurStrict = (() => {
    if (!event.event_date) return false;
    const d = new Date(event.event_date);
    if (isNaN(d.getTime())) return false;
    d.setHours(0, 0, 0, 0);
    const t = new Date(); t.setHours(0, 0, 0, 0);
    return t < d;
  })();
  const bandeauDossard = onChercherDossard ? { titre: 'Retrouve tes photos', texte: 'Entre ton dossard pour les voir.', dossard: true } : null;
  const bandeauSelfie = { titre: 'Ne cherche plus tes photos', texte: "Un selfie suffit, Will te les envoie après l'event.", dossard: false };
  const bandeau = futurStrict
    ? bandeauSelfie
    : (loading || erreurChargement)
      ? null
      : photos.length > 0
        ? bandeauDossard
        : upcoming
          ? bandeauSelfie
          : { titre: 'Tes photos arrivent bientôt', texte: 'Dépose ton selfie maintenant : Will te reconnaîtra sur les photos à leur arrivée.', dossard: false };

  const countdown = (() => {
    if (!event.event_date) return null;
    const start = new Date(event.event_date);
    if (isNaN(start.getTime())) return null;
    start.setHours(0, 0, 0, 0);
    const end = event.event_date_end ? new Date(event.event_date_end) : new Date(event.event_date);
    if (isNaN(end.getTime())) end.setTime(start.getTime());
    end.setHours(0, 0, 0, 0);
    const t = new Date(); t.setHours(0, 0, 0, 0);
    if (t < start) return `J-${Math.round((start - t) / 86400000)}`;
    if (t <= end) return 'GO !';
    // Apres l event, plus de compte a rebours : "J+44" ne repond a aucune
    // question que se pose un coureur venu chercher ses photos (regle user
    // 2026-10-20). Trois etats seulement : J-X, GO !, rien.
    return null;
  })();

  const loadPhotos = useCallback(async () => {
    setLoading(true);
    setErreurChargement(false);
    // Audit coureur 3 -- delai maximal : sans lui, un reseau qui accepte la
    // connexion sans repondre laissait la fiche event en chargement sans fin.
    let ctrl = null; let minuteur = null;
    try {
      ctrl = new AbortController();
      minuteur = setTimeout(() => { try { ctrl.abort(); } catch {} }, 15000);
    } catch {}
    try {
      const r = await fetch(`${API_URL}/list-public/${event.code}`, ctrl ? { signal: ctrl.signal } : undefined);
      if (!r.ok) {
        setErreurChargement(true);
        return;
      }
      const data = await r.json();
      const list = (data.photos || []).map(p => {
        const parts = (p.key || '').split('/');
        const photographerId = parts.length >= 2 ? parts[1] : null;
        return {
          uri: p.url || '',
          thumbUri: p.thumb_url || p.url || '',
          thumbMdUri: p.thumb_md_url || p.thumb_url || p.url || '',
          id: p.key,
          tint,
          race: p.race,
          race_distance_id: p.race_distance_id || null,
          km: p.km,
          race_label: p.race_label || null,
          race_label_only: p.race_label_only === true,
          photographer: photographerId,
        };
      });
      list.sort((a, b) => {
        const dt = extractBurstTs(b.id) - extractBurstTs(a.id);
        if (dt !== 0) return dt;
        return extractIdx(b.id) - extractIdx(a.id);
      });
      setPhotos(list);
    } catch (e) {
      // On NE vide PAS la liste : si des photos etaient deja affichees, les
      // remplacer par un etat vide serait un second mensonge.
      setErreurChargement(true);
    } finally {
      if (minuteur) clearTimeout(minuteur);
      setLoading(false);
    }
  }, [event.code, tint]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await loadPhotos();
      if (!mounted) return;
    })();
    return () => { mounted = false; };
  }, [loadPhotos]);

  const onPullRefresh = useCallback(async () => {
    setRefreshing(true);
    setVisibleCount(PAGE_SIZE);
    await loadPhotos();
    setRefreshing(false);
  }, [loadPhotos]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeRaceFilter, activeKmFilter]);

  // Le poste n est plus remis a zero ici : avec « Divers » parmi les postes,
  // choisir un poste change aussi la course (vers la vraie course), et cet
  // effet effacait le poste qu on venait de toucher. onCourse remet deja le
  // poste a « Tous ».
  useEffect(() => {
    kmIndicatorInitRef.current = false;
    kmTabLayoutsRef.current = {};
  }, [activeRaceFilter]);

  const photoRaceKey = (p) => (p && p.race_distance_id) ? String(p.race_distance_id) : (p && p.race ? String(p.race) : null);

  // Les photos d une selection : la seule regle, comme photosDeLaSelection()
  // du site. « none » (CLE_DIVERS) = les photos sans course.
  const photosDeLaSelection = (key) => {
    const k = String(key);
    if (k === 'all') return photos;
    if (k === CLE_DIVERS) return photos.filter(p => !photoRaceKey(p));
    return photos.filter(p => photoRaceKey(p) === k);
  };

  const uniqueRaces = (() => {
    const keys = Array.from(new Set(photos.map(photoRaceKey).filter(Boolean)));
    const evDistances = Array.isArray(event.distances) ? event.distances : [];
    const kmOf = (k) => {
      const d = evDistances.find(x => x && (x.id === k || String(x.km) === String(k)));
      return d ? Number(d.km) : Number(k);
    };
    return keys.sort((a, b) => kmOf(a) - kmOf(b));
  })();

  const raceLabelById = useMemo(() => {
    const m = {};
    for (const p of photos) {
      const key = photoRaceKey(p);
      if (key && p.race_label && !m[key]) {
        m[key] = { label: p.race_label, label_only: p.race_label_only === true };
      }
    }
    const evDistances = Array.isArray(event.distances) ? event.distances : [];
    for (const d of evDistances) {
      if (!d) continue;
      const entry = { label: d.label, label_only: d.label_only === true };
      if (d.id && !m[d.id] && d.label) m[d.id] = entry;
      const k = String(d.km);
      if (!m[k] && d.label) m[k] = entry;
    }
    return m;
  }, [photos, event.distances]);
  const raceTabLabel = (raceKey) => {
    const entry = raceLabelById[raceKey];
    const evDistances = Array.isArray(event.distances) ? event.distances : [];
    const d = evDistances.find(x => x && (x.id === raceKey || String(x.km) === String(raceKey)));
    const km = d ? d.km : raceKey;
    return nommerCourse({
      label: entry && entry.label,
      labelSeul: !!(entry && entry.label_only),
      km,
      type: displayEventType(event.event_type),
    });
  };

  // Les postes presents dans une liste de photos, tries le long du parcours.
  const kmsDesPhotos = (liste) => {
    const kms = liste
      .map(p => p.km)
      .filter(k => k !== null && k !== undefined && k !== '');
    return Array.from(new Set(kms.map(String))).sort((a, b) => {
      const na = a === 'arrivee' ? 0.5 : Number(a);
      const nb = b === 'arrivee' ? 0.5 : Number(b);
      if (!isNaN(na) && !isNaN(nb)) return na - nb;
      return String(a).localeCompare(String(b), 'fr');
    });
  };

  const libellePoste = (k) => (k === '0' ? 'Départ' : k === 'arrivee' ? 'Arrivée' : `km ${k}`);

  // LES COURSES, meme regle que le site (coursesMosaiqueItems, diversEnPoste,
  // coursesRangee1 dans website/event/index.html, 8 dec. 2026).
  //
  // « Divers » n est pas une epreuve : ce sont les photos qu aucune course ne
  // revendique, pendant du dossier du meme nom cote photographe. Avec UNE
  // seule vraie course, il descend parmi les postes et la page se lit comme
  // une course unique. Avec plusieurs, il reste une course de la rangee 1.
  const itemsCourses = useMemo(() => {
    const items = uniqueRaces.map(r => ({
      key: String(r),
      label: majusculePremiere(raceTabLabel(String(r))),
      divers: false,
    }));
    if (photos.some(p => !photoRaceKey(p))) items.push({ key: CLE_DIVERS, label: 'Divers', divers: true });
    return items;
  }, [photos, uniqueRaces, raceLabelById, event.distances]);
  const diversPoste = itemsCourses.length === 2 && itemsCourses.some(c => c.divers);
  const coursesRangee1 = diversPoste ? itemsCourses.filter(c => !c.divers) : itemsCourses;
  // Une seule course : ce n est pas un choix, c est un titre.
  const courseUnique = coursesRangee1.length === 1;
  // Plusieurs courses : meme presentation qu avec une seule (site, 8 dec.
  // 2026) -- le nom de la selection en titre, les epreuves dessous.
  const courseChoisie = coursesRangee1.find(c => c.key === String(activeRaceFilter));
  const titreFiltres = courseUnique ? coursesRangee1[0].label
    : coursesRangee1.length > 1 ? (favOnly ? 'Mes favoris' : courseChoisie ? courseChoisie.label : 'Toutes les épreuves')
    : null;
  const surDivers = diversPoste && activeRaceFilter === CLE_DIVERS;
  const cleCourseReelle = diversPoste ? coursesRangee1[0].key : null;

  // Rangee 1 : « Tous » puis chaque course, sans nombres — ils brouillaient
  // la lecture (site, 8 dec. 2026).
  const puceCourses = useMemo(() => {
    if (coursesRangee1.length < 2) return [];
    return [{ key: 'all', label: 'Tous' }, ...coursesRangee1];
  }, [coursesRangee1]);

  // AVANT L EVENT : la meme rangee, en fiche. Il n y a aucune photo, donc
  // rien a filtrer, mais les courses existent deja et c est ce qu on vient
  // lire. Source : event.distances, et non les courses presentes dans les
  // photos — qui par definition n existent pas encore.
  const puceCoursesInfo = useMemo(() => {
    const evd = Array.isArray(event.distances) ? event.distances : [];
    // Le kilometrage monte dans le TITRE des que deux courses partagent un
    // libelle. Audit des galeries existantes (26/10) : les organisateurs
    // saisissent le plus souvent la categorie et non un nom — « Trail des
    // Violettes » a trois courses nommees « Trail », « Foulees de la Seine »
    // deux « Course ». Avec le kilometrage relegue en seconde ligne, les
    // titres devenaient indiscernables. Carrington, dont les quatre libelles
    // different, garde ses titres courts.
    const libelles = evd.map(d => String((d && d.label) || '').trim().toLowerCase()).filter(Boolean);
    const libelleDouble = libelles.some((l, i) => libelles.indexOf(l) !== i);
    return evd.map((d, i) => {
      const km = d && d.km !== undefined && d.km !== null && d.km !== '' ? `${d.km} km` : '';
      const hasLabel = !!(d && d.label && String(d.label).trim());
      const time = d && d.time && String(d.time).trim() ? String(d.time).trim().replace(':', 'h') : '';
      // Un denivele de 0 n est pas une information : « Les Foulees Gourmandes »
      // affichait « 17:00 · 0 mD+ ». Les organisateurs laissent le champ a 0
      // quand le parcours est plat, ce qui va de soi sur une course sur route.
      const elevBrut = d && d.elevation !== undefined && d.elevation !== null ? String(d.elevation).trim() : '';
      // « 450 » (site) comme « 450m D+ » (anciennes saisies de l app) : sans
      // parseInt, le second format ne s affichait jamais (audit du 26/11).
      const elevNum = parseInt(elevBrut, 10);
      const elev = elevNum > 0 ? String(elevNum) : '';
      return {
        key: `info-${i}`,
        // Memes deux regles que dans le panneau qu elle remplace : majuscule
        // a la premiere lettre, et a defaut de nom dedie le type de l event
        // tient lieu de nom.
        label: nommerCourse({
          label: d && d.label,
          km: d && d.km,
          type: displayEventType(event.event_type),
          avecKm: libelleDouble,
        }),
        sous: [(hasLabel && !libelleDouble) ? km : '', time, elev ? `${elev} mD+` : '']
          .filter(Boolean).join('  ·  '),
      };
    });
  }, [event.distances, event.event_type]);

  // Les postes d une course, et d une seule (decision user 2026-10-20) : sur
  // « Toutes », aucun poste n est propose. Un km n a pas le meme sens d une
  // course a l autre — le km 7 du 10 km et le km 7 du trail ne sont pas au
  // meme endroit du parcours — donc les melanger ne filtrerait rien de
  // comprehensible. Le site le fait, l app non : c est l app qui a raison.
  //
  // Exception : un event dont les photos n ont aucune course assignee, ou
  // n en a qu une. Il n y a alors qu un seul parcours possible, donc aucune
  // ambiguite : les postes sont la seule rangee, au niveau 1.
  //
  // Course unique (titre) : une seule rangee, « Tous les postes », les postes
  // de la vraie course, puis « Divers ». Un km porte par une photo sans
  // course reste dans Divers.
  const pucePostes = useMemo(() => {
    if (courseUnique) {
      const kms = kmsDesPhotos(diversPoste ? photosDeLaSelection(cleCourseReelle) : photos);
      const avecKms = kms.length > 1;
      if (!avecKms && !diversPoste) return [];
      return [
        { key: 'all', label: 'Tous les postes' },
        ...(avecKms ? kms.map(k => ({ key: k, label: libellePoste(k) })) : []),
        ...(diversPoste ? [{ key: 'divers', label: 'Divers' }] : []),
      ];
    }
    if (activeRaceFilter === 'all') return [];
    const kms = kmsDesPhotos(photosDeLaSelection(activeRaceFilter));
    if (kms.length <= 1) return [];
    return [
      { key: 'all', label: 'Tous les postes' },
      ...kms.map(k => ({ key: k, label: libellePoste(k) })),
    ];
  }, [photos, activeRaceFilter, courseUnique, diversPoste, cleCourseReelle]);

  // Sans cette remise a zero, un poste choisi puis un retour sur « Toutes »
  // laissait la galerie filtree par un poste dont la rangee avait disparu :
  // des photos manquantes, et plus aucun moyen de comprendre pourquoi.
  useEffect(() => {
    if (pucePostes.length === 0 && activeKmFilter !== 'all') setActiveKmFilter('all');
  }, [pucePostes.length, activeKmFilter]);

  const kmsForActiveRace = (() => {
    if (activeRaceFilter === 'all') return [];
    const kms = photos
      .filter(p => photoRaceKey(p) === activeRaceFilter)
      .map(p => p.km)
      .filter(k => k !== null && k !== undefined && k !== '');
    return Array.from(new Set(kms.map(String))).sort((a, b) => {
      const na = a === 'arrivee' ? 0.5 : Number(a);
      const nb = b === 'arrivee' ? 0.5 : Number(b);
      return na - nb;
    });
  })();

  useEffect(() => {
    const l = raceTabLayoutsRef.current[activeRaceFilter];
    if (!l) return;
    Animated.parallel([
      Animated.spring(raceIndicatorX, { toValue: l.x, useNativeDriver: false, friction: 10, tension: 80 }),
      Animated.spring(raceIndicatorW, { toValue: l.width, useNativeDriver: false, friction: 10, tension: 80 }),
    ]).start();
  }, [activeRaceFilter]);

  useEffect(() => {
    const visible = activeRaceFilter !== 'all' && kmsForActiveRace.length > 1;
    Animated.spring(kmRowAnim, {
      toValue: visible ? 1 : 0,
      useNativeDriver: true,
      friction: 11, tension: 80,
    }).start();
    if (!visible) return;
    const l = kmTabLayoutsRef.current[activeKmFilter];
    if (!l) return;
    Animated.parallel([
      Animated.spring(kmIndicatorX, { toValue: l.x, useNativeDriver: false, friction: 10, tension: 80 }),
      Animated.spring(kmIndicatorW, { toValue: l.width, useNativeDriver: false, friction: 10, tension: 80 }),
    ]).start();
  }, [activeKmFilter, activeRaceFilter, kmsForActiveRace.length]);

  const filteredPhotos = (() => {
    let list = photosDeLaSelection(activeRaceFilter);
    // Le poste se filtre meme sans course selectionnee : quand l event n a
    // qu une course, elle n est jamais "choisie" mais ses postes sont bien
    // le filtre affiche (rangee de niveau 1).
    if (activeKmFilter !== 'all') {
      list = list.filter(p => String(p.km) === activeKmFilter);
    }
    if (favOnly && isAuthed && photoFavoritesSet) {
      list = list.filter(p => photoFavoritesSet.has(p.id));
    }
    return sortDesc ? list : [...list].reverse();
  })();

  const openWebsite = () => {
    if (!event.website) return;
    const url = event.website.startsWith('http') ? event.website : `https://${event.website}`;
    Linking.openURL(url).catch(() => {});
  };

  const NUM_COLS = 3;
  const GRID_PADDING_H = 0;
  const GRID_GAP = 6;
  const SCROLL_PADDING_H = 20;
  const cellSize = (SCREEN_W - SCROLL_PADDING_H * 2 - GRID_PADDING_H * 2 - GRID_GAP * (NUM_COLS - 1)) / NUM_COLS;

  const visiblePhotos = filteredPhotos.slice(0, visibleCount);
  const hasMore = visibleCount < filteredPhotos.length;

  const renderHeader = () => (
    <View style={{ gap: 8, paddingBottom: 8 }}>
      {/* Header mirror Accueil, au logo pres : ici c est un retour (voir
          AppHeader). Le burger ouvre le drawer (mirror onOpenProfile). */}
      <View style={{ marginHorizontal: -20 }}>
        <AppHeader
          runnerFirstName={runnerFirstName || ''}
          selfieUri={selfieUri}
          selfieUploadState={selfieUploadState}
          onOpenProfile={onOpenProfile}
          onLogoPress={onLogoPress}
          onBack={onClose}
        />
      </View>

      {/* Visiteur : meme bandeau que la fiche event du site. requireAuth
          ouvre la connexion, puis le selfie. */}
      {!isAuthed && onOpenSelfie && bandeau ? (
        <View style={{ borderRadius: 18, overflow: 'hidden' }}>
          <GrainViolet fleur={{ taille: 120, droite: -44, haut: -50 }} style={{ padding: 18, alignItems: 'center' }}>
            <Text style={{ color: '#fff', fontSize: 18, fontFamily: 'AVEstiana-Bold', textAlign: 'center', lineHeight: lh(18, 22) }}>
              {bandeau.titre}
            </Text>
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, fontFamily: 'Montserrat-Medium', textAlign: 'center', marginTop: 4, lineHeight: 17 }}>
              {bandeau.texte}
            </Text>
            {bandeau.dossard ? (
              <CtaWill
                label="Chercher mon dossard"
                onPress={onChercherDossard}
                variante="pink"
                style={{ alignSelf: 'center', marginTop: 12 }}
                icone={(fg) => (
                  <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                    <Path d="M21 21l-4.35-4.35" stroke={fg} strokeWidth={2.2} strokeLinecap="round" />
                    <Path d="M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15z" stroke={fg} strokeWidth={2.2} />
                  </Svg>
                )}
              />
            ) : (
              <CtaWill label="Prendre mon selfie" onPress={onOpenSelfie} variante="pink" style={{ alignSelf: 'center', marginTop: 12 }} />
            )}
          </GrainViolet>
        </View>
      ) : null}

      <View style={{ position: 'relative', zIndex: 1 }}>
        <View style={[s.eventCard, { marginBottom: 0, height: undefined }]}>
          <View style={[StyleSheet.absoluteFillObject, { backgroundColor: tint }]} />
          {event.cover_image ? (
            <ExpoImage
              source={{ uri: event.cover_image }}
              style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', right: 0 }}
              contentFit="cover"
            />
          ) : null}
          {event.cover_image ? (
            <LinearGradient
              colors={[tint, tint + '1A']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              locations={[0.5, 1]}
              style={StyleSheet.absoluteFillObject}
              pointerEvents="none"
            />
          ) : null}
          <View style={[s.eventCardCenter, { paddingRight: repliable ? 12 : 18, paddingTop: 16, paddingBottom: replie ? 18 : 16 }]}>
            {/* Trois lignes sont devenues deux (user 2026-10-20) : le lieu
                suit la date, le type suit le nom. La hero perd la hauteur
                d une ligne sans rien perdre de son contenu. */}
            {/* Meme ecriture que le hero du site : date en capitales espacees,
                titre, puis « lieu | type » sur une ligne, sans pastille. */}
            <Text style={[s.eventDate, { fontSize: 12, letterSpacing: 1.4, opacity: 1, paddingRight: 48 }]} numberOfLines={1}>
              {formatDateLong(event.event_date, event.event_date_end)}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text
                style={[s.eventName, { fontSize: 22, lineHeight: 27, flex: 1 }]}
                numberOfLines={2}
                ellipsizeMode="tail"
              >
                {event.name}
              </Text>
            </View>
            {(cityLabel(event.location) || event.event_type || (countdown && !avecPhotos) || repliable) ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
                {cityLabel(event.location) ? (
                  <Text style={{ color: '#fff', fontSize: 13, fontFamily: 'Montserrat-Medium', flexShrink: 0, maxWidth: '55%' }} numberOfLines={1}>
                    {cityLabel(event.location)}
                  </Text>
                ) : null}
                {(cityLabel(event.location) && event.event_type) ? (
                  <View style={{ width: 1, height: 14, marginHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.45)' }} />
                ) : null}
                {event.event_type ? (
                  <Text style={{ color: '#fff', fontSize: 13, fontFamily: 'Montserrat-Medium', flexShrink: 1 }} numberOfLines={1}>
                    {libelleTypes(typesDeLEvent(event)) || displayEventType(event.event_type)}
                  </Text>
                ) : null}
                {/* Decompte au bout de la ligne du lieu : dans le coin bas, il
                    tombait sur les boutons. Italique simulee par skewX, aucune
                    Montserrat italique n est embarquee. Marges negatives : la
                    ligne garde sa hauteur. */}
                {countdown && !avecPhotos ? (
                  <Text style={{ marginLeft: 'auto', paddingLeft: 12, marginVertical: -6, color: '#fff', fontFamily: 'Montserrat-Bold', fontSize: 28, lineHeight: 28, includeFontPadding: false, textAlignVertical: 'center', letterSpacing: -0.8, transform: [{ skewX: '-14deg' }] }}>
                    {countdown}
                  </Text>
                ) : null}
              {repliable ? (
                // Chevron en bas a droite, sur la ligne du lieu, replie comme
                // deplie : 44 de cible, pastille de 32 au rayon 10. Marges
                // negatives : la ligne garde sa hauteur.
                <TouchableOpacity
                  onPress={basculerHero}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !replie }}
                  accessibilityLabel={replie ? "Afficher les infos de l'event" : "Masquer les infos de l'event"}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: countdown && !avecPhotos ? 4 : 'auto', marginRight: -4, marginVertical: -13 }}
                >
                  <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.28)', alignItems: 'center', justifyContent: 'center' }}>
                    <Svg width={14} height={8} viewBox="0 0 14 8" fill="none" style={{ transform: [{ rotate: replie ? '0deg' : '180deg' }] }}>
                      <Path d="M1 1l6 6 6-6" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  </View>
                </TouchableOpacity>
              ) : null}
              </View>
            ) : null}
            {!replie && (mapQuery || event.website || lienProgramme || ecrire || appeler) ? (
              <>
                <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 14, marginBottom: 12 }} />
                {/* Site, Itineraire et Programme en colonnes egales, icone
                    au-dessus du libelle, toute la colonne se touche : comme la
                    fiche d un lieu dans Google Maps, et comme le site sur
                    telephone (8 dec. 2026). En ligne, les trois demandaient
                    plus que la largeur et Programme passait a la ligne. */}
                <View style={{ flexDirection: 'row', gap: lienProgramme && (ecrire || appeler) && event.website && mapQuery ? 2 : 8 }}>
                  {event.website ? (
                    <LienCarte
                      label="Site"
                      onPress={openWebsite}
                      accessibilityLabel="Ouvrir le site de l organisateur"
                      icone={(
                        <Svg width={13} height={13} viewBox="0 0 12 12" fill="none">
                          <Path d="M2 10L10 2M3.5 2H10v6.5" stroke="#fff" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
                        </Svg>
                      )}
                    />
                  ) : null}
                  {mapQuery ? (
                    <LienCarte
                      label="Itinéraire"
                      onPress={() => {
                        const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
                        Linking.openURL(url).catch(() => {});
                      }}
                      accessibilityLabel={`Itineraire vers ${mapQuery}`}
                      icone={<Icon.Itineraire size={15} color="#fff" />}
                    />
                  ) : null}
                  {lienProgramme ? (
                    <LienCarte
                      label="Programme"
                      onPress={() => {
                        LayoutAnimation.configureNext(LayoutAnimation.create(240, 'easeInEaseOut', 'opacity'));
                        setProgrammeOuvert(v => !v);
                      }}
                      accessibilityLabel={programmeOuvert ? 'Masquer le programme' : 'Afficher le programme'}
                      accessibilityState={{ expanded: programmeOuvert }}
                      icone={(
                        <Svg width={13} height={8} viewBox="0 0 14 8" fill="none" style={{ transform: [{ rotate: programmeOuvert ? '180deg' : '0deg' }] }}>
                          <Path d="M1 1l6 6 6-6" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
                        </Svg>
                      )}
                    />
                  ) : null}
                  {ecrire || appeler ? (
                    <LienCarte
                      label="Contacter"
                      onPress={contacter}
                      accessibilityLabel="Contacter l organisateur"
                      icone={(
                        <Svg width={16} height={12} viewBox="0 0 16 12" fill="none">
                          <Path d="M3 1h10a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2ZM1.5 2.5L8 7l6.5-4.5" stroke="#fff" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
                        </Svg>
                      )}
                    />
                  ) : null}
                </View>
              </>
            ) : null}
          </View>
        </View>

        {/* Icone seule sur la hero : pas de pastille noire, pas de libelle —
            c est la regle posee pour les actions superposees a une image
            (user 2026-10-20). Elle annule la contre-mesure de l audit
            coureur 14, qui avait ajoute le libelle ici parce que le coeur
            n expliquait pas qu il declenchait les notifications ; l etat
            suivi/non suivi reste porte par le remplissage, et le retrait
            passe toujours par la modale de confirmation.
            L ombre portee n est pas un fond : elle garde le blanc lisible
            quand la photo d event est claire (contraste, regle 8). */}
        {onToggleFollow && (
          <TouchableOpacity
            onPress={() => { if (isFollowing) setShowUnfollowConfirm(true); else onToggleFollow(); }}
            hitSlop={14}
            accessibilityRole="button"
            accessibilityLabel={isFollowing ? 'Ne plus suivre cet event' : 'Suivre cet event pour être notifié'}
            // Coeur et chevron sur un meme axe, a 30 du bord droit, le coeur
            // a 16 du haut (14 dec. 2026).
            style={{ position: 'absolute', top: 16, right: 18, zIndex: 10 }}
          >
            <Svg width={24} height={21} viewBox="-1 -1.5 22.78 20.61"
              fill={isFollowing ? '#fff' : 'none'} stroke="#fff" strokeWidth={1.8}
              style={{
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.3,
                shadowRadius: 3,
              }}>
              <Path d="M15.11,0c-1.97,0-3.7,1.01-4.72,2.53-1.02-1.53-2.75-2.53-4.72-2.53C2.54,0,0,2.54,0,5.67c0,3.56,4.8,8.32,7.88,11,1.44,1.26,3.58,1.26,5.02,0,3.07-2.68,7.88-7.44,7.88-11,0-3.13-2.54-5.67-5.67-5.67Z" />
            </Svg>
          </TouchableOpacity>
        )}

      </View>


      {/* LA FICHE DES COURSES, juste sous la hero.
          Rendue ICI et non dans renderFiltres : cette derniere est l enfant
          d index 1 du ScrollView, qui vient APRES tout l en-tete — donc apres
          le message « pas encore de photos » et sa mascotte, qui vivent dans
          renderHeader. Les puces se retrouvaient en bas de page. En mode
          fiche elles appartiennent a l event, pas a la galerie ; en mode
          filtre elles appartiennent a la galerie et restent collantes.

          Condition : des que le niveau 1 filtrant ne s affichera PAS, pas
          seulement quand il n y a aucune photo. Un event a une seule course
          mais avec des photos tombait entre les deux — le mode fiche
          l excluait, et le niveau 1 n a rien a filtrer avec une seule course,
          si bien que ses horaires devenaient inatteignables alors qu ils
          vivaient avant dans le panneau depliable. Regression du commit
          precedent, signalee par Geoffrey. */}
      {/* LA FICHE DES COURSES, juste sous la hero, et UNIQUEMENT tant qu il
          n y a pas de photo. C est la seule situation ou elle a un objet :
          annoncer les horaires de depart avant l event.

          Une fois les photos arrivees elle ne dit plus rien. Sur un event a
          une seule course, elle se reduisait a une puce isolee, non
          cliquable, repetant ce que la hero affiche deja, posee juste au
          dessus des vrais filtres. J ai mis quatre commits a inventer des cas
          pour la conserver — compte de la galerie, puis courses declarees
          sans chiffre, puis compte retire quand les postes l affichent — au
          lieu de constater qu apres la course, la page appartient aux photos.

          Rendue ici et non dans renderFiltres, qui est l enfant d index 1 du
          ScrollView : celui-ci vient apres tout l en-tete, donc apres le
          message « pas encore de photos » et sa mascotte. */}
      {((registreProgramme && !erreurChargement) || (lienProgramme && programmeOuvert) || (upcoming && avecPhotos)) && puceCoursesInfo.length > 0 ? (
        // Pas de marge propre : FiltresGalerie pose deja 8 de padding haut.
        <View style={{ marginHorizontal: -20 }}>
          <FiltresGalerie courses={puceCoursesInfo} inerte teinte={tint} />
        </View>
      ) : null}

      {erreurChargement && registreProgramme && !loading ? (
        <View style={{ paddingVertical: 34, paddingHorizontal: 24, alignItems: 'center' }}>
          <Text style={{ color: '#C9B6FF', fontSize: 18, lineHeight: lh(18, 22), fontFamily: 'AVEstiana-Bold', textAlign: 'center' }}>
            Impossible de charger les photos
          </Text>
          <Text style={{ color: C.text, fontSize: 12, fontFamily: 'Montserrat-Medium', textAlign: 'center', marginTop: 6, lineHeight: 17 }}>
            {upcoming
              ? "Vérifie ta connexion. Cet event n'a pas encore eu lieu : il est normal qu'il n'y ait pas encore de photos."
              : 'Vérifie ta connexion : les photos de cet event existent peut-être déjà.'}
          </Text>
          <CtaWill
            label="Réessayer"
            onPress={loadPhotos}
            variante="violet"
            style={{ alignSelf: 'center', marginTop: 14 }}
            icone={(c) => (
              <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                <Path d="M20 12a8 8 0 1 1-2.5-5.8M20 4v5h-5" stroke={c} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            )}
          />
        </View>
      ) : upcoming && registreProgramme && !loading ? (
        <EtatVidePhotos onPrevenir={onToggleFollow} dejaPrevenu={isAuthed && isFollowing} />
      ) : null}
    </View>
  );

  // Rendu a part, et non dans renderHeader : c est l enfant d index 1 du
  // ScrollView, celui que stickyHeaderIndices colle en haut. Il doit donc
  // exister a chaque rendu, meme vide, sinon l index designe autre chose.
  const renderFiltres = () => {
    // Pas de photos : la rangee passe en fiche des courses, inerte. C est le
    // seul etat ou elle a un sens sans filtrer, et c est aussi le moment ou
    // l on vient chercher les horaires. En cas d erreur de chargement on ne
    // montre rien : on ne sait pas s il y a des photos.
    // Registre du programme : rien a filtrer. Il est rendu plus haut, dans
    // l en-tete, pour suivre la hero.
    if (erreurChargement || registreProgramme || loading) return <View />;
    return (
      <View style={{ marginHorizontal: -20 }}>
        <FiltresGalerie
          teinte={tint}
          titre={titreFiltres}
          courses={puceCourses}
          postes={pucePostes}
          courseActive={activeRaceFilter}
          posteActif={surDivers ? 'divers' : activeKmFilter}
          onCourse={(key) => {
            if (String(key) === String(activeRaceFilter) && activeKmFilter === 'all') return;
            LayoutAnimation.configureNext(LayoutAnimation.create(240, 'easeInEaseOut', 'opacity'));
            setActiveRaceFilter(key);
            setActiveKmFilter('all');
          }}
          onPoste={(key) => {
            LayoutAnimation.configureNext(LayoutAnimation.create(240, 'easeInEaseOut', 'opacity'));
            // Divers parmi les postes : il filtre les photos sans course. Un
            // poste filtre dans la vraie course ; « Tous les postes » rend
            // tout, Divers compris (meme regle que le site).
            if (key === 'divers') {
              setActiveRaceFilter(CLE_DIVERS);
              setActiveKmFilter('all');
              return;
            }
            if (diversPoste) setActiveRaceFilter(key === 'all' ? 'all' : cleCourseReelle);
            setActiveKmFilter(key);
          }}
        />
      </View>
    );
  };

  const showEmptyMessage = upcoming && registreProgramme && !loading;

  const renderListEmpty = () => {
    if (showEmptyMessage) return null;
    // Le bandeau d erreur est deja rendu en tete : pas deux fois.
    if (erreurChargement) return null;
    if (upcoming) return null;
    if (loading) {
      return (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: GRID_PADDING_H, gap: GRID_GAP }}>
          {Array.from({ length: 9 }).map((_, i) => (
            <SkeletonCell key={`sk-${i}`} size={cellSize} />
          ))}
        </View>
      );
    }
    // Une course deja courue qui n a recu aucune photo ne doit pas lire
    // « Reviens le jour de l event » : ce jour est passe.
    return <EtatVidePhotos sousTexte="Aucun photographe n'a encore envoyé de photo pour cet event." />;
  };

  const renderFooter = () => {
    if (!hasMore || showEmptyMessage) return null;
    return (
      <View style={{ paddingVertical: 16, alignItems: 'center' }}>
        <ActivityIndicator size="small" color={C.primary} />
      </View>
    );
  };

  // Grid bento : chunks de 12 photos, chaque chunk rend big 2x2 + 11 small.
  // Position du big alterne entre gauche (chunks pairs) et droite (impairs).
  const bigSize = 2 * cellSize + GRID_GAP;
  const photoChunks = (() => {
    const chunks = [];
    for (let i = 0; i < visiblePhotos.length; i += 12) {
      chunks.push(visiblePhotos.slice(i, i + 12));
    }
    return chunks;
  })();

  const renderPhotoSized = (photo, width, height, key) => {
    if (!photo) return <View key={key} style={{ width, height }} />;
    const sourceUri = key === 'big'
      ? (photo.thumbMdUri || photo.thumbUri || photo.uri)
      : (photo.thumbUri || photo.uri);
    return (
      <View key={key} style={{ width, height }}>
        <PhotoCell
          photo={{ ...photo, uri: sourceUri }}
          size={{ width, height }}
          favIndicator={isFav(photo.id)}
          onPress={(origin) => onOpenPhoto?.(photo, filteredPhotos, {
            origin,
            eventTitle: event?.name,
            eventDate: event?.event_date ? formatDateLong(event.event_date, event.event_date_end) : null,
            eventDateIso: event?.event_date || null,
            eventDateFinIso: event?.event_date_end || null,
            photosForSale: !!event?.photos_for_sale,
            eventCode: event?.code,
            eventType: event?.event_type || null,
          })}
        />
      </View>
    );
  };

  const renderBibPhotoSized = (photo, width, height, key) => {
    if (!photo) return null;
    return (
      <View key={key} style={{ width, height }}>
        <PhotoCell
          photo={{ ...photo, uri: photo.thumbUri || photo.uri }}
          size={{ width, height }}
          favIndicator={isFav(photo.id)}
          onPress={(origin) => onOpenPhoto?.(photo, bibResults, {
            origin,
            eventTitle: event?.name,
            eventDate: event?.event_date ? formatDateLong(event.event_date, event.event_date_end) : null,
            eventDateIso: event?.event_date || null,
            eventDateFinIso: event?.event_date_end || null,
            photosForSale: !!event?.photos_for_sale,
            eventCode: event?.code,
            eventType: event?.event_type || null,
          })}
        />
      </View>
    );
  };
  const renderBibResults = () => {
    if (bibSearching) {
      return (
        <View style={{ paddingVertical: 32, alignItems: 'center' }}>
          <ActivityIndicator size="small" color={C.primary} />
        </View>
      );
    }
    if (!bibResults || bibResults.length === 0) {
      return (
        <View style={{ paddingVertical: 40, paddingHorizontal: 24, alignItems: 'center' }}>
          <Text style={{ color: C.text, fontSize: 14, fontFamily: 'Montserrat-SemiBold', textAlign: 'center', marginBottom: 6 }}>
            {bibErreur ? 'Recherche impossible pour le moment' : `Aucune photo trouvée pour le dossard ${bibQuery.trim()}`}
          </Text>
          <Text style={{ fontFamily: 'Montserrat', color: C.textSoft, fontSize: 12, textAlign: 'center', lineHeight: 17 }}>
            {bibErreur ? 'Vérifie ta connexion, puis retape ton dossard.' : 'Scrolle la galerie pour chercher manuellement.'}
          </Text>
        </View>
      );
    }
    return (
      <View style={{ paddingHorizontal: GRID_PADDING_H }}>
        <Text style={{ fontFamily: 'Montserrat', color: C.textSoft, fontSize: 12, marginTop: 8, marginBottom: 10 }}>
          {bibResults.length} photo{bibResults.length > 1 ? 's' : ''} trouvée{bibResults.length > 1 ? 's' : ''} pour le dossard {bibQuery.trim()}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP }}>
          {bibResults.map((p, i) => renderBibPhotoSized(p, cellSize, cellSize, `bib-${i}`))}
        </View>
      </View>
    );
  };

  const renderChunks = () => {
    if (showEmptyMessage || photoChunks.length === 0) return null;
    return (
      // 8 + les 8 du bas des filtres : 16 sous les filtres, comme au-dessus.
      <View style={{ paddingHorizontal: GRID_PADDING_H, paddingTop: 8 }}>
        {photoChunks.map((chunk, idx) => {
          const bigLeft = idx % 2 === 0;
          return (
            <View key={idx} style={{ marginBottom: GRID_GAP }}>
              <View style={{ flexDirection: 'row', gap: GRID_GAP, marginBottom: GRID_GAP }}>
                {bigLeft ? (
                  <>
                    {renderPhotoSized(chunk[0], bigSize, bigSize, 'big')}
                    <View style={{ gap: GRID_GAP, justifyContent: 'space-between' }}>
                      {renderPhotoSized(chunk[1], cellSize, cellSize, 's1')}
                      {renderPhotoSized(chunk[2], cellSize, cellSize, 's2')}
                    </View>
                  </>
                ) : (
                  <>
                    <View style={{ gap: GRID_GAP, justifyContent: 'space-between' }}>
                      {renderPhotoSized(chunk[1], cellSize, cellSize, 's1')}
                      {renderPhotoSized(chunk[2], cellSize, cellSize, 's2')}
                    </View>
                    {renderPhotoSized(chunk[0], bigSize, bigSize, 'big')}
                  </>
                )}
              </View>
              {[
                [chunk[3], chunk[4], chunk[5]],
                [chunk[6], chunk[7], chunk[8]],
                [chunk[9], chunk[10], chunk[11]],
              ].map((row, ri) => (
                (row[0] || row[1] || row[2]) ? (
                  <View
                    key={`row${ri}`}
                    style={{
                      flexDirection: 'row',
                      gap: GRID_GAP,
                      marginBottom: ri < 2 ? GRID_GAP : 0,
                    }}
                  >
                    {renderPhotoSized(row[0], cellSize, cellSize, `r${ri}-0`)}
                    {renderPhotoSized(row[1], cellSize, cellSize, `r${ri}-1`)}
                    {renderPhotoSized(row[2], cellSize, cellSize, `r${ri}-2`)}
                  </View>
                ) : null
              ))}
            </View>
          );
        })}
      </View>
    );
  };

  const scrollRef = useRef(null);
  useEffect(() => {
    if (scrollToTopSignal > 0) {
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    }
  }, [scrollToTopSignal]);
  useEffect(() => {
    if (onPhotosCountChange) onPhotosCountChange(photos.length, loading);
  }, [photos.length, loading, onPhotosCountChange]);
  const hasScrolledRef = useRef(false);

  return (
    <>
      <ScrollView
        ref={scrollRef}
        style={s.scroll}
        contentContainerStyle={{ paddingBottom: 180 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onPullRefresh}
            tintColor={C.primary}
            colors={[C.primary]}
          />
        }
        onScroll={({ nativeEvent }) => {
          const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
          const scrolled = contentOffset.y > 50;
          if (scrolled !== hasScrolledRef.current) {
            hasScrolledRef.current = scrolled;
            onScrolledChange?.(scrolled);
          }
          if (!hasMore) return;
          const distFromBottom = contentSize.height - (layoutMeasurement.height + contentOffset.y);
          if (distFromBottom < 600) {
            setVisibleCount(c => Math.min(c + PAGE_SIZE, filteredPhotos.length));
          }
        }}
        scrollEventThrottle={250}
        showsVerticalScrollIndicator={false}
        /* La barre de filtres (enfant 1) reste en haut pendant le
           defilement : changer de course ne demande plus de remonter
           toute la galerie. */
        stickyHeaderIndices={[1]}
      >
        {renderHeader()}
        {renderFiltres()}
        {bibQuery.trim().length > 0
          ? renderBibResults()
          : favOnly && visiblePhotos.length === 0 && !loading ? (
            <View style={{ paddingVertical: 40, alignItems: 'center', paddingHorizontal: 24 }}>
              <Text style={{ fontFamily: 'Montserrat', color: C.textSoft, fontSize: 14, textAlign: 'center' }}>
                Aucune photo en favoris pour cet event.
              </Text>
            </View>
          ) : ((loading || upcoming || photos.length === 0) && visiblePhotos.length === 0 ? renderListEmpty() : renderChunks())}
        {bibQuery.trim().length === 0 && renderFooter()}
      </ScrollView>

      {/* Confirm modal "Ne plus suivre" (Phase D3). */}
      <Modal
        visible={showUnfollowConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => setShowUnfollowConfirm(false)}
      >
        <View style={{
          flex: 1, backgroundColor: 'rgba(26,20,38,0.5)',
          justifyContent: 'center', padding: 24,
        }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 18, padding: 22 }}>
            <Text style={{
              fontSize: 17, fontFamily: 'Montserrat-Bold', color: '#1A1426',
              marginBottom: 10, textAlign: 'center',
            }}>
              Ne plus suivre cet event ?
            </Text>
            <Text style={{ fontFamily: 'Montserrat',
              fontSize: 14, color: C.text, lineHeight: 20,
              marginBottom: 10, textAlign: 'center',
            }}>
              Tu ne recevras plus de notifs pour les nouvelles photos de cet event. Les photos déjà identifiées restent dans ta galerie.
            </Text>
            <Text style={{ fontFamily: 'Montserrat',
              fontSize: 11, color: C.textSoft, lineHeight: 15,
              marginBottom: 20, textAlign: 'center',
            }}>
              Ta reconnaissance faciale n'est pas affectée — Will continue de te reconnaître sur les autres events. Pour l'arrêter partout, utilise « Effacer mon empreinte faciale » dans ton profil.
            </Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setShowUnfollowConfirm(false)}
                style={{
                  flex: 1, paddingVertical: 13, borderRadius: 999,
                  borderWidth: 1.5, borderColor: '#E4E0EC',
                  alignItems: 'center',
                }}
              >
                <Text style={{ color: C.primary, fontSize: 14, fontFamily: 'Montserrat-SemiBold' }}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => { setShowUnfollowConfirm(false); onToggleFollow(); }}
                style={{
                  flex: 1, paddingVertical: 13, borderRadius: 999,
                  backgroundColor: C.primary,
                  alignItems: 'center',
                }}
                activeOpacity={0.85}
              >
                <Text style={{ color: '#fff', fontSize: 14, fontFamily: 'Montserrat-SemiBold' }}>Retirer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
