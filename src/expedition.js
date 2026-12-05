// Écran d'expédition (étapes E2, E2b et E2c) : explorer une galaxie.
//
// L'expédition en cours vit dans partie.etat.expedition (voir sauvegarde.js) ; ce module
// régénère la galaxie depuis sa graine, puis tient en mémoire ce qui change à chaque image
// (position, vitesse, brouillard) et le recopie dans l'état juste avant chaque écriture
// (partie.avantEcriture). Les événements notables (sondage, choix, visite) passent par
// partie.modifier, donc sont sauvegardés tout de suite.
//
// - nouvelleExpedition(graine, profondeur) -> état d'expédition neuf, vaisseau au départ,
//   soute de carburant pleine (capaciteSoute()).
// - creerExpedition({ terminer }) -> écran { element, entrer, sortir, ... }.
//   terminer(bilan) est appelé après confirmation de « Rentrer au Phare », une fois la
//   cargaison déchargée dans les réserves du Phare et l'expédition effacée (la soute n'est
//   pas gardée : elle sera pleine au prochain départ).
//
// Déplacement : les deux modes en même temps, via entree.js. Toucher/cliquer un point :
// le vaisseau y va seul (repère de destination) ; toucher un point d'intérêt ou une sortie :
// il va s'y amarrer puis ouvre son panneau. Clavier et joystick : pilotage direct, qui
// annule la destination. Le vaisseau accélère et freine en douceur. Croisière : en tenant
// le même cap, la vitesse monte doucement (VAISSEAU.croisiere) et retombe en approche.
// Pas de bordure : au-delà du disque commence la zone morte (vide ; annoncée à l'entrée et
// à la sortie ; un repère au bord de l'écran montre la galaxie et sa distance).
// Scanner : lève le brouillard dans son rayon ; un point est d'abord un « ? » (détecté au
// bord du scanner), puis identifié plus près. Radar (module du vaisseau, niveau donné par
// vaisseau.js) : à chaque balayage, une onde part du vaisseau ; les trois choses non
// détectées les plus proches dans sa portée ont un repère au bord de l'écran (direction,
// distance, « inconnu »), qu'on touche pour y aller. Rien dans la zone morte.
// Zoom : molette, pincement, boutons + et -, touches ; champ visible mémorisé (réglages).
// Distorsion (E2c, distorsion.js) : bouton à l'écran et touche (Maj par défaut). Charge,
// puis très grande vitesse ; on tourne doucement, on ne freine pas net. Elle s'arrête quand
// on rappuie, quand un point encore inconnu passe à moins de DISTORSION.coupure (message
// « Distorsion coupée : signal proche »), à l'arrivée d'une destination (sortie anticipée,
// puis approche normale) et en sortant de la galaxie (on peut la relancer dans la zone
// morte). Toucher un point lointain ou un repère (au-delà de DISTORSION.seuilAuto) la lance
// d'elle-même. Le scanner balaie tout le segment parcouru entre deux images (aucun trou
// dans le brouillard) ; le radar balaie plus souvent. La caméra suit sans retard.
// Temps, contamination : comptés seulement quand l'écran est visible et qu'aucun panneau
// n'est ouvert (zone morte comprise).

import { el, svg, nombre, duree } from './outils.js';
import { QUALITES, MINICARTE } from '../data/rendu3d.js';
import { ecrans } from './ecrans.js';
import { entree } from './entree.js';
import { horloge } from './horloge.js';
import { fond } from './fond.js';
import { partie } from './sauvegarde.js';
import { reglages } from './reglages.js';
import { ICONES } from './icones.js';
import { genererGalaxie } from './galaxie.js';
import { Brouillard } from './brouillard.js';
import { creerConsole } from './console.js';
import { creerMinicarte } from './minicarte.js';
import { ouvrirOptions } from './options.js';
import { radar, capaciteSoute } from './vaisseau.js';
import { creerDistorsion, VITESSE_CROISIERE } from './distorsion.js';
import { ouvrirPanneauPoi, ouvrirPanneauSortie } from './panneaux.js';
import { RESSOURCES } from '../data/ressources.js';
import { TEXTES } from '../data/textes.js';
import { SAUVEGARDE } from '../data/regles.js';
import { VAISSEAU, SCANNER, CAMERA, CONTAMINATION, TYPES_POI, SORTIES, RADAR, ZONE_MORTE, DISTANCES, DISTORSION } from '../data/galaxies.js';

const T = TEXTES.expedition;
const RES_CARGO = RESSOURCES.filter((r) => !r.soute && r.id !== 'noyaux').map((r) => r.id);
const moinsAnim = matchMedia('(prefers-reduced-motion: reduce)');
// Distance au carré de (px, py) au segment (ax, ay)-(bx, by).
function distSegment2(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = ax + dx * t - px, ey = ay + dy * t - py;
  return ex * ex + ey * ey;
}

export function nouvelleExpedition(graine, profondeur = 1) {
  const g = genererGalaxie(graine, profondeur);
  const cargaison = {};
  for (const r of RESSOURCES) if (!r.soute) cargaison[r.id] = 0;
  return {
    graine, profondeur,
    x: g.depart.x, y: g.depart.y, angle: Math.atan2(-g.depart.y, -g.depart.x),
    brouillard: '', pois: '', sorties: '',
    cargaison, carburant: capaciteSoute(),
    contamination: 0, dureeMs: 0, commenceLe: horloge.maintenant(),
  };
}

export function texteDistance(d) {
  const x = d * DISTANCES.facteur;
  const arrondi = x < 1000 ? Math.round(x / 10) * 10 : x < 100000 ? Math.round(x / 100) * 100 : Math.round(x / 1000) * 1000;
  return `${nombre(arrondi)} ${DISTANCES.unite}`;
}

function niveauContamination(c) {
  let n = CONTAMINATION.seuils[0];
  for (const s of CONTAMINATION.seuils) if (c >= s.de) n = s;
  return n;
}

const fenetreOuverte = () => Boolean(document.querySelector('dialog[open]'));
const FLECHE = '<path d="M4 12h13M12 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>';
// Écho d'une sortie : flèche courte et deux ondes derrière elle (elles pulsent, voir CSS).
const FLECHE_ECHO = '<path d="M10 12h9M15 7l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
  + '<path class="onde" d="M7 8a6 6 0 0 0 0 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
  + '<path class="onde onde-2" d="M3.5 5.5a10 10 0 0 0 0 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
const bornerChamp = (c) => Math.min(CAMERA.champMax, Math.max(CAMERA.champMin, c));

