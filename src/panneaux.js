// Panneaux des points d'intérêt et des sorties (étape E2), ouverts par expedition.js.
//
// - ouvrirPanneauPoi(p, api) : planète (« Sonder »), signal (événement à choix), et pour
//   épave, nid, nid-mère, marchand, anomalie : description et étape à venir.
// - ouvrirPanneauSortie(s, api) : ce que le scanner lit de la destination. Pas de saut en E2.
// api (fourni par expedition.js) : galaxie, contamination, carburant, capaciteSoute(),
// etatPoi(i), marquerVisite(p), ajouterCargaison(res) -> changements réels (le carburant va
// dans la soute ; le surplus perdu est dans .perdu), changerContamination(n), reveler(x, y).
// Le bouton « Sonder » répond aussi à la touche Interagir (data-touche, entree.js) et l'affiche.
//
// Tout est tiré de la graine du point d'intérêt : recharger la page ne change ni la
// description, ni l'événement d'un signal, ni le butin d'une planète (sauf l'effet de la
// contamination, qui dépend du moment où l'on sonde).

import { el, svg } from './outils.js';
import { ecrans } from './ecrans.js';
import { creerAlea, deriver } from './alea.js';
import { creerSprites, dessinerSortie } from './dessins.js';
import { ICONES } from './icones.js';
import { entree } from './entree.js';
import { RESSOURCES } from '../data/ressources.js';
import { TEXTES } from '../data/textes.js';
import { TYPES_POI, SORTIES, BUTIN_PLANETE, CONTAMINATION } from '../data/galaxies.js';
import { SIGNAUX, PLANETE_EVENEMENTS, DESCRIPTIONS, A_VENIR, SORTIES_TEXTES } from '../data/evenements.js';

const T = TEXTES.panneaux;
let sprites = null;

function vignette(dessin) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const c = el('canvas', { class: 'panneau-vignette', 'aria-hidden': 'true', width: 64 * dpr, height: 64 * dpr });
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  dessin(x);
  return c;
}

function vignettePoi(type) {
  sprites ??= creerSprites(Math.min(window.devicePixelRatio || 1, 2));
  const s = sprites[type];
  return vignette((x) => {
    if (type === 'nidmere') x.drawImage(sprites.halo, -16, -16, 96, 96);
    const t = s.taille * (type === 'nidmere' ? 1 : 1.3);
    x.drawImage(s, 32 - t / 2, 32 - t / 2, t, t);
  });
}

// En-tête : vignette, petite ligne descriptive (facultative), nom en gros, étiquette.
function entete(vig, titre, sousTitre, etiquette) {
  return el('div', { class: 'panneau-tete' }, vig,
    el('div', { class: 'panneau-titres' },
      sousTitre ? el('span', { class: 'panneau-type' }, sousTitre) : null,
      el('strong', { class: 'panneau-nom' }, titre)),
    etiquette ? el('span', { class: `etiquette ${etiquette.classe}` }, etiquette.texte) : null);
}

function choisirTexte(liste, graine) {
  return liste[deriver(graine, 1) % liste.length];
}

const nomRessource = (id) => RESSOURCES.find((r) => r.id === id)?.nom || id;

// Liste des effets d'un résultat, pour le joueur. faits.perdu : carburant perdu, soute pleine.
function listeEffets(faits, contamination, revele, capacite = 0) {
  const lignes = [];
  for (const [id, q] of Object.entries(faits)) {
    lignes.push(el('li', { class: q > 0 ? 'effet-gain' : 'effet-perte' },
      svg(ICONES[id], 'viewBox="0 0 24 24" class="icone"'),
      `${q > 0 ? '+' : '−'}${Math.abs(q)} ${nomRessource(id).toLowerCase()}`));
  }
  if (contamination) {
    lignes.push(el('li', { class: contamination > 0 ? 'effet-perte' : 'effet-gain' },
      `${T.contamination} ${contamination > 0 ? '+' : '−'}${Math.abs(contamination)}`));
  }
  if (faits.perdu > 0) {
    lignes.push(el('li', { class: 'effet-perte' }, svg(ICONES.carburant, 'viewBox="0 0 24 24" class="icone"'),
      (faits.perdu > 1 ? T.soutePleines : T.soutePleine).replaceAll('{c}', capacite).replace('{n}', faits.perdu)));
  }
  if (revele) lignes.push(el('li', { class: 'effet-neutre' }, `${T.revele} : ${revele.type === 'planete' ? revele.nom : TYPES_POI[revele.type].nom.toLowerCase()}.`));
  if (!lignes.length) return null;
  return el('ul', { class: 'liste-effets', 'aria-label': T.effets }, lignes);
}

