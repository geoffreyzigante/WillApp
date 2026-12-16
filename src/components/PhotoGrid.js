// Grille de thumbnails photos + cellules associees.
//
// PhotoCell : variante avec shared-element transition (measureInWindow)
//   + states errored + favori toggleable inline. Utilisee dans le viewer
//   et l'overlay full-screen.
//
// PhotoGrid : conteneur layout colonnes adaptatives (1-4 selon photos.length
//   ou prop numColumns), placeholder grid si photos vide.
//
// PhotoGridItem : cellule simple (lecture seule favori, mode selection
//   alternatif avec pastille check). Utilisee dans les galeries de events
//   et profile.

import React, { useState, useRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, Dimensions, Animated } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import { C } from '../constants/colors';
import { s } from '../constants/styles';
import { FavStar } from './FavStar';

const { width: SCREEN_W } = Dimensions.get('window');

// Case en attente de son image : elle pulse. Un aplat immobile ne disait pas
// si la photo arrivait ou si l app etait bloquee.
function Pouls() {
  const op = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const boucle = Animated.loop(Animated.sequence([
      Animated.timing(op, { toValue: 1, duration: 650, useNativeDriver: true }),
      Animated.timing(op, { toValue: 0, duration: 650, useNativeDriver: true }),
    ]));
    boucle.start();
    return () => boucle.stop();
  }, [op]);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 12, backgroundColor: '#C9B6FF', opacity: op }} />
  );
}

export const PhotoCell = React.memo(function PhotoCell({ photo, size, onPress, showHeart, isFav, onToggleFav, favIndicator = false }) {
  const [errored, setErrored] = useState(false);
  // Audit coureur 16 -- `errored` n etait jamais remis a false : une cellule
  // recyclee sur une AUTRE photo gardait l icone cassee de la precedente, et
  // une URL qui redevient joignable ne se rechargeait jamais. On repart d un
  // etat propre a chaque changement de photo, et le tap relance le
  // chargement (voir `essai` ci-dessous, qui change la cle de l image).
  const [essai, setEssai] = useState(0);
  useEffect(() => { setErrored(false); setEssai(0); }, [photo?.id, photo?.uri]);
  const cellRef = useRef(null);
  const [chargee, setChargee] = useState(null);
  // size optionnel :
  //   - number  -> carre {width: n, height: n}
  //   - object  -> {width, height} explicites (masonry hauteurs variables)
  //   - absent  -> flex: 1 + aspectRatio: 1 (grid carre dans FlatList)
  const sizeStyle = (() => {
    if (size && typeof size === 'object') return { width: size.width, height: size.height };
    if (typeof size === 'number') return { width: size, height: size };
    return { flex: 1, aspectRatio: 1 };
  })();
  // Wrapping ref + measureInWindow pour shared-element : le caller recoit
  // { x, y, w, h } de la thumb tapee et anime la photo viewer depuis cette
  // position vers le plein ecran.
  const handlePress = () => {
    // Vignette en erreur : le tap ne doit pas ouvrir une photo qui ne
    // s affichera pas, il doit reessayer de la charger.
    if (errored) { setErrored(false); setEssai(n => n + 1); return; }
    if (!onPress) return;
    if (cellRef.current?.measureInWindow) {
      cellRef.current.measureInWindow((x, y, w, h) => onPress({ x, y, w, h }));
    } else {
      onPress(null);
    }
  };
  return (
    <TouchableOpacity
      ref={cellRef}
      style={sizeStyle}
      activeOpacity={0.85}
      onPress={handlePress}
    >
      {/* Bg gris affiche pendant le chargement et en cas d'erreur (fallback) */}
      <View style={{ flex: 1, borderRadius: 12, backgroundColor: C.primaryLight, overflow: 'hidden' }}>
        {!errored && chargee !== `${photo.id}-${essai}` && <Pouls />}
        {!errored && (
          <ExpoImage
            key={`img-${photo.id}-${essai}`}
            source={{ uri: photo.uri }}
            style={{ flex: 1 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            priority="low"
            transition={200}
            recyclingKey={`${photo.id}-${essai}`}
            onLoad={() => setChargee(`${photo.id}-${essai}`)}
            onError={(e) => {
              console.warn('[gallery] image load failed:', photo.uri, e?.error || e);
              setErrored(true);
            }}
          />
        )}
        {errored && (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
              <Path d="M3 16l5-5 4 4 3-3 6 6M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" stroke={C.muted} strokeWidth={1.5} />
            </Svg>
            <Text style={{ color: C.textSoft, fontSize: 9, fontFamily: 'Montserrat-SemiBold' }}>Recharger</Text>
          </View>
        )}
      </View>
      {showHeart && (
        <TouchableOpacity
          onPress={(e) => { e.stopPropagation?.(); onToggleFav?.(); }}
          hitSlop={12}
          style={{ position: 'absolute', top: 6, right: 6 }}
        >
          <FavStar size={18} fill={isFav ? '#fff' : 'none'} stroke="#fff" strokeWidth={1.6} />
        </TouchableOpacity>
      )}
      {favIndicator && !showHeart && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 6, right: 6 }}>
          {/* Le halo est dans le SVG (cf FavStar) : il remplace le drop
              shadow, qui ne dessinait rien sur Android. */}
          <FavStar size={18} fill="#fff" stroke="#fff" strokeWidth={1.4} />
        </View>
      )}
    </TouchableOpacity>
  );
});

