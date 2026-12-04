// Le Phare : scène principale. Une tour centrale (le phare et sa lanterne), des modules
// accrochés de chaque côté par des passerelles, la barre des ressources en haut et les
// actions en bas.
//
// Les modules viennent de data/modules.js (colonne, rang, coût). Construit : panneau éclairé.
// Pas encore construit : échafaudage verrouillé avec son coût en noyaux. Chaque module est
// un vrai bouton (souris, toucher, Tab, Entrée) ; les flèches passent d'un module à l'autre.
// Toucher un module ouvre sa fenêtre provisoire.

import { el, svg, nombre, pluriel } from './outils.js';
import { ecrans } from './ecrans.js';
import { partie } from './sauvegarde.js';
import { fond } from './fond.js';
import { ouvrirOptions } from './options.js';
import { ICONES, VAISSEAU_AMARRE } from './icones.js';
import { MODULES } from '../data/modules.js';
import { RESSOURCES } from '../data/ressources.js';
import { TEXTES } from '../data/textes.js';

const T = TEXTES.phare;
// Réserves du Phare : le carburant n'y est plus (c'est la soute du vaisseau, depuis E2b).
const RESSOURCES_PHARE = RESSOURCES.filter((r) => !r.soute);

const LANTERNE = `
  <defs>
    <radialGradient id="lueur" cx=".5" cy=".5" r=".5">
      <stop offset="0" stop-color="#ffd99a" stop-opacity=".9"/>
      <stop offset=".45" stop-color="#ffd99a" stop-opacity=".25"/>
      <stop offset="1" stop-color="#ffd99a" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="metal" x1="0" x2="1">
      <stop offset="0" stop-color="#1c1916"/><stop offset=".45" stop-color="#4a433c"/><stop offset="1" stop-color="#171412"/>
    </linearGradient>
  </defs>
  <circle class="lanterne-lueur" cx="80" cy="66" r="62" fill="url(#lueur)"/>
  <path d="M80 4v16" stroke="#6b6158" stroke-width="2"/>
  <circle cx="80" cy="4" r="2.5" fill="#e0453a" class="balise-rouge"/>
  <path d="M56 40c0-14 11-22 24-22s24 8 24 22z" fill="url(#metal)" stroke="#5a524a"/>
  <rect x="58" y="40" width="44" height="44" fill="#2a1f14" stroke="#5a524a"/>
  <rect class="lanterne-feu" x="64" y="46" width="32" height="34" fill="#ffd99a"/>
  <path d="M69 40v44M80 40v44M91 40v44" stroke="#3a342e" stroke-width="3"/>
  <path d="M40 84h80v8H40z" fill="url(#metal)" stroke="#5a524a"/>
  <path d="M44 84v-10M56 84v-10M104 84v-10M116 84v-10M42 74h76" stroke="#6b6158" stroke-width="1.5" fill="none"/>
  <path d="M56 92h48l-4 48H60z" fill="url(#metal)" stroke="#3a342e"/>
  <path d="M60 104h40M61 118h38" stroke="#2c2723" stroke-width="2"/>
`;

function icone(id) {
  return svg(ICONES[id] || ICONES.archives, 'viewBox="0 0 24 24" class="icone"');
}

