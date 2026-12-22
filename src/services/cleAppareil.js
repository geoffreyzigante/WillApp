// Indice final du nom de fichier d une photo : {HHMMSS}_{burstTs}_{indice}.heic
//
// Tous les postes d un event partagent le meme identifiant photographe
// (decision du 15/12 : un seul par photographe). Le nom du fichier ne portait
// donc que l heure a la milliseconde : deux postes qui declenchaient dans la
// meme milliseconde ecrivaient la MEME cle. La seconde photo ecrasait la
// premiere et heritait de ses coureurs (audit du 22/12/2026).
//
// L indice porte desormais un numero propre a l appareil (1000 a 9999) suivi
// de l idx sur deux chiffres : 482700 = appareil 4827, idx 0. Il reste un
// nombre, parce que le worker et le dashboard relisent le nom par
// {chiffres}_{burstTs}_{chiffres} — ne pas y mettre de lettre, ni toucher aux
// deux premiers segments (HHMMSS est relu sur six chiffres exactement).

// Repli tant que l identifiant de l appareil n est pas charge : un tirage par
// lancement suffit a separer deux postes.
const REPLI = 1000 + Math.floor(Math.random() * 9000);

export function numeroAppareil(deviceId) {
  const s = typeof deviceId === 'string' ? deviceId : '';
  if (!s) return REPLI;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 1000 + ((h >>> 0) % 9000);
}

export function indiceCle(deviceId, idx) {
  const n = Number.isFinite(Number(idx)) && Number(idx) >= 0 ? Math.floor(Number(idx)) : 0;
  return `${numeroAppareil(deviceId)}${String(n).padStart(2, '0')}`;
}
