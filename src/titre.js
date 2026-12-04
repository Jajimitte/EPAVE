// Écran titre : ÉPAVE, Continuer (si une sauvegarde existe), Nouvelle partie, Options.

import { el, duree } from './outils.js';
import { ecrans } from './ecrans.js';
import { partie } from './sauvegarde.js';
import { horloge } from './horloge.js';
import { fond } from './fond.js';
import { ouvrirOptions } from './options.js';
import { TEXTES } from '../data/textes.js';
import { VERSION_JEU } from '../data/regles.js';
import { metaGalaxie } from './galaxie.js';

const T = TEXTES.titre;

export function creerTitre({ commencer, continuer }) {
  const infoContinuer = el('span', { class: 'bouton-detail' });
  const bContinuer = el('button', { class: 'bouton bouton-principal bouton-titre', type: 'button', onclick: continuer },
    el('span', {}, T.continuer), infoContinuer);
  const bNouvelle = el('button', { class: 'bouton bouton-titre', type: 'button', onclick: () => {
    if (!partie.existe()) return commencer();
    ecrans.fenetre({
      titre: T.ecraserTitre,
      contenu: el('p', {}, T.ecraserTexte),
      actions: [
        { texte: T.annuler, principal: true },
        { texte: T.ecraserOui, action: (fermer) => { fermer(); commencer(); } },
      ],
    });
  } }, T.nouvellePartie);
  const bOptions = el('button', { class: 'bouton bouton-titre', type: 'button', onclick: () => ouvrirOptions() }, T.options);

  const element = el('section', { id: 'ecran-titre', class: 'ecran', 'aria-label': 'Écran titre' },
    el('div', { class: 'titre-bloc' },
      el('h1', { class: 'titre-jeu' }, 'ÉPAVE'),
      el('p', { class: 'titre-sous' }, T.sousTitre)),
    el('nav', { class: 'titre-menu', 'aria-label': 'Menu principal' }, bContinuer, bNouvelle, bOptions),
    el('p', { class: 'titre-version' }, `Version ${VERSION_JEU}`));

  function rafraichir() {
    const existe = partie.existe();
    bContinuer.hidden = !existe;
    bContinuer.toggleAttribute('data-focus-initial', existe);
    bNouvelle.toggleAttribute('data-focus-initial', !existe);
    bNouvelle.classList.toggle('bouton-principal', !existe);
    if (existe) {
      const d = partie.apercu();
      const h = d?.derniereHeure;
      const ms = h ? horloge.ecouleDepuis(h) : 0;
      const quand = !h ? '' : `${T.derniereVisite} : ${ms < 60000 ? "à l'instant" : `il y a ${duree(ms)}`}`;
      infoContinuer.textContent = d?.expedition ? `${T.enExpedition} ${metaGalaxie(d.expedition.graine).nom}` : quand;
    }
  }

  return {
    element,
    entrer() { fond.mode('titre'); rafraichir(); },
    rafraichir,
  };
}
