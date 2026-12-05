// Sauvegarde de la partie.
//
// État de partie = données pures (aucun objet DOM). Lecture : partie.etat. Toute
// modification passe par partie.modifier(fn) : fn change l'état, puis les abonnés de
// partie.surChangement(fn) sont prévenus et une sauvegarde automatique est programmée.
//
// Stockage : localStorage, clé CLE, avec une copie de la sauvegarde précédente (CLE_SECOURS)
// relue si la principale est illisible. Chaque sauvegarde porte un numéro de version ;
// migrer() fait passer les anciennes versions à la version actuelle, étape par étape.
// Écriture : peu après chaque changement, toutes les 30 s (pour l'heure de l'appareil),
// et quand la page passe en arrière-plan ou se ferme.
//
// Code d'export : « EPAVE<version>-<base64 url du JSON>-<somme de contrôle> ».

import { RESSOURCES_DEPART, SAUVEGARDE } from '../data/regles.js';
import { MODULES } from '../data/modules.js';
import { horloge } from './horloge.js';
import { metaGalaxie } from './galaxie.js';
import { capaciteSoute } from './vaisseau.js';
import { RAYONS_E2, RAYONS_E2B, ZONE_MORTE } from '../data/galaxies.js';

export const VERSION_SAUVEGARDE = 4;
const CLE = 'epave.partie';
const CLE_SECOURS = 'epave.partie.secours';

// Migrations : MIGRATIONS[n] transforme une sauvegarde de version n en version n + 1.
// v1 (E1) -> v2 (E2) : ajout de l'expédition en cours (aucune en E1).
// v2 (E2) -> v3 (E2b) : le carburant quitte les réserves du Phare pour la soute du vaisseau
//   (remplie) ; une expédition en cours est gardée (graine, cargaison, contamination, durée),
//   mais sa galaxie a été agrandie et ses points d'intérêt replacés : le vaisseau garde sa
//   place relative (même fraction du rayon), la carte est à redécouvrir (brouillard et états
//   remis à zéro, note affichée au chargement).
// v3 (E2b) -> v4 (E2c) : galaxies immenses (rayons x 31 à x 94), points d'intérêt regroupés en
//   amas et brouillard sauvegardé comme un trajet. Même principe : le vaisseau garde sa place
//   relative dans la galaxie (même fraction du rayon), graine, cargaison, soute,
//   contamination et durée sont gardées ; la carte (brouillard, points vus et visités) est à
//   redécouvrir : remise à l'échelle, l'ancien brouillard couvrirait des bandes de 60 km de
//   large sans aucun point connu dedans, et les points d'intérêt ont tous changé de place.
//   Une position dans la zone morte reste à la même distance du bord.
const MIGRATIONS = {
  1: (d) => ({ ...d, expedition: null }),
  2: (d) => {
    const ressources = { ...(d.ressources || {}) };
    delete ressources.carburant;
    let expedition = d.expedition && typeof d.expedition === 'object' ? { ...d.expedition } : null;
    if (expedition) {
      const cargaison = { ...(expedition.cargaison || {}) };
      delete cargaison.carburant;
      let x = Number(expedition.x), y = Number(expedition.y);
      const graine = Number(expedition.graine);
      if (Number.isInteger(graine) && graine > 0 && Number.isFinite(x) && Number.isFinite(y)) {
        const taille = metaGalaxie(graine).taille;
        const k = (RAYONS_E2B[taille.id] || taille.rayon) / (RAYONS_E2[taille.id] || taille.rayon); // vers les rayons d'E2b (v3)
        x *= k; y *= k;
      }
      expedition = { ...expedition, x, y, cargaison, carburant: capaciteSoute(), brouillard: '', pois: '', sorties: '', note: 'migreeE2' };
    }
    return { ...d, ressources, expedition };
  },
  3: (d) => {
    let expedition = d.expedition && typeof d.expedition === 'object' ? { ...d.expedition } : null;
    if (expedition) {
      let x = Number(expedition.x), y = Number(expedition.y);
      const graine = Number(expedition.graine);
      if (Number.isInteger(graine) && graine > 0 && Number.isFinite(x) && Number.isFinite(y)) {
        const taille = metaGalaxie(graine).taille;
        const ancien = RAYONS_E2B[taille.id] || taille.rayon;
        const r = Math.hypot(x, y);
        // Dans la galaxie : même fraction du rayon ; dans la zone morte : même écart au bord.
        const nr = r <= ancien ? (r * taille.rayon) / ancien : taille.rayon + (r - ancien);
        if (r > 0) { x *= nr / r; y *= nr / r; }
      }
      expedition = { ...expedition, x, y, brouillard: '', pois: '', sorties: '', note: 'migreeE2b' };
    }
    return { ...d, expedition };
  },
};

