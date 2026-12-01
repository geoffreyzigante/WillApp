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

import React, { useState, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import { C } from '../constants/colors';
import { lh } from '../constants/typo';
import { Icon } from './Icon';
import { T } from '../constants/tokens';
import { Image as ExpoImage } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { s } from '../constants/styles';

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
  bordManque: '#E8B4BC',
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
          <Text style={[textePastille, !time && { color: V.placeholder }]}>{time || 'Heure'}</Text>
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
        Ta fiche, en direct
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
            {nom || 'Nom de ton event'}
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
          <ChampBouton valeur={time} placeholder="Facultatif" onPress={onHeure} />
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

// « Plus tard si tu veux » : contact, description, photo, replies par defaut.
export function PlusTard({ ouvert, onPress }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ expanded: ouvert }}
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 54, paddingHorizontal: 14, marginTop: 20, backgroundColor: V.ligne, borderRadius: T.rayon.bloc, borderWidth: 1, borderColor: V.filet }}
    >
      <Text style={{ fontFamily: 'Montserrat-SemiBold', fontSize: 15, color: V.texte }}>Plus tard si tu veux</Text>
      <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: 'Montserrat', fontSize: 12.5, color: V.libelle, textAlign: 'right' }}>
        {`Description, contact, photo  ${ouvert ? '⌄' : '›'}`}
      </Text>
    </TouchableOpacity>
  );
}
