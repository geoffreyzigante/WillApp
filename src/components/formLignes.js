// formLignes — la grammaire des formulaires d event (26/11).
// -----------------------------------------------------------------------
// Partagee par « Modifier mon event » (EditEventSheet) et « Lancer mon
// event » (CreateEventModal, App.js), jumelles du web (CSS « Refonte du
// 26/11 » de will-launch-event-modal.js) et du dashboard (evf-*).
//
// Un bloc = des lignes sur fond #F5F3FA separees d 1 px (le fond du bloc,
// #E9E5F3, passe entre elles). Libelle gris a gauche, valeur a droite, sans
// cadre : c est la maquette validee le 26/11 (maquettes/modifier-event.html).
// Le champ ne prend un fond qu au focus. Une epreuve tient sur UNE ligne :
// son nom, puis trois pastilles blanches (distance, heure, D+).
//
// Ces briques vivent hors des composants : un composant redefini a chaque
// rendu perdrait le focus du champ a chaque frappe.

import React, { useState, useRef, useEffect, useContext } from 'react';
import Svg, { Path } from 'react-native-svg';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import { C } from '../constants/colors';
import { lh } from '../constants/typo';
import { Icon } from './Icon';
import { T } from '../constants/tokens';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { s } from '../constants/styles';
import { TypesLigne } from './PillsTypes';
import { ActivityIndicator } from 'react-native';

// Valeurs de la maquette (evf-* dans dashboard/src/design/styles.css).
export const V = {
  texte: '#1A1426',
  libelle: '#6b6480',
  placeholder: '#a8a2b8',
  // Page en lavande (C.fondApp) : les lignes sont BLANCHES avec un filet gris,
  // comme la fiche d event et l espace orga. Un fond #F5F3FA se confondait
  // avec la page (ecart imperceptible).
  // Meme style que la liste de la fiche d event (reference, decision du 26/11) :
  // lignes blanches, filet #E4E4E7 autour et entre les lignes, rayon 14.
  ligne: '#FFFFFF',
  filet: '#E4E4E7',
  champ: T.couleur.champFond,
  bord: '#E6E1F2',
  bordManque: '#E6B8B4',
  actif: C.orga,
  focus: T.couleur.champFondActif,
};

export function Bloc({ children }) {
  const lignes = React.Children.toArray(children).filter(React.isValidElement);
  const n = lignes.length;
  return (
    <View style={{ backgroundColor: V.filet, borderRadius: T.rayon.bloc, gap: 1, borderWidth: 1, borderColor: V.filet }}>
      {lignes.map((l, i) => React.cloneElement(l, { coinHaut: i === 0, coinBas: i === n - 1 }))}
    </View>
  );
}

export function coins(coinHaut, coinBas) {
  return {
    borderTopLeftRadius: coinHaut ? T.rayon.bloc - 1 : 0, borderTopRightRadius: coinHaut ? T.rayon.bloc - 1 : 0,
    borderBottomLeftRadius: coinBas ? T.rayon.bloc - 1 : 0, borderBottomRightRadius: coinBas ? T.rayon.bloc - 1 : 0,
  };
}

// Texte sous une ligne : aide (gris) ou erreur (rouge), sur toute la largeur.
function SousLigne({ erreur, children }) {
  return (
    <Text style={{ fontFamily: 'Montserrat', fontSize: 12.5, lineHeight: lh(12.5, 17.5, 'Montserrat'), color: erreur ? C.error : V.libelle }}>
      {children}
    </Text>
  );
}

// libelle      : texte gris a gauche (rouge si `manque` ou `erreur`).
// seule        : ligne pleine largeur sans libelle (nom, description).
// libelleDessus: libelle au-dessus du contenu, pleine largeur (puces du type).
// aide, erreur : une ligne de texte sous le contenu, dans la meme ligne.
export function Ligne({ libelle, manque, erreur, aide, libelleDessus, children, coinHaut, coinBas, seule, style }) {
  const rouge = manque || !!erreur;
  const texteLibelle = libelle ? (
    <Text style={[
      { fontFamily: 'Montserrat', fontSize: 14, color: rouge ? C.error : V.libelle },
      libelleDessus ? null : { width: 92 },
    ]}>
      {libelle}
    </Text>
  ) : null;
  const dessous = erreur || aide;
  const empile = libelleDessus || !!dessous;
  const ligneBase = {
    paddingLeft: seule ? 8 : 14, paddingRight: 8,
    backgroundColor: V.ligne,
  };
  if (!empile) {
    return (
      <View style={[ligneBase, {
        flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54,
        paddingVertical: seule ? 8 : 0,
      }, coins(coinHaut, coinBas), style]}>
        {texteLibelle}
        <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
      </View>
    );
  }
  return (
    <View style={[ligneBase, { paddingVertical: libelleDessus ? 12 : 8, gap: libelleDessus ? 10 : 6 }, coins(coinHaut, coinBas)]}>
      {libelleDessus ? (
        <>
          {texteLibelle}
          <View style={style}>{children}</View>
        </>
      ) : (
        <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 38 }, style]}>
          {texteLibelle}
          <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
        </View>
      )}
      {dessous ? (
        <View style={{ paddingLeft: seule ? 6 : 0, paddingRight: 6 }}>
          <SousLigne erreur={!!erreur}>{erreur || aide}</SousLigne>
        </View>
      ) : null}
    </View>
  );
}

