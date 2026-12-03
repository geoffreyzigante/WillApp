// Modal profil organisateur : edition prenom/nom + changement mot de passe
// + logout + suppression compte.
//
// Presentation en tiroir de droite, identique a "Mon compte" coureur et au
// menu burger : meme bandeau violet, mêmes sections a plat separees par un
// filet. Avant, cette feuille montait du bas avec des cartes #faf9ff — deux
// langages differents pour la meme fonction selon l espace ou l on etait.

import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, TextInput, ScrollView,
  KeyboardAvoidingView, ActivityIndicator, Alert, Platform, StyleSheet,
  Animated, Dimensions, Easing, Linking,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { PasswordInput } from '../PasswordInput';
import { C } from '../../constants/colors';
import { T } from '../../constants/tokens';
import { authStyles } from '../../constants/formStyles';
import { lh } from '../../constants/typo';

// Meme calcul que « Mon compte » de l espace orga (AccountModal.js, BillingCard).
// Deux sources, deux unites : tier_price_cents = montant debite par Stripe
// (centimes) ; billing_amount = montant saisi par l admin (euros).
function montantEuros(e) {
  if (typeof e?.tier_price_cents === 'number') return e.tier_price_cents / 100;
  return Number(e?.billing_amount || 0);
}
const LIENS_LEGAUX = [
  { label: 'CGU', url: 'https://will-app.com/cgu/' },
  { label: 'Politique de confidentialité', url: 'https://will-app.com/confidentialite/' },
  { label: 'Support', url: 'mailto:hello@will-app.com' },
];

const SCREEN_W = Dimensions.get('window').width;
const DRAWER_W = Math.min(340, Math.round(SCREEN_W * 0.88));

// Memes lignes que le compte coureur : libelle gris, valeur en couleur de
// texte, actions a gauche avec chevron.
function Ligne({ label, value, dernier }) {
  return (
    <View style={[compte.ligne, !dernier && compte.ligneSeparee]}>
      <Text style={compte.ligneLabel}>{label}</Text>
      <Text style={compte.ligneValeur} numberOfLines={1}>{value || '—'}</Text>
    </View>
  );
}

