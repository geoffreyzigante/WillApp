// EditEventSheet — « Modifier mon event », espace orga de l app.
// -----------------------------------------------------------------------
// Refonte du 26/11, jumelle de WILL/dashboard/src/orga/components/
// EventFullForm.js (maquette validee : WILL/maquettes/infos-event.html,
// ecran 3). Remplace la feuille « Reglages iOS » ou chaque ligne ouvrait une
// sous-modale avec son bouton Enregistrer.
//
// Quatre blocs : L'event · Epreuves · Contact · Page de l'event. Une ligne
// par info : libelle a gauche, champ editable a droite. Pas de bouton :
// chaque info s enregistre quand on quitte son champ (PUT partiel, le worker
// n ecrit que les cles envoyees), ou tout de suite pour les selecteurs.
// Les envois passent en file : deux champs quittes coup sur coup ne se
// croisent pas.
//
// Ce qui n est plus ici, et vit dans la fiche (OrganizerEventDetailScreen) :
// code PIN photographe, visibilite, facturation, suppression.
//
// Clavier (cf WILL/CLAUDE.md) : inset natif sur le ScrollView pour iOS, le
// KeyboardAvoidingView ne travaille que sur Android, ou l on recale en plus
// le champ actif (meme geste que montrerChampActif d AuthRunnerModal).

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal, View, Text, TextInput, TouchableOpacity, ScrollView, Platform,
  KeyboardAvoidingView, Keyboard, ActivityIndicator, Alert, Linking,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { C, colorForType } from '../../constants/colors';
import { T } from '../../constants/tokens';
import { API_URL } from '../../constants/api';
import { lh, MARGE_HAUT_FEUILLE } from '../../constants/typo';
import { EVENT_TYPES, displayEventType, formatDateForForm, isoJourLocal } from '../../utils/format';
import { REQUIRED_FIELDS } from '../../utils/eventCompletion';
import { raceTitle } from '../../utils/photo';
import { CalendarRangeModal } from './CalendarRangeModal';
import { CropImageModal } from './CropImageModal';
import {
  V, Bloc, Ligne, LigneEpreuve, Champ, ChampBouton, TitreSection, Pied, AjouterEpreuve,
} from '../formLignes';
import { BoutonRetour } from '../BoutonRetour';
import { CarteEntete, feuilleStyle, TitreFeuille, AideFeuille, DansLaCarte, CaseTexte, CaseBouton, EpreuveLigne, useSuggestionsVille, PastillesVilles, CaseCouverture } from '../formLignes';

