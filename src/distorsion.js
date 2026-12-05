// Moteur de distorsion du vaisseau (E2c) : traverser vite une galaxie immense. Gratuit (le
// carburant reste réservé aux sauts). Module pur : aucune dépendance au DOM.
//
// const d = creerDistorsion() ; états : 'arret' | 'charge' | 'active' | 'sortie'.
// - d.lancer() : commence la charge (DISTORSION.charge secondes) ; sans effet si déjà lancée.
// - d.couper() : pendant la charge, l'annule ; en distorsion, commence la sortie (on ne
//   freine pas net : la vitesse retombe en DISTORSION.deceleration jusqu'à la croisière).
// - d.basculer() : lancer ou couper (bouton, touche).
// - d.arreter() : arrêt immédiat (amarrage, panneau ouvert, téléportation des essais).
// - d.avancer(dt, v, dir, reste) : à chaque image. v = { x, y, vx, vy, angle } (modifié en
//   place en distorsion et en sortie) ; dir = { x, y } direction voulue (commandes ou
//   destination), ou null ; reste = distance avant la destination (Infinity sans destination).
//   Renvoie true si la distorsion a déplacé le vaisseau (sinon : pilotage normal, y compris
//   pendant la charge). En distorsion, le cap tourne doucement vers dir (DISTORSION.virage) ;
//   à l'approche d'une destination, la sortie commence d'elle-même pour finir à
//   DISTORSION.arrivee unités, en croisière. d.vientDeSortir : vrai à l'image où la
//   distorsion rend la main (le pilotage normal reprend en pleine croisière).
// - d.charge (0 à 1, pendant la charge), d.intensite (0 à 1 : part de la pleine vitesse),
//   d.eclair (0 à 1 : onde brève au départ), d.etat.

import { DISTORSION, VAISSEAU } from '../data/galaxies.js';

export const VITESSE_CROISIERE = VAISSEAU.vitesseMax * VAISSEAU.croisiere.multiplicateur;

export function creerDistorsion() {
  const D = DISTORSION;
  const d = {
    etat: 'arret', charge: 0, intensite: 0, eclair: 0, vientDeSortir: false,

    get engagee() { return d.etat === 'active' || d.etat === 'sortie'; },

    lancer() {
      if (d.etat === 'arret') { d.etat = 'charge'; d.charge = 0; return true; }
      if (d.etat === 'sortie') { d.etat = 'active'; return true; } // relancée pendant la sortie
      return false;
    },

    couper() {
      if (d.etat === 'charge') { d.etat = 'arret'; d.charge = 0; return true; }
      if (d.etat === 'active') { d.etat = 'sortie'; return true; }
      return false;
    },

    basculer() {
      return d.etat === 'charge' || d.etat === 'active' ? (d.couper(), 'coupee') : (d.lancer(), 'lancee');
    },

    arreter() { d.etat = 'arret'; d.charge = 0; d.intensite = 0; d.eclair = 0; },

    avancer(dt, v, dir, reste = Infinity) {
      d.vientDeSortir = false;
      d.eclair = Math.max(0, d.eclair - dt / 0.6);
      if (d.etat === 'arret') { d.intensite = 0; return false; }
      if (d.etat === 'charge') {
        d.charge = Math.min(1, d.charge + dt / D.charge);
        if (d.charge >= 1) { d.etat = 'active'; d.charge = 0; d.eclair = 1; }
        return false;
      }
      let s = Math.hypot(v.vx, v.vy);
      let cap = s > 5 ? Math.atan2(v.vy, v.vx) : v.angle;
      if (dir && (dir.x || dir.y)) {
        let diff = Math.atan2(dir.y, dir.x) - cap;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const max = D.virage * dt * (d.etat === 'sortie' ? 2 : 1);
        cap += Math.max(-max, Math.min(max, diff));
      }
      if (d.etat === 'active') {
        s = Math.min(D.vitesse, s + D.acceleration * dt);
        // Approche d'une destination : la sortie commence à temps pour finir à D.arrivee.
        const freinage = (s * s - VITESSE_CROISIERE ** 2) / (2 * D.deceleration);
        if (reste < freinage + D.arrivee) d.etat = 'sortie';
      } else {
        s -= D.deceleration * dt;
        if (s <= VITESSE_CROISIERE) { s = VITESSE_CROISIERE; d.etat = 'arret'; d.vientDeSortir = true; }
      }
      d.intensite = Math.max(0, Math.min(1, (s - VITESSE_CROISIERE) / (D.vitesse - VITESSE_CROISIERE)));
      v.vx = Math.cos(cap) * s;
      v.vy = Math.sin(cap) * s;
      v.x += v.vx * dt;
      v.y += v.vy * dt;
      return true;
    },
  };
  return d;
}
