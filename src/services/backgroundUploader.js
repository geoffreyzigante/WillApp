// Wrapper JS du module natif iOS BackgroundUploader (cf
// plugins/BackgroundUploader.m). Delegue les PUT R2 a URLSession.background
// -- iOS continue meme app minimisee/suspended, streaming depuis le fichier
// (zero blob RAM). HTTP/3 auto-negocie (iOS 14.5+).
//
// Si le module n'est pas dans le binary (Expo Go, dev sans build natif),
// hasBackgroundUploader = false et le caller doit fallback fetch.
//
// Pattern d'usage cote drainQueue :
//   pendingBgUploads.set(itemId, { resolve, reject });
//   await BackgroundUploaderModule.enqueueUpload(url, filePath, headers, itemId);
//   // l'event Complete arrive et resolve la promise via pendingBgUploads.

import { NativeModules, NativeEventEmitter, AppState } from 'react-native';

export const BackgroundUploaderModule = NativeModules.BackgroundUploader;
export const hasBackgroundUploader = !!(
  BackgroundUploaderModule && BackgroundUploaderModule.enqueueUpload
);

export const bgUploaderEmitter = hasBackgroundUploader
  ? new NativeEventEmitter(BackgroundUploaderModule)
  : null;

// Mapping itemId -> { resolve, reject } pour faire le pont entre l'event
// natif BackgroundUploaderComplete et le worker JS qui await sur le
// resultat. Module-level (pas useRef) pour survivre aux re-renders et au
// cas ou un upload finit juste apres unmount du screen photographe.
export const pendingBgUploads = new Map();

// ─── Uploads ORPHELINS ────────────────────────────────────────────────────
// Un upload lance avant un cold start survit cote iOS mais son await JS a
// disparu avec l ancienne session : l event Complete arrive sans promise en
// attente. Ces cas-la sont reconcilies directement sur la file par App.js.
//
// UN SEUL listener, ici. Avant, App.js en enregistrait un SECOND qui se
// croyait protege par `if (pendingBgUploads.has(itemId)) return`. Ce garde
// etait mort : les listeners RN sont appeles dans l ordre d enregistrement,
// celui-ci s enregistre a l import (donc avant le montage du composant) et
// consomme l entree de la Map — si bien que le garde d App.js voyait
// TOUJOURS une Map vide et reconciliait CHAQUE upload.
//
// Consequence avant correction : "Uploadees" comptait double, et surtout,
// avec l upload en deux temps, la reussite de la COPIE LEGERE declenchait la
// suppression de l ORIGINAL sur le telephone et le retrait de l item de la
// file — l original n ayant jamais ete envoye. R2 n aurait garde que la
// copie degradee, sans que rien ne le signale.
//
// D ou ce dispatch unique : la voie orpheline n est empruntee que si aucune
// promise n attend, ce qui est exactement sa raison d etre.
let orphanHandler = null;
// Gestionnaire PAR DEFAUT, enregistre une fois au niveau module (App.js) :
// il recoit les orphelins quand AUCUN ecran photographe n est monte. Sans
// lui, un event Complete arrive apres la sortie de l ecran etait perdu :
// l item restait 'uploading' en AsyncStorage, repassait 'pending' au
// prochain montage, et la photo etait renvoyee (double analyse payante).
let defaultOrphanHandler = null;

/**
 * Enregistre le gestionnaire des uploads orphelins. Retourne une fonction de
 * desinscription (a appeler dans le cleanup du useEffect).
 */
export function setOrphanUploadHandler(fn) {
  orphanHandler = fn;
  return () => { if (orphanHandler === fn) orphanHandler = null; };
}

/**
 * Gestionnaire de repli, utilise quand aucun ecran n a enregistre le sien.
 * Enregistre une fois a l import d App.js, jamais desenregistre.
 */
export function setDefaultOrphanUploadHandler(fn) {
  defaultOrphanHandler = fn;
}

if (bgUploaderEmitter) {
  bgUploaderEmitter.addListener('BackgroundUploaderComplete', (evt) => {
    const { itemId, success, statusCode, error } = evt || {};
    const pending = pendingBgUploads.get(itemId);
    if (pending) {
      pendingBgUploads.delete(itemId);
      pending.resolve({ ok: !!success, status: statusCode || 0, error: error || null });
      return;
    }
    const handler = orphanHandler || defaultOrphanHandler;
    if (handler) {
      try { handler(evt); } catch (e) { console.warn('[bgupload] orphan handler', e?.message || e); }
    }
  });
}

// ─── Garde anti-calage (22/12/2026) ───────────────────────────────────────
// La session iOS est en waitsForConnectivity : un envoi sans reseau ne
// echoue pas, il ATTEND (jusqu a 7 jours). Le drain, lui, attend la fin de
// son lot — une seule photo calee retenait donc toute la file, y compris les
// photos prises ensuite.
//
// On ne borne pas la DUREE d un envoi (un original de 2 Mo en 4G faible peut
// legitimement prendre une minute) : on surveille l ABSENCE DE PROGRES. Le
// module natif publie deja BackgroundUploaderProgress, que personne
// n ecoutait. Pas un octet pendant CALAGE_MS, app au premier plan : l envoi
// est annule cote iOS et rendu a la file, qui le retentera.
//
// App en arriere-plan : on ne juge pas. iOS transfere a son rythme et les
// minuteries JS sont gelees ; le compteur repart de zero au retour.
export const CALAGE_MS = 45000;
const PAS_MS = 5000;
const derniereProgression = new Map();

if (bgUploaderEmitter) {
  bgUploaderEmitter.addListener('BackgroundUploaderProgress', (evt) => {
    if (evt && evt.itemId) derniereProgression.set(evt.itemId, Date.now());
  });
}

/**
 * Lance un envoi natif et attend son resultat, sans jamais attendre un envoi
 * cale. `enqueue` est la fonction qui remet la tache a iOS (retourne une
 * promise). Resout { ok, status, error } comme l event Complete, ou
 * { ok: false, status: 0, cale: true } si l envoi a ete annule pour calage.
 */
export function envoyerAvecGarde(uploadId, enqueue, calageMs = CALAGE_MS) {
  return new Promise((resolve, reject) => {
    let fini = false;
    let depuis = Date.now();
    let dernierTick = Date.now();
    let minuteur = null;
    const terminer = (fn, v) => {
      if (fini) return;
      fini = true;
      if (minuteur) clearInterval(minuteur);
      derniereProgression.delete(uploadId);
      fn(v);
    };
    pendingBgUploads.set(uploadId, {
      resolve: (v) => terminer(resolve, v),
      reject: (e) => terminer(reject, e),
    });
    minuteur = setInterval(() => {
      const maintenant = Date.now();
      // Tick tres en retard = JS etait gele (arriere-plan) : on repart de zero.
      const gele = maintenant - dernierTick > PAS_MS * 3;
      dernierTick = maintenant;
      if (gele || AppState.currentState !== 'active') { depuis = maintenant; return; }
      const reference = Math.max(depuis, derniereProgression.get(uploadId) || 0);
      if (maintenant - reference < calageMs) return;
      pendingBgUploads.delete(uploadId);
      try { BackgroundUploaderModule.cancelUpload(uploadId).catch(() => {}); } catch {}
      terminer(resolve, { ok: false, status: 0, error: 'envoi cale', cale: true });
    }, PAS_MS);
    Promise.resolve()
      .then(enqueue)
      .catch((e) => {
        pendingBgUploads.delete(uploadId);
        terminer(reject, e);
      });
  });
}
