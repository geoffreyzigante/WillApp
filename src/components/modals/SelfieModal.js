// Modal selfie : capture + consentement biometrique RGPD art. 9.
//
// Flow :
//   1. Si consentement biometrique pas encore donne -> une phrase, le bouton
//      « J accepte », le detail et la politique derriere « En savoir plus ».
//   2. Apres consentement -> preview du selfie + boutons "Prendre une photo"
//      (ouvre SelfieCameraModal) ou "Choisir" (ImagePicker).
//   3. Save : ecriture locale AsyncStorage + onSaved cote App qui PUT R2.
//
// Audit B14a followup : await onSaved cote save() pour attendre la confirmation
// R2 avant de fermer la modal. Sinon le pendingFollow relance toggleFollow
// alors que le PUT R2 n est pas encore propage serveur, worker repond
// selfie_required, et la SelfieModal se rouvre.

import React, { useState, useRef, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Animated,
  ActivityIndicator,
  Alert,
  Linking,
  StyleSheet,
  Platform,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BlurView } from 'expo-blur';
import { Image as ExpoImage } from 'expo-image';
import { Icon } from '../Icon';
import { C } from '../../constants/colors';
import { s } from '../../constants/styles';
import { lh } from '../../constants/typo';
import { Secure, BIOMETRIC_CONSENT_KEY } from '../../services/secureStore';
import {
  TexteConsentBiometrique, URL_CONFIDENTIALITE,
  LIEN_CONFIDENTIALITE_LABEL, PHRASE_SELFIE_AVANT_COURSE,
} from '../TexteConsentBiometrique';
import { SelfieCameraModal } from './SelfieCameraModal';
import { permissionCameraAvantOuverture } from '../../services/cameraPermission';