// Ouvre un panneau dont le contenu peut être remplacé (étapes successives).
// montrer(gauche, droite) : deux listes de nœuds ; l'une sous l'autre sur un écran étroit,
// côte à côte sur un téléphone couché (récit à gauche, données et boutons à droite).
function panneau(titre) {
  const corps = el('div', { class: 'panneau' });
  const fermer = ecrans.fenetre({ titre, contenu: corps, classe: 'fenetre-panneau' });
  const montrer = (gauche, droite) => {
    const col = (classe, l) => el('div', { class: classe }, ...l.flat().filter(Boolean));
    corps.replaceChildren(col('panneau-g', gauche), col('panneau-d', droite));
    const f = corps.querySelector('[data-focus-fenetre]');
    f?.focus({ preventScroll: true });
  };
  return { fermer, montrer };
}

function boutons(liste, classe = '') {
  return el('div', { class: `panneau-boutons ${classe}` }, liste.map((b, k) => el('button', {
    class: `bouton ${b.principal ? 'bouton-principal' : ''} ${b.choix ? 'bouton-choix' : ''}`,
    type: 'button',
    'data-focus-fenetre': (b.principal || (b.choix && k === 0)) ? '' : undefined,
    'data-touche': b.touche,
    'aria-keyshortcuts': b.touche ? entree.nomTouche(b.touche) : undefined,
    onclick: b.action,
  }, b.texte, b.touche ? el('kbd', { class: 'touche-clavier', 'aria-hidden': 'true' }, entree.nomTouche(b.touche)) : null)));
}

// --- Planète ---------------------------------------------------------------------------

function sonder(p, api) {
  const g = api.galaxie;
  const a = creerAlea(deriver(p.graine, 2));
  const part = g.particularite;
  const mult = part.butin * (1 + (api.contamination / CONTAMINATION.max) * CONTAMINATION.bonusButinMax);
  const multiplier = (res = {}) => {
    const r = {};
    // Le carburant ne suit pas les multiplicateurs : c'est un plein, pas du butin.
    for (const [id, q] of Object.entries(res)) r[id] = q > 0 && id !== 'carburant' ? Math.max(1, Math.round(q * mult)) : q;
    return r;
  };
  if (a() < BUTIN_PLANETE.chanceEvenement) {
    const ev = a.choisir(PLANETE_EVENEMENTS);
    return { texte: ev.texte, ressources: multiplier(ev.ressources), contamination: ev.contamination || 0, mult };
  }
  if (a() < part.chanceVide) return { texte: T.planeteVide, ressources: {}, contamination: 0, mult };
  const B = BUTIN_PLANETE;
  const res = { ferraille: a.entier(...B.ferraille), echantillons: a.entier(...B.echantillons) };
  if (a() < B.donnees.chance) res.donnees = a.entier(...B.donnees.quantite);
  if (a() < B.carburant.chance) res.carburant = a.entier(...B.carburant.quantite);
  return { texte: T.planeteButin, ressources: multiplier(res), contamination: 0, mult };
}

function panneauPlanete(p, api) {
  const { montrer, fermer } = panneau(TYPES_POI.planete.nom);
  const description = el('p', {}, choisirTexte(DESCRIPTIONS.planete, p.graine));
  const visitee = api.etatPoi(p.i) === 3;
  const tete = (fait) => entete(vignettePoi('planete'), p.nom, T.sousTitres.planete,
    fait ? { texte: T.sondee, classe: 'etiquette-ok' } : null);
  if (visitee) {
    montrer([tete(true), description], [el('p', { class: 'texte-secondaire' }, T.dejaSondee),
      boutons([{ texte: T.fermer, principal: true, action: fermer }])]);
    return;
  }
  const bonus = Math.round((api.contamination / CONTAMINATION.max) * CONTAMINATION.bonusButinMax * 100);
  montrer([tete(false), description], [
    el('p', { class: 'texte-secondaire' }, T.sonderAide, bonus >= 1 ? ` ${T.bonusContamination.replace('{n}', bonus)}` : ''),
    boutons([
      { texte: T.sonder, principal: true, touche: 'interagir', action: () => {
        if (api.etatPoi(p.i) === 3) return; // double appui : déjà sondée
        const r = sonder(p, api);
        const faits = api.ajouterCargaison(r.ressources);
        if (r.contamination) api.changerContamination(r.contamination);
        api.marquerVisite(p);
        const enCargaison = Object.keys(faits).some((id) => id !== 'carburant');
        montrer([tete(true), el('p', {}, r.texte)], [listeEffets(faits, r.contamination, null, api.capaciteSoute()),
          enCargaison ? el('p', { class: 'texte-secondaire' }, T.versCargaison) : null,
          'carburant' in r.ressources ? el('p', { class: 'texte-secondaire' }, T.versSoute) : null,
          boutons([{ texte: T.continuer, principal: true, action: fermer }])]);
      } },
      { texte: T.plusTard, action: fermer },
    ])]);
}