export function cadreChamp(actif) {
  // Pas de cadre : la ligne grise suffit a dire « modifiable ». Le fond
  // n apparait qu au focus, pour montrer ou l on ecrit.
  return {
    height: 38, borderRadius: 8, paddingHorizontal: 6,
    backgroundColor: actif ? V.focus : 'transparent',
  };
}

// aGauche : nom de l event, description. Par defaut la valeur est a droite.
export function Champ({ manque, style, onFocus, onBlur, multiline, aGauche, ...props }) {
  const [actif, setActif] = useState(false);
  return (
    <TextInput
      {...props}
      multiline={multiline}
      placeholderTextColor={manque ? C.error : V.placeholder}
      onFocus={(e) => { setActif(true); onFocus?.(e); }}
      onBlur={(e) => { setActif(false); onBlur?.(e); }}
      style={[
        cadreChamp(actif),
        { fontFamily: 'Montserrat', fontSize: 15, color: V.texte, paddingVertical: 0, textAlign: aGauche || multiline ? 'left' : 'right' },
        multiline && { height: undefined, minHeight: 84, paddingTop: 10, paddingBottom: 10, textAlignVertical: 'top' },
        style,
      ]}
    />
  );
}

// Champ qui ouvre un selecteur (type, date, heure) : valeur a droite, et
// l icone (noir orga) qui dit ce qui va s ouvrir.
export function ChampBouton({ valeur, placeholder, manque, onPress, style, centre, icone }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[cadreChamp(false), { flexDirection: 'row', alignItems: 'center', justifyContent: centre ? 'center' : 'flex-end', gap: 8 }, style]}
    >
      <Text
        numberOfLines={1}
        style={{ flexShrink: 1, fontFamily: 'Montserrat', fontSize: 15, color: valeur ? V.texte : (manque ? C.error : V.placeholder) }}
      >
        {valeur || placeholder}
      </Text>
      {icone === 'liste' ? (
        <Text style={{ fontFamily: 'Montserrat', fontSize: 15, color: C.orga, marginTop: -6 }}>⌄</Text>
      ) : icone === 'calendrier' ? (
        <Icon.Calendar size={17} color={C.orga} />
      ) : null}
    </TouchableOpacity>
  );
}

// Pastille blanche d une epreuve : un petit champ, ou un bouton (heure).
const pastille = { height: 32, borderRadius: 8, backgroundColor: V.champ, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' };
const textePastille = { fontFamily: 'Montserrat', fontSize: 14, color: V.texte, paddingVertical: 0 };

// Une epreuve = une ligne : nom a gauche, distance · heure · D+ a droite.
// Largeurs fixes : d une ligne a l autre, les pastilles font des colonnes.
export function LigneEpreuve({
  label, km, time, elevation, placeholderNom, kmManque, erreur, auto, titreAuto, onReset,
  onLabel, onKm, onElevation, onHeure, onRetirer, onBlur, coinHaut, coinBas,
}) {
  // La pastille entiere donne le focus a son champ : le TextInput ne fait que
  // 14 px de large tant qu il est vide, un appui sur « — km » (30 mm de
  // pastille) tombait a cote et ne faisait rien (constate le 30/11).
  const refKm = useRef(null);
  const refDenivele = useRef(null);
  return (
    <Ligne seule erreur={erreur} coinHaut={coinHaut} coinBas={coinBas}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38 }}>
        {/* Un seul champ : le titre tel que le verront les coureurs. Tant qu on
            n y touche pas, il se calcule (gris + « Auto ») ; des qu on tape, c est
            le texte saisi qui s affiche, et « Auto » le ramene. */}
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Champ
            value={auto ? '' : label}
            onChangeText={onLabel}
            onBlur={onBlur}
            aGauche
            placeholder={titreAuto || placeholderNom}
            accessibilityLabel="Titre de l'épreuve"
            autoCapitalize="sentences"
            maxLength={40}
            style={{ fontSize: 14, paddingRight: 58 }}
          />
          {auto ? (
            <View pointerEvents="none" style={{ position: 'absolute', right: 8, borderWidth: 0.5, borderColor: V.placeholder, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 }}>
              <Text style={{ fontFamily: 'Montserrat', fontSize: 10, color: V.libelle }}>Auto</Text>
            </View>
          ) : (
            <TouchableOpacity onPress={onReset} hitSlop={8} accessibilityLabel="Revenir au titre automatique" style={{ position: 'absolute', right: 8, borderWidth: 0.5, borderColor: V.placeholder, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 }}>
              <Text style={{ fontFamily: 'Montserrat', fontSize: 10, color: V.texte }}>↺ Auto</Text>
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => refKm.current?.focus()}
          style={[pastille, { width: 64, gap: 3 }, kmManque && { borderWidth: 1, borderColor: V.bordManque }]}
        >
          <TextInput
            ref={refKm}
            value={km}
            onChangeText={onKm}
            onBlur={onBlur}
            keyboardType="decimal-pad"
            placeholder="—"
            placeholderTextColor={kmManque ? C.error : V.placeholder}
            accessibilityLabel="Distance en km"
            style={[textePastille, { minWidth: 14, maxWidth: 38, textAlign: 'right' }]}
          />
          <Text style={[textePastille, { color: kmManque ? C.error : V.texte }]}>km</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onHeure} activeOpacity={0.7} accessibilityLabel="Heure de départ" style={[pastille, { width: 54 }]}>
          <Text style={[textePastille, !time && { color: V.placeholder }]}>{time ? String(time).replace(':', 'h') : 'Heure'}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => refDenivele.current?.focus()}
          style={[pastille, { width: 54, gap: 2 }]}
        >
          <TextInput
            ref={refDenivele}
            value={elevation}
            onChangeText={onElevation}
            onBlur={onBlur}
            keyboardType="number-pad"
            placeholder="D+"
            placeholderTextColor={V.placeholder}
            accessibilityLabel="Dénivelé positif en mètres"
            style={[textePastille, { minWidth: 18, maxWidth: 38, textAlign: 'center' }]}
          />
          {elevation ? <Text style={textePastille}>m</Text> : null}
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onRetirer}
          hitSlop={8}
          accessibilityLabel="Retirer cette épreuve"
          style={{ width: 20, height: 32, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: 'Montserrat', fontSize: 13, color: V.placeholder }}>✕</Text>
        </TouchableOpacity>
      </View>
    </Ligne>
  );
}

