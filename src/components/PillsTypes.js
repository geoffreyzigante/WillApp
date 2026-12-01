// TypesLigne — les types d un event a la suite de la ville, chacun precede
// du filet vertical : « Louviers (27) | Trail | Marche ». Les pastilles de
// couleur essayees le 1er dec. ont ete retirees le jour meme (« moche ») :
// on revient au filet d origine, repete pour chaque type.
import React from 'react';
import { View, Text } from 'react-native';

export function TypesLigne({ types, styleTexte, filet = 'rgba(255,255,255,0.45)', hauteur = 13, marge = 10 }) {
  if (!Array.isArray(types) || !types.length) return null;
  return types.map((t) => (
    <React.Fragment key={t}>
      <View style={{ width: 1, height: hauteur, marginHorizontal: marge, backgroundColor: filet }} />
      <Text numberOfLines={1} style={[styleTexte, { flexShrink: 1 }]}>{t}</Text>
    </React.Fragment>
  ));
}