export function creerExpedition({ terminer }) {
  // --- Interface --------------------------------------------------------------------
  const canvas = el('canvas', { class: 'exp-canvas' });
  const calqueEtiquettes = el('div', { class: 'exp-etiquettes', 'aria-hidden': 'true' });
  const messageScene = el('div', { class: 'exp-message', hidden: true });
  const carte = el('div', {
    class: 'exp-carte', tabindex: '0', 'data-focus-initial': '', role: 'application',
    'aria-label': T.aideCarte, 'aria-roledescription': 'carte',
  }, canvas, calqueEtiquettes, messageScene);

  const ihm = creerConsole({
    deplacer: () => armerDeplacer(),
    stop: () => arreter(),
    interagir: () => examinerProche(),
    radar: () => { if (!fenetreOuverte() && g) { tRadar = 0; balayer(); } },
    distorsion: () => { if (performance.now() - toucheDistorsionLevee > 700) basculerDistorsion(); },
    zoomPlus: () => zoomer(CAMERA.pas),
    zoomMoins: () => zoomer(1 / CAMERA.pas),
    rentrer: () => demanderRetour(),
    galaxie: () => ouvrirInfosGalaxie(),
    cargaison: () => ouvrirCargaison(),
    options: () => { if (!fenetreOuverte()) ouvrirOptions(); },
    aide: () => ouvrirAide(),
    echelleCarte: () => { minicarte.basculer(); },
  });
  const E = ihm.el;
  // Temps de l'expédition : « mm:ss » (journal) ou « h:mm:ss » au-delà d'une heure.
  const deux = (n) => String(n).padStart(2, '0');
  const horodate = () => {
    const s = Math.floor((ex?.dureeMs || 0) / 1000);
    const h = Math.floor(s / 3600);
    return h ? `${h}:${deux(Math.floor(s / 60) % 60)}:${deux(s % 60)}` : `${deux(Math.floor(s / 60))}:${deux(s % 60)}`;
  };
  ihm.definirHorodateur(horodate);
  const { bGalaxie, nomGalaxie, metaGalaxie, valContamination, niveau, rempli, jauge, valSoute, cellules, soute, cargo, valeursCargo, bAction, libelleAction, toucheAction } = E;
  const bDistorsion = ihm.boutons.distorsion;
  const bZoomPlus = ihm.boutons.zoomPlus, bZoomMoins = ihm.boutons.zoomMoins;
  const bInteragir = ihm.boutons.interagir;
  const minicarte = creerMinicarte(E.miniCanvas, { designer: (x, y) => { if (!fenetreOuverte() && g) { cible = { x, y, objet: null }; rendu?.marquerClic(x, y); distorsionAuto(); } } });

  // Distorsion au doigt : le bouton réagit au lever du doigt (touché par le second pouce
  // pendant que l'autre tient le joystick, le navigateur n'envoie pas toujours de « click »).
  let doigtDistorsion = null, toucheDistorsionLevee = -1e9;
  bDistorsion.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') doigtDistorsion = e.pointerId; });
  bDistorsion.addEventListener('pointercancel', () => { doigtDistorsion = null; });
  bDistorsion.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch' || e.pointerId !== doigtDistorsion) return;
    doigtDistorsion = null;
    const r = bDistorsion.getBoundingClientRect();
    if (e.clientX < r.left - 8 || e.clientX > r.right + 8 || e.clientY < r.top - 8 || e.clientY > r.bottom + 8) return;
    toucheDistorsionLevee = performance.now();
    basculerDistorsion();
  });

  // Repères au bord de l'écran (radar, galaxie vue de la zone morte) et bandeau d'annonce.
  const calqueReperes = el('div', { class: 'exp-reperes' });
  const bandeauTitre = el('strong', {});
  const bandeauTexte = el('span', {});
  const bandeau = el('div', { class: 'exp-bandeau', role: 'status', 'aria-live': 'polite' }, bandeauTitre, bandeauTexte);
  const hud = ihm.hud;
  const element = el('section', { id: 'ecran-expedition', class: 'ecran', 'aria-label': T.titre }, carte, calqueReperes, bandeau, hud);

  // Rendu 3D : Three.js est chargé à la première expédition (le titre et le Phare n'en ont
  // pas besoin). Sans WebGL, un message clair remplace la scène.
  let rendu = null;
  let chargementRendu = null;
  let jeton = 0;
  let enCours = false;

  // --- État en mémoire --------------------------------------------------------------
  let ex = null;          // partie.etat.expedition
  let g = null;           // galaxie générée
  let brouillard = null;
  let etatsPois = null;   // Uint8Array : 0 inconnu, 1 détecté, 2 identifié, 3 visité
  let etatsSorties = null;
  const v = { x: 0, y: 0, vx: 0, vy: 0, angle: 0, poussee: 0 };
  const cam = { x: 0, y: 0 };
  let cible = null;       // { x, y, objet: { genre: 'poi'|'sortie', ref } | null, radar?: { genre, ref } }
  let trainee = [];
  let tTrainee = 0;
  let dernierScan = null;
  let tSauvegarde = 0;
  let aSauver = false;
  let proche = null;      // objet à portée d'examen
  const sortiesProches = new Set(); // sorties dont le panneau s'est déjà ouvert à cette approche
  let tAnim = 0;
  let stop = null, joystick = null, retirerDesignation = null, retirerAvant = null;
  const retraits = [];
  let afficheContamination = -1;
  let decalage = 0;
  let zoneLibre = { g: 0, d: 0, h: 0, b: 0 };
  let scenePois = [], sceneSorties = [];
  // Croisière : 0 (vitesse normale) à 1 (pleine croisière) ; cap tenu depuis tCap secondes.
  let croisiere = 0, capRef = null, tCap = 0;
  // Distorsion ; points qui ont déjà coupé la distorsion (ou étaient tout près au lancement).
  const dist = creerDistorsion();
  const signales = new Set();
  let etatBouton = '';
  // Caméra : écart avec le vaisseau, lissé (aucun retard dû à la vitesse, même en distorsion).
  const ecartCam = { x: 0, y: 0 };
  // Zoom : champ visible (unités du monde sur le plus petit côté), visé et affiché.
  let champ = bornerChamp(reglages.valeurs.champ), champVise = champ, minuterieZoom = null;
  // Zone morte et radar.
  let zoneMorte = false;
  let tRadar = 0, ageImpulsion = 1;
  let reperes = [];       // [{ genre, ref, bouton, ... }]
  let echos = [];         // écho des sorties (même forme que reperes)
  let repereGalaxie = null;
  let obstacleBandeau = null;
  let minuterieBandeau = null;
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
    // Position : partout, zone morte comprise ; remise au départ seulement si elle est absurde.
    const d = Math.hypot(ex.x, ex.y);
    if (!Number.isFinite(d) || d > ZONE_MORTE.limiteMonde) { v.x = g.depart.x; v.y = g.depart.y; } else { v.x = ex.x; v.y = ex.y; }
    v.vx = 0; v.vy = 0; v.angle = Number.isFinite(ex.angle) ? ex.angle : 0; v.poussee = 0;
    cam.x = v.x; cam.y = v.y;
    cible = null; trainee = []; dernierScan = null; proche = null; bAction.hidden = true;
    croisiere = 0; capRef = null; tCap = 0;
    dist.arreter(); signales.clear(); ecartCam.x = 0; ecartCam.y = 0;
    sortiesProches.clear();
    lentes = 0; mesurees = 0;
    // Reprise à côté d'une sortie : son panneau ne se rouvre pas tout seul.
    for (const s of g.sorties) if (Math.hypot(s.x - v.x, s.y - v.y) < VAISSEAU.porteeSortie * 1.6) sortiesProches.add(s.i);
    scenePois = g.pois.map((p) => ({ p, etat: 0, visite: false }));
    sceneSorties = g.sorties.map((s) => ({ s, etat: 0 }));
    rendu?.galaxie(g, brouillard);
    minicarte.galaxie(g, brouillard, rendu?.peinture);
    nomGalaxie.textContent = g.nom;
    metaGalaxie.textContent = `${T.profondeur} ${g.profondeur} · ${g.taille.nom} · ${g.particularite.nom}`;
    bGalaxie.setAttribute('aria-label', `${g.nom}, ${metaGalaxie.textContent}. ${T.infosGalaxie}`);
    afficheContamination = -1;
    zoneMorte = Math.hypot(v.x, v.y) > g.rayon;
    viderReperes();
    tRadar = RADAR.intervalle; // premier balayage tout de suite
    rafraichirCargaison();
    E.metierHeros.textContent = TEXTES.console.metier.replace('{n}', partie.etat.heros?.niveau || 1);
    ihm.viderJournal();
    scanner(true);
    ihm.journal(TEXTES.console.arrivee.replace('{nom}', g.nom));
    if (ex.note === 'migreeE2' || ex.note === 'migreeE2b') {
      annoncer(T.migreeTitre, T.migreeTexte, 6000);
      partie.modifier(() => { delete ex.note; });
    } else if (zoneMorte) annoncer(T.zoneMorteTitre, T.zoneMorteTexte);
  }

  // --- Cargaison, soute et contamination --------------------------------------------
  function rafraichirCargaison() {
    for (const id of RES_CARGO) {
      const n = ex.cargaison[id] || 0;
      valeursCargo[id].textContent = nombre(n);
      valeursCargo[id].parentElement.classList.toggle('vide', !n);
    }
    const contenu = RES_CARGO.filter((id) => ex.cargaison[id])
      .map((id) => `${ex.cargaison[id]} ${RESSOURCES.find((r) => r.id === id).nom.toLowerCase()}`).join(', ');
    cargo.setAttribute('aria-label', `${T.cargaison} : ${contenu || T.cargaisonVide}`);
    const cap = capaciteSoute();
    valSoute.textContent = `${ex.carburant}/${cap}`;
    soute.setAttribute('aria-valuemax', String(cap));
    soute.setAttribute('aria-valuenow', String(ex.carburant));
    soute.setAttribute('aria-valuetext', `${T.soute} : ${ex.carburant} sur ${cap}`);
    if (cellules.childElementCount !== cap) cellules.replaceChildren(...Array.from({ length: cap }, () => el('i')));
    [...cellules.children].forEach((c, k) => c.classList.toggle('pleine', k < ex.carburant));
    soute.classList.toggle('vide', !ex.carburant);
  }

  function animer(n, gain) {
    if (!n) return;
    n.classList.remove('gain', 'perte');
    void n.offsetWidth; // relance l'animation
    n.classList.add(gain ? 'gain' : 'perte');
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
    get carburant() { return ex.carburant; },
    capaciteSoute,
    etatPoi: (i) => etatsPois[i],
    marquerVisite(p) {
      if (etatsPois[p.i] === 3) return;
      etatsPois[p.i] = 3;
      partie.modifier(() => synchroniser(partie.etat));
    },
    // Ajoute (ou retire, si négatif) des ressources ; renvoie ce qui a vraiment changé.
    // Le carburant va dans la soute, jamais au-delà de sa capacité : le surplus est perdu
    // et rapporté dans fait.perdu (propriété non énumérable).
    ajouterCargaison(res = {}) {
      const fait = {};
      let perdu = 0;
      partie.modifier(() => {
        for (const [id, q] of Object.entries(res)) {
          if (id === 'carburant') {
            const avant = ex.carburant;
            const voulu = Math.max(0, avant + Math.round(q));
            ex.carburant = Math.min(capaciteSoute(), voulu);
            perdu += voulu - ex.carburant;
            if (ex.carburant !== avant) fait[id] = ex.carburant - avant;
            continue;
          }
          const avant = ex.cargaison[id] || 0;
          ex.cargaison[id] = Math.max(0, avant + Math.round(q));
          if (ex.cargaison[id] !== avant) fait[id] = ex.cargaison[id] - avant;
        }
      });
      rafraichirCargaison();
      for (const id of Object.keys(fait)) animer(id === 'carburant' ? soute : valeursCargo[id]?.parentElement, fait[id] > 0);
      if (perdu > 0 && !fait.carburant) animer(soute, false);
      const gains = Object.entries(fait).filter(([, q]) => q > 0).map(([id, q]) => `${q} ${RESSOURCES.find((r) => r.id === id).nom.toLowerCase()}`);
      if (gains.length) ihm.journal(TEXTES.console.gain.replace('{liste}', gains.join(', ')), 'gain');
      if (perdu > 0) ihm.journal(TEXTES.console.perdu, 'alerte');
      Object.defineProperty(fait, 'perdu', { value: perdu, enumerable: false });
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
  // Le scanner balaie tout le segment parcouru depuis la dernière fois (capsule) : à la
  // vitesse de la distorsion, ni trou dans le brouillard ni point sauté.
  function scanner(force = false) {
    if (!force && dernierScan && Math.hypot(v.x - dernierScan.x, v.y - dernierScan.y) < 6) return;
    const a = dernierScan && !force ? dernierScan : { x: v.x, y: v.y };
    dernierScan = { x: v.x, y: v.y };
    const R = g.rayonScanner;
    // Zone morte : le brouillard ne couvre que la galaxie, et il n'y a rien à détecter.
    if (Math.min(Math.hypot(v.x, v.y), Math.hypot(a.x, a.y)) > g.rayon + R) return;
    if (brouillard.revelerSegment(a.x, a.y, v.x, v.y, R)) aSauver = true;
    const ident2 = (R * SCANNER.identification) ** 2, R2 = R * R;
    const examiner = (liste, etats) => {
      for (const o of liste) {
        if (etats[o.i] >= 2) continue;
        const d2 = distSegment2(o.x, o.y, a.x, a.y, v.x, v.y);
        const n = d2 <= ident2 ? 2 : d2 <= R2 ? 1 : 0;
        if (n > etats[o.i]) {
          etats[o.i] = n; aSauver = true;
          if (n === 2 && !force) journalIdentifie(o, liste === g.sorties);
        }
      }
    };
    examiner(g.pois, etatsPois);
    examiner(g.sorties, etatsSorties);
  }

  function journalIdentifie(o, sortie) {
    const nom = sortie ? SORTIES.types[o.type].nom : nomPoi(o);
    const feminin = sortie ? o.type !== 'troudenoir' : ['epave', 'planete', 'anomalie'].includes(o.type);
    ihm.journal((feminin ? TEXTES.console.identifiee : TEXTES.console.identifie).replace('{nom}', nom), sortie ? 'sortie' : '');
  }

  // --- Radar ------------------------------------------------------------------------
  // Les plus proches choses non détectées (état 0) dans la portée du radar ; rien dans la zone morte.
  function balayer() {
    ageImpulsion = 0;
    const R = radar();
    const trouves = [];
    if (!zoneMorte) {
      const ajouter = (genre, liste, etats) => {
        for (const o of liste) {
          if (etats[o.i] !== 0) continue;
          const d = Math.hypot(o.x - v.x, o.y - v.y);
          if (d <= R.portee) trouves.push({ genre, ref: o, d });
        }
      };
      ajouter('poi', g.pois, etatsPois);
      ajouter('sortie', g.sorties, etatsSorties);
    }
    trouves.sort((a, b) => a.d - b.d);
    const garder = trouves.slice(0, RADAR.reperes);
    // On réutilise les boutons existants (pas de clignotement d'un balayage à l'autre).
    const anciens = new Map(reperes.map((r) => [`${r.genre}${r.ref.i}`, r]));
    reperes = garder.map((t) => {
      const cle = `${t.genre}${t.ref.i}`;
      const r = anciens.get(cle) || creerRepere('radar', t.genre, t.ref);
      anciens.delete(cle);
      return r;
    });
    for (const r of anciens.values()) r.bouton.remove();
    // Écho des sorties : celles qui ne sont pas déjà un repère radar, même hors de portée.
    const anciensEchos = new Map(echos.map((r) => [r.ref.i, r]));
    echos = [];
    if (!zoneMorte) {
      const E = RADAR.echo;
      for (const s of g.sorties) {
        if (etatsSorties[s.i] !== 0 || reperes.some((r) => r.genre === 'sortie' && r.ref === s)) continue;
        if (Math.hypot(s.x - v.x, s.y - v.y) > E.portee) continue;
        const r = anciensEchos.get(s.i) || creerRepere('echo', 'sortie', s);
        anciensEchos.delete(s.i);
        echos.push(r);
      }
    }
    for (const r of anciensEchos.values()) r.bouton.remove();
  }

  function creerRepere(genre, genreCible, ref) {
    const nom = el('span', { class: 'repere-nom' });
    const dist = el('span', { class: 'repere-dist' });
    const fleche = el('span', { class: 'repere-fleche' }, svg(genre === 'echo' ? FLECHE_ECHO : FLECHE, 'viewBox="0 0 24 24"'));
    const r = { genre: genreCible, ref, nom, dist, fleche, texte: '', l: 0, h: 0, px: NaN, py: NaN, angle: NaN,
      aria: genre === 'echo' ? T.repereEcho : genre === 'galaxie' ? T.repereGalaxie : T.repereRadar };
    r.bouton = el('button', {
      class: `exp-repere repere-${genre}`, type: 'button', 'data-cible': ref ? `${genre === 'echo' ? 'echo-' : ''}${genreCible}${ref.i}` : 'galaxie',
      onclick: (e) => { e.stopPropagation(); suivreRepere(r, genre); },
    }, fleche, el('span', { class: 'repere-textes' }, nom, dist));
    calqueReperes.append(r.bouton);
    return r;
  }

  function viderReperes() {
    for (const r of [...reperes, ...echos]) r.bouton.remove();
    reperes = [];
    echos = [];
    repereGalaxie?.bouton.remove();
    repereGalaxie = null;
  }

  function suivreRepere(r, genre) {
    if (fenetreOuverte() || !g) return;
    if (genre === 'galaxie') {
      // Vers le point du bord le plus proche, juste à l'intérieur.
      const d = Math.hypot(v.x, v.y) || 1;
      const k = (g.rayon * 0.97) / d;
      cible = { x: v.x * k, y: v.y * k, objet: null };
    } else {
      cible = { x: r.ref.x, y: r.ref.y, objet: null, radar: { genre: r.genre, ref: r.ref } };
    }
    distorsionAuto();
    carte.focus({ preventScroll: true });
  }

  // Place un repère au bord de la zone libre, dans la direction de (wx, wy).
  function placerRepere(r, wx, wy, nomTexte, distance, occupes) {
    // distance : un nombre (km) ou un texte déjà prêt (écho : « lointain », « proche »).
    const dTexte = typeof distance === 'string' ? distance : texteDistance(distance);
    const texte = `${nomTexte}|${dTexte}`;
    if (texte !== r.texte) {
      r.texte = texte;
      r.nom.textContent = nomTexte;
      r.dist.textContent = dTexte;
      r.bouton.setAttribute('aria-label', r.aria.replace('{nom}', nomTexte).replace('{d}', dTexte));
      // Mesure (mise en page forcée) seulement si la largeur peut changer : chiffres à
      // chasse fixe, donc seulement quand le nom ou le nombre de caractères change.
      if (texte.length !== r.longueur || nomTexte !== r.nomMesure) {
        r.longueur = texte.length; r.nomMesure = nomTexte;
        r.l = r.bouton.offsetWidth; r.h = r.bouton.offsetHeight;
      }
    }
    const s = rendu.versEcran(v.x, v.y);
    const p = rendu.versEcran(wx, wy);
    const dx = p.x - s.x, dy = p.y - s.y;
    const angle = Math.atan2(dy, dx);
    const z = zoneLibre;
    const gx = z.g + r.l / 2, dxm = z.d - r.l / 2, hy = z.h + r.h / 2, by = z.b - r.h / 2;
    let x, y;
    if (p.x >= gx && p.x <= dxm && p.y >= hy && p.y <= by) { x = p.x; y = p.y; } else {
      // Intersection du rayon vaisseau -> cible avec le rectangle libre.
      let t = Infinity;
      if (dx > 0) t = Math.min(t, (dxm - s.x) / dx); else if (dx < 0) t = Math.min(t, (gx - s.x) / dx);
      if (dy > 0) t = Math.min(t, (by - s.y) / dy); else if (dy < 0) t = Math.min(t, (hy - s.y) / dy);
      if (!Number.isFinite(t) || t < 0) t = 0;
      x = Math.min(dxm, Math.max(gx, s.x + dx * t));
      y = Math.min(by, Math.max(hy, s.y + dy * t));
    }
    // Pas de chevauchement (autres repères, vaisseau, boutons de zoom, bandeau) : parmi des
    // places proches dans la zone libre, on prend la plus proche de la place idéale qui est
    // libre. Sur un petit écran, les repères s'empilent au lieu de se superposer.
    const obstacles = [{ x0: s.x - 36, x1: s.x + 36, y0: s.y - 36, y1: s.y + 36 }];
    for (const o of z.obstacles) obstacles.push(o);
    if (obstacleBandeau) obstacles.push(obstacleBandeau);
    for (const o of occupes) obstacles.push({ x0: o.x - o.l / 2 - 4, x1: o.x + o.l / 2 + 4, y0: o.y - o.h / 2 - 4, y1: o.y + o.h / 2 + 4 });
    const libre = (cx, cy) => obstacles.every((o) => cx + r.l / 2 < o.x0 || cx - r.l / 2 > o.x1 || cy + r.h / 2 < o.y0 || cy - r.h / 2 > o.y1);
    if (!libre(x, y)) {
      const px = (r.l + 8) / 3, py = (r.h + 8) / 2;
      let mieux = null, dMieux = Infinity;
      for (let i = -9; i <= 9; i++) {
        for (let j = -12; j <= 12; j++) {
          const cx = Math.min(dxm, Math.max(gx, x + i * px)), cy = Math.min(by, Math.max(hy, y + j * py));
          const d = (cx - x) ** 2 + (cy - y) ** 2;
          if (d < dMieux && libre(cx, cy)) { mieux = [cx, cy]; dMieux = d; }
        }
      }
      if (mieux) [x, y] = mieux;
    }
    occupes.push({ x, y, l: r.l, h: r.h });
    if (Math.abs(x - r.px) > 0.4 || Math.abs(y - r.py) > 0.4 || Number.isNaN(r.px)) {
      r.px = x; r.py = y;
      r.bouton.style.transform = `translate(${(x - r.l / 2).toFixed(1)}px, ${(y - r.h / 2).toFixed(1)}px)`;
    }
    if (Math.abs(angle - r.angle) > 0.01 || Number.isNaN(r.angle)) {
      r.angle = angle;
      r.fleche.style.transform = `rotate(${angle.toFixed(3)}rad)`;
    }
  }

  function majReperes() {
    const occupes = [];
    // Repère de la galaxie, dans la zone morte.
    if (zoneMorte) {
      repereGalaxie ??= creerRepere('galaxie', 'galaxie', null);
      const d = Math.hypot(v.x, v.y);
      placerRepere(repereGalaxie, 0, 0, g.nom, Math.max(0, d - g.rayon), occupes);
    } else if (repereGalaxie) { repereGalaxie.bouton.remove(); repereGalaxie = null; }
    const R = radar();
    reperes = reperes.filter((r) => {
      const etats = r.genre === 'poi' ? etatsPois : etatsSorties;
      if (etats[r.ref.i] !== 0 || zoneMorte) { r.bouton.remove(); return false; }
      const nom = R.identifie ? (r.genre === 'poi' ? TYPES_POI[r.ref.type].nom : SORTIES.types[r.ref.type].nom) : T.inconnu;
      placerRepere(r, r.ref.x, r.ref.y, nom, Math.hypot(r.ref.x - v.x, r.ref.y - v.y), occupes);
      return true;
    });
    // Échos ensuite (les repères radar, plus précis, gardent leur place idéale).
    echos = echos.filter((r) => {
      if (etatsSorties[r.ref.i] !== 0 || zoneMorte) { r.bouton.remove(); return false; }
      const d = Math.hypot(r.ref.x - v.x, r.ref.y - v.y);
      placerRepere(r, r.ref.x, r.ref.y, T.echo, d <= RADAR.echo.proche ? T.echoProche : T.echoLointain, occupes);
      return true;
    });
  }

  // --- Zone morte -------------------------------------------------------------------
  function annoncer(titre, texte, dureeMs = 4500) {
    ihm.journal(`${titre}. ${texte}`, 'alerte');
    bandeauTitre.textContent = titre;
    bandeauTexte.textContent = texte;
    bandeau.classList.add('visible');
    // Tant qu'elle est affichée, l'annonce est un obstacle pour les repères.
    const l = bandeau.offsetWidth, h = bandeau.offsetHeight, x = carte.clientWidth / 2;
    obstacleBandeau = { x0: x - l / 2 - 6, x1: x + l / 2 + 6, y0: bandeau.offsetTop - 6, y1: bandeau.offsetTop + h + 6 };
    clearTimeout(minuterieBandeau);
    minuterieBandeau = setTimeout(() => { bandeau.classList.remove('visible'); obstacleBandeau = null; }, dureeMs);
  }

  function majZoneMorte() {
    const d = Math.hypot(v.x, v.y);
    if (!zoneMorte && d > g.rayon + ZONE_MORTE.marge) {
      zoneMorte = true;
      // En sortant de la galaxie, la distorsion se coupe (on peut la relancer dans le vide).
      const coupee = dist.couper();
      annoncer(T.zoneMorteTitre, coupee ? T.zoneMorteDistorsion : T.zoneMorteTexte);
      balayer();
    } else if (zoneMorte && d < g.rayon - ZONE_MORTE.marge) {
      zoneMorte = false;
      annoncer(T.retourGalaxie.replace('{nom}', g.nom), T.retourGalaxieTexte);
      tRadar = RADAR.intervalle;
    }
  }

  // Étoiles lointaines : de plus en plus rares et sombres en s'éloignant dans la zone morte.
  const lointain = { fraction: 1, eclat: 1 };
  function majLointain() {
    const au = Math.hypot(v.x, v.y) - g.rayon;
    if (au <= 0) { lointain.fraction = 1; lointain.eclat = 1; return; }
    const u = 1 - Math.exp(-au / (ZONE_MORTE.distanceExtinction / 3));
    lointain.fraction = 1 - u * (1 - ZONE_MORTE.etoilesMin);
    lointain.eclat = 1 - u * (1 - ZONE_MORTE.eclatMin);
  }

  // --- Déplacement ------------------------------------------------------------------
  function designer(p) {
    if (fenetreOuverte() || !g || !rendu) return;
    const libre = modeDeplacer;
    if (modeDeplacer) armerDeplacer(false);
    // Un point d'intérêt ou une sortie sous le doigt ? (au moins 30 px, ou la taille de l'objet
    // à l'écran ; le plus proche en proportion de sa taille). « Déplacer » ignore les objets.
    let meilleur = null, dm = 1;
    const tester = (genre, ref, etat) => {
      if (!etat || libre) return;
      const e = rendu.versEcran(ref.x, ref.y);
      const r = Math.max(30, Math.min(90, rendu.rayonEcran(genre, ref)));
      const d = Math.hypot(e.x - p.x, e.y - p.y) / r;
      if (d < dm) { dm = d; meilleur = { genre, ref }; }
    };
    for (const s of g.sorties) tester('sortie', s, etatsSorties[s.i]);
    for (const q of g.pois) tester('poi', q, etatsPois[q.i]);
    if (meilleur) { cible = { x: meilleur.ref.x, y: meilleur.ref.y, objet: meilleur }; distorsionAuto(); return; }
    const m = rendu.versMonde(p.x, p.y);
    cible = { x: m.x, y: m.y, objet: null };
    rendu.marquerClic(m.x, m.y);
    distorsionAuto();
  }

  // « Déplacer » : le prochain point touché est une destination simple (sans amarrage).
  let modeDeplacer = false;
  function armerDeplacer(oui = !modeDeplacer) {
    modeDeplacer = oui && !fenetreOuverte();
    ihm.boutons.deplacer.setAttribute('aria-pressed', String(modeDeplacer));
    carte.classList.toggle('mode-deplacer', modeDeplacer);
    if (modeDeplacer) annoncerCourt(TEXTES.console.deplacerArme);
  }
  function annoncerCourt(texte) { ihm.journal(texte, 'info'); }

  // « Stop » : plus de destination, la distorsion se coupe, le vaisseau freine.
  function arreter() {
    if (fenetreOuverte() || !g) return;
    cible = null;
    if (dist.etat === 'charge' || dist.etat === 'active') dist.couper();
    capRef = null; tCap = 0; croisiere = 0;
    majBoutonDistorsion();
  }

  // --- Distorsion -------------------------------------------------------------------
  // Destination lointaine : la distorsion se lance d'elle-même.
  function distorsionAuto() {
    if (cible && Math.hypot(cible.x - v.x, cible.y - v.y) > DISTORSION.seuilAuto) lancerDistorsion();
  }

  // Un amas entier compte comme un seul signal : marquer un point marque tout son amas.
  function signalerAmas(amasVus) {
    if (!amasVus.size) return;
    for (const o of g.pois) if (amasVus.has(o.amas)) signales.add(o);
    for (const o of g.sorties) if (amasVus.has(o.amas)) signales.add(o);
  }

  function lancerDistorsion() {
    if (!dist.lancer()) return;
    ihm.journal(TEXTES.console.distorsionEngagee, 'info');
    // Ce qui est déjà tout près au lancement ne coupera pas la distorsion : on s'en va.
    const amasVus = new Set();
    for (const [liste, etats] of [[g.pois, etatsPois], [g.sorties, etatsSorties]]) {
      for (const o of liste) {
        if (etats[o.i] === 0 && Math.hypot(o.x - v.x, o.y - v.y) < DISTORSION.coupure) { signales.add(o); if (o.amas >= 0) amasVus.add(o.amas); }
      }
    }
    signalerAmas(amasVus);
  }

  function basculerDistorsion() {
    if (fenetreOuverte() || !g) return;
    if (dist.etat === 'charge' || dist.etat === 'active') dist.couper(); else lancerDistorsion();
    majBoutonDistorsion();
  }

  // Un point encore inconnu (ni détecté ni déjà signalé) passe près : coupure.
  function verifierCoupure() {
    if (zoneMorte || (dist.etat !== 'active' && dist.etat !== 'charge')) return;
    const vise = cible?.radar?.ref || cible?.objet?.ref || null;
    const c2 = DISTORSION.coupure ** 2;
    const amasVus = new Set();
    let trouve = false;
    for (const [liste, etats] of [[g.pois, etatsPois], [g.sorties, etatsSorties]]) {
      for (const o of liste) {
        // La destination et son amas ne coupent pas (on y va).
        if (etats[o.i] !== 0 || o === vise || signales.has(o) || (vise && vise.amas >= 0 && o.amas === vise.amas)) continue;
        if ((o.x - v.x) ** 2 + (o.y - v.y) ** 2 > c2) continue;
        signales.add(o);
        if (o.amas >= 0) amasVus.add(o.amas);
        trouve = true;
      }
    }
    if (!trouve) return;
    signalerAmas(amasVus);
    dist.couper();
    annoncer(T.distorsionCoupee, T.signalProche);
    balayer();
  }

  function majBoutonDistorsion() {
    const e = dist.etat;
    if (e !== etatBouton) {
      etatBouton = e;
      bDistorsion.dataset.etat = e;
      const enCours = e === 'charge' || e === 'active';
      bDistorsion.setAttribute('aria-pressed', String(enCours));
      const libelle = e === 'charge' ? T.distorsionCharge : e === 'active' ? T.distorsionActive : e === 'sortie' ? T.distorsionSortie : T.distorsion;
      bDistorsion.setAttribute('aria-label', `${libelle}. ${enCours ? T.distorsionCouper : T.distorsionLancer}`);
      bDistorsion.dataset.nom = libelle;
      majToucheAction();
    }
    if (e === 'charge') bDistorsion.style.setProperty('--charge', dist.charge.toFixed(3));
  }

  function bouger(dt) {
    const V = VAISSEAU, C = V.croisiere;
    const entreeV = entree.vecteur();
    const force = Math.hypot(entreeV.x, entreeV.y);
    // Cible radar devenue identifiée : on s'y amarre.
    if (cible?.radar) {
      const { genre, ref } = cible.radar;
      if ((genre === 'poi' ? etatsPois : etatsSorties)[ref.i] >= 2) cible = { x: ref.x, y: ref.y, objet: { genre, ref } };
    }
    let dirX = 0, dirY = 0, reste = Infinity, voulu = 0;
    if (force > 0) {
      cible = null;
      dirX = entreeV.x / force; dirY = entreeV.y / force; voulu = force;
    } else if (cible) {
      const dx = cible.x - v.x, dy = cible.y - v.y;
      const d = Math.hypot(dx, dy);
      reste = d - (cible.objet ? V.distanceAmarrage : 0);
      if (dist.engagee) { dirX = dx / d; dirY = dy / d; voulu = 1; } else if (reste < 4) {
        const objet = cible.objet;
        cible = null;
        if (objet) ouvrir(objet);
      } else { dirX = dx / d; dirY = dy / d; voulu = 1; }
    }
    // Distorsion : elle déplace le vaisseau elle-même (le cap tourne doucement).
    if (dist.avancer(dt, v, voulu > 0 ? { x: dirX, y: dirY } : null, reste)) {
      croisiere = 1;
      capRef = Math.atan2(v.vy, v.vx); tCap = C.attente + 1;
      finMouvement(dt, 1.6);
      return;
    }
    if (dist.vientDeSortir) { croisiere = 1; capRef = Math.atan2(v.vy, v.vx); tCap = C.attente + 1; }
    // Croisière : cap tenu (pleine poussée ou destination), loin de l'arrivée.
    if (voulu > 0.85) {
      const cap = Math.atan2(dirY, dirX);
      const ecart = capRef === null ? Infinity : Math.abs(Math.atan2(Math.sin(cap - capRef), Math.cos(cap - capRef)));
      if (ecart > C.toleranceCap) { capRef = cap; tCap = 0; } else tCap += dt;
    } else { capRef = null; tCap = 0; }
    const monte = capRef !== null && tCap > C.attente && reste > C.approche;
    croisiere = monte ? Math.min(1, croisiere + dt / C.montee) : Math.max(0, croisiere - dt / C.descente);
    const vMax = V.vitesseMax * (1 + croisiere * croisiere * (C.multiplicateur - 1));
    let vx = 0, vy = 0; // vitesse voulue
    if (voulu > 0) {
      // Arrivée en douceur : vitesse limitée pour pouvoir freiner à temps.
      const vit = Number.isFinite(reste) ? Math.min(vMax, Math.sqrt(2 * V.freinage * 0.8 * reste)) : vMax * voulu;
      vx = dirX * vit; vy = dirY * vit;
    }
    const dvx = vx - v.vx, dvy = vy - v.vy;
    const dv = Math.hypot(dvx, dvy);
    // Accélérer dans le sens de la marche : douceur ; freiner ou changer de cap : plus vif
    // (d'autant plus qu'on va vite, pour ne pas glisser trop loin après la croisière).
    const vVoulue = Math.hypot(vx, vy), vActuelle = Math.hypot(v.vx, v.vy);
    const accelere = vVoulue > vActuelle - 1;
    const aligne = vActuelle < 20 || (vx * v.vx + vy * v.vy) > 0.8 * vVoulue * vActuelle;
    const frein = V.freinage * Math.max(1, vActuelle / V.vitesseMax);
    const maxDv = (accelere && aligne ? V.acceleration : frein) * dt;
    if (dv > maxDv) { v.vx += (dvx / dv) * maxDv; v.vy += (dvy / dv) * maxDv; } else { v.vx = vx; v.vy = vy; }
    v.x += v.vx * dt;
    v.y += v.vy * dt;
    finMouvement(dt, (accelere ? voulu * (1 + croisiere * 0.6) : voulu * 0.3));
  }

  // Après le déplacement : garde-fou, orientation, flamme du moteur, traînée.
  function finMouvement(dt, pousseeVoulue) {
    const V = VAISSEAU;
    // Garde-fou : jamais au-delà de la limite du monde (on y mettrait des jours).
    const dc = Math.hypot(v.x, v.y);
    if (dc > ZONE_MORTE.limiteMonde) { v.x *= ZONE_MORTE.limiteMonde / dc; v.y *= ZONE_MORTE.limiteMonde / dc; v.vx = 0; v.vy = 0; }
    const vit = Math.hypot(v.vx, v.vy);
    if (vit > 8) {
      let diff = Math.atan2(v.vy, v.vx) - v.angle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      v.angle += diff * Math.min(1, dt * V.virage);
      v.angle = Math.atan2(Math.sin(v.angle), Math.cos(v.angle));
    }
    v.poussee += (pousseeVoulue - v.poussee) * Math.min(1, dt * 8);
    // Traînée : un point toutes les 40 ms ; elle se résorbe à l'arrêt. En distorsion, les
    // étoiles étirées la remplacent (elle traverserait tout l'écran).
    tTrainee += dt;
    if (tTrainee >= 0.04) {
      tTrainee = 0;
      if (dist.engagee) trainee.length = 0;
      else if (vit > 15) trainee.push({ x: v.x - Math.cos(v.angle) * 12, y: v.y - Math.sin(v.angle) * 12 });
      if (trainee.length > 26 || (vit <= 15 && trainee.length)) trainee.shift();
    }
  }

  // Le vaisseau est centré dans la zone libre entre les deux bandeaux (mesurée au
  // redimensionnement seulement, pas à chaque image). La zone libre sert aussi aux repères.
  function bandeaux(liste) {
    const rc = carte.getBoundingClientRect();
    let haut = 0, bas = rc.height;
    for (const n of liste) {
      const r = n.getBoundingClientRect();
      if (!r.height) continue;
      if (r.top + r.height / 2 < rc.top + rc.height / 2) haut = Math.max(haut, r.bottom - rc.top);
      else bas = Math.min(bas, r.top - rc.top);
    }
    return { rc, haut, bas };
  }

  // Bandeaux : en haut, les onglets et la cargaison (et, sur téléphone, la jauge) ; en bas,
  // la console. Le vaisseau est centré entre les deux (décalage de la caméra).
  function mesurerDecalage() {
    const { rc, haut, bas } = bandeaux([E.onglets, cargo, E.cote, E.consoleBas]);
    decalage = bas > haut + 80 ? (haut + bas) / 2 - rc.height / 2 : 0;
    mesurerZoneLibre();
  }

  function mesurerZoneLibre() {
    const { rc, haut, bas } = bandeaux([E.onglets, cargo, E.cote, E.consoleBas]);
    // Obstacles pour les repères : panneaux posés dans la zone libre (jauge, Examiner).
    const obstacles = [];
    for (const n of [E.cote, bAction]) {
      if (n.hidden) continue;
      const r = n.getBoundingClientRect();
      if (r.width && r.bottom - rc.top > haut + 1 && r.top - rc.top < bas - 1) obstacles.push({ x0: r.left - rc.left - 6, x1: r.right - rc.left + 6, y0: r.top - rc.top - 6, y1: r.bottom - rc.top + 6 });
    }
    zoneLibre = { g: 8, d: rc.width - 8, h: haut + 8, b: bas - 8, obstacles };
    bandeau.style.top = `${Math.round(haut + 10)}px`;
  }

  function zoom() {
    const r = carte.getBoundingClientRect();
    return Math.min(rendu?.largeur || r.width || 1, rendu?.hauteur || r.height || 1) / champ;
  }

  function zoomer(facteur) {
    if (!g) return;
    champVise = bornerChamp(champVise / facteur);
    bZoomPlus.setAttribute('aria-disabled', String(champVise <= CAMERA.champMin + 0.5));
    bZoomMoins.setAttribute('aria-disabled', String(champVise >= CAMERA.champMax - 0.5));
    clearTimeout(minuterieZoom);
    minuterieZoom = setTimeout(() => { minuterieZoom = null; reglages.changer('champ', Math.round(champVise)); }, 400);
  }

  // La caméra suit le vaisseau avec un écart lissé : celui d'E2b à vitesse normale (un peu
  // en avant, moins le retard du suivi), loin devant en distorsion (on voit venir).
  function suivreCamera(dt) {
    champ += (champVise - champ) * (1 - Math.exp(-CAMERA.lissage * dt));
    if (Math.abs(champVise - champ) < 0.5) champ = champVise;
    const vit = Math.hypot(v.vx, v.vy);
    let ox = 0, oy = 0;
    if (vit > 1) {
      const ux = v.vx / vit, uy = v.vy / vit;
      const normal = Math.min(vit * CAMERA.anticipation, CAMERA.anticipationMax) - Math.min(vit, VITESSE_CROISIERE) / CAMERA.suivi;
      const loin = champ * 0.16;
      const k = dist.intensite;
      const l = normal * (1 - k) + loin * k;
      ox = ux * l; oy = uy * l;
    }
    const kk = 1 - Math.exp(-CAMERA.suivi * dt);
    ecartCam.x += (ox - ecartCam.x) * kk;
    ecartCam.y += (oy - ecartCam.y) * kk;
    cam.x = v.x + ecartCam.x;
    cam.y = v.y + ecartCam.y;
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
        if (!meilleur || d < dm) { dm = d; meilleur = { genre: 'sortie', ref: s }; }
      } else if (d > VAISSEAU.porteeSortie * 1.6) sortiesProches.delete(s.i);
    }
    const cle = meilleur ? `${meilleur.genre}${meilleur.ref.i}` : '';
    const ancienne = proche ? `${proche.genre}${proche.ref.i}` : '';
    proche = meilleur;
    if (cle === ancienne) return;
    bAction.hidden = !proche;
    bInteragir.setAttribute('aria-disabled', String(!proche));
    if (proche) libelleAction.textContent = `${T.examiner} : ${proche.genre === 'poi' ? nomPoi(proche.ref) : SORTIES.types[proche.ref.type].nom}`;
    mesurerZoneLibre();
  }

  function nomPoi(p) {
    return p.type === 'planete' ? p.nom : TYPES_POI[p.type].nom;
  }

  function examinerProche() {
    if (proche && !fenetreOuverte()) { cible = null; ouvrir(proche); }
  }

  function ouvrir(objet) {
    if (fenetreOuverte()) return;
    v.vx = 0; v.vy = 0; croisiere = 0; dist.arreter();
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
    const ligne = (id, valeur) => {
      const r = RESSOURCES.find((x) => x.id === id);
      return el('li', {},
        el('span', { class: `stock-icone ressource-${id}` }, svg(ICONES[id], 'viewBox="0 0 24 24" class="icone"')),
        el('span', { class: 'stock-texte' }, el('strong', {}, r.nom)),
        el('span', { class: 'stock-valeur' }, valeur));
    };
    const contenu = el('div', { class: 'fiche-galaxie' },
      el('ul', { class: 'liste-stock' },
        RES_CARGO.map((id) => ligne(id, nombre(ex.cargaison[id] || 0))),
        ligne('carburant', `${ex.carburant}/${capaciteSoute()}`)),
      el('p', { class: 'texte-secondaire' }, T.cargaisonAide));
    ecrans.fenetre({ titre: T.cargaison, contenu, actions: [{ texte: TEXTES.phare.fermer, principal: true }] });
  }

  function ouvrirAide() {
    if (fenetreOuverte()) return;
    ecrans.fenetre({
      titre: TEXTES.console.aideTitre,
      contenu: el('div', { class: 'fiche-galaxie' }, el('p', {}, T.aideCommandes)),
      actions: [{ texte: TEXTES.phare.fermer, principal: true }],
    });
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
      e.expedition = null; // la contamination retombe à 0 avec elle ; la soute n'est pas gardée
    });
    partie.sauverMaintenant();
    terminer(bilan);
  }

  function majToucheAction() {
    const n = entree.nomTouche('interagir');
    toucheAction.textContent = n;
    bAction.setAttribute('aria-keyshortcuts', n);
    ihm.majTouches((id) => (['interagir', 'distorsion', 'zoomPlus', 'zoomMoins', 'stop', 'radar'].includes(id) ? entree.nomTouche(id) : ''));
  }

  // Ce qui avance avec le temps (pilotage, scanner, zone morte, radar, contamination).
  function logique(dt) {
    bouger(dt);
    scanner();
    majZoneMorte();
    verifierCoupure();
    majProximite();
    ex.dureeMs += dt * 1000;
    ex.contamination = Math.min(CONTAMINATION.max, ex.contamination + (CONTAMINATION.parMinute / 60) * dt);
    rafraichirContamination();
    tRadar += dt;
    if (tRadar >= (dist.engagee ? RADAR.intervalleDistorsion : RADAR.intervalle)) { tRadar = 0; balayer(); }
  }

  // --- Boucle -----------------------------------------------------------------------
  function image(dt) {
    if (!ex || partie.etat?.expedition !== ex) return;
    if (dt > 0 && mesurees < 600 && !document.hidden) {
      mesurees++;
      lentes += dt;
      if (mesurees % 120 === 0) {
        if (lentes / 120 > 1 / 45) rendu.reduireDensite();
        lentes = 0;
      }
    }
    if (rendu.dimensionner()) mesurerDecalage();
    if (!fenetreOuverte() && !document.hidden) logique(dt);
    tAnim += dt;
    ageImpulsion = Math.min(1, ageImpulsion + dt / RADAR.dureeImpulsion);
    suivreCamera(dt);
    majLointain();
    // Sauvegarde régulière de la position et du brouillard (l'écriture recopie l'état).
    tSauvegarde += dt * 1000;
    majBoutonDistorsion();
    if (tSauvegarde >= (dist.engagee ? DISTORSION.sauvegardeMs : SAUVEGARDE.intervalleExpeditionMs)) {
      tSauvegarde = 0;
      if (aSauver || Math.hypot(v.x - ex.x, v.y - ex.y) > 1) { aSauver = false; partie.programmer(); }
    }
    for (const o of scenePois) { const e = etatsPois[o.p.i]; o.etat = Math.min(2, e); o.visite = e === 3; }
    for (const o of sceneSorties) o.etat = etatsSorties[o.s.i];
    ihm.majEtat({ etat: etatVaisseau(), vitesse: TEXTES.console.vitesse.replace('{v}', nombre(Math.round(Math.hypot(v.vx, v.vy) / 10) * 10)) });
    tHorloge += dt;
    if (tHorloge > 0.5 || dt === 0) { tHorloge = 0; E.horlogeExp.textContent = horodate(true); }
    tMinicarte += dt;
    if (tMinicarte >= 1 / MINICARTE.frequence || dt === 0) {
      tMinicarte = 0;
      minicarte.dessiner({ x: v.x, y: v.y, angle: v.angle, pois: scenePois, sorties: sceneSorties, reperes: reperes.map((r) => r.ref), echos: echos.map((r) => r.ref), empreinte: rendu.empreinte(), zoneMorte });
    }
    rendu.dessiner({
      cam, champ, decalage, dt, moinsAnim: moinsAnim.matches, t: tAnim, vaisseau: v, trainee, rayonScanner: g.rayonScanner,
      cible: cible && !cible.objet ? cible : null,
      survol: cible?.objet ? cible.objet.ref : proche ? proche.ref : null,
      pois: scenePois, sorties: sceneSorties, lointain,
      impulsion: ageImpulsion < 1 && !moinsAnim.matches ? { age: ageImpulsion, rayon: radar().portee } : null,
      distorsion: { charge: dist.etat === 'charge' ? dist.charge : 0, intensite: dist.intensite, eclair: dist.eclair },
      vibration: DISTORSION.vibration,
    });
    majReperes();
  }

  let tHorloge = 0, tMinicarte = 0;
  function etatVaisseau() {
    const C = TEXTES.console;
    if (zoneMorte) return C.etatZoneMorte;
    if (dist.etat === 'charge') return C.etatCharge;
    if (dist.etat === 'active') return C.etatDistorsion;
    if (dist.etat === 'sortie') return C.etatSortie;
    if (croisiere > 0.5) return C.etatCroisiere;
    return Math.hypot(v.vx, v.vy) > 8 ? C.etatRoute : C.etatArret;
  }

  // --- Chargement du rendu 3D -----------------------------------------------------------
  function webglDisponible() {
    try {
      const c = document.createElement('canvas');
      return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
    } catch { return false; }
  }

  function preparerRendu() {
    if (rendu) return Promise.resolve(rendu);
    if (!chargementRendu) {
      chargementRendu = (async () => {
        if (!webglDisponible()) throw new Error('webgl');
        const [THREE, { EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { creerRendu3D }] = await Promise.all([
          import('three'),
          import('three/addons/postprocessing/EffectComposer.js'),
          import('three/addons/postprocessing/RenderPass.js'),
          import('three/addons/postprocessing/UnrealBloomPass.js'),
          import('three/addons/postprocessing/OutputPass.js'),
          import('./rendu3d.js'),
        ]);
        rendu = creerRendu3D(THREE, { EffectComposer, RenderPass, UnrealBloomPass, OutputPass }, {
          canvas, etiquettes: calqueEtiquettes, qualite: reglages.valeurs.qualite,
        });
        return rendu;
      })();
      chargementRendu.catch(() => { chargementRendu = null; });
    }
    return chargementRendu;
  }

  function afficherErreurRendu(erreur) {
    messageScene.hidden = false;
    messageScene.replaceChildren(
      el('h2', {}, TEXTES.console.webglTitre),
      el('p', {}, erreur?.message === 'webgl' ? TEXTES.console.webglTexte : TEXTES.console.chargementEchec),
      el('button', { class: 'bouton', type: 'button', onclick: () => ecrans.afficher('phare') }, TEXTES.console.retourPhare),
    );
  }

  return {
    element,
    // Pour les essais automatiques.
    get etat() {
      if (!g || !ex) return null;
      return {
        x: v.x, y: v.y, vx: v.vx, vy: v.vy, angle: v.angle, vitesse: Math.hypot(v.vx, v.vy), croisiere,
        distorsion: dist.etat, intensiteDistorsion: dist.intensite, morceauxBrouillard: brouillard.nombreMorceaux,
        cible: cible ? { x: cible.x, y: cible.y, objet: cible.objet ? `${cible.objet.genre}${cible.objet.ref.i}` : null, radar: cible.radar ? `${cible.radar.genre}${cible.radar.ref.i}` : null } : null,
        graine: g.graine, profondeur: g.profondeur, nom: g.nom, taille: g.taille.id, particularite: g.particularite.id, rayon: g.rayon,
        rayonScanner: g.rayonScanner, zoom: rendu.zoom, qualite: rendu.qualite, distanceCamera: rendu.distance, mesures: rendu.mesures, champ, champVise, densite: rendu.densite, decorEnCache: rendu.decorEnCache,
        cam: { ...cam }, zoneMorte, lointain: { ...lointain },
        reperes: reperes.map((r) => `${r.genre}${r.ref.i}`), echos: echos.map((r) => `sortie${r.ref.i}`), repereGalaxie: Boolean(repereGalaxie),
        pois: g.pois.map((p) => ({ i: p.i, type: p.type, x: p.x, y: p.y, etat: etatsPois[p.i] })),
        sorties: g.sorties.map((s) => ({ i: s.i, type: s.type, x: s.x, y: s.y, etat: etatsSorties[s.i], destination: s.destination })),
        casesVues: brouillard.vues,
        contamination: ex.contamination, cargaison: { ...ex.cargaison }, carburant: ex.carburant, capacite: capaciteSoute(),
        proche: proche ? `${proche.genre}${proche.ref.i}` : null,
      };
    },
    versEcran: (x, y) => {
      const e = rendu.versEcran(x, y);
      const r = carte.getBoundingClientRect();
      return { x: e.x + r.left, y: e.y + r.top };
    },
    // Essais de fluidité : calcule et dessine une image (sans faire avancer le temps).
    mesurerImage() { image(0); },
    // Essais : fait avancer le jeu de n pas de dt secondes, sans dessiner (longs trajets).
    simuler(dt, n = 1) { for (let k = 0; k < n && !fenetreOuverte(); k++) logique(dt); },
    // Essais : comme le bouton de distorsion.
    basculerDistorsion() { basculerDistorsion(); },
    // Essais : taille de la sauvegarde du brouillard (caractères).
    get tailleTrace() { return brouillard.encoder().length; },
    // Essais et captures : lève tout le brouillard.
    revelerTout() { brouillard.reveler(v.x, v.y, 12000); },
    // Essais : sonde du brouillard (case vue ?) et de la sauvegarde du trajet.
    vu: (x, y) => brouillard.vu(x, y),
    // Essais : place le vaisseau directement (sans passer par le pilotage).
    teleporter(x, y) {
      v.x = x; v.y = y; v.vx = 0; v.vy = 0; croisiere = 0; trainee = []; dist.arreter();
      ecartCam.x = 0; ecartCam.y = 0;
      cam.x = x; cam.y = y; cible = null; scanner(true);
      viderReperes(); tRadar = RADAR.intervalle;
    },
    // Essais et captures : identifie (et rend visibles) les objets à moins de r du vaisseau.
    identifierPres(r) {
      for (const p of g.pois) if (Math.hypot(p.x - v.x, p.y - v.y) < r && etatsPois[p.i] < 2) etatsPois[p.i] = 2;
      for (const s of g.sorties) if (Math.hypot(s.x - v.x, s.y - v.y) < r) { etatsSorties[s.i] = 2; sortiesProches.add(s.i); }
      aSauver = true;
    },
    // Essais : lance un balayage radar tout de suite.
    balayer() { balayer(); },

    entrer() {
      if (!partie.etat?.expedition) { ecrans.afficher('phare'); return; }
      fond.mode('expedition');
      enCours = true;
      const j = ++jeton;
      messageScene.hidden = false;
      messageScene.replaceChildren(el('p', { class: 'exp-chargement' }, TEXTES.console.chargement));
      preparerRendu().then(() => {
        if (j !== jeton || !enCours) return;
        messageScene.hidden = true;
        demarrer();
      }, (erreur) => {
        if (j !== jeton || !enCours) return;
        afficherErreurRendu(erreur);
      });
    },
    // Essais : le rendu 3D est prêt et la boucle tourne.
    get pret() { return Boolean(stop); },
    get rendu() { return rendu; },
    sortir() {
      enCours = false;
      jeton++;
      messageScene.hidden = true;
      if (!stop) return;
      fermerExpedition();
    },
  };

  function demarrer() {
    {
      charger();
      rafraichirContamination();
      majToucheAction();
      champ = champVise = bornerChamp(reglages.valeurs.champ);
      zoomer(1);
      joystick = entree.creerJoystick(carte);
      retirerDesignation = entree.surDesignation(carte, designer);
      retirerAvant = partie.avantEcriture(synchroniser);
      retraits.push(
        entree.surAction('valider', (e) => {
          if (document.activeElement === carte || document.activeElement === document.body) { e.preventDefault(); examinerProche(); }
        }),
        entree.surAction('interagir', (e) => { e.preventDefault(); examinerProche(); }),
        entree.surAction('distorsion', (e) => { e.preventDefault(); basculerDistorsion(); }),
        entree.surAction('zoomPlus', (e) => { e.preventDefault(); zoomer(CAMERA.pas); }),
        entree.surAction('zoomMoins', (e) => { e.preventDefault(); zoomer(1 / CAMERA.pas); }),
        entree.surZoom(carte, (f) => zoomer(f), CAMERA.molette),
        entree.surAction('stop', (e) => { e.preventDefault(); arreter(); }),
        entree.surAction('radar', (e) => { e.preventDefault(); tRadar = 0; balayer(); }),
        reglages.surChangement((cle) => {
          if (cle === 'touches') majToucheAction();
          if (cle === 'qualite') { rendu.changerQualite(reglages.valeurs.qualite); lentes = 0; mesurees = 0; }
        }),
      );
      tSauvegarde = 0;
      rendu.dimensionner();
      mesurerDecalage();
      cam.x = v.x; cam.y = v.y;
      ecartCam.x = 0; ecartCam.y = 0;
      majBoutonDistorsion();
      stop = horloge.chaqueImage((dt) => image(dt));
    }
  }

  function fermerExpedition() {
    {
      stop?.(); stop = null;
      joystick?.detruire(); joystick = null;
      retirerDesignation?.(); retirerDesignation = null;
      while (retraits.length) retraits.pop()();
      clearTimeout(minuterieBandeau);
      bandeau.classList.remove('visible');
      obstacleBandeau = null;
      if (minuterieZoom) { clearTimeout(minuterieZoom); minuterieZoom = null; reglages.changer('champ', Math.round(champVise)); }
      viderReperes();
      if (ex && partie.etat?.expedition === ex) partie.sauverMaintenant();
      retirerAvant?.(); retirerAvant = null;
      ex = null;
    }
  }
}
