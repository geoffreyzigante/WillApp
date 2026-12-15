// Card event 110px de hauteur. Layout layer-cake :
//   Layer 0 : aplat tint (colorForType) pleine carte = fallback + base
//   Layer 1 : cover image sur la moitie droite seulement (left:50%)
//   Layer 2 : gradient pleine largeur, tint -> tint 10% (fade horizontale)
//   Texte (date / nom / lieu) en pointerEvents:none
//   Pastille type_event en bas droite
//   Bouton Suivre (etoile pleine si suivi, contour sinon)
//
// Convention seam x=0.5 alignee sur le hero de EventDetailScreen et le
// dashboard orga. Toute modif ici doit etre repercutee.

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { colorForType, couleurEvent } from '../constants/colors';
import { s } from '../constants/styles';
import { lh } from '../constants/typo';
import { formatDateLong, cityLabel, displayEventType, typesDeLEvent } from '../utils/format';
import { TypesLigne } from './PillsTypes';

export function EventCard({ event, onPress, isFollowing, onToggleFollow, style }) {
  const tint = couleurEvent(event);

  return (
    <View style={[s.eventCard, style]}>
      <View style={[StyleSheet.absoluteFillObject, { backgroundColor: tint }]} />
      {event.cover_image ? (
        <ExpoImage
          source={{ uri: event.cover_image }}
          style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', right: 0 }}
          contentFit="cover"
          transition={200}
          cachePolicy="memory-disk"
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
      <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={StyleSheet.absoluteFillObject} />
      <View style={s.eventCardCenter} pointerEvents="none">
        <Text style={[s.eventDate, { letterSpacing: 1.1, opacity: 1 }]}>{formatDateLong(event.event_date, event.event_date_end)}</Text>
        <Text style={[s.eventName, { lineHeight: 22 }]} numberOfLines={2} ellipsizeMode="tail">{event.name}</Text>
        {/* « lieu | type » sur une ligne, comme les cartes du site : le type
            n a plus de pastille. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
          <Text style={[s.eventLocation, { marginTop: 0, color: '#fff', flexShrink: 0, maxWidth: '70%' }]} numberOfLines={1}>{cityLabel(event.location)}</Text>
          <TypesLigne types={typesDeLEvent(event)} styleTexte={[s.eventLocation, { marginTop: 0, color: '#fff' }]} />
        </View>
      </View>
      {onToggleFollow && (
        <TouchableOpacity
          onPress={onToggleFollow}
          hitSlop={10}
          style={{
            position: 'absolute',
            top: 6,
            right: 6,
            width: 40,
            height: 40,
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10,
          }}
        >
          <Svg width={22} height={20} viewBox="-1 -1.5 22.78 20.61" fill={isFollowing ? '#fff' : 'none'} stroke="#fff" strokeWidth={1.8}>
            <Path d="M15.11,0c-1.97,0-3.7,1.01-4.72,2.53-1.02-1.53-2.75-2.53-4.72-2.53C2.54,0,0,2.54,0,5.67c0,3.56,4.8,8.32,7.88,11,1.44,1.26,3.58,1.26,5.02,0,3.07-2.68,7.88-7.44,7.88-11,0-3.13-2.54-5.67-5.67-5.67Z" />
          </Svg>
        </TouchableOpacity>
      )}
    </View>
  );
}

// Carte « A venir » : meme carte que sur le site (accueil, colonne A venir).
// Aplat de la couleur de l event, le jour en grand avec le mois colle dessous,
// un filet plein, puis nom et « lieu · type ». Pas de photo : la date est
// l information. Sans date fixee : « a venir » a la place du jour.
const MOIS_COURTS = ['JANV.', 'FÉVR.', 'MARS', 'AVR.', 'MAI', 'JUIN', 'JUIL.', 'AOÛT', 'SEPT.', 'OCT.', 'NOV.', 'DÉC.'];
export const HAUTEUR_CARTE_A_VENIR = 68;

export function UpcomingCard({ event, onPress, isFollowing, onToggleFollow, style }) {
  const tint = couleurEvent(event);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(event.event_date || ''));
  const jour = m ? String(parseInt(m[3], 10)) : null;
  const mois = m ? MOIS_COURTS[parseInt(m[2], 10) - 1] : null;
  const lieu = cityLabel(event.location);
  const types = typesDeLEvent(event);
  return (
    <View style={[{ height: HAUTEUR_CARTE_A_VENIR, borderRadius: 16, overflow: 'hidden', backgroundColor: tint, justifyContent: 'center' }, style]}>
      <LinearGradient
        colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.14)']}
        start={{ x: 0.45, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      />
      <TouchableOpacity activeOpacity={0.9} onPress={onPress} style={StyleSheet.absoluteFillObject} />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 12, paddingRight: 52 }} pointerEvents="none">
        <View style={{ width: 52, alignItems: 'center', justifyContent: 'center' }}>
          {jour ? (
            <>
              <Text style={{ color: '#fff', fontFamily: 'AVEstiana-Bold', fontSize: 34, lineHeight: lh(34, 34), letterSpacing: -0.7 }} allowFontScaling={false}>{jour}</Text>
              <Text style={{ color: '#fff', fontFamily: 'Montserrat-Bold', fontSize: 11, lineHeight: lh(11, 12, 'Montserrat'), letterSpacing: 0.9, marginTop: 1 }} allowFontScaling={false}>{mois}</Text>
            </>
          ) : (
            <Text style={{ color: '#fff', fontFamily: 'Montserrat-Bold', fontSize: 12, lineHeight: lh(12, 14, 'Montserrat') }} allowFontScaling={false}>à venir</Text>
          )}
        </View>
        <View style={{ width: 2, alignSelf: 'stretch', marginVertical: 4, marginHorizontal: 12, backgroundColor: 'rgba(255,255,255,0.45)' }} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: '#fff', fontFamily: 'Montserrat-Bold', fontSize: 15, lineHeight: lh(15, 20, 'Montserrat') }} numberOfLines={1} ellipsizeMode="tail">{event.name}</Text>
          <Text style={{ color: '#fff', fontFamily: 'Montserrat', fontSize: 12, lineHeight: lh(12, 17, 'Montserrat'), opacity: 0.95 }} numberOfLines={1} ellipsizeMode="tail">
            {[lieu, types.length ? displayEventType(types[0]) : ''].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </View>
      {onToggleFollow && (
        <TouchableOpacity
          onPress={onToggleFollow}
          hitSlop={10}
          style={{ position: 'absolute', top: 14, right: 6, width: 40, height: 40, alignItems: 'center', justifyContent: 'center', zIndex: 10 }}
        >
          <Svg width={22} height={20} viewBox="-1 -1.5 22.78 20.61" fill={isFollowing ? '#fff' : 'none'} stroke="#fff" strokeWidth={1.8}>
            <Path d="M15.11,0c-1.97,0-3.7,1.01-4.72,2.53-1.02-1.53-2.75-2.53-4.72-2.53C2.54,0,0,2.54,0,5.67c0,3.56,4.8,8.32,7.88,11,1.44,1.26,3.58,1.26,5.02,0,3.07-2.68,7.88-7.44,7.88-11,0-3.13-2.54-5.67-5.67-5.67Z" />
          </Svg>
        </TouchableOpacity>
      )}
    </View>
  );
}
