// Les filtres de la galerie d un event : la course, puis le poste.
//
// MEME STRUCTURE QUE LE SITE (website/event/index.html, buildRaceDropdown et
// updateKmRow, 8 dec. 2026) — Geoffrey compare les deux ecran contre ecran :
//
//   - Une seule course : ce n est pas un choix, c est un TITRE. Son nom
//     au-dessus d une rangee unique : « Tous les postes », les postes, puis
//     « Divers » s il y en a. Puces de niveau 1.
//   - Plusieurs courses : rangee 1 = « Tous » et chaque course (Divers
//     compris). Sous une course choisie, rangee 2 = ses postes, en
//     SOUS-NIVEAU de la charte (30 x 10, fond lavande, actif cercle de
//     primaire). Deux rangees au meme violet plein se lisaient comme un seul
//     niveau.
//   - Pas de nombres sur les puces : ils brouillaient la lecture.
//
// Les bords d une rangee qui defile s effacent en fondu, a gauche des qu on
// a defile, a droite tant qu il reste des puces (meme regle que le site).
//
// Avant l event, la meme rangee sert de fiche des courses (`inerte`) : deux
// lignes, nom puis horaire et denivele, rien de cliquable.

import React, { useRef, useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Animated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { C, teintesFiltres } from '../constants/colors';
import { T } from '../constants/tokens';

// Les deux niveaux, a la couleur de l event (Geoffrey, 8 dec. 2026) : voir
// teintesFiltres(). Sans teinte, les valeurs de la charte (violet).
function niveaux(teinte) {
  const t = teintesFiltres(teinte);
  return {
    // Pastille de la charte : 38 x 12. Fond = teinte a 14 %, plein actif.
    1: {
      police: 'Montserrat-SemiBold',
      taille: 13,
      hauteur: T.hauteur.pastille,
      rayon: T.rayon.pastille,
      padH: 14,
      fond: t.fond,
      // Puce inactive : texte a la couleur de l event (Geoffrey, 8 dec. 2026).
      texte: t.texte,
      fondActif: t.actif,
      texteActif: '#fff',
      contourActif: null,
    },
    // Sous-niveau de la charte : 30 x 10, fond garde a l etat actif,
    // contour de 1,5 (Geoffrey, 8 dec. 2026).
    2: {
      police: 'Montserrat-SemiBold',
      taille: 12,
      hauteur: T.hauteur.pastilleSousNiveau,
      rayon: T.rayon.pastilleSousNiveau,
      padH: 11,
      fond: t.fond2,
      texte: t.texte2,
      fondActif: t.fond2,
      texteActif: t.texte2,
      contourActif: t.actif,
    },
  };
}

const FONDU = 36;

function Puce({ libelle, sous, actif, n, inerte = false, onPress, dernier }) {
  const deuxLignes = !!sous;
  const Enveloppe = inerte ? View : TouchableOpacity;
  const propsTactiles = inerte ? {} : {
    onPress: () => {
      try { Haptics?.selectionAsync?.(); } catch {}
      onPress();
    },
    activeOpacity: 0.75,
    accessibilityRole: 'button',
    accessibilityState: { selected: actif },
  };
  return (
    <Enveloppe
      {...propsTactiles}
      style={{
        height: deuxLignes ? undefined : n.hauteur,
        paddingHorizontal: n.padH,
        // Fiche des courses (deux lignes) : 10 de marge verticale, sinon le
        // texte touchait les bords (user 2026-10-26).
        paddingVertical: deuxLignes ? 10 : 0,
        borderRadius: n.rayon,
        // Fiche des courses (`inerte`) : rien a toucher, donc neutre, pour ne
        // pas ressembler a un filtre (14 dec. 2026).
        backgroundColor: inerte ? '#fff' : actif ? n.fondActif : n.fond,
        // Contour toujours present, transparent au repos : la puce ne change
        // pas de largeur en devenant active.
        borderWidth: n.contourActif ? 1.5 : 0,
        borderColor: actif && n.contourActif ? n.contourActif : 'transparent',
        alignItems: deuxLignes ? 'flex-start' : 'center',
        justifyContent: 'center',
        marginRight: dernier ? 0 : 8,
      }}
    >
      <Text style={{ fontFamily: n.police, fontSize: n.taille, color: inerte ? T.couleur.texte : actif ? n.texteActif : n.texte }}>
        {libelle}
      </Text>
      {deuxLignes ? (
        <Text
          style={{
            fontFamily: 'Montserrat-Medium',
            fontSize: n.taille - 1.5,
            marginTop: 1,
            color: C.textSoft,
          }}
        >
          {sous}
        </Text>
      ) : null}
    </Enveloppe>
  );
}

// Un fondu de bord, qui apparait et disparait en 200 ms.
function Fondu({ cote, visible }) {
  const o = useRef(new Animated.Value(visible ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(o, { toValue: visible ? 1 : 0, duration: 200, useNativeDriver: true }).start();
  }, [visible]);
  const gauche = cote === 'g';
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, bottom: 0, width: FONDU, opacity: o, [gauche ? 'left' : 'right']: 0 }}
    >
      <LinearGradient
        colors={gauche ? [C.fondApp, `${C.fondApp}00`] : [`${C.fondApp}00`, C.fondApp]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={{ flex: 1 }}
      />
    </Animated.View>
  );
}

