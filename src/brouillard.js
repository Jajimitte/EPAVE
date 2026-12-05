// Brouillard de guerre d'une galaxie (E2c) : des cases (SCANNER.celluleBrouillard) rangées en
// morceaux carrés (SCANNER.morceauBrouillard cases de côté), créés seulement là où le scanner
// est passé. Une galaxie immense ne coûte donc que ce qu'on a vraiment exploré.
//
// - new Brouillard(rayonGalaxie) ; rien n'est créé au-delà du bord (+ une marge).
// - b.reveler(x, y, r) : disque ; b.revelerSegment(x0, y0, x1, y1, r) : capsule (tout ce que
//   le scanner a balayé entre deux images, même à la vitesse de la distorsion : aucun trou).
//   Les deux renvoient le nombre de cases nouvellement vues.
// - b.vu(x, y) : la case de ce point a-t-elle été vue ?
// - Sauvegarde : on ne garde pas les cases mais le trajet du scanner (traits simplifiés à
//   SCANNER.toleranceTrace près, chacun avec son rayon). b.encoder() -> texte ;
//   b.decoder(texte) rejoue le trajet (true si le texte est lisible). Une traversée en ligne
//   droite ne tient que quelques dizaines de caractères.
// - b.morceaux(x0, y0, x1, y1) -> morceaux existants qui touchent ce rectangle (monde) :
//   { x, y (monde, coin haut-gauche), cote (monde), texture() }. texture() : canvas d'une case
//   par pixel, alpha = part du voile à retirer (moyenne 3x3 des voisines, bords compris), tenu
//   à jour seulement là où des cases ont changé. Le rendu l'enlève du voile (destination-out).

import { SCANNER } from '../data/galaxies.js';

export const ALPHA_INCONNU = 250; // sur 255
export const ALPHA_VU = 140;
const RETRAIT = (ALPHA_INCONNU - ALPHA_VU) / ALPHA_INCONNU; // part du voile retirée sur une case vue
const DECALAGE = 1 << 15; // index de morceau -> clé numérique positive

function cleDe(mx, my) { return (mx + DECALAGE) * 65536 + (my + DECALAGE); }

export class Brouillard {
  constructor(rayon) {
    this.cellule = SCANNER.celluleBrouillard;
    this.m = SCANNER.morceauBrouillard;
    this.limite = rayon + SCANNER.rayon * 2; // aucune case au-delà
    this.blocs = new Map();
    this.vues = 0;
    this.traits = [];  // [{ r, pts: [x, y, ...], tampon: [x, y, ...] }] (trajet du scanner)
    this._dernier = null;
    this._cache = null; // dernier morceau lu (accès rapides et localisés)
  }

  get nombreMorceaux() { return this.blocs.size; }

  _bloc(mx, my, creer) {
    const c = this._cache;
    if (c && c.mx === mx && c.my === my) return c;
    let b = this.blocs.get(cleDe(mx, my));
    if (!b && creer) {
      b = { mx, my, cases: new Uint8Array(this.m * this.m), canvas: null, ctx: null, image: null, sale: null };
      this.blocs.set(cleDe(mx, my), b);
    }
    if (b) this._cache = b;
    return b || null;
  }

  // Case (cx, cy) en coordonnées de cases globales.
  _case(cx, cy) {
    const m = this.m;
    const mx = Math.floor(cx / m), my = Math.floor(cy / m);
    const b = this._bloc(mx, my, false);
    return b ? b.cases[(cy - my * m) * m + (cx - mx * m)] : 0;
  }

  _salir(b, x0, y0, x1, y1) {
    const s = b.sale;
    b.sale = s ? { x0: Math.min(s.x0, x0), y0: Math.min(s.y0, y0), x1: Math.max(s.x1, x1), y1: Math.max(s.y1, y1) } : { x0, y0, x1, y1 };
  }

  // Un voisin jamais créé doit exister pour montrer, de son côté, le bord adouci.
  _salirVoisin(mx, my, x0, y0, x1, y1) {
    this._salir(this._bloc(mx, my, true), x0, y0, x1, y1);
  }

  vu(x, y) {
    const c = this.cellule, m = this.m;
    const cx = Math.floor(x / c), cy = Math.floor(y / c);
    const mx = Math.floor(cx / m), my = Math.floor(cy / m);
    const b = this._bloc(mx, my, false);
    return b ? b.cases[(cy - my * m) * m + (cx - mx * m)] === 1 : false;
  }

