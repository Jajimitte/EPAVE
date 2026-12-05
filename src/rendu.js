// Rendu d'une galaxie en vue de dessus, sur le canvas de l'écran d'expédition.
//
// const r = creerRendu(canvas, fondCanvas) ; fondCanvas reçoit le décor et le brouillard en
// basse résolution (agrandis par le CSS, sous canvas) ; r.galaxie(g, brouillard) prépare les caches ;
// r.dimensionner() suit la taille du canvas (renvoie true si elle a changé) ; r.dessiner(scene) dessine une image.
// r.versMonde(x, y) / r.versEcran(x, y) convertissent les coordonnées (pixels CSS).
// r.reduireDensite() : moins de pixels si l'appareil n'arrive pas à suivre (expedition.js).
//
// scene = { cam: { x, y }, zoom, t (s), vaisseau: { x, y, vx, vy, angle, poussee }, trainee: [{x,y}],
//   cible: { x, y } | null, rayonScanner, pois: [{ p, etat, visite }], sorties: [{ s, etat }],
//   survol: objet ciblé (mis en évidence) | null,
//   lointain: { fraction, eclat } (étoiles lointaines gardées, 1 dans la galaxie, moins dans la zone morte),
//   impulsion: { age (0 à 1), rayon (monde) } | null (onde du radar),
//   distorsion: { charge, intensite, eclair } (0 à 1 chacun), vibration (pixels) }
// etat : 0 inconnu (caché), 1 détecté (« ? »), 2 identifié.
// Coordonnées : le monde est en nombres à virgule double précision ; tout ce qui est dessiné
// est d'abord ramené à l'écran (différence avec la caméra), si bien qu'un vaisseau à des
// millions d'unités du centre se dessine aussi net qu'au centre.
//
// Ordre des couches : [canvas du fond] décor de la galaxie (nuages, bras, cœur) recouvert
// du brouillard (noir = jamais vu, voile = déjà vu, trou net autour du vaisseau), puis, vu de
// la zone morte, la forme lumineuse lointaine de la galaxie ; [canvas principal] étoiles
// lointaines, étoiles de la galaxie (seulement là où l'on a vu), décor du vide, sorties,
// étoiles proches (parallaxe), destination, points d'intérêt, traînée, vaisseau, anneau du
// scanner (immobile), onde du radar, effets de la distorsion.
// E2c : plus de bordure tracée. La fin de la galaxie est une large bande où tout
// s'éclaircit (FIN_GALAXIE.bande) : décor peint estompé par un masque radial doux, étoiles et
// décor du vide raréfiés (decor.js). Vu de loin (zone morte), un halo en parallaxe montre la
// forme de la galaxie (FIN_GALAXIE.halo). Brouillard en morceaux (brouillard.js) : seuls les
// morceaux visibles sont posés, en retirant le voile (destination-out).
// Distorsion (scene.distorsion = { charge 0..1, intensite 0..1, eclair 0..1 }) : étoiles
// étirées en traits dans le sens de la marche, légère vibration de l'écran (sauf si le
// système demande moins d'animations), anneau de charge couleur lampe autour du vaisseau.
// Fluidité : aucune copie d'image plein écran dans le canvas principal (il est effacé, puis
// n'y sont dessinés que des points et de petits éléments) ; le fond est un petit canvas
// agrandi par le navigateur. Décor et brouillard sont composés à 1/6 de
// la résolution puis agrandis (ils sont flous par nature). Caches : tuiles d'étoiles et
// décor rendus une fois (refaits au changement de taille ou de galaxie), icônes pré-rendues,
// brouillard en petites textures (une par morceau, un pixel par case).

import { creerAlea, deriver } from './alea.js';
import { creerSprites, dessinerSprite, dessinerSortie, dessinerVaisseau, TAILLE_ICONE } from './dessins.js';
import { ALPHA_INCONNU } from './brouillard.js';
import { FIN_GALAXIE } from '../data/galaxies.js';
import { creerDecor as creerDecor2 } from './decor.js';

const TUILE = 512;
// Étoiles de fond, en deux couches de parallaxe. Chaque couche est un motif de TUILE x TUILE
// pixels répété ; ses étoiles sont dessinées une à une (points), groupées par éclat : bien
// moins coûteux qu'une copie d'image plein écran quand le téléphone dessine sans GPU.
const COUCHES_ETOILES = [
  { parallaxe: 0.06, densite: 1 / 1300, alpha: [0.12, 0.45], taille: [0.7, 1.1], devant: false },
  { parallaxe: 0.25, densite: 1 / 3600, alpha: [0.3, 0.85], taille: [1, 2], devant: true },
];
const ECLATS = 4;
const REDUCTION_VOILE = 6; // le voile du brouillard est calculé à 1/6 de la résolution écran
const moinsAnim = matchMedia('(prefers-reduced-motion: reduce)');

