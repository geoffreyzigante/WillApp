// Identifiant d un telephone qui photographie avec l app (un par appareil,
// aucun nom demande). Le prefixe « willapp- » est ce a quoi le serveur et le web
// reconnaissent une photo prise par l app : ne pas le changer sans eux.
// (Les photos d avant sont rangees sous « photographer », commun a tous.)

export function genererIdentifiant() {
  return `willapp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// Le serveur refuse une photo dont la cle ne porte pas l identifiant du jeton.
// Tant que des photos de cet event attendent leur envoi, on se reconnecte donc
// sous l identifiant qu elles portent, sinon elles ne partiraient jamais.
export function identifiantEnAttente(file, code) {
  const event = String(code || '').trim().toLowerCase();
  const item = (Array.isArray(file) ? file : []).find((i) => {
    const parts = String(i?.key || '').split('/');
    return parts.length >= 3 && parts[0].toLowerCase() === event && parts[1];
  });
  return item ? item.key.split('/')[1] : null;
}

export function choisirIdentifiant({ file, code, stocke, generer = genererIdentifiant }) {
  return identifiantEnAttente(file, code) || stocke || generer();
}
