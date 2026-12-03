// Audio : préparé pour plus tard. Le lecteur de musique (fichiers importés par le joueur,
// gardés dans IndexedDB, une piste par situation) se branchera ici. Pour l'instant, ce
// module ne fait que suivre le volume choisi dans les Options.

import { reglages } from './reglages.js';

export const audio = {
  volume: reglages.valeurs.volume / 100,
  situation: null,

  // Situations prévues : phare, exploration, abordage, combat, gardien, crise, saut.
  jouerSituation(situation) {
    audio.situation = situation;
  },
};

reglages.surChangement((cle, valeur) => {
  if (cle === 'volume') audio.volume = valeur / 100;
});
