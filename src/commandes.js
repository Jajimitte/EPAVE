// Écran Commandes (Options) : réattribuer la touche de chaque action du clavier.
//
// ouvrirCommandes() ouvre une fenêtre par-dessus les Options. Une ligne par commande
// (data/regles.js, COMMANDES) : son nom et un bouton qui montre la touche. Activer le bouton
// (clic, toucher, Entrée) attend la prochaine touche (entree.capturer) ; Échap ou un second
// appui annule. Les conflits (même touche pour deux actions) sont signalés sur les deux
// lignes et sous la liste, sans rien bloquer. « Par défaut » rétablit tout. Chaque
// changement est enregistré tout de suite dans les réglages (reglages.changer('touches')).
// Touches réservées (flèches, Échap, Entrée, Espace, Tab, modificateurs) : refusées.

import { el } from './outils.js';
import { ecrans } from './ecrans.js';
import { entree } from './entree.js';
import { reglages, touchesParDefaut } from './reglages.js';
import { TEXTES } from '../data/textes.js';
import { COMMANDES } from '../data/regles.js';

const T = TEXTES.commandes;

export function ouvrirCommandes() {
  let annulerCapture = null;
  let enAttente = null;
  const boutons = new Map();
  const statut = el('p', { class: 'commandes-statut', role: 'status', 'aria-live': 'polite' });

  const liste = el('ul', { class: 'commandes-liste' }, COMMANDES.map((c) => {
    const b = el('button', {
      class: 'bouton touche-bouton', type: 'button', 'data-action': c.id,
      onclick: () => (enAttente === c.id ? arreter(T.annule) : attendre(c.id)),
    });
    boutons.set(c.id, b);
    return el('li', { class: 'commandes-ligne' }, el('span', { class: 'commandes-nom', id: `cmd-${c.id}` }, c.nom), b);
  }));

  function conflits() {
    const t = reglages.valeurs.touches;
    const vus = new Map();
    const paires = [];
    for (const c of COMMANDES) {
      const code = t[c.id]?.code;
      if (vus.has(code)) paires.push([vus.get(code), c]); else vus.set(code, c);
    }
    return paires;
  }

  function afficher(message = '') {
    const paires = conflits();
    const enConflit = new Set(paires.flat().map((c) => c.id));
    for (const c of COMMANDES) {
      const b = boutons.get(c.id);
      const nom = enAttente === c.id ? T.attente : entree.nomTouche(c.id);
      b.textContent = nom;
      b.classList.toggle('attente', enAttente === c.id);
      b.classList.toggle('conflit', enConflit.has(c.id));
      b.setAttribute('aria-label', T.changer.replace('{action}', c.nom).replace('{touche}', entree.nomTouche(c.id)));
    }
    const texteConflit = paires.map(([a, b]) => T.conflit.replace('{a}', a.nom).replace('{b}', b.nom)).join(' ');
    statut.textContent = [message, texteConflit].filter(Boolean).join(' ') || T.aucunConflit;
    statut.classList.toggle('alerte', paires.length > 0);
  }

  function arreter(message) {
    annulerCapture?.();
    annulerCapture = null;
    const id = enAttente;
    enAttente = null;
    afficher(message);
    if (id) boutons.get(id).focus({ preventScroll: true });
  }

  function attendre(id) {
    annulerCapture?.();
    enAttente = id;
    afficher();
    annulerCapture = entree.capturer((code, nom) => {
      annulerCapture = null;
      if (!code) return arreter(T.annule);
      if (entree.toucheReservee(code)) return arreter(T.reservee.replace('{t}', entree.nomDeCode(code)));
      const touches = { ...reglages.valeurs.touches, [id]: { code, nom: nom || '' } };
      reglages.changer('touches', touches);
      const c = COMMANDES.find((x) => x.id === id);
      arreter(T.attribuee.replace('{action}', c.nom).replace('{touche}', entree.nomTouche(id)));
    });
  }

  const contenu = el('div', { class: 'commandes' }, el('p', { class: 'option-aide' }, T.aide), liste);
  const fermer = ecrans.fenetre({
    titre: T.titre, contenu, classe: 'fenetre-commandes',
    actions: [
      { texte: T.defaut, action: () => { annulerCapture?.(); enAttente = null; reglages.changer('touches', touchesParDefaut()); afficher(T.retablies); } },
      { texte: T.fermer, principal: true },
    ],
  });
  // Fermer la fenêtre (bouton, Échap, fond) annule une saisie en cours.
  const dlg = liste.closest('dialog');
  // Le message (conflits, touche attribuée) va dans la barre d'actions : il reste visible
  // sans faire défiler la fenêtre, même sur un téléphone couché.
  (dlg?.querySelector('.fenetre-actions') || contenu).prepend(statut);
  dlg?.addEventListener('close', () => { annulerCapture?.(); annulerCapture = null; });
  afficher();
  boutons.get(COMMANDES[0].id).focus({ preventScroll: true });
  return fermer;
}
