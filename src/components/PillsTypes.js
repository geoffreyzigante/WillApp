// TypesLigne — les types d un event a la suite de la ville : un filet, puis
// les types relies par « & » (« Louviers (27) | Trail & Marche »), bornes a
// deux noms : au-dela, « Trail, Marche +2 » (cf libelleTypes). Les
// pastilles de couleur essayees le 1er dec. ont ete retirees le jour meme.
import React from 'react';
import { View, Text } from 'react-native';
import { libelleTypes } from '../utils/format';

export function TypesLigne({ types, styleTexte, filet = 'rgba(255,255,255,0.45)', hauteur = 13, marge = 10, sansFilet }) {
  if (!Array.isArray(types) || !types.length) return null;
  return (
    <>
      {sansFilet ? null : <View style={{ width: 1, height: hauteur, marginHorizontal: marge, backgroundColor: filet }} />}
      <Text numberOfLines={1} style={[styleTexte, { flexShrink: 1 }]}>{libelleTypes(types)}</Text>
    </>
  );
}
