// Header partage entre HomeScreen et PhotosScreen.
// Monte une seule fois dans App.js au-dessus du tab container -> pas de
// re-mount/flash au switch de tab. Mirror exact du bloc qui vivait dans
// HomeScreen avant l'extraction.
//
// Structure : [Logo gauche] <-> [Hello + prenom + burger droite + dot]

import { lh } from '../constants/typo';
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import Svg, { Path, Defs, Mask, Rect, Circle } from 'react-native-svg';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from './Icon';
import { C } from '../constants/colors';
import { s } from '../constants/styles';

// Meme fleur que l avatar du site (assets/fleur-avatar.svg du site).
export const FLEUR_D = 'M112.78,68.96c.28-.12.57-.22.86-.35,10.79-4.96,15.98-16.75,11.58-26.31-3.79-8.24-13.45-12.14-22.96-9.89.12-.28.25-.56.36-.85,4.12-11.14-.54-23.14-10.42-26.79-8.51-3.15-18.1.93-23.23,9.24-.12-.28-.22-.57-.35-.86C63.65,2.35,51.87-2.83,42.3,1.57c-8.24,3.79-12.14,13.45-9.89,22.96-.28-.12-.56-.25-.85-.36-11.14-4.12-23.14.54-26.79,10.42-3.15,8.51.93,18.1,9.24,23.23-.28.12-.57.22-.86.35-10.79,4.96-15.98,16.75-11.58,26.31,3.79,8.24,13.45,12.14,22.96,9.89-.12.29-.25.56-.36.85-4.12,11.14.54,23.14,10.42,26.79,8.51,3.15,18.1-.93,23.23-9.24.12.28.22.57.35.86,4.96,10.79,16.75,15.98,26.31,11.58,8.24-3.79,12.14-13.45,9.89-22.96.29.12.56.25.85.36,11.14,4.12,23.14-.54,26.79-10.42,3.15-8.51-.93-18.1-9.24-23.23Z';


export function AppHeader({ runnerFirstName = '', selfieUri = null, selfieUploadState = 'idle', onOpenProfile, onLogoPress, onBack = null }) {
  const selfieOk = !!runnerFirstName && !!selfieUri && selfieUploadState !== 'failed' && selfieUploadState !== 'uploading';
  // Le logo Will ramene a l'accueil (mirror le tap "Accueil" bottom nav).
  // Si onLogoPress non fourni, fallback sur onOpenProfile pour ne rien casser.
  const handleLogoPress = onLogoPress || onOpenProfile;
  return (
    <View style={{ position: 'relative' }}>
      {/* BlurView : contenu qui passe dessous est floute (iOS classique). */}
      {Platform.OS === 'ios' ? (
        <BlurView intensity={80} tint="light" style={StyleSheet.absoluteFillObject} />
      ) : (
        <View style={[StyleSheet.absoluteFillObject, { backgroundColor: 'rgba(245,243,255,0.85)' }]} />
      )}
      {/* Overlay degrade : violet leger #F5F3FF 100% en haut (couvre le notch
          / safe area en plein) -> fade vers 40% en bas pour laisser le BlurView
          ressortir au-dessus du contenu qui scroll. */}
      <LinearGradient
        colors={['rgba(245,243,255,1)', 'rgba(245,243,255,0.4)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        pointerEvents="none"
        style={StyleSheet.absoluteFillObject}
      />
      <View style={[s.headerRow, { paddingHorizontal: 20, paddingBottom: 8 }]}>
      {/* Sur une page event, le logo cede la place au retour (user
          2026-10-26) : on y arrive depuis une liste, la sortie prime sur le
          rappel de marque. Meme geometrie que son frere de droite, le
          burger — 36 x 36, rayon 12, fond transparent — pour que les deux
          extremites du header pesent pareil. */}
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          activeOpacity={0.7}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Retour"
          style={{
            width: 36, height: 36, borderRadius: 12,
            alignItems: 'center', justifyContent: 'center',
            marginLeft: -8,
          }}
        >
          <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
            <Path d="M15 5l-7 7 7 7" stroke={C.primary} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity onPress={handleLogoPress} activeOpacity={0.7} hitSlop={8}>
          <Icon.Logo width={72} color={C.primary} />
        </TouchableOpacity>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
        {runnerFirstName ? (
          <TouchableOpacity onPress={onOpenProfile} activeOpacity={0.7} hitSlop={6} style={{ alignItems: 'flex-end', flexShrink: 1 }}>
            <Text style={[s.welcome, { color: '#B59AFF', fontSize: 15, lineHeight: lh(15, 15) }]} numberOfLines={1}>Hello</Text>
            <Text style={[s.welcome, { color: '#B59AFF', fontSize: 17, lineHeight: lh(17, 17), marginTop: -2 }]} numberOfLines={1}>{runnerFirstName}</Text>
          </TouchableOpacity>
        ) : null}
        {runnerFirstName ? (
          // Connecte : la meme fleur a initiale que sur le site. Elle ouvre le
          // menu, comme l avatar chez Google, Apple et Facebook.
          <TouchableOpacity
            onPress={onOpenProfile}
            activeOpacity={0.7}
            hitSlop={6}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
            accessibilityRole="button"
            accessibilityLabel="Menu"
          >
            <Svg width={40} height={40} viewBox="0 0 126.78 126.78" style={StyleSheet.absoluteFillObject}>
              {/* La fleur est echancree autour de la pastille : ni contour
                  blanc, ni matiere dessous. */}
              <Defs>
                <Mask id="trouPastille" maskUnits="userSpaceOnUse" x="0" y="0" width="126.78" height="126.78">
                  <Rect x="0" y="0" width="126.78" height="126.78" fill="#fff" />
                  {selfieOk ? <Circle cx="112" cy="17.5" r="21" fill="#000" /> : null}
                </Mask>
              </Defs>
              <Path d={FLEUR_D} fill={C.primary} mask="url(#trouPastille)" />
            </Svg>
            <Text style={{ color: '#fff', fontFamily: 'Montserrat-Bold', fontSize: 14, lineHeight: lh(14, 16) }} allowFontScaling={false}>
              {String(runnerFirstName).trim().charAt(0).toUpperCase()}
            </Text>
            {selfieOk ? (
              <View style={{ position: 'absolute', top: 1, right: 0, width: 9, height: 9, borderRadius: 4.5, backgroundColor: '#10B981' }} />
            ) : null}
          </TouchableOpacity>
        ) : (
          // Deconnecte : pas d initiale a montrer, le burger reste.
          <TouchableOpacity
            onPress={onOpenProfile}
            activeOpacity={0.7}
            hitSlop={8}
            style={{
              width: 36, height: 36, borderRadius: 12,
              backgroundColor: 'transparent',
              alignItems: 'center', justifyContent: 'center',
            }}
            accessibilityLabel="Menu"
          >
            <Svg width={18} height={14} viewBox="0 0 18 14" fill="none">
              <Path d="M1 1h16M1 7h16M1 13h16" stroke={C.primary} strokeWidth={2} strokeLinecap="round" />
            </Svg>
          </TouchableOpacity>
        )}
      </View>
      </View>
    </View>
  );
}