// --- Signal ----------------------------------------------------------------------------

function evenementSignal(p, g) {
  const signaux = g.pois.filter((q) => q.type === 'signal');
  const k = signaux.indexOf(p);
  return SIGNAUX[(deriver(g.graine, 7) + k) % SIGNAUX.length];
}

function panneauSignal(p, api) {
  const ev = evenementSignal(p, api.galaxie);
  const { montrer, fermer } = panneau(TYPES_POI.signal.nom);
  const tete = (fait) => entete(vignettePoi('signal'), ev.titre, T.sousTitres.signal,
    fait ? { texte: T.traite, classe: 'etiquette-ok' } : null);
  if (api.etatPoi(p.i) === 3) {
    montrer([tete(true)], [el('p', { class: 'texte-secondaire' }, T.signalTu),
      boutons([{ texte: T.fermer, principal: true, action: fermer }])]);
    return;
  }
  montrer([tete(false), el('p', { class: 'panneau-recit' }, ev.texte)], [
    boutons([
      ...ev.choix.map((c) => ({ texte: c.texte, choix: true, action: () => {
        if (api.etatPoi(p.i) === 3) return; // double appui : déjà traité
        const r = c.resultat;
        const faits = api.ajouterCargaison(r.ressources);
        if (r.contamination) api.changerContamination(r.contamination);
        const revele = r.reveler ? api.reveler(p.x, p.y) : null;
        api.marquerVisite(p);
        montrer([tete(true), el('p', { class: 'panneau-choix-fait' }, c.texte),
          el('p', { class: 'panneau-recit' }, r.texte)], [
          listeEffets(faits, r.contamination, revele, api.capaciteSoute()),
          r.reveler && !revele ? el('p', { class: 'texte-secondaire' }, T.rienARevele) : null,
          boutons([{ texte: T.continuer, principal: true, action: fermer }])]);
      } })),
    ], 'panneau-boutons-choix'),
    boutons([{ texte: T.plusTard, action: fermer }])]);
}

// --- Autres points d'intérêt -----------------------------------------------------------

function panneauDescriptif(p, api) {
  const type = TYPES_POI[p.type];
  const dejaVu = api.etatPoi(p.i) === 3;
  api.marquerVisite(p);
  const { montrer, fermer } = panneau(type.nom);
  montrer([
    entete(vignettePoi(p.type), T.sousTitres[p.type], null, dejaVu ? { texte: T.visite, classe: 'etiquette-ok' } : null),
    el('p', {}, choisirTexte(DESCRIPTIONS[p.type], p.graine))], [
    p.type === 'nidmere' ? el('p', { class: 'texte-secondaire' }, T.nidmereAide) : null,
    el('div', { class: 'encart' }, el('p', {}, el('strong', {}, `${T.aVenir} : `), A_VENIR[p.type])),
    boutons([{ texte: T.fermer, principal: true, action: fermer }])]);
}

export function ouvrirPanneauPoi(p, api) {
  if (p.type === 'planete') return panneauPlanete(p, api);
  if (p.type === 'signal') return panneauSignal(p, api);
  return panneauDescriptif(p, api);
}

// --- Sorties ---------------------------------------------------------------------------

export function ouvrirPanneauSortie(s, api) {
  const type = SORTIES.types[s.type];
  const dest = s.destination;
  const { montrer, fermer } = panneau(type.nom);
  sprites ??= creerSprites(Math.min(window.devicePixelRatio || 1, 2));
  const vig = vignette((x) => dessinerSortie(x, sprites, s.type, 32, 32, 22, 1.3));
  const ligne = (a, b) => el('li', {}, el('span', { class: 'texte-secondaire' }, a), el('strong', {}, b));
  montrer([
    entete(vig, T.versProfondeur.replace('{n}', dest.profondeur), T.sortie, null),
    el('p', {}, SORTIES_TEXTES[s.type]),
    el('div', { class: 'encart' }, el('p', {}, el('strong', {}, `${T.aVenir} : `), T.sautE3))], [
    el('p', { class: 'panneau-lecture' }, T.lectureScanner),
    el('ul', { class: 'liste-faits' },
      ligne(T.destination, dest.nom),
      ligne(T.profondeur, `${dest.profondeur}${type.saut > 1 ? ` (${T.sautDouble})` : ''}`),
      ligne(T.taille, dest.taille.nom),
      ligne(T.particularite, dest.particularite.nom)),
    el('p', { class: 'texte-secondaire' }, dest.particularite.resume),
    boutons([{ texte: T.fermer, principal: true, action: fermer }])]);
}
