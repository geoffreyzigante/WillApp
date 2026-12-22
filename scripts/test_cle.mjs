// Nom de fichier des photos : unique entre postes, relisible par le worker
// et le dashboard.   npm run test:cle
import { numeroAppareil, indiceCle } from '../src/services/cleAppareil.js';
let ko = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) ko++; };

const A = 'dev_mb1x2y3z_k3j2h1g0', B = 'dev_mb1x2y40_9f8e7d6c';
console.log('\n[1] Numero d appareil');
ok(numeroAppareil(A) === numeroAppareil(A), 'stable pour un meme appareil');
ok(numeroAppareil(A) !== numeroAppareil(B), 'deux appareils, deux numeros');
const vus = new Set(); let hors = 0;
for (let i = 0; i < 2000; i++) { const n = numeroAppareil(`dev_${i.toString(36)}_${(i * 7919).toString(36)}`); if (n < 1000 || n > 9999) hors++; vus.add(n); }
ok(hors === 0, 'toujours entre 1000 et 9999');
ok(vus.size > 1700, `bien reparti : ${vus.size} numeros pour 2000 appareils`);
const r = numeroAppareil(null);
ok(r >= 1000 && r <= 9999 && r === numeroAppareil(undefined) && r === numeroAppareil(''), 'identifiant pas encore charge : repli stable sur le lancement');

console.log('\n[2] La cle reste relisible');
const cle = (dev, idx) => `mon-event/photographer/20261222/101502_1798020902123_${indiceCle(dev, idx)}.heic`;
const k = cle(A, 0);
ok(/_(\d{13})_\d+\.[a-z]+$/i.test(k), 'worker : _{13 chiffres}_{chiffres}.ext');
ok(/^\d+_(\d+)_(\d+)\./.test(k.split('/').pop()), 'dashboard : {chiffres}_{chiffres}_{chiffres}.');
ok(/^(\d{2})(\d{2})(\d{2})_/.test(k.split('/').pop()), 'worker : HHMMSS sur six chiffres, intact');
const parts = k.split('/').pop().replace(/\.heic$/, '').split('_');
ok(parts.length === 3 && parseInt(parts[1], 10) === 1798020902123 && Number.isFinite(parseInt(parts[2], 10)), 'avant-dernier segment = horodatage, dernier = nombre');
ok(indiceCle(A, 0).endsWith('00') && indiceCle(A, 2).endsWith('02') && indiceCle(A, 12).endsWith('12'), 'idx garde sur deux chiffres');
ok(indiceCle(A, undefined).endsWith('00') && indiceCle(A, -3).endsWith('00'), 'idx absent ou negatif -> 00');

console.log('\n[3] Deux postes, meme milliseconde');
ok(cle(A, 0) !== cle(B, 0), 'deux cles differentes');

console.log(ko ? `\n${ko} ECHEC(S)` : '\nTout passe.');
process.exit(ko ? 1 : 0);
