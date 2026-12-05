// Galaxies (étapes E2 et E2b) : tailles, particularités, points d'intérêt, sorties, décor,
// vaisseau, scanner, radar, caméra, zone morte, contamination, butin.
// Aucune logique ici : on équilibre en changeant ces valeurs.
// Distances en unités du monde (1 unité = 1 pixel écran au zoom 1 ; affichée « 1 km »).

// Tailles : rayon du disque de la galaxie (au-delà : la zone morte), nombre d'amas et
// nombre de points d'intérêt. E2c : galaxies immenses (rayons x 31 à x 94 par rapport à E2b),
// traversées d'un bord à l'autre en 1, 2 et 3 minutes en distorsion (DISTORSION.vitesse),
// et en 10, 20 et 30 minutes à la vitesse de croisière. Les points d'intérêt sont groupés en
// amas répartis sur tout le disque : en distorsion, on tombe sur un amas toutes les 15 à
// 25 secondes environ ; dans un amas, la densité ressentie est celle d'E2b (un point toutes
// les 1 400 unités environ).
export const TAILLES = [
  { id: 'petite', nom: 'Petite', rayon: 300000, amas: 40, pois: 200, poids: 35 },
  { id: 'moyenne', nom: 'Moyenne', rayon: 600000, amas: 150, pois: 750, poids: 40 },
  { id: 'grande', nom: 'Grande', rayon: 900000, amas: 330, pois: 1650, poids: 25 },
];

// Rayons d'E2 (sauvegardes de version 2) et d'E2b (version 3) : les migrations y replacent
// le vaisseau à la même fraction du rayon. Ne pas modifier.
export const RAYONS_E2 = { petite: 1500, moyenne: 2300, grande: 3200 };
export const RAYONS_E2B = { petite: 4500, moyenne: 6900, grande: 9600 };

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
  zoneDepartLibre: 700,      // rien n'est placé si près du point de départ
  candidats: 14,             // répartition : pour chaque amas, on garde le plus éloigné des autres parmi ces tirages
  departRayon: [0.62, 0.8],  // le départ est tiré à cette fraction du rayon
  nidmereDistanceMin: 0.9,   // nid-mère : au moins cette fraction du rayon loin du départ
  essaisPlacement: 60,       // essais par point avant d'abandonner (jamais de boucle infinie)
  coeurRayon: 0.3,           // halo du cœur lumineux de la galaxie (fraction du rayon)
  nuages: 14,                // nuages de gaz
  // Amas : un groupe de points d'intérêt (rayon tiré dans rayonAmas). Le premier amas est
  // placé près du départ (à amasDepart unités), pour qu'il y ait de quoi faire tout de suite.
  rayonAmas: [2600, 5200],
  amasDepart: [4500, 7000],
  amasEspacement: 16000,     // distance minimale entre deux centres d'amas
  bordAmas: 0.9,             // aucun amas au-delà de cette fraction du rayon (fin de galaxie)
};

// Fin de la galaxie : pas de limite tracée. Sur une large bande avant le bord (fraction du
// rayon), étoiles, poussière, débris, astéroïdes, nuages et couleur de la galaxie
// s'éclaircissent progressivement jusqu'à disparaître au bord ; au-delà, le vide.
// halo : la galaxie vue de la zone morte, une forme lumineuse lointaine (parallaxe) ;
// centre = distance (unités) du halo au vaisseau, dans la direction de la galaxie ; taille =
// rayon apparent (unités) juste au bord, qui diminue avec la distance ; eclat = opacité max.
export const FIN_GALAXIE = {
  bande: 0.14,
  halo: { centre: 1700, taille: 1500, eclat: 0.65, debut: 0.97, plein: 1.12 },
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
  // Distorsion (distorsion.js) : voir DISTORSION.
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
  celluleBrouillard: 100,     // taille d'une case de la grille du brouillard
  morceauBrouillard: 64,      // côté d'un morceau de brouillard, en cases (créé seulement là où l'on passe)
  toleranceTrace: 30,         // sauvegarde du brouillard : écart toléré en simplifiant le trajet
};

// Radar longue portée : un module du vaisseau (niveau donné par src/vaisseau.js). Il repère
// au-delà du scanner ce qui n'a pas encore été détecté (points d'intérêt et sorties).
// Seul le niveau 1 existe pour l'instant ; les suivants s'achèteront au Chantier (E7).
export const RADAR = {
  niveaux: [
    // E2c : portées x 10 (galaxies immenses ; la distorsion parcourt 10 000 unités par seconde).
    { niveau: 1, nom: 'Radar de bord', portee: 40000, identifie: false },
    { niveau: 2, nom: 'Radar étendu', portee: 70000, identifie: false },  // portée plus grande
    { niveau: 3, nom: 'Radar analyseur', portee: 70000, identifie: true }, // le type est lu de loin
  ],
  reperes: 3,                 // repères affichés : les plus proches
  intervalle: 2.8,            // secondes entre deux balayages
  intervalleDistorsion: 1,    // en distorsion
  dureeImpulsion: 1.4,        // secondes : l'onde qui part du vaisseau à chaque balayage
  // Écho des sorties : trous noirs, failles et portes déforment l'espace ; le radar les
  // « entend » de bien plus loin que le reste, sans distance exacte (seulement lointain ou
  // proche). Un repère à part montre leur direction tant qu'elles ne sont pas parmi les
  // repères radar normaux. portee couvre la plus grande galaxie d'un bord à l'autre.
  echo: { portee: 2000000, proche: 150000 },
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
  distanceExtinction: 400000, // distance au bord où les étoiles lointaines ne sont plus qu'un minimum
  etoilesMin: 0.12,           // fraction des étoiles lointaines gardée au plus loin
  eclatMin: 0.3,              // éclat gardé au plus loin
  limiteMonde: 1e9,           // au-delà (sauvegarde abîmée), le vaisseau est ramené au départ
};

// Distorsion : moteur gratuit (le carburant reste réservé aux sauts). Une charge, puis une
// vitesse très élevée ; on tourne doucement, on ne freine pas net. Vitesses en unités/s.
export const DISTORSION = {
  charge: 1.5,                // secondes de charge avant le départ
  vitesse: 10000,             // environ 10 fois la croisière (300 x 3,4 = 1 020)
  acceleration: 12000,        // montée en vitesse après la charge (moins d'une seconde)
  deceleration: 7000,         // sortie de distorsion : environ 1,3 s pour retomber en croisière
  virage: 0.55,               // radians par seconde : on tourne doucement
  seuilAuto: 3000,            // toucher un point plus loin que ça (ou un repère) lance la distorsion (au dézoom maximal, l'écran montre environ 4 000 unités autour du vaisseau)
  arrivee: 1500,              // on sort de distorsion à cette distance d'une destination (puis approche normale)
  coupure: 15000,             // un point non détecté à cette distance coupe la distorsion (« signal proche »)
  vibration: 1.6,             // pixels : vibration de l'écran à pleine vitesse
  sauvegardeMs: 1000,         // en distorsion, la position est écrite au plus tard après ce délai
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
