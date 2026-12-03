// Modules du Phare. colonne : 'gauche' ou 'droite' ; rang : 0 (en haut) à 3 (en bas).
// role : sous-titre affiché quand la place le permet.
// cout : noyaux nécessaires pour construire (0 = construit dès le début).

export const MODULES = [
  {
    id: 'chantier', role: 'Vaisseau amarré', nom: 'Chantier', colonne: 'gauche', rang: 0, cout: 0,
    description: "Le vaisseau est amarré ici, coque contre les pinces. C'est là qu'on montera ses modules : armes, systèmes, blindage.",
    bientot: 'Les modules du vaisseau',
  },
  {
    id: 'atelier', role: 'Équipement du héros', nom: 'Atelier', colonne: 'gauche', rang: 1, cout: 0,
    description: "L'établi du récupérateur. Arme, armure, outil et lampe s'y préparent avant chaque départ.",
    bientot: "L'équipement du héros",
  },
  {
    id: 'labo', role: 'Remèdes et greffes', nom: 'Labo', colonne: 'gauche', rang: 2, cout: 0,
    description: "Paillasses, cuves et échantillons sous verre. On y préparera les remèdes, et un jour de quoi garder une greffe au retour.",
    bientot: 'Les remèdes et la conservation des greffes',
  },
  {
    id: 'marche', role: 'Commerce', nom: 'Marché', colonne: 'gauche', rang: 3, cout: 2,
    description: "Un comptoir pour les marchands qui osent encore venir jusqu'au Phare.",
    bientot: 'Le commerce',
  },
  {
    id: 'cartographie', role: 'Balises de départ', nom: 'Cartographie', colonne: 'droite', rang: 0, cout: 0,
    description: "Les cartes des profondeurs et les balises posées. C'est ici qu'on choisira d'où repartir.",
    bientot: 'Le choix de la balise de départ',
  },
  {
    id: 'archives', role: 'Journaux et secrets', nom: 'Archives', colonne: 'droite', rang: 1, cout: 0,
    description: 'Les journaux de bord et les secrets rapportés des épaves, rangés et relus.',
    bientot: 'Les journaux et secrets trouvés',
  },
  {
    id: 'infirmerie', role: 'Soins et repos', nom: 'Infirmerie', colonne: 'droite', rang: 2, cout: 1,
    description: 'Des couchettes et une lumière douce, pour ceux qui rentrent blessés.',
    bientot: 'Le repos des récupérateurs',
  },
  {
    id: 'baie', role: 'Sorties des récupérateurs', nom: "Baie d'expédition", colonne: 'droite', rang: 3, cout: 1,
    description: 'Un quai de départ pour les récupérateurs que vous enverrez seuls dans les profondeurs.',
    bientot: 'Le recrutement et les sorties des récupérateurs',
  },
];
