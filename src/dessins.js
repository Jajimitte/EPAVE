// Dessins en code de l'expédition : icônes des points d'intérêt (pré-rendues une fois),
// sorties animées, vaisseau. Aucun état : chaque fonction dessine dans le contexte donné.
//
// - creerSprites(dpr) -> { epave, planete, ..., inconnu, coche, halo, disque, faille } :
//   canvas pré-rendus, à dessiner avec dessinerSprite(ctx, sprite, x, y, taille).
// - dessinerSortie(ctx, sprites, type, x, y, rayon, t) : trou noir, faille, porte ancienne.
// - dessinerVaisseau(ctx, x, y, angle, echelle, poussee, t).

export const TAILLE_ICONE = 44; // pixels écran (cible tactile : 44 px)

const C = {
  rouille: '#c8642c', rouilleClair: '#e0874a', alerte: '#e0453a', sain: '#7fc29b',
  lampe: '#ffd99a', texte: '#ebe5da', texte2: '#a59c8f', bleu: '#6fa8d6', metal: '#5a524a',
};

function toile(taille, dpr, dessin) {
  const c = document.createElement('canvas');
  c.width = c.height = Math.ceil(taille * dpr);
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  x.translate(taille / 2, taille / 2);
  dessin(x, taille / 2);
  c.taille = taille;
  return c;
}

function lueur(x, r, couleur, alpha) {
  const g = x.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, couleur.replace('A', alpha));
  g.addColorStop(1, couleur.replace('A', 0));
  x.fillStyle = g;
  x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill();
}

