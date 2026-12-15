// Identifiant photographe de l app.   npm run test:identite
import { genererIdentifiant, identifiantEnAttente, choisirIdentifiant } from '../src/utils/identitePhotographe.js';

let ko = 0;
const assert = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) ko += 1; };
const photo = (event, pid) => ({ key: `${event}/${pid}/20261214/101010_1_0.heic` });
const neuf = () => 'willapp-neuf';

console.log('\n[TEST 1] Un identifiant par telephone, reconnaissable');
const a = genererIdentifiant(), b = genererIdentifiant();
assert(/^willapp-[a-z0-9]+$/.test(a), 'forme acceptee telle quelle par le serveur');
assert(a !== b, 'deux tirages different');
assert(choisirIdentifiant({ file: [], code: 'ev', stocke: null, generer: neuf }) === 'willapp-neuf', 'premiere connexion : tire');
assert(choisirIdentifiant({ file: [], code: 'ev', stocke: 'willapp-deja', generer: neuf }) === 'willapp-deja', 'ensuite : le meme');

console.log('\n[TEST 2] Des photos attendent : elles doivent pouvoir partir');
const file = [photo('autre', 'willapp-x'), photo('ev', 'photographer')];
assert(identifiantEnAttente(file, 'EV ') === 'photographer', 'ancienne file : on reste sur photographer');
assert(choisirIdentifiant({ file, code: 'ev', stocke: 'willapp-deja', generer: neuf }) === 'photographer', 'la file prime sur le stocke');
assert(choisirIdentifiant({ file, code: 'ev2', stocke: 'willapp-deja', generer: neuf }) === 'willapp-deja', 'file d un autre event : ignoree');
assert(identifiantEnAttente(null, 'ev') === null && identifiantEnAttente([{}, { key: 'ev' }], 'ev') === null, 'file vide ou abimee : ignoree');

console.log(ko === 0 ? '\n✓ Identite : tous les cas passent.\n' : `\n✗ ${ko} assertion(s) KO.\n`);
process.exit(ko === 0 ? 0 : 1);
