// Ecran detail event organisateur — aligne sur la carte event du dashboard
// web (/orga) : bandeau cover avec statut + facturation en pastilles, bloc de
// completion (jauge, champs manquants, "Compléter" / "Soumettre mon event"),
// puis photos, code PIN en clair (modifiable ici), visibilite publique et
// suppression.
//
// Les champs requis et le calcul du pourcentage vivent dans
// utils/eventCompletion.js, miroir de EventCompletionPanel.js cote web.
//
// Countdown : "J-3" avant l event, "GO !" pendant (event_date -> event_date_end),
// rien apres : un compte a rebours ecoule ne compte plus rien. End absent ->
// single-day.

import React, { useState, useEffect, useRef } from 'react';
import {
  Modal, SafeAreaView, View, Text, TouchableOpacity, ScrollView,
  Alert, Share, Switch, KeyboardAvoidingView, Platform, ActivityIndicator, Linking, TextInput,
} from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { C, colorForType, couleurEvent } from '../constants/colors';
import { displayEventType } from '../utils/format';
import { isKnownPin, isValidPin, generateRandomPin } from '../utils/pin';
import { useLongueurPinAPoser } from '../utils/usePinLength';
import { PinDisplay } from '../components/PinDisplay';
import { PinInputRow } from '../components/PinInputRow';
import { completionOf, billingLabel } from '../utils/eventCompletion';
import { MARGE_HAUT_FEUILLE } from '../constants/typo';
import { T } from '../constants/tokens';
import { BandeMiniatures, ListeLignes, LigneIcone, LigneTelechargement, FeuillePartage, DroitePin, Chevron, FlecheExterne } from '../components/FicheEventDepliee';
import { BoutonRetour } from '../components/BoutonRetour';

