// Rendu d'une galaxie en vue de dessus, sur le canvas de l'écran d'expédition.
//
// const r = creerRendu(canvas, fondCanvas) ; fondCanvas reçoit le décor et le brouillard en
// basse résolution (agrandis par le CSS, sous canvas) ; r.galaxie(g, brouillard) prépare les caches ;
// r.dimensionner() suit la taille du canvas (renvoie true si elle a changé) ; r.dessiner(scene) dessine une image.
// r.versMonde(x, y) / r.versEcran(x, y) convertissent les coordonnées (pixels CSS).
// r.reduireDensite() : moins de pixels si l'appareil n'arrive pas à suivre (expedition.js).
//
// scene = { cam: { x, y }, zoom, t (s), vaisseau: { x, y, angle, poussee }, trainee: [{x,y}],
//   cible: { x, y } | null, rayonScanner, pois: [{ p, etat, visite }], sorties: [{ s, etat }],
//   survol: objet ciblé (mis en évidence) | null,
//   lointain: { fraction, eclat } (étoiles lointaines gardées, 1 dans la galaxie, moins dans la zone morte),
//   impulsion: { age (0 à 1), rayon (monde) } | null (onde du radar) }
// etat : 0 inconnu (caché), 1 détecté (« ? »), 2 identifié.
// Coordonnées : le monde est en nombres à virgule double précision ; tout ce qui est dessiné
// est d'abord ramené à l'écran (différence avec la caméra), si bien qu'un vaisseau à des
// millions d'unités du centre se dessine aussi net qu'au centre.
//
// Ordre des couches : [canvas du fond] décor de la galaxie (nuages, bras, cœur) recouvert
// du brouillard (noir = jamais vu, voile = déjà vu, trou net
// autour du vaisseau) et au-delà de la bordure assombri ; [canvas principal] étoiles
// lointaines, étoiles de la galaxie (seulement là où l'on a vu), sorties, étoiles
// proches (parallaxe), bordure en pointillés, destination, points d'intérêt, traînée,
// vaisseau, anneau du scanner (immobile), onde du radar.
// E2b : décor du vide (decor.js) entre les étoiles de la galaxie et les sorties ; étoiles de
// la galaxie rangées par cases (seules les cases visibles sont parcourues) et éclaircies à
// zoom large (au plus ~2 500 points par image) ; au-delà du disque, rien d'autre que les
// étoiles lointaines.
// Fluidité : aucune copie d'image plein écran dans le canvas principal (il est effacé, puis
// n'y sont dessinés que des points et de petits éléments) ; le fond est un petit canvas
// agrandi par le navigateur. Décor et brouillard sont composés à 1/6 de
// la résolution puis agrandis (ils sont flous par nature). Caches : tuiles d'étoiles et
// décor rendus une fois (refaits au changement de taille ou de galaxie), icônes pré-rendues,
// brouillard en texture d'un pixel par case.

import { creerAlea, deriver } from './alea.js';
import { creerSprites, dessinerSprite, dessinerSortie, dessinerVaisseau, TAILLE_ICONE } from './dessins.js';
import { ALPHA_INCONNU } from './brouillard.js';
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
const CASE_ETOILES = 1000; // côté des cases où sont rangées les étoiles de la galaxie
const ETOILES_MAX = 2500;  // au-delà (zoom large), une étoile sur k est dessinée