export function PhotoGrid({ photos = [], onPress, photoFavoritesSet, onToggleFavorite, selectionMode = false, selectedIds, onTogglePhotoSelect, numColumns }) {
  // Colonnes adaptatives : si numColumns fourni, on utilise (cap 3). Sinon
  // fallback : 1 photo = 1 col, 2 = 2 col, 3+ = 3 col.
  const cols = numColumns != null
    ? Math.max(1, Math.min(numColumns, 3))
    : Math.max(1, Math.min(photos.length || 3, 3));
  const itemSize = (SCREEN_W - 40 - (cols - 1) * 8) / cols;
  const itemStyle = { width: itemSize, height: itemSize, marginBottom: 8 };

  // Last-row fill : si la derniere ligne est incomplete (1 ou 2 items),
  // ces items s'etalent pour remplir la largeur (50/50 ou full).
  const total = photos.length;
  const remainder = (cols === 3 && total > 2) ? total % 3 : 0;
  const lastRowStart = total - remainder;
  const fullW = SCREEN_W - 40;
  const halfW = (fullW - 8) / 2;
  const fullStyle = { width: fullW, height: fullW, marginBottom: 8 };
  const halfStyle = { width: halfW, height: halfW, marginBottom: 8 };
  const styleForIndex = (i) => {
    if (remainder > 0 && i >= lastRowStart) {
      return remainder === 1 ? fullStyle : halfStyle;
    }
    return itemStyle;
  };

  // Si pas de photos : grille de placeholders (cols = 3 par defaut visuel).
  if (photos.length === 0) {
    const phCols = 3;
    const phSize = (SCREEN_W - 40 - (phCols - 1) * 8) / phCols;
    const phStyle = { width: phSize, height: phSize, marginBottom: 8 };
    return (
      <View style={s.grid}>
        {Array.from({ length: 16 }, (_, i) => (
          <View key={`ph-${i}`} style={phStyle}>
            <View style={s.gridPlaceholder} />
          </View>
        ))}
      </View>
    );
  }

  const showHearts = !!onToggleFavorite && !!photoFavoritesSet;

  return (
    <View style={s.grid}>
      {photos.map((p, i) => (
        <PhotoGridItem
          key={p.id || `p-${i}`}
          p={p}
          i={i}
          photos={photos}
          onPress={onPress}
          showHearts={showHearts}
          fav={showHearts && photoFavoritesSet.has(p.id)}
          onToggleFavorite={onToggleFavorite}
          selectionMode={selectionMode}
          selected={!!(selectedIds && selectedIds.has(p.id))}
          onToggleSelect={onTogglePhotoSelect}
          itemStyle={styleForIndex(i)}
        />
      ))}
    </View>
  );
}

