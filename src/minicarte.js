// Minicarte de la console (E2d) : un canvas qui montre, autour du vaisseau (vue locale) ou
// sur toute la galaxie (vue « galaxie »), la couleur de la galaxie, le brouillard (zones déjà
// vues), les points d'intérêt et sorties découverts, les repères du radar et de l'écho, le
// cadre de la vue de la caméra et le vaisseau. Toucher la minicarte envoie le vaisseau au
// point touché (fn designer).
//
// const m = creerMinicarte(canvas, { designer(x, y) }) ;
// m.galaxie(g, brouillard, peinture) ; m.dessiner(etat) avec etat = { x, y, angle,
//   pois: [{ p, etat, visite }], sorties: [{ s, etat }], reperes: [ref], echos: [ref],
//   empreinte: [{ x, y } x 4], zoneMorte } ; m.basculer() change d'échelle ; m.vue.

import { MINICARTE } from '../data/rendu3d.js';

const COULEURS = {
  epave: '#ffb347', planete: '#8fdcff', marchand: '#62e36c', nid: '#ff4a3d', nidmere: '#ff2a20',
  signal: '#ffd99a', anomalie: '#b9bdf0', sortie: '#c9a2ff',
};

export function creerMinicarte(canvas, { designer }) {
  const ctx = canvas.getContext('2d');
  let g = null, brouillard = null, peinture = null;
  let vue = 'locale';
  let L = 0, H = 0, dpr = 1;
  let echelle = 1, cx = 0, cy = 0; // monde -> minicarte
  const versCarte = (x, y) => [(x - cx) * echelle + L / 2, (y - cy) * echelle + H / 2];

  canvas.addEventListener('pointerup', (e) => {
    if (!g) return;
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    designer((sx - L / 2) / echelle + cx, (sy - H / 2) / echelle + cy);
  });

  function dimensionner() {
    const r = canvas.getBoundingClientRect();
    const d = Math.min(window.devicePixelRatio || 1, 2);
    const nL = Math.round(r.width), nH = Math.round(r.height);
    if (nL === L && nH === H && d === dpr) return;
    L = nL; H = nH; dpr = d;
    canvas.width = Math.max(1, Math.round(L * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
  }

  return {
    get vue() { return vue; },
    galaxie(galaxie, b, p) { g = galaxie; brouillard = b; peinture = p; },
    basculer() { vue = vue === 'locale' ? 'galaxie' : 'locale'; return vue; },
    dessiner(e) {
      if (!g) return;
      dimensionner();
      if (!L || !H) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#03060a';
      ctx.fillRect(0, 0, L, H);
      const rayon = vue === 'locale' ? MINICARTE.rayonLocal : g.rayon * 1.08;
      echelle = Math.min(L, H) / (2 * rayon);
      if (vue === 'locale') { cx = e.x; cy = e.y; } else { cx = 0; cy = 0; }
      // Couleur de la galaxie (version réduite de la peinture).
      if (peinture) {
        const img = peinture.reduits[vue === 'locale' ? 0 : Math.min(2, peinture.reduits.length - 1)];
        const px = img.width / (2 * peinture.etendue);
        const x0 = cx - L / 2 / echelle, y0 = cy - H / 2 / echelle;
        const sx = (x0 + peinture.etendue) * px, sy = (y0 + peinture.etendue) * px;
        const sw = (L / echelle) * px, sh = (H / echelle) * px;
        ctx.globalAlpha = 0.9;
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, L, H);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, L, H);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      // Zones déjà vues (morceaux de brouillard).
      if (brouillard) {
        const x0 = cx - L / 2 / echelle, y0 = cy - H / 2 / echelle;
        ctx.globalAlpha = 0.55;
        ctx.imageSmoothingEnabled = true;
        for (const b of brouillard.morceaux(x0, y0, x0 + L / echelle, y0 + H / echelle)) {
          const [px, py] = versCarte(b.x, b.y);
          const c = b.cote * echelle;
          ctx.drawImage(b.texture(), px, py, Math.max(1, c), Math.max(1, c));
        }
        ctx.globalAlpha = 1;
      }
      // Bord de la galaxie (vue galaxie) : cercle discret.
      if (vue === 'galaxie') {
        ctx.strokeStyle = 'rgba(159,176,166,.25)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(...versCarte(0, 0), g.rayon * echelle, 0, Math.PI * 2); ctx.stroke();
      }
      // Objets découverts.
      const point = (x, y, couleur, t) => {
        const [px, py] = versCarte(x, y);
        if (px < -4 || py < -4 || px > L + 4 || py > H + 4) return;
        ctx.fillStyle = couleur;
        ctx.fillRect(px - t / 2, py - t / 2, t, t);
      };
      const t = vue === 'locale' ? 4 : 2;
      for (const { p, etat, visite } of e.pois) {
        if (!etat) continue;
        ctx.globalAlpha = visite ? 0.5 : 1;
        point(p.x, p.y, etat === 1 ? '#a5a08f' : COULEURS[p.type], p.type === 'nidmere' ? t + 2 : t);
      }
      ctx.globalAlpha = 1;
      for (const { s, etat } of e.sorties) {
        if (!etat) continue;
        const [px, py] = versCarte(s.x, s.y);
        ctx.strokeStyle = COULEURS.sortie;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(px, py, vue === 'locale' ? 5 : 3, 0, Math.PI * 2); ctx.stroke();
      }
      // Repères du radar (vert) et écho des sorties (froid, au bord : direction seulement).
      for (const r of e.reperes) {
        let [px, py] = versCarte(r.x, r.y);
        px = Math.min(L - 3, Math.max(3, px)); py = Math.min(H - 3, Math.max(3, py));
        ctx.strokeStyle = '#62e36c';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px - 3, py - 3, 6, 6);
      }
      for (const r of e.echos) {
        const a = Math.atan2(r.y - e.y, r.x - e.x);
        const [sx, sy] = versCarte(e.x, e.y);
        const d = Math.min(L, H) / 2 - 6;
        const px = sx + Math.cos(a) * d, py = sy + Math.sin(a) * d;
        ctx.strokeStyle = '#b9bdf0';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(px, py, 4, a + Math.PI / 2, a - Math.PI / 2, true); ctx.stroke();
      }
      // Cadre de la vue (trapèze au sol) et vaisseau.
      if (e.empreinte) {
        ctx.strokeStyle = 'rgba(255,255,255,.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        e.empreinte.forEach((c, k) => { const [px, py] = versCarte(c.x, c.y); if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
        ctx.closePath(); ctx.stroke();
      }
      const [vx, vy] = versCarte(e.x, e.y);
      ctx.save();
      ctx.translate(vx, vy); ctx.rotate(e.angle);
      ctx.fillStyle = '#62e36c';
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill();
      ctx.restore();
      // Dans la zone morte (vue locale) : direction de la galaxie.
      if (e.zoneMorte && vue === 'locale') {
        const a = Math.atan2(-e.y, -e.x);
        const d = Math.min(L, H) / 2 - 8;
        ctx.fillStyle = '#ffb347';
        ctx.save(); ctx.translate(L / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -5); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    },
  };
}
