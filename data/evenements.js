// Textes des points d'intérêt (étape E2).
//
// SIGNAUX : événements texte avec 2 ou 3 choix. Chaque choix a un résultat :
//   texte, et facultativement ressources (ajoutées à la cargaison, négatif = perdu, jamais
//   sous 0 ; le carburant va dans la soute du vaisseau, jamais au-delà de sa capacité),
//   contamination (points ajoutés ou retirés), reveler (true : le scanner localise
//   le point d'intérêt inconnu le plus proche et lève le brouillard autour).
// PLANETE_EVENEMENTS : courts événements possibles en sondant une planète (même format
//   qu'un résultat). Les ressources des événements de planète suivent les multiplicateurs.
// DESCRIPTIONS : ce qu'on voit en s'approchant, une variante tirée par point d'intérêt.
// A_VENIR : la mention de l'étape où la mécanique arrivera.

export const SIGNAUX = [
  {
    id: 'detresse',
    titre: 'Appel de détresse',
    texte: "Une voix d'homme, calme, donne une position et un nombre de survivants. Le message se répète. À chaque boucle, le nombre de survivants baisse d'un.",
    choix: [
      { texte: "Remonter jusqu'à l'émetteur", resultat: { texte: "Une capsule vide, sas ouvert. L'émetteur tourne sur batterie de secours. Vous démontez ce qui peut servir.", ressources: { ferraille: 6 }, contamination: 4 } },
      { texte: 'Enregistrer le message', resultat: { texte: 'Le Phare en gardera une copie. La voix compte maintenant à rebours depuis trois.', ressources: { donnees: 1 } } },
      { texte: 'Couper la réception', resultat: { texte: 'Le silence revient dans la cabine. Il met un moment à paraître normal.' } },
    ],
  },
  {
    id: 'chant',
    titre: 'Chant',
    texte: "Le signal n'a pas de contenu. Seulement une modulation lente, régulière, qui ressemble à une respiration. Elle se cale peu à peu sur la vôtre.",
    choix: [
      { texte: "Écouter jusqu'au bout", resultat: { texte: "Quand le chant s'arrête, les enregistreurs ont capturé des motifs qu'aucun alphabet connu ne contient. Vous avez mal à la tête.", ressources: { donnees: 2 }, contamination: 7 } },
      { texte: 'Trianguler la source', resultat: { texte: "Trois relevés suffisent. La source ne bouge pas. Elle attend.", reveler: true } },
      { texte: 'Brouiller la fréquence', resultat: { texte: 'Le bruit blanc couvre tout. Vous le laissez tourner un long moment.' } },
    ],
  },
  {
    id: 'capsule',
    titre: 'Capsule à la dérive',
    texte: "Une capsule de survie tourne lentement sur elle-même. Le sas est verrouillé de l'intérieur. Le hublot est couvert de buée, des deux côtés.",
    choix: [
      { texte: 'Forcer le sas', resultat: { texte: "Personne. Une couchette, des rations entamées, et sur les parois une couche fine et tiède que vous grattez dans un tube.", ressources: { echantillons: 3 }, contamination: 5 } },
      { texte: 'Découper la coque', resultat: { texte: 'Vous prenez les plaques extérieures sans ouvrir. Le hublot reste embué.', ressources: { ferraille: 5 } } },
      { texte: 'La laisser dériver', resultat: { texte: "La capsule s'éloigne. Quelque chose, à l'intérieur, frappe deux coups contre le hublot." } },
    ],
  },
  {
    id: 'convoi',
    titre: 'Convoi fantôme',
    texte: "Les codes d'identification de trois cargos arrivent en même temps, depuis la même position. Le radar n'y voit qu'un seul écho, beaucoup trop gros.",
    choix: [
      { texte: 'Suivre la position', resultat: { texte: "L'écho a disparu quand vous arrivez. Il reste des débris, et une direction gravée dans les relevés.", ressources: { ferraille: 3 }, reveler: true } },
      { texte: 'Copier les codes', resultat: { texte: "Trois noms de navires. Les Archives du Phare sauront peut-être ce qu'ils sont devenus.", ressources: { donnees: 1 } } },
    ],
  },
  {
    id: 'phare',
    titre: 'Un autre phare',
    texte: "Une balise lumineuse émet au loin, au rythme exact de celle du Phare d'Arkhal. Même cadence, mêmes silences. Personne n'a jamais signalé de second phare.",
    choix: [
      { texte: 'Répondre', resultat: { texte: "La balise s'éteint à l'instant où vous émettez. Dans vos journaux, une transmission que vous n'avez pas envoyée.", ressources: { donnees: 2 }, contamination: 4 } },
      { texte: 'Noter la position', resultat: { texte: "Le scanner relève l'endroit. Ce n'est pas là que la lumière brillait.", reveler: true } },
      { texte: 'Se taire', resultat: { texte: 'Vous coupez vos feux de position et attendez. La lumière finit par se lasser.', contamination: -3 } },
    ],
  },
  {
    id: 'parasite',
    titre: 'Quelque chose sur la coque',
    texte: "Le signal vient de votre propre vaisseau. Un capteur de coque relaie un battement lent, à l'arrière, près des réservoirs. Il n'y était pas au départ.",
    choix: [
      { texte: 'Brûler la zone', resultat: { texte: "La coque rougit, puis le battement s'arrête. Il a fallu sacrifier une partie de la cargaison arrimée à l'arrière.", ressources: { ferraille: -4 }, contamination: -6 } },
      { texte: "L'arracher en scaphandre", resultat: { texte: "C'est mou, chaud, et ça s'accroche. Vous en gardez un morceau sous scellé. Vos gants sont à jeter.", ressources: { echantillons: 2 }, contamination: 8 } },
      { texte: "L'ignorer", resultat: { texte: 'Le battement continue. Au bout d\'un moment, vous ne l\'entendez plus. Il est toujours là.', contamination: 4 } },
    ],
  },
  {
    id: 'ravitailleur',
    titre: 'Ravitailleur muet',
    texte: "Un petit ravitailleur dérive moteurs coupés, sa balise réglée sur le canal des pompes. Ses réservoirs sont pleins. Aucune trace de l'équipage, ni de la navette de secours.",
    choix: [
      { texte: 'Siphonner les réservoirs', resultat: { texte: "Le carburant passe d'une coque à l'autre sans un bruit. En vous détachant, vous remarquez que le sas intérieur est soudé, de l'intérieur.", ressources: { carburant: 2 }, contamination: 2 } },
      { texte: 'Démonter la coque', resultat: { texte: 'Vous découpez des plaques sur le flanc opposé au sas. Personne ne frappe. Vous travaillez vite quand même.', ressources: { ferraille: 5 } } },
      { texte: 'Passer au large', resultat: { texte: "Le ravitailleur reste derrière vous. Sa balise continue d'appeler, pour personne." } },
    ],
  },
];

