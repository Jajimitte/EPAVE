// Chiffres de départ et réglages. Aucune logique ici : on équilibre en changeant ces valeurs.

export const VERSION_JEU = '0.3.0 (E2d)';

// Ressources au début d'une nouvelle partie (réserves du Phare). Le carburant n'en fait
// plus partie : c'est la soute du vaisseau (SOUTE).
export const RESSOURCES_DEPART = {
  ferraille: 25,
  echantillons: 0,
  donnees: 0,
  noyaux: 0,
};

// Sauvegarde automatique : délai après un changement, et sauvegarde de fond régulière
// (elle met à jour l'heure de l'appareil, utile au calcul du temps passé hors du jeu).
export const SAUVEGARDE = {
  delaiApresChangementMs: 400,
  intervalleFondMs: 30000,
  intervalleExpeditionMs: 5000, // en expédition (en distorsion : DISTORSION.sauvegardeMs) : position et brouillard écrits au plus tard après ce délai
};

// Horloge : en dessous de ce seuil, une absence n'est pas signalée au joueur.
export const HORLOGE = {
  absenceSignaleeMs: 60000,
};

// Soute de carburant du vaisseau : pleine à chaque départ, rien n'est gardé au retour.
// La capacité s'améliorera au Chantier (E7) ; src/vaisseau.js la donne.
export const SOUTE = {
  capaciteDepart: 4,
};

// Options par défaut. champ : zoom de la carte d'expédition (voir CAMERA dans galaxies.js).
export const OPTIONS_DEFAUT = {
  modeCalme: true,
  tailleTexte: 'normal',
  volume: 70,
  champ: 1800,
  qualite: null, // qualité graphique (data/rendu3d.js) ; null : moyenne au doigt, haute sinon
};

// Commandes au clavier : touche par défaut de chaque action, par position physique
// (KeyboardEvent.code : KeyW est Z sur un clavier AZERTY). Réattribuables dans les Options.
// Toujours actives en plus : flèches (déplacements), Échap (fermer), Entrée et Espace
// (valider), + et - (zoom).
export const COMMANDES = [
  { id: 'haut', nom: 'Monter', defaut: 'KeyW' },
  { id: 'bas', nom: 'Descendre', defaut: 'KeyS' },
  { id: 'gauche', nom: 'Aller à gauche', defaut: 'KeyA' },
  { id: 'droite', nom: 'Aller à droite', defaut: 'KeyD' },
  { id: 'interagir', nom: 'Interagir', defaut: 'KeyE' },
  { id: 'distorsion', nom: 'Distorsion', defaut: 'ShiftLeft' }, // Maj (les deux touches Maj)
  { id: 'zoomPlus', nom: 'Zoom avant', defaut: 'KeyR' },
  { id: 'zoomMoins', nom: 'Zoom arrière', defaut: 'KeyF' },
  { id: 'stop', nom: 'Stop', defaut: 'KeyX' },
  { id: 'radar', nom: 'Balayage radar', defaut: 'KeyC' },
  { id: 'fermer', nom: 'Fermer', defaut: 'Escape' },
];

// Tailles du texte proposées (pixels pour 1rem). Le minimum reste 16 px.
export const TAILLES_TEXTE = [
  { id: 'normal', nom: 'Normale', px: 16 },
  { id: 'grand', nom: 'Grande', px: 18 },
  { id: 'tresgrand', nom: 'Très grande', px: 20 },
];

// Couche d'entrée : zone morte du joystick tactile (fraction de sa course).
export const ENTREE = {
  zoneMorteJoystick: 0.15,
};
