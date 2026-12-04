// Écran d'expédition (étape E2) : explorer une galaxie.
//
// L'expédition en cours vit dans partie.etat.expedition (voir sauvegarde.js) ; ce module
// régénère la galaxie depuis sa graine, puis tient en mémoire ce qui change à chaque image
// (position, vitesse, brouillard) et le recopie dans l'état juste avant chaque écriture
// (partie.avantEcriture). Les événements notables (sondage, choix, visite) passent par
// partie.modifier, donc sont sauvegardés tout de suite.
//
// - nouvelleExpedition(graine, profondeur) -> état d'expédition neuf, vaisseau au départ.
// - creerExpedition({ terminer }) -> écran { element, entrer, sortir, ... }.
//   terminer(bilan) est appelé après confirmation de « Rentrer au Phare », une fois la
//   cargaison déchargée dans les réserves du Phare et l'expédition effacée.
//
// Déplacement : les deux modes en même temps, via entree.js. Toucher/cliquer un point :
// le vaisseau y va seul (repère de destination) ; toucher un point d'intérêt ou une sortie :
// il va s'y amarrer puis ouvre son panneau. Clavier et joystick : pilotage direct, qui
// annule la destination. Le vaisseau accélère et freine en douceur ; la bordure l'arrête.
// Scanner : lève le brouillard dans son rayon ; un point est d'abord un « ? » (détecté au
// bord du scanner), puis identifié plus près. Temps, contamination : comptés seulement
// quand l'écran est visible et qu'aucun panneau n'est ouvert.

import { el, svg, nombre, duree } from './outils.js';
import { ecrans } from './ecrans.js';
import { entree } from './entree.js';
import { horloge } from './horloge.js';
import { fond } from './fond.js';
import { partie } from './sauvegarde.js';
import { ICONES } from './icones.js';
import { genererGalaxie } from './galaxie.js';
import { Brouillard } from './brouillard.js';
import { creerRendu } from './rendu.js';
import { ouvrirPanneauPoi, ouvrirPanneauSortie } from './panneaux.js';
import { RESSOURCES } from '../data/ressources.js';
import { TEXTES } from '../data/textes.js';
import { SAUVEGARDE } from '../data/regles.js';
import { VAISSEAU, SCANNER, CAMERA, CONTAMINATION, TYPES_POI, SORTIES } from '../data/galaxies.js';

const T = TEXTES.expedition;
const RES_CARGO = ['ferraille', 'echantillons', 'donnees', 'carburant'];

export function nouvelleExpedition(graine, profondeur = 1) {
  const g = genererGalaxie(graine, profondeur);
  const cargaison = {};
  for (const r of RESSOURCES) cargaison[r.id] = 0;
  return {
    graine, profondeur,
    x: g.depart.x, y: g.depart.y, angle: Math.atan2(-g.depart.y, -g.depart.x),
    brouillard: '', pois: '', sorties: '',
    cargaison, contamination: 0, dureeMs: 0, commenceLe: horloge.maintenant(),
  };
}

function niveauContamination(c) {
  let n = CONTAMINATION.seuils[0];
  for (const s of CONTAMINATION.seuils) if (c >= s.de) n = s;
  return n;
}

const fenetreOuverte = () => Boolean(document.querySelector('dialog[open]'));

