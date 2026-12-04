// Fond spatial dessiné sur un canvas plein écran, derrière l'interface.
//
// fond.mode('titre' | 'phare' | 'expedition') change la scène :
// - titre : étoiles qui dérivent lentement, Arkhal (étoile mourante) qui pulse.
// - phare : même ciel, plus le faisceau du phare qui balaie lentement ; son origine est
//   donnée par fond.sourceFaisceau(() => ({ x, y })) (pixels écran), fournie par phare.js.
// - expedition : rien (l'écran d'expédition a son propre canvas opaque) ; le fond n'est
//   plus redessiné du tout, pour laisser tout le temps de calcul à la galaxie.
// Performances : ciel pré-rendu dans un canvas hors écran (refait au redimensionnement),
// rendu limité à 30 images/s, résolution plafonnée à 2x, rien n'est dessiné en arrière-plan.
// Si le système demande moins d'animations, une seule image fixe est dessinée.

import { horloge } from './horloge.js';

const canvas = document.getElementById('fond');
const ctx = canvas.getContext('2d', { alpha: false });
const moinsAnim = matchMedia('(prefers-reduced-motion: reduce)');

let L = 0, H = 0, dpr = 1;
let ciel = null;          // canvas hors écran : étoiles fixes + poussière
let arkhal = null;        // sprite de l'étoile
let scintillantes = [];
let modeActuel = 'titre';
let source = null;
let attente = 0;
let t0 = 0;
let fige = false; // plus rien à redessiner tant que le mode ne change pas

