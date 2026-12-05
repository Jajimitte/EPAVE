// Couche d'entrée unifiée : souris, tactile, clavier, joystick virtuel.
//
// Le jeu lit des intentions, jamais des touches :
// - entree.vecteur() -> { x, y } entre -1 et 1 (longueur max 1) : clavier et joystick
//   virtuel additionnés. Sert au pilotage direct.
// - entree.surDesignation(element, fn) : un appui bref (clic ou toucher, sans glisser, d'un
//   seul doigt) appelle fn({ x, y }) en pixels relatifs à l'élément. Sert au « va là tout seul ».
// - entree.surAction(nom, fn) : actions ponctuelles, ignorées quand une fenêtre est ouverte :
//   'valider' (Entrée, Espace), 'interagir', 'distorsion', 'zoomPlus', 'zoomMoins', 'fermer'.
//   Fenêtre ouverte : la touche « Fermer » ferme la fenêtre du dessus et « Interagir » appuie
//   sur son bouton marqué [data-touche="interagir"] (par exemple « Sonder »).
// - entree.surZoom(element, fn) : molette et pincement à deux doigts sur l'élément ;
//   fn(facteur) avec facteur > 1 pour rapprocher.
// - entree.creerJoystick(parent) : joystick tactile flottant (il apparaît sous le pouce,
//   dans parent) ; renvoie { element, actif, detruire }. Un second doigt le relâche (pincement).
// - entree.peripherique : 'souris' | 'tactile' | 'clavier', recopié dans
//   <html data-peripherique> pour adapter l'affichage (aides, touche des boutons).
//
// Clavier : chaque commande (data/regles.js, COMMANDES) a une touche réattribuable, repérée
// par sa position physique (KeyboardEvent.code) et gardée dans les réglages. Toujours actives
// en plus : flèches, Échap (fermer), Entrée et Espace (valider), + et - (zoom).
// - entree.touche(action) -> code ; entree.nomTouche(action) -> étiquette à afficher (« Z »).
// - entree.capturer(fn) : la prochaine touche est donnée à fn(code, nom) au lieu d'agir
//   (écran Commandes) ; Échap donne fn(null). Renvoie une fonction d'annulation.
// - entree.toucheReservee(code) : touches qu'on ne peut pas attribuer.
// Maj (E2c, distorsion par défaut) s'attribue comme une touche ordinaire ; attribuée à
// « Maj gauche », la touche Maj droite fait la même chose. Ctrl, Alt et Méta restent réservées.
// Les touches ne sont pas lues quand le focus est dans un champ de saisie.

import { ENTREE, COMMANDES } from '../data/regles.js';
import { reglages } from './reglages.js';

