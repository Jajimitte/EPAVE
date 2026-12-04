// Écran de retour : résumé de la sortie qui vient de se terminer (temps passé,
// contamination atteinte, ressources rapportées, points d'intérêt visités).
// creerBilan({ continuer }) -> écran ; ecrans.afficher('bilan', bilan) avec le bilan
// fourni par expedition.js.

import { el, svg, nombre, duree } from './outils.js';
import { fond } from './fond.js';
import { ICONES } from './icones.js';
import { RESSOURCES } from '../data/ressources.js';
import { TEXTES } from '../data/textes.js';
import { TYPES_POI } from '../data/galaxies.js';

const T = TEXTES.bilan;

export function creerBilan({ continuer }) {
  const sousTitre = el('p', { class: 'bilan-galaxie' });
  const corps = el('div', { class: 'bilan-corps' });
  const bContinuer = el('button', { class: 'bouton bouton-principal bouton-titre', type: 'button', 'data-focus-initial': '', onclick: continuer }, T.continuer);
  const element = el('section', { id: 'ecran-bilan', class: 'ecran', 'aria-labelledby': 'bilan-titre' },
    el('div', { class: 'bilan-cadre' },
      el('header', { class: 'bilan-tete' },
        el('span', { class: 'bilan-sur' }, T.sousTitre),
        el('h2', { id: 'bilan-titre' }, T.titre),
        sousTitre),
      corps,
      el('div', { class: 'bilan-actions' }, bContinuer)));

  function bloc(titre, ...contenu) {
    return el('section', { class: 'bilan-bloc' }, el('h3', {}, titre), ...contenu);
  }

  return {
    element,
    entrer(b) {
      fond.mode('titre');
      if (!b) { continuer(); return; }
      sousTitre.textContent = `${b.nom} · ${TEXTES.expedition.profondeur} ${b.profondeur}`;
      const rapporte = RESSOURCES.filter((r) => b.cargaison[r.id] > 0);
      const visites = Object.entries(b.visites).sort((x, y) => y[1] - x[1]);
      corps.replaceChildren(
        el('div', { class: 'bilan-chiffres' },
          el('div', { class: 'bilan-chiffre' }, el('span', { class: 'texte-secondaire' }, T.temps), el('strong', {}, duree(b.dureeMs))),
          el('div', { class: 'bilan-chiffre' }, el('span', { class: 'texte-secondaire' }, T.contamination),
            el('strong', {}, `${b.contamination} %`), el('span', { class: 'bilan-note' }, T.retombee))),
        bloc(T.rapporte, rapporte.length
          ? el('ul', { class: 'bilan-ressources' }, rapporte.map((r) => el('li', { class: `ressource-${r.id}` },
            svg(ICONES[r.id], 'viewBox="0 0 24 24" class="icone"'),
            el('span', {}, r.nom), el('strong', {}, `+${nombre(b.cargaison[r.id])}`))))
          : el('p', { class: 'texte-secondaire' }, T.rien)),
        bloc(`${T.visites} (${b.nbVisites})`, visites.length
          ? el('ul', { class: 'bilan-visites' }, visites.map(([type, n]) =>
            el('li', {}, el('span', {}, n > 1 ? TYPES_POI[type].pluriel : TYPES_POI[type].nom), el('strong', {}, String(n)))))
          : el('p', { class: 'texte-secondaire' }, T.aucun)));
    },
  };
}
