// Point d'entrée : crée les écrans, branche la sauvegarde et l'horloge, affiche le titre.

import './reglages.js';
import './audio.js';
import { ecrans } from './ecrans.js';
import { partie } from './sauvegarde.js';
import { horloge } from './horloge.js';
import { duree } from './outils.js';
import { definirApresImport } from './options.js';
import { creerTitre } from './titre.js';
import { creerPhare } from './phare.js';
import { creerExpedition } from './expedition.js';
import { TEXTES } from '../data/textes.js';
import { HORLOGE } from '../data/regles.js';

const racine = document.getElementById('jeu');

const titre = creerTitre({
  commencer: () => { partie.nouvelle(); ecrans.afficher('phare'); },
  continuer: () => {
    const depuis = partie.derniereHeureEnregistree();
    partie.charger();
    if (!partie.etat) { titre.rafraichir(); return; }
    // Temps passé hors du jeu : prévient les abonnés (la future Baie d'expédition).
    horloge.rattraper(depuis, 'ouverture');
    ecrans.afficher('phare');
  },
});
const phare = creerPhare({
  partir: () => ecrans.afficher('expedition'),
  menu: () => { partie.sauverMaintenant(); ecrans.afficher('titre'); },
});
const expedition = creerExpedition({ rentrer: () => ecrans.afficher('phare') });

racine.append(titre.element, phare.element, expedition.element);
ecrans.enregistrer('titre', titre);
ecrans.enregistrer('phare', phare);
ecrans.enregistrer('expedition', expedition);

definirApresImport(() => ecrans.afficher('phare'));

// Pour l'instant, seule une annonce discrète signale une longue absence.
horloge.surRattrapage((ms, raison) => {
  if (ms >= HORLOGE.absenceSignaleeMs && partie.etat) ecrans.message(`${TEXTES.general.absence} ${duree(ms)}.`);
  if (raison === 'retour') partie.programmer();
});

partie.surErreurEcriture(() => ecrans.message(TEXTES.general.sauvegardeImpossible, 5000));

ecrans.afficher('titre');
document.documentElement.classList.add('pret');
// Accès pour les essais automatiques (tests/e1.mjs).
window.EPAVE = { ecrans, partie, horloge, expedition, pret: true };