const FLECHES = { ArrowUp: 'haut', ArrowDown: 'bas', ArrowLeft: 'gauche', ArrowRight: 'droite' };
const DIRECTIONS = new Set(['haut', 'bas', 'gauche', 'droite']);
const FIXES = { Enter: 'valider', ' ': 'valider', Escape: 'fermer', '+': 'zoomPlus', '-': 'zoomMoins' };
const MODIFICATEURS = new Set(['ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'AltGraph']);
const RESERVEES = new Set(['Tab', 'Enter', 'NumpadEnter', 'Space', 'Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'CapsLock', 'ContextMenu', 'OSLeft', 'OSRight', 'Fn', ...MODIFICATEURS]);
const REPETABLES = new Set(['zoomPlus', 'zoomMoins']);
const NOMS = {
  ShiftLeft: 'Maj', ShiftRight: 'Maj droite', Escape: 'Échap', Space: 'Espace', Enter: 'Entrée', Backspace: 'Retour arr.', Delete: 'Suppr', Insert: 'Inser',
  Home: 'Début', End: 'Fin', PageUp: 'Page préc.', PageDown: 'Page suiv.', NumpadAdd: 'Pavé +', NumpadSubtract: 'Pavé -',
  NumpadMultiply: 'Pavé *', NumpadDivide: 'Pavé /', NumpadDecimal: 'Pavé .',
};
// Clavier AZERTY (navigateurs sans navigator.keyboard) : lettres qui ne sont pas à la même place.
const AZERTY = { KeyQ: 'A', KeyA: 'Q', KeyW: 'Z', KeyZ: 'W', KeyM: ',', Semicolon: 'M' };

const enfoncees = new Map(); // code -> directions
const joystick = { x: 0, y: 0 };
const abonnesAction = new Map();
const abonnesPeripherique = new Set();
const abonnesMulti = new Set();
let capture = null;
let carteClavier = null;
try { navigator.keyboard?.getLayoutMap?.().then((m) => { carteClavier = m; }, () => {}); } catch { /* API absente */ }

// Doigts posés (pointeurs tactiles), pour reconnaître un geste à deux doigts.
const doigts = new Map();
let gesteMulti = false;

function champDeSaisie(cible) {
  return cible instanceof HTMLElement && (cible.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName));
}

function fenetreOuverte() {
  return Boolean(document.querySelector('dialog[open]'));
}

function fenetreDuDessus() {
  const l = document.querySelectorAll('dialog[open]');
  return l[l.length - 1] || null;
}

function definirPeripherique(p) {
  if (entree.peripherique === p) return;
  entree.peripherique = p;
  document.documentElement.dataset.peripherique = p;
  for (const fn of [...abonnesPeripherique]) fn(p);
}

function nomDeCode(code) {
  if (NOMS[code]) return NOMS[code];
  const c = carteClavier?.get?.(code);
  if (c) return c.toUpperCase();
  if (/^fr\b/i.test(navigator.language || '') && AZERTY[code]) return AZERTY[code];
  let m = /^Key([A-Z])$/.exec(code);
  if (m) return m[1];
  m = /^(?:Digit|Numpad)(\d)$/.exec(code);
  if (m) return code.startsWith('Numpad') ? `Pavé ${m[1]}` : m[1];
  return code;
}

// Actions attribuées à une touche physique (plusieurs en cas de conflit).
function actionsDe(code) {
  const t = reglages.valeurs.touches;
  return COMMANDES.filter((c) => t[c.id]?.code === code || (code === 'ShiftRight' && t[c.id]?.code === 'ShiftLeft')).map((c) => c.id);
}

function declencher(action, e) {
  if (fenetreOuverte()) {
    const dlg = fenetreDuDessus();
    if (action === 'fermer' && e.key !== 'Escape') {
      // Échap est géré par la fenêtre elle-même ; une autre touche « Fermer » fait pareil.
      e.preventDefault();
      dlg.dispatchEvent(new Event('cancel', { cancelable: true }));
    } else if (action === 'interagir') {
      const b = dlg.querySelector('[data-touche="interagir"]:not([disabled])');
      if (b) { e.preventDefault(); b.click(); }
    }
    return;
  }
  for (const fn of [...(abonnesAction.get(action) || [])]) fn(e);
}

window.addEventListener('keydown', (e) => {
  if (capture) {
    if (MODIFICATEURS.has(e.code)) return;
    e.preventDefault();
    e.stopPropagation();
    const fn = capture;
    capture = null;
    if (e.key === 'Escape') fn(null, null);
    else fn(e.code, e.key.length === 1 && e.key !== ' ' ? e.key.toUpperCase() : NOMS[e.code] ? '' : nomDeCode(e.code));
    return;
  }
  definirPeripherique('clavier');
  if (champDeSaisie(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  const liees = actionsDe(e.code);
  // Déplacements : flèches, et touches attribuées.
  const dirs = liees.filter((a) => DIRECTIONS.has(a));
  if (FLECHES[e.key]) dirs.push(FLECHES[e.key]);
  if (dirs.length && !fenetreOuverte()) enfoncees.set(e.code || e.key, dirs);
  // Actions ponctuelles.
  const ponctuelles = new Set(liees.filter((a) => !DIRECTIONS.has(a)));
  if (FIXES[e.key]) ponctuelles.add(FIXES[e.key]);
  for (const a of ponctuelles) {
    if (e.repeat && !REPETABLES.has(a)) continue;
    // Entrée et Espace gardent leur rôle normal dans une fenêtre (bouton qui a le focus).
    if (a === 'valider' && fenetreOuverte()) continue;
    declencher(a, e);
  }
}, true);

window.addEventListener('keyup', (e) => { enfoncees.delete(e.code || e.key); });

window.addEventListener('blur', () => { enfoncees.clear(); joystick.x = 0; joystick.y = 0; });

window.addEventListener('pointerdown', (e) => {
  definirPeripherique(e.pointerType === 'touch' || e.pointerType === 'pen' ? 'tactile' : 'souris');
  if (e.pointerType !== 'touch') return;
  // Un doigt posé sur un bouton (distorsion, zoom...) n'est pas un geste à deux doigts : le
  // joystick tenu par l'autre pouce reste actif.
  if (e.target instanceof Element && e.target.closest('button, a, input')) return;
  doigts.set(e.pointerId, { x: e.clientX, y: e.clientY, cible: e.target });
  if (doigts.size >= 2 && !gesteMulti) {
    gesteMulti = true;
    for (const fn of [...abonnesMulti]) fn();
  }
}, true);
const leverDoigt = (e) => {
  if (!doigts.delete(e.pointerId)) return;
  if (!doigts.size) gesteMulti = false;
};
window.addEventListener('pointerup', leverDoigt, true);
window.addEventListener('pointercancel', leverDoigt, true);

export const entree = {
  peripherique: null,

  vecteur() {
    let h = false, b = false, g = false, d = false;
    for (const l of enfoncees.values()) {
      for (const x of l) {
        if (x === 'haut') h = true; else if (x === 'bas') b = true; else if (x === 'gauche') g = true; else d = true;
      }
    }
    let x = (d ? 1 : 0) - (g ? 1 : 0);
    let y = (b ? 1 : 0) - (h ? 1 : 0);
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

  touche(action) { return reglages.valeurs.touches[action]?.code || ''; },

  nomTouche(action) {
    const t = reglages.valeurs.touches[action];
    if (!t) return '';
    return t.nom || nomDeCode(t.code);
  },

  nomDeCode,

  toucheReservee(code) { return RESERVEES.has(code); },

  capturer(fn) {
    capture = fn;
    enfoncees.clear();
    return () => { if (capture === fn) capture = null; };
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
      if (gesteMulti) { depart = null; return; }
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
    abonnesMulti.add(annuler);
    return () => {
      element.removeEventListener('pointerdown', bas);
      element.removeEventListener('pointerup', haut);
      element.removeEventListener('pointercancel', annuler);
      abonnesMulti.delete(annuler);
    };
  },

  // Molette (et pincement du pavé tactile, qui arrive comme une molette avec Ctrl) et
  // pincement à deux doigts sur l'élément.
  surZoom(element, fn, sensibilite = 0.0016) {
    const molette = (e) => {
      if (fenetreOuverte()) return;
      e.preventDefault();
      const unite = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const d = Math.max(-300, Math.min(300, e.deltaY * unite)) * (e.ctrlKey ? 4 : 1);
      fn(Math.exp(-d * sensibilite));
    };
    let ecart = 0;
    const bouge = (e) => {
      const d = doigts.get(e.pointerId);
      if (!d) return;
      d.x = e.clientX; d.y = e.clientY;
      if (doigts.size !== 2 || fenetreOuverte()) { ecart = 0; return; }
      const [a, b] = [...doigts.values()];
      if (!element.contains(a.cible) || !element.contains(b.cible)) return;
      const n = Math.hypot(a.x - b.x, a.y - b.y);
      if (ecart > 0 && n > 0) fn(n / ecart);
      ecart = n;
    };
    const fin = () => { ecart = 0; };
    element.addEventListener('wheel', molette, { passive: false });
    window.addEventListener('pointermove', bouge, true);
    window.addEventListener('pointerup', fin, true);
    window.addEventListener('pointercancel', fin, true);
    return () => {
      element.removeEventListener('wheel', molette);
      window.removeEventListener('pointermove', bouge, true);
      window.removeEventListener('pointerup', fin, true);
      window.removeEventListener('pointercancel', fin, true);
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
      if (id !== null || gesteMulti || (e.pointerType !== 'touch' && e.pointerType !== 'pen')) return;
      if (e.target.closest('button, a, input')) return;
      id = e.pointerId;
      const r = parent.getBoundingClientRect();
      ox = e.clientX; oy = e.clientY;
      base.style.left = `${ox - r.left}px`;
      base.style.top = `${oy - r.top}px`;
      base.classList.add('pose');
      try { parent.setPointerCapture(id); } catch { /* pointeur déjà relâché */ }
    };
    const bouge = (e) => { if (e.pointerId === id && !gesteMulti) placer(e); };
    const multi = () => relacher();
    parent.addEventListener('pointerdown', bas);
    parent.addEventListener('pointermove', bouge);
    parent.addEventListener('pointerup', relacher);
    parent.addEventListener('pointercancel', relacher);
    parent.addEventListener('lostpointercapture', relacher);
    abonnesMulti.add(multi);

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
        abonnesMulti.delete(multi);
        base.remove();
      },
    };
  },
};

definirPeripherique(matchMedia('(pointer: coarse)').matches ? 'tactile' : 'souris');
