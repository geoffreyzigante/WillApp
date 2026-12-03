// Dashboard organisateur : header avec avatar + toggle orga/photo,
// liste des events (EventCard + badge statut + actions Modifier/Photos/
// Supprimer), bouton + Creer un evenement en bas.
//
// Status workflow worker :
//   pending -> en cours de validation admin
//   validated -> admin a valide, en attente decision billing
//   pending_payment -> admin a fixe un montant, en attente reglement orga
//   free -> active en mode gratuit, en ligne
//   paid -> regle, en ligne
//   rejected -> refuse par admin

import { lh } from '../constants/typo';
import React, { useState, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, Alert, Linking, AppState, KeyboardAvoidingView, Platform, LayoutAnimation, Dimensions } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { CtaWill, CtaWill2 } from '../components/CtaWill';
import { OrganizerEventDetailScreen } from './OrganizerEventDetailScreen';
import { isUpcoming, formatDateLong, cityLabel, displayEventType, typesDeLEvent } from '../utils/format';
import { TypesLigne } from '../components/PillsTypes';
import { T } from '../constants/tokens';
import { RefreshableScrollView } from '../components/loaders';
import { C, colorForType, couleurEvent } from '../constants/colors';
import { s } from '../constants/styles';


// Ordre de la liste, sans onglets : les a venir (le plus proche en tete), puis
// les passes (le plus recent en tete), puis les events sans date. Meme regle
// que /public-events.
const cleDate = (e) => e.event_date_end || e.event_date || '';
const groupe = (e) => {
  const d = cleDate(e);
  if (!d) return 2;
  return isUpcoming(e.event_date, e.event_date_end) ? 0 : 1;
};
const comparerEvents = (a, b) => {
  const ga = groupe(a); const gb = groupe(b);
  if (ga !== gb) return ga - gb;
  if (ga === 0) return (a.event_date || '').localeCompare(b.event_date || '');
  if (ga === 1) return cleDate(b).localeCompare(cleDate(a));
  return String(a.name || '').localeCompare(String(b.name || ''));
};

// Decompte : memes trois etats que la hero de la fiche event (J-X, GO !,
// rien apres l event).
const decompte = (e) => {
  if (!e.event_date) return null;
  const start = new Date(e.event_date);
  if (isNaN(start.getTime())) return null;
  start.setHours(0, 0, 0, 0);
  const end = e.event_date_end ? new Date(e.event_date_end) : new Date(e.event_date);
  if (isNaN(end.getTime())) end.setTime(start.getTime());
  end.setHours(0, 0, 0, 0);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  if (t < start) return `J-${Math.round((start - t) / 86400000)}`;
  if (t <= end) return 'GO !';
  return null;
};