function Rangee({ items, actif, n, onChange, padH, inerte = false }) {
  const [largeur, setLargeur] = useState(0);
  const [contenu, setContenu] = useState(0);
  const [x, setX] = useState(0);
  const max = contenu - largeur;
  return (
    <View onLayout={e => setLargeur(e.nativeEvent.layout.width)}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: padH }}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={w => setContenu(w)}
        onScroll={e => setX(e.nativeEvent.contentOffset.x)}
        scrollEventThrottle={32}
      >
        {items.map((it, i) => (
          <Puce
            key={String(it.key)}
            libelle={it.label}
            sous={it.sous}
            actif={!inerte && String(it.key) === String(actif)}
            n={n}
            inerte={inerte}
            dernier={i === items.length - 1}
            onPress={() => onChange(it.key)}
          />
        ))}
      </ScrollView>
      <Fondu cote="g" visible={max > 1 && x > 1} />
      <Fondu cote="d" visible={max > 1 && x < max - 1} />
    </View>
  );
}

export function FiltresGalerie({
  // Une seule course : son nom, en titre au-dessus de la rangee des postes.
  titre = null,
  courses = [],
  postes = [],
  courseActive = 'all',
  posteActif = 'all',
  onCourse,
  onPoste,
  padH = 20,
  inerte = false,
  // Couleur de l event : les puces la prennent (fond, texte, actif).
  teinte = null,
}) {
  const N = niveaux(teinte);
  if (inerte) {
    if (courses.length < 1) return null;
    return (
      <View style={{ backgroundColor: C.fondApp, paddingTop: 8, paddingBottom: 8 }}>
        <Rangee items={courses} n={N[1]} padH={padH} inerte />
      </View>
    );
  }

  const avecCourses = courses.length >= 2;
  const avecPostes = postes.length >= 2;
  if (!titre && !avecCourses && !avecPostes) return null;

  return (
    // Titre de l epreuve : il appartient a ses puces (plus d air au-dessus).
    <View style={{ backgroundColor: C.fondApp, paddingTop: titre ? 6 : 8, paddingBottom: 8 }}>
      {titre ? (
        <Text
          numberOfLines={1}
          style={{
            fontFamily: 'Montserrat-SemiBold',
            fontSize: T.typo.champ?.taille || 15,
            color: T.couleur.texte,
            paddingHorizontal: padH,
            marginBottom: avecCourses || avecPostes ? 12 : 0,
          }}
        >
          {titre}
        </Text>
      ) : null}

      {avecCourses ? (
        <Rangee items={courses} actif={courseActive} n={N[1]} onChange={onCourse} padH={padH} />
      ) : null}

      {avecPostes ? (
        <View style={{ marginTop: avecCourses ? 10 : 0 }}>
          <Rangee
            items={postes}
            actif={posteActif}
            n={N[avecCourses ? 2 : 1]}
            onChange={onPoste}
            padH={padH}
          />
        </View>
      ) : null}
    </View>
  );
}
