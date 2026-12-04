// Couche d'entrée unifiée : souris, tactile, clavier, joystick virtuel.
//
// Le jeu lit des intentions, jamais des touches :
// - entree.vecteur() -> { x, y } entre -1 et 1 (longueur max 1) : clavier (flèches, ZQSD,
//   WASD) et joystick virtuel additionnés. Sert au pilotage direct.
// - entree.surDesignation(element, fn) : un appui bref (clic ou toucher, sans glisser)
//   appelle fn({ x, y }) en pixels relatifs à l'élément. Sert au « va là tout seul ».
// - entree.surAction(nom, fn) : actions ponctuelles 'valider' (Entrée, Espace) et
//   'retour' (Échap). Ignorées quand une fenêtre (dialog) est ouverte.
// - entree.creerJoystick(parent) : joystick tactile flottant (il apparaît sous le pouce,
//   dans parent) ; renvoie { element, actif, detruire }.
// - entree.peripherique : 'souris' | 'tactile' | 'clavier', recopié dans
//   <html data-peripherique> pour adapter l'affichage (aides, joystick).
// Les touches de déplacement ne sont pas lues quand le focus est dans un champ de saisie.

import { ENTREE } from '../data/regles.js';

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

  // Joystick flottant : il apparaît là où le pouce se pose dans `parent` et suit le
  // glissement. Un appui bref sans glisser reste une désignation (surDesignation).
  creerJoystick(parent) {
    const base = document.createElement('div');
    base.className = 'joystick';
    base.setAttribute('aria-hidden', 'true');
    const manche = document.createElement('div');
    manche.className = 'joystick-manche';
    base.append(manche);
    parent.append(base);
    let id = null;
    let ox = 0, oy = 0;
    const RAYON = 64;      // pixels : déplacement du pouce pour la vitesse maximale
    const SEUIL = 12;      // pixels : en dessous, c'est un appui, pas un glissement

    const placer = (e) => {
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      if (d > SEUIL) base.classList.add('actif');
      if (!base.classList.contains('actif')) return;
      if (d > RAYON) { dx *= RAYON / d; dy *= RAYON / d; }
      manche.style.transform = `translate(${dx}px, ${dy}px)`;
      // Zone morte radiale, puis remise à l'échelle pour partir de 0 au bord de la zone.
      const l = Math.min(d, RAYON) / RAYON;
      const zm = ENTREE.zoneMorteJoystick;
      if (l < zm) { joystick.x = 0; joystick.y = 0; return; }
      const k = (l - zm) / (1 - zm) / (l * RAYON);
      joystick.x = dx * k; joystick.y = dy * k;
    };
    const relacher = (e) => {
      if (e && e.pointerId !== id) return;
      id = null;
      joystick.x = 0; joystick.y = 0;
      manche.style.transform = '';
      base.classList.remove('actif', 'pose');
    };
    const bas = (e) => {
      if (id !== null || (e.pointerType !== 'touch' && e.pointerType !== 'pen')) return;
      if (e.target.closest('button, a, input')) return;
      id = e.pointerId;
      const r = parent.getBoundingClientRect();
      ox = e.clientX; oy = e.clientY;
      base.style.left = `${ox - r.left}px`;
      base.style.top = `${oy - r.top}px`;
      base.classList.add('pose');
      try { parent.setPointerCapture(id); } catch { /* pointeur déjà relâché */ }
    };
    const bouge = (e) => { if (e.pointerId === id) placer(e); };
    parent.addEventListener('pointerdown', bas);
    parent.addEventListener('pointermove', bouge);
    parent.addEventListener('pointerup', relacher);
    parent.addEventListener('pointercancel', relacher);
    parent.addEventListener('lostpointercapture', relacher);

    return {
      element: base,
      get actif() { return base.classList.contains('actif'); },
      detruire: () => {
        relacher();
        parent.removeEventListener('pointerdown', bas);
        parent.removeEventListener('pointermove', bouge);
        parent.removeEventListener('pointerup', relacher);
        parent.removeEventListener('pointercancel', relacher);
        parent.removeEventListener('lostpointercapture', relacher);
        base.remove();
      },
    };
  },
};

definirPeripherique(matchMedia('(pointer: coarse)').matches ? 'tactile' : 'souris');
