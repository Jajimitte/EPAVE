// Couche d'entrée unifiée : souris, tactile, clavier, joystick virtuel.
//
// Le jeu lit des intentions, jamais des touches :
// - entree.vecteur() -> { x, y } entre -1 et 1 (longueur max 1) : clavier (flèches, ZQSD,
//   WASD) et joystick virtuel additionnés. Sert au pilotage direct.
// - entree.surDesignation(element, fn) : un appui bref (clic ou toucher, sans glisser)
//   appelle fn({ x, y }) en pixels relatifs à l'élément. Sert au « va là tout seul ».
// - entree.surAction(nom, fn) : actions ponctuelles 'valider' (Entrée, Espace) et
//   'retour' (Échap). Ignorées quand une fenêtre (dialog) est ouverte.
// - entree.creerJoystick(parent) : ajoute un joystick tactile ; renvoie { element, detruire }.
//   Affiché seulement quand le dernier périphérique utilisé est le tactile (CSS).
// - entree.peripherique : 'souris' | 'tactile' | 'clavier', recopié dans
//   <html data-peripherique> pour adapter l'affichage (aides, joystick).
// Les touches de déplacement ne sont pas lues quand le focus est dans un champ de saisie.

import { ESSAI_PILOTAGE } from '../data/regles.js';

const DIRECTIONS = {
  ArrowUp: 'haut', ArrowDown: 'bas', ArrowLeft: 'gauche', ArrowRight: 'droite',
  z: 'haut', w: 'haut', s: 'bas', q: 'gauche', a: 'gauche', d: 'droite',
};
const ACTIONS = { Enter: 'valider', ' ': 'valider', Escape: 'retour' };

const enfoncees = new Set();
const joystick = { x: 0, y: 0 };
const abonnesAction = new Map();
const abonnesPeripherique = new Set();

function champDeSaisie(cible) {
  return cible instanceof HTMLElement && (cible.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName));
}

function fenetreOuverte() {
  return Boolean(document.querySelector('dialog[open]'));
}

function definirPeripherique(p) {
  if (entree.peripherique === p) return;
  entree.peripherique = p;
  document.documentElement.dataset.peripherique = p;
  for (const fn of [...abonnesPeripherique]) fn(p);
}

window.addEventListener('keydown', (e) => {
  definirPeripherique('clavier');
  if (champDeSaisie(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  const cle = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const dir = DIRECTIONS[cle];
  if (dir && !fenetreOuverte()) enfoncees.add(dir);
  const action = ACTIONS[e.key];
  if (action && !fenetreOuverte() && !e.repeat) {
    for (const fn of [...(abonnesAction.get(action) || [])]) fn(e);
  }
});

window.addEventListener('keyup', (e) => {
  const cle = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const dir = DIRECTIONS[cle];
  if (dir) enfoncees.delete(dir);
});

window.addEventListener('blur', () => { enfoncees.clear(); joystick.x = 0; joystick.y = 0; });

window.addEventListener('pointerdown', (e) => {
  definirPeripherique(e.pointerType === 'touch' || e.pointerType === 'pen' ? 'tactile' : 'souris');
}, true);

export const entree = {
  peripherique: null,

  vecteur() {
    let x = (enfoncees.has('droite') ? 1 : 0) - (enfoncees.has('gauche') ? 1 : 0);
    let y = (enfoncees.has('bas') ? 1 : 0) - (enfoncees.has('haut') ? 1 : 0);
    const lc = Math.hypot(x, y);
    if (lc > 0) { x /= lc; y /= lc; }
    x += joystick.x; y += joystick.y;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  },

  actif() {
    const v = entree.vecteur();
    return v.x !== 0 || v.y !== 0;
  },

  surAction(nom, fn) {
    if (!abonnesAction.has(nom)) abonnesAction.set(nom, new Set());
    abonnesAction.get(nom).add(fn);
    return () => abonnesAction.get(nom).delete(fn);
  },

  surPeripherique(fn) {
    abonnesPeripherique.add(fn);
    return () => abonnesPeripherique.delete(fn);
  },

  surDesignation(element, fn) {
    let depart = null;
    const bas = (e) => {
      if (e.button !== 0 || e.target.closest('.joystick, button, a, input')) return;
      depart = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    };
    const haut = (e) => {
      if (!depart || e.pointerId !== depart.id) return;
      const glisse = Math.hypot(e.clientX - depart.x, e.clientY - depart.y);
      const long = performance.now() - depart.t;
      depart = null;
      if (glisse > 12 || long > 700) return;
      const r = element.getBoundingClientRect();
      fn({ x: e.clientX - r.left, y: e.clientY - r.top });
    };
    const annuler = () => { depart = null; };
    element.addEventListener('pointerdown', bas);
    element.addEventListener('pointerup', haut);
    element.addEventListener('pointercancel', annuler);
    return () => {
      element.removeEventListener('pointerdown', bas);
      element.removeEventListener('pointerup', haut);
      element.removeEventListener('pointercancel', annuler);
    };
  },

  creerJoystick(parent) {
    const base = document.createElement('div');
    base.className = 'joystick';
    base.setAttribute('aria-hidden', 'true');
    const manche = document.createElement('div');
    manche.className = 'joystick-manche';
    base.append(manche);
    parent.append(base);
    let id = null;

    const placer = (e) => {
      const r = base.getBoundingClientRect();
      const rayon = r.width / 2;
      let dx = (e.clientX - (r.left + rayon)) / rayon;
      let dy = (e.clientY - (r.top + rayon)) / rayon;
      const l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      manche.style.transform = `translate(${dx * rayon * 0.55}px, ${dy * rayon * 0.55}px)`;
      // Zone morte radiale, puis remise à l'échelle pour partir de 0 au bord de la zone.
      const lm = Math.min(l, 1);
      const zm = ESSAI_PILOTAGE.zoneMorteJoystick;
      if (lm < zm) { joystick.x = 0; joystick.y = 0; return; }
      const k = (lm - zm) / (1 - zm) / (l || 1);
      joystick.x = dx * k * Math.max(l, 1);
      joystick.y = dy * k * Math.max(l, 1);
    };
    const relacher = () => {
      id = null;
      joystick.x = 0; joystick.y = 0;
      manche.style.transform = '';
      base.classList.remove('actif');
    };
    base.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      id = e.pointerId;
      try { base.setPointerCapture(id); } catch { /* pointeur déjà relâché */ }
      base.classList.add('actif');
      placer(e);
    });
    base.addEventListener('pointermove', (e) => { if (e.pointerId === id) placer(e); });
    base.addEventListener('pointerup', relacher);
    base.addEventListener('pointercancel', relacher);
    base.addEventListener('lostpointercapture', relacher);

    return { element: base, detruire: () => { relacher(); base.remove(); } };
  },
};

definirPeripherique(matchMedia('(pointer: coarse)').matches ? 'tactile' : 'souris');
