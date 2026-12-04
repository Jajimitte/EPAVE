// Ressources du jeu, dans l'ordre de la barre. soute : true = ressource du vaisseau,
// absente des réserves du Phare (le carburant, depuis E2b).

export const RESSOURCES = [
  { id: 'ferraille', nom: 'Ferraille', description: 'Métal récupéré sur les épaves. Sert à presque tout construire.' },
  { id: 'carburant', nom: 'Carburant', soute: true, description: 'Dans la soute du vaisseau, pleine à chaque départ. Un saut vers une autre galaxie en coûtera 1.' },
  { id: 'echantillons', nom: 'Échantillons', description: "Prélèvements organiques. Le Labo en tire ses remèdes." },
  { id: 'donnees', nom: 'Données', description: 'Fragments de mémoire de bord. Une porte ancienne en demande 2.' },
  { id: 'noyaux', nom: 'Noyaux', description: "Le cœur d'un nid-mère éteint. Sert à construire les modules du Phare." },
];