export function TitreSection({ children, premier }) {
  return (
    // Violet de marque, un cran plus gros (demande du 26/11), comme l espace orga.
    <Text style={{ fontFamily: 'AVEstiana', fontSize: 23, lineHeight: lh(23, 28, 'AVEstiana'), color: C.primary, marginTop: premier ? 0 : 28, marginBottom: 12, marginLeft: 4 }}>
      {children}
    </Text>
  );
}

export function Pied({ erreur, children }) {
  return (
    <Text style={{ fontFamily: 'Montserrat', fontSize: 12.5, lineHeight: lh(12.5, 17.5, 'Montserrat'), color: erreur ? C.error : V.libelle, marginTop: 8, marginHorizontal: 4 }}>
      {children}
    </Text>
  );
}

export function AjouterEpreuve({ onPress, coinHaut, coinBas }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={[{ minHeight: 54, justifyContent: 'center', paddingHorizontal: 14, backgroundColor: V.ligne }, coins(coinHaut, coinBas)]}
    >
      <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 15, color: C.orga }}>+ Ajouter une épreuve</Text>
    </TouchableOpacity>
  );
}

// ── Lancer mon event (1er dec.) ───────────────────────────────────────────
// Jumeaux du site (lem-fiche, lem-ep-*, lem-plustard dans
// will-launch-event-modal.js) : memes blocs, memes mots.

