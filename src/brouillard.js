// Brouillard de guerre d'une galaxie : une grille de cases (SCANNER.celluleBrouillard),
// 1 bit par case (vue ou non). Compact en mémoire et dans la sauvegarde (base64).
//
// - new Brouillard(rayonGalaxie) ; b.reveler(x, y, r) marque les cases dont le centre est
//   dans le cercle et renvoie le nombre de cases nouvellement vues.
// - b.vu(x, y) : la case de ce point a-t-elle été vue ?
// - b.encoder() -> texte base64 ; b.decoder(texte) -> true si le texte correspond à la grille.
// - b.texture() : canvas d'une case par pixel (noir opaque = jamais vu, voile = déjà vu),
//   adouci (moyenne 3x3) et tenu à jour seulement là où des cases ont changé ; le rendu
//   l'agrandit avec lissage : les bords du brouillard sont doux, sans marches d'escalier.

import { SCANNER } from '../data/galaxies.js';

export const ALPHA_INCONNU = 250; // sur 255
export const ALPHA_VU = 140;

export class Brouillard {
  constructor(rayon) {
    this.cellule = SCANNER.celluleBrouillard;
    this.n = Math.ceil((2 * rayon) / this.cellule) + 4; // marge de 2 cases autour
    this.origine = -(this.n * this.cellule) / 2;        // coordonnée monde du bord gauche/haut
    this.cases = new Uint8Array(this.n * this.n);
    this.vues = 0;
    this._canvas = null;
    this._image = null;
    this._sale = null; // zone à recalculer : { x0, y0, x1, y1 } en cases, ou null
  }

  _salir(x0, y0, x1, y1) {
    const s = this._sale;
    this._sale = s
      ? { x0: Math.min(s.x0, x0), y0: Math.min(s.y0, y0), x1: Math.max(s.x1, x1), y1: Math.max(s.y1, y1) }
      : { x0, y0, x1, y1 };
  }

  index(x, y) {
    const cx = Math.floor((x - this.origine) / this.cellule);
    const cy = Math.floor((y - this.origine) / this.cellule);
    if (cx < 0 || cy < 0 || cx >= this.n || cy >= this.n) return -1;
    return cy * this.n + cx;
  }

  vu(x, y) {
    const i = this.index(x, y);
    return i >= 0 && this.cases[i] === 1;
  }

  reveler(x, y, r) {
    const c = this.cellule;
    const x0 = Math.max(0, Math.floor((x - r - this.origine) / c));
    const x1 = Math.min(this.n - 1, Math.floor((x + r - this.origine) / c));
    const y0 = Math.max(0, Math.floor((y - r - this.origine) / c));
    const y1 = Math.min(this.n - 1, Math.floor((y + r - this.origine) / c));
    const r2 = r * r;
    let nouvelles = 0;
    for (let cy = y0; cy <= y1; cy++) {
      const dy = this.origine + (cy + 0.5) * c - y;
      for (let cx = x0; cx <= x1; cx++) {
        const i = cy * this.n + cx;
        if (this.cases[i]) continue;
        const dx = this.origine + (cx + 0.5) * c - x;
        if (dx * dx + dy * dy > r2) continue;
        this.cases[i] = 1;
        nouvelles++;
      }
    }
    if (nouvelles) { this.vues += nouvelles; this._salir(x0, y0, x1, y1); }
    return nouvelles;
  }

  encoder() {
    const octets = new Uint8Array(Math.ceil(this.cases.length / 8));
    for (let i = 0; i < this.cases.length; i++) if (this.cases[i]) octets[i >> 3] |= 1 << (i & 7);
    let bin = '';
    for (let i = 0; i < octets.length; i += 4096) bin += String.fromCharCode(...octets.subarray(i, i + 4096));
    return btoa(bin);
  }

  decoder(texte) {
    let bin;
    try { bin = atob(String(texte || '')); } catch { return false; }
    if (bin.length !== Math.ceil(this.cases.length / 8)) return false;
    this.vues = 0;
    for (let i = 0; i < this.cases.length; i++) {
      this.cases[i] = (bin.charCodeAt(i >> 3) >> (i & 7)) & 1;
      this.vues += this.cases[i];
    }
    this._salir(0, 0, this.n - 1, this.n - 1);
    return true;
  }

  texture() {
    const n = this.n;
    if (!this._canvas) {
      this._canvas = document.createElement('canvas');
      this._canvas.width = this._canvas.height = n;
      this._ctx = this._canvas.getContext('2d');
      this._image = this._ctx.createImageData(n, n);
      const d = this._image.data;
      for (let i = 0; i < n * n; i++) { d[i * 4] = 6; d[i * 4 + 1] = 5; d[i * 4 + 2] = 5; }
      this._salir(0, 0, n - 1, n - 1);
    }
    const s = this._sale;
    if (s) {
      // Moyenne 3x3 des cases voisines (une case de bord compte comme jamais vue).
      const x0 = Math.max(0, s.x0 - 1), y0 = Math.max(0, s.y0 - 1);
      const x1 = Math.min(n - 1, s.x1 + 1), y1 = Math.min(n - 1, s.y1 + 1);
      const d = this._image.data, c = this.cases;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          let vus = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const yy = y + dy;
            if (yy < 0 || yy >= n) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx;
              if (xx >= 0 && xx < n) vus += c[yy * n + xx];
            }
          }
          d[(y * n + x) * 4 + 3] = ALPHA_INCONNU - ((ALPHA_INCONNU - ALPHA_VU) * vus) / 9;
        }
      }
      this._ctx.putImageData(this._image, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
      this._sale = null;
    }
    return this._canvas;
  }
}
