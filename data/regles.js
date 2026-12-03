// Chiffres de départ et réglages. Aucune logique ici : on équilibre en changeant ces valeurs.

export const VERSION_JEU = '0.1.0 (E1)';

// Ressources au début d'une nouvelle partie.
export const RESSOURCES_DEPART = {
  ferraille: 25,
  carburant: 4,
  echantillons: 0,
  donnees: 0,
  noyaux: 0,
};

// Sauvegarde automatique : délai après un changement, et sauvegarde de fond régulière
// (elle met à jour l'heure de l'appareil, utile au calcul du temps passé hors du jeu).
export const SAUVEGARDE = {
  delaiApresChangementMs: 400,
  intervalleFondMs: 30000,
};

// Horloge : en dessous de ce seuil, une absence n'est pas signalée au joueur.
export const HORLOGE = {
  absenceSignaleeMs: 60000,
};

// Options par défaut.
export const OPTIONS_DEFAUT = {
  modeCalme: true,
  tailleTexte: 'normal',
  volume: 70,
};

// Tailles du texte proposées (pixels pour 1rem). Le minimum reste 16 px.
export const TAILLES_TEXTE = [
  { id: 'normal', nom: 'Normale', px: 16 },
  { id: 'grand', nom: 'Grande', px: 18 },
  { id: 'tresgrand', nom: 'Très grande', px: 20 },
];

// Zone d'essai des commandes (écran d'expédition provisoire).
export const ESSAI_PILOTAGE = {
  vitesse: 230, // pixels par seconde
  zoneMorteJoystick: 0.15,
};