  // Marque les cases dont le centre est à moins de r du segment (x0, y0)-(x1, y1).
  _marquer(x0, y0, x1, y1, r) {
    const c = this.cellule, m = this.m;
    const lim = this.limite;
    const bx0 = Math.max(-lim, Math.min(x0, x1) - r), bx1 = Math.min(lim, Math.max(x0, x1) + r);
    const by0 = Math.max(-lim, Math.min(y0, y1) - r), by1 = Math.min(lim, Math.max(y0, y1) + r);
    if (bx1 < bx0 || by1 < by0) return 0;
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy;
    const r2 = r * r, lim2 = lim * lim;
    let nouvelles = 0;
    const cx0 = Math.floor(bx0 / c), cx1 = Math.floor(bx1 / c), cy0 = Math.floor(by0 / c), cy1 = Math.floor(by1 / c);
    for (let my = Math.floor(cy0 / m); my <= Math.floor(cy1 / m); my++) {
      for (let mx = Math.floor(cx0 / m); mx <= Math.floor(cx1 / m); mx++) {
        const ix0 = Math.max(cx0, mx * m), ix1 = Math.min(cx1, mx * m + m - 1);
        const iy0 = Math.max(cy0, my * m), iy1 = Math.min(cy1, my * m + m - 1);
        let b = null, n = 0, sx0 = m, sy0 = m, sx1 = -1, sy1 = -1;
        for (let cy = iy0; cy <= iy1; cy++) {
          const py = (cy + 0.5) * c;
          for (let cx = ix0; cx <= ix1; cx++) {
            const px = (cx + 0.5) * c;
            let t = l2 ? ((px - x0) * dx + (py - y0) * dy) / l2 : 0;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const ex = x0 + dx * t - px, ey = y0 + dy * t - py;
            if (ex * ex + ey * ey > r2 || px * px + py * py > lim2) continue;
            b ??= this._bloc(mx, my, true);
            const i = (cy - my * m) * m + (cx - mx * m);
            if (b.cases[i]) continue;
            b.cases[i] = 1;
            n++;
            const lx = cx - mx * m, ly = cy - my * m;
            if (lx < sx0) sx0 = lx;
            if (lx > sx1) sx1 = lx;
            if (ly < sy0) sy0 = ly;
            if (ly > sy1) sy1 = ly;
          }
        }
        if (!n) continue;
        nouvelles += n;
        this._salir(b, sx0 - 1, sy0 - 1, sx1 + 1, sy1 + 1);
        // La moyenne 3x3 d'un voisin change si une case de bord change.
        const d = m - 1;
        if (sx0 === 0) this._salirVoisin(mx - 1, my, d, sy0 - 1, d, sy1 + 1);
        if (sx1 === d) this._salirVoisin(mx + 1, my, 0, sy0 - 1, 0, sy1 + 1);
        if (sy0 === 0) this._salirVoisin(mx, my - 1, sx0 - 1, d, sx1 + 1, d);
        if (sy1 === d) this._salirVoisin(mx, my + 1, sx0 - 1, 0, sx1 + 1, 0);
        if (sx0 === 0 && sy0 === 0) this._salirVoisin(mx - 1, my - 1, d, d, d, d);
        if (sx1 === d && sy0 === 0) this._salirVoisin(mx + 1, my - 1, 0, d, 0, d);
        if (sx0 === 0 && sy1 === d) this._salirVoisin(mx - 1, my + 1, d, 0, d, 0);
        if (sx1 === d && sy1 === d) this._salirVoisin(mx + 1, my + 1, 0, 0, 0, 0);
      }
    }
    this.vues += nouvelles;
    return nouvelles;
  }

  // --- Trajet (sauvegarde) ----------------------------------------------------------------
  // Ajoute le segment a -> b au trajet : prolonge le trait en cours s'il part de son dernier
  // point avec le même rayon ; le dernier sommet est déplacé tant que tous les points
  // intermédiaires restent à moins de la tolérance de la ligne (trajet simplifié).
  _tracer(x0, y0, x1, y1, r) {
    const tol2 = SCANNER.toleranceTrace ** 2;
    let t = this.traits[this.traits.length - 1];
    const suite = t && t.r === r && this._dernier && this._dernier.x === x0 && this._dernier.y === y0;
    this._dernier = { x: x1, y: y1 };
    if (!suite) {
      t = { r, pts: [x0, y0, x1, y1], tampon: [] };
      this.traits.push(t);
      return;
    }
    const p = t.pts, n = p.length;
    // Ancre A = avant-dernier sommet ; on essaie de remplacer le dernier par (x1, y1).
    const ax = p[n - 4], ay = p[n - 3];
    t.tampon.push(p[n - 2], p[n - 1]);
    const dx = x1 - ax, dy = y1 - ay, l2 = dx * dx + dy * dy;
    let tient = t.tampon.length <= 512;
    for (let i = 0; tient && i < t.tampon.length; i += 2) {
      const px = t.tampon[i], py = t.tampon[i + 1];
      let u = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
      u = u < 0 ? 0 : u > 1 ? 1 : u;
      const ex = ax + dx * u - px, ey = ay + dy * u - py;
      if (ex * ex + ey * ey > tol2) tient = false;
    }
    if (tient) { p[n - 2] = x1; p[n - 1] = y1; } else { t.tampon = []; p.push(x1, y1); }
  }