// Cellule simple, chacune avec sa propre ref pour shared-element transition
// (caller recoit position absolute pour anime depuis cette thumb).
export function PhotoGridItem({ p, i, photos, onPress, showHearts, fav, onToggleFavorite, selectionMode = false, selected = false, onToggleSelect, itemStyle }) {
  const itemRef = useRef(null);
  const [chargee, setChargee] = useState(null);
  // Audit coureur 16 -- cette cellule-ci n avait ni onError, ni marque
  // visuelle, ni fond : une vignette qui ne chargeait pas laissait un trou
  // blanc indistinguable d une photo claire, et rien ne permettait de
  // reessayer. C est pourtant elle qui rend la grille de « Mes photos ».
  const [errored, setErrored] = useState(false);
  const [essai, setEssai] = useState(0);
  useEffect(() => { setErrored(false); setEssai(0); }, [p?.id, p?.uri]);
  const handlePress = () => {
    if (errored) { setErrored(false); setEssai(n => n + 1); return; }
    if (selectionMode) {
      onToggleSelect?.(p.id);
      return;
    }
    if (!onPress) return;
    if (itemRef.current?.measureInWindow) {
      itemRef.current.measureInWindow((x, y, w, h) => onPress(p, i, photos, { x, y, w, h }));
    } else {
      onPress(p, i, photos, null);
    }
  };
  return (
    <TouchableOpacity
      ref={itemRef}
      style={itemStyle || s.gridItem}
      activeOpacity={0.85}
      onPress={handlePress}
    >
      {/* Fond permanent : il tient la place pendant le chargement et reste
          visible derriere la marque d erreur. */}
      <View pointerEvents="none" style={{
        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
        borderRadius: 12, backgroundColor: C.primaryLight,
      }} />
      {!errored && chargee !== `${p.id}-${essai}` && <Pouls />}
      {!errored ? (
        <ExpoImage
          key={`img-${p.id}-${essai}`}
          source={{ uri: p.uri }}
          style={s.gridImg}
          contentFit="cover"
          cachePolicy="memory-disk"
          priority="low"
          transition={100}
          recyclingKey={`${p.id}-${essai}`}
          onLoad={() => setChargee(`${p.id}-${essai}`)}
          onError={(e) => {
            console.warn('[grid] image load failed:', p.uri, e?.error || e);
            setErrored(true);
          }}
        />
      ) : (
        <View style={[s.gridImg, { alignItems: 'center', justifyContent: 'center', gap: 4 }]}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
            <Path d="M3 16l5-5 4 4 3-3 6 6M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" stroke={C.muted} strokeWidth={1.5} />
          </Svg>
          <Text style={{ color: C.textSoft, fontSize: 9, fontFamily: 'Montserrat-SemiBold' }}>Recharger</Text>
        </View>
      )}
      {/* Etoile favori : indicateur READ-ONLY uniquement pour les photos deja
          mises en favori. Le favoriting se fait uniquement depuis le viewer
          (meme logique que la galerie publique, decision UX 2026-06-03). */}
      {showHearts && fav && !selectionMode && (
        <View pointerEvents="none" style={{ position: 'absolute', top: 6, right: 6 }}>
          <FavStar size={14} fill="#fff" stroke="#fff" strokeWidth={1.4} />
        </View>
      )}
      {/* Mode selection : pastille check en haut-GAUCHE (etoile favori garde
          sa place a droite) + voile violet leger si selected. */}
      {selectionMode && (
        <>
          {selected && (
            <View pointerEvents="none" style={{
              position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
              borderRadius: 12,
              backgroundColor: 'rgba(123,47,255,0.18)',
              borderWidth: 2, borderColor: C.primary,
            }} />
          )}
          <View pointerEvents="none" style={{
            position: 'absolute', top: 6, left: 6,
            width: 22, height: 22, borderRadius: 11,
            alignItems: 'center', justifyContent: 'center',
            backgroundColor: selected ? C.primary : 'rgba(255,255,255,0.7)',
            borderWidth: selected ? 0 : 1.5, borderColor: '#fff',
          }}>
            {selected && (
              <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M20 6L9 17l-5-5" />
              </Svg>
            )}
          </View>
        </>
      )}
    </TouchableOpacity>
  );
}