// Générateur pseudo-aléatoire à graine : le ciel est identique à chaque visite.
function rng(graine) {
  let s = graine >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function preparer() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  L = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(L * dpr);
  canvas.height = Math.round(H * dpr);

  // Ciel : deux fois la largeur pour la dérive en boucle.
  ciel = document.createElement('canvas');
  ciel.width = Math.round(L * 2 * dpr);
  ciel.height = Math.round(H * dpr);
  const c = ciel.getContext('2d');
  c.scale(dpr, dpr);
  c.fillStyle = '#0b0a09';
  c.fillRect(0, 0, L * 2, H);
  const r = rng(1337);
  // Poussière : grandes taches très sombres et chaudes.
  for (let i = 0; i < 7; i++) {
    const x = r() * L * 2, y = r() * H, rad = (0.25 + r() * 0.35) * Math.max(L, H);
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(${60 + r() * 30 | 0}, ${30 + r() * 15 | 0}, ${22 + r() * 10 | 0}, ${0.10 + r() * 0.08})`);
    g.addColorStop(1, 'rgba(11,10,9,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, L * 2, H);
  }
  const nb = Math.round((L * 2 * H) / 2600);
  for (let i = 0; i < nb; i++) {
    const x = r() * L * 2, y = r() * H, a = 0.15 + r() * 0.55, taille = r() < 0.92 ? 0.8 : 1.5;
    c.fillStyle = r() < 0.15 ? `rgba(255,217,154,${a})` : `rgba(235,229,218,${a})`;
    c.fillRect(x, y, taille, taille);
  }
  // Raccord de la boucle : la seconde moitié reprend la première sur une bande.
  c.drawImage(ciel, 0, 0, L * dpr, H * dpr, L, 0, L, H);

  scintillantes = Array.from({ length: 28 }, () => ({
    x: r(), y: r(), phase: r() * Math.PI * 2, vitesse: 0.6 + r() * 1.4, taille: 1 + r() * 1.2,
  }));

  // Arkhal : sprite pré-rendu.
  const R = Math.round(Math.min(L, H) * (L < H ? 0.30 : 0.24));
  arkhal = document.createElement('canvas');
  arkhal.width = arkhal.height = Math.round(R * 4 * dpr);
  const a = arkhal.getContext('2d');
  a.scale(dpr, dpr);
  const cx = R * 2;
  const halo = a.createRadialGradient(cx, cx, R * 0.6, cx, cx, R * 2);
  halo.addColorStop(0, 'rgba(200,100,44,0.32)');
  halo.addColorStop(0.35, 'rgba(140,50,24,0.14)');
  halo.addColorStop(1, 'rgba(60,20,10,0)');
  a.fillStyle = halo;
  a.fillRect(0, 0, R * 4, R * 4);
  const coeur = a.createRadialGradient(cx - R * 0.25, cx - R * 0.25, R * 0.05, cx, cx, R);
  coeur.addColorStop(0, '#ffcf98');
  coeur.addColorStop(0.25, '#e8873f');
  coeur.addColorStop(0.7, '#9c3a1c');
  coeur.addColorStop(1, '#4a160b');
  a.fillStyle = coeur;
  a.beginPath(); a.arc(cx, cx, R, 0, Math.PI * 2); a.fill();
  // Taches sombres : l'étoile s'éteint.
  const rs = rng(7);
  a.save();
  a.beginPath(); a.arc(cx, cx, R, 0, Math.PI * 2); a.clip();
  // Granulation : nombreuses petites cellules, à peine plus sombres.
  for (let i = 0; i < 160; i++) {
    const ang = rs() * Math.PI * 2, d = Math.sqrt(rs()) * R, rr = R * (0.03 + rs() * 0.05);
    const x = cx + Math.cos(ang) * d, y = cx + Math.sin(ang) * d;
    const g = a.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, rs() < 0.5 ? 'rgba(70,20,8,0.22)' : 'rgba(255,190,120,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    a.fillStyle = g;
    a.beginPath(); a.arc(x, y, rr, 0, Math.PI * 2); a.fill();
  }
  // Assombrissement du bord (l'étoile paraît sphérique).
  const bord = a.createRadialGradient(cx, cx, R * 0.55, cx, cx, R);
  bord.addColorStop(0, 'rgba(30,8,4,0)');
  bord.addColorStop(1, 'rgba(30,8,4,0.6)');
  a.fillStyle = bord;
  a.fillRect(cx - R, cx - R, R * 2, R * 2);
  a.restore();
  arkhal.rayon = R;
  attente = 1;
  fige = false;
}

function positionArkhal() {
  if (modeActuel === 'phare') return L < H ? { x: L * 0.86, y: H * 0.20 } : { x: L * 0.84, y: H * 0.26 };
  return L < H ? { x: L * 0.78, y: H * 0.16 } : { x: L * 0.86, y: H * 0.27 };
}

function dessiner(t) {
  const s = (t - t0) / 1000;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Ciel qui dérive (très lentement).
  const derive = moinsAnim.matches ? 0 : (s * 4) % L;
  ctx.drawImage(ciel, derive * dpr, 0, L * dpr, H * dpr, 0, 0, L, H);

  if (modeActuel === 'expedition') {
    ctx.fillStyle = '#070605';
    ctx.fillRect(0, 0, L, H);
    fige = true;
    return;
  }

  // Étoiles qui scintillent.
  for (const e of scintillantes) {
    const a = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(s * e.vitesse + e.phase));
    ctx.fillStyle = `rgba(235,229,218,${a.toFixed(3)})`;
    ctx.fillRect(e.x * L, e.y * H, e.taille, e.taille);
  }

  // Arkhal : pulsation irrégulière, comme une flamme qui faiblit.
  const p = positionArkhal();
  const pulse = 1 + 0.012 * Math.sin(s * 0.7) + 0.008 * Math.sin(s * 1.9 + 1.3);
  const lum = 0.86 + 0.07 * Math.sin(s * 0.45) + 0.05 * Math.sin(s * 2.3);
  const d = arkhal.rayon * 4 * pulse;
  ctx.globalAlpha = moinsAnim.matches ? 0.92 : lum;
  ctx.drawImage(arkhal, p.x - d / 2, p.y - d / 2, d, d);
  ctx.globalAlpha = 1;

  // Faisceau du phare.
  if (modeActuel === 'phare' && source) {
    const o = source();
    if (o) {
      const ang = moinsAnim.matches ? -2.4 : -Math.PI / 2 + Math.sin(s * 0.16 + 1.1) * 1.2;
      const longueur = Math.hypot(L, H);
      const ouverture = 0.11;
      const vacille = 0.75 + 0.25 * Math.sin(s * 7.1) * Math.sin(s * 2.3);
      const g = ctx.createRadialGradient(o.x, o.y, 4, o.x, o.y, longueur);
      g.addColorStop(0, `rgba(255,217,154,${(0.42 * vacille).toFixed(3)})`);
      g.addColorStop(0.3, `rgba(255,217,154,${(0.11 * vacille).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255,217,154,0)');
      ctx.fillStyle = g;
      for (const sens of [0, Math.PI]) {
        const a = ang + sens;
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(o.x + Math.cos(a - ouverture) * longueur, o.y + Math.sin(a - ouverture) * longueur);
        ctx.lineTo(o.x + Math.cos(a + ouverture) * longueur, o.y + Math.sin(a + ouverture) * longueur);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

export const fond = {
  mode(m) { modeActuel = m; attente = 1; fige = false; },
  sourceFaisceau(fn) { source = fn; },
};

preparer();
t0 = performance.now();
window.addEventListener('resize', preparer);
horloge.chaqueImage((dt, t) => {
  if (document.hidden || fige) return;
  attente += dt;
  if (attente < 1 / 30) return;
  if (moinsAnim.matches && attente < 1) return;
  attente = 0;
  dessiner(t);
});