// inline : la fiche se deplie DANS la carte de la liste (comme le site) ; seul
// le contenu est rendu, sans feuille, sans entete ni bandeau colore.
export function OrganizerEventDetailScreen({ session, organizerApiFetch, event, succes, onClose, onEdit, onOpenPhotos, onDeleted, onRefresh, inline = false }) {
  const tint = couleurEvent(event);
  // « Modifier » : la fiche est une pageSheet iOS. Presenter la feuille
  // d edition pendant que celle-ci se retire echoue EN SILENCE (constate le
  // 26/11 : la fiche se fermait, rien ne s ouvrait). On ferme donc la fiche
  // nous-memes et on n ouvre l edition qu une fois iOS revenu (onDismiss).
  // Android n a pas onDismiss et empile les Modal sans souci : appel direct.
  const [ouverte, setOuverte] = useState(true);
  const apresFermeture = useRef(null);
  const modifier = () => {
    if (inline || Platform.OS !== 'ios') { onEdit?.(); return; }
    apresFermeture.current = onEdit;
    setOuverte(false);
  };
  const [deleting, setDeleting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [listed, setListed] = useState(event?.listed !== false);
  const [savingListed, setSavingListed] = useState(false);
  const [copied, setCopied] = useState(false);
  // Le PIN se modifie ici depuis le 26/11 : la feuille « Modifier mon
  // event » ne porte plus que les infos de la page publique, comme sur le
  // web. On garde la valeur posee localement : `event` ne se rafraichit pas
  // tant que la fiche est ouverte.
  const [pinPose, setPinPose] = useState(null);
  const photographerPwd = pinPose ?? (event?.photographer_password || '');
  const [pinOuvert, setPinOuvert] = useState(false);
  const [pinSaisi, setPinSaisi] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  // Double validation de la suppression : le serveur repond 409
  // CONFIRMATION_REQUISE pour un event valide ; on demande alors de taper le
  // nom de l event avant de renvoyer la suppression.
  const [supprConfirm, setSupprConfirm] = useState(null); // { name, paid, hasPhotos } | null
  const [supprSaisi, setSupprSaisi] = useState('');
  // Carte depliee : les photos (miniatures, archives) et la feuille de partage.
  const [photosData, setPhotosData] = useState(null);
  const [partageOuvert, setPartageOuvert] = useState(false);
  useEffect(() => {
    if (!inline) return undefined;
    let annule = false;
    (async () => {
      try {
        const r = await organizerApiFetch(`/organizer/event-photos/${event.code}`);
        const d = r.ok ? await r.json() : null;
        if (!annule) setPhotosData(d || { during_event: [], before_event: [], total_raw_count: 0 });
      } catch { if (!annule) setPhotosData({ during_event: [], before_event: [], total_raw_count: 0 }); }
    })();
    return () => { annule = true; };
  }, [inline, event.code]);
  const pinLen = useLongueurPinAPoser(pinOuvert);
  const isReady = !!event?.active;
  const dotColor = isReady ? '#34D399' : '#FBBF24';
  const statusLabel = isReady ? 'Prêt à démarrer' : 'En attente';
  const isDraft = event?.is_draft === true;

  // Visibilite publique : /organizer/my-events ne renvoie "listed" que pour
  // les events sortis du brouillon (branche _auth/<slug>/event.json). Sur un
  // brouillon ou un event en attente de validation le champ est absent, et
  // "event?.listed !== false" afficherait alors "Visible" par defaut, c est a
  // dire une information fausse. La visibilite publique n a de toute facon
  // aucun sens avant validation : on masque le bloc dans ces cas.
  const visibiliteConnue = event?.listed !== undefined && event?.listed !== null;
  const afficheVisibilite = visibiliteConnue
    && !isDraft
    && event?.status !== 'pending'
    && event?.status !== 'rejected';

  // L ecran peut recevoir un event rafraichi apres le PUT : on resynchronise
  // l etat local sur la valeur serveur, sauf pendant l enregistrement (sinon
  // on ecraserait la valeur optimiste en cours d envoi).
  useEffect(() => {
    if (savingListed) return;
    if (!visibiliteConnue) return;
    setListed(event.listed !== false);
  }, [event?.listed, event?.code]);

  const { missing, percent, isComplete } = completionOf(event, session?.profile);
  const facturation = billingLabel(event);

  const dateStr = event.event_date
    ? new Date(event.event_date).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }).replace(/\./g, '').toUpperCase()
    : 'Date à définir';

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
    // Trois etats, ici comme sur la fiche coureur : J-X, GO !, rien. Deux
    // ecrans de meme role ne peuvent pas repondre differemment a la meme
    // question (regle user 2026-10-20).
    return null;
  })();

  // Pas de expo-clipboard dans le projet : l ajouter serait un module natif
  // de plus a rebuilder sur les deux plateformes. La feuille de partage fait
  // le travail et propose "Copier" nativement.
  // Le libelle disait « Copier » alors que c est une feuille de partage, et
  // « Partagé » s affichait meme quand l utilisateur annulait : Share.share
  // resout aussi sur dismissedAction.
  const copyPin = async () => {
    if (!isKnownPin(photographerPwd)) return;
    try {
      const res = await Share.share({ message: photographerPwd });
      if (res?.action === Share.sharedAction) {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch (e) {
      console.warn('[event] partage PIN :', e?.message || e);
    }
  };

  const ouvrirPin = () => {
    setPinSaisi(isKnownPin(photographerPwd) ? photographerPwd : '');
    setPinOuvert(true);
  };
  const enregistrerPin = async () => {
    if (!isValidPin(pinSaisi, pinLen)) {
      Alert.alert('Code PIN', `Le code PIN doit être composé de ${pinLen} chiffres.`);
      return;
    }
    setPinBusy(true);
    try {
      const r = await organizerApiFetch(`/organizer/event/${event.code}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photographer_password: pinSaisi }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Modification impossible');
      setPinPose(pinSaisi);
      setPinOuvert(false);
      onRefresh?.();
    } catch (e) {
      Alert.alert('Erreur', e.message || 'Modification impossible');
    } finally {
      setPinBusy(false);
    }
  };

  const sharePublicLink = async () => {
    try { await Share.share({ message: `https://will-app.com/event/${event.code}` }); }
    catch (e) { console.warn('[event] partage lien :', e?.message || e); }
  };

  const toggleListed = async (value) => {
    setSavingListed(true);
    const previous = listed;
    setListed(value);
    try {
      const r = await organizerApiFetch(`/organizer/event/${event.code}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listed: value }),
      });
      if (!r.ok) throw new Error('Modification impossible');
      onRefresh?.();
    } catch (e) {
      setListed(previous);
      Alert.alert('Erreur', e.message || 'Modification impossible');
    } finally {
      setSavingListed(false);
    }
  };

  const submitEvent = () => {
    Alert.alert(
      'Vous êtes sûr ?',
      'Une fois soumis, votre event sera revu par notre équipe et publié rapidement.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Confirmer',
          onPress: async () => {
            setSubmitting(true);
            try {
              const r = await organizerApiFetch(`/organizer/event/${event.code}/submit`, { method: 'POST' });
              if (!r.ok) {
                const data = await r.json().catch(() => ({}));
                // Pas un échec : le lien de confirmation vient de partir.
                if (data.code === 'EMAIL_A_CONFIRMER') {
                  Alert.alert('Confirmez votre adresse', data.error);
                  onRefresh?.();
                  return;
                }
                throw new Error(data.error || 'Soumission impossible');
              }
              Alert.alert('Envoyé', 'Votre event est en cours de validation, on revient vers vous sous 24h');
              onRefresh?.();
              onClose?.();
            } catch (e) {
              Alert.alert('Erreur', e.message || 'Soumission impossible');
            } finally {
              setSubmitting(false);
            }
          },
        },
      ],
    );
  };

  const confirmDelete = () => {
    // L orga doit savoir ce qui part avec l event : le nombre de photos
    // (quand on le connait) et la galerie des coureurs. « Définitive et
    // irréversible » seul ne disait pas l essentiel.
    const nbPhotos = photosData
      ? ((photosData.during_event?.length || 0) + (photosData.before_event?.length || 0))
      : null;
    const corps = nbPhotos
      ? `Cette action est définitive et irréversible. Les ${nbPhotos} photo${nbPhotos > 1 ? 's' : ''} de l'event et la galerie des coureurs seront supprimées définitivement.`
      : "Cette action est définitive et irréversible. Les photos de l'event et la galerie des coureurs seront supprimées définitivement.";
    Alert.alert(
      'Supprimer cet événement ?',
      corps,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => { supprimer(); },
        },
      ],
    );
  };

  // confirmName absent : premier appel. Brouillon ou event refuse -> supprime
  // d un geste. Event valide -> 409 CONFIRMATION_REQUISE : on ouvre la saisie
  // du nom, puis on renvoie avec confirm_name.
  const supprimer = async (confirmName) => {
    setDeleting(true);
    try {
      const r = await organizerApiFetch(`/organizer/event/${event.code}`, {
        method: 'DELETE',
        ...(confirmName
          ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm_name: confirmName }) }
          : {}),
      });
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        if (r.status === 409 && data.code === 'CONFIRMATION_REQUISE') {
          setSupprSaisi('');
          setSupprConfirm({ name: data.name || event?.name || '', paid: !!data.paid, hasPhotos: !!data.has_photos });
          setDeleting(false);
          return;
        }
        Alert.alert('Erreur', data.error || 'Suppression impossible');
        setDeleting(false);
        return;
      }
      setSupprConfirm(null);
      onDeleted?.();
    } catch (e) {
      Alert.alert('Erreur', e.message || 'Erreur réseau');
      setDeleting(false);
    }
  };

  const sub = [event.location, event.event_type ? displayEventType(event.event_type) : null].filter(Boolean).join(' · ');

  const blocCompletion = (
    <>
          {/* Completion — brouillons uniquement, comme sur le web */}
          {isDraft ? (
            <View style={{ marginHorizontal: 16, marginTop: 16, backgroundColor: '#fff', borderRadius: 18, padding: 18 }}>
              <Text style={{ fontSize: 16, fontFamily: 'Montserrat-SemiBold', color: C.text }}>
                Votre event est complet à {percent}%
              </Text>
              <View style={{ height: 8, borderRadius: 999, backgroundColor: '#E4E2E8', marginTop: 10, overflow: 'hidden' }}>
                <View style={{ height: '100%', width: `${percent}%`, borderRadius: 999, backgroundColor: C.orga }} />
              </View>

              {missing.length > 0 ? (
                <>
                  <Text style={{ fontFamily: 'Montserrat', fontSize: 13, color: 'rgba(26,20,38,0.6)', marginTop: 14, marginBottom: 8 }}>
                    Il vous manque encore :
                  </Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {missing.map(f => (
                      <TouchableOpacity
                        key={f.id}
                        onPress={modifier}
                        hitSlop={10}
                        style={{ paddingHorizontal: 14, paddingVertical: 11, borderRadius: 999, backgroundColor: T.couleur.champFond }}
                      >
                        <Text style={{ color: C.orga, fontSize: 13, fontFamily: 'Montserrat-Medium' }}>+ {f.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              ) : (
                <Text style={{ fontSize: 13, color: C.success, marginTop: 14, fontFamily: 'Montserrat-SemiBold' }}>
                  Tout est prêt — vous pouvez soumettre votre event.
                </Text>
              )}

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 18 }}>
                {isComplete ? (
                  <>
                    <TouchableOpacity onPress={modifier} style={{ flex: 1, backgroundColor: T.couleur.champFond, paddingVertical: 14, paddingHorizontal: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
                      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ color: C.orga, fontSize: 12.5, fontFamily: 'Montserrat-SemiBold', textAlign: 'center' }}>Modifier les infos</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={submitEvent}
                      disabled={submitting}
                      style={{ flex: 1, backgroundColor: C.orga, paddingVertical: 14, paddingHorizontal: 8, borderRadius: 12, alignItems: 'center', justifyContent: 'center', opacity: submitting ? 0.6 : 1 }}
                    >
                      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ color: '#fff', fontSize: 12.5, fontFamily: 'Montserrat-SemiBold', textAlign: 'center' }}>
                        {submitting ? 'Envoi…' : 'Soumettre mon event'}
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <TouchableOpacity onPress={modifier} style={{ flex: 1, backgroundColor: C.orga, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#fff', fontSize: 14, fontFamily: 'Montserrat-SemiBold', textAlign: 'center' }}>Compléter mon event</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ) : null}

    </>
  );

  const corps = (
    <>
          {blocCompletion}
          {/* Actions */}
          <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 16, marginTop: 16 }}>
            <TouchableOpacity onPress={onOpenPhotos} style={{ flex: 2, backgroundColor: C.orga, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#fff', fontSize: 14, fontFamily: 'Montserrat-SemiBold', textAlign: 'center' }}>Voir les photos</Text>
            </TouchableOpacity>
            {!isDraft ? (
              <TouchableOpacity onPress={modifier} style={{ flex: 2, backgroundColor: T.couleur.champFond, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ color: C.orga, fontSize: 12.5, fontFamily: 'Montserrat-SemiBold', textAlign: 'center' }}>Modifier les infos</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity onPress={sharePublicLink} style={{ flex: 1, backgroundColor: T.couleur.champFond, paddingVertical: 14, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.orga, fontSize: 18, fontFamily: 'Montserrat-SemiBold' }}>↗</Text>
            </TouchableOpacity>
          </View>

          {/* Code PIN photographe — en clair, comme sur le web */}
          <View style={{ marginHorizontal: 16, marginTop: 28 }}>
            <Text style={{ fontSize: 16, fontFamily: 'Montserrat-SemiBold', color: C.text }}>Code PIN photographe</Text>
            <Text style={{ fontFamily: 'Montserrat', fontSize: 13, color: C.textSoft, marginTop: 2 }}>
              {/* Avant validation, le PIN est refuse par le serveur : le dire
                  ici evite un « introuvable » le jour J (audit du 25/11). */}
              {isReady ? 'À transmettre à vos photographes le jour J' : 'Il marchera dès que votre event sera validé'}
            </Text>
            <View style={{ marginTop: 14, alignItems: 'center' }}>
              {isKnownPin(photographerPwd) ? (
                <TouchableOpacity onPress={ouvrirPin} activeOpacity={0.6}>
                  <PinDisplay pin={photographerPwd} masked={false} />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity onPress={ouvrirPin} hitSlop={8}>
                  <Text style={{ color: C.orga, fontSize: 15, fontFamily: 'Montserrat-SemiBold' }}>Définir</Text>
                </TouchableOpacity>
              )}
              {isKnownPin(photographerPwd) ? (
                <View style={{ flexDirection: 'row', gap: 24, marginTop: 12 }}>
                  <TouchableOpacity onPress={copyPin} hitSlop={8}>
                    <Text style={{ color: C.orga, fontSize: 13, fontFamily: 'Montserrat-Medium' }}>
                      {copied ? 'Partagé' : 'Partager le code'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={ouvrirPin} hitSlop={8}>
                    <Text style={{ color: C.orga, fontSize: 13, fontFamily: 'Montserrat-Medium' }}>Modifier</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          </View>

          {/* Visibilite publique — masquee tant que l event n est pas valide
              (cf afficheVisibilite plus haut). */}
          {afficheVisibilite ? (
          <View style={{ marginHorizontal: 16, marginTop: 28 }}>
            <Text style={{ fontSize: 16, fontFamily: 'Montserrat-SemiBold', color: C.text }}>Visibilité</Text>
            <Text style={{ fontFamily: 'Montserrat', fontSize: 13, color: 'rgba(26,20,38,0.5)', marginTop: 2 }}>
              {listed
                ? 'Visible dans la liste publique Will.'
                : 'Masqué de la liste publique, accessible par lien direct.'}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12 }}>
              <Switch
                value={listed}
                onValueChange={toggleListed}
                disabled={savingListed}
                trackColor={{ false: '#D4D4D8', true: C.orga }}
                thumbColor="#fff"
              />
            </View>
          </View>
          ) : null}

          {/* Lien Supprimer */}
          <View style={{ marginTop: 36, alignItems: 'center' }}>
            <TouchableOpacity onPress={confirmDelete} disabled={deleting} hitSlop={12}>
              <Text style={{ color: deleting ? C.textSoft : C.error, fontSize: 14, fontFamily: 'Montserrat-Medium' }}>
                {deleting ? 'Suppression…' : 'Supprimer cet événement'}
              </Text>
            </TouchableOpacity>
          </View>
    </>
  );

  const modalPin = (
    <>
      {/* Modification du PIN — reprise telle quelle de l ancienne feuille
          d edition. Enfant de la fiche pour se presenter au-dessus d elle. */}
      <Modal visible={pinOuvert} animationType="slide" transparent onRequestClose={() => setPinOuvert(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <TouchableOpacity activeOpacity={1} onPress={() => setPinOuvert(false)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', paddingHorizontal: 24 }}>
            <TouchableOpacity activeOpacity={1} onPress={() => {}} style={{ backgroundColor: '#fff', borderRadius: 18, padding: 24 }}>
              <Text style={{ fontSize: 18, fontFamily: 'Montserrat-SemiBold', color: C.text, marginBottom: 4 }}>Code PIN photographe</Text>
              <Text style={{ fontFamily: 'Montserrat', fontSize: 13, color: C.textSoft, marginBottom: 22 }}>
                {pinLen} chiffres à transmettre à vos photographes le jour J.
              </Text>
              <PinInputRow value={pinSaisi} onChange={setPinSaisi} autoFocus length={pinLen} />
              <TouchableOpacity onPress={() => setPinSaisi(generateRandomPin(pinLen))} style={{ alignSelf: 'center', marginTop: 18, paddingVertical: 8 }}>
                <Text style={{ color: C.orga, fontSize: 14, fontFamily: 'Montserrat-SemiBold' }}>Générer aléatoirement</Text>
              </TouchableOpacity>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 22 }}>
                <TouchableOpacity onPress={() => setPinOuvert(false)} style={{ flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: 'center', backgroundColor: C.orgaClair }}>
                  <Text style={{ color: C.orga, fontSize: 14, fontFamily: 'Montserrat-SemiBold' }}>Annuler</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={enregistrerPin}
                  disabled={!isValidPin(pinSaisi, pinLen) || pinBusy}
                  style={{
                    flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: 'center',
                    backgroundColor: isValidPin(pinSaisi, pinLen) ? C.orga : C.orgaClair,
                    opacity: pinBusy ? 0.6 : 1,
                  }}
                >
                  {pinBusy
                    ? <ActivityIndicator color="#fff" />
                    : <Text style={{ color: isValidPin(pinSaisi, pinLen) ? '#fff' : C.muted, fontSize: 14, fontFamily: 'Montserrat-SemiBold' }}>Confirmer</Text>}
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );

  const nomSuppressionOk = !!supprConfirm
    && supprSaisi.trim().toLowerCase() === String(supprConfirm.name || '').trim().toLowerCase();
  const modalSuppression = (
    <Modal visible={!!supprConfirm} animationType="fade" transparent onRequestClose={() => setSupprConfirm(null)}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flex: 1, backgroundColor: 'rgba(26,20,38,0.55)', justifyContent: 'center', paddingHorizontal: 24 }}>
          <View style={{ backgroundColor: '#fff', borderRadius: 18, padding: 24 }}>
            <Text style={{ fontSize: 18, fontFamily: 'Montserrat-SemiBold', color: C.text, marginBottom: 8 }}>
              Confirmer la suppression
            </Text>
            <Text style={{ fontFamily: 'Montserrat', fontSize: 13, color: C.textSoft, marginBottom: 14 }}>
              {supprConfirm?.paid ? 'Cet event est payé, et il ne sera pas remboursé. ' : ''}
              {supprConfirm?.hasPhotos ? 'Ses photos et la galerie des coureurs seront supprimées définitivement. ' : 'La suppression est définitive. '}
              Pour confirmer, tapez le nom de l'event :
            </Text>
            <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 14, color: C.text, marginBottom: 10 }}>
              {supprConfirm?.name}
            </Text>
            <TextInput
              value={supprSaisi}
              onChangeText={setSupprSaisi}
              placeholder="Nom de l'event"
              placeholderTextColor={C.muted}
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              accessibilityLabel="Nom de l'event"
              style={{ backgroundColor: T.couleur.champFond, borderRadius: 14, paddingHorizontal: 14, height: 48, fontFamily: 'Montserrat', fontSize: 15, color: C.text }}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 20 }}>
              <TouchableOpacity onPress={() => setSupprConfirm(null)} style={{ flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: 'center', backgroundColor: C.orgaClair }}>
                <Text style={{ color: C.orga, fontSize: 14, fontFamily: 'Montserrat-SemiBold' }}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => supprimer(supprSaisi.trim())}
                disabled={!nomSuppressionOk || deleting}
                style={{ flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: 'center', backgroundColor: C.error, opacity: !nomSuppressionOk || deleting ? 0.35 : 1 }}
              >
                {deleting
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={{ color: '#fff', fontSize: 14, fontFamily: 'Montserrat-SemiBold' }}>Supprimer</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  if (inline) {
    const urlGalerie = `https://will-app.com/event/${event.code}`;
    const pinConnu = isKnownPin(photographerPwd);
    return (
      <View style={{ backgroundColor: '#fff', paddingTop: 16, paddingBottom: 20 }}>
        {isDraft ? blocCompletion : null}

        <BandeMiniatures
          photos={photosData?.during_event || []}
          total={photosData ? (photosData.total_raw_count ?? (photosData.during_event || []).length) : 0}
          chargement={photosData === null}
          onVoirTout={onOpenPhotos}
        />

        <View style={{ marginHorizontal: 16 }}>
          <ListeLignes>
            {!isDraft ? (
              <LigneIcone type="infos" titre="Infos de l'event" sous="Nom, date, lieu, épreuves, photo de couverture" droite={<Chevron />} onPress={modifier} />
            ) : null}
            <LigneIcone
              type="pin"
              titre="Code PIN photographe"
              sous={isReady ? 'À transmettre à vos photographes' : 'Il marchera dès que votre event sera validé'}
              enfants={<DroitePin pin={pinConnu ? photographerPwd : null} onModifier={ouvrirPin} onCopier={copyPin} />}
            />
            {afficheVisibilite ? (
              <LigneIcone
                type="visibilite"
                titre="Visibilité"
                sous={listed ? 'Visible dans la liste publique Will.' : 'Masqué de la liste publique, accessible par lien direct.'}
                droite={<Switch value={listed} onValueChange={toggleListed} disabled={savingListed} trackColor={{ false: '#D4D4D8', true: C.orga }} thumbColor="#fff" />}
              />
            ) : null}
            <LigneTelechargement code={event.code} organizerApiFetch={organizerApiFetch} photosData={photosData} />
            <LigneIcone type="galerie" titre="Galerie publique" sous="Voir l'event comme un participant" droite={<FlecheExterne />} onPress={() => Linking.openURL(urlGalerie).catch(() => {})} />
            <LigneIcone type="partage" titre="Partager" sous="Lien et QR code de l'event" droite={<Chevron />} onPress={() => setPartageOuvert(true)} />
          </ListeLignes>
        </View>

        <View style={{ marginTop: 24, marginHorizontal: 20, alignItems: 'flex-end' }}>
          <TouchableOpacity onPress={confirmDelete} disabled={deleting} hitSlop={12}>
            <Text style={{ color: deleting ? C.textSoft : C.error, fontSize: 14, fontFamily: 'Montserrat-Medium' }}>
              {deleting ? 'Suppression…' : 'Supprimer cet événement'}
            </Text>
          </TouchableOpacity>
        </View>

        {modalPin}
        {modalSuppression}
        <FeuillePartage visible={partageOuvert} code={event.code} onClose={() => setPartageOuvert(false)} />
      </View>
    );
  }

  return (
    <Modal
      visible={ouverte}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
      onDismiss={() => { const suite = apresFermeture.current; apresFermeture.current = null; if (suite) suite(); }}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: MARGE_HAUT_FEUILLE, paddingBottom: 12 }}>
          <BoutonRetour onPress={onClose} libelle="Fermer" />
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          {/* Arrivee depuis la creation : le bandeau remplace l ecran de
              confirmation, qui disait ce que cette page dit deja. */}
          {succes || event.email_a_confirmer ? (
            <View style={{ marginHorizontal: 16, marginBottom: 14, borderRadius: 14, backgroundColor: !succes || succes.brouillon ? T.couleur.champFond : '#E7F8F0', paddingHorizontal: 16, paddingVertical: 14 }}>
              <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 15, color: !succes || succes.brouillon ? C.orga : '#047857' }}>
                {succes?.confirmerEmail || event.email_a_confirmer ? 'Plus qu’une étape : confirmez votre adresse'
                  : succes.brouillon ? 'Votre event est créé' : 'Votre event est parti en validation'}
              </Text>
              <Text style={{ fontFamily: 'Montserrat', fontSize: 13, lineHeight: 19, color: 'rgba(26,20,38,0.65)', marginTop: 4 }}>
                {succes?.confirmerEmail
                  || (event.email_a_confirmer ? 'Cliquez sur le lien reçu par email : votre event partira en validation.' : null)
                  || (succes.brouillon
                  ? "Il est dans votre espace, personne ne le voit encore. Complétez-le, puis envoyez-le."
                  : "L'équipe Will le vérifie sous 24 h. Vous recevrez un email dès que c'est bon.")}
              </Text>
              {succes?.coverFailed ? (
                <Text style={{ fontFamily: 'Montserrat', fontSize: 12, lineHeight: 17, color: '#b45309', marginTop: 8 }}>
                  L'image de couverture n'a pas pu être envoyée. Vous pouvez la recharger ci-dessous.
                </Text>
              ) : null}
            </View>
          ) : null}
          {/* Bandeau colore */}
          <View style={{ height: 180, marginHorizontal: 16, borderRadius: 18, overflow: 'hidden', backgroundColor: tint, position: 'relative' }}>
            {event.cover_image ? (
              <ExpoImage source={{ uri: event.cover_image }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />
            ) : null}
            <LinearGradient
              colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.55)']}
              style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
            />
            <View style={{ flex: 1, padding: 18, justifyContent: 'flex-end' }}>
              <Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 12, fontFamily: 'Montserrat-SemiBold', letterSpacing: 1.2, marginBottom: 6 }}>
                {dateStr}
              </Text>
              <Text style={{ color: '#fff', fontSize: 24, fontFamily: 'Montserrat-SemiBold' }} numberOfLines={1}>
                {event.name}
              </Text>
              {sub ? (
                <Text style={{ fontFamily: 'Montserrat', color: 'rgba(255,255,255,0.9)', fontSize: 13, marginTop: 4 }} numberOfLines={1}>
                  {sub}
                </Text>
              ) : null}
              {/* Statut + facturation : deux pastilles, comme le bandeau web. */}
              <View style={{ marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.92)' }}>
                  <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: dotColor }} />
                  <Text style={{ color: '#1A1A1A', fontSize: 12, fontFamily: 'Montserrat-Medium' }}>{statusLabel}</Text>
                </View>
                {facturation ? (
                  <View style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.2)' }}>
                    <Text style={{ color: '#fff', fontSize: 12, fontFamily: 'Montserrat-Medium' }}>{facturation}</Text>
                  </View>
                ) : null}
              </View>
            </View>
            {countdown ? (
              <Text style={{ position: 'absolute', right: 14, bottom: 10, color: '#fff', fontSize: 32, fontWeight: '700', fontStyle: 'italic', letterSpacing: -1 }}>
                {countdown}
              </Text>
            ) : null}
          </View>

          {corps}
        </ScrollView>
      </SafeAreaView>

      {modalPin}
      {modalSuppression}
    </Modal>
  );
}
