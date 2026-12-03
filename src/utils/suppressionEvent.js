// Texte de la confirmation de suppression d un event — meme regle et memes
// phrases que DeleteEventModal du site (EventCard.js). Le serveur dit dans
// event.suppression ce qui arrivera a l argent, l app l annonce avant.

const euros = (c) => `${(Math.abs(c || 0) / 100).toFixed(2).replace('.', ',').replace(',00', '')} €`;

export function texteSuppression(event) {
  const argent = event?.suppression || { mode: 'libre' };
  const delta = argent.mode === 'facture' ? argent.delta_cents : 0;
  let annonce = '';
  if (argent.mode === 'rembourse') {
    annonce = `Votre règlement de ${euros(argent.cents)} sera remboursé sur la carte utilisée (5 à 10 jours ouvrés).`;
  } else if (argent.mode === 'manuel') {
    annonce = `Will vous rembourse votre règlement de ${euros(argent.cents)}.`;
  } else if (argent.mode === 'facture') {
    const photos = argent.photos ? `pour ${argent.photos} photo${argent.photos > 1 ? 's' : ''}` : '(aucune photo)';
    let suite = 'Elle est déjà réglée, rien de plus à payer.';
    if (delta > 0) suite = `Le complément de ${euros(delta)} sera prélevé sur la carte utilisée.`;
    if (delta < 0) suite = `La différence de ${euros(delta)} sera remboursée sur la carte utilisée (5 à 10 jours ouvrés).`;
    annonce = `Votre facture finale est établie maintenant : ${euros(argent.du_cents)} ${photos}. ${suite}`;
  }
  let bouton = 'Supprimer';
  if (argent.mode === 'rembourse' || delta < 0) bouton = 'Supprimer et rembourser';
  else if (delta > 0) bouton = `Supprimer et régler ${euros(delta)}`;
  const galeries = argent.photos ? ', y compris des galeries des participants' : '';
  const base = `${event?.name || 'Cet event'} et toutes ses photos seront supprimés définitivement${galeries}. Aucune restauration possible.`;
  return { message: annonce ? `${base}\n\n${annonce}` : base, bouton };
}
