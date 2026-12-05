// Essai de l'étape E1 « comme un vrai joueur » : node tests/e1.mjs [dossier-captures]
// Nécessite Playwright (require('playwright') disponible). Échoue au premier problème.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { demarrerServeur } from './serveur.mjs';
import { lancerNavigateur } from './navigateur.mjs';

const require = createRequire(import.meta.url);
const dossier = process.argv[2] || 'captures';
mkdirSync(dossier, { recursive: true });
const PORT = 8766;
const URL = `http://localhost:${PORT}/`;
const serveur = await demarrerServeur(PORT);
const navigateur = await lancerNavigateur();
let echecs = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'ÉCHEC'} ${msg}`); if (!cond) echecs++; };

async function ouvrir({ largeur, hauteur, tactile = false, contexte = null }) {
  const ctx = contexte || await navigateur.newContext({ viewport: { width: largeur, height: hauteur }, hasTouch: tactile, isMobile: tactile });
  const page = await ctx.newPage();
  page.erreurs = [];
  page.on('console', (m) => { if (m.type() === 'error') page.erreurs.push(m.text()); });
  page.on('pageerror', (e) => page.erreurs.push(e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.EPAVE?.pret);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}

const pasDeDefilement = (page) => page.evaluate(() => {
  const d = document.documentElement;
  return d.scrollHeight <= innerHeight && d.scrollWidth <= innerWidth;
});

// Tout élément interactif visible fait au moins 44 px ; tout texte visible au moins 16 px.
const auditTailles = (page) => page.evaluate(() => {
  const petits = [];
  for (const n of document.querySelectorAll('button, input, textarea, [role="switch"]')) {
    const r = n.getBoundingClientRect();
    if (!r.width || n.closest('[hidden]') || getComputedStyle(n).visibility === 'hidden') continue;
    if (n.type === 'range') { if (r.height < 44) petits.push(`curseur ${r.height}`); continue; }
    if (r.width < 43.5 || r.height < 43.5) petits.push(`${n.textContent.trim().slice(0, 20) || n.className} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const textes = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const t = w.currentNode;
    if (!t.textContent.trim() || !t.parentElement.getClientRects().length) continue;
    const taille = parseFloat(getComputedStyle(t.parentElement).fontSize);
    if (taille < 16) textes.push(`${t.textContent.trim().slice(0, 20)} (${taille}px)`);
  }
  // Débordements : texte coupé dans les modules.
  const coupes = [...document.querySelectorAll('.module')].filter((m) => m.offsetParent && m.scrollHeight > m.clientHeight + 1).map((m) => m.dataset.id);
  // Rien d'interactif ne sort de l'écran.
  for (const n of document.querySelectorAll('button')) {
    const r = n.getBoundingClientRect();
    if (r.width && !n.closest('[hidden]') && (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1)) coupes.push(`hors écran : ${n.textContent.trim().slice(0, 20)}`);
  }
  return { petits, textes, coupes };
});