export function creerRendu(canvas, fondCanvas) {
  const ctx = canvas.getContext('2d');
  let L = 1, H = 1, dpr = 1;
  let sprites = null;
  let tuiles = [];
  let decor = null;          // { canvas, echelle, etendue }
  let etoilesGalaxie = [];   // trois groupes d'éclat : { xy: Float32Array [x0, y0, ...], debut: Uint32Array par case }
  let casesEtoiles = { n: 0, origine: 0 };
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

  // Décor : nuages de gaz, bras spiraux, cœur. Basse résolution (c'est flou par nature).
  function creerDecor() {
    const R = g.rayon;
    const etendue = R * 1.15;
    const cote = R > 6000 ? 1536 : 1024;
    const echelle = cote / (2 * etendue);
    const c = document.createElement('canvas');
    c.width = c.height = cote;
    const x = c.getContext('2d');
    x.translate(cote / 2, cote / 2);
    x.scale(echelle, echelle);
    const [tr, tg, tb] = g.particularite.teinteNuages;
    const a = creerAlea(deriver(g.graine, 5));
    // Bras spiraux : une traînée de taches douces le long d'une spirale logarithmique.
    const bras = 2 + Math.floor(a() * 2);
    const sens = a() < 0.5 ? 1 : -1;
    // Étoiles de la galaxie, nettes (dessinées à chaque image, seulement celles à l'écran) :
    // trois groupes d'éclat, coordonnées monde à plat dans des Float32Array.
    const groupes = [[], [], []];
    const ajouterEtoile = (px, py) => {
      if (px * px + py * py > R * R) return;
      groupes[a() < 0.6 ? 0 : a() < 0.75 ? 1 : 2].push(px, py);
    };
    for (let b = 0; b < bras; b++) {
      const depart = (b / bras) * Math.PI * 2 + a();
      for (let u = 0.08; u < 1; u += 0.018) {
        const ang = depart + sens * u * 4.2;
        const r = R * u * 0.95;
        const px = Math.cos(ang) * r + (a() - 0.5) * R * 0.06;
        const py = Math.sin(ang) * r + (a() - 0.5) * R * 0.06;
        const rr = R * (0.05 + 0.07 * (1 - u)) * (0.7 + a() * 0.6);
        const gr = x.createRadialGradient(px, py, 0, px, py, rr);
        gr.addColorStop(0, `rgba(${tr},${tg},${tb},${0.2 * (1 - u * 0.55)})`);
        gr.addColorStop(1, `rgba(${tr},${tg},${tb},0)`);
        x.fillStyle = gr;
        x.fillRect(px - rr, py - rr, rr * 2, rr * 2);
        const nb = Math.round((R / 2300) * 9 * (1.2 - u));
        for (let k = 0; k < nb; k++) ajouterEtoile(px + (a() - 0.5) * rr * 2.4, py + (a() - 0.5) * rr * 2.4);
      }
    }
    // Quelques étoiles éparses sur tout le disque.
    for (let k = 0; k < (R * R) / 9000; k++) {
      const an = a() * Math.PI * 2, r = Math.sqrt(a()) * R;
      ajouterEtoile(Math.cos(an) * r, Math.sin(an) * r);
    }
    // Rangement par cases (tri par case), pour ne parcourir que celles à l'écran.
    const n = Math.ceil((2 * R) / CASE_ETOILES) + 1;
    const origine = -R;
    casesEtoiles = { n, origine };
    const caseDe = (x, y) => Math.min(n - 1, Math.floor((y - origine) / CASE_ETOILES)) * n + Math.min(n - 1, Math.floor((x - origine) / CASE_ETOILES));
    etoilesGalaxie = groupes.map((l) => {
      const nb = l.length / 2;
      const compte = new Uint32Array(n * n + 1);
      for (let i = 0; i < nb; i++) compte[caseDe(l[2 * i], l[2 * i + 1]) + 1]++;
      for (let k = 1; k <= n * n; k++) compte[k] += compte[k - 1];
      const debut = compte.slice();
      const xy = new Float32Array(l.length);
      const pos = compte.slice();
      for (let i = 0; i < nb; i++) {
        const c = caseDe(l[2 * i], l[2 * i + 1]);
        xy[2 * pos[c]] = l[2 * i]; xy[2 * pos[c] + 1] = l[2 * i + 1];
        pos[c]++;
      }
      return { xy, debut };
    });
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
    // Versions réduites (1/2, 1/4) : au zoom large, on ne réduit pas l'image entière à
    // chaque image (coûteux sans carte graphique), on part de la plus proche.
    const reduits = [c];
    for (let src = c; src.width > 256;) {
      const r = document.createElement('canvas');
      r.width = r.height = src.width / 2;
      const rx = r.getContext('2d');
      rx.imageSmoothingQuality = 'high';
      rx.drawImage(src, 0, 0, r.width, r.height);
      reduits.push(r);
      src = r;
    }
    decor = { canvas: c, reduits, echelle, etendue };
  }

  function versEcran(wx, wy) {
    return { x: (wx - camCourante.x) * zoomCourant + L / 2, y: (wy - camCourante.y) * zoomCourant + H / 2 };
  }
  function versMonde(sx, sy) {
    return { x: (sx - L / 2) / zoomCourant + camCourante.x, y: (sy - H / 2) / zoomCourant + camCourante.y };
  }

  // lointain : { fraction, eclat } ; dans la zone morte, les étoiles se raréfient et pâlissent.
  function dessinerEtoiles(devant, cam, lointain) {
    if (lointain.eclat < 1) ctx.globalAlpha = lointain.eclat;
    for (const c of tuiles) {
      if (c.devant !== devant) continue;
      const ox = -(((cam.x * c.parallaxe) % TUILE) + TUILE) % TUILE;
      const oy = -(((cam.y * c.parallaxe) % TUILE) + TUILE) % TUILE;
      for (let e = 0; e < ECLATS; e++) {
        ctx.fillStyle = c.styles[e];
        const tout = c.points[e];
        const l = lointain.fraction < 1 ? tout.subarray(0, Math.floor((tout.length / 3) * lointain.fraction) * 3) : tout;
        // Un seul tracé par éclat (des milliers de points : un appel de remplissage).
        ctx.beginPath();
        for (let x = ox; x < L; x += TUILE) {
          for (let y = oy; y < H; y += TUILE) {
            for (let i = 0; i < l.length; i += 3) {
              const px = x + l[i], py = y + l[i + 1];
              if (px < L && py < H) ctx.rect(px, py, l[i + 2], l[i + 2]);
            }
          }
        }
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // Décor de la galaxie et brouillard, composés en basse résolution puis posés en une
  // seule fois sur l'écran (le décor est flou par nature ; une seule passe plein écran).
  function dessinerDecorEtBrouillard(scene) {
    const tex = brouillard.texture();
    const k = REDUCTION_VOILE;
    const vw = Math.ceil(L / k) + 1, vh = Math.ceil(H / k) + 1;
    if (voile.width !== vw || voile.height !== vh) {
      voile.width = compo.width = vw; voile.height = compo.height = vh;
      compo.style.width = `${vw * k}px`; compo.style.height = `${vh * k}px`;
    }
    const cel = brouillard.cellule;
    // Coin haut-gauche de l'écran, en cases (fractionnaires).
    const m = versMonde(0, 0);
    const cx0 = (m.x - brouillard.origine) / cel;
    const cy0 = (m.y - brouillard.origine) / cel;
    const parPixel = (k / zoomCourant) / cel; // cases par pixel du voile
    vctx.globalCompositeOperation = 'source-over';
    vctx.imageSmoothingEnabled = true;
    vctx.fillStyle = `rgba(6,5,5,${ALPHA_INCONNU / 255})`;
    vctx.fillRect(0, 0, vw, vh);
    // Partie de la texture visible, découpée aux bords de la grille.
    const sx0 = Math.max(0, cx0), sy0 = Math.max(0, cy0);
    const sx1 = Math.min(brouillard.n, cx0 + vw * parPixel), sy1 = Math.min(brouillard.n, cy0 + vh * parPixel);
    if (sx1 > sx0 && sy1 > sy0) {
      const dx = (sx0 - cx0) / parPixel, dy = (sy0 - cy0) / parPixel;
      const dw = (sx1 - sx0) / parPixel, dh = (sy1 - sy0) / parPixel;
      vctx.clearRect(Math.ceil(dx), Math.ceil(dy), Math.floor(dw) - 1, Math.floor(dh) - 1);
      vctx.drawImage(tex, sx0, sy0, sx1 - sx0, sy1 - sy0, dx, dy, dw, dh);
    }
    // Zone scannée : le voile s'efface autour du vaisseau, bord doux.
    const v = versEcran(scene.vaisseau.x, scene.vaisseau.y);
    const r = (scene.rayonScanner * zoomCourant) / k;
    const gx = v.x / k, gy = v.y / k;
    const gr = vctx.createRadialGradient(gx, gy, 0, gx, gy, r);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(0.72, 'rgba(0,0,0,0.92)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    vctx.globalCompositeOperation = 'destination-out';
    vctx.fillStyle = gr;
    vctx.fillRect(gx - r, gy - r, r * 2, r * 2);
    vctx.globalCompositeOperation = 'source-over';
    // Fond uni, décor (partie visible), voile par-dessus, puis l'au-delà de la bordure assombri.
    cctx.fillStyle = '#070605';
    cctx.fillRect(0, 0, vw, vh);
    cctx.imageSmoothingEnabled = true;
    const d = decor;
    const px = d.canvas.width / (2 * d.etendue);          // pixels du décor par unité monde
    const ux = (m.x + d.etendue) * px, uy = (m.y + d.etendue) * px; // coin de l'écran dans le décor
    const uw = ((vw * k) / zoomCourant) * px, uh = ((vh * k) / zoomCourant) * px;
    const sx0d = Math.max(0, ux), sy0d = Math.max(0, uy);
    const sx1d = Math.min(d.canvas.width, ux + uw), sy1d = Math.min(d.canvas.height, uy + uh);
    if (sx1d > sx0d && sy1d > sy0d) {
      const e = vw / uw;
      // Forte réduction : on part de la version réduite la plus proche (coordonnées divisées).
      let niv = 0;
      while (niv + 1 < d.reduits.length && e * 2 ** (niv + 1) <= 1) niv++;
      const f = 2 ** niv;
      cctx.drawImage(d.reduits[niv], sx0d / f, sy0d / f, (sx1d - sx0d) / f, (sy1d - sy0d) / f, (sx0d - ux) * e, (sy0d - uy) * e, (sx1d - sx0d) * e, (sy1d - sy0d) * e);
    }
    cctx.drawImage(voile, 0, 0);
    // Au-delà du disque (zone morte) : assombri. Disque hors de l'écran : tout l'écran.
    const c = versEcran(0, 0);
    const R = g.rayon * zoomCourant;
    const dc = Math.hypot(c.x - L / 2, c.y - H / 2), demiDiag = Math.hypot(L, H) / 2;
    cctx.fillStyle = 'rgba(0,0,0,0.42)';
    if (dc - R > demiDiag) { cctx.fillRect(0, 0, vw, vh); return; }
    if (dc + demiDiag < R) return;
    cctx.beginPath();
    cctx.rect(0, 0, vw, vh);
    cctx.arc(c.x / k, c.y / k, R / k, 0, Math.PI * 2, true);
    cctx.fill('evenodd');
  }

  // Limite de la galaxie : pointillés discrets, visibles de loin (rien ne l'empêche de passer).
  function dessinerBordure() {
    const c = versEcran(0, 0);
    const R = g.rayon * zoomCourant;
    const dc = Math.hypot(c.x - L / 2, c.y - H / 2), demiDiag = Math.hypot(L, H) / 2;
    if (dc + demiDiag < R - 10 || dc - R > demiDiag + 10) return; // hors de l'écran
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 12]);
    ctx.strokeStyle = 'rgba(200,100,44,0.38)';
    ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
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
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dessinerEtoiles(false, scene.cam, scene.lointain);

      // Étoiles de la galaxie : nettes, seulement là où le scanner est passé ; plus pâles
      // hors de la zone scannée. Seules les cases à l'écran sont parcourues ; à zoom large,
      // une étoile sur k (pas) pour garder un nombre de points raisonnable.
      const mx0 = camCourante.x - L / 2 / zoomCourant - 4, mx1 = camCourante.x + L / 2 / zoomCourant + 4;
      const my0 = camCourante.y - H / 2 / zoomCourant - 4, my1 = camCourante.y + H / 2 / zoomCourant + 4;
      const STYLES = ['rgba(235,224,206,0.35)', 'rgba(255,217,154,0.55)', 'rgba(245,240,230,0.85)'];
      const vx = scene.vaisseau.x, vy = scene.vaisseau.y, rs2 = scene.rayonScanner * scene.rayonScanner;
      const { n: nc, origine: oc } = casesEtoiles;
      const ci0 = Math.max(0, Math.floor((mx0 - oc) / CASE_ETOILES)), ci1 = Math.min(nc - 1, Math.floor((mx1 - oc) / CASE_ETOILES));
      const cj0 = Math.max(0, Math.floor((my0 - oc) / CASE_ETOILES)), cj1 = Math.min(nc - 1, Math.floor((my1 - oc) / CASE_ETOILES));
      if (ci1 >= ci0 && cj1 >= cj0) {
        let total = 0;
        for (let k = 0; k < 3; k++) for (let j = cj0; j <= cj1; j++) total += etoilesGalaxie[k].debut[j * nc + ci1 + 1] - etoilesGalaxie[k].debut[j * nc + ci0];
        // Au zoom large, moins d'étoiles encore (elles se confondent) : le plafond baisse.
        const pas = Math.max(1, Math.ceil(total / (ETOILES_MAX * Math.min(1, 0.45 + zoomCourant * 2))));
        const ox = L / 2 - camCourante.x * zoomCourant, oy = H / 2 - camCourante.y * zoomCourant;
        for (let k = 0; k < 3; k++) {
          const { xy, debut } = etoilesGalaxie[k];
          const ta = k === 2 ? 1.8 : 1.2;
          ctx.fillStyle = STYLES[k];
          for (const dedans of [true, false]) {
            ctx.globalAlpha = dedans ? 1 : 0.4;
            ctx.beginPath();
            for (let j = cj0; j <= cj1; j++) {
              const i0 = debut[j * nc + ci0], i1 = debut[j * nc + ci1 + 1];
              for (let i = i0; i < i1; i += pas) {
                const wx = xy[2 * i], wy = xy[2 * i + 1];
                if (wx < mx0 || wx > mx1 || wy < my0 || wy > my1) continue;
                const dx = wx - vx, dy = wy - vy;
                if ((dx * dx + dy * dy <= rs2) !== dedans || (!dedans && !brouillard.vu(wx, wy))) continue;
                ctx.rect(wx * zoomCourant + ox, wy * zoomCourant + oy, ta, ta);
              }
            }
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
      }

      // Décor du vide (astéroïdes, débris, poussière), là où le brouillard est levé.
      decorVide.dessiner(ctx, { x0: mx0 - 40, y0: my0 - 40, x1: mx1 + 40, y1: my1 + 40, cam: camCourante, zoom: zoomCourant, L, H, dpr },
        (x, y) => brouillard.vu(x, y) || (x - vx) ** 2 + (y - vy) ** 2 <= rs2,
        (x, y) => (x - vx) ** 2 + (y - vy) ** 2 <= rs2);

      // Sorties identifiées (elles sont forcément dans une zone déjà vue).
      for (const { s, etat } of scene.sorties) {
        if (etat < 2) continue;
        const e = versEcran(s.x, s.y);
        const r = 64 * zoomCourant;
        if (!visible(e, r * 2)) continue;
        dessinerSortie(ctx, sprites, s.type, e.x, e.y, Math.max(r, 30), t);
      }

      dessinerEtoiles(true, scene.cam, scene.lointain);
      dessinerBordure();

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

      // Vaisseau, et halo de sa lampe.
      const lampe = ctx.createRadialGradient(v.x, v.y, 0, v.x, v.y, 60);
      lampe.addColorStop(0, 'rgba(255,217,154,0.14)');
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
