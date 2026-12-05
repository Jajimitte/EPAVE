// Génération d'une galaxie à partir d'une graine (même graine = même galaxie).
// Module pur : aucune dépendance au DOM (les tests Node l'importent directement).
//
// - metaGalaxie(graine) -> { nom, taille, particularite } : ce que lit le scanner d'une
//   destination. Ce sont les premiers tirages de la graine : genererGalaxie les retrouve.
// - genererGalaxie(graine, profondeur) -> {
//     graine, profondeur, nom, taille, particularite, rayon, rayonScanner,
//     depart: { x, y }, coeur: rayon du cœur,
//     amas: [{ x, y, r }]                          (amas[0] : près du départ)
//     pois: [{ i, type, x, y, graine, nom, amas }] (le nid-mère est toujours pois[0])
//     sorties: [{ i, type, x, y, saut, amas, destination: { graine, profondeur, nom, taille, particularite } }]
//     nuages: [{ x, y, r, a }],
//     bras: { n, sens, angles: [...] } (bras spiraux, pour le décor et la densité d'étoiles) }
// - attenuationBord(g, r) -> 1 dans la galaxie, puis décroît doucement sur la bande de fin
//   (FIN_GALAXIE.bande) jusqu'à 0 au bord : tout le décor y est multiplié (pas de limite tracée).
// - densiteEtoiles(g, x, y) -> densité relative d'étoiles (bras, cœur, bord), de 0 à ~1,6.
// Le centre de la galaxie est en (0, 0) ; son bord est le cercle de rayon `rayon`. Au-delà
// commence la zone morte (rien n'y est placé).
// E2c : galaxies immenses ; les points d'intérêt sont groupés en amas répartis sur tout le
// disque (tirage du « meilleur candidat » sur les centres d'amas, puis dans chaque amas).

import { creerAlea, deriver } from './alea.js';
import { TAILLES, PARTICULARITES, TYPES_POI, GENERATION, SORTIES, NOMS, SCANNER, FIN_GALAXIE } from '../data/galaxies.js';

export function metaGalaxie(graine) {
  const a = creerAlea(deriver(graine, 1));
  const nom = `${a.choisir(NOMS.debuts)}${a.choisir(NOMS.fins)}-${a.entier(NOMS.numero[0], NOMS.numero[1])}`;
  const taille = a.pondere(TAILLES);
  const particularite = a.pondere(PARTICULARITES, 'poidsTirage');
  return { nom, taille, particularite };
}

function pointDansDisque(a, rMax, rMin = 0) {
  const ang = a() * Math.PI * 2;
  const r = Math.sqrt(rMin * rMin + a() * (rMax * rMax - rMin * rMin));
  return { x: Math.cos(ang) * r, y: Math.sin(ang) * r };
}

// Atténuation de bord : douce (lissée aux deux bouts), aucune marche.
export function attenuationBord(g, r) {
  const b = g.rayon * FIN_GALAXIE.bande;
  const t = (g.rayon - r) / b;
  if (t >= 1) return 1;
  if (t <= 0) return 0;
  return t * t * (3 - 2 * t);
}

export function densiteEtoiles(g, x, y) {
  const r = Math.hypot(x, y);
  const f = attenuationBord(g, r);
  if (f <= 0) return 0;
  const u = r / (g.rayon * 0.95);
  const th = Math.atan2(y, x);
  let bras = 0;
  const larg = 0.32 + 0.25 * u;
  for (const a0 of g.bras.angles) {
    let d = th - (a0 + g.bras.sens * u * 4.2);
    d = Math.atan2(Math.sin(d), Math.cos(d));
    bras = Math.max(bras, Math.exp(-(d * d) / (larg * larg)));
  }
  const coeur = Math.exp(-((r / (g.rayon * GENERATION.coeurRayon)) ** 2));
  return f * (0.3 + 0.8 * bras * (1 - 0.4 * u) + 0.5 * coeur);
}

