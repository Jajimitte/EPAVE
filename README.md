# Épave

Exploration spatiale sombre, jouable dans le navigateur (téléphone et PC).

**Jouer : https://jajimitte.github.io/epave/**

- Conception validée : [DESIGN.md](DESIGN.md) (à lire avant toute étape).
- Code : HTML, CSS et JavaScript (modules ES), sans étape de build. `index.html`, `css/`, `src/` (code), `data/` (chiffres et textes, modifiables sans toucher au code).
- Essai local : `node tests/serveur.mjs` puis ouvrir http://localhost:8765/
- Tests automatiques (Playwright) : `node tests/e1.mjs captures` (titre, Phare, options, sauvegarde), `node tests/e2.mjs captures` (galaxies, expédition, fluidité), `node tests/e2b.mjs captures` (zone morte, radar, zoom, soute, commandes, migration) et `node tests/e2c.mjs captures` (galaxies immenses, distorsion, fin de galaxie, brouillard en morceaux, migration d'E2b)
