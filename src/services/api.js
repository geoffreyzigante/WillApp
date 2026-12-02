// Endpoints worker -- regroupement des fetch() typiquement non-authenticated
// ou avec injection runnerApiFetch (Bearer auto).
//
// Le pattern { status, error } sur les retours non-OK permet au caller de
// distinguer rate-limit (429) de PIN incorrect (401) et d'afficher le
// message adapte.

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { API_URL } from '../constants/api';

// Audit B14 -- Wrapper fetch qui :
// 1) Detecte les erreurs reseau (fetch throw : TypeError "Network request
//    failed" sur RN) et les normalise en Error("Connexion impossible.
//    Verifie ton reseau.").
// 2) Detecte les 401 (session expiree cote serveur) et appelle onAuthFailure
//    (caller fournit l Alert + logout adapte a la session).
//
// Retourne la Response standard si OK. Le caller gere r.ok / r.json comme
// avant -- pas de refacto des call-sites au-dela de l URL/headers.
//
// Pour les call-sites SANS session (ex /auth/submit-event anonyme), appeler
// apiFetch directement sans onAuthFailure : normalisation reseau seule.
export async function apiFetch(path, options = {}, { onAuthFailure } = {}) {
  let r;
  try {
    r = await fetch(`${API_URL}${path}`, options);
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    throw new Error('Connexion impossible. Réseau à vérifier.');
  }
  if (r.status === 401 && onAuthFailure && !(await est401MotDePasse(path, r))) {
    onAuthFailure();
    throw new Error('Session expirée');
  }
  return r;
}

// Un 401 qui vient d une saisie de mot de passe (changement de mot de passe,
// « Mot de passe actuel incorrect ») n est PAS une session expiree : le jeton
// est bon, c est la saisie qui est fausse. Deconnecter l utilisateur ici le
// punirait d une faute de frappe. On laisse donc la reponse remonter telle
// quelle pour que l UI affiche le message du serveur.
async function est401MotDePasse(path, r) {
  if (/\/change-password(\?|$)/.test(path)) return true;
  try {
    const corps = await r.clone().json();
    return /mot de passe/i.test(String(corps?.error || ''));
  } catch {
    return false;
  }
}

// Audit B15 -- Upload selfie sur R2, factorise pour permettre l usage depuis
// SelfieModal.save (1ere tentative declenchee par onSaved cote App) et depuis
// le retry manuel. Throw explicite si HTTP non-OK pour que le caller bascule
// le state d upload en 'failed'.
// Audit B14a followup -- apiFetch direct (sans onAuthFailure) au lieu de
// runnerApiFetch. Cas edge identifie : PUT /selfie/{userId} juste apres
// signup avec un token frais peut renvoyer 401 le temps de la propagation
// cote serveur. Si on declenche handle*AuthFailure sur ce 401, l utilisateur
// est deloggue au milieu de l onboarding selfie -> boucle login/save/logout.
// Le 401 propage comme erreur normale, runSelfieUpload catch et bascule en
// 'failed' (etat visuel B15) sans logout.
// Phase 2b fermeture R2 -- charge le selfie depuis /runner/selfie/image
// (auth runner, retourne le binary JPEG) et le convertit en data URI
// `data:image/jpeg;base64,...` pour que les <Image source={{ uri }}>
// existants continuent de fonctionner SANS prop drilling de headers.
//
// Robustesse : RETOURNE null PROPREMENT si :
//   - runnerToken absent / runnerApiFetch non fourni
//   - fetch reseau echoue (Network request failed)
//   - HTTP non-OK (401 session expiree, 404 selfie absent, 5xx, etc.)
//   - blob() echoue ou retourne taille 0
//   - lecture base64 echoue
// Le caller affiche le placeholder selfie existant + log warning.
// Aucun throw, jamais d Image cassee.
//
// Cout memoire : ~30-80 Ko binary -> ~40-110 Ko base64 + le scheme
// `data:image/jpeg;base64,`. AsyncStorage tolerant (limite ~6 Mo iOS).
export async function loadSelfieDataUri(runnerApiFetch) {
  if (typeof runnerApiFetch !== 'function') return null;
  try {
    const r = await runnerApiFetch('/runner/selfie/image');
    if (!r || !r.ok) {
      console.warn('[selfie] /runner/selfie/image HTTP', r?.status || 'no-response');
      return null;
    }
    const blob = await r.blob();
    if (!blob || blob.size === 0) {
      console.warn('[selfie] blob vide ou null');
      return null;
    }
    // FileReader.readAsDataURL retourne deja "data:<ct>;base64,<...>".
    // RN supporte FileReader nativement (polyfill expo-file-system par defaut).
    const dataUri = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result;
        resolve(typeof result === 'string' && result.startsWith('data:') ? result : null);
      };
      reader.onerror = () => resolve(null);
      try { reader.readAsDataURL(blob); } catch (e) { resolve(null); }
    });
    if (!dataUri) {
      console.warn('[selfie] base64 read fail');
      return null;
    }
    return dataUri;
  } catch (e) {
    // Network error, AbortError, etc. -> log + null
    console.warn('[selfie] loadSelfieDataUri error', e?.message || e);
    return null;
  }
}