export function genererGalaxie(graine, profondeur = 1) {
  const meta = metaGalaxie(graine);
  const { taille, particularite } = meta;
  const R = taille.rayon;
  const a = creerAlea(deriver(graine, 2));
  const G = GENERATION;
  const bordAmas = R * G.bordAmas;

  // Départ : vers l'extérieur du disque.
  const angDepart = a() * Math.PI * 2;
  const rDepart = R * (G.departRayon[0] + a() * (G.departRayon[1] - G.departRayon[0]));
  const depart = { x: Math.cos(angDepart) * rDepart, y: Math.sin(angDepart) * rDepart };
  const distDepart = (p) => Math.hypot(p.x - depart.x, p.y - depart.y);

  // 1. Amas. Le premier près du départ ; les autres répartis sur tout le disque (parmi
  // G.candidats tirages valables, on garde celui qui est le plus loin des amas déjà placés).
  const amas = [];
  {
    const ang = a() * Math.PI * 2;
    const d = G.amasDepart[0] + a() * (G.amasDepart[1] - G.amasDepart[0]);
    let p = { x: depart.x + Math.cos(ang) * d, y: depart.y + Math.sin(ang) * d };
    if (Math.hypot(p.x, p.y) > bordAmas) p = { x: depart.x - Math.cos(angDepart) * d, y: depart.y - Math.sin(angDepart) * d };
    amas.push({ ...p, r: G.rayonAmas[0] + a() * (G.rayonAmas[1] - G.rayonAmas[0]) });
  }
  // Grille des centres d'amas (recherche du plus proche sans tout parcourir).
  const cel = G.amasEspacement * 2;
  const grille = new Map();
  const cle = (cx, cy) => cx * 100003 + cy;
  const inscrire = (p) => {
    const k = cle(Math.floor(p.x / cel), Math.floor(p.y / cel));
    if (!grille.has(k)) grille.set(k, []);
    grille.get(k).push(p);
  };
  inscrire(amas[0]);
  // Distance au carré du plus proche centre : anneaux de cases de plus en plus larges ;
  // après l'anneau n, tout centre plus lointain est à plus de n cases.
  const plusProche = (p) => {
    const cx = Math.floor(p.x / cel), cy = Math.floor(p.y / cel);
    let m = Infinity;
    for (let n = 0; n < 80; n++) {
      for (let j = cy - n; j <= cy + n; j++) {
        const bord = j === cy - n || j === cy + n;
        for (let i = cx - n; i <= cx + n; i += bord || n === 0 ? 1 : 2 * n) {
          const l = grille.get(cle(i, j));
          if (l) for (const q of l) m = Math.min(m, (p.x - q.x) ** 2 + (p.y - q.y) ** 2);
        }
      }
      if (m <= (n * cel) ** 2) break;
    }
    return m;
  };
  const nbAmas = Math.max(3, Math.round(taille.amas * Math.max(0.6, particularite.nombrePois)));
  for (let k = 1; k < nbAmas; k++) {
    let meilleur = null, dm = -1, trouves = 0;
    for (let e = 0; e < G.essaisPlacement && trouves < G.candidats; e++) {
      const p = pointDansDisque(a, bordAmas);
      if (distDepart(p) < G.amasDepart[0]) continue;
      const d = plusProche(p);
      if (d < G.amasEspacement ** 2) continue;
      trouves++;
      if (d > dm) { dm = d; meilleur = p; }
    }
    if (!meilleur) continue;
    meilleur.r = G.rayonAmas[0] + a() * (G.rayonAmas[1] - G.rayonAmas[0]);
    amas.push(meilleur);
    inscrire(meilleur);
  }

  // Points placés, par amas (l'espacement n'est vérifié qu'entre voisins du même amas).
  const placesAmas = amas.map(() => []);
  const placerDans = (k) => {
    const A = amas[k], places = placesAmas[k];
    let meilleur = null, dm = -1, trouves = 0;
    for (let e = 0; e < G.essaisPlacement && trouves < 6; e++) {
      const o = pointDansDisque(a, A.r);
      const p = { x: A.x + o.x, y: A.y + o.y };
      if (distDepart(p) < G.zoneDepartLibre || Math.hypot(p.x, p.y) > R * (1 - FIN_GALAXIE.bande * 0.4)) continue;
      let m = Infinity;
      for (const q of places) m = Math.min(m, (p.x - q.x) ** 2 + (p.y - q.y) ** 2);
      if (m < G.espacementPois ** 2) continue;
      trouves++;
      if (m > dm) { dm = m; meilleur = p; }
    }
    if (meilleur) places.push(meilleur);
    return meilleur;
  };
  // Un amas loin du départ (on relâche la contrainte si besoin), et pas déjà pris.
  const pris = new Set();
  const amasLoin = (f, rMin = 0) => {
    const l = [];
    for (let k = 1; k < amas.length; k++) if (!pris.has(k) && distDepart(amas[k]) >= R * f && Math.hypot(amas[k].x, amas[k].y) >= rMin) l.push(k);
    return l.length ? l[Math.floor(a() * l.length)] : -1;
  };

  // 2. Nid-mère : un par galaxie, loin du départ.
  const pois = [];
  let kNid = -1;
  for (const f of [G.nidmereDistanceMin, 0.6, 0.3, 0]) { kNid = amasLoin(f); if (kNid >= 0) break; }
  if (kNid < 0) kNid = 0;
  pris.add(kNid);
  const pNid = placerDans(kNid) || { x: amas[kNid].x, y: amas[kNid].y };
  pois.push({ type: 'nidmere', ...pNid, amas: kNid });

  // 3. Sorties : 1 à 3, chacune dans son amas, loin du départ, hors du cœur.
  const nbSorties = a.pondere(SORTIES.nombre).n;
  const typesSortie = Object.entries(SORTIES.types).map(([id, t]) => ({ id, ...t }));
  const sorties = [];
  for (let k = 0; k < nbSorties; k++) {
    let ka = -1;
    for (const f of [SORTIES.distanceDepartMin, 0.45, 0]) { ka = amasLoin(f, R * SORTIES.rayonMin); if (ka >= 0) break; }
    if (ka < 0) continue;
    pris.add(ka);
    const p = placerDans(ka);
    if (!p) continue;
    const t = a.pondere(typesSortie);
    sorties.push({ type: t.id, saut: t.saut, ...p, amas: ka });
  }
  if (!sorties.length) { // jamais de galaxie sans sortie
    const p = { x: -depart.x * 0.8, y: -depart.y * 0.8 };
    sorties.push({ type: 'troudenoir', saut: 1, ...p, amas: -1 });
  }
  sorties.forEach((s, i) => {
    s.i = i;
    const g = deriver(graine, 100, i);
    s.destination = { graine: g, profondeur: profondeur + s.saut, ...metaGalaxie(g) };
  });

  // 4. Autres points d'intérêt, répartis dans les amas (l'amas du départ en a au moins
  // trois, dont une planète et un signal).
  const nb = Math.max(3, Math.round(taille.pois * particularite.nombrePois));
  const table = Object.entries(TYPES_POI)
    .filter(([id]) => id !== 'nidmere')
    .map(([id, t]) => ({ id, poids: t.poids * (particularite.poids[id] ?? 1) }));
  for (let k = 0; k < nb; k++) {
    const type = k === 0 ? 'planete' : k === 1 ? 'signal' : a.pondere(table).id;
    const ka = k < 3 ? 0 : Math.floor(a() * amas.length);
    const exemplaires = particularite.doubler.includes(type) ? 2 : 1;
    for (let c = 0; c < exemplaires; c++) {
      const p = placerDans(ka);
      if (p) pois.push({ type, ...p, amas: ka });
    }
  }
  let lettre = 0;
  pois.forEach((p, i) => {
    p.i = i;
    p.graine = deriver(graine, 200, i);
    p.nom = TYPES_POI[p.type].nom;
    if (p.type === 'planete') p.nom = `${meta.nom} ${String.fromCharCode(98 + (lettre % 25))}${lettre >= 25 ? Math.floor(lettre / 25) + 1 : ''}`, lettre++;
  });

  // 5. Décor : nuages de gaz (le cœur est au centre), bras spiraux.
  const d = creerAlea(deriver(graine, 3));
  const nuages = Array.from({ length: G.nuages }, () => {
    const p = pointDansDisque(d, R * 0.85);
    return { ...p, r: R * (0.12 + d() * 0.22), a: 0.05 + d() * 0.08 };
  });
  const b = creerAlea(deriver(graine, 5));
  const nBras = 2 + Math.floor(b() * 2);
  const sens = b() < 0.5 ? 1 : -1;
  const bras = { n: nBras, sens, angles: Array.from({ length: nBras }, (_, k) => (k / nBras) * Math.PI * 2 + b()) };

  return {
    graine, profondeur, nom: meta.nom, taille, particularite,
    rayon: R,
    rayonScanner: SCANNER.rayon * particularite.scanner,
    depart, coeur: R * G.coeurRayon,
    amas, pois, sorties, nuages, bras,
  };
}
