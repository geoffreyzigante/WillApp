// Modal profile coureur : edition infos perso (prenom, nom, ville via
// geo.api.gouv.fr), changement mot de passe, vue/retake/suppression selfie,
// suppression donnees faciales (RGPD) et compte.
//
// Audit B12b : geo.api KO/timeout/sans match -> fallback saisie manuelle.

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, TextInput, ScrollView,
  KeyboardAvoidingView, ActivityIndicator, Alert, Platform, StyleSheet,
  Animated, Dimensions,
  Easing, Linking, AppState,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Image as ExpoImage } from 'expo-image';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Notifications from 'expo-notifications';
import { PasswordInput } from '../PasswordInput';
import { C } from '../../constants/colors';
import { T } from '../../constants/tokens';
import { s } from '../../constants/styles';
import { authStyles } from '../../constants/formStyles';
import { lh } from '../../constants/typo';
import { COURBE } from '../../constants/anim';

// Helpers date naissance : ISO yyyy-mm-dd <-> JJ/MM/AAAA pour l'affichage FR.
const formatDobFr = (iso) => {
  if (!iso) return '';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
};
const dateToIso = (d) => {
  if (!d) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// Presentation en tiroir de droite : "Mon compte" s ouvre a la place du
// menu dont il vient, avec un retour vers lui. La feuille qui montait du bas
// donnait l impression d une autre application.
const SCREEN_W = Dimensions.get('window').width;
const DRAWER_W = Math.min(340, Math.round(SCREEN_W * 0.88));
// Carre plein cadre dans la section (largeur du tiroir moins ses marges).
const APERCU_TAILLE = DRAWER_W - 40;

// Ligne d information : libelle a gauche, valeur a droite. Le libelle etait
// en violet pale sur blanc — illisible et bavard ; il passe en gris neutre,
// et c est la valeur qui porte la couleur du texte.
function Ligne({ label, value, dernier }) {
  return (
    <View style={[compte.ligne, !dernier && compte.ligneSeparee]}>
      <Text style={compte.ligneLabel}>{label}</Text>
      <Text style={compte.ligneValeur} numberOfLines={1}>{value || '—'}</Text>
    </View>
  );
}

// Action : meme gabarit que les lignes du menu (libelle a gauche, chevron a
// droite) plutot qu un lien centre. Quatre liens centres de quatre couleurs
// differentes empiles, c est ce qui faisait desordre.
function Action({ label, onPress, ton = 'normal', dernier }) {
  const couleur = ton === 'danger' ? T.couleur.erreur : ton === 'lien' ? C.primary : T.couleur.texte;
  return (
    <TouchableOpacity
      style={[compte.action, !dernier && compte.ligneSeparee]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text style={[compte.actionLabel, { color: couleur }]}>{label}</Text>
      <Text style={compte.chevron}>›</Text>
    </TouchableOpacity>
  );
}

export function ProfileMenuModal({ visible, onClose, onBack, selfieUri, onView, onRetake, onDelete, runnerSession, runnerApiFetch, onLogout, onUpdateProfile, onDeleteAccount, onDeleteFaceData, onTokenRenouvele, uploadState = 'idle', onRetryUpload, heroOffset = 0, onActiverNotifs, organisation = null, onOpenOrganisation }) {
  // Transition "axe partage" : ce qui part recule vers la gauche en
  // s effacant, ce qui arrive vient de la droite — la meme grammaire que les
  // grandes apps iOS. Trois choses jouent ensemble et se recouvrent :
  //   le panneau se substitue en fondu (260 ms),
  //   le contenu entre de 28 px avec une echelle a 0,985 (300 ms, decale de
  //   80 ms pour qu on percoive la profondeur),
  //   les lignes du menu s effacent dessous pendant ce temps.
  // Courbes : sortie douce et longue a l aller (0.22,1,0.36,1), plus seche
  // au retour — un aller-retour symetrique fait mou.
  // Courbes partagees : voir src/constants/anim.js. Elles etaient definies
  // ici, puis recopiees dans BurgerMenuModal -- deux sources pour les memes
  // valeurs, donc deux occasions de diverger.
  const ENTREE = COURBE.entree;
  const SORTIE = COURBE.sortie;
  const [monte, setMonte] = useState(visible);
  const panelOpacity = useRef(new Animated.Value(0)).current;
  const contentX = useRef(new Animated.Value(28)).current;
  const contentScale = useRef(new Animated.Value(0.985)).current;
  const contentOpacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) {
      setMonte(true);
      // Etat de depart force : si une animation precedente a ete coupee par
      // le demontage du menu, ces valeurs seraient restees en route.
      panelOpacity.setValue(0);
      contentX.setValue(28);
      contentScale.setValue(0.985);
      contentOpacity.setValue(0);
    }
    Animated.parallel([
      Animated.timing(panelOpacity, { toValue: visible ? 1 : 0, duration: visible ? 260 : 220, delay: visible ? 0 : 80, easing: visible ? ENTREE : SORTIE, useNativeDriver: true }),
      Animated.timing(contentX, { toValue: visible ? 0 : 28, duration: visible ? 300 : 200, delay: visible ? 80 : 0, easing: visible ? ENTREE : SORTIE, useNativeDriver: true }),
      Animated.timing(contentScale, { toValue: visible ? 1 : 0.985, duration: visible ? 300 : 200, delay: visible ? 80 : 0, easing: visible ? ENTREE : SORTIE, useNativeDriver: true }),
      Animated.timing(contentOpacity, { toValue: visible ? 1 : 0, duration: visible ? 220 : 150, delay: visible ? 80 : 0, easing: visible ? ENTREE : SORTIE, useNativeDriver: true }),
    ]).start(() => { if (!visible) setMonte(false); });
  }, [visible, panelOpacity, contentX, contentScale, contentOpacity]);

  // Apercu du selfie : la photo se deplie DANS la section Selfie, a la
  // largeur du tiroir. La surimpression precedente faisait flotter un carre
  // au milieu de l ecran, a cheval sur le bord du tiroir — et il fallait
  // assombrir tout le reste pour la rendre lisible.
  // Etat des notifications. Sans point d entree explicite, la permission
  // n etait demandee qu au moment du selfie : impossible a rejouer, et
  // l app n apparaissait meme pas dans les reglages iOS (le systeme ne
  // liste une app qu apres sa premiere demande).
  const [notifs, setNotifs] = useState(null); // null = inconnu
  const relireNotifs = useCallback(async () => {
    try {
      const p = await Notifications.getPermissionsAsync();
      setNotifs({ accorde: p.status === 'granted', peutDemander: p.canAskAgain !== false });
    } catch { setNotifs(null); }
  }, []);
  useEffect(() => { if (visible) relireNotifs(); }, [visible, relireNotifs]);
  // Retour des Reglages iOS : l app repasse active -> on relit l etat reel,
  // sinon le Oui/Non afficherait l ancien etat.
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') relireNotifs(); });
    return () => sub.remove();
  }, [visible, relireNotifs]);

  const [apercuSelfie, setApercuSelfie] = useState(false);
  const apercuH = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(apercuH, {
      toValue: apercuSelfie ? APERCU_TAILLE + 14 : 0,
      duration: apercuSelfie ? 280 : 200,
      easing: apercuSelfie ? Easing.bezier(0.22, 1, 0.36, 1) : Easing.bezier(0.4, 0, 0.6, 1),
      useNativeDriver: false,
    }).start();
  }, [apercuSelfie, apercuH]);

  const [editing, setEditing] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [showDobPicker, setShowDobPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [changingPwd, setChangingPwd] = useState(false);
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdConfirm, setPwdConfirm] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState('');

  const profile = runnerSession?.profile;

  const submitPwd = async () => {
    setPwdError('');
    if (newPwd !== pwdConfirm) { setPwdError('Les deux mots de passe ne correspondent pas.'); return; }
    if (newPwd.length < 8) { setPwdError('Mot de passe : 8 caractères minimum.'); return; }
    setPwdBusy(true);
    try {
      const r = await runnerApiFetch(`/runner/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ current_password: currentPwd, new_password: newPwd }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { setPwdError(data.error || 'Erreur'); return; }
      // Le serveur coupe les autres appareils et renouvelle le jeton courant :
      // sans cette reprise, on se deconnecterait soi-meme.
      if (data.token) onTokenRenouvele?.(data.token);
      setCurrentPwd(''); setNewPwd(''); setPwdConfirm('');
      setChangingPwd(false);
      Alert.alert(
        'Mot de passe modifié',
        data.sessions_revoquees
          ? 'Ton nouveau mot de passe est actif. Les autres appareils ont été déconnectés.'
          : 'Ton nouveau mot de passe est actif.',
      );
    } catch (e) {
      // Reseau coupe -> message d apiFetch ; session expiree -> deja annoncee
      // par l alerte globale, on n ajoute pas un faux « Erreur réseau ».
      setPwdError(e?.message === 'Session expirée' ? '' : (e?.message || 'Erreur réseau'));
    } finally {
      setPwdBusy(false);
    }
  };

  useEffect(() => {
    if (editing && profile) {
      setFirstName(profile.firstName || '');
      setLastName(profile.lastName || '');
      setDateOfBirth(profile.dateOfBirth || '');
    }
  }, [editing, profile]);

  const save = async () => {
    setBusy(true);
    try {
      await onUpdateProfile?.({
        firstName,
        lastName,
        dateOfBirth,
      });
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  // Pas de <Modal> ici : sur Android chaque Modal est une FENETRE separee,
  // et en ouvrir une par-dessus une autre fait clignoter celle du dessous le
  // temps que le systeme la compose. Ce panneau est donc une simple couche
  // posee dans la Modal du menu, qui l accueille deja comme enfant.
  if (!monte) return null;

  return (
    <>
      {/* Aucun voile : le menu en dessous assombrit deja l ecran. Le voile
          leger qu il y avait ici couvrait AUSSI le tiroir — desormais
          transparent — et grisait le fond de la carte. Il ne reste qu une
          zone tactile invisible pour fermer en tapant a cote. */}
      <TouchableOpacity
        style={StyleSheet.absoluteFillObject}
        activeOpacity={1}
        onPress={editing ? () => setEditing(false) : onClose}
      />

      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        style={[drawer.panel, { top: heroOffset || 228, opacity: panelOpacity }]}
      >
        {/* Clavier iOS : le ScrollView ci-dessous porte
            automaticallyAdjustKeyboardInsets, le mecanisme natif, qui compense
            deja le clavier ET fait defiler jusqu au champ focalise. Un
            behavior="padding" ici compensait une seconde fois : le champ
            sortait par le haut de l ecran. Android garde 'height', ou l inset
            natif n existe pas. Voir CLAUDE.md, « Clavier iOS ». */}
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? undefined : 'height'}
          style={{ flex: 1 }}
        >

            <ScrollView
              keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 40 }}
            >
              <Animated.View style={{ flex: 1, opacity: contentOpacity, transform: [{ translateX: contentX }, { scale: contentScale }] }}>

              {/* Bloc Selfie */}
              {profile && (
                <View style={drawer.section}>
                  <Text style={drawer.secLabel}>Selfie</Text>
                  <View style={compte.selfieLigne}>
                    <Text style={compte.ligneValeur2}>
                      {selfieUri ? 'Enregistré' : 'Pas encore de selfie'}
                    </Text>
                    <View style={{ flex: 1 }} />
                    {!selfieUri ? (
                      <TouchableOpacity onPress={onRetake}>
                        <Text style={compte.lien}>Ajouter</Text>
                      </TouchableOpacity>
                    ) : (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        <TouchableOpacity onPress={() => setApercuSelfie((v) => !v)}>
                          <Text style={compte.lien}>{apercuSelfie ? 'Masquer' : 'Voir'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={onRetake}>
                          <Text style={compte.lien}>Remplacer</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                  {selfieUri ? (
                    <Animated.View style={[compte.apercu, { height: apercuH }]}>
                      <ExpoImage
                        source={{ uri: selfieUri }}
                        style={compte.apercuImage}
                        contentFit="cover"
                        cachePolicy="memory-disk"
                      />
                    </Animated.View>
                  ) : null}

                  {selfieUri && uploadState === 'failed' && (
                    <TouchableOpacity onPress={onRetryUpload} style={{ marginTop: 8 }}>
                      <Text style={{ color: T.couleur.erreur, fontFamily: 'Montserrat-SemiBold', fontSize: 12 }}>
                        Échec envoi · Réessayer
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              {/* Bloc Infos */}
              {profile && !editing && (
                <View style={drawer.section}>
                  <Text style={drawer.secLabel}>Mes infos</Text>
                  <Ligne label="Prénom" value={profile.firstName} />
                  <Ligne label="Nom" value={profile.lastName} />
                  <Ligne label="Email" value={profile.email} />
                  <Ligne label="Date de naissance" value={formatDobFr(profile.dateOfBirth)} dernier />
                </View>
              )}

              {/* Bloc Edition */}
              {profile && editing && (
                <View style={drawer.section}>
                  <TextInput
                    placeholder="Prénom" placeholderTextColor={C.muted}
                    value={firstName} onChangeText={setFirstName}
                    style={authStyles.input}
                  />
                  <TextInput
                    placeholder="Nom" placeholderTextColor={C.muted}
                    value={lastName} onChangeText={setLastName}
                    style={authStyles.input}
                  />
                  <TouchableOpacity
                    onPress={() => setShowDobPicker(true)}
                    style={[authStyles.input, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
                  >
                    <Text style={{ fontFamily: 'Montserrat', color: dateOfBirth ? C.text : C.muted, fontSize: 15 }}>
                      {dateOfBirth ? formatDobFr(dateOfBirth) : 'Date de naissance'}
                    </Text>
                    <Text style={{ fontFamily: 'Montserrat', color: C.textSoft, fontSize: 12 }}>Modifier</Text>
                  </TouchableOpacity>
                  {showDobPicker && (
                    <DateTimePicker
                      value={dateOfBirth ? new Date(dateOfBirth) : new Date(2000, 0, 1)}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                      maximumDate={new Date()}
                      onChange={(event, selectedDate) => {
                        if (Platform.OS === 'android') setShowDobPicker(false);
                        if (selectedDate) setDateOfBirth(dateToIso(selectedDate));
                      }}
                    />
                  )}
                  {Platform.OS === 'ios' && showDobPicker && (
                    <TouchableOpacity
                      onPress={() => setShowDobPicker(false)}
                      style={{ alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 16, marginBottom: 8 }}
                    >
                      <Text style={{ color: C.primary, fontFamily: 'Montserrat-SemiBold', fontSize: 14 }}>OK</Text>
                    </TouchableOpacity>
                  )}

                  {/* Notifications : etat systeme, pas un simple switch.
                      Oui -> seuls les Reglages iOS peuvent couper ; Non ->
                      nouvelle demande (ou Reglages si deja refusee). */}
                  <View style={[compte.selfieLigne, { paddingVertical: 11 }]}>
                    <Text style={compte.ligneLabel}>Notifications</Text>
                    <View style={{ flex: 1 }} />
                    <Text style={compte.ligneValeur2}>{notifs?.accorde ? 'Oui' : 'Non'}</Text>
                    <TouchableOpacity
                      style={{ marginLeft: 14 }}
                      onPress={async () => {
                        if (notifs?.accorde) { Linking.openSettings(); return; }
                        await onActiverNotifs?.();
                        relireNotifs();
                      }}
                    >
                      <Text style={compte.lien}>{notifs?.accorde ? 'Désactiver' : 'Activer'}</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <TouchableOpacity
                      onPress={() => setEditing(false)}
                      style={{ flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', backgroundColor: C.fondApp }}
                    >
                      <Text style={{ color: C.text, fontFamily: 'Montserrat-SemiBold' }}>Annuler</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={save} disabled={busy}
                      style={{ flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', backgroundColor: C.primary, opacity: busy ? 0.6 : 1 }}
                    >
                      {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontFamily: 'Montserrat-SemiBold' }}>Enregistrer</Text>}
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {/* Un seul compte Will : l organisation (structure, telephone) se
                  lit et se modifie ici, plus dans un « Mon compte » organisateur
                  a part. Ce bloc n apparait que si le compte porte le role
                  organisateur (meme regle que le site). */}
              {profile && !editing && !changingPwd && organisation ? (
                <View style={drawer.section}>
                  <Text style={drawer.secLabel}>Organisation</Text>
                  <Ligne label="Structure" value={organisation.structure || "Pas d'organisation"} />
                  <Ligne label="Téléphone" value={organisation.phone || 'Non renseigné'} dernier />
                  {onOpenOrganisation ? (
                    <Action label="Modifier mon organisation" onPress={onOpenOrganisation} ton="lien" dernier />
                  ) : null}
                </View>
              ) : null}

              {profile && !editing && !changingPwd && (
                <View style={drawer.section}>
                  <Text style={drawer.secLabel}>Notifications</Text>
                  <View style={compte.selfieLigne}>
                    <Text style={compte.ligneValeur2}>
                      {notifs?.accorde ? 'Oui' : 'Non'}
                    </Text>
                  </View>
                  <Text style={compte.aide}>
                    On te prévient quand une photo de toi arrive, une seule fois par série.
                    Modifiable via « Modifier mes infos ».
                  </Text>
                </View>
              )}

              {profile && !editing && !changingPwd && (
                <View style={drawer.section}>
                  <Text style={drawer.secLabel}>Réglages</Text>
                  <Action label="Modifier mes infos" onPress={() => setEditing(true)} dernier />
                  <Action label="Modifier mon mot de passe" onPress={() => setChangingPwd(true)} dernier />
                </View>
              )}

              {profile && changingPwd && (
                <View style={drawer.section}>
                  <Text style={{ color: C.text, fontSize: 14, fontFamily: 'Montserrat-SemiBold', marginBottom: 10 }}>
                    Changer mon mot de passe
                  </Text>
                  <PasswordInput
                    placeholder="Mot de passe actuel" placeholderTextColor={C.muted}
                    value={currentPwd} onChangeText={setCurrentPwd}
                    style={authStyles.input}
                  />
                  <PasswordInput
                    placeholder="Nouveau mot de passe (8 car. min)" placeholderTextColor={C.muted}
                    value={newPwd} onChangeText={setNewPwd}
                    style={authStyles.input}
                  />
                  <PasswordInput
                    placeholder="Confirmer le nouveau" placeholderTextColor={C.muted}
                    value={pwdConfirm} onChangeText={setPwdConfirm}
                    style={authStyles.input}
                  />
                  {pwdError ? <Text style={{ fontFamily: 'Montserrat', color: T.couleur.erreur, fontSize: 12, marginTop: 4 }}>{pwdError}</Text> : null}
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    <TouchableOpacity
                      onPress={() => { setChangingPwd(false); setCurrentPwd(''); setNewPwd(''); setPwdConfirm(''); setPwdError(''); }}
                      style={{ flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', backgroundColor: C.fondApp }}
                    >
                      <Text style={{ color: C.text, fontFamily: 'Montserrat-SemiBold' }}>Annuler</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={submitPwd} disabled={pwdBusy}
                      style={{ flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', backgroundColor: C.primary, opacity: pwdBusy ? 0.6 : 1 }}
                    >
                      {pwdBusy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontFamily: 'Montserrat-SemiBold' }}>Modifier</Text>}
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {profile && !editing && !changingPwd && (
                <>
                  <View style={drawer.section}>
                    <Action label="Se déconnecter" onPress={() => { onClose(); onLogout?.(); }} dernier />
                  </View>

                  {/* Actions irreversibles, groupees et annoncees comme
                      telles : dispersees dans la page et soulignees, elles
                      criaient plus fort que le reste. */}
                  {/* Audit coureur 9 -- trois actions rouges dont deux
                      indiscernables. Elles ne font pas la meme chose cote
                      serveur : DELETE /runner/selfie retire la photo de
                      reference, DELETE /runner/face-data retire la photo ET
                      l empreinte faciale enregistree sur tous les events.
                      « Effacer mon empreinte faciale » est desormais la
                      SEULE formulation pour ce geste-la, ici comme dans les
                      alertes de confirmation. */}
                  <View style={[drawer.section, { borderBottomWidth: 0, paddingTop: 24 }]}>
                    {selfieUri ? (
                      <Action label="Supprimer mon selfie" ton="danger" onPress={onDelete} dernier />
                    ) : null}
                    {selfieUri ? (
                      <Text style={{ fontFamily: 'Montserrat', color: C.textSoft, fontSize: 11, lineHeight: 15, marginTop: -4, marginBottom: 14 }}>
                        Retire ta photo de référence. Will arrête de te reconnaître sur les nouvelles photos.
                      </Text>
                    ) : null}
                    {onDeleteFaceData ? (
                      <Action label="Effacer mon empreinte faciale" ton="danger" onPress={onDeleteFaceData} dernier />
                    ) : null}
                    {onDeleteFaceData ? (
                      <Text style={{ fontFamily: 'Montserrat', color: C.textSoft, fontSize: 11, lineHeight: 15, marginTop: -4, marginBottom: 14 }}>
                        Efface aussi l'empreinte déjà enregistrée sur tous les events. Définitif.
                      </Text>
                    ) : null}
                    {onDeleteAccount ? (
                      <Action label="Supprimer mon compte" ton="danger" onPress={onDeleteAccount} dernier />
                    ) : null}
                  </View>
                </>
              )}

              </Animated.View>
            </ScrollView>
        </KeyboardAvoidingView>
      </Animated.View>

      <Animated.View style={[drawer.headWrap, { opacity: panelOpacity }]} pointerEvents="box-none">
        <View style={drawer.head} pointerEvents="box-none">
          <TouchableOpacity
            onPress={editing ? () => setEditing(false) : (onBack || onClose)}
            hitSlop={12} style={drawer.back}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <Path d="M15 18l-6-6 6-6" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
            <Text style={drawer.backText}>{editing ? 'Retour' : 'Menu'}</Text>
          </TouchableOpacity>
          {/* En edition, pas de croix : fermer tout le menu d ici perdait
              la saisie en cours. Retour d abord, fermer ensuite. */}
          {!editing && (
            <TouchableOpacity onPress={onClose} hitSlop={12} style={drawer.close} accessibilityLabel="Fermer">
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                <Path d="M6 6l12 12M18 6L6 18" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" />
              </Svg>
            </TouchableOpacity>
          )}
        </View>
      </Animated.View>

    </>
  );
}

const drawer = StyleSheet.create({
  // Panneau sans fond ni ombre : il se pose DANS le tiroir du menu, dont il
  // reprend le blanc translucide et le bandeau. Lui redonner un fond
  // empilait deux blancs — d ou l aplat blanc au premier tap.
  // Le panneau demarre SOUS le bandeau du menu (top = sa hauteur) et coupe
  // ce qui deborde : sinon le contenu defilait par-dessus le violet, qui lui
  // ne bouge pas puisqu il appartient au menu.
  panel: {
    position: 'absolute',
    right: 0, bottom: 0,
    width: DRAWER_W,
    overflow: 'hidden',
    // Le tiroir du menu porte elevation:32 ; sur Android l elevation prime
    // sur l ordre de l arbre, il faut donc passer au-dessus explicitement.
    zIndex: 10,
    elevation: 40,
  },
  headWrap: {
    position: 'absolute',
    top: 0, right: 0,
    width: DRAWER_W,
    zIndex: 11,
    elevation: 41,
  },
  // Entete posee PAR-DESSUS le bandeau : celui-ci monte jusqu au bord haut
  // du tiroir, comme dans le menu. Avant, la barre retour/fermer poussait le
  // violet 100 px plus bas et laissait une bande blanche en haut.
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 46,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 6 },
  backText: { color: '#FFFFFF', fontSize: 15, fontFamily: 'Montserrat-SemiBold' },
  close: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
  },

  // Bandeau identique a celui du menu : les deux ecrans se lisent comme un
  // seul endroit. Il deborde les marges du contenu.
  hero: {
    paddingTop: 92,
    paddingHorizontal: 18,
    paddingBottom: 22,
    marginBottom: 4,
  },
  heroAvatarWrap: { width: 58, height: 58, marginBottom: 12 },
  heroAvatar: {
    width: 58, height: 58, borderRadius: 29,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden',
  },
  heroSelfie: { width: '100%', height: '100%' },
  heroName: { fontFamily: 'AVEstiana', fontSize: 24, color: '#FFFFFF', lineHeight: lh(24, 27) },
  heroStatus: { fontSize: 12.5, color: 'rgba(255,255,255,0.88)', marginTop: 4 },

  // Sections a plat : les cartes #faf9ff empilaient un aplat par groupe sur
  // un fond deja clair, sans rien separer de plus qu un filet.
  section: {
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: T.couleur.filet,
  },
  secLabel: {
    fontSize: 11, fontFamily: 'Montserrat-SemiBold', letterSpacing: 1.1,
    textTransform: 'uppercase', color: T.couleur.texteDoux,
    marginBottom: 10,
  },
  rowLabel: { fontSize: 15, fontFamily: 'Montserrat-SemiBold', color: T.couleur.texte },
});

const compte = StyleSheet.create({
  ligne: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 11,
  },
  ligneSeparee: { borderBottomWidth: 1, borderBottomColor: T.couleur.filet },
  ligneLabel: { fontFamily: 'Montserrat', fontSize: 14, color: T.couleur.texteDoux },
  ligneValeur: { flex: 1, textAlign: 'right', fontSize: 15, fontFamily: 'Montserrat-SemiBold', color: T.couleur.texte },
  ligneValeur2: { fontSize: 15, fontFamily: 'Montserrat-SemiBold', color: T.couleur.texte },
  selfieLigne: { flexDirection: 'row', alignItems: 'center' },
  lien: {
    color: C.primary, fontFamily: 'Montserrat-SemiBold', fontSize: 13,
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: T.couleur.primaireClair, borderRadius: 999,
    paddingVertical: 7, paddingHorizontal: 14, overflow: 'hidden',
  },
  aide: { fontFamily: 'Montserrat', marginTop: 8, fontSize: 12.5, lineHeight: 17, color: T.couleur.texteDoux },
  action: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 13,
  },
  actionLabel: { flex: 1, fontSize: 15, fontFamily: 'Montserrat-SemiBold' },
  chevron: { fontFamily: 'Montserrat', fontSize: 18, color: T.couleur.champTexteFantome },

  // Le retrait de 14 px vit DANS le conteneur (qui est masque a hauteur 0),
  // sinon il laissait un trou sous la ligne quand l apercu est ferme.
  apercu: {
    width: APERCU_TAILLE,
    overflow: 'hidden',
  },
  apercuImage: {
    width: APERCU_TAILLE, height: APERCU_TAILLE,
    marginTop: 14,
    borderRadius: 18,
  },
});
