// PillsTypes — une pastille par type, sur les cartes d event qui en ont
// plusieurs (« Trail », « Marche »). Chaque pastille est a la couleur de son
// type ; un lisere blanc la detache de la carte, qui porte souvent la meme
// couleur que la premiere. Avec un seul type, la carte garde sa ligne
// « lieu | type » et ce composant ne rend rien.
import React from 'react';
import { View, Text } from 'react-native';
import { colorForType } from '../constants/colors';
import { EVENT_TYPES, displayEventType } from '../utils/format';

// « Vélo de route » -> velo -> sa couleur. Le libelle seul ne suffit pas :
// la palette est indexee par slug.
const couleurDuLibelle = (lab) => {
  const l = String(lab || '').toLowerCase().trim();
  const slug = EVENT_TYPES.find((t) => t === l || displayEventType(t).toLowerCase() === l);
  return colorForType(slug || lab);
};

export function PillsTypes({ types, style }) {
  if (!Array.isArray(types) || types.length < 2) return null;
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }, style]}>
      {types.map((t) => (
        <View key={t} style={{ height: 24, paddingHorizontal: 10, borderRadius: 999, justifyContent: 'center', backgroundColor: couleurDuLibelle(t), borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.8)' }}>
          <Text numberOfLines={1} style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 12, color: '#fff' }}>{t}</Text>
        </View>
      ))}
    </View>
  );
}
