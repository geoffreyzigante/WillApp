// Etat vide "pas de photos" — mascotte + phrase, comme le site
// (event/index.html .photos-empty-legende). Les cases fantomes du site ne
// sont pas reprises sur l app : elles reprenaient la grille photos, qui est
// deja absente ici.
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Animated, AppState, TouchableOpacity, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as Notifications from 'expo-notifications';
import { C } from '../constants/colors';
import { lh } from '../constants/typo';
import { Haptics } from '../services/haptics';

// Le meme coeur que sur la carte : vide au repos, plein une fois coche.
function Coeur({ couleur, plein = false }) {
  return (
    <Svg width={18} height={16} viewBox="-1 -1.5 22.78 20.61" fill={plein ? couleur : 'none'}>
      <Path d="M15.11,0c-1.97,0-3.7,1.01-4.72,2.53-1.02-1.53-2.75-2.53-4.72-2.53C2.54,0,0,2.54,0,5.67c0,3.56,4.8,8.32,7.88,11,1.44,1.26,3.58,1.26,5.02,0,3.07-2.68,7.88-7.44,7.88-11,0-3.13-2.54-5.67-5.67-5.67Z" stroke={couleur} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
}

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

  // « Previens-moi » : un bouton plein, qui devient « C est note » en lilas
  // pale (comme le site) : le coeur se remplit, un second toucher decoche.
  // L animation ne joue que sur l action.
  const demande = useRef(false);
  const arrivee = useRef(new Animated.Value(0)).current;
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
      {/* « Reviens le jour de l event » n a plus de raison d etre quand on
          promet de prevenir. */}
      {sousTexte && !dejaPrevenu ? (
        <Text style={{
          color: C.text, fontSize: 12, fontFamily: 'Montserrat-Medium',
          textAlign: 'center', marginTop: 4, lineHeight: 17,
        }}>
          {sousTexte}
        </Text>
      ) : null}
      {dejaPrevenu && notifsOk !== null ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          style={[{ alignSelf: 'center' },
            demande.current && { transform: [{ scale: arrivee.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ selected: true }}
            accessibilityHint="Toucher pour ne plus être prévenu"
            activeOpacity={0.8}
            onPress={() => { demande.current = false; onPrevenir && onPrevenir(); }}
            style={[styles.pilule, { backgroundColor: '#EDE4FF' }]}
          >
            <Coeur couleur="#3B0A96" plein />
            <Text style={[styles.libelle, { color: '#3B0A96' }]}>C’est noté</Text>
          </TouchableOpacity>
        </Animated.View>
      ) : null}
      {dejaPrevenu ? (notifsOk === null ? null :
        <Text style={{ color: C.textSoft, fontSize: 12, fontFamily: 'Montserrat-Medium', textAlign: 'center', marginTop: 14, lineHeight: 17 }}>
          {notifsOk === false
            ? "Tes photos arriveront ici. Active les notifications dans Mon compte pour être prévenu."
            : "Tu seras prévenu dès qu'une photo de toi est reconnue."}
        </Text>
      ) : onPrevenir ? (
        <TouchableOpacity
          accessibilityRole="button"
          activeOpacity={0.8}
          onPress={() => { demande.current = true; onPrevenir(); }}
          style={[styles.pilule, { backgroundColor: C.primary }]}
        >
          <Coeur couleur="#fff" />
          <Text style={[styles.libelle, { color: '#fff' }]}>Préviens-moi</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pilule: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, alignSelf: 'center',
    minHeight: 48, paddingHorizontal: 24, borderRadius: 999, marginTop: 14,
  },
  libelle: { fontSize: 14, fontFamily: 'Montserrat-Medium' },
});
