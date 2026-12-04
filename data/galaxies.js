// Galaxies (étape E2) : tailles, particularités, points d'intérêt, sorties, vaisseau,
// scanner, contamination, butin. Aucune logique ici : on équilibre en changeant ces valeurs.
// Distances en unités du monde (1 unité = 1 pixel écran au zoom 1).

// Tailles : rayon du disque de la galaxie (bordure infranchissable) et nombre de points d'intérêt.
export const TAILLES = [
  { id: 'petite', nom: 'Petite', rayon: 1500, pois: 14, poids: 35 },
  { id: 'moyenne', nom: 'Moyenne', rayon: 2300, pois: 22, poids: 40 },
  { id: 'grande', nom: 'Grande', rayon: 3200, pois: 32, poids: 25 },
];

// Particularités (une par galaxie). Multiplicateurs appliqués à la génération et au butin.
// - scanner : rayon du scanner multiplié.
// - poids : multiplie le poids de chaque type de point d'intérêt (0 = aucun).
// - doubler : types dont chaque tirage place deux exemplaires (deux fois plus de ce type).
// - nombrePois : multiplie le nombre de points d'intérêt.
// - butin : quantités multipliées ; chanceVide : probabilité qu'une planète ne donne rien.
// - jauges : vitesse des jauges de combat (servira à l'étape E4, sans effet en E2).
export const PARTICULARITES = [
  {
    id: 'nebuleuse', nom: 'Nébuleuse', poidsTirage: 34,
    resume: 'Scanner réduit de moitié, deux fois plus d\'épaves.',
    scanner: 0.5, nombrePois: 1, poids: {}, doubler: ['epave'], butin: 1, chanceVide: 0.1, jauges: 1,
    teinteNuages: [92, 70, 120],
  },
  {
    id: 'lourde', nom: 'Gravité lourde', poidsTirage: 33,
    resume: 'Butin +30 %. Les jauges de combat seront 10 % plus lentes.',
    scanner: 1, nombrePois: 1, poids: {}, doubler: [], butin: 1.3, chanceVide: 0.1, jauges: 0.9,
    teinteNuages: [120, 62, 34],
  },
  {
    id: 'morte', nom: 'Galaxie morte', poidsTirage: 33,
    resume: 'Peu de points d\'intérêt, aucun marchand. Butin rare, mais plus gros.',
    scanner: 1, nombrePois: 0.45, poids: { marchand: 0 }, doubler: [], butin: 2, chanceVide: 0.5, jauges: 1,
    teinteNuages: [70, 66, 60],
  },
];

// Points d'intérêt : poids de tirage (le nid-mère est placé à part, un par galaxie).
export const TYPES_POI = {
  epave: { nom: 'Épave', pluriel: 'Épaves', poids: 28 },
  planete: { nom: 'Planète', pluriel: 'Planètes', poids: 26 },
  signal: { nom: 'Signal', pluriel: 'Signaux', poids: 14 },
  nid: { nom: 'Nid', pluriel: 'Nids', poids: 12 },
  marchand: { nom: 'Marchand nomade', pluriel: 'Marchands nomades', poids: 6 },
  anomalie: { nom: 'Anomalie', pluriel: 'Anomalies', poids: 8 },
  nidmere: { nom: 'Nid-mère', pluriel: 'Nids-mères', poids: 0 },
};

export const GENERATION = {
  espacementPois: 240,       // distance minimale entre deux points d'intérêt (et les sorties)
  margeBordure: 160,         // rien n'est placé plus près de la bordure
  zoneDepartLibre: 380,      // rien n'est placé si près du point de départ
  departRayon: [0.62, 0.82], // le départ est tiré à cette fraction du rayon
  nidmereDistanceMin: 0.9,   // nid-mère : au moins cette fraction du rayon loin du départ
  essaisPlacement: 60,       // essais par point avant d'abandonner (jamais de boucle infinie)
  coeurRayon: 0.3,           // halo du cœur lumineux de la galaxie (fraction du rayon)
  nuages: 9,                 // nuages de gaz
};

// Sorties : 1 à 3 par galaxie. saut = profondeurs gagnées. Pas de saut en E2.
export const SORTIES = {
  nombre: [{ n: 1, poids: 35 }, { n: 2, poids: 45 }, { n: 3, poids: 20 }],
  distanceDepartMin: 0.75,   // fraction du rayon
  rayonMin: 0.35,            // fraction du rayon depuis le centre
  types: {
    troudenoir: { nom: 'Trou noir', poids: 45, saut: 1 },
    faille: { nom: 'Faille', poids: 40, saut: 1 },
    porte: { nom: 'Porte ancienne', poids: 15, saut: 2 },
  },
};

// Noms de galaxies, dans le style « Kessar-7 ».
export const NOMS = {
  debuts: ['Kes', 'Vor', 'Ath', 'Mor', 'Ul', 'Dra', 'Sen', 'Hal', 'Ery', 'Thal', 'Gor', 'Nyx', 'Ixa', 'Bel', 'Cor', 'Var', 'Esk', 'Ost', 'Rhen', 'Tor'],
  fins: ['sar', 'ven', 'oth', 'ka', 'rin', 'dis', 'mur', 'an', 'eth', 'ax', 'ul', 'ora', 'ion', 'is', 'ek'],
  numero: [2, 99],
};

// Vaisseau : vitesses en unités par seconde.
export const VAISSEAU = {
  vitesseMax: 300,
  acceleration: 560,
  freinage: 820,              // freiner ou changer de cap
  virage: 7,                  // vitesse de rotation vers le sens de la marche
  distanceAmarrage: 46,       // distance d'arrêt devant un point d'intérêt
  porteeExamen: 90,           // le bouton « Examiner » apparaît à cette distance
  porteeSortie: 130,          // le panneau d'une sortie s'ouvre à cette distance
};

// Scanner.
export const SCANNER = {
  rayon: 300,                 // multiplié par la particularité
  identification: 0.6,        // un point est identifié à cette fraction du rayon ; avant : « ? »
  celluleBrouillard: 40,      // taille d'une case de la grille du brouillard
};

// Caméra : zoom = plus petit côté de l'écran / reference, borné.
export const CAMERA = {
  reference: 760,
  zoomMin: 0.5,
  zoomMax: 1.25,
  suivi: 4,                   // plus grand = suit plus vite
  anticipation: 0.35,         // la caméra regarde un peu devant le vaisseau
};

// Contamination : de 0 à 100, monte avec le temps passé en expédition (jeu ouvert).
export const CONTAMINATION = {
  parMinute: 2.5,             // 40 minutes pour atteindre 100
  max: 100,
  bonusButinMax: 1,           // à 100, le butin des planètes est multiplié par 1 + 1
  seuils: [{ de: 0, nom: 'Faible' }, { de: 34, nom: 'Notable' }, { de: 67, nom: 'Forte' }],
};

// Butin d'une planète sondée (avant multiplicateurs). [min, max] inclus.
export const BUTIN_PLANETE = {
  chanceEvenement: 0.28,      // sinon : ressources
  ferraille: [3, 8],
  echantillons: [1, 4],
  donnees: { chance: 0.22, quantite: [1, 1] },
};
