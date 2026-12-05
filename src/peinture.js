// Peinture d'une galaxie entière (repris du rendu 2D d'E2c) : nuages de gaz, bras spiraux et
// cœur, estompés jusqu'à 0 sur la bande de fin de galaxie (masque radial doux, sans marche),
// plus sa silhouette lumineuse vue de la zone morte.
//
// peindreGalaxie(g) -> { canvas (1536 px de côté), etendue (demi-côté couvert, unités du monde),
//   reduits: [canvas de plus en plus petits], silhouette: canvas 256 px }.
// Le centre de la galaxie est au centre de l'image. Utilisé par rendu3d.js (voile coloré sous
// le plan de jeu, halo vu de loin) et par la minicarte.

import { creerAlea, deriver } from './alea.js';
import { FIN_GALAXIE } from '../data/galaxies.js';

export function peindreGalaxie(g) {
  const R = g.rayon;
  const etendue = R * 1.15;
  const cote = 1536;
  const echelle = cote / (2 * etendue);
  const c = document.createElement('canvas');
  c.width = c.height = cote;
  const x = c.getContext('2d');
  x.translate(cote / 2, cote / 2);
  x.scale(echelle, echelle);
  const [tr, tg, tb] = g.particularite.teinteNuages;
  const a = creerAlea(deriver(g.graine, 6));
  for (const depart of g.bras.angles) {
    for (let u = 0.08; u < 1; u += 0.018) {
      const ang = depart + g.bras.sens * u * 4.2;
      const r = R * u * 0.95;
      const px = Math.cos(ang) * r + (a() - 0.5) * R * 0.06;
      const py = Math.sin(ang) * r + (a() - 0.5) * R * 0.06;
      const rr = R * (0.05 + 0.07 * (1 - u)) * (0.7 + a() * 0.6);
      const gr = x.createRadialGradient(px, py, 0, px, py, rr);
      gr.addColorStop(0, `rgba(${tr},${tg},${tb},${0.2 * (1 - u * 0.55)})`);
      gr.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
      x.fillStyle = gr;
      x.fillRect(px - rr, py - rr, rr * 2, rr * 2);
    }
  }
  for (const n of g.nuages) {
    const gr = x.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    gr.addColorStop(0, `rgba(${tr},${tg},${tb},${n.a * 1.8})`);
    gr.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
    x.fillStyle = gr;
    x.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
  }
  const cr = g.coeur;
  const coeur = x.createRadialGradient(0, 0, 0, 0, 0, cr);
  coeur.addColorStop(0, 'rgba(255,232,196,0.62)');
  coeur.addColorStop(0.08, 'rgba(255,205,150,0.4)');
  coeur.addColorStop(0.35, 'rgba(200,100,44,0.14)');
  coeur.addColorStop(1, 'rgba(120,50,20,0)');
  x.fillStyle = coeur;
  x.fillRect(-cr, -cr, cr * 2, cr * 2);
  // Fin de galaxie : masque radial (même courbe douce que attenuationBord).
  const masque = x.createRadialGradient(0, 0, 0, 0, 0, R);
  const debut = 1 - FIN_GALAXIE.bande;
  masque.addColorStop(0, 'rgba(0,0,0,1)');
  for (let k = 0; k <= 8; k++) {
    const t = k / 8;
    masque.addColorStop(debut + (1 - debut) * t, `rgba(0,0,0,${(1 - t * t * (3 - 2 * t)).toFixed(3)})`);
  }
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = masque;
  x.fillRect(-etendue, -etendue, etendue * 2, etendue * 2);
  x.globalCompositeOperation = 'source-over';
  const reduits = [c];
  for (let src = c; src.width > 128;) {
    const r = document.createElement('canvas');
    r.width = r.height = src.width / 2;
    const rx = r.getContext('2d');
    rx.imageSmoothingQuality = 'high';
    rx.drawImage(src, 0, 0, r.width, r.height);
    reduits.push(r);
    src = r;
  }
  const sil = document.createElement('canvas');
  sil.width = sil.height = 256;
  const sx = sil.getContext('2d');
  sx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) sx.drawImage(reduits[Math.max(0, reduits.length - 2)], 0, 0, 256, 256);
  const rs = 128 * R / etendue;
  const lueur = sx.createRadialGradient(128, 128, 0, 128, 128, rs);
  lueur.addColorStop(0, 'rgba(255,214,160,0.55)');
  lueur.addColorStop(0.18, `rgba(${tr},${tg},${tb},0.22)`);
  lueur.addColorStop(0.7, `rgba(${tr},${tg},${tb},0.08)`);
  lueur.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
  sx.fillStyle = lueur;
  sx.fillRect(0, 0, 256, 256);
  return { canvas: c, reduits, etendue, silhouette: sil };
}