  reveler(x, y, r) {
    this._tracer(x, y, x, y, r);
    this._dernier = null; // un disque isolé n'est pas prolongé
    return this._marquer(x, y, x, y, r);
  }

  revelerSegment(x0, y0, x1, y1, r) {
    this._tracer(x0, y0, x1, y1, r);
    return this._marquer(x0, y0, x1, y1, r);
  }

  // Texte : traits séparés par « | » ; chaque trait « rayon:x,y,dx,dy,dx,dy... » (entiers,
  // différences avec le point précédent, en base 36).
  encoder() {
    return this.traits.map((t) => {
      const v = [];
      let px = 0, py = 0;
      for (let i = 0; i < t.pts.length; i += 2) {
        const x = Math.round(t.pts[i]), y = Math.round(t.pts[i + 1]);
        if (i >= 4 && x === px && y === py) continue;
        v.push((x - px).toString(36), (y - py).toString(36));
        px = x; py = y;
      }
      return `${Math.round(t.r).toString(36)}:${v.join(',')}`;
    }).join('|');
  }

  decoder(texte) {
    texte = String(texte || '');
    if (!texte) return true;
    if (!/^[0-9a-z:,|-]+$/.test(texte)) return false;
    const traits = [];
    for (const morceau of texte.split('|')) {
      const [rt, liste] = morceau.split(':');
      const r = parseInt(rt, 36);
      const v = (liste || '').split(',').map((n) => parseInt(n, 36));
      if (!(r > 0 && r < 100000) || v.length < 2 || v.length % 2 || v.some((n) => !Number.isFinite(n))) return false;
      const pts = [];
      let x = 0, y = 0;
      for (let i = 0; i < v.length; i += 2) { x += v[i]; y += v[i + 1]; pts.push(x, y); }
      if (pts.length === 2) pts.push(x, y);
      traits.push({ r, pts });
    }
    for (const t of traits) {
      const p = t.pts;
      for (let i = 2; i < p.length; i += 2) this._marquer(p[i - 2], p[i - 1], p[i], p[i + 1], t.r);
      this.traits.push({ r: t.r, pts: p, tampon: [] });
    }
    this._dernier = null;
    return true;
  }

  // --- Rendu --------------------------------------------------------------------------------
  morceaux(x0, y0, x1, y1) {
    const cote = this.cellule * this.m;
    const l = [];
    for (let my = Math.floor(y0 / cote); my <= Math.floor(y1 / cote); my++) {
      for (let mx = Math.floor(x0 / cote); mx <= Math.floor(x1 / cote); mx++) {
        const b = this.blocs.get(cleDe(mx, my));
        if (b) l.push({ x: mx * cote, y: my * cote, cote, texture: () => this._texture(b) });
      }
    }
    return l;
  }

  _texture(b) {
    const m = this.m;
    if (!b.canvas) {
      b.canvas = document.createElement('canvas');
      b.canvas.width = b.canvas.height = m;
      b.ctx = b.canvas.getContext('2d');
      b.image = b.ctx.createImageData(m, m); // noir, alpha calculé ci-dessous
      b.sale = { x0: 0, y0: 0, x1: m - 1, y1: m - 1 };
    }
    const s = b.sale;
    if (s) {
      const x0 = Math.max(0, s.x0), y0 = Math.max(0, s.y0), x1 = Math.min(m - 1, s.x1), y1 = Math.min(m - 1, s.y1);
      const d = b.image.data, c = b.cases;
      const gx = b.mx * m, gy = b.my * m;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          let vus = 0;
          const interieur = x > 0 && y > 0 && x < m - 1 && y < m - 1;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              vus += interieur ? c[(y + dy) * m + x + dx] : this._case(gx + x + dx, gy + y + dy);
            }
          }
          d[(y * m + x) * 4 + 3] = Math.round((255 * RETRAIT * vus) / 9);
        }
      }
      b.ctx.putImageData(b.image, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
      b.sale = null;
    }
    return b.canvas;
  }
}