export function creerPhare({ partir, menu }) {
  // --- Barre des ressources ---------------------------------------------------------
  const valeurs = {};
  const barreRes = el('button', { class: 'barre-ressources', type: 'button', 'aria-label': T.stockTitre, onclick: ouvrirStock },
    RESSOURCES_PHARE.map((r) => {
      valeurs[r.id] = el('span', { class: 'ressource-valeur' }, '0');
      return el('span', { class: `ressource ressource-${r.id}`, title: r.nom },
        icone(r.id), el('span', { class: 'ressource-nom' }, r.nom), valeurs[r.id]);
    }));

  // --- Station ----------------------------------------------------------------------
  const boutons = new Map();
  const station = el('div', { class: 'station', role: 'group', 'aria-label': 'Modules du Phare' });
  station.append(
    el('div', { class: 'tour', 'aria-hidden': 'true' }, el('div', { class: 'tour-fut' })),
    el('div', { class: 'lanterne', 'aria-hidden': 'true' }, svg(LANTERNE, 'viewBox="0 0 160 140" class="lanterne-svg"')),
  );
  for (const m of MODULES) {
    const etat = el('span', { class: 'module-etat' });
    const visuel = m.id === 'chantier'
      ? el('span', { class: 'module-visuel module-vaisseau' }, svg(VAISSEAU_AMARRE, 'viewBox="0 0 120 56" class="vaisseau"'))
      : el('span', { class: 'module-visuel' }, icone(m.id));
    const b = el('button', {
      class: `module module-${m.colonne}`, type: 'button', 'data-id': m.id,
      style: `grid-row:${m.rang + 2};grid-column:${m.colonne === 'gauche' ? 1 : 3}`,
      onclick: () => ouvrirModule(m),
    },
    el('span', { class: 'module-passerelle', 'aria-hidden': 'true' }),
    visuel,
    el('span', { class: 'module-texte' }, el('span', { class: 'module-nom' }, m.nom), el('span', { class: 'module-role' }, m.role), etat),
    el('span', { class: 'module-fenetres', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')));
    b._etat = etat;
    boutons.set(m.id, b);
    station.append(b);
  }
  boutons.get('chantier').setAttribute('data-focus-initial', '');

  // Flèches : déplacement du focus entre modules (même grille que l'affichage).
  station.addEventListener('keydown', (e) => {
    const b = e.target.closest('.module');
    if (!b) return;
    const m = MODULES.find((x) => x.id === b.dataset.id);
    let cible = null;
    if (e.key === 'ArrowUp') cible = MODULES.find((x) => x.colonne === m.colonne && x.rang === m.rang - 1);
    else if (e.key === 'ArrowDown') {
      cible = MODULES.find((x) => x.colonne === m.colonne && x.rang === m.rang + 1);
      if (!cible) { e.preventDefault(); bPartir.focus(); return; }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const col = e.key === 'ArrowLeft' ? 'gauche' : 'droite';
      cible = MODULES.find((x) => x.colonne === col && x.rang === m.rang);
    } else return;
    e.preventDefault();
    if (cible) boutons.get(cible.id).focus();
  });

  // --- Actions ----------------------------------------------------------------------
  const bPartir = el('button', { class: 'bouton bouton-principal bouton-partir', type: 'button', onclick: partir },
    icone('partir'), el('span', {}, T.partir));
  const bOptions = el('button', { class: 'bouton bouton-icone', type: 'button', onclick: () => ouvrirOptions() },
    icone('options'), el('span', { class: 'bouton-libelle' }, T.options));
  const bMenu = el('button', { class: 'bouton bouton-icone', type: 'button', onclick: menu },
    icone('menu'), el('span', { class: 'bouton-libelle' }, T.menu));
  bPartir.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); boutons.get('marche').focus(); }
  });

  const element = el('section', { id: 'ecran-phare', class: 'ecran', 'aria-label': 'Le Phare' },
    el('header', { class: 'phare-haut' }, barreRes),
    el('div', { class: 'scene' }, station),
    el('nav', { class: 'phare-bas', 'aria-label': 'Actions' }, bPartir, el('div', { class: 'phare-bas-secondaire' }, bOptions, bMenu)));

  // --- Fenêtres ---------------------------------------------------------------------
  function ouvrirModule(m) {
    const construit = partie.etat?.modules[m.id]?.construit;
    const noyaux = partie.etat?.ressources.noyaux ?? 0;
    const contenu = el('div', { class: 'fiche-module' },
      el('div', { class: 'fiche-tete' },
        el('span', { class: 'fiche-icone' }, icone(m.id === 'chantier' ? 'partir' : m.id)),
        el('span', { class: `etiquette ${construit ? 'etiquette-ok' : 'etiquette-verrou'}` }, construit ? T.enService : T.echafaudage)),
      el('p', {}, m.description),
      construit
        ? el('div', { class: 'encart' }, el('p', {}, el('strong', {}, `${T.arriveBientot} : `), m.bientot.toLowerCase() + '.'))
        : el('div', { class: 'encart' },
          el('p', {}, el('strong', {}, `${T.construction} : `), pluriel(m.cout, 'noyau', 'noyaux'),
            ` (vous en avez ${nombre(noyaux)}).`),
          el('p', { class: 'texte-secondaire' }, `${T.arriveBientot} : la construction, puis ${m.bientot.toLowerCase()}.`)));
    ecrans.fenetre({ titre: m.nom, contenu, actions: [{ texte: T.fermer, principal: true }] });
  }

  function ouvrirStock() {
    const r = partie.etat?.ressources || {};
    const contenu = el('ul', { class: 'liste-stock' }, RESSOURCES_PHARE.map((x) =>
      el('li', {},
        el('span', { class: `stock-icone ressource-${x.id}` }, icone(x.id)),
        el('span', { class: 'stock-texte' }, el('strong', {}, x.nom), el('span', { class: 'texte-secondaire' }, x.description)),
        el('span', { class: 'stock-valeur' }, nombre(r[x.id] ?? 0)))));
    ecrans.fenetre({ titre: T.stockTitre, contenu, actions: [{ texte: T.fermer, principal: true }] });
  }

  // --- Mise à jour depuis l'état ----------------------------------------------------
  function rafraichir(etat) {
    if (!etat) return;
    for (const r of RESSOURCES_PHARE) valeurs[r.id].textContent = nombre(etat.ressources[r.id]);
    for (const m of MODULES) {
      const b = boutons.get(m.id);
      const construit = etat.modules[m.id]?.construit;
      b.classList.toggle('module-construit', construit);
      b.classList.toggle('module-echafaudage', !construit);
      b._etat.replaceChildren(construit
        ? T.enService
        : el('span', { class: 'cout' }, el('span', { class: 'cout-mot' }, `${T.echafaudage} · `), icone('noyaux'), pluriel(m.cout, 'noyau', 'noyaux')));
      b.setAttribute('aria-label', `${m.nom}, ${construit ? T.enService : `${T.echafaudage}, ${pluriel(m.cout, 'noyau', 'noyaux')}`}`);
    }
  }
  partie.surChangement(rafraichir);

  const lanterne = station.querySelector('.lanterne-svg');
  return {
    element,
    entrer() {
      rafraichir(partie.etat);
      fond.mode('phare');
      fond.sourceFaisceau(() => {
        const r = lanterne.getBoundingClientRect();
        if (!r.width) return null;
        return { x: r.left + r.width / 2, y: r.top + r.height * (63 / 140) };
      });
    },
  };
}
