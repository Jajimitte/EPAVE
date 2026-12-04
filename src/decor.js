// Décor du vide d'une galaxie (étape E2b) : astéroïdes, débris et poussière, sans aucune
// interaction. Rien n'est sauvegardé : tout est tiré depuis la graine de la galaxie, case par
// case (DECOR.case unités de côté), seulement pour les cases visibles, et gardé en cache.
// Rien n'est placé hors du disque de la galaxie (la zone morte reste vide).
//
// const d = creerDecor(dpr) ; d.galaxie(g) au chargement ; puis, à chaque image,
// d.dessiner(ctx, vue, estVu, dansScanner) où vue = { x0, y0, x1, y1 (monde), cam, zoom, L, H, dpr }.
// estVu(x, y) : le brouillard a-t-il été levé là ? (sinon rien n'est dessiné) ;
// dansScanner(x, y) : dans le scanner, le décor est net ; ailleurs, plus pâle.
// Fluidité : formes pré-rendues (6 astéroïdes, 6 débris), chacune en plusieurs tailles (on
// prend la plus proche) ; à zoom très large, un objet de moins de 3 pixels devient un point ;
// la poussière est en points, regroupés en un seul tracé, et éclaircie au zoom large.

import { creerAlea, deriver } from './alea.js';
import { DECOR } from '../data/galaxies.js';

const VARIANTES = 6;
const CACHE_MAX = 900;

function toile(taille, dpr, dessin) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(taille * dpr);
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  x.translate(taille / 2, taille / 2);
  dessin(x, taille / 2);
  return reductions(c);
}

// Versions réduites de moitié en moitié (jusqu'à 8 px) : au zoom large, on dessine la plus
// petite qui reste assez grande, au lieu de réduire une grande image à chaque image.
function reductions(c) {
  const l = [c];
  let src = c;
  while (src.width > 8) {
    const n = document.createElement('canvas');
    n.width = n.height = Math.max(1, Math.round(src.width / 2));
    const x = n.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, n.width, n.height);
    l.push(n);
    src = n;
  }
  return l;
}
// Image de la liste (de la plus grande à la plus petite) pour une taille à l'écran en pixels.
function choisir(l, px) {
  let i = 0;
  while (i + 1 < l.length && l[i + 1].width >= px) i++;
  return l[i];
}

function formes(dpr) {
  const a = creerAlea(90210);
  const asteroides = Array.from({ length: VARIANTES }, () => toile(64, dpr, (x, r) => {
    // Bloc irrégulier, éclairé d'un côté (lumière chaude lointaine).
    const n = 9 + Math.floor(a() * 5);
    const pts = [];
    for (let k = 0; k < n; k++) {
      const ang = (k / n) * Math.PI * 2;
      const rr = r * (0.62 + a() * 0.3);
      pts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
    }
    x.beginPath();
    pts.forEach(([px, py], k) => (k ? x.lineTo(px, py) : x.moveTo(px, py)));
    x.closePath();
    const g = x.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, '#6e6155'); g.addColorStop(0.5, '#3a322b'); g.addColorStop(1, '#16120f');
    x.fillStyle = g;
    x.fill();
    x.strokeStyle = 'rgba(255,217,154,0.18)';
    x.lineWidth = 1.5;
    x.stroke();
    x.save();
    x.clip();
    for (let k = 0; k < 4; k++) {
      const cx = (a() - 0.5) * r, cy = (a() - 0.5) * r, cr = r * (0.08 + a() * 0.14);
      x.fillStyle = 'rgba(10,8,6,0.45)';
      x.beginPath(); x.arc(cx, cy, cr, 0, Math.PI * 2); x.fill();
      x.strokeStyle = 'rgba(160,140,120,0.18)';
      x.lineWidth = 1;
      x.beginPath(); x.arc(cx - 1, cy - 1, cr, Math.PI, Math.PI * 1.6); x.stroke();
    }
    x.restore();
  }));
  const debris = Array.from({ length: VARIANTES }, (_, v) => toile(32, dpr, (x, r) => {
    // Éclat de coque : plaque tordue, parfois un reste de peinture rouille.
    x.rotate(a() * Math.PI * 2);
    x.beginPath();
    x.moveTo(-r * 0.8, -r * 0.25);
    x.lineTo(r * (0.3 + a() * 0.5), -r * (0.35 + a() * 0.3));
    x.lineTo(r * 0.75, r * (0.1 + a() * 0.3));
    x.lineTo(-r * (0.2 + a() * 0.3), r * 0.4);
    x.closePath();
    x.fillStyle = v % 3 === 0 ? '#7a4a2c' : '#4b4640';
    x.fill();
    x.strokeStyle = 'rgba(235,229,218,0.3)';
    x.lineWidth = 1.2;
    x.stroke();
    x.fillStyle = 'rgba(0,0,0,0.35)';
    x.fillRect(-r * 0.2, -r * 0.1, r * 0.5, r * 0.12);
  }));
  return { asteroides, debris };
}