function polygone(x, n, r, rot = 0) {
  x.beginPath();
  for (let k = 0; k < n; k++) {
    const a = rot + (k / n) * Math.PI * 2;
    k ? x.lineTo(Math.cos(a) * r, Math.sin(a) * r) : x.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  x.closePath();
}

export function creerSprites(dpr) {
  const T = TAILLE_ICONE;
  const s = {};

  s.epave = toile(T, dpr, (x) => {
    lueur(x, 21, 'rgba(200,100,44,A)', 0.22);
    x.rotate(Math.PI / 4);
    const g = x.createLinearGradient(-10, -10, 10, 10);
    g.addColorStop(0, '#d9864f'); g.addColorStop(0.5, C.rouille); g.addColorStop(1, '#5e2a12');
    x.fillStyle = g; x.strokeStyle = '#f0a06a'; x.lineWidth = 1.4;
    x.fillRect(-9.5, -9.5, 19, 19); x.strokeRect(-9.5, -9.5, 19, 19);
    x.strokeStyle = 'rgba(20,10,5,0.75)'; x.lineWidth = 1.6;
    x.beginPath(); x.moveTo(-9, -2); x.lineTo(2, -2); x.lineTo(4, 9); x.moveTo(-3, -9); x.lineTo(-3, 3); x.stroke();
    x.fillStyle = C.lampe; x.fillRect(4, -7, 3, 3);
  });

  s.planete = toile(T, dpr, (x) => {
    lueur(x, 21, 'rgba(111,168,214,A)', 0.16);
    // Anneau, moitié arrière.
    x.strokeStyle = C.bleu; x.lineWidth = 2;
    x.beginPath(); x.ellipse(0, 0, 19, 6, -0.35, Math.PI, Math.PI * 2); x.stroke();
    const g = x.createRadialGradient(-4, -4, 1, 0, 0, 11);
    g.addColorStop(0, '#b9b0a2'); g.addColorStop(0.6, '#6b6158'); g.addColorStop(1, '#2c2723');
    x.fillStyle = g;
    x.beginPath(); x.arc(0, 0, 10.5, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(235,229,218,0.35)'; x.lineWidth = 1; x.stroke();
    // Anneau, moitié avant.
    x.strokeStyle = '#8cc0e6'; x.lineWidth = 2;
    x.beginPath(); x.ellipse(0, 0, 19, 6, -0.35, 0, Math.PI); x.stroke();
  });

  s.marchand = toile(T, dpr, (x) => {
    lueur(x, 21, 'rgba(127,194,155,A)', 0.2);
    polygone(x, 6, 12, Math.PI / 6);
    x.fillStyle = '#23382c'; x.fill();
    x.strokeStyle = C.sain; x.lineWidth = 2; x.stroke();
    polygone(x, 6, 6, Math.PI / 6);
    x.strokeStyle = 'rgba(127,194,155,0.55)'; x.lineWidth = 1.2; x.stroke();
    x.fillStyle = C.lampe;
    for (const [a, b] of [[-6, -9], [6, -9], [0, 11]]) { x.beginPath(); x.arc(a * 0.9, b * 0.9, 1.4, 0, Math.PI * 2); x.fill(); }
  });

  const triangle = (x, r) => {
    x.beginPath(); x.moveTo(0, -r); x.lineTo(r * 0.95, r * 0.72); x.lineTo(-r * 0.95, r * 0.72); x.closePath();
  };
  const nid = (x, r) => {
    triangle(x, r);
    const g = x.createRadialGradient(0, 2, 1, 0, 0, r);
    g.addColorStop(0, '#ff7a62'); g.addColorStop(0.55, '#a8261c'); g.addColorStop(1, '#4a0f0b');
    x.fillStyle = g; x.fill();
    x.strokeStyle = C.alerte; x.lineWidth = 1.6; x.stroke();
    // Veines.
    x.strokeStyle = 'rgba(30,4,2,0.7)'; x.lineWidth = 1.1;
    x.beginPath(); x.moveTo(0, -r * 0.5); x.quadraticCurveTo(-r * 0.2, 0, -r * 0.45, r * 0.55);
    x.moveTo(0, -r * 0.1); x.quadraticCurveTo(r * 0.25, r * 0.2, r * 0.4, r * 0.6); x.stroke();
    x.fillStyle = '#ffd0b0'; x.beginPath(); x.arc(0, r * 0.15, r * 0.12, 0, Math.PI * 2); x.fill();
  };
  s.nid = toile(T, dpr, (x) => { lueur(x, 21, 'rgba(224,69,58,A)', 0.2); nid(x, 12); });
  s.nidmere = toile(T * 1.4, dpr, (x) => { nid(x, 18); });
  s.halo = toile(T * 3, dpr, (x, r) => lueur(x, r, 'rgba(224,69,58,A)', 0.55));

  s.signal = toile(T, dpr, (x) => {
    lueur(x, 20, 'rgba(255,217,154,A)', 0.18);
    x.strokeStyle = C.lampe; x.lineCap = 'round';
    x.fillStyle = C.lampe; x.beginPath(); x.arc(0, 4, 3, 0, Math.PI * 2); x.fill();
    for (const [r, a] of [[8, 1], [13, 0.7], [18, 0.4]]) {
      x.globalAlpha = a; x.lineWidth = 2;
      x.beginPath(); x.arc(0, 4, r, -Math.PI * 0.8, -Math.PI * 0.2); x.stroke();
    }
    x.globalAlpha = 1;
    x.lineWidth = 1.6; x.beginPath(); x.moveTo(0, 7); x.lineTo(0, 16); x.stroke();
  });

  s.anomalie = toile(T, dpr, (x) => {
    lueur(x, 20, 'rgba(201,192,179,A)', 0.18);
    x.strokeStyle = '#d8d0c4'; x.lineWidth = 1.6; x.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      x.rotate((Math.PI * 2) / 3);
      x.beginPath();
      for (let u = 0; u <= 1.001; u += 0.05) {
        const a = u * 3.2, r = 3 + u * 13;
        const px = Math.cos(a) * r, py = Math.sin(a) * r;
        u ? x.lineTo(px, py) : x.moveTo(px, py);
      }
      x.stroke();
    }
    x.fillStyle = C.lampe; x.beginPath(); x.arc(0, 0, 2.6, 0, Math.PI * 2); x.fill();
  });

  s.inconnu = toile(T, dpr, (x) => {
    lueur(x, 20, 'rgba(255,217,154,A)', 0.12);
    x.setLineDash([3, 3]);
    x.strokeStyle = 'rgba(255,217,154,0.8)'; x.lineWidth = 1.4;
    x.beginPath(); x.arc(0, 0, 13, 0, Math.PI * 2); x.stroke();
    x.setLineDash([]);
    x.fillStyle = C.lampe;
    x.font = '700 18px "Chakra Petch", sans-serif';
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('?', 0, 1);
  });

  s.coche = toile(18, dpr, (x) => {
    x.fillStyle = '#151311'; x.strokeStyle = C.sain; x.lineWidth = 1.4;
    x.beginPath(); x.arc(0, 0, 7.5, 0, Math.PI * 2); x.fill(); x.stroke();
    x.lineWidth = 1.8; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-3.5, 0); x.lineTo(-1, 2.8); x.lineTo(3.8, -2.8); x.stroke();
  });

  // Sorties.
  s.disque = toile(200, dpr, (x) => {
    x.scale(1, 0.42);
    for (let k = 0; k < 26; k++) {
      const r = 34 + k * 2.4;
      x.strokeStyle = k % 3 === 0 ? `rgba(255,217,154,${0.5 - k * 0.016})` : `rgba(200,100,44,${0.55 - k * 0.018})`;
      x.lineWidth = 1.6;
      x.setLineDash([8 + (k % 5) * 5, 4 + (k % 4) * 3]);
      x.beginPath(); x.arc(0, 0, r, k * 0.7, k * 0.7 + Math.PI * 2); x.stroke();
    }
  });
  s.faille = toile(160, dpr, (x) => {
    const g = x.createRadialGradient(0, 0, 4, 0, 0, 70);
    g.addColorStop(0, 'rgba(190,220,235,0.35)'); g.addColorStop(1, 'rgba(120,160,190,0)');
    x.fillStyle = g; x.scale(0.45, 1); x.beginPath(); x.arc(0, 0, 70, 0, Math.PI * 2); x.fill();
  });
  return s;
}