export const PLANETE_EVENEMENTS = [
  { texte: 'Sous la croûte, la sonde trouve des galeries régulières. Trop régulières. Vous prélevez un fragment de paroi et remontez le câble.', ressources: { echantillons: 2 }, contamination: 2 },
  { texte: 'Une station de forage abandonnée, projecteurs encore allumés. Personne ne répond. Vous prenez ce qui se démonte.', ressources: { ferraille: 5 } },
  { texte: "Une cuve de ravitaillement enterrée, scellée, encore sous pression. La sonde s'y branche et pompe jusqu'à ce que la jauge de la soute ne bouge plus.", ressources: { carburant: 1 } },
  { texte: "La sonde ne remonte pas. Au bout du câble, la coupure est nette, comme tranchée. Vous n'insistez pas." },
  { texte: "Les relevés dessinent une ville entière sur la face nocturne. Aucune lumière, aucune chaleur. Les archives municipales répondent encore.", ressources: { donnees: 1 } },
];

export const DESCRIPTIONS = {
  epave: [
    "Une coque de transport ouverte comme une boîte de conserve. Les feux de position clignotent encore, sur batterie.",
    "Un vaisseau minier couché sur le flanc, figé dans sa rotation. Les sas sont fermés. Pas tous de l'extérieur.",
    "Ce qui reste d'une frégate : la moitié avant, nette, puis plus rien. La coupure n'a pas de traces de tir.",
  ],
  planete: [
    'Une planète rocheuse sous un voile de poussière rousse. Le scanner y lit du métal et des traces organiques.',
    'Un monde de glace sale, fendu de longues failles sombres. Quelque chose y a creusé, il y a longtemps.',
    'Une planète grise, sans atmosphère. Des structures régulières affleurent à sa surface.',
  ],
  signal: [
    'Une émission faible, sur une fréquence de détresse. Elle semble vous attendre.',
    "Un signal qui s'interrompt quand on s'en approche trop vite, puis reprend.",
  ],
  nid: [
    "Une masse organique accrochée à un astéroïde, veinée de rouge. Elle se contracte quand le scanner la balaie.",
    "Des filaments tendus entre deux rochers, et au centre une poche qui palpite. Des formes s'agitent à l'intérieur.",
  ],
  nidmere: [
    "Le nid-mère. Une structure vivante de la taille d'une station, qui pulse lentement. Toute l'activité de l'essaim de cette galaxie converge ici.",
  ],
  marchand: [
    "Un vaisseau-comptoir rafistolé, couvert de lampes. Le marchand vous salue par radio, d'une voix fatiguée, sans demander qui vous êtes.",
    "Une barge nomade, ses conteneurs empilés sous des bâches. On vous fait signe d'approcher lentement.",
  ],
  anomalie: [
    "L'espace se plie ici. Les étoiles derrière se dédoublent, et les instruments donnent deux lectures à la fois.",
    "Une zone où la lumière arrive avec du retard. Votre propre vaisseau y apparaît, quelques secondes en arrière.",
  ],
};

export const A_VENIR = {
  epave: "Abordage à l'étape E5.",
  nid: "Combat à l'étape E4.",
  nidmere: "Combat à l'étape E4.",
  marchand: 'Le commerce arrivera dans une prochaine étape.',
  anomalie: "L'étude des anomalies arrivera dans une prochaine étape.",
};

export const SORTIES_TEXTES = {
  troudenoir: "Un trou noir, entouré d'un disque de matière qui s'effiloche. Au centre, la lumière ne revient pas.",
  faille: "Une déchirure verticale dans l'espace, bordée d'une lueur froide. De l'autre côté, d'autres étoiles.",
  porte: "Un anneau de métal ancien, plus vieux que toutes les cartes. Des glyphes s'allument un à un sur son pourtour.",
};
