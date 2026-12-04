// Galaxies (étapes E2 et E2b) : tailles, particularités, points d'intérêt, sorties, décor,
// vaisseau, scanner, radar, caméra, zone morte, contamination, butin.
// Aucune logique ici : on équilibre en changeant ces valeurs.
// Distances en unités du monde (1 unité = 1 pixel écran au zoom 1 ; affichée « 1 km »).

// Tailles : rayon du disque de la galaxie (au-delà : la zone morte) et nombre de points
// d'intérêt. E2b : rayons multipliés par 3 ; environ un point d'intérêt pour 2 millions
// d'unités carrées (un toutes les 1 400 unités en moyenne).
export const TAILLES = [
  { id: 'petite', nom: 'Petite', rayon: 4500, pois: 34, poids: 35 },
  { id: 'moyenne', nom: 'Moyenne', rayon: 6900, pois: 70, poids: 40 },
  { id: 'grande', nom: 'Grande', rayon: 9600, pois: 124, poids: 25 },
];

// Rayons d'E2 (sauvegardes de version 2) : la migration y replace le vaisseau à la même
// fraction du rayon. Ne pas modifier.
export const RAYONS_E2 = { petite: 1500, moyenne: 2300, grande: 3200 };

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
  margeBordure: 400,         // rien n'est placé plus près de la bordure
  zoneDepartLibre: 700,      // rien n'est placé si près du point de départ
  candidats: 14,             // répartition : pour chaque point, on garde le plus éloigné des autres parmi ces tirages
  departRayon: [0.62, 0.82], // le départ est tiré à cette fraction du rayon
  nidmereDistanceMin: 0.9,   // nid-mère : au moins cette fraction du rayon loin du départ
  essaisPlacement: 60,       // essais par point avant d'abandonner (jamais de boucle infinie)
  coeurRayon: 0.3,           // halo du cœur lumineux de la galaxie (fraction du rayon)
  nuages: 14,                // nuages de gaz
};

// Décor du vide (dans la galaxie seulement) : sans interaction, tiré case par case depuis
// la graine. Tailles en unités du monde.
export const DECOR = {
  case: 1200,                // côté d'une case de décor
  asteroides: [1, 5],        // nombre par case [min, max]
  tailleAsteroide: [7, 34],
  debris: [1, 5],
  tailleDebris: [3, 11],
  poussiere: [1, 3],         // amas de poussière par case
  grainsPoussiere: [10, 26], // grains par amas
  etalementPoussiere: 260,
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
  vitesseMax: 300,           // vitesse normale (pilotage, approche)
  // Croisière : en volant longtemps dans la même direction, la vitesse monte doucement
  // jusqu'à vitesseMax x multiplicateur ; elle retombe en approche d'une destination,
  // au changement de cap ou quand on lâche les commandes.
  croisiere: {
    multiplicateur: 3.4,
    attente: 1.2,            // secondes de cap tenu avant que la croisière commence
    montee: 5,               // secondes pour atteindre la pleine croisière
    descente: 0.8,           // secondes pour retomber
    toleranceCap: 0.3,       // radians : au-delà, c'est un changement de cap
    approche: 900,           // distance à la destination où la croisière retombe
  },
  acceleration: 560,
  freinage: 820,              // freiner ou changer de cap
  virage: 7,                  // vitesse de rotation vers le sens de la marche
  distanceAmarrage: 46,       // distance d'arrêt devant un point d'intérêt
  porteeExamen: 90,           // le bouton « Examiner » apparaît à cette distance
  porteeSortie: 130,          // le panneau d'une sortie s'ouvre à cette distance
};

// Scanner.
export const SCANNER = {
  rayon: 650,                 // multiplié par la particularité
  identification: 0.6,        // un point est identifié à cette fraction du rayon ; avant : « ? »
  celluleBrouillard: 100,     // taille d'une case de la grille du brouillard (grande galaxie : 196 x 196 cases)
};

// Radar longue portée : un module du vaisseau (niveau donné par src/vaisseau.js). Il repère
// au-delà du scanner ce qui n'a pas encore été détecté (points d'intérêt et sorties).
// Seul le niveau 1 existe pour l'instant ; les suivants s'achèteront au Chantier (E7).
export const RADAR = {
  niveaux: [
    { niveau: 1, nom: 'Radar de bord', portee: 4200, identifie: false },
    { niveau: 2, nom: 'Radar étendu', portee: 7000, identifie: false },  // portée plus grande
    { niveau: 3, nom: 'Radar analyseur', portee: 7000, identifie: true }, // le type est lu de loin
  ],
  reperes: 3,                 // repères affichés : les plus proches
  intervalle: 2.8,            // secondes entre deux balayages
  dureeImpulsion: 1.4,        // secondes : l'onde qui part du vaisseau à chaque balayage
};

// Caméra. Le « champ » est la largeur du monde visible sur le plus petit côté de l'écran :
// plus il est grand, plus on voit loin (zoom = côté / champ). Réglable par le joueur
// (molette, pincement, boutons + et -) entre champMin et champMax ; mémorisé.
export const CAMERA = {
  champDefaut: 1800,
  champMin: 650,              // zoom le plus serré
  champMax: 4400,             // zoom le plus large
  pas: 1.3,                   // facteur d'un appui sur + ou -
  molette: 0.0016,            // sensibilité de la molette
  lissage: 12,                // plus grand = le zoom suit plus vite
  suivi: 4,                   // plus grand = suit plus vite
  anticipation: 0.35,         // la caméra regarde un peu devant le vaisseau
  anticipationMax: 320,       // en unités : plafond de l'avance (vitesse de croisière)
};

// Zone morte : au-delà du disque de la galaxie. Vide total : ni point d'intérêt, ni décor,
// rien pour le radar ; seules les étoiles lointaines, de plus en plus rares et sombres.
export const ZONE_MORTE = {
  marge: 60,                  // écart pour annoncer l'entrée et la sortie (évite les annonces en rafale)
  distanceExtinction: 24000,  // distance au bord où les étoiles lointaines ne sont plus qu'un minimum
  etoilesMin: 0.12,           // fraction des étoiles lointaines gardée au plus loin
  eclatMin: 0.3,              // éclat gardé au plus loin
  limiteMonde: 1e9,           // au-delà (sauvegarde abîmée), le vaisseau est ramené au départ
};

// Affichage des distances : unités du monde x facteur, suivies de l'unité.
export const DISTANCES = { facteur: 1, unite: 'km' };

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
  carburant: { chance: 0.2, quantite: [1, 1] }, // va dans la soute (jamais au-delà de sa capacité)
};