// --- 1. Première visite, téléphone portrait ------------------------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 390, hauteur: 844, tactile: true });
  ok(await page.locator('text=Continuer').isHidden(), 'sans sauvegarde, pas de bouton Continuer');
  await page.screenshot({ path: `${dossier}/390-titre.png` });
  await page.getByRole('button', { name: 'Nouvelle partie' }).tap();
  ok(await page.locator('#ecran-phare').isVisible(), 'Nouvelle partie ouvre le Phare');
  await page.waitForTimeout(600);
  const sauve = await page.evaluate(() => JSON.parse(localStorage.getItem('epave.partie')));
  ok(sauve?.version === 4 && sauve.ressources.ferraille === 25, 'sauvegarde écrite avec numéro de version');
  ok(sauve.modules.baie.construit === false && sauve.modules.chantier.construit === true, 'Baie en échafaudage, Chantier construit');
  const a = await auditTailles(page);
  ok(!a.petits.length, `cibles >= 44 px ${a.petits.join(', ')}`);
  ok(!a.textes.length, `textes >= 16 px ${a.textes.join(', ')}`);
  ok(!a.coupes.length, `aucun module coupé ${a.coupes.join(', ')}`);
  ok(await pasDeDefilement(page), 'Phare sans défilement (390x844)');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${dossier}/390-phare.png` });

  // Chaque module ouvre sa fenêtre.
  for (const id of ['chantier', 'atelier', 'labo', 'marche', 'cartographie', 'archives', 'infirmerie', 'baie']) {
    await page.locator(`.module[data-id="${id}"]`).tap();
    const titre = await page.locator('dialog[open] h2').textContent();
    const texte = await page.locator('dialog[open] .fenetre-corps').textContent();
    ok(texte.includes('Arrive bientôt'), `module ${id} : fenêtre « ${titre} » avec « Arrive bientôt »`);
    if (id === 'baie') { ok(texte.includes('1 noyau'), 'Baie : coût 1 noyau affiché'); await page.waitForTimeout(300); await page.screenshot({ path: `${dossier}/390-baie.png` }); }
    if (id === 'marche') ok(texte.includes('2 noyaux'), 'Marché : coût 2 noyaux affiché');
    await page.getByRole('button', { name: 'Fermer' }).last().tap();
    ok(!(await page.locator('dialog[open]').count()), `fenêtre ${id} fermée`);
  }

  // Barre des ressources.
  await page.locator('.barre-ressources').tap();
  // E2b : le carburant n'est plus une réserve du Phare (soute du vaisseau).
  ok((await page.locator('dialog[open] li').count()) === 4, 'réserves : 4 ressources détaillées');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dossier}/390-reserves.png` });
  await page.locator('dialog[open] .bouton-fermer').tap();

  // Options : taille de texte « Très grande », toujours sans débordement.
  await page.locator('.phare-bas-secondaire .bouton-icone').first().tap();
  await page.getByRole('radio', { name: 'Très grande' }).tap();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dossier}/390-options.png` });
  await page.locator('dialog[open] .bouton-fermer').tap();
  const b = await auditTailles(page);
  ok(!b.coupes.length && await pasDeDefilement(page), `texte très grand : pas de module coupé ni de défilement ${b.coupes.join(', ')}`);
  await page.screenshot({ path: `${dossier}/390-phare-texte-tres-grand.png` });

  // Expédition au tactile (l'écran complet est testé par tests/e2.mjs) : toucher un point,
  // joystick qui apparaît sous le pouce, retour au Phare (avec confirmation).
  await page.getByRole('button', { name: /Partir en expédition/ }).tap();
  await page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 60000 });
  ok(await page.locator('.joystick.pose, .joystick.actif').count() === 0, 'joystick caché tant que le pouce n\'est pas posé');
  const ae = await auditTailles(page);
  ok(!ae.coupes.length, `expédition, texte très grand : rien hors écran ${ae.coupes.join(', ')}`);
  const zone = await page.locator('.exp-carte').boundingBox();
  const avant = await page.evaluate(() => window.EPAVE.expedition.etat);
  const pv = await page.evaluate(({ x, y }) => window.EPAVE.expedition.versEcran(x, y), avant);
  await page.touchscreen.tap(pv.x + 100, pv.y - 120);
  await page.waitForTimeout(1500);
  const apres = await page.evaluate(() => window.EPAVE.expedition.etat);
  ok(apres.x > avant.x + 50 && apres.y < avant.y - 50, 'toucher un point : le vaisseau y va seul');
  // E2b : vue plus large, le point touché est plus loin ; on attend l'arrivée (et l'arrêt).
  await page.waitForFunction(() => !window.EPAVE.expedition.etat.cible, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(900);
  const cx = zone.x + zone.width * 0.7, cy = zone.y + zone.height * 0.6;
  await page.evaluate(({ cx, cy }) => {
    const j = document.querySelector('.exp-carte');
    const ev = (type, x, y) => j.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true, button: 0 }));
    ev('pointerdown', cx, cy); ev('pointermove', cx - 60, cy);
    window.__finJoy = () => ev('pointerup', cx - 60, cy);
  }, { cx, cy });
  const x0 = (await page.evaluate(() => window.EPAVE.expedition.etat)).x;
  await page.waitForTimeout(600);
  ok(await page.locator('.joystick.actif').isVisible(), 'joystick visible sous le pouce');
  await page.screenshot({ path: `${dossier}/390-expedition.png` });
  await page.evaluate(() => window.__finJoy());
  const x1 = (await page.evaluate(() => window.EPAVE.expedition.etat)).x;
  ok(x1 < x0 - 40, 'joystick : le vaisseau part à gauche');
  await page.getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.getByRole('button', { name: 'Retour au Phare' }).tap();
  ok(await page.locator('#ecran-phare').isVisible(), 'Rentrer au Phare');
  ok(!page.erreurs.length, `console sans erreur (390) ${page.erreurs.join(' | ')}`);

  // --- 2. Continuer, absence, export / import ----------------------------------------
  await page.evaluate(() => window.EPAVE.partie.sauverMaintenant());
  await page.evaluate(() => {
    window.EPAVE.partie.etat = null; // sinon la sauvegarde de fermeture écraserait la modification
    const d = JSON.parse(localStorage.getItem('epave.partie'));
    d.derniereHeure -= 3 * 3600 * 1000 + 12 * 60 * 1000; // absent 3 h 12
    d.ressources.noyaux = 3;
    localStorage.setItem('epave.partie', JSON.stringify(d));
  });
  await page.reload();
  await page.waitForFunction(() => window.EPAVE?.pret);
  const recu = await page.evaluate(() => new Promise((ok) => {
    window.EPAVE.horloge.surRattrapage((ms, raison) => ok({ ms, raison }));
    document.querySelector('#ecran-titre .bouton-principal').click();
  }));
  ok(await page.locator('#ecran-phare').isVisible(), 'Continuer ouvre le Phare');
  ok(recu.raison === 'ouverture' && recu.ms >= 3 * 3600e3 + 12 * 60e3 && recu.ms < 3 * 3600e3 + 13 * 60e3, `horloge : temps hors du jeu calculé (${Math.round(recu.ms / 60000)} min)`);
  ok(await page.locator('.annonce', { hasText: 'absent 3 h 12 min' }).isVisible(), 'annonce « Vous étiez absent 3 h 12 min »');
  ok((await page.locator('.ressource-noyaux .ressource-valeur').textContent()) === '3', 'ressources rechargées depuis la sauvegarde');
  ok((await page.evaluate(() => document.documentElement.style.fontSize)) === '20px', 'taille du texte gardée après rechargement');

  await page.locator('.phare-bas-secondaire .bouton-icone').first().tap();
  await page.getByRole('button', { name: 'Exporter le code' }).tap();
  const code = await page.locator('.champ-code').inputValue();
  ok(/^EPAVE\d+-[A-Za-z0-9_-]+-[0-9a-f]{6}$/.test(code), 'code d\'export lisible');
  await page.locator('dialog[open] .bouton-fermer').tap();
  await page.evaluate(() => window.EPAVE.partie.modifier((e) => { e.ressources.noyaux = 0; }));

  await page.locator('.phare-bas-secondaire .bouton-icone').first().tap();
  await page.getByRole('button', { name: 'Importer un code' }).tap();
  await page.locator('.champ-code').fill('n\'importe quoi');
  await page.getByRole('button', { name: 'Charger ce code' }).tap();
  ok(await page.locator('.texte-alerte').textContent() !== '', 'code invalide refusé avec un message');
  await page.locator('.champ-code').fill(code.slice(0, -10) + 'AAAA' + code.slice(-6));
  await page.getByRole('button', { name: 'Charger ce code' }).tap();
  ok((await page.locator('.texte-alerte').textContent()).length > 5 && (await page.locator('.ressource-noyaux .ressource-valeur').textContent()) === '0', 'code abîmé refusé');
  await page.locator('.champ-code').fill(`  ${code}\n`);
  await page.getByRole('button', { name: 'Charger ce code' }).tap();
  ok((await page.locator('.ressource-noyaux .ressource-valeur').textContent()) === '3', 'import : la partie exportée revient');
  await page.screenshot({ path: `${dossier}/390-apres-import.png` });
  ok(!page.erreurs.length, `console sans erreur (continuer, import) ${page.erreurs.join(' | ')}`);

  // Nouvelle partie avec sauvegarde existante : confirmation.
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'Nouvelle partie' }).tap();
  ok(await page.locator('dialog[open]', { hasText: 'remplacée' }).isVisible(), 'Nouvelle partie demande confirmation si une partie existe');
  await page.getByRole('button', { name: 'Annuler' }).tap();
  ok(await page.locator('#ecran-titre').isVisible(), 'Annuler garde la partie');
  await ctx.close();
}

// --- 3. PC 1366x768, clavier et souris ------------------------------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dossier}/1366-titre.png` });
  await page.keyboard.press('Enter');
  ok(await page.locator('#ecran-phare').isVisible(), 'clavier : Entrée sur Nouvelle partie');
  ok(await page.evaluate(() => document.activeElement.dataset.id) === 'chantier', 'focus initial sur le Chantier');
  await page.keyboard.press('ArrowRight');
  ok(await page.evaluate(() => document.activeElement.dataset.id) === 'cartographie', 'flèche droite -> Cartographie');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  ok(await page.evaluate(() => document.activeElement.dataset.id) === 'baie', 'flèches bas -> Baie');
  await page.keyboard.press('Enter');
  ok(await page.locator('dialog[open] h2').textContent() === "Baie d'expédition", 'Entrée ouvre la Baie');
  await page.keyboard.press('Escape');
  ok(await page.evaluate(() => document.activeElement.dataset.id) === 'baie', 'Échap ferme et rend le focus');
  await page.keyboard.press('ArrowDown');
  ok(await page.evaluate(() => document.activeElement.classList.contains('bouton-partir')), 'flèche bas -> Partir en expédition');
  const a = await auditTailles(page);
  ok(!a.petits.length && !a.textes.length && !a.coupes.length, `PC : tailles et débordements ${[...a.petits, ...a.textes, ...a.coupes].join(', ')}`);
  ok(await pasDeDefilement(page), 'Phare sans défilement (1366x768)');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${dossier}/1366-phare.png` });
  await page.locator('.module[data-id="chantier"]').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dossier}/1366-chantier.png` });
  await page.keyboard.press('Escape');

  // Pilotage clavier : flèches, ZQSD, WASD.
  ok(await page.evaluate(() => document.activeElement.dataset.id) === 'chantier', 'Échap après un clic rend le focus au module');
  await page.focus('.bouton-partir');
  await page.keyboard.press('Enter');
  ok(await page.locator('#ecran-expedition').isVisible(), 'clavier : Partir en expédition');
  await page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 60000 });
  ok(await page.locator('.joystick.pose, .joystick.actif').count() === 0, 'pas de joystick au clavier / souris');
  // E2b : touches par position physique (QWERTY simulé ici ; ZQSD sur AZERTY : tests/e2b.mjs).
  for (const [touche, axe, signe] of [['ArrowRight', 'x', 1], ['w', 'y', -1], ['a', 'x', -1], ['s', 'y', 1], ['d', 'x', 1]]) {
    await page.waitForTimeout(900); // arrêt (inertie de la touche précédente)
    const v0 = await page.evaluate(() => window.EPAVE.expedition.etat);
    await page.keyboard.down(touche); await page.waitForTimeout(450); await page.keyboard.up(touche);
    const v1 = await page.evaluate(() => window.EPAVE.expedition.etat);
    ok((v1[axe] - v0[axe]) * signe > 20, `touche ${touche} déplace le vaisseau`);
  }
  // Cliquer un point, puis piloter : le pilotage annule la destination.
  const zone = await page.locator('.exp-carte').boundingBox();
  await page.mouse.click(zone.x + zone.width / 2 - 200, zone.y + zone.height / 2 + 120);
  await page.waitForTimeout(200);
  ok((await page.evaluate(() => window.EPAVE.expedition.etat)).cible, 'clic : destination posée');
  await page.screenshot({ path: `${dossier}/1366-expedition.png` });
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(100); await page.keyboard.up('ArrowUp');
  ok(!(await page.evaluate(() => window.EPAVE.expedition.etat)).cible, 'piloter annule la destination');

  // Clics frénétiques : aller-retours, fenêtres, options.
  const rentrer = async () => {
    await page.getByRole('button', { name: 'Rentrer au Phare' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).click();
    await page.getByRole('button', { name: 'Retour au Phare' }).click();
  };
  for (let i = 0; i < 12; i++) {
    await rentrer();
    await page.getByRole('button', { name: /Partir en expédition/ }).click();
    await page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 60000 });
  }
  await rentrer();
  for (let i = 0; i < 15; i++) {
    await page.locator('.module').nth(i % 8).click({ force: true, noWaitAfter: true }).catch(() => {});
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: 'Options' }).click();
  for (let i = 0; i < 10; i++) await page.locator('.interrupteur').click();
  ok(await page.locator('.interrupteur').getAttribute('aria-checked') === 'true', 'mode calme : activé par défaut, toujours cohérent après 10 clics');
  await page.keyboard.press('Escape');
  ok(!(await page.locator('dialog').count()), 'aucune fenêtre restée ouverte');
  const exp = await page.evaluate(() => window.EPAVE.partie.etat.expeditions);
  ok(exp === 13, `compteur d'expéditions cohérent (${exp})`);
  ok(!page.erreurs.length, `console sans erreur (PC) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 4. Téléphone couché 844x390 ------------------------------------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 844, hauteur: 390, tactile: true });
  await page.screenshot({ path: `${dossier}/844-titre.png` });
  await page.getByRole('button', { name: 'Nouvelle partie' }).tap();
  const a = await auditTailles(page);
  ok(!a.petits.length && !a.textes.length && !a.coupes.length, `paysage : tailles et débordements ${[...a.petits, ...a.textes, ...a.coupes].join(', ')}`);
  ok(await pasDeDefilement(page), 'Phare sans défilement (844x390)');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${dossier}/844-phare.png` });
  await page.getByRole('button', { name: /Options/ }).tap();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dossier}/844-options.png` });
  await page.locator('dialog[open] .bouton-fermer').tap();
  await page.getByRole('button', { name: /Partir en expédition/ }).tap();
  await page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 60000 });
  await page.screenshot({ path: `${dossier}/844-expedition.png` });
  ok(!page.erreurs.length, `console sans erreur (paysage) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 5. Fluidité : processeur ralenti 4 fois (téléphone moyen) ------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 390, hauteur: 844, tactile: true });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const mesurer = () => page.evaluate(() => new Promise((ok) => {
    let n = 0, pire = 0, prec = performance.now();
    const debut = prec;
    const f = (t) => { n++; pire = Math.max(pire, t - prec); prec = t; if (t - debut < 3000) requestAnimationFrame(f); else ok({ ips: Math.round(n / ((t - debut) / 1000)), pire: Math.round(pire) }); };
    requestAnimationFrame(f);
  }));
  const titre = await mesurer();
  await page.getByRole('button', { name: 'Nouvelle partie' }).tap();
  const phare = await mesurer();
  await page.getByRole('button', { name: /Partir en expédition/ }).tap();
  await page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 60000 });
  const exp = await mesurer();
  // E2d : l'expédition est en 3D ; sans carte graphique, les essais l'affichent par un WebGL
  // logiciel (calculé par le processeur) : son chiffre est donné à titre indicatif, mesuré en
  // détail par tests/e2d.mjs. Le titre et le Phare (2D) restent jugés ici.
  console.log(`     CPU x4 — titre ${titre.ips} i/s (pire ${titre.pire} ms), Phare ${phare.ips} i/s (pire ${phare.pire} ms), expédition 3D en WebGL logiciel ${exp.ips} i/s (pire ${exp.pire} ms)`);
  ok(phare.ips >= 50 && titre.ips >= 50, 'titre et Phare fluides avec un processeur 4 fois plus lent');
  await ctx.close();
}

await navigateur.close();
serveur.close();
console.log(echecs ? `\n${echecs} échec(s).` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