function Action({ label, onPress, ton = 'normal', dernier }) {
  const couleur = ton === 'danger' ? T.couleur.erreur : ton === 'lien' ? C.orga : T.couleur.texte;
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

export function OrganizerProfileMenuModal({ visible, onClose, onBack, organizerSession, organizerApiFetch, onLogout, onUpdate, onDeleteAccount, compteUnifie = false, heroOffset = 0, onTokenRenouvele }) {
  // Transition "axe partage" : ce qui part recule vers la gauche en
  // s effacant, ce qui arrive vient de la droite — la meme grammaire que les
  // grandes apps iOS. Trois choses jouent ensemble et se recouvrent :
  //   le panneau se substitue en fondu (260 ms),
  //   le contenu entre de 28 px avec une echelle a 0,985 (300 ms, decale de
  //   80 ms pour qu on percoive la profondeur),
  //   les lignes du menu s effacent dessous pendant ce temps.
  // Courbes : sortie douce et longue a l aller (0.22,1,0.36,1), plus seche
  // au retour — un aller-retour symetrique fait mou.
  const ENTREE = Easing.bezier(0.22, 1, 0.36, 1);
  const SORTIE = Easing.bezier(0.4, 0, 0.6, 1);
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

  const [editing, setEditing] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [organisation, setOrganisation] = useState('');
  const [telephone, setTelephone] = useState('');
  // Facturation : total du / regle sur tous les events de l orga, lu a l ouverture.
  const [totaux, setTotaux] = useState(null);
  const [busy, setBusy] = useState(false);
  const [changingPwd, setChangingPwd] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [pwdConfirm, setPwdConfirm] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const profile = organizerSession?.profile;

  const submitPwd = async () => {
    setPwdError('');
    if (newPwd !== pwdConfirm) { setPwdError('Les deux nouveaux mots de passe ne correspondent pas.'); return; }
    if (newPwd.length < 8) { setPwdError('Nouveau mot de passe : 8 caractères minimum.'); return; }
    setPwdBusy(true);
    try {
      const r = await organizerApiFetch(`/organizer/change-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ old_password: oldPwd, new_password: newPwd }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) { setPwdError(data.error || 'Erreur'); return; }
      if (data.token) onTokenRenouvele?.(data.token);
      setOldPwd(''); setNewPwd(''); setPwdConfirm('');
      setChangingPwd(false);
      Alert.alert('Mot de passe modifié', data.sessions_revoquees
        ? 'Votre nouveau mot de passe est actif. Les autres appareils ont été déconnectés.'
        : 'Votre nouveau mot de passe est actif.');
    } catch (e) {
      setPwdError(e?.message === 'Session expirée' ? '' : (e?.message || 'Erreur réseau'));
    } finally {
      setPwdBusy(false);
    }
  };

  useEffect(() => {
    if (editing && profile) {
      setFirstName(profile.firstName || '');
      setLastName(profile.lastName || '');
      setOrganisation(profile.organization || '');
      setTelephone(profile.phone || '');
    }
  }, [editing, profile]);

  useEffect(() => {
    if (!visible || !organizerApiFetch) return undefined;
    let annule = false;
    (async () => {
      try {
        const r = await organizerApiFetch('/organizer/my-events');
        const data = r.ok ? await r.json() : null;
        if (annule || !Array.isArray(data)) return;
        let du = 0; let regle = 0; let aCalculer = false;
        for (const e of data) {
          const m = montantEuros(e);
          // Valide, pas encore paye : le montant n existe qu au paiement.
          if (e.billing_status === 'pending_payment') { du += m; if (!m) aCalculer = true; }
          else if (e.billing_status === 'paid') regle += m;
        }
        setTotaux({ du, regle, aCalculer });
      } catch { /* hors ligne : les montants restent « — » */ }
    })();
    return () => { annule = true; };
  }, [visible, organizerApiFetch]);

  const save = async () => {
    setBusy(true);
    try {
      // onUpdate (updateOrganizerProfile) retourne true sur succes : on ne
      // referme le formulaire que dans ce cas. Avant, un echec fermait quand
      // meme et la saisie etait perdue derriere l Alert d erreur.
      const ok = onUpdate
        ? await onUpdate({ firstName, lastName, organization: organisation.trim(), phone: telephone.trim() })
        : false;
      if (ok) setEditing(false);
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

            {profile && !editing && (
              <>
                <View style={drawer.section}>
                  <Text style={drawer.secLabel}>Identité</Text>
                  <Ligne label="Nom" value={[profile.firstName, profile.lastName].filter(Boolean).join(' ') || profile.name} />
                  <Ligne label="Organisation" value={profile.organization || "Pas d'organisation"} dernier />
                </View>
                <View style={drawer.section}>
                  <Text style={drawer.secLabel}>Coordonnées</Text>
                  <Ligne label="Email" value={profile.email} />
                  <Ligne label="Téléphone" value={profile.phone || 'Non renseigné'} />
                  <Ligne label="Mot de passe" value="••••••••" dernier />
                </View>
                <View style={drawer.section}>
                  <Text style={drawer.secLabel}>Facturation</Text>
                  <Ligne label="Montant dû" value={!totaux ? '—' : totaux.aCalculer && !totaux.du ? 'Calculé au paiement' : `${Math.round(totaux.du)} €`} />
                  <Ligne label="Montant réglé" value={totaux ? `${Math.round(totaux.regle)} €` : '—'} dernier />
                </View>
                <View style={drawer.section}>
                  <Text style={drawer.secLabel}>Légal</Text>
                  {LIENS_LEGAUX.map((l, i) => (
                    <Action key={l.label} label={l.label} onPress={() => Linking.openURL(l.url).catch(() => {})} dernier={i === LIENS_LEGAUX.length - 1} />
                  ))}
                </View>
              </>
            )}

            {profile && editing && (
              <View style={drawer.section}>
                <Text style={drawer.secLabel}>Identité</Text>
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
                <TextInput
                  placeholder="Organisation (facultatif)" placeholderTextColor={C.muted}
                  value={organisation} onChangeText={setOrganisation}
                  autoCapitalize="sentences"
                  style={authStyles.input}
                />
                <Text style={[drawer.secLabel, { marginTop: 14 }]}>Coordonnées</Text>
                <TextInput
                  placeholder="Téléphone (06 12 34 56 78)" placeholderTextColor={C.muted}
                  value={telephone} onChangeText={setTelephone}
                  keyboardType="phone-pad"
                  style={authStyles.input}
                />
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TouchableOpacity
                    onPress={() => setEditing(false)}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', backgroundColor: C.orgaClair }}
                  >
                    <Text style={{ color: C.text, fontFamily: 'Montserrat-SemiBold' }}>Annuler</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={save} disabled={busy}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', backgroundColor: C.orga, opacity: busy ? 0.6 : 1 }}
                  >
                    {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontFamily: 'Montserrat-SemiBold' }}>Enregistrer</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {profile && !editing && !changingPwd && (
              <View style={drawer.section}>
                <Action label="Modifier mes infos" onPress={() => setEditing(true)} />
                <Action label="Changer le mot de passe" onPress={() => setChangingPwd(true)} dernier />
              </View>
            )}

            {profile && changingPwd && (
              <View style={drawer.section}>
                <Text style={drawer.secLabel}>Mot de passe</Text>
                <PasswordInput
                  placeholder="Ancien mot de passe" placeholderTextColor={C.muted}
                  value={oldPwd} onChangeText={setOldPwd}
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
                    onPress={() => { setChangingPwd(false); setOldPwd(''); setNewPwd(''); setPwdConfirm(''); setPwdError(''); }}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', backgroundColor: C.orgaClair }}
                  >
                    <Text style={{ color: C.text, fontFamily: 'Montserrat-SemiBold' }}>Annuler</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={submitPwd} disabled={pwdBusy}
                    style={{ flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center', backgroundColor: C.orga, opacity: pwdBusy ? 0.6 : 1 }}
                  >
                    {pwdBusy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontFamily: 'Montserrat-SemiBold' }}>Modifier</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {profile && !editing && !changingPwd && (
              <>
                {/* Compte unique portant les deux espaces : la deconnexion
                    vit cote utilisateur. En sortir ici ne ferait que rouvrir
                    l espace au rafraichissement suivant du profil. */}
                {!compteUnifie ? (
                  <View style={drawer.section}>
                    <Action label="Se déconnecter" onPress={() => { onClose(); onLogout?.(); }} dernier />
                  </View>
                ) : null}
                {onDeleteAccount ? (
                  <View style={[drawer.section, { borderBottomWidth: 0, paddingTop: 24 }]}>
                    <Action label="Supprimer mon compte" ton="danger" onPress={onDeleteAccount} dernier />
                  </View>
                ) : null}
              </>
            )}
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Animated.View>

      <Animated.View style={[drawer.headWrap, { opacity: panelOpacity }]} pointerEvents="box-none">
        <View style={drawer.head} pointerEvents="box-none">
          {(editing || onBack) ? (
            <TouchableOpacity
              onPress={editing ? () => setEditing(false) : onBack}
              hitSlop={12} style={drawer.back}
            >
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path d="M15 18l-6-6 6-6" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
              <Text style={drawer.backText}>{editing ? 'Retour' : 'Menu'}</Text>
            </TouchableOpacity>
          ) : null}
          <View style={{ flex: 1 }} />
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
  hero: {
    paddingTop: 92,
    paddingHorizontal: 18,
    paddingBottom: 22,
    marginBottom: 4,
  },
  heroAvatar: {
    width: 58, height: 58, borderRadius: 29,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden',
    marginBottom: 12,
  },
  heroName: { fontFamily: 'AVEstiana', fontSize: 24, color: '#FFFFFF', lineHeight: lh(24, 27) },
  heroStatus: { fontSize: 12.5, color: 'rgba(255,255,255,0.88)', marginTop: 4 },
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
});

const compte = StyleSheet.create({
  ligne: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingVertical: 11,
  },
  ligneSeparee: { borderBottomWidth: 1, borderBottomColor: T.couleur.filet },
  ligneLabel: { fontFamily: 'Montserrat', fontSize: 14, color: T.couleur.texteDoux },
  ligneValeur: { flex: 1, textAlign: 'right', fontSize: 15, fontFamily: 'Montserrat-SemiBold', color: T.couleur.texte },
  action: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 13,
  },
  actionLabel: { flex: 1, fontSize: 15, fontFamily: 'Montserrat-SemiBold' },
  chevron: { fontFamily: 'Montserrat', fontSize: 18, color: T.couleur.champTexteFantome },
});
