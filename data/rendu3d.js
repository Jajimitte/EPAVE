// Rendu 3D de l'exploration (étape E2d). Aucune logique ici : on règle l'image en changeant
// ces valeurs. Distances en unités du monde (1 unité = 1 km affiché).

// Qualité graphique (Options). densite : pixels de rendu par pixel CSS au plus ;
// bloom : halo lumineux (null = sans) avec sa résolution relative ; asteroides : nombre
// maximal de rochers dessinés à la fois ; poussiere, etoiles : points du champ proche ;
// etincelles : particules des épaves ; antialias : lissage des bords (au démarrage de la scène).
export const QUALITES = {
  basse: { nom: 'Basse', densite: 0.75, bloom: null, asteroides: 140, poussiere: 500, etoiles: 900, etincelles: 40, segments: 0.5, antialias: false },
  moyenne: { nom: 'Moyenne', densite: 1, bloom: { resolution: 0.5, force: 0.8 }, asteroides: 360, poussiere: 1100, etoiles: 1800, etincelles: 90, segments: 0.75, antialias: true },
  haute: { nom: 'Haute', densite: 1.75, bloom: { resolution: 1, force: 0.85 }, asteroides: 700, poussiere: 1800, etoiles: 3000, etincelles: 160, segments: 1, antialias: true },
};
// Par défaut : moyenne sur téléphone et tablette (écran tactile), haute sur ordinateur.
export const QUALITE_DEFAUT = { tactile: 'moyenne', ordinateur: 'haute' };

// Caméra RTS : vue plongeante. elevation : angle au-dessus du plan de jeu (degrés), fov :
// champ vertical (degrés). La distance de la caméra suit le « champ » réglé par le zoom
// (CAMERA dans galaxies.js) : le champ reste la largeur du monde visible sur le plus petit
// côté de l'écran, au niveau du vaisseau.
export const CAMERA_3D = { fov: 38, elevation: 53.5 };

// Taille des objets : grandeurs de référence (unités du monde) au zoom par défaut ; au zoom
// large, tout grandit un peu (exposant) pour rester lisible, jusqu'à echelleMax.
export const OBJETS = {
  echelleExposant: 0.6, echelleMin: 0.8, echelleMax: 2,
  vaisseau: 9.5,          // facteur du modèle du vaisseau (son modèle mesure environ 13 x 15)
  poi: 4,               // facteur des modèles des points d'intérêt
  profondeur: -22,      // hauteur des points d'intérêt sous le plan du vaisseau
  distanceVue: 1.6,     // objets construits jusqu'à cette fraction de la vue au-delà du bord
};

// Ciel et planète géante, propres à chaque galaxie : teintes tirées de la graine autour de
// la teinte de la particularité (degrés HSL), luminosité, densité de la nébuleuse, taille
// de la planète (relative à la distance de la caméra).
export const AMBIANCES = {
  nebuleuse: { teinte: 285, ecart: 30, planeteTeinte: 356, planeteEcart: 16, nebuleuse: 1.45, eclat: 1, planete: 1, poussiere: 1.4 },
  lourde: { teinte: 300, ecart: 26, planeteTeinte: 4, planeteEcart: 14, nebuleuse: 1, eclat: 1, planete: 1.22, poussiere: 1 },
  morte: { teinte: 270, ecart: 26, planeteTeinte: 352, planeteEcart: 12, nebuleuse: 0.45, eclat: 0.55, planete: 0.88, poussiere: 0.35 },
};

// Brouillard en 3D : opacité du voile (0 à 1) sur une zone jamais vue, et sur une zone déjà
// vue (le scanner l'efface autour du vaisseau). resolution : côté de la texture du voile.
// Planète géante sous le plan de jeu : centre vu à (ecranX, ecranY) en tangentes du champ de
// la caméra (bas droite), ecranX plafonné à bordX de la demi-largeur ; rayon en fraction de sa
// profondeur (rayon apparent), profondeur en distances de caméra.
export const PLANETE = { ecranX: 0.72, bordX: 0.9, ecranY: -0.5, profondeur: 14, rayon: 0.42 };

export const VOILE = { inconnu: 0.84, resolution: 256, couleur: [3, 5, 6] };

// Minicarte : rayon montré autour du vaisseau (unités) en vue locale ; la vue « galaxie »
// montre tout le disque. Rafraîchie au plus « frequence » fois par seconde.
export const MINICARTE = { rayonLocal: 9000, frequence: 15 };

// Journal des événements : lignes gardées et durée avant qu'elles s'estompent (secondes).
export const JOURNAL = { lignes: 5, duree: 14 };
