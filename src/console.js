// Interface de l'exploration façon console militaire (E2d) : onglets en haut à gauche,
// cargaison en haut à droite, journal des événements à gauche, panneau contamination et
// soute, et la console en métal en bas : minicarte en direct, panneau central (vaisseau en
// hologramme filaire, héros, état), portrait du héros, grille de commandes (boutons ronds).
// Construit le DOM seulement ; expedition.js le fait vivre.
//
// const c = creerConsole(actions) ; actions = { deplacer, stop, interagir, radar,
//   distorsion, zoomPlus, zoomMoins, rentrer, galaxie, cargaison, options, aide, echelleCarte }.
// c.hud (à poser sur la carte), c.el (éléments nommés : voir plus bas), c.boutons (grille),
// c.journal(texte, genre?) ajoute une ligne (genre : 'alerte', 'gain', 'info'),
// c.majTouches(nomTouche) affiche les touches réattribuables (légende de la grille),
// c.majEtat({ etat, vitesse }) met à jour le panneau central (sans réécrire ce qui n'a pas changé).
// La jauge d'assaut du combat (E4) existe en composant prêt : creerJaugeAssaut().

import { el, svg } from './outils.js';
import { ICONES } from './icones.js';
import { RESSOURCES } from '../data/ressources.js';
import { TEXTES } from '../data/textes.js';
import { JOURNAL } from '../data/rendu3d.js';

const T = TEXTES.expedition;
const C = TEXTES.console;
const RES_CARGO = RESSOURCES.filter((r) => !r.soute && r.id !== 'noyaux').map((r) => r.id);

// Icônes de la grille (traits, 30 x 30).
const PICTOS = {
  deplacer: 'M5 15h18M17 8l7 7-7 7',
  stop: 'M9 9l12 12M21 9L9 21',
  interagir: 'M5 15h11M12 10l5 5-5 5M22 7v16',
  radar: 'M15 23a8 8 0 1 1 8-8M15 19a4 4 0 1 1 4-4M15 15l7-7',
  distorsion: 'M5 8l7 7-7 7M14 8l7 7-7 7M23 8v14',
  zoomPlus: 'M13 6a7 7 0 1 0 .1 0M10 13h6M13 10v6M18 18l6 6',
  zoomMoins: 'M13 6a7 7 0 1 0 .1 0M10 13h6M18 18l6 6',
  rentrer: 'M12 25h6l-1-13h-4zM10 8h10v4H10zM15 4v4M6 25h18',
  tir: 'M5 15h14M19 10l6 5-6 5',
  bouclier: 'M15 5l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V8z',
};

// Hologramme filaire du vaisseau (vert console), vu de dessus.
const HOLOGRAMME = '<g fill="none" stroke="currentColor" stroke-width="1.2"><polygon points="10,34 44,20 92,22 132,38 92,54 44,58 10,46"/><polygon points="44,20 60,4 82,6 92,22"/><polygon points="44,58 60,70 82,68 92,54"/><path d="M24 40 H122 M60 22 V56 M84 22 V54 M10 34 L132 38 M10 46 L132 38"/></g><g fill="currentColor" opacity=".25"><polygon points="44,20 92,22 92,54 44,58"/></g>';
// Portrait du héros : casque, visière ambre qui grésille (CSS).
const PORTRAIT = '<defs><radialGradient id="pfond" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="#2a1a0c"/><stop offset="1" stop-color="#030303"/></radialGradient><linearGradient id="pcasque" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b959d"/><stop offset=".5" stop-color="#3a4249"/><stop offset="1" stop-color="#0d1013"/></linearGradient></defs>'
  + '<rect width="88" height="122" fill="url(#pfond)"/><path d="M6 122 L12 88 Q44 74 76 88 L82 122 Z" fill="url(#pcasque)" stroke="#000"/><path d="M18 58 Q18 18 44 16 Q70 18 70 58 L66 80 Q44 92 22 80 Z" fill="url(#pcasque)" stroke="#000"/><path class="visiere" d="M24 46 L64 46 L60 60 L28 60 Z" fill="#ffb347"/><path d="M28 70 h8 M52 70 h8" stroke="#6b3a1c" stroke-width="3"/>';