export function creerExpedition({ terminer }) {
  // --- Interface --------------------------------------------------------------------
  const fondCanvas = el('canvas', { class: 'exp-fond', 'aria-hidden': 'true' });
  const canvas = el('canvas', { class: 'exp-canvas' });
  const carte = el('div', {
    class: 'exp-carte', tabindex: '0', 'data-focus-initial': '', role: 'application',
    'aria-label': T.aideCarte, 'aria-roledescription': 'carte',
  }, fondCanvas, canvas);

  const nomGalaxie = el('span', { class: 'exp-nom' });
  const metaGalaxie = el('span', { class: 'exp-meta' });
  const bGalaxie = el('button', { class: 'exp-galaxie', type: 'button', onclick: () => ouvrirInfosGalaxie() }, nomGalaxie, metaGalaxie);

  const valContamination = el('span', { class: 'exp-jauge-valeur' });
  const niveau = el('span', { class: 'exp-jauge-niveau' });
  const rempli = el('span', { class: 'exp-jauge-rempli' });
  const jauge = el('div', {
    class: 'exp-contamination', role: 'meter', 'aria-label': T.contamination,
    'aria-valuemin': '0', 'aria-valuemax': String(CONTAMINATION.max),
  },
  el('div', { class: 'exp-jauge-tete' }, el('span', { class: 'exp-jauge-nom' }, T.contamination), niveau, valContamination),
  el('div', { class: 'exp-jauge-piste', 'aria-hidden': 'true' }, rempli));

  const bRentrer = el('button', { class: 'bouton bouton-rentrer', type: 'button', onclick: () => demanderRetour() },
    svg(ICONES.retour, 'viewBox="0 0 24 24" class="icone"'), el('span', { class: 'bouton-rentrer-texte' }, T.rentrer));

  const valeursCargo = {};
  const cargo = el('button', { class: 'exp-cargaison', type: 'button', 'aria-label': T.cargaison, onclick: () => ouvrirCargaison() },
    el('span', { class: 'exp-cargaison-nom' }, T.cargaison),
    el('span', { class: 'exp-cargaison-liste' }, RES_CARGO.map((id) => {
      valeursCargo[id] = el('span', { class: 'exp-cargo-valeur' }, '0');
      return el('span', { class: `exp-cargo ressource-${id}`, 'data-id': id, title: RESSOURCES.find((r) => r.id === id).nom },
        svg(ICONES[id], 'viewBox="0 0 24 24" class="icone"'), valeursCargo[id]);
    })));

  const libelleAction = el('span', {});
  const bAction = el('button', { class: 'bouton bouton-principal exp-action', type: 'button', hidden: true, onclick: () => examinerProche() },
    libelleAction);

  // Interface en une grille posée sur la carte (placement des zones : css/ecrans.css).
  const hud = el('div', { class: 'exp-hud' }, bGalaxie, jauge, bAction, cargo, bRentrer);
  const element = el('section', { id: 'ecran-expedition', class: 'ecran', 'aria-label': T.titre }, carte, hud);

  const rendu = creerRendu(canvas, fondCanvas);

  // --- État en mémoire --------------------------------------------------------------
  let ex = null;          // partie.etat.expedition
  let g = null;           // galaxie générée
  let brouillard = null;
  let etatsPois = null;   // Uint8Array : 0 inconnu, 1 détecté, 2 identifié, 3 visité
  let etatsSorties = null;
  const v = { x: 0, y: 0, vx: 0, vy: 0, angle: 0, poussee: 0 };
  const cam = { x: 0, y: 0 };
  let cible = null;       // { x, y, objet: { genre: 'poi'|'sortie', ref } | null }
  let trainee = [];
  let tTrainee = 0;
  let dernierScan = null;
  let tSauvegarde = 0;
  let aSauver = false;
  let proche = null;      // objet à portée d'examen
  const sortiesProches = new Set(); // sorties dont le panneau s'est déjà ouvert à cette approche
  let tAnim = 0;
  let stop = null, joystick = null, retirerDesignation = null, retirerAvant = null;
  let retirerValider = null, retirerRetour = null;
  let afficheContamination = -1;
  let decalage = 0;
  let scenePois = [], sceneSorties = [];
  // Résolution adaptative : moyenne du temps par image sur des fenêtres de 120 images,
  // pendant les 10 premières secondes ; trop lente (moins de 52 i/s) : moins de pixels.
  let lentes = 0, mesurees = 0;

  function synchroniser(etat) {
    if (!etat.expedition || etat.expedition !== ex || !g) return;
    ex.x = Math.round(v.x * 10) / 10;
    ex.y = Math.round(v.y * 10) / 10;
    ex.angle = Math.round(v.angle * 1000) / 1000;
    ex.brouillard = brouillard.encoder();
    ex.pois = Array.from(etatsPois).join('');
    ex.sorties = Array.from(etatsSorties).join('');
  }

  function charger() {
    ex = partie.etat.expedition;
    g = genererGalaxie(ex.graine, ex.profondeur);
    brouillard = new Brouillard(g.rayon);
    if (ex.brouillard) brouillard.decoder(ex.brouillard);
    etatsPois = new Uint8Array(g.pois.length);
    if (ex.pois.length === g.pois.length) for (let i = 0; i < g.pois.length; i++) etatsPois[i] = Number(ex.pois[i]);
    etatsSorties = new Uint8Array(g.sorties.length);
    if (ex.sorties.length === g.sorties.length) for (let i = 0; i < g.sorties.length; i++) etatsSorties[i] = Math.min(2, Number(ex.sorties[i]));
    // Position : remise au départ si la sauvegarde est incohérente.
    const d = Math.hypot(ex.x, ex.y);
    if (!Number.isFinite(d) || d > g.rayon - 20) { v.x = g.depart.x; v.y = g.depart.y; } else { v.x = ex.x; v.y = ex.y; }
    v.vx = 0; v.vy = 0; v.angle = ex.angle; v.poussee = 0;
    cam.x = v.x; cam.y = v.y;
    cible = null; trainee = []; dernierScan = null; proche = null; bAction.hidden = true;
    sortiesProches.clear();
    lentes = 0; mesurees = 0;
    // Reprise à côté d'une sortie : son panneau ne se rouvre pas tout seul.
    for (const s of g.sorties) if (Math.hypot(s.x - v.x, s.y - v.y) < VAISSEAU.porteeSortie * 1.6) sortiesProches.add(s.i);
    scenePois = g.pois.map((p) => ({ p, etat: 0, visite: false }));
    sceneSorties = g.sorties.map((s) => ({ s, etat: 0 }));
    rendu.galaxie(g, brouillard);
    nomGalaxie.textContent = g.nom;
    metaGalaxie.textContent = `${T.profondeur} ${g.profondeur} · ${g.taille.nom} · ${g.particularite.nom}`;
    bGalaxie.setAttribute('aria-label', `${g.nom}, ${metaGalaxie.textContent}. ${T.infosGalaxie}`);
    afficheContamination = -1;
    rafraichirCargaison();
    scanner(true);
  }

  // --- Cargaison et contamination ---------------------------------------------------
  function rafraichirCargaison() {
    for (const id of RES_CARGO) {
      const n = ex.cargaison[id] || 0;
      valeursCargo[id].textContent = nombre(n);
      valeursCargo[id].parentElement.classList.toggle('vide', !n);
      valeursCargo[id].parentElement.hidden = id === 'carburant' && !n;
    }
    const contenu = RES_CARGO.filter((id) => ex.cargaison[id])
      .map((id) => `${ex.cargaison[id]} ${RESSOURCES.find((r) => r.id === id).nom.toLowerCase()}`).join(', ');
    cargo.setAttribute('aria-label', `${T.cargaison} : ${contenu || T.cargaisonVide}`);
  }

  function rafraichirContamination() {
    const c = Math.floor(ex.contamination);
    if (c === afficheContamination) return;
    afficheContamination = c;
    const n = niveauContamination(c);
    valContamination.textContent = `${c} %`;
    niveau.textContent = n.nom;
    rempli.style.transform = `scaleX(${c / CONTAMINATION.max})`;
    jauge.dataset.niveau = CONTAMINATION.seuils.indexOf(n);
    jauge.setAttribute('aria-valuenow', String(c));
    jauge.setAttribute('aria-valuetext', `${c} %, ${n.nom.toLowerCase()}`);
  }

  // API donnée aux panneaux : tout ce qui change l'expédition passe par ici.
  const api = {
    get galaxie() { return g; },
    get contamination() { return ex.contamination; },
    etatPoi: (i) => etatsPois[i],
    marquerVisite(p) {
      if (etatsPois[p.i] === 3) return;
      etatsPois[p.i] = 3;
      partie.modifier(() => synchroniser(partie.etat));
    },
    // Ajoute (ou retire, si négatif) des ressources ; renvoie ce qui a vraiment changé.
    ajouterCargaison(res = {}) {
      const fait = {};
      partie.modifier(() => {
        for (const [id, q] of Object.entries(res)) {
          const avant = ex.cargaison[id] || 0;
          ex.cargaison[id] = Math.max(0, avant + Math.round(q));
          if (ex.cargaison[id] !== avant) fait[id] = ex.cargaison[id] - avant;
        }
      });
      rafraichirCargaison();
      for (const id of Object.keys(fait)) {
        const n = valeursCargo[id]?.parentElement;
        if (!n) continue;
        n.classList.remove('gain', 'perte');
        void n.offsetWidth; // relance l'animation
        n.classList.add(fait[id] > 0 ? 'gain' : 'perte');
      }
      return fait;
    },
    changerContamination(n) {
      partie.modifier(() => { ex.contamination = Math.min(CONTAMINATION.max, Math.max(0, ex.contamination + n)); });
      rafraichirContamination();
    },
    // Localise le point d'intérêt non identifié le plus proche de (x, y) ; le renvoie, ou null.
    reveler(x, y) {
      let meilleur = null, dm = Infinity;
      for (const p of g.pois) {
        if (etatsPois[p.i] >= 2) continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < dm) { dm = d; meilleur = p; }
      }
      if (!meilleur) return null;
      etatsPois[meilleur.i] = 2;
      brouillard.reveler(meilleur.x, meilleur.y, g.rayonScanner * 0.6);
      partie.modifier(() => synchroniser(partie.etat));
      return meilleur;
    },
  };

  // --- Scanner ----------------------------------------------------------------------
  function scanner(force = false) {
    if (!force && dernierScan && Math.hypot(v.x - dernierScan.x, v.y - dernierScan.y) < 6) return;
    dernierScan = { x: v.x, y: v.y };
    const R = g.rayonScanner;
    if (brouillard.reveler(v.x, v.y, R)) aSauver = true;
    const ident = R * SCANNER.identification;
    const examiner = (liste, etats) => {
      for (const o of liste) {
        if (etats[o.i] >= 2) continue;
        const d = Math.hypot(o.x - v.x, o.y - v.y);
        const n = d <= ident ? 2 : d <= R ? 1 : 0;
        if (n > etats[o.i]) { etats[o.i] = n; aSauver = true; }
      }
    };
    examiner(g.pois, etatsPois);
    examiner(g.sorties, etatsSorties);
  }

  // --- Déplacement ------------------------------------------------------------------
  function designer(p) {
    if (fenetreOuverte() || !g) return;
    // Un point d'intérêt ou une sortie sous le doigt (rayon de 30 px) ?
    let meilleur = null, dm = 30;
    const tester = (genre, ref, etat) => {
      if (!etat) return;
      const e = rendu.versEcran(ref.x, ref.y);
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < dm) { dm = d; meilleur = { genre, ref }; }
    };
    for (const s of g.sorties) tester('sortie', s, etatsSorties[s.i]);
    for (const q of g.pois) tester('poi', q, etatsPois[q.i]);
    if (meilleur) { cible = { x: meilleur.ref.x, y: meilleur.ref.y, objet: meilleur }; return; }
    const m = rendu.versMonde(p.x, p.y);
    const d = Math.hypot(m.x, m.y), lim = g.rayon - 24;
    if (d > lim) { m.x *= lim / d; m.y *= lim / d; }
    cible = { x: m.x, y: m.y, objet: null };
  }

  function bouger(dt) {
    const V = VAISSEAU;
    const entreeV = entree.vecteur();
    let vx = 0, vy = 0; // vitesse voulue
    if (entreeV.x || entreeV.y) {
      cible = null;
      vx = entreeV.x * V.vitesseMax; vy = entreeV.y * V.vitesseMax;
    } else if (cible) {
      const dx = cible.x - v.x, dy = cible.y - v.y;
      const d = Math.hypot(dx, dy);
      const reste = d - (cible.objet ? V.distanceAmarrage : 0);
      if (reste < 4) {
        const objet = cible.objet;
        cible = null;
        if (objet) ouvrir(objet);
      } else {
        // Arrivée en douceur : vitesse limitée pour pouvoir freiner à temps.
        const vit = Math.min(V.vitesseMax, Math.sqrt(2 * V.freinage * 0.8 * reste));
        vx = (dx / d) * vit; vy = (dy / d) * vit;
      }
    }
    const dvx = vx - v.vx, dvy = vy - v.vy;
    const dv = Math.hypot(dvx, dvy);
    // Accélérer dans le sens de la marche : douceur ; freiner ou changer de cap : plus vif.
    const vVoulue = Math.hypot(vx, vy), vActuelle = Math.hypot(v.vx, v.vy);
    const accelere = vVoulue > vActuelle - 1;
    const aligne = vActuelle < 20 || (vx * v.vx + vy * v.vy) > 0.8 * vVoulue * vActuelle;
    const maxDv = (accelere && aligne ? V.acceleration : V.freinage) * dt;
    if (dv > maxDv) { v.vx += (dvx / dv) * maxDv; v.vy += (dvy / dv) * maxDv; } else { v.vx = vx; v.vy = vy; }
    v.x += v.vx * dt;
    v.y += v.vy * dt;
    // Bordure : on glisse le long, sans la franchir.
    const d = Math.hypot(v.x, v.y), lim = g.rayon - 20;
    if (d > lim) {
      const nx = v.x / d, ny = v.y / d;
      v.x = nx * lim; v.y = ny * lim;
      const radial = v.vx * nx + v.vy * ny;
      if (radial > 0) { v.vx -= radial * nx; v.vy -= radial * ny; }
      if (cible && !cible.objet && Math.hypot(cible.x - v.x, cible.y - v.y) < 30) cible = null;
    }
    const vit = Math.hypot(v.vx, v.vy);
    if (vit > 8) {
      let diff = Math.atan2(v.vy, v.vx) - v.angle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      v.angle += diff * Math.min(1, dt * V.virage);
    }
    const voulu = Math.hypot(vx, vy) / V.vitesseMax;
    v.poussee += ((accelere ? voulu : voulu * 0.3) - v.poussee) * Math.min(1, dt * 8);
    // Traînée : un point toutes les 40 ms ; elle se résorbe à l'arrêt.
    tTrainee += dt;
    if (tTrainee >= 0.04) {
      tTrainee = 0;
      if (vit > 15) trainee.push({ x: v.x - Math.cos(v.angle) * 12, y: v.y - Math.sin(v.angle) * 12 });
      if (trainee.length > 26 || (vit <= 15 && trainee.length)) trainee.shift();
    }
  }

  // Le vaisseau est centré dans la zone libre entre les deux bandeaux (mesurée au
  // redimensionnement seulement, pas à chaque image).
  function mesurerDecalage() {
    const rc = carte.getBoundingClientRect();
    let haut = 0, bas = rc.height;
    for (const n of [bGalaxie, jauge, bRentrer, cargo]) {
      const r = n.getBoundingClientRect();
      if (!r.height) continue;
      if (r.top + r.height / 2 < rc.top + rc.height / 2) haut = Math.max(haut, r.bottom - rc.top);
      else bas = Math.min(bas, r.top - rc.top);
    }
    decalage = bas > haut + 80 ? (haut + bas) / 2 - rc.height / 2 : 0;
  }

  function zoom() {
    return Math.min(CAMERA.zoomMax, Math.max(CAMERA.zoomMin, Math.min(rendu.largeur, rendu.hauteur) / CAMERA.reference));
  }

  function suivreCamera(dt) {
    const z = zoom();
    const tx = v.x + v.vx * CAMERA.anticipation;
    const ty = v.y + v.vy * CAMERA.anticipation - decalage / z;
    const k = 1 - Math.exp(-CAMERA.suivi * dt);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  }

  // --- Proximité : bouton « Examiner », panneau automatique des sorties ----------------
  function majProximite() {
    let meilleur = null, dm = VAISSEAU.porteeExamen;
    for (const p of g.pois) {
      if (etatsPois[p.i] < 2) continue;
      const d = Math.hypot(p.x - v.x, p.y - v.y);
      if (d < dm) { dm = d; meilleur = { genre: 'poi', ref: p }; }
    }
    for (const s of g.sorties) {
      if (etatsSorties[s.i] < 2) continue;
      const d = Math.hypot(s.x - v.x, s.y - v.y);
      if (d < VAISSEAU.porteeSortie) {
        if (!sortiesProches.has(s.i) && !(cible && cible.objet)) {
          sortiesProches.add(s.i);
          cible = null;
          ouvrir({ genre: 'sortie', ref: s });
          return;
        }
        if (d < VAISSEAU.porteeSortie && (!meilleur || d < dm)) { dm = d; meilleur = { genre: 'sortie', ref: s }; }
      } else if (d > VAISSEAU.porteeSortie * 1.6) sortiesProches.delete(s.i);
    }
    const cle = meilleur ? `${meilleur.genre}${meilleur.ref.i}` : '';
    const ancienne = proche ? `${proche.genre}${proche.ref.i}` : '';
    proche = meilleur;
    if (cle === ancienne) return;
    bAction.hidden = !proche;
    if (proche) libelleAction.textContent = `${T.examiner} : ${proche.genre === 'poi' ? nomPoi(proche.ref) : SORTIES.types[proche.ref.type].nom}`;
  }

  function nomPoi(p) {
    return p.type === 'planete' ? p.nom : TYPES_POI[p.type].nom;
  }

  function examinerProche() {
    if (proche && !fenetreOuverte()) { cible = null; ouvrir(proche); }
  }

  function ouvrir(objet) {
    if (fenetreOuverte()) return;
    v.vx = 0; v.vy = 0;
    if (objet.genre === 'poi') {
      if (etatsPois[objet.ref.i] < 2) { etatsPois[objet.ref.i] = 2; aSauver = true; }
      ouvrirPanneauPoi(objet.ref, api);
    } else {
      etatsSorties[objet.ref.i] = 2;
      sortiesProches.add(objet.ref.i);
      ouvrirPanneauSortie(objet.ref, api);
    }
  }

  // --- Fenêtres de l'écran ----------------------------------------------------------
  function ouvrirInfosGalaxie() {
    const vus = Array.from(etatsPois).filter((x) => x >= 2).length;
    const visites = Array.from(etatsPois).filter((x) => x === 3).length;
    const sortiesVues = Array.from(etatsSorties).filter((x) => x >= 2).length;
    const ligne = (a, b) => el('li', {}, el('span', { class: 'texte-secondaire' }, a), el('strong', {}, b));
    ecrans.fenetre({
      titre: g.nom,
      contenu: el('div', { class: 'fiche-galaxie' },
        el('ul', { class: 'liste-faits' },
          ligne(T.profondeur, String(g.profondeur)),
          ligne(T.taille, g.taille.nom),
          ligne(T.particularite, g.particularite.nom),
          ligne(T.pointsIdentifies, `${vus} (${visites} ${visites > 1 ? T.visites : T.visite})`),
          ligne(T.sortiesTrouvees, String(sortiesVues)),
          ligne(T.tempsPasse, duree(ex.dureeMs))),
        el('div', { class: 'encart' }, el('p', {}, el('strong', {}, `${g.particularite.nom} : `), g.particularite.resume)),
        el('p', { class: 'texte-secondaire' }, T.aideCommandes)),
      actions: [{ texte: TEXTES.phare.fermer, principal: true }],
    });
  }

  function ouvrirCargaison() {
    const contenu = el('div', { class: 'fiche-galaxie' },
      el('ul', { class: 'liste-stock' }, RES_CARGO.map((id) => {
        const r = RESSOURCES.find((x) => x.id === id);
        return el('li', {},
          el('span', { class: `stock-icone ressource-${id}` }, svg(ICONES[id], 'viewBox="0 0 24 24" class="icone"')),
          el('span', { class: 'stock-texte' }, el('strong', {}, r.nom)),
          el('span', { class: 'stock-valeur' }, nombre(ex.cargaison[id] || 0)));
      })),
      el('p', { class: 'texte-secondaire' }, T.cargaisonAide));
    ecrans.fenetre({ titre: T.cargaison, contenu, actions: [{ texte: TEXTES.phare.fermer, principal: true }] });
  }

  function demanderRetour() {
    if (fenetreOuverte() || !ex) return;
    ecrans.fenetre({
      titre: T.retourTitre,
      contenu: el('p', {}, T.retourTexte),
      actions: [
        { texte: T.rester },
        { texte: T.rentrer, principal: true, action: (fermer) => { fermer(); rentrer(); } },
      ],
    });
  }

  function rentrer() {
    if (!partie.etat?.expedition || partie.etat.expedition !== ex) return;
    const visites = {};
    g.pois.forEach((p) => { if (etatsPois[p.i] === 3) visites[p.type] = (visites[p.type] || 0) + 1; });
    const bilan = {
      nom: g.nom, profondeur: g.profondeur, dureeMs: ex.dureeMs,
      contamination: Math.floor(ex.contamination),
      cargaison: { ...ex.cargaison },
      visites,
      nbVisites: Object.values(visites).reduce((a, b) => a + b, 0),
    };
    partie.modifier((e) => {
      for (const [id, q] of Object.entries(bilan.cargaison)) if (id in e.ressources) e.ressources[id] += q;
      e.expedition = null; // la contamination retombe à 0 avec elle
    });
    partie.sauverMaintenant();
    terminer(bilan);
  }

  // --- Boucle -----------------------------------------------------------------------
  function image(dt) {
    if (!ex || partie.etat?.expedition !== ex) return;
    if (dt > 0 && mesurees < 600 && !document.hidden) {
      mesurees++;
      lentes += dt;
      if (mesurees % 120 === 0) {
        if (lentes / 120 > 1 / 52) rendu.reduireDensite();
        lentes = 0;
      }
    }
    if (rendu.dimensionner()) mesurerDecalage();
    if (!fenetreOuverte() && !document.hidden) {
      bouger(dt);
      scanner();
      majProximite();
      ex.dureeMs += dt * 1000;
      ex.contamination = Math.min(CONTAMINATION.max, ex.contamination + (CONTAMINATION.parMinute / 60) * dt);
      rafraichirContamination();
    }
    tAnim += dt;
    suivreCamera(dt);
    // Sauvegarde régulière de la position et du brouillard (l'écriture recopie l'état).
    tSauvegarde += dt * 1000;
    if (tSauvegarde >= SAUVEGARDE.intervalleExpeditionMs) {
      tSauvegarde = 0;
      if (aSauver || Math.hypot(v.x - ex.x, v.y - ex.y) > 1) { aSauver = false; partie.programmer(); }
    }
    for (const o of scenePois) { const e = etatsPois[o.p.i]; o.etat = Math.min(2, e); o.visite = e === 3; }
    for (const o of sceneSorties) o.etat = etatsSorties[o.s.i];
    rendu.dessiner({
      cam, zoom: zoom(), t: tAnim, vaisseau: v, trainee, rayonScanner: g.rayonScanner,
      cible: cible && !cible.objet ? cible : null,
      survol: cible?.objet ? cible.objet.ref : proche ? proche.ref : null,
      pois: scenePois, sorties: sceneSorties,
    });
  }

  return {
    element,
    // Pour les essais automatiques.
    get etat() {
      if (!g || !ex) return null;
      return {
        x: v.x, y: v.y, vx: v.vx, vy: v.vy, angle: v.angle,
        cible: cible ? { x: cible.x, y: cible.y, objet: cible.objet ? `${cible.objet.genre}${cible.objet.ref.i}` : null } : null,
        graine: g.graine, profondeur: g.profondeur, nom: g.nom, taille: g.taille.id, particularite: g.particularite.id, rayon: g.rayon,
        rayonScanner: g.rayonScanner, zoom: rendu.zoom, densite: rendu.densite,
        pois: g.pois.map((p) => ({ i: p.i, type: p.type, x: p.x, y: p.y, etat: etatsPois[p.i] })),
        sorties: g.sorties.map((s) => ({ i: s.i, type: s.type, x: s.x, y: s.y, etat: etatsSorties[s.i], destination: s.destination })),
        casesVues: brouillard.vues,
        contamination: ex.contamination, cargaison: { ...ex.cargaison }, proche: proche ? `${proche.genre}${proche.ref.i}` : null,
      };
    },
    versEcran: (x, y) => {
      const e = rendu.versEcran(x, y);
      const r = carte.getBoundingClientRect();
      return { x: e.x + r.left, y: e.y + r.top };
    },
    // Essais de fluidité : calcule et dessine une image (sans faire avancer le temps).
    mesurerImage() { image(0); },
    // Essais et captures : lève tout le brouillard.
    revelerTout() { brouillard.reveler(0, 0, g.rayon * 1.5); },
    // Essais : place le vaisseau directement (sans passer par le pilotage).
    teleporter(x, y) { v.x = x; v.y = y; v.vx = 0; v.vy = 0; cam.x = x; cam.y = y - decalage / zoom(); cible = null; scanner(true); },

    entrer() {
      if (!partie.etat?.expedition) { ecrans.afficher('phare'); return; }
      fond.mode('expedition');
      charger();
      rafraichirContamination();
      joystick = entree.creerJoystick(carte);
      retirerDesignation = entree.surDesignation(carte, designer);
      retirerAvant = partie.avantEcriture(synchroniser);
      retirerValider = entree.surAction('valider', (e) => {
        if (document.activeElement === carte || document.activeElement === document.body) { e.preventDefault(); examinerProche(); }
      });
      // Ouverte après l'appui : sinon la même touche Échap refermerait aussitôt la fenêtre.
      retirerRetour = entree.surAction('retour', (e) => { e.preventDefault(); setTimeout(demanderRetour, 0); });
      tSauvegarde = 0;
      rendu.dimensionner();
      mesurerDecalage();
      cam.y = v.y - decalage / zoom();
      stop = horloge.chaqueImage((dt) => image(dt));
    },
    sortir() {
      stop?.(); stop = null;
      joystick?.detruire(); joystick = null;
      retirerDesignation?.(); retirerDesignation = null;
      retirerValider?.(); retirerRetour?.();
      if (ex && partie.etat?.expedition === ex) partie.sauverMaintenant();
      retirerAvant?.(); retirerAvant = null;
      ex = null;
    },
  };
}