// Barre de progression : 4 segments (cree, valide, en ligne, photos).
// Barre d avancement en blanc sur la couleur de l event (bloc teinte).
function Segments({ n }) {
  return (
    // Barre continue : une piste, un remplissage (un quart par etape).
    <View style={{ height: 4, borderRadius: 2, marginBottom: 14, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' }}>
      <View style={{ width: `${Math.min(n, 4) * 25}%`, height: 4, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
    </View>
  );
}

export function OrganizerDashboardScreen({ session, organizerApiFetch, onLogout, onCreateEvent, onOpenProfile, onOpenEventPhotos, onOpenEventDetail, onOpenOrgRole, refreshKey = 0, headerH = 0 }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(null);
  const [checkoutOuvert, setCheckoutOuvert] = useState(false);
  // Carte depliee (code de l event) : un tap deplie la fiche DANS la carte,
  // comme sur le site, au lieu d ouvrir une feuille. Une seule a la fois.
  const [depliee, setDepliee] = useState(null);
  // « Modifier » et « Mettre en ligne » du bandeau : ils deplient la carte et
  // ouvrent la section voulue, sous les yeux (3 dec.).
  const [demande, setDemande] = useState(null);
  const liste = useRef(null);
  const ouvrirSection = (code, section) => {
    if (depliee !== code) LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity'));
    setDepliee(code);
    setDemande(d => ({ code, section, n: (d?.n || 0) + 1 }));
  };
  const amener = (vue) => {
    const zone = liste.current;
    if (!vue || !zone || typeof vue.measureLayout !== 'function') return;
    const contenu = typeof zone.getInnerViewRef === 'function' ? zone.getInnerViewRef() : zone;
    // La ligne qui porte la section reste visible sous l entete de l app.
    const defiler = () => vue.measureLayout(contenu, (_x, y) => zone.scrollTo({ y: Math.max(0, y - headerH - 72), animated: true }), () => {});
    // Deja entiere a l ecran : la liste ne bouge pas.
    vue.measureInWindow((_x, haut, _l, hauteur) => {
      if (haut >= headerH && haut + hauteur <= Dimensions.get('window').height - 24) return;
      defiler();
    });
  };
  // Echec de rechargement : on GARDE l ancienne liste et on le dit. Avant,
  // un 5xx faisait passer `data` (objet erreur) dans le tri -> liste videe.
  const [loadError, setLoadError] = useState(false);

  const reload = async () => {
    // Spinner plein ecran au PREMIER chargement seulement : le pull-to-
    // refresh et les retours de fiche ne doivent pas remplacer la liste par
    // un spinner (remontee en haut + flash).
    setLoading(events.length === 0);
    try {
      const r = await organizerApiFetch(`/organizer/my-events`);
      if (!r.ok) { setLoadError(true); return; }
      const data = await r.json();
      if (!Array.isArray(data)) { setLoadError(true); return; }
      setEvents([...data].sort(comparerEvents));
      setLoadError(false);
    } catch { setLoadError(true); } finally { setLoading(false); }
  };

  useEffect(() => { reload(); }, [refreshKey]);

  // Retour de Stripe Checkout : l event n est actif qu une fois le webhook
  // passe. On recharge donc la liste au retour au premier plan, l etat reel
  // renvoye par le worker fait foi (aucune promesse cote app).
  useEffect(() => {
    if (!checkoutOuvert) return undefined;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') { setCheckoutOuvert(false); reload(); }
    });
    return () => sub?.remove?.();
  }, [checkoutOuvert]);

  // POST /organizer/pay-event/:code ne debite RIEN et n active RIEN : il cree
  // une Stripe Checkout Session et renvoie { checkout_url }. C est le webhook
  // Stripe qui bascule event.active apres reglement reel. On ouvre donc
  // l URL et on n annonce aucun succes a ce stade.
  //
  // estimated_photos : le web calcule coureurs x (postes + photographes
  // externes). L app mobile n a que estimated_participants — aucun champ
  // "postes" ni "photographes externes" n existe sur cet ecran. On envoie
  // donc coureurs x 1 poste, qui est exactement le reglage par defaut du
  // modal web (postes=1, externes=0). Sans nombre de coureurs on ne devine
  // pas : un corps vide ferait tomber le worker sur tierForPhotos(0), soit
  // le plancher 39 EUR, un montant faux sur une vraie carte.
  const lancerCheckout = async (e, estimatedPhotos) => {
    setPaying(e.code);
    try {
      const r = await organizerApiFetch(`/organizer/pay-event/${e.code}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estimated_photos: estimatedPhotos, photos_payantes: false }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        Alert.alert('Erreur', data.error || "Activation impossible pour l'instant");
        return;
      }
      if (data.checkout_url) {
        setCheckoutOuvert(true);
        try {
          await Linking.openURL(data.checkout_url);
        } catch (err) {
          setCheckoutOuvert(false);
          Alert.alert('Erreur', "La page de paiement n'a pas pu s'ouvrir. Réessayez, ou activez votre event depuis will-app.com/orga.");
        }
        return;
      }
      // Pas de checkout_url : le worker est en mode legacy (dev sans cle
      // Stripe). On ne promet rien, on recharge et le statut renvoye fait foi.
      reload();
    } catch (err) {
      Alert.alert('Erreur', err?.message || 'Erreur réseau');
    } finally { setPaying(null); }
  };

  const paiementDe = (e) => {
    const n = Number(e?.estimated_participants);
    const coureurs = Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
    return { coureurs, enCours: paying === e.code, onContinuer: () => lancerCheckout(e, coureurs) };
  };

  // Etat affiche sous la card : phrase de statut, nombre de segments, couleur,
  // detail eventuel. Un event en ligne dont la date est passee est « Terminé ».
  const etatEvent = (e) => {
    const st = e.status;
    const passe = !!cleDate(e) && !isUpcoming(e.event_date, e.event_date_end);
    // Un brouillon remonte aussi en status « pending » : il n est relu par
    // personne tant qu il n est pas soumis (audit du 25/11).
    if (e.is_draft === true) return { label: 'Brouillon · à compléter', n: 1, couleur: T.couleur.attente.texte, detail: 'Complétez-le et envoyez-le : il sera validé ensuite.' };
    if (st === 'pending') return { label: 'En validation', n: 1, couleur: T.couleur.attente.texte, detail: "L'équipe Will revient vers vous sous 24 h." };
    if (st === 'validated') return { label: "En cours d'activation", n: 2, couleur: C.orga };
    if (st === 'pending_payment') return { label: 'À régler', n: 2, couleur: C.orga };
    if (st === 'rejected') return { label: 'Demande non retenue', n: 1, couleur: T.couleur.erreur, erreur: true, detail: e.rejected_motif || '' };
    if (st === 'free' || st === 'paid') {
      if (passe) return { label: 'Terminé', n: 4, couleur: C.orga, passe: true };
      const cd = decompte(e);
      return { label: st === 'free' ? 'En ligne · gratuit' : 'En ligne', n: 3, couleur: C.orga, detail: cd === 'GO !' ? '' : 'Les photos arrivent le jour J', enCours: cd === 'GO !' };
    }
    return { label: 'En cours', n: 1, couleur: C.orga };
  };

  return (
    // Clavier : les champs vivent maintenant dans la liste. iOS ajoute son
    // inset natif ; Android passe par le KeyboardAvoidingView (cf CLAUDE.md).
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? undefined : 'height'}>
    <RefreshableScrollView ref={liste} onRefresh={reload} style={s.scroll} contentContainerStyle={{ paddingTop: headerH, paddingBottom: 100 }} showsVerticalScrollIndicator={false} topOffset={headerH} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
      {/* Un seul menu par ecran : l entete Will (logo, prenom, burger) est
          deja pose au-dessus par App.js. La barre avatar + bascule
          orga/photo faisait doublon — l avatar ouvrait le compte que le
          burger ouvre deja, et le changement d espace vit maintenant dans
          "Autres espaces" du menu. Il ne reste que le titre. */}
      <View style={{ height: 14 }} />

      {loadError && !loading ? (
        <Text style={{ fontFamily: 'Montserrat', color: T.couleur.erreur, fontSize: 13, textAlign: 'center', marginBottom: 12, paddingHorizontal: 24 }}>
          Impossible de rafraîchir la liste. Tirez vers le bas pour réessayer.
        </Text>
      ) : null}

      {loading ? (
        <ActivityIndicator color={C.orga} style={{ marginVertical: 24 }} />
      ) : events.length === 0 && !loadError ? (
        <View style={{ paddingVertical: 36, paddingHorizontal: 24, alignItems: 'center' }}>
          <Text style={{ color: '#1a0a3e', fontSize: 16, fontFamily: 'Montserrat-SemiBold', marginBottom: 6 }}>
            Aucun event pour l'instant
          </Text>
          <Text style={{ fontFamily: 'Montserrat', color: 'rgba(26,10,62,0.5)', fontSize: 14, textAlign: 'center', lineHeight: 20 }}>
            Créez votre premier event pour que Will envoie leurs photos à vos participants.
          </Text>
        </View>
      ) : (
        events.map((e, i) => {
          const etat = etatEvent(e);
          const cd = decompte(e);
          const photosEnPremier = !!etat.passe || !!etat.enCours;
          return (
            /* Un event = un bloc a la couleur de l event : photo sur toute la
               hauteur (moitie droite, fondu vers la couleur), nom, avancement,
               statut en mots. Actions alignees sur une meme ligne :
               Modifier (N2) a gauche, Photos / Mettre en ligne (N1) a droite. */
            <View key={e.code || i} style={{ marginBottom: 16, borderRadius: 18, overflow: 'hidden', backgroundColor: '#fff' }}>
              {/* Bloc colore : la photo et le fondu ne couvrent que lui, pas
                  la fiche depliee dessous. */}
              <View style={{ backgroundColor: couleurEvent(e) }}>
              {e.cover_image ? (
                <>
                  <ExpoImage
                    source={{ uri: e.cover_image }}
                    style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', right: 0 }}
                    contentFit="cover"
                    transition={200}
                    cachePolicy="memory-disk"
                  />
                  <LinearGradient
                    colors={[couleurEvent(e), couleurEvent(e) + '1A']}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    locations={[0.5, 1]}
                    style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
                    pointerEvents="none"
                  />
                </>
              ) : null}
              <TouchableOpacity activeOpacity={0.9} onPress={() => { LayoutAnimation.configureNext(LayoutAnimation.create(220, 'easeInEaseOut', 'opacity')); setDemande(null); setDepliee(c => (c === e.code ? null : e.code)); }} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} accessibilityRole="button" accessibilityState={{ expanded: depliee === e.code }} />

              <View pointerEvents="box-none" style={{ padding: 16 }}>
                <View pointerEvents="none">
                  <Text style={[s.eventDate, { letterSpacing: 1.1, opacity: 1 }]}>{formatDateLong(e.event_date, e.event_date_end)}</Text>
                  <Text style={[s.eventName, { fontSize: 26, lineHeight: lh(26, 28), marginBottom: 4 }]} numberOfLines={2} ellipsizeMode="tail">{e.name}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={[s.eventLocation, { marginTop: 0, color: '#fff', flexShrink: 0, maxWidth: '70%' }]} numberOfLines={1}>{cityLabel(e.location)}</Text>
                    <TypesLigne types={typesDeLEvent(e)} styleTexte={[s.eventLocation, { marginTop: 0, color: '#fff' }]} />
                  </View>
                  {cd ? (
                    /* Meme decompte que la hero de la fiche event. */
                    <Text style={{ position: 'absolute', top: 0, right: 0, color: '#fff', fontFamily: 'Montserrat-Bold', fontSize: 28, lineHeight: lh(28, 28, 'Montserrat'), includeFontPadding: false, letterSpacing: -0.8, transform: [{ skewX: '-14deg' }] }}>
                      {cd}
                    </Text>
                  ) : null}
                </View>

                <View pointerEvents="none" style={{ marginTop: 22 }}>
                  <Segments n={etat.n} />
                  {/* 1 nom + date · 2 statut en mots · 3 action. */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' }} />
                    <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 14, color: '#FFFFFF' }}>{etat.label}</Text>
                  </View>
                  {etat.detail ? (
                    <Text style={{ fontFamily: 'Montserrat', fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 4, marginLeft: 16, lineHeight: 18 }}>{etat.detail}</Text>
                  ) : null}
                </View>

                {/* Meme ligne, meme axe : Modifier (N2) a gauche, un seul N1 a droite. */}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 40, marginTop: 16 }}>
                  <CtaWill2 label="Modifier" variante="blanc" onPress={() => ouvrirSection(e.code, 'infos')} style={{ alignSelf: 'center' }} />
                  {e.status === 'pending_payment' ? (
                    paying === e.code ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <CtaWill label="Mettre en ligne" variante="blancOrga" onPress={() => ouvrirSection(e.code, 'payer')} style={{ alignSelf: 'center' }} />
                    )
                  ) : photosEnPremier ? (
                    <CtaWill label="Photos" variante="blancOrga" onPress={() => onOpenEventPhotos?.(e)} style={{ alignSelf: 'center' }} />
                  ) : null}
                </View>
              </View>
              </View>

              {/* Fiche depliee : meme contenu que l ancienne feuille, dans la
                  carte (fond blanc sous le bloc colore). */}
              {depliee === e.code ? (
                <OrganizerEventDetailScreen
                  inline
                  session={session}
                  organizerApiFetch={organizerApiFetch}
                  event={e}
                  demande={demande?.code === e.code ? demande : null}
                  paiement={e.status === 'pending_payment' ? paiementDe(e) : null}
                  defilement={liste}
                  amener={amener}
                  onOpenPhotos={() => onOpenEventPhotos?.(e)}
                  onDeleted={() => { setDepliee(null); reload(); }}
                  onRefresh={reload}
                />
              ) : null}
            </View>
          );
        })
      )}

      <TouchableOpacity
        onPress={onCreateEvent}
        style={{ backgroundColor: C.orga, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 6 }}
        activeOpacity={0.85}
      >
        <Text style={{ color: '#fff', fontSize: 15, fontFamily: 'Montserrat-SemiBold' }}>+ Créer un événement</Text>
      </TouchableOpacity>
    </RefreshableScrollView>
    </KeyboardAvoidingView>
  );
}
