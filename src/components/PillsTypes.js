// PillsTypes — une pastille par type, sur les cartes d event qui en ont
// plusieurs (« Trail », « Marche »). Avec un seul type, la carte garde sa
// ligne « lieu | type » et ce composant ne rend rien.
import React from 'react';
import { View, Text } from 'react-native';

export function PillsTypes({ types, style }) {
  if (!Array.isArray(types) || types.length < 2) return null;
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }, style]}>
      {types.map((t) => (
        <View key={t} style={{ height: 24, paddingHorizontal: 10, borderRadius: 999, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.24)' }}>
          <Text numberOfLines={1} style={{ fontFamily: 'Montserrat-Medium', fontSize: 12, color: '#fff' }}>{t}</Text>
        </View>
      ))}
    </View>
  );
}