export function dessinerSprite(ctx, sprite, x, y, taille = sprite.taille, alpha = 1) {
  if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.drawImage(sprite, x - taille / 2, y - taille / 2, taille, taille);
  if (alpha !== 1) ctx.globalAlpha = 1;
}

// Sorties : rayon en pixels écran ; t en secondes.
export function dessinerSortie(ctx, sprites, type, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);
  if (type === 'troudenoir') {
    const d = r * 2.9;
    ctx.save(); ctx.rotate(t * 0.25);
    ctx.drawImage(sprites.disque, -d / 2, -d / 2, d, d);
    ctx.restore();
    const g = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 0.62);
    g.addColorStop(0, '#000'); g.addColorStop(0.8, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(255,217,154,${0.65 + 0.2 * Math.sin(t * 2.1)})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2); ctx.stroke();
  } else if (type === 'faille') {
    const v = 0.75 + 0.25 * Math.sin(t * 5.3) * Math.sin(t * 1.7);
    ctx.globalAlpha = v;
    ctx.drawImage(sprites.faille, -r * 1.6, -r * 1.6, r * 3.2, r * 3.2);
    ctx.globalAlpha = 1;
    // Déchirure : ligne brisée qui frémit.
    ctx.beginPath();
    const n = 9;
    for (let k = 0; k <= n; k++) {
      const u = k / n, yy = (u - 0.5) * r * 2.2;
      const xx = (k % 2 ? 1 : -1) * r * (0.1 + 0.08 * Math.sin(t * 3 + k)) * Math.sin(u * Math.PI);
      k ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy);
    }
    for (let k = n; k >= 0; k--) {
      const u = k / n, yy = (u - 0.5) * r * 2.2;
      const xx = (k % 2 ? 1 : -1) * r * 0.02 * Math.sin(u * Math.PI);
      ctx.lineTo(xx, yy);
    }
    ctx.closePath();
    ctx.fillStyle = '#05080a'; ctx.fill();
    ctx.strokeStyle = `rgba(200,230,240,${0.6 * v + 0.3})`; ctx.lineWidth = 1.4; ctx.stroke();
  } else { // porte ancienne
    ctx.rotate(t * 0.12);
    const segs = 12;
    for (let k = 0; k < segs; k++) {
      const a0 = (k / segs) * Math.PI * 2 + 0.04, a1 = ((k + 1) / segs) * Math.PI * 2 - 0.04;
      ctx.beginPath();
      ctx.arc(0, 0, r, a0, a1);
      ctx.arc(0, 0, r * 0.78, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = '#3a342e'; ctx.fill();
      ctx.strokeStyle = '#6b6158'; ctx.lineWidth = 1; ctx.stroke();
      // Glyphe : s'allume à tour de rôle.
      const allume = (Math.floor(t * 1.6) % segs + segs) % segs;
      const proche = (k - allume + segs) % segs;
      const a = (a0 + a1) / 2;
      ctx.fillStyle = proche === 0 ? C.lampe : proche < 4 ? `rgba(255,217,154,${0.5 - proche * 0.12})` : 'rgba(255,217,154,0.08)';
      ctx.fillRect(Math.cos(a) * r * 0.89 - 2, Math.sin(a) * r * 0.89 - 2, 4, 4);
    }
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.76);
    g.addColorStop(0, `rgba(255,217,154,${0.1 + 0.05 * Math.sin(t)})`); g.addColorStop(1, 'rgba(255,217,154,0.02)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 0.76, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function dessinerVaisseau(ctx, x, y, angle, e, poussee, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(e, e);
  // Flamme du moteur.
  if (poussee > 0.02) {
    const l = 10 + 14 * poussee * (0.85 + 0.15 * Math.sin(t * 40));
    const g = ctx.createLinearGradient(-12, 0, -12 - l, 0);
    g.addColorStop(0, 'rgba(255,217,154,0.95)'); g.addColorStop(0.4, 'rgba(224,135,74,0.7)'); g.addColorStop(1, 'rgba(200,100,44,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-11, -4); ctx.lineTo(-12 - l, 0); ctx.lineTo(-11, 4); ctx.closePath(); ctx.fill();
  }
  // Ombre portée légère.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(1.5, 2.5, 18, 9, 0, 0, Math.PI * 2); ctx.fill();
  // Ailerons.
  ctx.fillStyle = '#2c2723'; ctx.strokeStyle = '#8a7f73'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-4, -5); ctx.lineTo(-14, -13); ctx.lineTo(-10, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4, 5); ctx.lineTo(-14, 13); ctx.lineTo(-10, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
  // Coque.
  const g = ctx.createLinearGradient(0, -7, 0, 7);
  g.addColorStop(0, '#6b6158'); g.addColorStop(0.5, '#3a342e'); g.addColorStop(1, '#1c1916');
  ctx.fillStyle = g; ctx.strokeStyle = '#a59c8f'; ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(19, 0); ctx.lineTo(8, -5); ctx.lineTo(-10, -6.5); ctx.lineTo(-12, -3); ctx.lineTo(-12, 3); ctx.lineTo(-10, 6.5); ctx.lineTo(8, 5);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Liseré rouille et hublots.
  ctx.strokeStyle = C.rouille; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.moveTo(10, -3.6); ctx.lineTo(17, -0.8); ctx.stroke();
  ctx.fillStyle = C.lampe;
  ctx.fillRect(2, -1.2, 5, 2.4);
  ctx.globalAlpha = 0.7; ctx.fillRect(-5, -1, 3, 2); ctx.globalAlpha = 1;
  // Feu de position.
  ctx.fillStyle = `rgba(224,69,58,${0.4 + 0.6 * (Math.sin(t * 3) > 0.6 ? 1 : 0)})`;
  ctx.fillRect(-11, -1, 2, 2);
  ctx.restore();
}
