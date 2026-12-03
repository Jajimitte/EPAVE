// Horloge de jeu centrale.
//
// - Une seule boucle requestAnimationFrame pour tout le jeu : horloge.chaqueImage(fn)
//   appelle fn(dt en secondes, t en ms) à chaque image ; la fonction renvoyée désabonne.
//   La boucle s'arrête d'elle-même quand plus personne n'écoute.
// - Temps hors du jeu : l'heure de l'appareil (Date.now) est enregistrée dans la sauvegarde
//   (champ derniereHeure). À l'ouverture, main.js appelle horloge.rattraper(derniereHeure,
//   'ouverture') ; quand l'onglet revient au premier plan, l'horloge le fait seule
//   ('retour'). Les abonnés de horloge.surRattrapage(fn) reçoivent fn(ms, raison, depuis).
//   La Baie d'expédition s'y branchera pour calculer ce qui s'est passé pendant l'absence.
// - Si l'heure de l'appareil a reculé, l'écart compte pour 0 (jamais de temps négatif).

const abonnesImage = new Set();
const abonnesRattrapage = new Set();
let enMarche = false;
let dernierT = 0;
let cacheDepuis = null;

function boucle(t) {
  if (!abonnesImage.size) { enMarche = false; return; }
  const dt = Math.min(Math.max((t - dernierT) / 1000, 0), 0.1);
  dernierT = t;
  for (const fn of [...abonnesImage]) fn(dt, t);
  requestAnimationFrame(boucle);
}

function lancer() {
  if (enMarche) return;
  enMarche = true;
  dernierT = performance.now();
  requestAnimationFrame(boucle);
}

export const horloge = {
  maintenant: () => Date.now(),

  chaqueImage(fn) {
    abonnesImage.add(fn);
    lancer();
    return () => abonnesImage.delete(fn);
  },

  surRattrapage(fn) {
    abonnesRattrapage.add(fn);
    return () => abonnesRattrapage.delete(fn);
  },

  ecouleDepuis(horodatage) {
    if (!Number.isFinite(horodatage)) return 0;
    return Math.max(0, Date.now() - horodatage);
  },

  // Calcule le temps écoulé depuis l'horodatage et prévient les abonnés.
  rattraper(depuis, raison = 'ouverture') {
    const ms = horloge.ecouleDepuis(depuis);
    if (ms > 0) for (const fn of [...abonnesRattrapage]) fn(ms, raison, depuis);
    return ms;
  },
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden) cacheDepuis = Date.now();
  else if (cacheDepuis !== null) {
    const depuis = cacheDepuis;
    cacheDepuis = null;
    horloge.rattraper(depuis, 'retour');
  }
});
