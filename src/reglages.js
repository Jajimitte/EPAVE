// Options du joueur, gardées à part de la partie (elles restent même sans partie).
// reglages.valeurs : { modeCalme, tailleTexte, volume, champ, qualite, touches } ; reglages.changer(cle, valeur)
// enregistre, applique et prévient les abonnés de reglages.surChangement(fn).
// champ : zoom de la carte d'expédition (borné par CAMERA). touches : { action: { code, nom } }
// pour chaque commande de COMMANDES (code = KeyboardEvent.code, nom = étiquette vue à la saisie).

import { OPTIONS_DEFAUT, TAILLES_TEXTE, COMMANDES } from '../data/regles.js';
import { CAMERA } from '../data/galaxies.js';
import { QUALITES, QUALITE_DEFAUT } from '../data/rendu3d.js';

// Qualité graphique par défaut : moyenne sur un appareil tactile, haute sinon.
function qualiteParDefaut() {
  const tactile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return tactile ? QUALITE_DEFAUT.tactile : QUALITE_DEFAUT.ordinateur;
}

export function touchesParDefaut() {
  const t = {};
  for (const c of COMMANDES) t[c.id] = { code: c.defaut, nom: '' };
  return t;
}

const CLE = 'epave.options';
const abonnes = new Set();

function lire() {
  try {
    const d = JSON.parse(localStorage.getItem(CLE) || '{}');
    const v = { ...OPTIONS_DEFAUT, qualite: qualiteParDefaut(), touches: touchesParDefaut() };
    if (Object.hasOwn(QUALITES, d.qualite)) v.qualite = d.qualite;
    if (typeof d.modeCalme === 'boolean') v.modeCalme = d.modeCalme;
    if (TAILLES_TEXTE.some((t) => t.id === d.tailleTexte)) v.tailleTexte = d.tailleTexte;
    if (Number.isFinite(d.volume)) v.volume = Math.min(100, Math.max(0, Math.round(d.volume)));
    if (Number.isFinite(d.champ)) v.champ = Math.min(CAMERA.champMax, Math.max(CAMERA.champMin, d.champ));
    for (const c of COMMANDES) {
      const x = d.touches?.[c.id];
      if (x && typeof x.code === 'string' && /^[A-Za-z0-9]{1,24}$/.test(x.code)) {
        v.touches[c.id] = { code: x.code, nom: typeof x.nom === 'string' ? x.nom.slice(0, 12) : '' };
      }
    }
    return v;
  } catch {
    return { ...OPTIONS_DEFAUT, qualite: qualiteParDefaut(), touches: touchesParDefaut() };
  }
}

function appliquer(v) {
  const t = TAILLES_TEXTE.find((x) => x.id === v.tailleTexte) || TAILLES_TEXTE[0];
  document.documentElement.style.fontSize = `${t.px}px`;
  document.documentElement.dataset.texte = t.id;
}

export const reglages = {
  valeurs: lire(),

  changer(cle, valeur) {
    reglages.valeurs[cle] = valeur;
    try { localStorage.setItem(CLE, JSON.stringify({ version: 1, ...reglages.valeurs })); } catch { /* stockage plein : l'option reste active pour la session */ }
    appliquer(reglages.valeurs);
    for (const fn of [...abonnes]) fn(cle, valeur);
  },

  surChangement(fn) {
    abonnes.add(fn);
    return () => abonnes.delete(fn);
  },
};

appliquer(reglages.valeurs);