export function SelfieModal({ visible, onClose, onSaved, userId, signupMode = false, onSkip }) {
  const [uri, setUri] = useState(null);
  const [busy, setBusy] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  // Consentement biometrique RGPD art. 9 : on demande explicitement la 1ere fois
  // et on persiste la date d acceptation (revocable via suppression du selfie).
  // Une phrase et un bouton « J accepte » ; le detail se deplie a la demande
  // (decision Geoffrey, 14 dec 2026 : « la D »).
  const [detail, setDetail] = useState(false);
  const fonduDetail = useRef(new Animated.Value(0)).current;
  const { height: hauteurEcran } = useWindowDimensions();
  const basculerDetail = () => {
    fonduDetail.setValue(0);
    setDetail(d => !d);
    Animated.timing(fonduDetail, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  };
  const [consentGiven, setConsentGiven] = useState(null); // null = en cours de chargement

  const previewScale = useRef(new Animated.Value(1)).current;
  const onPreviewPressIn = () => {
    Animated.spring(previewScale, { toValue: 0.96, useNativeDriver: true, speed: 50, bounciness: 0 }).start();
  };
  const onPreviewPressOut = () => {
    Animated.spring(previewScale, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 6 }).start();
  };

  useEffect(() => {
    if (!visible) return;
    // Reset uri local a l ouverture : le component reste monte entre les
    // ouvertures (Modal cache != unmount). Sans ce reset, apres une suppression
    // de selfie suivie de la reouverture du modal, le state uri local garde
    // l ancienne photo et la preview montre l ancien selfie.
    setUri(null);
    setDetail(false);
    // Lecture impossible (keychain / keystore indisponible) : par prudence on
    // affiche l ecran de consentement, on ne le saute JAMAIS sans l avoir lu.
    Secure.getItem(BIOMETRIC_CONSENT_KEY).then(v => {
      setConsentGiven(!!v);
    }).catch(() => {
      setConsentGiven(false);
    });
  }, [visible]);

  const acceptConsent = async () => {
    // Keychain indisponible : l ecriture peut rejeter, et le bouton restait
    // muet (rejet non gere, rien ne se passait a l ecran). Le consentement
    // vient d etre donne explicitement : on continue pour la session, il
    // sera simplement redemande la prochaine fois.
    try {
      await Secure.setItem(BIOMETRIC_CONSENT_KEY, new Date().toISOString());
    } catch (e) {
      console.warn('[selfie] consentement non persiste :', e?.message || e);
    }
    setConsentGiven(true);
  };

  const take = async () => {
    await permissionCameraAvantOuverture();
    setCameraOpen(true);
  };

  const save = async () => {
    if (!uri) return;
    setBusy(true);
    try {
      await AsyncStorage.setItem('@will_selfie', uri);
      await onSaved?.(uri);
      onClose();
    } catch (e) {
      Alert.alert('Erreur', e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Backdrop frosted glass (alignement UX modaux auth photographe/orga). */}
      {/* Le flou n existe pas sur Android (expo-blur y retombe sur un simple
          voile) : le fond force a 'transparent' ne laissait alors AUCUNE
          separation entre la feuille et la page. On garde le flou sur iOS et
          le voile maison rgba(0,0,0,0.4) de modalBackdrop sur Android. */}
      {Platform.OS === 'ios' ? (
        <BlurView intensity={10} tint="light" style={StyleSheet.absoluteFillObject} />
      ) : null}
      <TouchableOpacity activeOpacity={1} style={[s.modalBackdrop, Platform.OS === 'ios' ? { backgroundColor: 'transparent' } : null]} onPress={onClose}>
        <TouchableOpacity activeOpacity={1} style={[s.modalSheet, { paddingBottom: 32 }]} onPress={() => {}}>
          <TouchableOpacity onPress={onClose} hitSlop={20}>
            <View style={s.modalHandle} />
          </TouchableOpacity>

          {consentGiven === false ? (
            <>
              <Text style={[s.modalTitle, selfie.titre, { textAlign: 'center' }]}>Ton selfie, tes photos</Text>
              <Text style={[selfie.texte, selfie.accroche]}>
                Will reconnaît ton visage pour te les envoyer.{' '}
                <Text style={selfie.lien} onPress={basculerDetail} accessibilityRole="button">
                  {detail ? 'Réduire' : 'En savoir plus'}
                </Text>
              </Text>
              {detail ? (
                <Animated.View style={{ opacity: fonduDetail, marginBottom: 18 }}>
                  <ScrollView style={{ maxHeight: hauteurEcran * 0.34 }}>
                    <TexteConsentBiometrique style={[selfie.texte, { marginBottom: 10 }]} />
                    <Text
                      style={[selfie.texte, selfie.lien, { marginBottom: 0 }]}
                      onPress={() => Linking.openURL(URL_CONFIDENTIALITE).catch(() => {})}
                      accessibilityRole="link"
                    >
                      {LIEN_CONFIDENTIALITE_LABEL}
                    </Text>
                  </ScrollView>
                </Animated.View>
              ) : null}
              <TouchableOpacity style={selfie.cta} onPress={acceptConsent} activeOpacity={0.85}>
                <Text style={selfie.ctaTexte}>J'accepte</Text>
              </TouchableOpacity>
              <TouchableOpacity style={selfie.fermer} onPress={signupMode ? (onSkip || onClose) : onClose}>
                <Text style={selfie.fermerTexte}>Plus tard</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              {signupMode && (
                <Text style={{ color: C.textSoft, fontSize: 12, fontFamily: 'Montserrat-SemiBold', letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 6 }}>
                  Étape 2 sur 2
                </Text>
              )}
              <Text style={[s.modalTitle, selfie.titre]}>{signupMode ? 'Prends ton selfie' : 'Mon selfie'}</Text>
              <Text style={[s.modalSub, selfie.texte]}>
                {signupMode
                  ? "Will reconnaîtra ton visage sur les photos des events Will. Image chiffrée, serveurs européens. Consentement valable 12 mois renouvelables."
                  : "Ton selfie est utilisé pour la reconnaissance faciale sur tous les events Will. Chiffré, serveurs européens. Consentement valable 12 mois renouvelables."}
              </Text>

              <View style={s.selfiePreviewWrap}>
                <Animated.View style={{ transform: [{ scale: previewScale }] }}>
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={take}
                    onPressIn={onPreviewPressIn}
                    onPressOut={onPreviewPressOut}
                  >
                    {uri ? (
                      <ExpoImage source={{ uri }} style={selfie.apercu} contentFit="cover" />
                    ) : (
                      <View style={[selfie.apercu, { backgroundColor: C.primaryLight, alignItems: 'center', justifyContent: 'center' }]}>
                        <Icon.User size={80} color={C.primary} />
                      </View>
                    )}
                  </TouchableOpacity>
                </Animated.View>
              </View>

              {/* Prise de vue en direct uniquement : autoriser une photo de
                  la galerie reviendrait a laisser n importe qui enregistrer
                  le visage d un autre. C est la seule barriere qui rattache
                  le compte a la personne. */}
              {/* Audit coureur 13 -- le rattrapage des selfies deposes apres
                  coup ne sera pas implemente (cout reconnaissance faciale).
                  On le dit ici, une fois, sans dramatiser. */}
              <Text style={[selfie.texte, { marginTop: 10, marginBottom: 12, fontSize: 12.5, lineHeight: 17 }]}>
                {PHRASE_SELFIE_AVANT_COURSE}
              </Text>

              <TouchableOpacity style={selfie.pastille} onPress={take} activeOpacity={0.8}>
                <Text style={selfie.pastilleTexte}>Prendre une photo</Text>
              </TouchableOpacity>

              <TouchableOpacity style={[selfie.cta, !uri && { opacity: 0.4 }]} onPress={save} disabled={!uri || busy} activeOpacity={0.85}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text style={selfie.ctaTexte}>Enregistrer mon selfie</Text>}
              </TouchableOpacity>

              <TouchableOpacity style={selfie.fermer} onPress={signupMode ? (onSkip || onClose) : onClose}>
                <Text style={selfie.fermerTexte}>{signupMode ? 'Faire mon selfie plus tard' : 'Fermer'}</Text>
              </TouchableOpacity>
            </>
          )}
        </TouchableOpacity>
      </TouchableOpacity>

      <SelfieCameraModal
        visible={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCaptured={(capturedUri) => {
          setUri(capturedUri);
          setCameraOpen(false);
        }}
      />
    </Modal>
  );
}

// Meme vocabulaire que le reste de l app : titre AVEstiana violet, texte
// gris lisible (il etait en violet pale, presque efface), actions en
// pastilles plates et CTA violet plein h50 — comme la connexion.
const selfie = StyleSheet.create({
  titre: { fontFamily: 'AVEstiana', fontStyle: 'normal', color: C.text, fontSize: 26, lineHeight: lh(26, 30), marginBottom: 10 },
  texte: { fontFamily: 'Montserrat',
    color: 'rgba(26,10,62,0.55)',
    fontSize: 13.5,
    lineHeight: 19,
    marginBottom: 18,
  },
  accroche: { textAlign: 'center', fontSize: 15, lineHeight: lh(15, 22, 'Montserrat'), color: C.text },
  lien: { color: C.primary, fontFamily: 'Montserrat-SemiBold' },
  apercu: { width: 190, height: 190, borderRadius: 24 },
  pastille: {
    height: 46,
    borderRadius: 14,
    backgroundColor: '#F3EFFE',
    alignItems: 'center', justifyContent: 'center',
  },
  pastilleTexte: { color: C.primary, fontFamily: 'Montserrat-SemiBold', fontSize: 14 },
  cta: {
    height: 50,
    borderRadius: 16,
    backgroundColor: C.primary,
    alignItems: 'center', justifyContent: 'center',
    // A la largeur de son texte, centre : pleine largeur n apporte rien.
    alignSelf: 'center', paddingHorizontal: 40,
    marginTop: 14,
  },
  ctaTexte: { color: '#fff', fontFamily: 'Montserrat-SemiBold', fontSize: 15 },
  fermer: { paddingVertical: 14, alignItems: 'center', marginTop: 6 },
  fermerTexte: { color: '#8D86A3', fontFamily: 'Montserrat-SemiBold', fontSize: 14 },
});