export function creerConsole(actions) {
  // --- Grille de commandes ---------------------------------------------------------------
  const legende = el('div', { class: 'cmd-legende', 'aria-hidden': 'true' }, C.commandes);
  const boutons = {};
  const bouton = (id, nom, { classe = '', bientot = false, secondaire = false } = {}) => {
    const b = el('button', {
      class: `cmd-bouton ${classe} ${bientot ? 'lk' : ''} ${secondaire ? 'secondaire' : ''}`.trim(), type: 'button', 'aria-label': nom, 'data-id': id,
      'aria-disabled': bientot ? 'true' : undefined,
      onclick: () => { if (!bientot && b.getAttribute('aria-disabled') !== 'true') actions[id]?.(); },
    }, el('span', { class: 'o' }, svg(`<path d="${PICTOS[id]}"/>`, 'viewBox="0 0 30 30"')));
    b.dataset.nom = nom;
    const montrer = () => { legende.textContent = b.dataset.legende || nom; };
    b.addEventListener('pointerenter', montrer);
    b.addEventListener('focus', montrer);
    b.addEventListener('pointerleave', () => { legende.textContent = C.commandes; });
    b.addEventListener('blur', () => { legende.textContent = C.commandes; });
    boutons[id] = b;
    return b;
  };
  const grille = el('div', { class: 'cmd-grille', role: 'group', 'aria-label': C.commandes },
    bouton('deplacer', C.deplacer, { secondaire: true }),
    bouton('stop', C.stop),
    bouton('interagir', C.interagir, { classe: 'exp-interagir' }),
    bouton('radar', C.radar, { secondaire: true }),
    bouton('distorsion', T.distorsion, { classe: 'exp-distorsion' }),
    bouton('zoomPlus', T.zoomPlus, { classe: 'exp-zoom-bouton' }),
    bouton('zoomMoins', T.zoomMoins, { classe: 'exp-zoom-bouton' }),
    bouton('rentrer', T.rentrer, { classe: 'bouton-rentrer' }),
    bouton('tir', C.tir, { bientot: true, secondaire: true }),
    bouton('bouclier', C.bouclier, { bientot: true, secondaire: true }));
  // Charge de la distorsion : jauge sous l'orbe (comme en E2c).
  boutons.distorsion.append(el('span', { class: 'exp-distorsion-jauge', 'aria-hidden': 'true' }));
  boutons.distorsion.setAttribute('aria-pressed', 'false');
  boutons.distorsion.dataset.etat = 'arret';
  boutons.deplacer.setAttribute('aria-pressed', 'false');
  boutons.tir.dataset.legende = `${C.tir} · ${C.bientot}`;
  boutons.bouclier.dataset.legende = `${C.bouclier} · ${C.bientot}`;
  const cmd = el('div', { class: 'console-cmd metal' }, el('div', { class: 'hachures', 'aria-hidden': 'true' }), legende, el('div', { class: 'ecran-vert cmd-ecran' }, grille));

  // --- Minicarte -----------------------------------------------------------------------
  const miniCanvas = el('canvas', { class: 'minicarte ecran-vert', 'aria-label': C.minicarte, role: 'img' });
  const bEchelle = el('button', { class: 'bouton-petit', type: 'button', 'aria-label': C.echelleGalaxie, title: C.echelleGalaxie, onclick: () => actions.echelleCarte?.() },
    svg('<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5l5 5"/>', 'viewBox="0 0 24 24" class="icone"'));
  const horlogeExp = el('span', { class: 'console-horloge' }, '00:00');
  const mm = el('div', { class: 'console-mm metal' }, horlogeExp, el('div', { class: 'hachures', 'aria-hidden': 'true' }), miniCanvas, bEchelle);

  // --- Panneau central -----------------------------------------------------------------
  const etatTexte = el('span', { class: 'info-etat' }, '');
  const vitesseTexte = el('span', { class: 'info-vitesse' }, '');
  const nomHeros = el('strong', { class: 'info-nom' }, C.heros);
  const metierHeros = el('span', { class: 'info-metier' }, '');
  const info = el('div', { class: 'console-info metal' },
    el('div', { class: 'ecran-vert info-ecran' },
      el('div', { class: 'info-holo' }, svg(HOLOGRAMME, 'viewBox="0 0 140 74" class="hologramme"'), el('span', { class: 'info-coque' }, C.coque)),
      el('div', { class: 'info-textes' }, nomHeros, metierHeros, etatTexte, vitesseTexte)));
  const portrait = el('div', { class: 'console-portrait metal', 'aria-hidden': 'true' }, svg(PORTRAIT, 'viewBox="0 0 88 122" class="portrait-svg"'));
  const consoleBas = el('div', { class: 'exp-console' }, mm, info, portrait, cmd);

  // --- Onglets (haut gauche) -------------------------------------------------------------
  const nomGalaxie = el('span', { class: 'exp-nom' });
  const metaGalaxie = el('span', { class: 'exp-meta' });
  const bGalaxie = el('button', { class: 'onglet exp-galaxie', type: 'button', onclick: () => actions.galaxie() }, nomGalaxie, metaGalaxie);
  const bOptions = el('button', { class: 'onglet onglet-court', type: 'button', onclick: () => actions.options() }, C.options);
  const bAide = el('button', { class: 'onglet onglet-court onglet-aide', type: 'button', onclick: () => actions.aide() }, C.aide);
  const onglets = el('nav', { class: 'exp-onglets', 'aria-label': C.onglets }, bGalaxie, bOptions, bAide);

  // --- Cargaison (haut droite) ------------------------------------------------------------
  const valeursCargo = {};
  const cargo = el('button', { class: 'exp-cargaison', type: 'button', 'aria-label': T.cargaison, onclick: () => actions.cargaison() },
    el('span', { class: 'exp-cargaison-liste' }, RES_CARGO.map((id) => {
      valeursCargo[id] = el('span', { class: 'exp-cargo-valeur' }, '0');
      return el('span', { class: `exp-cargo ressource-${id}`, 'data-id': id, title: RESSOURCES.find((r) => r.id === id).nom },
        svg(ICONES[id], 'viewBox="0 0 24 24" class="icone"'), valeursCargo[id]);
    })));

  // --- Contamination et soute -----------------------------------------------------------
  const valContamination = el('span', { class: 'exp-jauge-valeur' });
  const niveau = el('span', { class: 'exp-jauge-niveau' });
  const rempli = el('span', { class: 'exp-jauge-rempli' });
  const jauge = el('div', {
    class: 'exp-contamination', role: 'meter', 'aria-label': T.contamination, 'aria-valuemin': '0', 'aria-valuemax': '100',
  },
  el('div', { class: 'exp-jauge-tete' }, el('span', { class: 'exp-jauge-nom' }, T.contamination), niveau, valContamination),
  el('div', { class: 'exp-jauge-piste', 'aria-hidden': 'true' }, rempli));
  const valSoute = el('span', { class: 'exp-soute-valeur' });
  const cellules = el('span', { class: 'exp-soute-cellules', 'aria-hidden': 'true' });
  const soute = el('div', { class: 'exp-soute ressource-carburant', role: 'meter', 'aria-label': T.soute, 'aria-valuemin': '0' },
    svg(ICONES.carburant, 'viewBox="0 0 24 24" class="icone"'),
    el('span', { class: 'exp-soute-nom' }, T.soute), cellules, valSoute);
  const cote = el('div', { class: 'exp-cote' }, jauge, soute);

  // --- Journal -------------------------------------------------------------------------
  const journalEl = el('div', { class: 'exp-journal', role: 'log', 'aria-live': 'off' });
  let horodateur = () => '00:00';

  // --- Bouton Examiner (au-dessus de la console) ---------------------------------------
  const libelleAction = el('span', { class: 'exp-action-texte' });
  const toucheAction = el('kbd', { class: 'touche-clavier', 'aria-hidden': 'true' });
  const bAction = el('button', { class: 'bouton bouton-principal exp-action', type: 'button', hidden: true, onclick: () => actions.interagir() }, libelleAction, toucheAction);

  const hud = el('div', { class: 'exp-hud' }, onglets, cargo, journalEl, cote, bAction, consoleBas);

  let etatAffiche = '', vitesseAffichee = '';
  return {
    hud,
    boutons,
    el: {
      miniCanvas, bEchelle, horlogeExp, bGalaxie, nomGalaxie, metaGalaxie, cargo, valeursCargo, valContamination, niveau, rempli, jauge,
      valSoute, cellules, soute, bAction, libelleAction, toucheAction, consoleBas, onglets, cote, journal: journalEl, metierHeros, nomHeros, legende,
    },
    definirHorodateur(fn) { horodateur = fn; },
    journal(texte, genre = '') {
      const ligne = el('div', { class: `journal-ligne ${genre}` }, el('span', { class: 't' }, `[${horodateur()}]`), ' ', texte);
      ligne.style.animationDuration = `${JOURNAL.duree}s`;
      ligne.addEventListener('animationend', () => ligne.remove());
      journalEl.append(ligne);
      while (journalEl.childElementCount > JOURNAL.lignes) journalEl.firstElementChild.remove();
    },
    viderJournal() { journalEl.replaceChildren(); },
    majTouches(nomTouche) {
      for (const [id, b] of Object.entries(boutons)) {
        if (b.classList.contains('lk')) continue;
        const k = nomTouche(id);
        b.dataset.legende = k ? `${b.dataset.nom} · ${k}` : b.dataset.nom;
        if (k) b.setAttribute('aria-keyshortcuts', k); else b.removeAttribute('aria-keyshortcuts');
      }
    },
    majEtat({ etat, vitesse }) {
      if (etat !== etatAffiche) { etatAffiche = etat; etatTexte.textContent = etat; }
      if (vitesse !== vitesseAffichee) { vitesseAffichee = vitesse; vitesseTexte.textContent = vitesse; }
    },
  };
}

// Jauge d'assaut du combat (E4) : composant prêt à l'emploi, pas encore affiché.
// const j = creerJaugeAssaut() ; j.element ; j.position(0..1) ; j.zone(debut, fin).
export function creerJaugeAssaut() {
  const curseur = el('div', { class: 'assaut-curseur' });
  const zone = el('div', { class: 'assaut-zone' });
  const element = el('div', { class: 'jauge-assaut' },
    el('div', { class: 'assaut-tete' }, el('span', {}, C.jaugeAssaut), el('span', { class: 'texte-secondaire' }, C.frappeParfaite)),
    el('div', { class: 'assaut-piste' }, el('div', { class: 'assaut-fond' }), zone, curseur));
  return {
    element,
    position(p) { curseur.style.left = `${(p * 100).toFixed(2)}%`; },
    zone(a, b) { zone.style.left = `${a * 100}%`; zone.style.width = `${(b - a) * 100}%`; },
  };
}

