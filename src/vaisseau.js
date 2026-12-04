// Modules du vaisseau qui s'amélioreront au Chantier (étape E7). Pour l'instant, rien ne
// s'achète : ces fonctions sont le seul endroit où lire le niveau ou la capacité actuels,
// et le seul à changer le jour où les améliorations arriveront.
//
// - niveauRadar() -> 1
// - radar() -> le niveau actuel tel que décrit dans data/galaxies.js (RADAR.niveaux) :
//   { niveau, nom, portee, identifie }
// - capaciteSoute() -> 4 (carburant ; data/regles.js, SOUTE.capaciteDepart)
// Module pur : aucune dépendance au DOM.

import { RADAR } from '../data/galaxies.js';
import { SOUTE } from '../data/regles.js';

export function niveauRadar() {
  return 1;
}

export function radar() {
  const n = niveauRadar();
  return RADAR.niveaux.find((x) => x.niveau === n) || RADAR.niveaux[0];
}

export function capaciteSoute() {
  return SOUTE.capaciteDepart;
}