const abonnes = new Set();
let minuterie = null;
let surErreur = () => {};

function nouvelEtat() {
  const maintenant = horloge.maintenant();
  const modules = {};
  for (const m of MODULES) modules[m.id] = { construit: m.cout === 0 };
  return {
    version: VERSION_SAUVEGARDE,
    creeLe: maintenant,
    derniereHeure: maintenant,
    tempsJeuMs: 0,
    ressources: { ...RESSOURCES_DEPART },
    modules,
    heros: { niveau: 1, experience: 0 },
    expeditions: 0,
    expedition: null,
  };
}

function migrer(donnees) {
  let v = Number(donnees.version) || 1;
  if (v > VERSION_SAUVEGARDE) throw new Error('Sauvegarde venant d\'une version plus récente du jeu.');
  while (v < VERSION_SAUVEGARDE) {
    const etape = MIGRATIONS[v];
    if (!etape) throw new Error(`Migration manquante depuis la version ${v}.`);
    donnees = etape(donnees);
    v += 1;
    donnees.version = v;
  }
  return donnees;
}

// Complète les champs manquants et corrige les valeurs impossibles.
function valider(d) {
  if (!d || typeof d !== 'object') throw new Error('Sauvegarde vide.');
  const base = nouvelEtat();
  const entier = (x, defaut) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Math.floor(Number(x)) : defaut);
  const res = {};
  for (const id of Object.keys(base.ressources)) res[id] = entier(d.ressources?.[id], base.ressources[id]);
  const modules = {};
  for (const m of MODULES) modules[m.id] = { construit: Boolean(d.modules?.[m.id]?.construit ?? base.modules[m.id].construit) };
  return {
    version: VERSION_SAUVEGARDE,
    creeLe: entier(d.creeLe, base.creeLe),
    derniereHeure: entier(d.derniereHeure, base.derniereHeure),
    tempsJeuMs: entier(d.tempsJeuMs, 0),
    ressources: res,
    modules,
    heros: { niveau: Math.max(1, entier(d.heros?.niveau, 1)), experience: entier(d.heros?.experience, 0) },
    expeditions: entier(d.expeditions, 0),
    expedition: validerExpedition(d.expedition),
  };
}

// Expédition en cours (E2, E2b, E2c) : graine, profondeur, position (n'importe où, zone morte
// comprise, jusqu'à ZONE_MORTE.limiteMonde), brouillard (trajet du scanner, brouillard.js), états des points d'intérêt
// et des sorties (un chiffre par point), cargaison, soute de carburant, contamination, durée.
// Les longueurs exactes sont revérifiées contre la galaxie régénérée (expedition.js).
function validerExpedition(x) {
  if (!x || typeof x !== 'object') return null;
  const n = (v, defaut = 0) => (Number.isFinite(Number(v)) ? Number(v) : defaut);
  const graine = n(x.graine, NaN);
  if (!Number.isInteger(graine) || graine <= 0 || graine > 0xffffffff) return null;
  const cargaison = {};
  for (const id of Object.keys(RESSOURCES_DEPART)) cargaison[id] = Math.max(0, Math.floor(n(x.cargaison?.[id])));
  const chiffres = (t) => (typeof t === 'string' && /^[0-3]*$/.test(t) ? t : '');
  const L = ZONE_MORTE.limiteMonde;
  const coord = (c) => Math.min(L, Math.max(-L, n(c)));
  return {
    graine,
    profondeur: Math.max(1, Math.floor(n(x.profondeur, 1))),
    x: coord(x.x), y: coord(x.y), angle: n(x.angle),
    brouillard: typeof x.brouillard === 'string' ? x.brouillard : '',
    pois: chiffres(x.pois),
    sorties: chiffres(x.sorties),
    cargaison,
    carburant: Math.min(capaciteSoute(), Math.max(0, Math.floor(n(x.carburant, capaciteSoute())))),
    contamination: Math.min(100, Math.max(0, n(x.contamination))),
    dureeMs: Math.max(0, n(x.dureeMs)),
    commenceLe: Math.max(0, n(x.commenceLe)),
    ...(x.note === 'migreeE2' || x.note === 'migreeE2b' ? { note: x.note } : {}),
  };
}

function lire(cle) {
  try {
    const brut = localStorage.getItem(cle);
    if (!brut) return null;
    return valider(migrer(JSON.parse(brut)));
  } catch (e) {
    console.warn('Sauvegarde illisible :', cle, e.message);
    return null;
  }
}

