// Etat vide "pas de photos" — mascotte + phrase, comme le site
// (event/index.html .photos-empty-legende). Les cases fantomes du site ne
// sont pas reprises sur l app : elles reprenaient la grille photos, qui est
// deja absente ici.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Animated, AppState } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as Notifications from 'expo-notifications';
import { C } from '../constants/colors';
import { CtaWill2 } from './CtaWill';
import { lh } from '../constants/typo';
import { Haptics } from '../services/haptics';

export function EtatVidePhotos({
  // Retour a la ligne explicite, comme EtatVideWill et EtatVideMascotte : les
  // trois etats vides de l app coupent leur titre au meme endroit logique
  // plutot que de laisser la largeur d ecran decider ou il casse.
  texte = 'Pas encore\nde photos capturées',
  sousTexte = "Reviens le jour de l'event",
  illuHeight = 72,
  style = null,
  // Comme le site (event/index.html #empty-prevenir) : le bouton suit l'event ;
  // sans compte, l'appelant ouvre la connexion (requireAuth).
  onPrevenir = null,
  dejaPrevenu = false,
}) {
  // « Tu seras prevenu » n est vrai que si les notifications sont accordees.
  // Sans elles, la promesse etait fausse (compte de test du 25/11 : suivi
  // actif, notifications « Non »). null = pas encore lu : on n affirme rien.
  const [notifsOk, setNotifsOk] = useState(null);
  useEffect(() => {
    if (!dejaPrevenu) return undefined;
    let vivant = true;
    const lire = () => Notifications.getPermissionsAsync()
      .then((p) => { if (vivant) setNotifsOk(p?.status === 'granted'); })
      .catch(() => { if (vivant) setNotifsOk(false); });
    lire();
    // Relu au retour de la demande d autorisation du systeme.
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') lire(); });
    return () => { vivant = false; sub.remove(); };
  }, [dejaPrevenu]);

  // « Previens-moi » : le bouton devient « C est note » (comme le site). Rien
  // d autre ne bouge ; l animation ne joue que sur l action.
  const demande = useRef(false);
  const arrivee = useRef(new Animated.Value(0)).current;
  const confirme = dejaPrevenu && demande.current;
  useEffect(() => {
    if (!dejaPrevenu) { arrivee.setValue(0); return; }
    if (!demande.current) return;
    try { Haptics?.notificationAsync?.(Haptics.NotificationFeedbackType.Success); } catch {}
    Animated.spring(arrivee, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
  }, [dejaPrevenu]);

  // Centre en colonne (user 2026-10-26) : la mascotte au-dessus, le texte
  // dessous, tout aligne sur le meme axe. En rangee, le bloc de texte etait
  // cale a gauche de la mascotte et son titre tenait sur une seule ligne tres
  // longue — les deux autres etats vides de l app ne font ni l un ni l autre.
  return (
    <View style={[{
      paddingVertical: 40, paddingHorizontal: 24, alignItems: 'center',
    }, style]}>
      <Text style={{
        color: C.primary, fontSize: 18, lineHeight: lh(18, 22),
        fontFamily: 'AVEstiana-Bold', letterSpacing: -0.2,
        textAlign: 'center',
      }}>
        {texte}
      </Text>
      {sousTexte ? (
        <Text style={{
          color: C.text, fontSize: 12, fontFamily: 'Montserrat-Medium',
          textAlign: 'center', marginTop: 4, lineHeight: 17,
        }}>
          {sousTexte}
        </Text>
      ) : null}
      {confirme ? (
        // Meme dessin que le bouton (CtaWill2 violet) : seule la case change.
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'center', marginTop: 14 }}>
          <Text style={{ color: '#3B0A96', fontSize: 14, fontFamily: 'Montserrat-Medium' }}>C’est noté</Text>
          <Animated.View
            style={{
              width: 28, height: 28, borderRadius: 10, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center',
              transform: [{ scale: arrivee.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
            }}
          >
            <Svg width={14} height={14} viewBox="0 0 16 16" fill="none">
              <Path d="M2.5 8.5l3.5 3.5 7.5-8" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </Animated.View>
        </View>
      ) : null}
      {dejaPrevenu ? (notifsOk === null ? null :
        <Text style={{ color: C.textSoft, fontSize: 12, fontFamily: 'Montserrat-Medium', textAlign: 'center', marginTop: 14, lineHeight: 17 }}>
          {notifsOk === false
            ? "Tes photos arriveront ici. Active les notifications dans Mon compte pour être prévenu."
            : "Tu seras prévenu dès qu'une photo de toi est reconnue."}
        </Text>
      ) : onPrevenir ? (
        <CtaWill2 label="Préviens-moi" onPress={() => { demande.current = true; onPrevenir(); }} variante="violet" style={{ alignSelf: 'center', marginTop: 14 }} />
      ) : null}
    </View>
  );
}