export function creerRendu(canvas, fondCanvas) {
  const ctx = canvas.getContext('2d');
  let L = 1, H = 1, dpr = 1;
  let sprites = null;
  let tuiles = [];
  let decor = null;          // { canvas, echelle, etendue }
  let decorVide = null;
  let g = null, brouillard = null;
  // Basse résolution (1/REDUCTION_VOILE de l'écran) : voile du brouillard, puis décor + voile.
  const voile = document.createElement('canvas');
  const vctx = voile.getContext('2d');
  // compo est le canvas du fond (fondCanvas), en basse résolution : c'est le navigateur qui
  // l'agrandit (CSS), sans recopie dans le canvas principal à chaque image.
  const compo = fondCanvas;
  const cctx = compo.getContext('2d', { alpha: false });
  let zoomCourant = 1, camCourante = { x: 0, y: 0 };
  let densiteMax = 2;        // abaissée par reduireDensite() si l'appareil peine

  function creerTuiles() {
    tuiles = COUCHES_ETOILES.map((c, k) => {
      const a = creerAlea(deriver(4242, k));
      const n = Math.round(TUILE * TUILE * c.densite);
      const groupes = Array.from({ length: ECLATS }, () => []);
      for (let i = 0; i < n; i++) {
        const e = Math.floor(a() * ECLATS);
        const ta = c.taille[0] + a() * (c.taille[1] - c.taille[0]);
        groupes[e].push(a() * TUILE, a() * TUILE, ta);
      }
      const styles = groupes.map((_, e) => {
        const al = (c.alpha[0] + ((e + 0.5) / ECLATS) * (c.alpha[1] - c.alpha[0])).toFixed(2);
        return e === ECLATS - 1 ? `rgba(255,217,154,${al})` : `rgba(235,229,218,${al})`;
      });
      return { ...c, points: groupes.map((g) => Float32Array.from(g)), styles };
    });
  }

  // Décor : nuages de gaz, bras spiraux, cœur. Basse résolution (c'est flou par nature),
  // estompé jusqu'à 0 sur la bande de fin de galaxie (masque radial doux, sans marche).
  function creerDecor() {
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
    // Bras spiraux : une traînée de taches douces le long d'une spirale logarithmique.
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
    // Cœur : lumière chaude et dense.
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
    // Versions réduites (1/2, 1/4...) : au zoom large, on ne réduit pas l'image entière à
    // chaque image (coûteux sans carte graphique), on part de la plus proche. La plus petite
    // sert aussi au halo vu de la zone morte.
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
    // Silhouette vue de la zone morte : la petite version, ravivée (le décor est très pâle),
    // plus une lueur douce du disque et du cœur. Calculée une fois.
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
    decor = { canvas: c, reduits, echelle, etendue, silhouette: sil };
  }

  function versEcran(wx, wy) {
    return { x: (wx - camCourante.x) * zoomCourant + L / 2, y: (wy - camCourante.y) * zoomCourant + H / 2 };
  }
  function versMonde(sx, sy) {
    return { x: (sx - L / 2) / zoomCourant + camCourante.x, y: (sy - H / 2) / zoomCourant + camCourante.y };
  }

  // lointain : { fraction, eclat } ; dans la zone morte, les étoiles se raréfient et pâlissent.
  // etir : { x, y } en pixels par unité de parallaxe (distorsion) ; les étoiles deviennent des traits.
  function dessinerEtoiles(devant, cam, lointain, etir) {
    if (lointain.eclat < 1) ctx.globalAlpha = lointain.eclat;
    for (const c of tuiles) {
      if (c.devant !== devant) continue;
      const ox = -(((cam.x * c.parallaxe) % TUILE) + TUILE) % TUILE;
      const oy = -(((cam.y * c.parallaxe) % TUILE) + TUILE) % TUILE;
      for (let e = 0; e < ECLATS; e++) {
        ctx.fillStyle = c.styles[e];
        const tout = c.points[e];
        const l = lointain.fraction < 1 ? tout.subarray(0, Math.floor((tout.length / 3) * lointain.fraction) * 3) : tout;
        const ex = etir ? etir.x * c.parallaxe : 0, ey = etir ? etir.y * c.parallaxe : 0;
        const trait = Math.abs(ex) + Math.abs(ey) > 1.5;
        // Un seul tracé par éclat (des milliers de points : un appel de remplissage).
        ctx.beginPath();
        for (let x = ox; x < L; x += TUILE) {
          for (let y = oy; y < H; y += TUILE) {
            for (let i = 0; i < l.length; i += trait ? 6 : 3) {
              const px = x + l[i], py = y + l[i + 1];
              if (px >= L || py >= H) continue;
              if (trait) { ctx.moveTo(px, py); ctx.lineTo(px + ex, py + ey); } else ctx.rect(px, py, l[i + 2], l[i + 2]);
            }
          }
        }
        if (trait) {
          // En traits, une étoile sur deux suffit (sinon un rideau de lignes), et plus fines.
          ctx.strokeStyle = c.styles[e]; ctx.lineWidth = c.taille[0]; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt';
        } else ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Décor de la galaxie et brouillard, composés en basse résolution puis posés en une
  // seule fois sur l'écran (le décor est flou par nature ; une seule passe plein écran).
  function dessinerDecorEtBrouillard(scene) {
    const k = REDUCTION_VOILE;
    const vw = Math.ceil(L / k) + 1, vh = Math.ceil(H / k) + 1;
    if (voile.width !== vw || voile.height !== vh) {
      voile.width = compo.width = vw; voile.height = compo.height = vh;
      compo.style.width = `${vw * k}px`; compo.style.height = `${vh * k}px`;
    }
    const m = versMonde(0, 0);
    const mw = (vw * k) / zoomCourant, mh = (vh * k) / zoomCourant; // étendue du voile (monde)
    vctx.globalCompositeOperation = 'source-over';
    vctx.imageSmoothingEnabled = true;
    vctx.fillStyle = `rgba(6,5,5,${ALPHA_INCONNU / 255})`;
    vctx.fillRect(0, 0, vw, vh);
    // Morceaux de brouillard visibles : chacun retire sa part de voile.
    vctx.globalCompositeOperation = 'destination-out';
    const e = zoomCourant / k; // pixels du voile par unité monde
    for (const b of brouillard.morceaux(m.x, m.y, m.x + mw, m.y + mh)) {
      vctx.drawImage(b.texture(), (b.x - m.x) * e, (b.y - m.y) * e, b.cote * e, b.cote * e);
    }
    // Zone scannée : le voile s'efface autour du vaisseau, bord doux.
    const v = versEcran(scene.vaisseau.x, scene.vaisseau.y);
    const r = (scene.rayonScanner * zoomCourant) / k;
    const gx = v.x / k, gy = v.y / k;
    const gr = vctx.createRadialGradient(gx, gy, 0, gx, gy, r);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(0.72, 'rgba(0,0,0,0.92)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    vctx.fillStyle = gr;
    vctx.fillRect(gx - r, gy - r, r * 2, r * 2);
    vctx.globalCompositeOperation = 'source-over';
    // Fond uni, décor (partie visible), voile par-dessus.
    cctx.fillStyle = '#070605';
    cctx.fillRect(0, 0, vw, vh);
    cctx.imageSmoothingEnabled = true;
    const d = decor;
    const px = d.canvas.width / (2 * d.etendue);          // pixels du décor par unité monde
    const ux = (m.x + d.etendue) * px, uy = (m.y + d.etendue) * px; // coin de l'écran dans le décor
    const uw = mw * px, uh = mh * px;
    const sx0d = Math.max(0, ux), sy0d = Math.max(0, uy);
    const sx1d = Math.min(d.canvas.width, ux + uw), sy1d = Math.min(d.canvas.height, uy + uh);
    if (sx1d > sx0d && sy1d > sy0d) {
      const ed = vw / uw;
      // Forte réduction : on part de la version réduite la plus proche (coordonnées divisées).
      let niv = 0;
      while (niv + 1 < d.reduits.length && ed * 2 ** (niv + 1) <= 1) niv++;
      const f = 2 ** niv;
      cctx.drawImage(d.reduits[niv], sx0d / f, sy0d / f, (sx1d - sx0d) / f, (sy1d - sy0d) / f, (sx0d - ux) * ed, (sy0d - uy) * ed, (sx1d - sx0d) * ed, (sy1d - sy0d) * ed);
    }
    cctx.drawImage(voile, 0, 0);
    // Vu de la zone morte : la forme lumineuse de la galaxie, lointaine (parallaxe), qui
    // apparaît doucement en quittant la bande de bord.
    const H2 = FIN_GALAXIE.halo;
    const dist = Math.hypot(camCourante.x, camCourante.y);
    const a0 = H2.debut * g.rayon, a1 = H2.plein * g.rayon;
    const t = Math.min(1, Math.max(0, (dist - a0) / (a1 - a0)));
    const w = t * t * (3 - 2 * t);
    if (w > 0.01) {
      // Vue comme un objet à l'infini : centre à H2.centre unités dans la direction de la
      // galaxie, rayon apparent H2.taille unités au bord, qui diminue avec la distance.
      const e = zoomCourant / k;                          // pixels du voile par unité monde
      const ra = H2.taille * Math.min(1, g.rayon / dist);
      const cx = vw / 2 - (camCourante.x / dist) * H2.centre * e;
      const cy = vh / 2 - (camCourante.y / dist) * H2.centre * e;
      const taille = 2 * (d.etendue / g.rayon) * ra * e;
      if (cx + taille / 2 > 0 && cy + taille / 2 > 0 && cx - taille / 2 < vw && cy - taille / 2 < vh) {
        const img = d.silhouette;
        cctx.globalCompositeOperation = 'lighter';
        cctx.globalAlpha = w * H2.eclat;
        cctx.drawImage(img, cx - taille / 2, cy - taille / 2, taille, taille);
        cctx.globalAlpha = 1;
        cctx.globalCompositeOperation = 'source-over';
      }
    }
  }

  const visible = (p, marge) => p.x > -marge && p.y > -marge && p.x < L + marge && p.y < H + marge;

  return {
    get zoom() { return zoomCourant; },
    get densite() { return dpr; },
    get decorEnCache() { return decorVide?.enCache ?? 0; },
    // Résolution adaptative : passe le canvas principal à 1,5 pixel par pixel CSS au plus.
    // Renvoie true si cela change quelque chose.
    reduireDensite() {
      if (densiteMax <= 1.5 || dpr <= 1.5) return false;
      densiteMax = 1.5;
      return true;
    },
    get largeur() { return L; },
    get hauteur() { return H; },
    versEcran,
    versMonde,

    galaxie(galaxie, b) {
      g = galaxie;
      brouillard = b;
      creerDecor();
      decorVide ??= creerDecor2(dpr);
      decorVide.galaxie(g);
    },

    dimensionner() {
      const r = canvas.getBoundingClientRect();
      const nd = Math.min(window.devicePixelRatio || 1, densiteMax);
      const nL = Math.max(1, Math.round(r.width)), nH = Math.max(1, Math.round(r.height));
      if (nL === L && nH === H && nd === dpr && sprites) return false;
      const dprChange = nd !== dpr || !sprites;
      L = nL; H = nH; dpr = nd;
      canvas.width = Math.round(L * dpr);
      canvas.height = Math.round(H * dpr);
      if (dprChange) { sprites = creerSprites(dpr); creerTuiles(); decorVide?.redimensionner(dpr); }
      return true;
    },

    dessiner(scene) {
      zoomCourant = scene.zoom;
      camCourante = scene.cam;
      const t = scene.t;
      dessinerDecorEtBrouillard(scene); // canvas du fond
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Distorsion : vibration légère (canvas principal seulement ; le fond est flou) et
      // étirement des étoiles dans le sens de la marche.
      const dis = scene.distorsion || { charge: 0, intensite: 0, eclair: 0 };
      let sx = 0, sy = 0;
      if (dis.intensite > 0 && !moinsAnim.matches) {
        const amp = scene.vibration * dis.intensite;
        sx = amp * (Math.sin(t * 47) * 0.6 + Math.sin(t * 89 + 1.3) * 0.4);
        sy = amp * (Math.sin(t * 53 + 0.7) * 0.6 + Math.sin(t * 97 + 2.1) * 0.4);
      }
      ctx.setTransform(dpr, 0, 0, dpr, sx * dpr, sy * dpr);
      const vv = scene.vaisseau;
      // Traînée : longueur en pixels pour une parallaxe de 1 (fraction de seconde de mouvement).
      // Longueur fixe (sobre) : 44 px pour les étoiles proches, 11 px pour les lointaines.
      const vn = Math.hypot(vv.vx, vv.vy) || 1;
      const etirFond = dis.intensite > 0.05 ? { x: (-vv.vx / vn) * 176 * dis.intensite, y: (-vv.vy / vn) * 176 * dis.intensite } : null;
      dessinerEtoiles(false, scene.cam, scene.lointain, etirFond);

      // Étoiles de la galaxie (decor.js) : nettes dans le scanner, plus pâles là où l'on a déjà vu.
      const mx0 = camCourante.x - L / 2 / zoomCourant - 4, mx1 = camCourante.x + L / 2 / zoomCourant + 4;
      const my0 = camCourante.y - H / 2 / zoomCourant - 4, my1 = camCourante.y + H / 2 / zoomCourant + 4;
      const vx = vv.x, vy = vv.y, rs2 = scene.rayonScanner * scene.rayonScanner;
      const dansScanner = (x, y) => (x - vx) ** 2 + (y - vy) ** 2 <= rs2;
      const vue = { x0: mx0 - 40, y0: my0 - 40, x1: mx1 + 40, y1: my1 + 40, cam: camCourante, zoom: zoomCourant, L, H, dpr };
      if (dis.intensite > 0) {
        vue.etirement = { x: (-vv.vx / vn) * 34 * dis.intensite, y: (-vv.vy / vn) * 34 * dis.intensite };
      }
      decorVide.dessinerEtoiles(ctx, vue, (x, y) => brouillard.vu(x, y), dansScanner);

      // Décor du vide (astéroïdes, débris, poussière), là où le brouillard est levé.
      decorVide.dessiner(ctx, vue, (x, y) => brouillard.vu(x, y) || dansScanner(x, y), dansScanner);

      // Sorties identifiées (elles sont forcément dans une zone déjà vue).
      for (const { s, etat } of scene.sorties) {
        if (etat < 2) continue;
        const e = versEcran(s.x, s.y);
        const r = 64 * zoomCourant;
        if (!visible(e, r * 2)) continue;
        dessinerSortie(ctx, sprites, s.type, e.x, e.y, Math.max(r, 30), t);
      }

      dessinerEtoiles(true, scene.cam, scene.lointain, etirFond);

      // Destination.
      const v = versEcran(scene.vaisseau.x, scene.vaisseau.y);
      if (scene.cible) {
        const c = versEcran(scene.cible.x, scene.cible.y);
        ctx.setLineDash([4, 7]);
        ctx.strokeStyle = 'rgba(200,100,44,0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(v.x, v.y); ctx.lineTo(c.x, c.y); ctx.stroke();
        ctx.setLineDash([]);
        const p = 1 + 0.15 * Math.sin(t * 5);
        ctx.strokeStyle = '#e0874a';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(c.x, c.y, 13 * p, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(c.x + ax * 7, c.y + ay * 7); ctx.lineTo(c.x + ax * 19 * p, c.y + ay * 19 * p); }
        ctx.stroke();
      }

      // Sorties détectées mais pas encore identifiées : « ? ».
      for (const { s, etat } of scene.sorties) {
        if (etat !== 1) continue;
        const e = versEcran(s.x, s.y);
        if (visible(e, 40)) dessinerSprite(ctx, sprites.inconnu, e.x, e.y, TAILLE_ICONE, 0.75 + 0.25 * Math.sin(t * 3));
      }

      // Points d'intérêt.
      for (const { p, etat, visite } of scene.pois) {
        if (!etat) continue;
        const e = versEcran(p.x, p.y);
        if (!visible(e, 80)) continue;
        if (etat === 1) { dessinerSprite(ctx, sprites.inconnu, e.x, e.y, TAILLE_ICONE, 0.75 + 0.25 * Math.sin(t * 3 + p.i)); continue; }
        if (p.type === 'nidmere') {
          const pulse = 0.55 + 0.35 * Math.sin(t * 1.6);
          dessinerSprite(ctx, sprites.halo, e.x, e.y, sprites.halo.taille * (0.9 + 0.1 * pulse), visite ? pulse * 0.5 : pulse);
        }
        dessinerSprite(ctx, sprites[p.type], e.x, e.y, sprites[p.type].taille, visite ? 0.5 : 1);
        if (visite) dessinerSprite(ctx, sprites.coche, e.x + 14, e.y - 14);
      }

      // Mise en évidence de la cible d'amarrage ou de l'objet à portée.
      if (scene.survol) {
        const e = versEcran(scene.survol.x, scene.survol.y);
        const rr = 27 + 2 * Math.sin(t * 4);
        ctx.strokeStyle = 'rgba(255,217,154,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2 + Math.PI / 4;
          ctx.moveTo(e.x + Math.cos(a - 0.3) * rr, e.y + Math.sin(a - 0.3) * rr);
          ctx.arc(e.x, e.y, rr, a - 0.3, a + 0.3);
        }
        ctx.stroke();
      }

      // Traînée du moteur.
      const tr = scene.trainee;
      if (tr.length > 1) {
        ctx.lineCap = 'round';
        let prec = versEcran(tr[0].x, tr[0].y);
        for (let i = 1; i < tr.length; i++) {
          const q = versEcran(tr[i].x, tr[i].y);
          const u = i / tr.length;
          ctx.strokeStyle = `rgba(224,135,74,${(u * u * 0.5).toFixed(3)})`;
          ctx.lineWidth = 0.5 + u * 3.2;
          ctx.beginPath(); ctx.moveTo(prec.x, prec.y); ctx.lineTo(q.x, q.y); ctx.stroke();
          prec = q;
        }
        ctx.lineCap = 'butt';
      }

      // Distorsion : lueur rouille du moteur derrière le vaisseau, anneau de charge qui se
      // resserre (couleur lampe), onde brève au départ (éclair).
      if (dis.intensite > 0.02) {
        const ang = vv.angle, rr = 26 + 34 * dis.intensite;
        const qx = v.x - Math.cos(ang) * 16, qy = v.y - Math.sin(ang) * 16;
        const lg = ctx.createRadialGradient(qx, qy, 0, qx, qy, rr);
        lg.addColorStop(0, `rgba(224,135,74,${(0.42 * dis.intensite).toFixed(3)})`);
        lg.addColorStop(1, 'rgba(200,100,44,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(qx - rr, qy - rr, rr * 2, rr * 2);
      }
      if (dis.charge > 0) {
        const c = dis.charge, e = 1 - (1 - c) ** 2;
        const rr = 74 - 50 * e;
        ctx.strokeStyle = `rgba(255,217,154,${(0.2 + 0.6 * c).toFixed(3)})`;
        ctx.lineWidth = 1.5 + c;
        ctx.beginPath(); ctx.arc(v.x, v.y, rr, 0, Math.PI * 2); ctx.stroke();
        // Quatre crans qui tournent lentement en se resserrant.
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = k * Math.PI / 2 + c * 1.2;
          ctx.moveTo(v.x + Math.cos(a) * (rr + 4), v.y + Math.sin(a) * (rr + 4));
          ctx.lineTo(v.x + Math.cos(a) * (rr + 12), v.y + Math.sin(a) * (rr + 12));
        }
        ctx.stroke();
      }
      if (dis.eclair > 0) {
        const u = 1 - dis.eclair;
        ctx.strokeStyle = `rgba(224,135,74,${(0.55 * dis.eclair).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(v.x, v.y, 24 + u * 160, 0, Math.PI * 2); ctx.stroke();
      }

      // Vaisseau, et halo de sa lampe.
      const lampe = ctx.createRadialGradient(v.x, v.y, 0, v.x, v.y, 60);
      lampe.addColorStop(0, `rgba(255,217,154,${(0.14 + 0.12 * Math.max(dis.charge, dis.intensite)).toFixed(3)})`);
      lampe.addColorStop(1, 'rgba(255,217,154,0)');
      ctx.fillStyle = lampe;
      ctx.fillRect(v.x - 60, v.y - 60, 120, 120);
      dessinerVaisseau(ctx, v.x, v.y, scene.vaisseau.angle, Math.max(0.95, zoomCourant * 1.1), scene.vaisseau.poussee, t);

      // Anneau du scanner : immobile et sobre.
      const rs = scene.rayonScanner * zoomCourant;
      ctx.strokeStyle = 'rgba(255,217,154,0.17)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(v.x, v.y, rs, 0, Math.PI * 2); ctx.stroke();

      // Onde du radar : un cercle fin part du vaisseau à chaque balayage et s'efface.
      const imp = scene.impulsion;
      if (imp) {
        const rMax = Math.min(imp.rayon * zoomCourant, Math.hypot(L, H) * 0.75);
        const r = Math.max(rs, rMax * (0.15 + 0.85 * imp.age));
        ctx.strokeStyle = `rgba(127,194,155,${(0.32 * (1 - imp.age) ** 1.5).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(v.x, v.y, r, 0, Math.PI * 2); ctx.stroke();
      }
    },
  };
}
