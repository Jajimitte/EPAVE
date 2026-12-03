// Écran d'expédition PROVISOIRE (étape E1) : pas encore de galaxie. Il sert de zone d'essai
// de la couche d'entrée : toucher/cliquer un point (le vaisseau y va seul) et pilotage
// direct (clavier, joystick) fonctionnent en même temps ; piloter annule la destination.
// « Rentrer au Phare » est toujours disponible.

import { el, svg } from './outils.js';
import { entree } from './entree.js';
import { horloge } from './horloge.js';
import { fond } from './fond.js';
import { partie } from './sauvegarde.js';
import { ICONES } from './icones.js';
import { TEXTES } from '../data/textes.js';
import { ESSAI_PILOTAGE } from '../data/regles.js';

const T = TEXTES.expedition;

export function creerExpedition({ rentrer }) {
  const canvas = el('canvas', { class: 'essai-canvas', 'aria-label': 'Zone de pilotage' });
  const zone = el('div', { class: 'essai-zone' }, canvas);
  const bRentrer = el('button', { class: 'bouton bouton-rentrer', type: 'button', 'data-focus-initial': '', onclick: rentrer },
    svg(ICONES.retour, 'viewBox="0 0 24 24" class="icone"'), el('span', {}, T.rentrer));

  const element = el('section', { id: 'ecran-expedition', class: 'ecran', 'aria-label': T.titre },
    el('header', { class: 'exp-haut' },
      el('div', { class: 'exp-titre' },
        el('h2', {}, T.titre),
        el('span', { class: 'exp-profondeur' }, `${T.profondeur} 1`)),
      bRentrer),
    el('p', { class: 'exp-note' }, T.provisoire, ' ', el('span', { class: 'texte-secondaire' }, T.aide)),
    zone);

  const ctx = canvas.getContext('2d');
  let L = 0, H = 0, dpr = 1;
  const vaisseau = { x: 0, y: 0, angle: -Math.PI / 2 };
  let cible = null;
  let stop = null;
  let joystick = null;
  let retirerDesignation = null;
  let observeur = null;

  function dimensionner() {
    const r = zone.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ancienL = L, ancienH = H;
    L = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(L * dpr);
    canvas.height = Math.round(H * dpr);
    if (!ancienL) { vaisseau.x = L / 2; vaisseau.y = H / 2; }
    else { vaisseau.x *= L / ancienL; vaisseau.y *= H / ancienH; }
  }

  function mettreAJour(dt) {
    const v = entree.vecteur();
    let dx = 0, dy = 0;
    if (v.x || v.y) {
      cible = null;
      dx = v.x; dy = v.y;
    } else if (cible) {
      const ex = cible.x - vaisseau.x, ey = cible.y - vaisseau.y;
      const d = Math.hypot(ex, ey);
      if (d < 3) cible = null;
      else {
        const f = Math.min(1, d / 60); // ralentit à l'approche
        dx = (ex / d) * f; dy = (ey / d) * f;
      }
    }
    if (dx || dy) {
      vaisseau.x = Math.min(L - 16, Math.max(16, vaisseau.x + dx * ESSAI_PILOTAGE.vitesse * dt));
      vaisseau.y = Math.min(H - 16, Math.max(16, vaisseau.y + dy * ESSAI_PILOTAGE.vitesse * dt));
      const voulu = Math.atan2(dy, dx);
      let diff = voulu - vaisseau.angle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      vaisseau.angle += diff * Math.min(1, dt * 10);
    }
  }

  function dessiner(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, L, H);
    // Grille de repère, discrète.
    ctx.strokeStyle = 'rgba(44,39,35,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 40; x < L; x += 40) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (let y = 40; y < H; y += 40) { ctx.moveTo(0, y + 0.5); ctx.lineTo(L, y + 0.5); }
    ctx.stroke();

    // Lumière du scanner autour du vaisseau.
    const g = ctx.createRadialGradient(vaisseau.x, vaisseau.y, 0, vaisseau.x, vaisseau.y, 110);
    g.addColorStop(0, 'rgba(255,217,154,0.16)');
    g.addColorStop(1, 'rgba(255,217,154,0)');
    ctx.fillStyle = g;
    ctx.fillRect(vaisseau.x - 110, vaisseau.y - 110, 220, 220);

    // Destination.
    if (cible) {
      const p = 1 + 0.15 * Math.sin(t / 180);
      ctx.strokeStyle = '#c8642c';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cible.x, cible.y, 12 * p, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = 'rgba(200,100,44,0.5)';
      ctx.beginPath(); ctx.moveTo(vaisseau.x, vaisseau.y); ctx.lineTo(cible.x, cible.y); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Vaisseau.
    ctx.save();
    ctx.translate(vaisseau.x, vaisseau.y);
    ctx.rotate(vaisseau.angle);
    ctx.fillStyle = '#3a342e';
    ctx.strokeStyle = '#a59c8f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(-10, -10); ctx.lineTo(-6, 0); ctx.lineTo(-10, 10); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd99a';
    ctx.fillRect(2, -1.5, 6, 3);
    ctx.restore();
  }

  return {
    element,
    get vaisseau() { return { ...vaisseau, cible }; },
    entrer() {
      fond.mode('expedition');
      partie.modifier((e) => { e.expeditions += 1; });
      L = 0;
      dimensionner();
      cible = null;
      joystick = entree.creerJoystick(zone);
      retirerDesignation = entree.surDesignation(zone, (p) => { cible = p; });
      observeur = () => dimensionner();
      window.addEventListener('resize', observeur);
      stop = horloge.chaqueImage((dt, t) => { mettreAJour(dt); dessiner(t); });
    },
    sortir() {
      stop?.(); stop = null;
      joystick?.detruire(); joystick = null;
      retirerDesignation?.(); retirerDesignation = null;
      window.removeEventListener('resize', observeur);
    },
  };
}