export async function uploadSelfieToR2(uri, userId, runnerToken) {
  const blob = await (await fetch(uri)).blob();
  // PUT /runner/selfie : le worker derive l userId du jeton. L ancienne route
  // /selfie/{userId} dependait d un profile.userId local qui pouvait etre
  // desynchronise du jeton sur un compte multi-roles — le site l a quittee
  // pour cette raison, l app y etait restee.
  const r = await apiFetch(`/runner/selfie`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'image/jpeg',
      Authorization: `Bearer ${runnerToken}`,
    },
    body: blob,
  });
  if (!r.ok) {
    // Le worker rejette si bbox.Height < 0.7 (visage trop petit). On
    // parse le body JSON pour proposer un message clair coté UI.
    let payload = null;
    try { payload = await r.json(); } catch (e) {}
    // Trois motifs de refus, pas un seul : le site les traitait tous les
    // trois, l app transformait les deux autres en « HTTP 400 » muet.
    const motifs = {
      face_too_small: "Visage trop petit. Approche-toi de la caméra pour remplir l'ovale.",
      no_face_detected: "Aucun visage détecté. Place ton visage dans l'ovale, en pleine lumière.",
      multiple_faces_detected: "Plusieurs visages détectés. Prends la photo seul.",
      date_naissance_requise: "Ajoute ta date de naissance dans Mon compte avant d'envoyer ton selfie.",
      age_insuffisant: "Il faut avoir au moins 13 ans pour utiliser la reconnaissance faciale.",
    };
    const code = payload?.code || payload?.error;
    if (motifs[code]) {
      const err = new Error(code);
      err.code = code;
      err.userMessage = payload.message || motifs[code];
      throw err;
    }
    throw new Error('HTTP ' + r.status);
  }
}

// Audit coureur 2 -- apiFetch LEVE sur panne reseau et sur 401 (session
// expiree). follow / unfollow / deleteFaceData n attrapaient rien : la
// rejection remontait jusqu a toggleFollow, qui n atteignait donc JAMAIS son
// rollback — le coeur restait rempli alors que rien n etait parti, et le
// wipe RGPD echouait sans un mot. On normalise en { status, error, network }
// pour que les chemins de rollback deja ecrits se declenchent.
//
// status 0 = rien n a quitte le telephone (aucun statut HTTP). Le caller
// peut ainsi distinguer « le serveur a refuse » de « le reseau est tombe ».
function echecReseau(e) {
  if (e?.name === 'AbortError') {
    return { status: 0, network: true, aborted: true, error: 'Delai depasse. Reessaie.' };
  }
  return {
    status: 0,
    network: true,
    error: e?.message || 'Connexion impossible. Réseau à vérifier.',
  };
}