// ── Lecture / ecriture, memes regles que le web ─────────────────────────
// "Louviers (27400)" -> { ville, cp }
function decouperLieu(loc) {
  const m = String(loc || '').match(/^(.+?)\s*\((\d{5})\)\s*$/);
  if (m) return { ville: m[1].trim(), cp: m[2] };
  return { ville: String(loc || '').trim(), cp: '' };
}
function normaliserUrl(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  return `https://${s}`;
}
// « 9h30 » (anciennes saisies de l app) ou « 09:30 » -> « 09:30 ».
function heureHHMM(v) {
  const m = String(v || '').match(/^(\d{1,2})[h:](\d{2})?/);
  return m ? `${m[1].padStart(2, '0')}:${m[2] || '00'}` : '';
}
// « 450m D+ » ou « 450 » -> « 450 ».
function metres(v) {
  const n = parseInt(String(v || ''), 10);
  return n > 0 ? String(n) : '';
}
// "2026-12-05" -> Date a minuit LOCAL (new Date(iso) lirait de l UTC).
function dateLocale(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

let compteurCle = 0;
const nouvelleCle = () => `n${++compteurCle}`;

function coursesDepuisEvent(ev) {
  const src = Array.isArray(ev?.distances) ? ev.distances : [];
  return src.map(d => (typeof d === 'object' && d ? {
    _k: nouvelleCle(),
    // id (UUID course) preserve : sans lui le worker en regenere un a chaque
    // edition, et le race_distance_id des photos deja uploadees ne pointe
    // plus sur rien.
    id: typeof d.id === 'string' ? d.id : undefined,
    // Majuscule initiale, comme partout ailleurs (« trail » -> « Trail »).
    label: d.label ? d.label.charAt(0).toUpperCase() + d.label.slice(1) : '',
    label_only: d.label_only === true,
    km: String(d.km || ''),
    time: heureHHMM(d.time),
    elevation: metres(d.elevation),
  } : { _k: nouvelleCle(), label: '', label_only: false, km: String(d), time: '', elevation: '' }))
    // Dans l ordre des departs, comme le programme d une course. Le tri ne
    // se fait qu a l ouverture : une ligne ne saute pas pendant la saisie.
    // Sans heure, l epreuve garde sa place apres les autres (tri stable).
    .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
}

function distancesPourEnvoi(courses) {
  return courses
    .filter(c => String(c.km).trim() || (c.label_only && c.label.trim()))
    .map(c => {
      const out = {
        label: (c.label || '').trim().slice(0, 40),
        label_only: !!c.label_only,
        km: String(c.km || '').trim(),
        time: c.time || '',
        elevation: String(c.elevation || '').trim(),
      };
      if (c.id) out.id = c.id;
      return out;
    });
}

// Les 6 infos de validation que cet ecran peut completer : celles du worker
// (CHAMPS_EVENT_REQUIS), moins l email administratif qui vit dans le compte.
const REQUIS = REQUIRED_FIELDS.filter(f => f.id !== 'contact_admin');

// ── Selecteurs (rendus DANS la feuille : sur iOS, une Modal ne se presente
//    au-dessus d une autre que si elle en est l enfant) ─────────────────
function FeuilleBas({ visible, onClose, titre, children }) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity activeOpacity={1} onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' }}>
        <TouchableOpacity activeOpacity={1} onPress={() => {}} style={{ backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 16, paddingBottom: 36 }}>
          <Text style={{ color: C.text, fontSize: 16, fontFamily: 'Montserrat-SemiBold', textAlign: 'center', marginBottom: 12 }}>{titre}</Text>
          {children}
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

// Meme selecteur heures / minutes (pas de 5) que celui des distances de la
// creation. Rend « HH:MM », ou « » avec Effacer.
function PickerHeure({ visible, valeur, titre, onClose, onChoix }) {
  const [h, setH] = useState(-1);
  const [m, setM] = useState(-1);
  useEffect(() => {
    if (!visible) return;
    const r = String(valeur || '').match(/^(\d{1,2}):(\d{2})$/);
    setH(r ? parseInt(r[1], 10) : -1);
    setM(r ? parseInt(r[2], 10) : -1);
  }, [visible, valeur]);
  const pastille = (actif) => ({ paddingVertical: 10, alignItems: 'center', borderRadius: 8, backgroundColor: actif ? C.orga : 'transparent', marginBottom: 2 });
  const chiffre = (actif) => ({ color: actif ? '#fff' : C.text, fontFamily: 'Montserrat-SemiBold', fontSize: 16 });
  const valider = () => {
    if (h < 0 && m < 0) { onClose(); return; }
    const hh = String(h < 0 ? 9 : h).padStart(2, '0');
    const mm = String(m < 0 ? 0 : m).padStart(2, '0');
    onChoix(`${hh}:${mm}`);
  };
  return (
    <FeuilleBas visible={visible} onClose={onClose} titre={titre}>
      <View style={{ flexDirection: 'row', paddingHorizontal: 20, gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: 'Montserrat', color: C.textSoft, fontSize: 11, textAlign: 'center', marginBottom: 6 }}>Heures</Text>
          <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
            {Array.from({ length: 24 }).map((_, i) => (
              <TouchableOpacity key={i} onPress={() => setH(i)} style={pastille(h === i)}>
                <Text style={chiffre(h === i)}>{i}h</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: 'Montserrat', color: C.textSoft, fontSize: 11, textAlign: 'center', marginBottom: 6 }}>Minutes</Text>
          <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
            {Array.from({ length: 12 }).map((_, i) => {
              const min = i * 5;
              return (
                <TouchableOpacity key={min} onPress={() => setM(min)} style={pastille(m === min)}>
                  <Text style={chiffre(m === min)}>{String(min).padStart(2, '0')}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, marginHorizontal: 20 }}>
        <TouchableOpacity onPress={() => onChoix('')} style={{ flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: C.orgaClair, alignItems: 'center' }}>
          <Text style={{ color: C.orga, fontFamily: 'Montserrat-SemiBold' }}>Effacer</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={valider} style={{ flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: C.orga, alignItems: 'center' }}>
          <Text style={{ color: '#fff', fontFamily: 'Montserrat-SemiBold' }}>OK</Text>
        </TouchableOpacity>
      </View>
    </FeuilleBas>
  );
}

function PickerType({ visible, valeur, onClose, onChoix }) {
  return (
    <FeuilleBas visible={visible} onClose={onClose} titre="Type d'event">
      <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingHorizontal: 16 }}>
        {EVENT_TYPES.map((t) => {
          const actif = valeur === t;
          return (
            <TouchableOpacity
              key={t}
              onPress={() => onChoix(t)}
              style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, backgroundColor: actif ? C.orgaClair : 'transparent' }}
            >
              <Text style={{ flex: 1, fontFamily: 'Montserrat-Medium', fontSize: 16, color: actif ? C.orga : C.text }}>{displayEventType(t)}</Text>
              {actif ? <Text style={{ color: C.orga, fontFamily: 'Montserrat-SemiBold', fontSize: 18 }}>✓</Text> : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </FeuilleBas>
  );
}

// ── La feuille ──────────────────────────────────────────────────────────
// Montee par l appelant tant que `event` existe. Elle se ferme elle-meme
// (slide de sortie), puis previent l appelant via onClose : on ne demonte
// jamais une Modal iOS en cours de presentation.
// inline : le meme formulaire, deplie sous la ligne « Infos » de la carte
// (3 dec.) — ni feuille, ni entete, ni defilement propre. `fermeture` recoit
// la fonction qui ferme proprement (rend false si on reste), `defilement` est
// la liste qui le porte.
export function EditEventSheet({ event, organizerApiFetch, organizerSession, onClose, onSaved, inline = false, fermeture, defilement }) {
  const ev = useMemo(() => event || {}, [event]);
  const me = organizerSession?.profile;
  const lieu = decouperLieu(ev.location);

  const [ouvert, setOuvert] = useState(true);
  const [nom, setNom] = useState(ev.name || '');
  const [cp, setCp] = useState(lieu.cp);
  const [ville, setVille] = useState(lieu.ville);
  const [villes, setVilles] = useState([]);
  // Suggestions en tapant la ville (nom + code postal).
  const rechercheVille = useSuggestionsVille(API_URL);
  const [dateDebut, setDateDebut] = useState(ev.event_date || '');
  const [dateFin, setDateFin] = useState(ev.event_date_end && ev.event_date_end !== ev.event_date ? ev.event_date_end : '');
  const [heure, setHeure] = useState(heureHHMM(ev.start_time));
  const [type, setType] = useState(ev.event_type || '');
  const [participants, setParticipants] = useState(ev.estimated_participants != null ? String(ev.estimated_participants) : '');
  const [courses, setCourses] = useState(() => coursesDepuisEvent(ev));
  const [adresse, setAdresse] = useState(ev.address || '');
  const [site, setSite] = useState((ev.website || '').replace(/^https?:\/\//i, ''));
  const [tel, setTel] = useState(ev.phone || '');
  const [email, setEmail] = useState(ev.contact || '');
  const [description, setDescription] = useState(ev.message || '');
  const [cover, setCover] = useState(ev.cover_image || '');
  const [coverBusy, setCoverBusy] = useState(false);
  const [cropAsset, setCropAsset] = useState(null);

  // Une seule epreuve ouverte a la fois (par sa cle) ; toutes fermees a l ouverture.
  const [epOuverte, setEpOuverte] = useState(null);
  const [picker, setPicker] = useState(null); // 'type' | 'date' | 'heure' | { course: i }

  // Etat affiche en haut : '' | 'encours' | 'ok' | message d erreur.
  const [etat, setEtat] = useState('');
  // Derniere erreur d envoi, en ref SYNCHRONE : fermer() la lit juste apres
  // `await fileEnvoi.current`, avant que React ait re-rendu l etat.
  const erreurEnvoiRef = useRef('');
  // Erreur affichee sous la ligne Lieu (code postal incomplet).
  const [lieuErreur, setLieuErreur] = useState('');
  const aEnregistre = useRef(false);
  const fileEnvoi = useRef(Promise.resolve());
  // Derniere valeur envoyee, cle par cle : un champ quitte sans changement
  // n envoie rien, et un echec rend la cle a nouveau « a envoyer ».
  const sauve = useRef({
    name: ev.name || '',
    location: ev.location || '',
    estimated_participants: ev.estimated_participants ?? null,
    contact: ev.contact || '',
    phone: ev.phone || '',
    website: ev.website || '',
    message: ev.message || '',
    address: ev.address || '',
    distances: JSON.stringify(distancesPourEnvoi(coursesDepuisEvent(ev))),
  });

  const enregistrer = useCallback((patch) => {
    if (!ev.code) return fileEnvoi.current;
    const avant = {};
    Object.keys(patch).forEach((k) => {
      avant[k] = sauve.current[k];
      sauve.current[k] = k === 'distances' ? JSON.stringify(patch[k]) : patch[k];
    });
    setEtat('encours');
    fileEnvoi.current = fileEnvoi.current.then(async () => {
      try {
        const r = await organizerApiFetch(`/organizer/event/${ev.code}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || 'Enregistrement impossible');
        aEnregistre.current = true;
        erreurEnvoiRef.current = '';
        setEtat('ok');
      } catch (e) {
        Object.assign(sauve.current, avant);
        erreurEnvoiRef.current = e?.message || 'Enregistrement impossible';
        setEtat(erreurEnvoiRef.current);
      }
    });
    return fileEnvoi.current;
  }, [ev.code, organizerApiFetch]);

  // ── Validation de chaque champ texte (au blur, et a la fermeture) ──────
  const valider = {
    name: () => { const v = nom.trim(); if (v && v !== sauve.current.name) enregistrer({ name: v }); },
    location: () => {
      const v = ville.trim();
      if (!/^\d{5}$/.test(cp)) {
        // Avant : retour silencieux. L orga quittait le champ avec 4
        // chiffres et croyait son lieu enregistre.
        setLieuErreur(cp || v ? 'Code postal incomplet : 5 chiffres attendus.' : '');
        return;
      }
      setLieuErreur('');
      if (!v) return;
      const loc = `${v} (${cp})`;
      if (loc !== sauve.current.location) enregistrer({ location: loc });
    },
    estimated_participants: () => {
      const n = participants ? Number(participants) : null;
      if (n !== sauve.current.estimated_participants) enregistrer({ estimated_participants: n });
    },
    contact: () => { const v = email.trim(); if (v !== sauve.current.contact) enregistrer({ contact: v }); },
    phone: () => { const v = tel.trim(); if (v !== sauve.current.phone) enregistrer({ phone: v }); },
    website: () => { const v = normaliserUrl(site); if (v !== sauve.current.website) enregistrer({ website: v }); },
    message: () => { const v = description.trim(); if (v !== sauve.current.message) enregistrer({ message: v }); },
    address: () => { const v = adresse.trim(); if (v !== sauve.current.address) enregistrer({ address: v }); },
    distances: (liste = courses) => {
      const d = distancesPourEnvoi(liste);
      if (JSON.stringify(d) !== sauve.current.distances) enregistrer({ distances: d });
    },
  };

  const fermeeRef = useRef(false);
  const prevenirFermeture = useCallback(() => {
    if (fermeeRef.current) return;
    fermeeRef.current = true;
    onClose?.();
    // Une feuille fermee d un geste (glisser vers le bas) peut laisser un
    // envoi en vol : on rafraichit la liste une fois la file videe.
    fileEnvoi.current.then(() => { if (aEnregistre.current) onSaved?.(); });
  }, [onClose, onSaved]);

  const sortir = () => {
    if (inline) { prevenirFermeture(); return; }
    setOuvert(false);
    // iOS previent par onDismiss, une fois la feuille sortie de l ecran.
    // Ailleurs (et si onDismiss ne venait pas), on attend la fin du slide.
    setTimeout(prevenirFermeture, Platform.OS === 'ios' ? 700 : 300);
  };

  // Rend false quand on reste dans le formulaire (un echec a lire).
  const fermer = async () => {
    // Le champ en cours de saisie n a pas encore ete quitte : on l envoie.
    Object.values(valider).forEach(f => f());
    Keyboard.dismiss();
    await fileEnvoi.current;
    // Un envoi a echoue : fermer maintenant jetterait la saisie sans un mot
    // (l etat d erreur du bandeau disparait avec la feuille).
    const e = erreurEnvoiRef.current;
    if (e) {
      return new Promise((repondre) => {
        Alert.alert(
          'Des infos ne sont pas enregistrées',
          e,
          [
            { text: 'Réessayer', onPress: () => { Object.values(valider).forEach(f => f()); repondre(false); } },
            { text: 'Quitter sans enregistrer', style: 'destructive', onPress: () => { sortir(); repondre(true); } },
          ],
          { cancelable: true, onDismiss: () => repondre(false) },
        );
      });
    }
    sortir();
    return true;
  };
  if (fermeture) fermeture.current = fermer;

  // La carte peut se replier sans passer par « Terminer » : le champ en cours
  // part quand meme, et un echec se dit.
  const dernierValider = useRef(valider);
  dernierValider.current = valider;
  const aLaSortie = useRef(onSaved);
  aLaSortie.current = onSaved;
  useEffect(() => () => {
    if (!inline || fermeeRef.current) return;
    Object.values(dernierValider.current).forEach(f => f());
    fileEnvoi.current.then(() => {
      if (erreurEnvoiRef.current) Alert.alert('Des infos ne sont pas enregistrées', erreurEnvoiRef.current);
      if (aEnregistre.current) aLaSortie.current?.();
    });
  }, []);

  // ── Code postal -> communes via /villes ───────────────────────────────
  useEffect(() => {
    if (!/^\d{5}$/.test(cp)) { setVilles([]); return undefined; }
    let annule = false;
    const ctl = new AbortController();
    const minuterie = setTimeout(() => ctl.abort(), 3000);
    fetch(`${API_URL}/villes?cp=${cp}&v=2`, { signal: ctl.signal })
      .then(r => (r.ok ? r.json() : { villes: [] }))
      .then((d) => {
        if (annule) return;
        const noms = (d?.villes || []).map(c => c.nom).sort((a, b) => a.localeCompare(b));
        setVilles(noms);
        if (noms.length === 1 && noms[0] !== ville) {
          setVille(noms[0]);
          const loc = `${noms[0]} (${cp})`;
          if (loc !== sauve.current.location) enregistrer({ location: loc });
        }
      })
      .catch(() => { if (!annule) setVilles([]); })
      .finally(() => clearTimeout(minuterie));
    return () => { annule = true; ctl.abort(); clearTimeout(minuterie); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cp]);

  // ── Android : amener le champ actif au-dessus du clavier ──────────────
  const defilementRef = useRef(null);
  const [clavierOuvert, setClavierOuvert] = useState(false);
  const montrerChampActif = () => {
    if (Platform.OS !== 'android') return;
    setTimeout(() => {
      try {
        const champ = TextInput.State.currentlyFocusedInput();
        const zone = (inline ? defilement : defilementRef)?.current;
        if (!champ || !zone || typeof champ.measureLayout !== 'function') return;
        const contenu = typeof zone.getInnerViewRef === 'function' ? zone.getInnerViewRef() : zone;
        champ.measureLayout(contenu, (_x, y) => {
          // Dans la liste, l entete de l app recouvre le haut.
          zone.scrollTo({ y: Math.max(0, y - (inline ? 180 : 120)), animated: true });
        }, () => {});
      } catch {}
    }, 120);
  };
  useEffect(() => {
    const ouvre = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const ferme = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const a = Keyboard.addListener(ouvre, () => { setClavierOuvert(true); montrerChampActif(); });
    const b = Keyboard.addListener(ferme, () => setClavierOuvert(false));
    return () => { a.remove(); b.remove(); };
  }, []);

  // ── Les 6 infos de validation, lues sur la saisie en cours ─────────────
  const evVirtuel = useMemo(() => ({
    ...ev,
    event_date: dateDebut,
    estimated_participants: participants ? Number(participants) : null,
    distances: distancesPourEnvoi(courses),
    message: description,
    cover_image: cover,
    contact: email, phone: tel, website: site,
  }), [ev, dateDebut, participants, courses, description, cover, email, tel, site]);
  const manquants = useMemo(
    () => new Set(REQUIS.filter(f => !f.check(evVirtuel, me)).map(f => f.id)),
    [evVirtuel, me],
  );
  const nbRequis = REQUIS.length;
  const nbManquants = manquants.size;
  const contactManque = manquants.has('contact_public');

  // ── Couverture : meme parcours que l ancienne feuille (galerie, cadrage
  //    2:1 dans CropImageModal, PUT /organizer/cover/:code) ──────────────
  const choisirCover = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Accès aux photos refusé', 'Activez l\'accès à vos photos dans les réglages.', [{ text: 'Plus tard', style: 'cancel' }, { text: 'Ouvrir les réglages', onPress: () => Linking.openSettings() }]);
        return;
      }
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.9,
      });
      if (r.canceled || !r.assets?.[0]?.uri) return;
      setCropAsset(r.assets[0]);
    } catch (e) {
      Alert.alert('Erreur', e.message || 'Impossible de sélectionner l\'image');
    }
  };
  const envoyerCover = async (cropped) => {
    setCropAsset(null);
    if (!ev.code || !cropped?.uri) return;
    setCoverBusy(true);
    setEtat('encours');
    // Meme file que les champs : la couverture ne double pas un PUT en cours.
    fileEnvoi.current = fileEnvoi.current.then(async () => {
      try {
        const res = await fetch(cropped.uri);
        const blob = await res.blob();
        const up = await organizerApiFetch(`/organizer/cover/${ev.code}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'image/jpeg' },
          body: blob,
        });
        const data = await up.json().catch(() => ({}));
        if (!up.ok) throw new Error(data.error || 'Envoi impossible');
        setCover(data.cover_image || cover);
        aEnregistre.current = true;
        erreurEnvoiRef.current = '';
        setEtat('ok');
      } catch (e) {
        erreurEnvoiRef.current = e?.message || 'Envoi impossible';
        setEtat(erreurEnvoiRef.current);
      } finally {
        setCoverBusy(false);
      }
    });
  };

  // ── Epreuves ──────────────────────────────────────────────────────────
  const majCourse = (i, champ, valeur) =>
    setCourses(l => l.map((c, idx) => (idx === i ? { ...c, ...(typeof champ === 'object' ? champ : { [champ]: valeur }) } : c)));
  const retirerCourse = (i) => {
    const c = courses[i];
    const faire = () => {
      const suivantes = courses.filter((_, idx) => idx !== i);
      setCourses(suivantes);
      valider.distances(suivantes);
    };
    // Ligne encore vide (epreuve tout juste ajoutee) : rien a perdre.
    const vide = c && !String(c.km || '').trim() && !String(c.label || '').trim()
      && !c.time && !String(c.elevation || '').trim();
    if (vide) { faire(); return; }
    // Cette feuille ne sait pas si des photos sont deja rattachees a
    // l epreuve (l info n arrive pas ici) : on confirme donc toujours.
    // Supprimer une epreuve detache ses photos (race_distance_id orphelin).
    const titre = String(c?.label || '').trim()
      || (String(c?.km || '').trim() ? `${String(c.km).trim()} km` : 'cette épreuve');
    Alert.alert(
      `Retirer ${titre} ?`,
      "Les photos déjà rattachées à cette épreuve resteront dans l'event, sans course associée.",
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Retirer', style: 'destructive', onPress: faire },
      ],
    );
  };
  // Apple Plans sur iOS, l appli de cartes par defaut sur Android : aucun
  // module natif (react-native-maps n est pas dans le binaire), donc OTA-safe.
  const ouvrirCarte = () => {
    const a = adresse.trim();
    // L adresse contient souvent deja le code postal (« 65 rue X 27400
    // Acquigny ») : on ne le double pas.
    const q = encodeURIComponent(/\d{5}/.test(a) ? a : `${a} ${cp} ${ville}`.trim());
    const url = Platform.OS === 'ios' ? `http://maps.apple.com/?q=${q}` : `geo:0,0?q=${q}`;
    Linking.openURL(url).catch(() => {});
  };
  // Le type appartient a l epreuve (1er dec.). On le lit dans son libelle :
  // « Trail » -> trail ; tout autre libelle -> « Autre », avec ce libelle
  // comme type saisi a la main.
  // « Autre » = un type saisi a la main (« Canicross »), suivi de la distance
  // comme les autres. Une ancienne epreuve a nom seul (label_only) garde son
  // affichage tant qu on ne change pas son type.
  const typeDe = (c) => {
    if (c.autre || c.label_only) return 'autre';
    const l = String(c.label || '').trim().toLowerCase();
    if (!l) return '';
    return EVENT_TYPES.find(t => t === l || displayEventType(t).toLowerCase() === l) || 'autre';
  };
  const changerType = (i, t) => {
    const patch = t === 'autre' ? { label: '', label_only: false, autre: true } : { label: displayEventType(t), label_only: false, autre: false };
    const suivantes = courses.map((c, idx) => (idx === i ? { ...c, ...patch } : c));
    setCourses(suivantes);
    valider.distances(suivantes);
    // Le type de l event suit celui de la premiere epreuve : il donne sa
    // couleur a la carte et sert aux filtres de la liste publique.
    if (i === 0 && t !== type) { setType(t); enregistrer({ event_type: t }); }
  };
  const ajouterCourse = () => {
    const k = nouvelleCle();
    // Nouvelle epreuve sans type : la couleur de la carte veut dire « type
    // choisi », elle ne doit pas etre posee d office.
    setCourses(l => [...l, { _k: k, label: '', label_only: false, km: '', time: '', elevation: '' }]);
    setEpOuverte(k);
  };

  const etatTexte = etat === 'encours' ? 'Enregistrement…' : etat === 'ok' ? 'Enregistré' : etat;
  const etatErreur = !!etat && etat !== 'encours' && etat !== 'ok';
  // Bas de casse, comme le site (« Mer. 11 novembre 2026 ») : les capitales
  // de formatDateForForm conviennent aux cartes, pas a un champ.
  const dateAffichee = (() => {
    if (!dateDebut) return '';
    const t = formatDateForForm(dateDebut, dateFin || null).toLowerCase();
    return t.charAt(0).toUpperCase() + t.slice(1);
  })();
  const courseHeure = picker && typeof picker === 'object' ? picker.course : null;

  const formulaire = (
    <View style={inline ? null : feuilleStyle}>
          {inline ? null : <TitreFeuille>L'event</TitreFeuille>}
          <CaseTexte
            libelle="Nom"
            value={nom}
            onChangeText={setNom}
            onBlur={valider.name}
            placeholder="Trail des Vosges"
            autoCapitalize="sentences"
            returnKeyType="done"
          />
          <CaseBouton
            libelle="Date"
            valeur={dateAffichee}
            placeholder="À venir"
            icone="calendrier"
            erreur={manquants.has('event_date') ? 'À renseigner pour la validation' : ''}
            onPress={() => { Keyboard.dismiss(); setPicker('date'); }}
          />
          <CaseBouton libelle="Heure de début" valeur={heure ? String(heure).replace(':', 'h') : heure} placeholder="Facultatif" onPress={() => { Keyboard.dismiss(); setPicker('heure'); }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <CaseTexte
              libelle="Code postal"
              value={cp}
              onChangeText={(v) => setCp(v.replace(/\D/g, '').slice(0, 5))}
              onBlur={valider.location}
              keyboardType="number-pad"
              maxLength={5}
              placeholder="27400"
              style={{ width: 118 }}
            />
            <CaseTexte
              libelle="Ville"
              value={ville}
              onChangeText={(v) => { setVille(v); rechercheVille.chercher(v); }}
              // Sans correction automatique : iOS remplaçait « Louviers » choisi par « Loïc ».
              autoCorrect={false}
              spellCheck={false}
              onBlur={valider.location}
              placeholder="Louviers"
              autoCapitalize="words"
              style={{ flex: 1 }}
            />
          </View>
          {lieuErreur ? <AideFeuille erreur>{lieuErreur}</AideFeuille> : null}
          {/* Les communes ne s affichent que s il faut choisir : une ville deja
              valide (Louviers pour 27400) n affiche plus les 30 communes. */}
          <PastillesVilles
            items={rechercheVille.resultats}
            onChoisir={(it) => {
              rechercheVille.vider();
              setCp(it.cp);
              setVille(it.nom);
              const loc = `${it.nom} (${it.cp})`;
              if (loc !== sauve.current.location) enregistrer({ location: loc });
            }}
          />
          {!rechercheVille.resultats.length && villes.length > 1 && !villes.includes(ville) ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 8 }}>
              {villes.map((v) => (
                <TouchableOpacity
                  key={v}
                  onPress={() => {
                    setVille(v);
                    const loc = `${v} (${cp})`;
                    if (loc !== sauve.current.location) enregistrer({ location: loc });
                  }}
                  style={{ height: 34, justifyContent: 'center', paddingHorizontal: 13, borderRadius: 999, backgroundColor: inline ? '#F2F1F4' : '#F3EEFF' }}
                >
                  <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 12.5, color: V.texte }}>{v}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}
          <CaseTexte
            libelle="Participants (environ)"
            value={participants}
            onChangeText={(v) => setParticipants(v.replace(/\D/g, '').slice(0, 6))}
            onBlur={valider.estimated_participants}
            keyboardType="number-pad"
            placeholder="500"
            erreur={manquants.has('estimated_participants') ? 'À renseigner pour la validation' : ''}
          />
          <CaseTexte
            libelle="Adresse précise"
            value={adresse}
            onChangeText={setAdresse}
            onBlur={valider.address}
            placeholder="Facultatif"
            autoCapitalize="sentences"
            aide={(
              <>
                Elle place la carte sur la page de l'event.
                {adresse.trim() ? (
                  <Text onPress={ouvrirCarte} accessibilityRole="link" style={{ fontFamily: 'Montserrat-SemiBold', color: V.texte, textDecorationLine: 'underline' }}>{'  Voir sur la carte ↗'}</Text>
                ) : null}
              </>
            )}
          />
          <CaseCouverture uri={cover} enCours={coverBusy} onPress={choisirCover} bordure={manquants.has('cover_image') ? V.bordManque : 'transparent'} />
          {manquants.has('cover_image') ? <AideFeuille erreur>La photo de couverture est demandée pour la validation.</AideFeuille> : null}

          <TitreFeuille>Épreuves</TitreFeuille>
          <AideFeuille>Commencez par l'épreuve reine : elle donne sa couleur à l'event.</AideFeuille>
          {manquants.has('distances') ? <AideFeuille erreur>Ajoutez au moins une épreuve avec sa distance.</AideFeuille> : null}
          {courses.map((c, i) => (
            <EpreuveLigne
              key={c._k}
              premiere={i === 0}
              numero={i + 1}
              ouverte={epOuverte === c._k}
              onToggle={() => { Keyboard.dismiss(); setEpOuverte(o => (o === c._k ? null : c._k)); }}
              titre={raceTitle(c)}
              detail={[c.time ? `Départ ${String(c.time).replace(':', 'h')}` : '', c.elevation ? `${c.elevation} m D+` : ''].filter(Boolean).join(' · ')}
              couleur={typeDe(c) ? colorForType(typeDe(c)) : null}
              types={EVENT_TYPES}
              type={typeDe(c)}
              libelleType={displayEventType}
              couleurType={colorForType}
              onType={(t) => changerType(i, t)}
              nom={typeDe(c) === 'autre' ? c.label : ''}
              onNom={(v) => majCourse(i, { label: v.slice(0, 40), autre: true })}
              km={c.km}
              onKm={(v) => majCourse(i, 'km', v.replace(',', '.').replace(/[^\d.]/g, ''))}
              time={c.time}
              onHeure={() => { Keyboard.dismiss(); setPicker({ course: i }); }}
              elevation={c.elevation}
              onElevation={(v) => majCourse(i, 'elevation', v.replace(/\D/g, '').slice(0, 5))}
              onRetirer={() => retirerCourse(i)}
              onBlur={() => valider.distances()}
            />
          ))}
          {courses.length === 0 ? (
            <TouchableOpacity onPress={ajouterCourse} accessibilityRole="button" activeOpacity={0.85} style={{ backgroundColor: C.primary, borderRadius: 14, paddingVertical: 18, alignItems: 'center' }}>
              <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 15, color: '#fff' }}>+ Ajouter ma première épreuve</Text>
            </TouchableOpacity>
          ) : (
          <TouchableOpacity onPress={ajouterCourse} hitSlop={6} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 12, paddingHorizontal: inline ? 0 : 4 }}>
            <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 14, color: inline ? V.texte : C.primary }}>+ Ajouter une épreuve</Text>
          </TouchableOpacity>
          )}

          <TitreFeuille>Contact public</TitreFeuille>
          <AideFeuille erreur={contactManque}>
            {contactManque ? "Renseignez au moins un des trois : les coureurs le voient sur la page de l'event." : "Visible par les coureurs sur la page de l'event. Un seul suffit. L'email de votre compte n'est jamais affiché."}
          </AideFeuille>
          <CaseTexte
            libelle="Email"
            value={email}
            onChangeText={setEmail}
            onBlur={valider.contact}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="contact@monevent.fr"
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <CaseTexte libelle="Téléphone" value={tel} onChangeText={setTel} onBlur={valider.phone} keyboardType="phone-pad" placeholder="Facultatif" style={{ flex: 1 }} />
            <CaseTexte libelle="Site web" value={site} onChangeText={setSite} onBlur={valider.website} keyboardType="url" autoCapitalize="none" autoCorrect={false} placeholder="Facultatif" style={{ flex: 1 }} />
          </View>
          </View>
  );

  const selecteurs = (
    <>
      <PickerType
        visible={picker === 'type'}
        valeur={type}
        onClose={() => setPicker(null)}
        onChoix={(t) => {
          setPicker(null);
          if (t !== type) { setType(t); enregistrer({ event_type: t }); }
        }}
      />
      <PickerHeure
        visible={picker === 'heure'}
        titre="Heure de départ"
        valeur={heure}
        onClose={() => setPicker(null)}
        onChoix={(v) => {
          setPicker(null);
          if (v !== heure) { setHeure(v); enregistrer({ start_time: v }); }
        }}
      />
      <PickerHeure
        visible={courseHeure !== null}
        titre="Départ de l'épreuve"
        valeur={courseHeure !== null ? courses[courseHeure]?.time : ''}
        onClose={() => setPicker(null)}
        onChoix={(v) => {
          const i = courseHeure;
          setPicker(null);
          const suivantes = courses.map((c, idx) => (idx === i ? { ...c, time: v } : c));
          setCourses(suivantes);
          valider.distances(suivantes);
        }}
      />
      {/* « Date à venir » rend (null, null) : on efface les deux dates. */}
      <CalendarRangeModal
        visible={picker === 'date'}
        onClose={() => setPicker(null)}
        initialStart={dateLocale(dateDebut)}
        initialEnd={dateLocale(dateFin)}
        minDate={null}
        allowTbd
        onConfirm={(debut, fin) => {
          const d = isoJourLocal(debut);
          const f = isoJourLocal(fin);
          setDateDebut(d);
          setDateFin(f && f !== d ? f : '');
          enregistrer({ event_date: d, event_date_end: f && f !== d ? f : '' });
        }}
      />
      <CropImageModal
        visible={!!cropAsset}
        asset={cropAsset}
        onCancel={() => setCropAsset(null)}
        onConfirm={envoyerCover}
      />
    </>
  );

  if (inline) {
    return (
      <View onTouchEnd={() => { if (clavierOuvert) montrerChampActif(); }}>
        <DansLaCarte.Provider value>{formulaire}</DansLaCarte.Provider>
        <View style={{ height: 1, backgroundColor: V.filet, marginTop: 10 }} />
        <TouchableOpacity onPress={fermer} activeOpacity={0.85} accessibilityRole="button" style={{ height: 50, marginTop: 12, borderRadius: 12, backgroundColor: T.couleur.orga.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 15, color: '#fff' }}>Terminer</Text>
        </TouchableOpacity>
        <Text accessibilityLiveRegion="polite" style={{ fontFamily: etatErreur ? 'Montserrat-SemiBold' : 'Montserrat', fontSize: 12, color: etatErreur ? T.couleur.erreur : T.couleur.texteDoux, textAlign: 'center', marginTop: 8 }}>
          {etatTexte || "Chaque changement s'enregistre automatiquement."}
        </Text>
        {selecteurs}
      </View>
    );
  }

  return (
    <Modal
      visible={ouvert}
      animationType="slide"
      presentationStyle="formSheet"
      onRequestClose={fermer}
      onDismiss={prevenirFermeture}
    >
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#fff' }} behavior={Platform.OS === 'ios' ? undefined : 'height'}>
        {/* Design B (1er dec.), le meme que « Lancer mon event » : l entete
            est la carte de l event, dessous une feuille blanche ou tout se
            remplit dans des cases lavande. Chaque champ s enregistre en le
            quittant ; l etat s affiche en haut a droite de la carte. */}
        <ScrollView
          ref={defilementRef}
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
          // Passage d un champ a l autre clavier deja ouvert : pas de nouvel
          // evenement clavier, on recale au toucher.
          onTouchEnd={() => { if (clavierOuvert) montrerChampActif(); }}
        >
          <CarteEntete
            haut={MARGE_HAUT_FEUILLE}
            nom={nom.trim() || ev.name}
            date={dateAffichee ? dateAffichee.toUpperCase() : 'DATE À VENIR'}
            ville={ville.trim() ? `${ville.trim()}${/^\d{5}$/.test(cp) ? ` (${cp.slice(0, 2)})` : ''}` : ''}
            typeLibelle={type ? displayEventType(type) : ''}
            types={[...new Set([type, ...courses.map(typeDe)].filter(t => t && t !== 'autre').map(t => displayEventType(t)))]}
            teinte={type ? colorForType(type) : null}
            cover={cover || null}
            onFermer={fermer}
            note={etatTexte}
            noteErreur={etatErreur}
            faits={ev.is_draft === true ? Array.from({ length: nbRequis }, (_, i) => i < nbRequis - nbManquants) : null}
            etatTexte={ev.is_draft === true
              ? (nbManquants === 0 ? 'Prêt à envoyer en validation' : `Brouillon · ${nbRequis - nbManquants} sur ${nbRequis} pour la validation`)
              : ''}
          />

          {formulaire}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Selecteurs : enfants de la feuille pour se presenter au-dessus. */}
      {selecteurs}
    </Modal>
  );
}

export default EditEventSheet;