// La fiche telle que la verront les coureurs. Teinte neutre tant qu aucune
// epreuve n a de type, puis la couleur du type de la premiere epreuve.
export const TEINTE_ATTENTE = '#C7C7D2';
export function FicheApercu({ nom, date, ville, typeLibelle, teinte, cover, epreuves }) {
  // Meme carte que « Mes events » (OrganizerDashboardScreen) : memes styles,
  // meme photo sur la moitie droite avec fondu vers la couleur. Ce qui n est
  // pas encore saisi s affiche en transparence, sans soulignement.
  const neutre = !teinte;
  const fond = teinte || TEINTE_ATTENTE;
  const encre = neutre ? V.texte : '#fff';
  const vide = { opacity: 0.5 };
  return (
    <View>
      <Text style={{ fontFamily: 'Montserrat', fontSize: 12.5, lineHeight: lh(12.5, 17.5, 'Montserrat'), color: V.libelle, marginHorizontal: 4, marginBottom: 8 }}>
        Votre fiche, en direct
      </Text>
      <View style={{ backgroundColor: fond, borderRadius: 18, overflow: 'hidden' }}>
        {cover ? (
          <>
            <ExpoImage source={{ uri: cover }} style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', right: 0 }} contentFit="cover" transition={200} />
            <LinearGradient
              colors={[fond, fond + '1A']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              locations={[0.5, 1]}
              style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
              pointerEvents="none"
            />
          </>
        ) : null}
        <View style={{ padding: 16, paddingBottom: 18 }}>
          <Text style={[s.eventDate, { letterSpacing: 1.1, opacity: 1, color: encre }, !date && vide]}>
            {date || "DATE DE L'EVENT"}
          </Text>
          <Text numberOfLines={2} style={[s.eventName, { fontSize: 26, lineHeight: lh(26, 28), marginBottom: 4, color: encre }, !nom && vide]}>
            {nom || 'Nom de votre event'}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text numberOfLines={1} style={[s.eventLocation, { marginTop: 0, color: encre, flexShrink: 1 }, !ville && vide]}>
              {ville || 'Ville'}
            </Text>
            {typeLibelle ? (
              <>
                <View style={{ width: 1, height: 13, marginHorizontal: 10, backgroundColor: neutre ? 'rgba(26,20,38,0.35)' : 'rgba(255,255,255,0.45)' }} />
                <Text numberOfLines={1} style={[s.eventLocation, { marginTop: 0, color: encre }]}>{typeLibelle}</Text>
              </>
            ) : null}
          </View>
        </View>
      </View>
      {epreuves.length ? (
        <View style={{ marginTop: 10 }}>
          <Text style={{ fontFamily: 'Montserrat-Bold', fontSize: 14, lineHeight: lh(14, 19, 'Montserrat'), color: V.texte, marginHorizontal: 4 }}>
            {`Programme · ${epreuves.length} épreuve${epreuves.length > 1 ? 's' : ''}`}
          </Text>
          {epreuves.map((e, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 6, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: V.ligne, borderRadius: 10, borderWidth: 1, borderColor: V.filet }}>
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: 'Montserrat-SemiBold', fontSize: 14, lineHeight: lh(14, 19, 'Montserrat'), color: V.texte }}>{e.titre}</Text>
              {e.detail ? <Text numberOfLines={1} style={{ fontFamily: 'Montserrat', fontSize: 12.5, lineHeight: lh(12.5, 17.5, 'Montserrat'), color: V.libelle }}>{e.detail}</Text> : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// Une epreuve = un bloc : son titre calcule, son type en puces, puis des
// lignes libellees (Nom si « Autre », Distance, Heure, D+).
export function BlocEpreuve({
  titre, type, types, libelleType, onType, erreur,
  nom, onNom, km, onKm, time, onHeure, elevation, onElevation, onRetirer,
}) {
  return (
    <View style={{ marginBottom: 8 }}>
      <Bloc>
        <Ligne seule erreur={erreur}>
          <View style={{ paddingHorizontal: 6, paddingTop: 4, paddingBottom: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: titre ? 'Montserrat-Bold' : 'Montserrat-SemiBold', fontSize: 15, lineHeight: lh(15, 20, 'Montserrat'), color: titre ? V.texte : V.libelle }}>
                {titre || 'Nouvelle épreuve'}
              </Text>
              <TouchableOpacity onPress={onRetirer} hitSlop={10} accessibilityRole="button" accessibilityLabel="Retirer cette épreuve">
                <Text style={{ fontFamily: 'Montserrat', fontSize: 12, lineHeight: lh(12, 16, 'Montserrat'), color: V.libelle }}>Retirer ✕</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {types.map((t) => {
                const actif = type === t;
                return (
                  <TouchableOpacity
                    key={t}
                    onPress={() => onType(t)}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityState={{ selected: actif }}
                    style={{ height: 30, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center', backgroundColor: actif ? C.orga : V.champ }}
                  >
                    <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 12.5, color: actif ? '#fff' : V.texte }}>{libelleType(t)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </Ligne>
        {type === 'autre' ? (
          <Ligne libelle="Nom">
            <Champ value={nom} onChangeText={onNom} placeholder="Course des enfants" accessibilityLabel="Nom de l'épreuve" autoCapitalize="sentences" maxLength={40} />
          </Ligne>
        ) : null}
        <Ligne libelle="Distance">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
            <Champ value={km} onChangeText={onKm} keyboardType="decimal-pad" placeholder="21" accessibilityLabel="Distance en km" style={{ flex: 1, paddingRight: 4 }} />
            <Text style={{ fontFamily: 'Montserrat', fontSize: 15, color: V.texte, paddingRight: 6 }}>km</Text>
          </View>
        </Ligne>
        <Ligne libelle="Heure">
          <ChampBouton valeur={time ? String(time).replace(':', 'h') : time} placeholder="Facultatif" onPress={onHeure} />
        </Ligne>
        <Ligne libelle="D+">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end' }}>
            <Champ value={elevation} onChangeText={onElevation} keyboardType="number-pad" placeholder="Facultatif" accessibilityLabel="D+ en mètres" style={{ flex: 1, paddingRight: elevation ? 4 : 6 }} />
            {elevation ? <Text style={{ fontFamily: 'Montserrat', fontSize: 15, color: V.texte, paddingRight: 6 }}>m</Text> : null}
          </View>
        </Ligne>
      </Bloc>
    </View>
  );
}

// « Plus tard si vous voulez » : contact, description, photo, replies par defaut.
export function PlusTard({ ouvert, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ expanded: ouvert }}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 54, paddingHorizontal: 14, marginTop: 20, backgroundColor: V.ligne, borderRadius: T.rayon.bloc, borderWidth: 1, borderColor: V.filet }}
    >
      <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 15, color: V.texte }}>Plus tard si vous voulez</Text>
      <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: 'Montserrat', fontSize: 12.5, color: V.libelle, textAlign: 'right' }}>
        {`Description, contact, photo  ${ouvert ? '⌄' : '›'}`}
      </Text>
    </TouchableOpacity>
  );
}

// ── Lancer mon event · proposition B (1er dec., maquettes/lancer-event-b.html)
// L entete est la carte de l event, telle que dans « Mes events » ; dessous,
// une feuille blanche ou tout se remplit dans des cases lavande, libelle en
// petit au-dessus de la valeur. Jumeaux du site : lem-carte, lem-ep-*.
const LAVANDE = '#F3EEFF';

export function CarteEntete({ nom, date, ville, typeLibelle, teinte, cover, faits, onFermer, haut = 62, note, noteErreur, etatTexte, onNom, onDate, onVille, types }) {
  // Plusieurs types d epreuve : « Ville | Trail | Marche », un filet par type.
  const plusieurs = Array.isArray(types) && types.length > 1;
  // Violet Will tant qu aucune epreuve n a de type (demande du 1er dec.),
  // puis la couleur du type.
  const fond = teinte || C.primary;
  // Une jauge, pas quatre voyants : elle se remplit de gauche a droite, quel
  // que soit le champ rempli (« 1 info sur 4 » allume la 1re barre).
  const nbFaits = (faits || []).filter(Boolean).length;
  const barres = (faits || []).map((_, i) => i < nbFaits);
  const n = barres.filter(Boolean).length;
  const pale = { opacity: 0.5 };
  // La carte se remplit sur place, sans le montrer : elle garde l aspect
  // des cartes de « Mes events ».
  const paleTouche = { opacity: 0.5 };
  const touche = { alignSelf: 'flex-start' };
  return (
    // Aplat, sans grain : comme les cartes de « Mes events ».
    <View style={{ backgroundColor: fond, overflow: 'hidden', paddingHorizontal: 18, paddingTop: haut, paddingBottom: 46 }}>
      {cover ? (
        <>
          <ExpoImage source={{ uri: cover }} style={{ position: 'absolute', top: 0, bottom: 0, left: '45%', right: 0 }} contentFit="cover" transition={200} />
          <LinearGradient
            colors={[fond, fond + '33']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            locations={[0.45, 1]}
            style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
            pointerEvents="none"
          />
        </>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <TouchableOpacity
          onPress={onFermer}
          hitSlop={14}
          accessibilityRole="button"
          accessibilityLabel="Fermer"
          style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: 'Montserrat', color: '#fff', fontSize: 15, lineHeight: lh(15, 18, 'Montserrat') }}>✕</Text>
        </TouchableOpacity>
        {/* Etat de l enregistrement (« Enregistré », ou l erreur) : feuille de modification. */}
        {note ? (
          <Text accessibilityLiveRegion="polite" numberOfLines={2} style={{ flexShrink: 1, fontFamily: noteErreur ? 'Montserrat-SemiBold' : 'Montserrat', fontSize: 12, lineHeight: lh(12, 15, 'Montserrat'), color: '#fff', textAlign: 'right', backgroundColor: noteErreur ? C.error : 'transparent', paddingHorizontal: noteErreur ? 8 : 0, paddingVertical: noteErreur ? 3 : 0, borderRadius: 8, overflow: 'hidden' }}>
            {note}
          </Text>
        ) : null}
      </View>
      {/* La carte se remplit aussi sur place quand on lui donne de quoi
          (creation) : le nom s y ecrit, la date ouvre le calendrier, la
          ville mene au code postal. Cases translucides, comme les carres
          fleches « Modifier → » de Mes events. */}
      {onDate ? (
        <TouchableOpacity onPress={onDate} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Choisir la date" hitSlop={8} style={[touche, { marginTop: 18 }]}>
          <Text style={[s.eventDate, { letterSpacing: 1.1, opacity: 1 }, !date && paleTouche]}>{date || 'DATE'}</Text>
        </TouchableOpacity>
      ) : (
        <Text style={[s.eventDate, { letterSpacing: 1.1, opacity: 1, marginTop: 18 }, !date && pale]}>{date || 'DATE'}</Text>
      )}
      {onNom ? (
        <TextInput
          value={nom || ''}
          onChangeText={onNom}
          placeholder="Nom de votre event"
          placeholderTextColor="rgba(255,255,255,0.5)"
          accessibilityLabel="Nom de l'event"
          autoCapitalize="sentences"
          returnKeyType="done"
          maxLength={80}
          style={[s.eventName, { fontSize: 28, height: 36, paddingVertical: 0, marginBottom: 6 }]}
        />
      ) : (
        <Text numberOfLines={2} style={[s.eventName, { fontSize: 28, lineHeight: lh(28, 30), marginBottom: 6 }, !nom && pale]}>{nom || 'Nom de votre event'}</Text>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {onVille ? (
          <TouchableOpacity onPress={onVille} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Renseigner la ville" hitSlop={8} style={[touche, { flexShrink: 0, maxWidth: '70%' }]}>
            <Text numberOfLines={1} style={[s.eventLocation, { marginTop: 0, color: '#fff' }, !ville && paleTouche]}>{ville || 'Ville'}</Text>
          </TouchableOpacity>
        ) : (
          <Text numberOfLines={1} style={[s.eventLocation, { marginTop: 0, color: '#fff', flexShrink: 0, maxWidth: '70%' }, !ville && pale]}>{ville || 'Ville'}</Text>
        )}
        <TypesLigne types={plusieurs ? types : (typeLibelle ? [typeLibelle] : [])} styleTexte={[s.eventLocation, { marginTop: 0, color: '#fff' }]} />
      </View>
      {barres.length ? (
        // Barre de progression continue : une piste, un remplissage.
        <View style={{ height: 4, borderRadius: 2, marginTop: 16, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' }}>
          <View style={{ width: `${Math.round((nbFaits / barres.length) * 100)}%`, height: 4, borderRadius: 2, backgroundColor: '#fff' }} />
        </View>
      ) : null}
      {barres.length || etatTexte ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' }} />
          <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 13, lineHeight: lh(13, 17, 'Montserrat'), color: '#fff' }}>
            {etatTexte || (n === barres.length ? 'Prêt à être créé' : `Brouillon · ${n} info${n > 1 ? 's' : ''} sur ${barres.length}`)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

// La feuille blanche qui remonte sur la carte.
export const feuilleStyle = { backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, marginTop: -24, paddingHorizontal: 14, paddingTop: 4 };

export function TitreFeuille({ children }) {
  const carte = useContext(DansLaCarte);
  if (carte) {
    // Un filet puis un titre noir, comme les titres de lignes de la carte.
    return (
      <View style={{ borderTopWidth: 1, borderTopColor: V.filet, marginTop: 10, paddingTop: 18, marginBottom: 8 }}>
        <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 15, lineHeight: lh(15, 20, 'Montserrat'), color: V.texte }}>{children}</Text>
      </View>
    );
  }
  return (
    <Text style={{ fontFamily: 'AVEstiana', fontSize: 24, lineHeight: lh(24, 28, 'AVEstiana'), color: C.primary, marginTop: 22, marginBottom: 10, marginLeft: 4 }}>
      {children}
    </Text>
  );
}

export function AideFeuille({ children, erreur }) {
  const carte = useContext(DansLaCarte);
  return (
    <Text style={{ fontFamily: 'Montserrat', fontSize: 12, lineHeight: lh(12, 17, 'Montserrat'), color: erreur ? C.error : V.libelle, marginTop: -2, marginBottom: 10, marginHorizontal: carte ? 0 : 4 }}>
      {children}
    </Text>
  );
}

// Deplie dans la carte de l event (« Infos »), le formulaire prend le style de
// la page : cases blanches au filet, gris neutre, rayon 12 — jumeau des regles
// `.evf-ligne` du site. La creation garde ses cases lavande.
export const DansLaCarte = React.createContext(false);
const GRIS = '#F2F1F4';
const caseCarte = { backgroundColor: V.ligne, borderRadius: 12, borderWidth: 1, borderColor: V.filet, paddingHorizontal: 13, paddingTop: 7, paddingBottom: 8 };
// Le contour passe a 2 px sans deplacer le texte.
const caseCarteActive = { borderWidth: 2, borderColor: C.orga, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 7 };

const caseBase = { backgroundColor: LAVANDE, borderRadius: 14, borderWidth: 2, borderColor: 'transparent', paddingHorizontal: 12, paddingTop: 6, paddingBottom: 7, marginBottom: 8 };
const caseLibelle = { fontFamily: 'Montserrat-Medium', fontSize: 11.5, lineHeight: lh(11.5, 15, 'Montserrat'), color: V.libelle };
const caseValeur = { fontFamily: 'Montserrat-SemiBold', fontSize: 15, color: V.texte };

function SousCase({ erreur, aide }) {
  if (!erreur && !aide) return null;
  return (
    <Text style={{ fontFamily: 'Montserrat', fontSize: 12, lineHeight: lh(12, 16, 'Montserrat'), color: erreur ? C.error : V.libelle, marginTop: 4 }}>
      {erreur || aide}
    </Text>
  );
}

// Une case de saisie : au toucher, elle passe en blanc avec un contour noir.
export function CaseTexte({ libelle, serre, erreur, aide, style, multiline, onFocus, onBlur, inputStyle, refChamp, ...props }) {
  const [actif, setActif] = useState(false);
  const refInterne = useRef(null);
  const ref = refChamp || refInterne;
  const carte = useContext(DansLaCarte);
  return (
    <TouchableOpacity
      activeOpacity={1}
      onPress={() => ref.current?.focus()}
      style={[caseBase, carte && caseCarte, actif && (carte ? caseCarteActive : { backgroundColor: '#fff', borderColor: C.orga }), !actif && !!erreur && { borderColor: V.bordManque }, style]}
    >
      {/* Reduction reservee aux cases etroites : en pleine largeur, iOS rendait le libelle minuscule. */}
      <Text numberOfLines={1} adjustsFontSizeToFit={!!serre} minimumFontScale={0.8} style={caseLibelle}>{libelle}</Text>
      <TextInput
        ref={ref}
        {...props}
        multiline={multiline}
        placeholderTextColor="#9A93AE"
        onFocus={(e) => { setActif(true); onFocus?.(e); }}
        onBlur={(e) => { setActif(false); onBlur?.(e); }}
        style={[caseValeur, { paddingVertical: 0, height: 24 }, multiline && { height: undefined, minHeight: 60, paddingTop: 2, textAlignVertical: 'top' }, inputStyle]}
      />
      <SousCase erreur={erreur} aide={aide} />
    </TouchableOpacity>
  );
}

// Une case qui ouvre un selecteur (date, heure).
export function CaseBouton({ libelle, valeur, placeholder, onPress, erreur, aide, style, icone }) {
  const carte = useContext(DansLaCarte);
  return (
    <TouchableOpacity activeOpacity={0.7} onPress={onPress} style={[caseBase, carte && caseCarte, !!erreur && { borderColor: V.bordManque }, style]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={caseLibelle}>{libelle}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 24 }}>
        <Text numberOfLines={1} style={[caseValeur, { flexShrink: 1 }, !valeur && { color: '#9A93AE', fontFamily: 'Montserrat-Medium' }]}>{valeur || placeholder}</Text>
        {icone === 'calendrier' ? <Icon.Calendar size={16} color={C.orga} /> : null}
      </View>
      <SousCase erreur={erreur} aide={aide} />
    </TouchableOpacity>
  );
}

// Une epreuve = une ligne (point de couleur, titre, detail) ; un appui l ouvre.
export function EpreuveLigne({
  premiere, ouverte, onToggle, titre, numero, detail, couleur, erreur,
  types, type, libelleType, couleurType, onType,
  nom, onNom, km, onKm, time, onHeure, elevation, onElevation, onRetirer, onBlur,
}) {
  // Corbeille : une epreuve remplie demande « Retirer ? » avant de partir.
  const [aConfirmer, setAConfirmer] = useState(false);
  const minuteur = useRef(null);
  useEffect(() => () => clearTimeout(minuteur.current), []);
  const retirer = () => {
    if (titre && !aConfirmer) {
      setAConfirmer(true);
      clearTimeout(minuteur.current);
      minuteur.current = setTimeout(() => setAConfirmer(false), 3000);
      return;
    }
    clearTimeout(minuteur.current);
    setAConfirmer(false);
    onRetirer?.();
  };
  // Des que le type est choisi, la carte prend sa couleur (texte blanc),
  // ouverte ou refermee. Sans type, elle reste lavande.
  const teintee = !!titre && !!couleur;
  const carte = useContext(DansLaCarte);
  const fondVide = carte ? GRIS : LAVANDE;
  return (
    <View style={{ marginBottom: 8 }}>
      {/* Epreuve remplie : une carte lavande (rayon 14), titre plus grand,
          infos sur une deuxieme ligne. Vide : la ligne grise. */}
      <TouchableOpacity
        onPress={onToggle}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityState={{ expanded: ouverte }}
        // Toute epreuve est une carte : lavande sans type (titre gris), a la
        // couleur du type ensuite. Plus de point devant le titre.
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 14, paddingRight: 10, borderRadius: carte ? 12 : 14, backgroundColor: teintee ? couleur : fondVide }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={titre ? 2 : 1} style={{ fontFamily: 'AVEstiana', fontSize: 18, lineHeight: lh(18, 22, 'AVEstiana'), color: teintee ? '#fff' : (titre ? V.texte : '#B5B0C3') }}>
            {titre || `Épreuve ${numero}`}
          </Text>
          {detail ? <Text numberOfLines={1} style={{ fontFamily: 'Montserrat-Medium', fontSize: 13, lineHeight: lh(13, 17, 'Montserrat'), marginTop: 2, color: teintee ? '#fff' : '#4A4460' }}>{detail}</Text> : null}
        </View>
        <TouchableOpacity
          onPress={retirer}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Retirer cette épreuve"
          style={{ minWidth: 32, height: 32, paddingHorizontal: aConfirmer ? 12 : 8, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: aConfirmer ? (teintee ? 'rgba(255,255,255,0.94)' : 'rgba(180,35,24,0.10)') : 'transparent' }}
        >
          {aConfirmer ? (
            <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 13, color: '#B42318' }}>Retirer ?</Text>
          ) : (
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
              <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" stroke={teintee ? 'rgba(255,255,255,0.82)' : '#A9A3BA'} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          )}
        </TouchableOpacity>
        <Text style={{ fontFamily: 'Montserrat', fontSize: 24, lineHeight: lh(24, 28, 'Montserrat'), color: teintee ? '#fff' : '#8D87A1', transform: [{ rotate: ouverte ? '90deg' : '0deg' }] }}>›</Text>
      </TouchableOpacity>
      {ouverte ? (
        <View style={{ paddingTop: 10, paddingBottom: 12 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
            {types.map((t) => {
              const actif = type === t;
              return (
                <TouchableOpacity
                  key={t}
                  onPress={() => onType(t)}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{ selected: actif }}
                  style={{ height: 34, paddingHorizontal: 13, borderRadius: 999, justifyContent: 'center', backgroundColor: actif ? couleurType(t) : fondVide }}
                >
                  <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 12.5, color: actif ? '#fff' : V.texte }}>{libelleType(t)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {erreur ? <AideFeuille erreur>{erreur}</AideFeuille> : null}
          {type === 'autre' ? (
            <CaseTexte libelle="Type d'épreuve" value={nom} onChangeText={onNom} onBlur={onBlur} placeholder="Canicross" autoCapitalize="sentences" maxLength={40} />
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <CaseTexte serre libelle="Distance (km)" value={km} onChangeText={onKm} onBlur={onBlur} keyboardType="decimal-pad" placeholder="21" style={{ flex: 1 }} />
            <CaseBouton libelle="Heure de départ" valeur={time ? String(time).replace(':', 'h') : time} placeholder="09h00" onPress={onHeure} style={{ flex: 1 }} />
            <CaseTexte serre libelle="Dénivelé (m)" value={elevation} onChangeText={onElevation} onBlur={onBlur} keyboardType="number-pad" placeholder="—" style={{ flex: 1 }} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

// Suggestions de communes en tapant la ville : meme route /villes que le
// site et l espace orga. Choisir une pastille remplit ville ET code postal.
export function useSuggestionsVille(apiUrl) {
  const [resultats, setResultats] = useState([]);
  const minuteur = useRef(null);
  const jeton = useRef(0);
  useEffect(() => () => clearTimeout(minuteur.current), []);
  const vider = () => { clearTimeout(minuteur.current); jeton.current += 1; setResultats([]); };
  const chercher = (texte) => {
    clearTimeout(minuteur.current);
    const q = String(texte || '').trim();
    const moi = ++jeton.current;
    if (q.length < 2) { setResultats([]); return; }
    minuteur.current = setTimeout(() => {
      fetch(`${apiUrl}/villes?q=${encodeURIComponent(q)}&limite=8`)
        .then(r => (r.ok ? r.json() : { villes: [] }))
        .then((d) => {
          if (moi !== jeton.current) return;
          setResultats((d?.villes || []).map(c => ({ nom: c.nom, cp: (c.codesPostaux || [])[0] || '' })).filter(it => it.cp));
        })
        .catch(() => { if (moi === jeton.current) setResultats([]); });
    }, 220);
  };
  return { resultats, chercher, vider };
}
export function PastillesVilles({ items, onChoisir }) {
  const carte = useContext(DansLaCarte);
  if (!items?.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingBottom: 8 }}>
      {items.map((it) => (
        <TouchableOpacity
          key={`${it.nom}-${it.cp}`}
          onPress={() => onChoisir(it)}
          accessibilityRole="button"
          style={{ height: 34, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 13, borderRadius: 999, backgroundColor: carte ? GRIS : LAVANDE, maxWidth: '100%' }}
        >
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: 'Montserrat-SemiBold', fontSize: 12.5, color: V.texte }}>{it.nom}</Text>
          <Text style={{ fontFamily: 'Montserrat-Medium', fontSize: 12, color: '#8D87A1' }}>{it.cp}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

// Icone « photo de couverture » de la charte (Communication - WILL/Icones/Photo_Couverture.svg).
export function IconePhoto({ taille = 20, couleur = V.texte }) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 17.61 17.61" fill={couleur}>
      <Path d="M16.21,0H1.4C.62,0,0,.62,0,1.4v14.82c0,.77.62,1.4,1.4,1.4h14.82c.77,0,1.4-.62,1.4-1.4V1.4C17.61.62,16.98,0,16.21,0ZM1.86,3.28c0-.77.62-1.4,1.4-1.4h11.09c.77,0,1.4.62,1.4,1.4v5.16l-2.97-3.15c-.23-.24-.62-.2-.79.09l-3.16,5.3c-.14.24-.46.32-.7.17l-2.87-1.83c-.2-.13-.46-.1-.63.07l-2.75,2.83c0-.06-.02-.13-.02-.19V3.28Z" />
      <Path d="M7.55,3.9c-.88,0-1.59.77-1.59,1.72s.71,1.72,1.59,1.72,1.59-.77,1.59-1.72-.71-1.72-1.59-1.72Z" />
    </Svg>
  );
}

// Champ « photo de couverture », memes visuels que le site : vide, une case
// lavande ; avec une photo, elle se voit en entier et « Changer » tient dans
// une pastille posee dessus.
export function CaseCouverture({ uri, enCours, onPress, bordure = 'transparent' }) {
  const avecPhoto = !!uri;
  const carte = useContext(DansLaCarte);
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={enCours}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={avecPhoto ? 'Changer la photo de couverture' : 'Choisir une photo de couverture'}
      style={{ height: avecPhoto ? 160 : 84, borderRadius: carte ? 12 : 14, backgroundColor: carte ? GRIS : LAVANDE, alignItems: 'center', justifyContent: 'center', marginBottom: 8, overflow: 'hidden', borderWidth: 2, borderColor: bordure }}
    >
      {avecPhoto ? (
        <ExpoImage source={{ uri }} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, opacity: enCours ? 0.35 : 1 }} contentFit="cover" transition={200} />
      ) : null}
      {avecPhoto ? (
        <View style={{ position: 'absolute', right: 10, bottom: 10, height: 36, paddingHorizontal: 14, borderRadius: 999, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 7, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 3 }}>
          {enCours ? <ActivityIndicator size="small" color={C.orga} /> : <IconePhoto taille={16} />}
          <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 13, color: V.texte }}>{enCours ? 'Envoi…' : 'Changer la photo'}</Text>
        </View>
      ) : enCours ? (
        <ActivityIndicator size="small" color={C.orga} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <IconePhoto />
          <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 14, color: V.texte }}>Photo de couverture</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

// Bouton Will : la pilule et son carre fleche.
export function BoutonWill({ libelle, onPress, disabled, busy }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.85} accessibilityRole="button" style={{ flexDirection: 'row', gap: 4, opacity: disabled ? 0.6 : 1 }}>
      <View style={{ flex: 1, height: 50, borderRadius: 16, backgroundColor: C.orga, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
        {busy ? <ActivityIndicator color="#fff" /> : (
          <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: '#fff', fontSize: 15, fontFamily: 'Montserrat-SemiBold' }}>{libelle}</Text>
        )}
      </View>
      <View style={{ width: 50, height: 50, borderRadius: 16, backgroundColor: C.orga, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 19, fontFamily: 'Montserrat-SemiBold', lineHeight: lh(19, 24, 'Montserrat') }}>→</Text>
      </View>
    </TouchableOpacity>
  );
}
