// Options du joueur, gardées à part de la partie (elles restent même sans partie).
// reglages.valeurs : { modeCalme, tailleTexte, volume } ; reglages.changer(cle, valeur)
// enregistre, applique et prévient les abonnés de reglages.surChangement(fn).

import { OPTIONS_DEFAUT, TAILLES_TEXTE } from '../data/regles.js';

const CLE = 'epave.options';
const abonnes = new Set();

function lire() {
  try {
    const d = JSON.parse(localStorage.getItem(CLE) || '{}');
    const v = { ...OPTIONS_DEFAUT };
    if (typeof d.modeCalme === 'boolean') v.modeCalme = d.modeCalme;
    if (TAILLES_TEXTE.some((t) => t.id === d.tailleTexte)) v.tailleTexte = d.tailleTexte;
    if (Number.isFinite(d.volume)) v.volume = Math.min(100, Math.max(0, Math.round(d.volume)));
    return v;
  } catch {
    return { ...OPTIONS_DEFAUT };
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
