// Hasard à graine, partagé par tout le jeu. Même graine = même suite de nombres,
// quel que soit le navigateur (calculs entiers 32 bits uniquement).
//
// - creerAlea(graine) -> fonction qui renvoie un nombre dans [0, 1[ à chaque appel.
//   Méthodes ajoutées : entier(min, max) inclus, choisir(liste), pondere(liste, cle).
// - deriver(graine, ...nombres) -> nouvelle graine, stable : sert à donner à chaque objet
//   (planète, sortie...) sa propre suite, indépendante de l'ordre des tirages.
// - nouvelleGraine() -> graine imprévisible (crypto), pour une nouvelle expédition.

export function creerAlea(graine) {
  let s = graine >>> 0;
  const alea = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  alea.entier = (min, max) => min + Math.floor(alea() * (max - min + 1));
  alea.choisir = (liste) => liste[Math.floor(alea() * liste.length)];
  // liste d'objets portant un poids (champ `cle`, 'poids' par défaut) ; poids 0 = jamais.
  alea.pondere = (liste, cle = 'poids') => {
    const total = liste.reduce((t, x) => t + Math.max(0, x[cle] || 0), 0);
    let r = alea() * total;
    for (const x of liste) {
      const p = Math.max(0, x[cle] || 0);
      if (r < p) return x;
      r -= p;
    }
    return liste.filter((x) => (x[cle] || 0) > 0).at(-1) ?? liste[0];
  };
  return alea;
}

export function deriver(graine, ...nombres) {
  let h = (graine ^ 0x9e3779b9) >>> 0;
  for (const n of nombres) {
    h = Math.imul(h ^ (n >>> 0), 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35) >>> 0;
    h ^= h >>> 16;
  }
  return h >>> 0;
}

export function nouvelleGraine() {
  const t = new Uint32Array(1);
  globalThis.crypto.getRandomValues(t);
  return t[0] || 1;
}
