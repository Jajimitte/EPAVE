# Épave

Jeu web d'exploration spatiale sombre. Publié sur GitHub Pages depuis main, racine : https://jajimitte.github.io/epave/

## Avant tout
- Lire `DESIGN.md` (conception validée) avant chaque étape. Ne rien faire au-delà de l'étape demandée.
- Répondre en français, court : ce qui est fait, ce qui reste, ce qu'il faut tester, les questions numérotées.

## Décisions prises depuis DESIGN.md v3
- Le héros s'appelle **Ivo Marrec** (validé le 3 décembre 2026).

## Code
- HTML, CSS, JavaScript en modules ES, sans build. `src/` pour le code, `data/` pour les chiffres et textes, `css/` pour les styles.
- Chaque module de `src/` commence par un en-tête qui explique son rôle et son API ; le lire avant de le modifier.
- Une seule boucle d'animation : `horloge.chaqueImage` (`src/horloge.js`). Temps hors du jeu : `horloge.surRattrapage`.
- Entrées : passer par `src/entree.js` (vecteur, désignation d'un point, joystick), jamais lire les touches ailleurs.
- Sauvegarde : modifier l'état seulement via `partie.modifier` ; tout changement de format = nouvelle version + migration dans `src/sauvegarde.js`.
- Charte : couleurs et polices de `DESIGN.md`, tout dessiné en code, pas d'emoji, cibles de 44 px et texte de 16 px minimum, aucune page qui défile.

## Tests
- `node tests/e1.mjs captures` (Playwright) doit rester vert ; ajouter les vérifications de chaque nouvelle étape.
- Jouer comme un vrai joueur : 390×844, 844×390 et 1366×768, console sans erreur, clics frénétiques, regarder les captures et corriger.
- Fluidité : mesurer les images par seconde avec le processeur ralenti 4 fois.

## Git
- Une branche par étape, partie de main à jour, puis une pull request vers main avec un résumé en français.
- Dire dans la réponse quelles skills ont été utilisées (ou « aucune »).
