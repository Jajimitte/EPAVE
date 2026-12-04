// Génération d'une galaxie à partir d'une graine (même graine = même galaxie).
// Module pur : aucune dépendance au DOM (les tests Node l'importent directement).
//
// - metaGalaxie(graine) -> { nom, taille, particularite } : ce que lit le scanner d'une
//   destination. Ce sont les premiers tirages de la graine : genererGalaxie les retrouve.
// - genererGalaxie(graine, profondeur) -> {
//     graine, profondeur, nom, taille, particularite, rayon, rayonScanner,
//     depart: { x, y }, coeur: rayon du cœur,
//     pois: [{ i, type, x, y, graine, nom }]       (le nid-mère est toujours pois[0])
//     sorties: [{ i, type, x, y, saut, destination: { graine, profondeur, nom, taille, particularite } }]
//     nuages: [{ x, y, r, a }] }
// Le centre de la galaxie est en (0, 0) ; la bordure est le cercle de rayon `rayon`.

import { creerAlea, deriver } from './alea.js';
import { TAILLES, PARTICULARITES, TYPES_POI, GENERATION, SORTIES, NOMS, SCANNER } from '../data/galaxies.js';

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

export function genererGalaxie(graine, profondeur = 1) {
  const meta = metaGalaxie(graine);
  const { taille, particularite } = meta;
  const R = taille.rayon;
  const a = creerAlea(deriver(graine, 2));
  const G = GENERATION;
  const utile = R - G.margeBordure;

  // Départ : vers l'extérieur du disque.
  const angDepart = a() * Math.PI * 2;
  const rDepart = R * (G.departRayon[0] + a() * (G.departRayon[1] - G.departRayon[0]));
  const depart = { x: Math.cos(angDepart) * rDepart, y: Math.sin(angDepart) * rDepart };

  const places = [];
  const libre = (p, espacement = G.espacementPois) =>
    Math.hypot(p.x - depart.x, p.y - depart.y) >= G.zoneDepartLibre &&
    places.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= espacement);
  // Essaie de placer un point qui respecte la condition ; null si impossible.
  const placer = (condition = () => true, rMin = 0) => {
    for (let k = 0; k < G.essaisPlacement; k++) {
      const p = pointDansDisque(a, utile, rMin);
      if (libre(p) && condition(p)) { places.push(p); return p; }
    }
    return null;
  };
  const loinDuDepart = (f) => (p) => Math.hypot(p.x - depart.x, p.y - depart.y) >= R * f;

  // 1. Nid-mère : un par galaxie, loin du départ (on relâche la contrainte si besoin).
  const pois = [];
  let pNid = null;
  for (const f of [G.nidmereDistanceMin, 0.6, 0.3, 0]) { pNid = placer(loinDuDepart(f)); if (pNid) break; }
  pois.push({ type: 'nidmere', ...pNid });

  // 2. Sorties : 1 à 3, loin du départ, hors du cœur.
  const nbSorties = a.pondere(SORTIES.nombre).n;
  const typesSortie = Object.entries(SORTIES.types).map(([id, t]) => ({ id, ...t }));
  const sorties = [];
  for (let k = 0; k < nbSorties; k++) {
    let p = null;
    for (const f of [SORTIES.distanceDepartMin, 0.45, 0]) { p = placer(loinDuDepart(f), R * SORTIES.rayonMin); if (p) break; }
    if (!p) continue;
    const t = a.pondere(typesSortie);
    sorties.push({ type: t.id, saut: t.saut, ...p });
  }
  if (!sorties.length) { // jamais de galaxie sans sortie
    const p = { x: -depart.x * 0.8, y: -depart.y * 0.8 };
    places.push(p);
    sorties.push({ type: 'troudenoir', saut: 1, ...p });
  }
  sorties.forEach((s, i) => {
    s.i = i;
    const g = deriver(graine, 100, i);
    s.destination = { graine: g, profondeur: profondeur + s.saut, ...metaGalaxie(g) };
  });

  // 3. Autres points d'intérêt. Au moins une planète et un signal.
  const nb = Math.max(3, Math.round(taille.pois * particularite.nombrePois));
  const table = Object.entries(TYPES_POI)
    .filter(([id]) => id !== 'nidmere')
    .map(([id, t]) => ({ id, poids: t.poids * (particularite.poids[id] ?? 1) }));
  for (let k = 0; k < nb; k++) {
    const type = k === 0 ? 'planete' : k === 1 ? 'signal' : a.pondere(table).id;
    const exemplaires = particularite.doubler.includes(type) ? 2 : 1;
    for (let c = 0; c < exemplaires; c++) {
      const p = placer();
      if (p) pois.push({ type, ...p });
    }
  }
  let lettre = 0;
  pois.forEach((p, i) => {
    p.i = i;
    p.graine = deriver(graine, 200, i);
    p.nom = TYPES_POI[p.type].nom;
    if (p.type === 'planete') p.nom = `${meta.nom} ${String.fromCharCode(98 + (lettre++ % 25))}`;
  });

  // 4. Décor : nuages de gaz (le cœur est au centre).
  const d = creerAlea(deriver(graine, 3));
  const nuages = Array.from({ length: G.nuages }, () => {
    const p = pointDansDisque(d, R * 0.95);
    return { ...p, r: R * (0.18 + d() * 0.3), a: 0.05 + d() * 0.08 };
  });

  return {
    graine, profondeur, nom: meta.nom, taille, particularite,
    rayon: R,
    rayonScanner: SCANNER.rayon * particularite.scanner,
    depart, coeur: R * G.coeurRayon,
    pois, sorties, nuages,
  };
}