const avantEcriture = new Set();

function ecrire() {
  if (!partie.etat) return false;
  for (const fn of [...avantEcriture]) fn(partie.etat);
  partie.etat.derniereHeure = horloge.maintenant();
  try {
    const precedente = localStorage.getItem(CLE);
    if (precedente) localStorage.setItem(CLE_SECOURS, precedente);
    localStorage.setItem(CLE, JSON.stringify(partie.etat));
    return true;
  } catch (e) {
    surErreur(e);
    return false;
  }
}

// --- Code d'export -------------------------------------------------------------------

function sommeControle(texte) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0').slice(0, 6);
}

function versBase64(texte) {
  let bin = '';
  for (const o of new TextEncoder().encode(texte)) bin += String.fromCharCode(o);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function depuisBase64(b64) {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(norm + '='.repeat((4 - (norm.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

// --- API ---------------------------------------------------------------------------

export const partie = {
  etat: null,

  existe() {
    return Boolean(lire(CLE) || lire(CLE_SECOURS));
  },

  // Sauvegarde enregistrée (lue sans la charger), ou null.
  apercu() {
    return lire(CLE) || lire(CLE_SECOURS);
  },

  // Renvoie l'horodatage de la dernière sauvegarde, ou null.
  derniereHeureEnregistree() {
    const d = lire(CLE) || lire(CLE_SECOURS);
    return d ? d.derniereHeure : null;
  },

  charger() {
    partie.etat = lire(CLE) || lire(CLE_SECOURS);
    if (partie.etat) signaler();
    return partie.etat;
  },

  nouvelle() {
    partie.etat = nouvelEtat();
    localStorage.removeItem(CLE_SECOURS);
    ecrire();
    signaler();
    return partie.etat;
  },

  modifier(fn) {
    if (!partie.etat) return;
    fn(partie.etat);
    signaler();
    partie.programmer();
  },

  programmer() {
    clearTimeout(minuterie);
    minuterie = setTimeout(ecrire, SAUVEGARDE.delaiApresChangementMs);
  },

  sauverMaintenant() {
    clearTimeout(minuterie);
    return ecrire();
  },

  surChangement(fn) {
    abonnes.add(fn);
    return () => abonnes.delete(fn);
  },

  // fn(etat) est appelée juste avant chaque écriture : l'expédition y recopie sa position
  // et son brouillard, qui changent trop souvent pour passer par modifier().
  avantEcriture(fn) {
    avantEcriture.add(fn);
    return () => avantEcriture.delete(fn);
  },

  surErreurEcriture(fn) {
    surErreur = fn;
  },

  exporterCode() {
    if (!partie.etat) return null;
    for (const fn of [...avantEcriture]) fn(partie.etat);
    partie.etat.derniereHeure = horloge.maintenant();
    const json = JSON.stringify(partie.etat);
    return `EPAVE${VERSION_SAUVEGARDE}-${versBase64(json)}-${sommeControle(json)}`;
  },

  // Renvoie { ok: true } ou { ok: false, erreur: 'message pour le joueur' }.
  importerCode(code) {
    const propre = String(code || '').replace(/\s+/g, '');
    const m = /^EPAVE(\d+)-([A-Za-z0-9_-]+)-([0-9a-f]{6})$/.exec(propre);
    if (!m) return { ok: false, erreur: "Ce texte n'est pas un code de sauvegarde d'Épave." };
    let json;
    try { json = depuisBase64(m[2]); } catch { return { ok: false, erreur: 'Code abîmé : impossible de le lire.' }; }
    if (sommeControle(json) !== m[3]) return { ok: false, erreur: 'Code incomplet ou modifié. Vérifiez la copie.' };
    try {
      partie.etat = valider(migrer(JSON.parse(json)));
    } catch (e) {
      return { ok: false, erreur: e.message };
    }
    ecrire();
    signaler();
    return { ok: true };
  },

  // Ajoute le temps passé en jeu (appelé par la boucle).
  compterTemps(ms) {
    if (partie.etat) partie.etat.tempsJeuMs += ms;
  },
};

function signaler() {
  for (const fn of [...abonnes]) fn(partie.etat);
}

// Sauvegarde de fond et à la fermeture.
let cumul = 0;
horloge.chaqueImage((dt) => {
  if (!partie.etat || document.hidden) return;
  partie.compterTemps(dt * 1000);
  cumul += dt * 1000;
  if (cumul >= SAUVEGARDE.intervalleFondMs) { cumul = 0; ecrire(); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) partie.sauverMaintenant(); });
window.addEventListener('pagehide', () => partie.sauverMaintenant());