export const api = {
  async getEvents() {
    const r = await fetch(`${API_URL}/public-events`);
    // Un 5xx n est pas « zero event » : on leve, le caller garde son cache
    // et peut afficher un etat d erreur au lieu d une liste faussement vide.
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  },
  async login(code, password, role, photographer_name) {
    const r = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, password, role, photographer_name }),
    });
    if (r.ok) return r.json();
    let error = '';
    try { error = (await r.json())?.error || ''; } catch {}
    return { status: r.status, error };
  },

  // RGPD biometrie -- suivre un event = geste de consentement explicite.
  // 400 'selfie_required' si pas de selfie depose -> l'UI ouvre SelfieModal
  // puis relance. Audit B14 : signature (eventCode, runnerApiFetch), le
  // fetcher injecte le Bearer.
  async follow(eventCode, runnerApiFetch) {
    try {
      const r = await runnerApiFetch(`/runner/follow/${encodeURIComponent(eventCode)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consent: true }),
      });
      if (r.ok) return r.json();
      let error = '';
      try { error = (await r.json())?.error || ''; } catch {}
      return { status: r.status, error };
    } catch (e) {
      return echecReseau(e);
    }
  },
  async unfollow(eventCode, runnerApiFetch) {
    try {
      const r = await runnerApiFetch(`/runner/follow/${encodeURIComponent(eventCode)}`, {
        method: 'DELETE',
      });
      if (r.ok) return r.json();
      let error = '';
      try { error = (await r.json())?.error || ''; } catch {}
      return { status: r.status, error };
    } catch (e) {
      return echecReseau(e);
    }
  },
  // Wipe biometrique chirurgical : supprime selfie + empreintes sans toucher au compte.
  // 202 { error: 'wipe_partiel' } : une partie seulement a ete effacee cote
  // serveur. On le renvoie comme { partiel: true } (jamais comme un succes,
  // jamais avec l erreur brute) pour que l UI invite a reessayer.
  async deleteFaceData(runnerApiFetch) {
    try {
      const r = await runnerApiFetch(`/runner/face-data`, {
        method: 'DELETE',
      });
      if (r.status === 202) {
        let corps = null;
        try { corps = await r.json(); } catch {}
        return { status: 202, partiel: true, error: '', detail: corps };
      }
      if (r.ok) return r.json().catch(() => ({}));
      let error = '';
      try { error = (await r.json())?.error || ''; } catch {}
      return { status: r.status, error };
    } catch (e) {
      return echecReseau(e);
    }
  },
  // E2 -- enregistre le token Expo push cote worker.
  async registerPushToken(runnerToken, expoToken, platform) {
    try {
      const r = await fetch(`${API_URL}/runner/push-token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${runnerToken}` },
        body: JSON.stringify({ token: expoToken, platform }),
      });
      return r.ok;
    } catch { return false; }
  },
  // Le jeton identifie l appareil a decrocher. Sans lui le worker retire
  // TOUS les appareils du compte : se deconnecter de l Android couperait les
  // notifications de l iPhone reste connecte.
  async deletePushToken(runnerToken, expoToken) {
    // Sans jeton local, ne RIEN envoyer : le corps vide ferait retirer les
    // jetons de tous les appareils du compte.
    if (!runnerToken || !expoToken) return;
    try {
      await fetch(`${API_URL}/runner/push-token`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${runnerToken}` },
        body: JSON.stringify({ token: expoToken }),
      });
    } catch {}
  },
};

// Le jeton Expo de CET appareil. Sert au logout : sans lui le worker
// decroche tous les appareils du compte. getExpoPushTokenAsync est
// idempotent — c est deja l appel que fait ensurePushRegistered.
export async function jetonPushLocal() {
  try {
    if (!Device.isDevice) return null;
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return null;
    const projectId = Constants?.expoConfig?.extra?.eas?.projectId
      || Constants?.easConfig?.projectId;
    if (!projectId) return null;
    const tokenObj = await Notifications.getExpoPushTokenAsync({ projectId });
    return tokenObj?.data || null;
  } catch { return null; }
}

// E2 -- wrapper unique pour (a) silent re-register au boot si deja autorise,
// (b) ask + register apres premier follow. Idempotent : iOS ne re-affiche
// pas le prompt une fois denied (Notifications.requestPermissionsAsync
// retourne la decision existante).
// Corps entier sous try/catch : getPermissionsAsync / requestPermissionsAsync
// peuvent rejeter (module notifications indisponible) et les appelants ne
// catchent pas tous -> rejet non gere. Le push est un confort, jamais une
// raison de faire planter le parcours.
export async function ensurePushRegistered(runnerToken, { ask = false } = {}) {
  try {
    if (!Device.isDevice) return; // simulator -> rien a faire
    if (!runnerToken) return;
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      if (!ask) return; // boot silencieux : on n'embete pas le user
      const req = await Notifications.requestPermissionsAsync();
      status = req.status;
      if (status !== 'granted') return;
    }
    // Android : le canal DOIT exister avant la premiere notification, pas a
    // sa reception. Sans lui, expo-notifications en cree un « miscellaneous »
    // a importance par defaut -- pas de banniere, pas de son, et un libelle
    // incomprehensible dans les reglages systeme du telephone. Le worker
    // nomme ce meme canal ("photos") dans chacun de ses envois.
    // setNotificationChannelAsync est idempotent : le rappeler a chaque
    // enregistrement met aussi a jour le libelle si on le change un jour.
    if (Platform.OS === 'android') {
      try {
        await Notifications.setNotificationChannelAsync('photos', {
          name: 'Photos prêtes',
          description: 'Quand tes photos sont en ligne.',
          importance: Notifications.AndroidImportance.HIGH,
          lightColor: '#7B2FFF',
          vibrationPattern: [0, 250, 250, 250],
        });
      } catch (e) { console.warn('[push] setNotificationChannelAsync', e?.message || e); }
    }

    const projectId = Constants?.expoConfig?.extra?.eas?.projectId
      || Constants?.easConfig?.projectId;
    if (!projectId) {
      console.warn('[push] projectId introuvable dans expo.extra.eas');
      return;
    }
    const tokenObj = await Notifications.getExpoPushTokenAsync({ projectId });
    const expoToken = tokenObj?.data;
    if (!expoToken) return;
    await api.registerPushToken(runnerToken, expoToken, Platform.OS);
  } catch (e) {
    console.warn('[push] ensurePushRegistered', e?.message || e);
  }
}
