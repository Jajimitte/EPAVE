// Fenêtre Options : mode calme, taille du texte, qualité graphique, volume, commandes du clavier (écran
// Commandes, commandes.js), export et import de la sauvegarde.
// ouvrirOptions({ apresImport }) : apresImport est appelé quand un code a été chargé.

import { el } from './outils.js';
import { ecrans } from './ecrans.js';
import { reglages } from './reglages.js';
import { partie } from './sauvegarde.js';
import { ouvrirCommandes } from './commandes.js';
import { TEXTES } from '../data/textes.js';
import { TAILLES_TEXTE } from '../data/regles.js';
import { QUALITES } from '../data/rendu3d.js';

const T = TEXTES.options;
let apresImportParDefaut = () => {};

export function definirApresImport(fn) { apresImportParDefaut = fn; }

export function ouvrirOptions({ apresImport = apresImportParDefaut } = {}) {
  const v = reglages.valeurs;

  // Mode calme : interrupteur.
  const interrupteur = el('button', {
    class: 'interrupteur', type: 'button', role: 'switch', id: 'opt-calme',
    'aria-checked': String(v.modeCalme), 'aria-describedby': 'opt-calme-aide', 'data-focus-fenetre': '',
    onclick: () => {
      const n = !reglages.valeurs.modeCalme;
      reglages.changer('modeCalme', n);
      interrupteur.setAttribute('aria-checked', String(n));
      etatCalme.textContent = n ? 'Activé' : 'Désactivé';
    },
  }, el('span', { class: 'interrupteur-piste', 'aria-hidden': 'true' }, el('span', { class: 'interrupteur-bouton' })));
  const etatCalme = el('span', { class: 'option-etat' }, v.modeCalme ? 'Activé' : 'Désactivé');

  // Taille du texte : groupe de choix.
  const tailles = el('div', { class: 'choix-groupe', role: 'radiogroup', 'aria-labelledby': 'opt-taille' },
    TAILLES_TEXTE.map((t) => el('button', {
      class: 'choix', type: 'button', role: 'radio', 'aria-checked': String(v.tailleTexte === t.id),
      'data-id': t.id,
      onclick: (e) => {
        reglages.changer('tailleTexte', t.id);
        for (const b of tailles.children) b.setAttribute('aria-checked', String(b.dataset.id === t.id));
        e.currentTarget.focus();
      },
    }, t.nom)));
  tailles.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const liste = [...tailles.children];
    const i = liste.indexOf(document.activeElement);
    const n = liste[(i + (e.key === 'ArrowRight' ? 1 : liste.length - 1)) % liste.length];
    n.click();
  });

  // Qualité graphique : groupe de choix (résolution, halo lumineux, rochers, particules).
  const qualites = el('div', { class: 'choix-groupe', role: 'radiogroup', 'aria-labelledby': 'opt-qualite', 'aria-describedby': 'opt-qualite-aide' },
    Object.entries(QUALITES).map(([id, q]) => el('button', {
      class: 'choix', type: 'button', role: 'radio', 'aria-checked': String(v.qualite === id),
      'data-id': id,
      onclick: (e) => {
        reglages.changer('qualite', id);
        for (const b of qualites.children) b.setAttribute('aria-checked', String(b.dataset.id === id));
        e.currentTarget.focus();
      },
    }, q.nom)));
  for (const groupe of [qualites]) groupe.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    const liste = [...groupe.children];
    const i = liste.indexOf(document.activeElement);
    liste[(i + (e.key === 'ArrowRight' ? 1 : liste.length - 1)) % liste.length].click();
  });

  // Volume.
  const valeurVolume = el('output', { class: 'option-etat', for: 'opt-volume' }, `${v.volume} %`);
  const curseur = el('input', {
    type: 'range', id: 'opt-volume', min: 0, max: 100, step: 5, value: v.volume, class: 'curseur',
    'aria-describedby': 'opt-volume-aide',
    oninput: (e) => {
      const n = Number(e.target.value);
      valeurVolume.textContent = `${n} %`;
      e.target.style.setProperty('--rempli', `${n}%`);
      reglages.changer('volume', n);
    },
  });
  curseur.style.setProperty('--rempli', `${v.volume}%`);

  // Sauvegarde : export / import.
  const zoneCode = el('div', { class: 'zone-code' });
  const bExport = el('button', { class: 'bouton', type: 'button', onclick: () => afficherExport() }, T.exporter);
  const bImport = el('button', { class: 'bouton', type: 'button', onclick: () => afficherImport() }, T.importer);

  function afficherExport() {
    zoneCode.replaceChildren();
    const code = partie.exporterCode();
    if (!code) { zoneCode.append(el('p', { class: 'texte-secondaire' }, T.aucunePartie)); return; }
    const champ = el('textarea', { class: 'champ-code', readonly: true, rows: 3, 'aria-label': 'Code de sauvegarde', spellcheck: 'false' });
    champ.value = code;
    const bCopier = el('button', { class: 'bouton bouton-principal', type: 'button', onclick: async () => {
      champ.select();
      try { await navigator.clipboard.writeText(code); } catch { document.execCommand?.('copy'); }
      ecrans.message(T.copie);
    } }, T.copier);
    zoneCode.append(champ, el('div', { class: 'rangee' }, bCopier));
    champ.focus();
    champ.select();
  }

  function afficherImport() {
    zoneCode.replaceChildren();
    const champ = el('textarea', { class: 'champ-code', rows: 3, placeholder: T.collerIci, 'aria-label': T.collerIci, spellcheck: 'false' });
    const erreur = el('p', { class: 'texte-alerte', role: 'alert' });
    const bCharger = el('button', { class: 'bouton bouton-principal', type: 'button', onclick: () => {
      const r = partie.importerCode(champ.value);
      if (!r.ok) { erreur.textContent = r.erreur; champ.focus(); return; }
      fermer();
      ecrans.message(T.importOk);
      apresImport();
    } }, T.charger);
    zoneCode.append(champ, erreur, el('div', { class: 'rangee' }, bCharger));
    champ.focus();
  }

  const contenu = el('div', { class: 'options' },
    el('div', { class: 'option' },
      el('div', { class: 'option-tete' },
        el('label', { for: 'opt-calme', class: 'option-nom' }, T.modeCalme),
        el('div', { class: 'option-commande' }, etatCalme, interrupteur)),
      el('p', { id: 'opt-calme-aide', class: 'option-aide' }, T.modeCalmeAide)),
    el('div', { class: 'option' },
      el('div', { class: 'option-nom', id: 'opt-taille' }, T.tailleTexte),
      tailles),
    el('div', { class: 'option' },
      el('div', { class: 'option-nom', id: 'opt-qualite' }, T.qualite),
      qualites,
      el('p', { id: 'opt-qualite-aide', class: 'option-aide' }, T.qualiteAide)),
    el('div', { class: 'option' },
      el('div', { class: 'option-tete' },
        el('label', { for: 'opt-volume', class: 'option-nom' }, T.volume), valeurVolume),
      curseur,
      el('p', { id: 'opt-volume-aide', class: 'option-aide' }, T.volumeAide)),
    el('div', { class: 'option' },
      el('div', { class: 'option-tete' },
        el('div', { class: 'option-nom' }, T.commandes),
        el('button', { class: 'bouton', type: 'button', onclick: () => ouvrirCommandes() }, T.commandesBouton)),
      el('p', { class: 'option-aide option-commandes-aide' }, T.commandesAide)),
    el('div', { class: 'option' },
      el('div', { class: 'option-nom' }, T.sauvegarde),
      el('p', { class: 'option-aide' }, T.sauvegardeAide),
      el('div', { class: 'rangee' }, bExport, bImport),
      zoneCode));

  const fermer = ecrans.fenetre({ titre: T.titre, contenu, classe: 'fenetre-options' });
  return fermer;
}