export function creerDecor(dpr) {
  let sprites = formes(dpr);
  let g = null;
  let R2 = 0;
  const cases = new Map();

  function tirerCase(cx, cy) {
    const D = DECOR;
    const a = creerAlea(deriver(g.graine, 300, cx, cy));
    const C = D.case;
    const objets = [];   // { genre: 0 astéroïde | 1 débris, x, y, taille, v }
    const grains = [];   // x, y à plat
    const dedans = (x, y) => x * x + y * y < R2;
    const nA = a.entier(...D.asteroides), nD = a.entier(...D.debris), nP = a.entier(...D.poussiere);
    for (let k = 0; k < nA; k++) {
      const x = (cx + a()) * C, y = (cy + a()) * C;
      const t = D.tailleAsteroide[0] + a() ** 2 * (D.tailleAsteroide[1] - D.tailleAsteroide[0]);
      const v = Math.floor(a() * VARIANTES);
      if (dedans(x, y)) objets.push({ genre: 0, x, y, taille: t, v });
    }
    for (let k = 0; k < nD; k++) {
      const x = (cx + a()) * C, y = (cy + a()) * C;
      const t = D.tailleDebris[0] + a() * (D.tailleDebris[1] - D.tailleDebris[0]);
      const v = Math.floor(a() * VARIANTES);
      if (dedans(x, y)) objets.push({ genre: 1, x, y, taille: t, v });
    }
    for (let k = 0; k < nP; k++) {
      const ox = (cx + a()) * C, oy = (cy + a()) * C;
      const n = a.entier(...D.grainsPoussiere);
      for (let i = 0; i < n; i++) {
        const ang = a() * Math.PI * 2, d = a() * a() * D.etalementPoussiere;
        const x = ox + Math.cos(ang) * d, y = oy + Math.sin(ang) * d;
        if (dedans(x, y)) grains.push(x, y);
      }
    }
    return { objets, grains: Float32Array.from(grains) };
  }

  function lireCase(cx, cy) {
    const cle = `${cx},${cy}`;
    let c = cases.get(cle);
    if (!c) {
      if (cases.size > CACHE_MAX) cases.clear();
      c = tirerCase(cx, cy);
      cases.set(cle, c);
    }
    return c;
  }

  return {
    galaxie(galaxie) {
      g = galaxie;
      R2 = g.rayon * g.rayon;
      cases.clear();
    },
    redimensionner(nouveauDpr) { sprites = formes(nouveauDpr); },
    // Nombre de cases en cache (essais).
    get enCache() { return cases.size; },

    dessiner(ctx, vue, estVu, dansScanner) {
      if (!g) return;
      const C = DECOR.case;
      // Rien hors du disque : on ne parcourt que les cases qui le touchent.
      const R = g.rayon;
      const x0 = Math.max(vue.x0, -R), x1 = Math.min(vue.x1, R);
      const y0 = Math.max(vue.y0, -R), y1 = Math.min(vue.y1, R);
      if (x1 <= x0 || y1 <= y0) return;
      const cx0 = Math.floor(x0 / C), cx1 = Math.floor(x1 / C);
      const cy0 = Math.floor(y0 / C), cy1 = Math.floor(y1 / C);
      const z = vue.zoom, ox = vue.L / 2 - vue.cam.x * z, oy = vue.H / 2 - vue.cam.y * z;
      const tailleGrain = z > 0.6 ? 1.6 : 1.1;
      // Au zoom large, la poussière serait du bruit : un grain sur « pasGrain » suffit.
      const pasGrain = z >= 0.4 ? 2 : z >= 0.25 ? 4 : 6;
      const dpr = vue.dpr || 1;
      // Poussière et objets trop petits : des points, regroupés en deux tracés (net, pâle)
      // remplis une seule fois chacun ; seuls les objets assez grands sont des images.
      const nets = new Path2D(), pales = new Path2D();
      ctx.beginPath();
      for (let cy = cy0; cy <= cy1; cy++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const c = lireCase(cx, cy);
          // Poussière : points chauds, très discrets.
          const l = c.grains;
          for (let i = 0; i < l.length; i += pasGrain) {
            const wx = l[i], wy = l[i + 1];
            if (wx < vue.x0 || wx > vue.x1 || wy < vue.y0 || wy > vue.y1 || !estVu(wx, wy)) continue;
            ctx.rect(wx * z + ox, wy * z + oy, tailleGrain, tailleGrain);
          }
          for (const o of c.objets) {
            const m = o.taille;
            if (o.x + m < vue.x0 || o.x - m > vue.x1 || o.y + m < vue.y0 || o.y - m > vue.y1) continue;
            if (!estVu(o.x, o.y)) continue;
            const net = dansScanner(o.x, o.y);
            const px = o.x * z + ox, py = o.y * z + oy;
            const t = m * 2 * z;
            if (t < 3.2) {
              (net ? nets : pales).rect(px - 0.75, py - 0.75, 1.5, 1.5);
              continue;
            }
            ctx.globalAlpha = net ? 0.95 : 0.45;
            ctx.drawImage(choisir(o.genre === 0 ? sprites.asteroides[o.v] : sprites.debris[o.v], t * dpr), px - t / 2, py - t / 2, t, t);
          }
          ctx.globalAlpha = 1;
        }
      }
      ctx.fillStyle = 'rgba(200,172,140,0.42)';
      ctx.fill();
      ctx.fillStyle = 'rgba(150,135,120,0.8)';
      ctx.fill(nets);
      ctx.fillStyle = 'rgba(150,135,120,0.4)';
      ctx.fill(pales);
    },
  };
}
