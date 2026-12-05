// Essai de l'étape E2 « comme un vrai joueur » : node tests/e2.mjs [dossier-captures]
// Nécessite Playwright (require('playwright') disponible). Compte les échecs, ne s'arrête pas.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { demarrerServeur } from './serveur.mjs';
import { lancerNavigateur } from './navigateur.mjs';
import { genererGalaxie, metaGalaxie } from '../src/galaxie.js';

const require = createRequire(import.meta.url);
const dossier = process.argv[2] || 'captures';
mkdirSync(dossier, { recursive: true });
const PORT = 8767;
const URL = `http://localhost:${PORT}/`;
const serveur = await demarrerServeur(PORT);
const navigateur = await lancerNavigateur();
let echecs = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'ÉCHEC'} ${msg}`); if (!cond) echecs++; };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

// --- 0. Génération (sans navigateur) ------------------------------------------------
const tailles = {};
for (let s = 1; s < 400; s++) { const g = genererGalaxie(s); (tailles[g.taille.id] ??= []).push(s); }
ok(['petite', 'moyenne', 'grande'].every((t) => tailles[t]?.length > 50), `trois tailles tirées (${Object.entries(tailles).map(([t, l]) => `${t} ${l.length}`).join(', ')})`);
ok(JSON.stringify(genererGalaxie(777)) === JSON.stringify(genererGalaxie(777)), 'même graine = même galaxie');
ok(JSON.stringify(genererGalaxie(777)) !== JSON.stringify(genererGalaxie(778)), 'graine différente = autre galaxie');
{
  let maxSpacingFail = 0, sansNidmere = 0, sansSortie = 0, nebEpaves = 0, nebN = 0, autresEpaves = 0, autresN2 = 0, marchandsMorte = 0;
  let mortePois = 0, morteN = 0, autresPois = 0, autresN = 0;
  for (let s = 1; s < 400; s++) {
    const g = genererGalaxie(s);
    const pts = [...g.pois, ...g.sorties];
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y) < 239) maxSpacingFail++;
    if (g.pois.filter((p) => p.type === 'nidmere').length !== 1) sansNidmere++;
    if (g.sorties.length < 1 || g.sorties.length > 3) sansSortie++;
    const epaves = g.pois.filter((p) => p.type === 'epave').length / g.taille.pois;
    if (g.particularite.id === 'nebuleuse') { nebEpaves += epaves; nebN++; } else if (g.particularite.id === 'lourde') { autresEpaves += epaves; autresN2++; }
    if (g.particularite.id === 'morte') { marchandsMorte += g.pois.filter((p) => p.type === 'marchand').length; mortePois += g.pois.length / g.taille.pois; morteN++; } else { autresPois += g.pois.length / g.taille.pois; autresN++; }
    if (g.pois.some((p) => Math.hypot(p.x, p.y) > g.rayon - 150)) maxSpacingFail++;
  }
  ok(!maxSpacingFail, 'espacement minimum et marge de bordure respectés (399 galaxies)');
  ok(!sansNidmere && !sansSortie, 'un nid-mère et 1 à 3 sorties dans chaque galaxie');
  const rapport = (nebEpaves / nebN) / (autresEpaves / autresN2);
  ok(rapport > 1.75 && rapport < 2.25, `nébuleuse : deux fois plus d'épaves (rapport ${rapport.toFixed(2)})`);
  ok(marchandsMorte === 0 && mortePois / morteN < 0.6 * (autresPois / autresN), 'galaxie morte : aucun marchand, peu de points d\'intérêt');
  const neb = genererGalaxie(tailles.petite.find((s) => genererGalaxie(s).particularite.id === 'nebuleuse'));
  ok(neb.rayonScanner === 325, 'nébuleuse : scanner divisé par 2');
  ok(/^[A-Z][a-z]+-\d+$/.test(genererGalaxie(5).nom), `nom généré dans le style Kessar-7 (${genererGalaxie(5).nom})`);
}
const graine = (taille, part) => tailles[taille].find((s) => !part || genererGalaxie(s).particularite.id === part);

// --- Outils navigateur -------------------------------------------------------------
async function ouvrir({ largeur, hauteur, tactile = false, echelle = 1, contexte = null }) {
  const ctx = contexte || await navigateur.newContext({ viewport: { width: largeur, height: hauteur }, hasTouch: tactile, isMobile: tactile, deviceScaleFactor: echelle });
  const page = await ctx.newPage();
  page.erreurs = [];
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver Message|GPU stall due to ReadPixels/.test(m.text())) page.erreurs.push(m.text()); });
  page.on('pageerror', (e) => page.erreurs.push(e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.EPAVE?.pret);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}
// E2d : la scène 3D se charge à l'entrée en expédition ; on attend qu'elle tourne.
const etat = async (page) => {
  await page.waitForFunction(() => !window.EPAVE.partie.etat?.expedition || !document.querySelector('#ecran-expedition')?.offsetParent || window.EPAVE.expedition.pret, null, { timeout: 60000 });
  return page.evaluate(() => window.EPAVE.expedition.etat);
};
const ecran = (page, x, y) => page.evaluate(([x, y]) => window.EPAVE.expedition.versEcran(x, y), [x, y]);
const teleporter = (page, x, y) => page.evaluate(([x, y]) => window.EPAVE.expedition.teleporter(x, y), [x, y]);
async function toucher(page, tactile, x, y) {
  const p = await ecran(page, x, y);
  if (tactile) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
}
// Point de la carte libre de tout bouton (repères du radar, zoom, bandeaux) près de (x, y).
const libre = (page, x, y) => page.evaluate(([x, y]) => {
  for (let r = 0; r < 200; r += 12) {
    for (let k = 0; k < (r ? 12 : 1); k++) {
      const a = (k / 12) * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      const n = document.elementFromPoint(px, py);
      if (n && n.tagName === 'CANVAS' && n.classList.contains('exp-canvas')) return { x: px, y: py };
    }
  }
  return { x, y };
}, [x, y]);
const panneauOuvert = (page) => page.locator('dialog[open]').count().then((n) => n > 0);
const attendrePanneau = (page, ms = 12000) => page.waitForSelector('dialog[open]', { timeout: ms }).then(() => true, () => false);
const fermerPanneau = async (page) => { await page.locator('dialog[open] .bouton-fermer').click(); await attendre(100); };

const auditTailles = (page) => page.evaluate(() => {
  const petits = [], textes = [], coupes = [];
  for (const n of document.querySelectorAll('button, input, textarea, [role="switch"]')) {
    const r = n.getBoundingClientRect();
    if (!r.width || n.closest('[hidden]') || getComputedStyle(n).visibility === 'hidden') continue;
    if (r.width < 43.5 || r.height < 43.5) petits.push(`${n.textContent.trim().slice(0, 24) || n.className} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) coupes.push(`hors écran : ${n.textContent.trim().slice(0, 24)}`);
  }
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const t = w.currentNode;
    if (!t.textContent.trim() || !t.parentElement.getClientRects().length) continue;
    const taille = parseFloat(getComputedStyle(t.parentElement).fontSize);
    if (taille < 16) textes.push(`${t.textContent.trim().slice(0, 20)} (${taille}px)`);
  }
  // Texte coupé (débordement) dans l'interface d'expédition et les panneaux.
  for (const n of document.querySelectorAll('.exp-hud *, dialog[open] *, #ecran-bilan *')) {
    if (!n.getClientRects().length || n.children.length) continue;
    if (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflow !== 'visible') coupes.push(`coupé : ${n.textContent.trim().slice(0, 24)}`);
  }
  // Une fenêtre ne doit pas avoir à défiler.
  for (const c of document.querySelectorAll('dialog[open] .fenetre-corps')) if (c.scrollHeight > c.clientHeight + 1) coupes.push(`fenêtre qui défile : ${c.textContent.trim().slice(0, 24)}`);
  const d = document.documentElement;
  if (d.scrollHeight > innerHeight || d.scrollWidth > innerWidth) coupes.push('la page défile');
  return { petits, textes, coupes };
});
async function verifierTailles(page, nom) {
  const a = await auditTailles(page);
  ok(!a.petits.length && !a.textes.length && !a.coupes.length, `${nom} : cibles 44 px, texte 16 px, rien de coupé ${[...a.petits, ...a.textes, ...a.coupes].join(' | ')}`);
}
// Le vaisseau et le joystick ne sont jamais sous l'interface.
const vaisseauDegage = (page) => page.evaluate(() => {
  const e = window.EPAVE.expedition.etat;
  const p = window.EPAVE.expedition.versEcran(e.x, e.y);
  for (const n of document.querySelectorAll('.exp-hud > *:not([hidden])')) {
    const r = n.getBoundingClientRect();
    if (p.x > r.left - 16 && p.x < r.right + 16 && p.y > r.top - 16 && p.y < r.bottom + 16) return false;
  }
  return true;
});

// Approche « joueur » : on se place à distance, puis on touche le point d'intérêt
// jusqu'à l'amarrage (le premier toucher peut tomber sur un point encore caché).
async function allerVers(page, tactile, cible, distance = 0.8) {
  const e = await etat(page);
  const d = Math.hypot(cible.x - e.x, cible.y - e.y);
  if (d > e.rayonScanner * 1.2) {
    const u = (e.rayonScanner * distance) / d;
    await teleporter(page, cible.x - (cible.x - e.x) * u, cible.y - (cible.y - e.y) * u);
    await attendre(150);
  }
  for (let k = 0; k < 6 && !(await panneauOuvert(page)); k++) {
    // Point caché sous l'interface (repère du radar, zoom) : on touche le repère du radar
    // s'il y en a un pour ce point, sinon le point lui-même.
    const p = await ecran(page, cible.x, cible.y);
    const sousInterface = await page.evaluate(([x, y]) => !document.elementFromPoint(x, y)?.classList.contains('exp-canvas'), [p.x, p.y]);
    const repere = page.locator(`.exp-repere[data-cible="${'type' in cible && ['troudenoir', 'faille', 'porte'].includes(cible.type) ? 'sortie' : 'poi'}${cible.i}"]`);
    if (sousInterface && await repere.count()) { if (tactile) await repere.tap(); else await repere.click(); } else await toucher(page, tactile, cible.x, cible.y);
    if (await attendrePanneau(page, 3500)) break;
  }
  const ouvert = await panneauOuvert(page);
  if (!ouvert && process.env.DEBUG) {
    const e2 = await etat(page);
    console.log('DEBUG allerVers', JSON.stringify({ cible, pos: [e2.x, e2.y], d: Math.hypot(e2.x - cible.x, e2.y - cible.y), c: e2.cible, proche: e2.proche, z: e2.zoneMorte }));
    await page.screenshot({ path: `${dossier}/debug-${Date.now()}.png` });
  }
  return ouvert;
}

// --- 1. Téléphone portrait, toucher et joystick ----------------------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 390, hauteur: 844, tactile: true, echelle: 2 });
  await page.getByRole('button', { name: 'Nouvelle partie' }).tap();
  const avant = await page.evaluate(() => ({ ...window.EPAVE.partie.etat.ressources }));
  await page.getByRole('button', { name: /Partir en expédition/ }).tap();
  ok(await page.locator('#ecran-expedition').isVisible(), 'Partir en expédition ouvre une galaxie');
  const e0 = await etat(page);
  const sauve = await page.evaluate(() => JSON.parse(localStorage.getItem('epave.partie')));
  ok(sauve.version === 4 && sauve.expedition?.graine === e0.graine && sauve.expedition.profondeur === 1, 'expédition sauvegardée tout de suite (version 4, graine, profondeur 1)');
  ok((await page.locator('.exp-nom').textContent()) === e0.nom && (await page.locator('.exp-meta').textContent()).includes('Profondeur 1'), `nom, profondeur, taille et particularité affichés (${await page.locator('.exp-meta').textContent()})`);
  ok(e0.pois.every((p) => p.etat === 0 || Math.hypot(p.x - e0.x, p.y - e0.y) <= e0.rayonScanner + 1), 'au départ, seul ce qui est dans le scanner est visible');
  await page.waitForTimeout(400);
  ok(await vaisseauDegage(page), 'le vaisseau n\'est pas caché par l\'interface (390)');
  await verifierTailles(page, 'expédition 390');
  await page.screenshot({ path: `${dossier}/390-exp-depart.png` });
  // Rentrer tout de suite : nouvelle graine à la sortie suivante.
  await page.getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).tap();
  ok(await page.locator('#ecran-bilan').isVisible(), 'Rentrer au Phare (confirmé) : écran de retour');
  await page.getByRole('button', { name: 'Retour au Phare' }).tap();
  await page.getByRole('button', { name: /Partir en expédition/ }).tap();
  ok((await etat(page)).graine !== e0.graine, 'nouvelle graine à chaque sortie');
  await page.getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.getByRole('button', { name: 'Retour au Phare' }).tap();

  // Galaxie choisie : moyenne, gravité lourde.
  const G = graine('moyenne', 'lourde');
  await page.evaluate((g) => window.EPAVE.partir(g), G);
  let e = await etat(page);
  ok(e.graine === G && e.taille === 'moyenne' && e.particularite === 'lourde', `galaxie ${e.nom} (moyenne, gravité lourde)`);

  // Toucher un point : le vaisseau y va seul, avec un repère.
  const vues0 = e.casesVues;
  const p0 = await ecran(page, e.x, e.y);
  const dest = await libre(page, p0.x + 120, p0.y - 160);
  await page.touchscreen.tap(dest.x, dest.y);
  await page.waitForTimeout(150);
  e = await etat(page);
  ok(e.cible && !e.cible.objet, 'toucher un point : destination posée');
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${dossier}/390-exp-destination.png` });
  await page.waitForFunction(() => !window.EPAVE.expedition.etat.cible, null, { timeout: 8000 }).catch(() => {});
  const e1 = await etat(page);
  const z = e1.zoom;
  ok(!e1.cible && Math.hypot(e1.x - (e.cible.x), e1.y - (e.cible.y)) < 8, `le vaisseau arrive et s'arrête en douceur (vitesse ${Math.round(Math.hypot(e1.vx, e1.vy))})`);
  ok(e1.casesVues > vues0, `le scanner lève le brouillard en route (${vues0} -> ${e1.casesVues} cases)`);
  ok(Math.abs(Math.atan2(Math.sin(e1.angle - Math.atan2(e.cible.y - e.y, e.cible.x - e.x)), Math.cos(e1.angle - Math.atan2(e.cible.y - e.y, e.cible.x - e.x)))) < 0.3, 'vaisseau orienté dans le sens de la marche');
  void z;

  // Joystick tactile : il apparaît sous le pouce (vrais événements tactiles).
  const cdp = await ctx.newCDPSession(page);
  const touche = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const dest2 = await libre(page, dest.x - 100, dest.y + 250);
  await page.touchscreen.tap(dest2.x, dest2.y); // une destination, que le joystick doit annuler
  await page.waitForTimeout(100);
  const ej0 = await etat(page);
  ok(Boolean(ej0.cible), 'destination posée avant le joystick');
  const pouce = await libre(page, 250, 600);
  await touche('touchStart', pouce.x, pouce.y);
  await page.waitForTimeout(60);
  const jo = await page.locator('.joystick').boundingBox();
  ok(jo && Math.abs(jo.x + jo.width / 2 - pouce.x) < 3 && Math.abs(jo.y + jo.height / 2 - pouce.y) < 3, 'le joystick apparaît là où le pouce se pose');
  for (let k = 1; k <= 6; k++) { await touche('touchMove', pouce.x - k * 12, pouce.y); await page.waitForTimeout(16); }
  await page.evaluate(() => window.EPAVE.expedition.etat); // (le joystick n'est pas un bouton)
  await page.waitForTimeout(700);
  ok(await page.locator('.joystick.actif').count() === 1, 'joystick actif en glissant');
  ok(!(await etat(page)).cible, 'le pilotage au joystick annule la destination');
  await page.screenshot({ path: `${dossier}/390-exp-joystick.png` });
  const ej1 = await etat(page);
  await touche('touchEnd');
  ok(ej1.x < ej0.x - 60 && Math.abs(ej1.vy) < 10 && ej1.vx < -100, `joystick : le vaisseau part à gauche (${Math.round(ej1.x - ej0.x)}, vitesse ${Math.round(ej1.vx)} ; ${Math.round(ej1.vy)})`);
  ok(await page.locator('.joystick.pose, .joystick.actif').count() === 0, 'le joystick disparaît quand on lève le pouce');
  await page.waitForTimeout(1000);
  const ej2 = await etat(page);
  ok(Math.hypot(ej2.vx, ej2.vy) < 5, 'freinage doux jusqu\'à l\'arrêt');

  // Planète : sonder (on essaie les planètes jusqu'à trouver du butin).
  const planetes = e.pois.filter((p) => p.type === 'planete');
  let sondee = false;
  for (const pl of planetes) {
    if (!(await allerVers(page, true, pl))) continue;
    const titre = await page.locator('dialog[open] h2').textContent();
    ok(titre === 'Planète', `amarrage à ${pl.i} : panneau « ${titre} »`);
    await page.waitForTimeout(250);
    if (!sondee) await page.screenshot({ path: `${dossier}/390-exp-planete.png` });
    const cargo0 = (await etat(page)).cargaison;
    await page.locator('dialog[open]').getByRole('button', { name: 'Sonder' }).tap();
    const cargo1 = (await etat(page)).cargaison;
    const gagne = Object.keys(cargo1).some((k) => cargo1[k] > cargo0[k]);
    ok((await etat(page)).pois[pl.i].etat === 3, 'planète marquée comme visitée');
    await page.waitForTimeout(250);
    if (gagne && !sondee) {
      sondee = true;
      await page.screenshot({ path: `${dossier}/390-exp-sondage.png` });
      ok(await page.locator('dialog[open] .liste-effets').isVisible(), 'sondage : ressources affichées et placées dans la cargaison');
      await page.locator('dialog[open]').getByRole('button', { name: 'Continuer' }).tap();
      const affiche = await page.locator('.exp-cargo[data-id="ferraille"] .exp-cargo-valeur').textContent();
      ok(Number(affiche) === cargo1.ferraille, `cargaison affichée à l'écran (${affiche} ferraille)`);
      break;
    }
    await fermerPanneau(page);
  }
  ok(sondee, 'au moins une planète a donné des ressources');

  // Une planète déjà sondée ne se sonde plus.
  const plv = (await etat(page)).pois.find((p) => p.type === 'planete' && p.etat === 3);
  await page.locator('.exp-action').waitFor({ state: 'visible', timeout: 2000 }).catch(() => {});
  if (await page.locator('.exp-action').isVisible()) {
    await page.locator('.exp-action').tap();
    ok((await page.locator('dialog[open]').textContent()).includes('Déjà sondée') && !(await page.locator('dialog[open]').getByRole('button', { name: 'Sonder' }).count()), `planète ${plv.i} déjà sondée : plus de bouton Sonder`);
    await fermerPanneau(page);
  }

  // Contamination : elle augmente le butin des planètes.
  await page.evaluate(() => { window.EPAVE.partie.etat.expedition.contamination = 40; });
  await page.waitForTimeout(200);
  ok((await page.locator('.exp-jauge-valeur').textContent()) === '40 %' && (await page.locator('.exp-contamination').getAttribute('data-niveau')) === '1', 'jauge de contamination à jour (40 %, niveau notable)');
  const autre = (await etat(page)).pois.find((p) => p.type === 'planete' && p.etat !== 3);
  if (autre && await allerVers(page, true, autre)) {
    ok((await page.locator('dialog[open]').textContent()).includes('augmenté de 40 %'), 'panneau de planète : bonus de contamination annoncé');
    await fermerPanneau(page);
  }

  // Signal : événement à choix.
  const sig = e.pois.find((p) => p.type === 'signal');
  ok(await allerVers(page, true, sig), 'amarrage au signal');
  const nbChoix = await page.locator('dialog[open] .bouton-choix').count();
  ok(nbChoix >= 2 && nbChoix <= 3, `signal : ${nbChoix} choix`);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dossier}/390-exp-signal.png` });
  await verifierTailles(page, 'panneau signal 390');
  await page.locator('dialog[open] .bouton-choix').first().tap();
  ok(await page.locator('dialog[open] .panneau-choix-fait').isVisible(), 'signal : le choix et sa conséquence sont affichés');
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dossier}/390-exp-signal-resultat.png` });
  await page.locator('dialog[open]').getByRole('button', { name: 'Continuer' }).tap();
  ok((await etat(page)).pois[sig.i].etat === 3, 'signal marqué comme traité');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dossier}/390-exp-visite.png` });

  // Épave et nid : panneau descriptif, étape à venir.
  for (const [type, attendu] of [['epave', "Abordage à l'étape E5"], ['nid', "Combat à l'étape E4"], ['nidmere', "Combat à l'étape E4"]]) {
    const p = e.pois.find((q) => q.type === type);
    if (!p) continue;
    if (await allerVers(page, true, p)) {
      ok((await page.locator('dialog[open]').textContent()).includes(attendu), `${type} : « ${attendu} »`);
      if (type === 'nidmere') { await page.waitForTimeout(250); await page.screenshot({ path: `${dossier}/390-exp-nidmere.png` }); await verifierTailles(page, 'panneau nid-mère 390'); }
      await fermerPanneau(page);
    }
  }

  // Sortie : en s'approchant, le scanner lit la destination.
  const s0 = e.sorties[0];
  ok(await allerVers(page, true, s0, 1.1), `approche de la sortie (${s0.type}) : panneau ouvert`);
  const texte = await page.locator('dialog[open]').textContent();
  const m = metaGalaxie(s0.destination.graine);
  ok(texte.includes("Saut à l'étape E3") && texte.includes(m.nom) && texte.includes(m.taille.nom) && texte.includes(m.particularite.nom) && texte.includes(String(s0.destination.profondeur)),
    `sortie : destination lue (${m.nom}, profondeur ${s0.destination.profondeur}, ${m.taille.nom}, ${m.particularite.nom})`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dossier}/390-exp-sortie-panneau.png` });
  await verifierTailles(page, 'panneau sortie 390');
  await fermerPanneau(page);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${dossier}/390-exp-sortie.png` });
  ok(!(await panneauOuvert(page)), 'le panneau de sortie ne se rouvre pas tout seul tant qu\'on reste à côté');
  ok((await etat(page)).profondeur === 1 && (await page.locator('.exp-meta').textContent()).includes('Profondeur 1'), 'pas de saut en E2');

  // Rechargement de la page, puis Continuer : même galaxie, même endroit.
  await page.waitForTimeout(300);
  const avantRecharge = await etat(page);
  await page.reload();
  await page.waitForFunction(() => window.EPAVE?.pret);
  ok((await page.locator('.bouton-titre .bouton-detail').textContent()).includes(avantRecharge.nom), 'titre : « Continuer » indique la galaxie en cours');
  await page.getByRole('button', { name: /Continuer/ }).tap();
  ok(await page.locator('#ecran-expedition').isVisible(), 'Continuer reprend dans la galaxie');
  const apres = await etat(page);
  ok(apres.nom === avantRecharge.nom && Math.hypot(apres.x - avantRecharge.x, apres.y - avantRecharge.y) < 3, `même galaxie, même endroit (écart ${Math.hypot(apres.x - avantRecharge.x, apres.y - avantRecharge.y).toFixed(1)})`);
  // E2c : le brouillard est rejoué depuis la trace simplifiée du scanner (quelques cases de bord près).
  ok(Math.abs(apres.casesVues - avantRecharge.casesVues) < 12, `brouillard retrouvé (${avantRecharge.casesVues} -> ${apres.casesVues} cases vues)`);
  ok(JSON.stringify(apres.pois.map((p) => p.etat)) === JSON.stringify(avantRecharge.pois.map((p) => p.etat)), 'points visités et identifiés retrouvés');
  ok(JSON.stringify(apres.cargaison) === JSON.stringify(avantRecharge.cargaison) && Math.abs(apres.contamination - avantRecharge.contamination) < 0.5, 'cargaison et contamination retrouvées');
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dossier}/390-exp-apres-rechargement.png` });

  // Retour au Phare avec cargaison.
  await page.getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dossier}/390-exp-confirmer-retour.png` });
  await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dossier}/390-bilan.png` });
  await verifierTailles(page, 'bilan 390');
  const bilan = await page.locator('#ecran-bilan').textContent();
  ok(bilan.includes(apres.nom) && bilan.includes('Temps passé') && bilan.includes('Planète') && bilan.includes('Signal'), 'écran de retour : galaxie, temps, points visités');
  ok(bilan.includes(`+${apres.cargaison.ferraille}`), `écran de retour : ressources rapportées (+${apres.cargaison.ferraille} ferraille)`);
  await page.getByRole('button', { name: 'Retour au Phare' }).tap();
  const res = await page.evaluate(() => window.EPAVE.partie.etat);
  ok(res.expedition === null && res.ressources.ferraille === avant.ferraille + apres.cargaison.ferraille && res.ressources.echantillons === avant.echantillons + apres.cargaison.echantillons,
    'la cargaison rejoint les réserves du Phare, l\'expédition est close');
  ok((await page.locator('.ressource-ferraille .ressource-valeur').textContent()) === String(res.ressources.ferraille), 'réserves du Phare à jour');
  await page.getByRole('button', { name: /Partir en expédition/ }).tap();
  ok((await etat(page)).contamination < 1 && Object.values((await etat(page)).cargaison).every((x) => x === 0), 'nouvelle sortie : contamination à 0, cargaison vide');
  ok(!page.erreurs.length, `console sans erreur (390) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 2. PC 1366x768 : clavier, souris, petite et grande galaxies ------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  await page.keyboard.press('Enter');
  for (const [taille, part] of [['petite', null], ['grande', null]]) {
    const G = graine(taille, part);
    await page.evaluate((g) => window.EPAVE.partir(g), G);
    let e = await etat(page);
    ok(e.taille === taille, `galaxie ${e.nom} : ${taille}, ${e.particularite}`);
    ok(await page.evaluate(() => document.activeElement.classList.contains('exp-carte')), 'focus sur la carte (Entrée et Espace ne déclenchent pas « Rentrer »)');
    // E2b : touches par position physique (clavier QWERTY simulé ici ; ZQSD sur AZERTY : tests/e2b.mjs).
    for (const [touche, axe, signe] of [['ArrowRight', 'x', 1], ['ArrowUp', 'y', -1], ['s', 'y', 1], ['d', 'x', 1], ['a', 'x', -1], ['w', 'y', -1]]) {
      await page.waitForTimeout(900); // le vaisseau s'arrête (inertie de la touche précédente)
      const v0 = await etat(page);
      await page.keyboard.down(touche); await page.waitForTimeout(700); await page.keyboard.up(touche);
      const v1 = await etat(page);
      ok((v1[axe] - v0[axe]) * signe > 25, `touche ${touche} : le vaisseau avance (${Math.round(v1[axe] - v0[axe])})`);
    }
    // Clic sur un point puis pilotage : la destination est annulée.
    e = await etat(page);
    const p = await ecran(page, e.x, e.y);
    await page.mouse.click(p.x - 200, p.y + 100);
    await page.waitForTimeout(120);
    ok((await etat(page)).cible, 'clic : destination posée');
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(120); await page.keyboard.up('ArrowUp');
    ok(!(await etat(page)).cible, 'le pilotage au clavier annule la destination');
    // Limite de la galaxie (E2b) : on la franchit, la zone morte commence.
    await teleporter(page, e.rayon - 200, 0);
    await page.keyboard.down('ArrowRight'); await page.waitForTimeout(2000);
    const eb = await etat(page);
    await page.keyboard.up('ArrowRight');
    ok(Math.hypot(eb.x, eb.y) > e.rayon + 60 && eb.zoneMorte, `la limite se franchit : zone morte (${Math.round(Math.hypot(eb.x, eb.y))} / ${e.rayon})`);
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${dossier}/1366-${taille}-bordure.png` });
    // Clic sur un point d'intérêt : amarrage ; Entrée examine ce qui est à portée.
    const ep = e.pois.find((q) => q.type === 'epave' || q.type === 'marchand' || q.type === 'anomalie');
    if (ep) {
      ok(await allerVers(page, false, ep), `clic sur ${ep.type} : amarrage et panneau`);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${dossier}/1366-${taille}-${ep.type}.png` });
      await page.keyboard.press('Escape');
      await page.focus('.exp-carte');
      await page.keyboard.press('Enter');
      ok(await panneauOuvert(page), 'Entrée sur la carte : examine le point à portée');
      await page.keyboard.press('Escape');
    }
    await page.focus('.exp-carte');
    await page.keyboard.press('Escape');
    ok(!(await panneauOuvert(page)), 'Échap sur la carte : rien ne s\'ouvre (Échap sert à fermer)');
    await page.getByRole('button', { name: 'Rentrer au Phare' }).click();
    ok(await page.locator('dialog[open] h2').textContent() === 'Rentrer au Phare ?', '« Rentrer au Phare » demande confirmation');
    if (taille === 'petite') {
      await page.locator('dialog[open]').getByRole('button', { name: 'Rester' }).click();
      ok(!(await panneauOuvert(page)), '« Rester » garde l\'expédition');
      await page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 30000 });
  await page.evaluate(() => window.EPAVE.expedition.revelerTout());
      await teleporter(page, 0, 0);
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${dossier}/1366-petite-coeur.png` });
      await verifierTailles(page, 'expédition 1366');
      await page.getByRole('button', { name: 'Rentrer au Phare' }).click();
    }
    await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).click();
    await page.getByRole('button', { name: 'Retour au Phare' }).click();
  }

  // Clics frénétiques : carte, panneaux, aller-retours.
  await page.evaluate((g) => window.EPAVE.partir(g), graine('moyenne', 'nebuleuse'));
  const box = await page.locator('.exp-carte').boundingBox();
  for (let i = 0; i < 40; i++) await page.mouse.click(box.x + 100 + ((i * 197) % (box.width - 200)), box.y + 120 + ((i * 131) % (box.height - 240)), { delay: 0 });
  for (let i = 0; i < 6; i++) {
    await page.locator('.exp-galaxie').click();
    await page.keyboard.press('Escape');
    await page.locator('.exp-cargaison').click();
    await page.keyboard.press('Escape');
  }
  await page.locator('.exp-galaxie').click();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dossier}/1366-infos-galaxie.png` });
  await page.keyboard.press('Escape');
  for (let i = 0; i < 6; i++) {
    await page.getByRole('button', { name: 'Rentrer au Phare' }).click();
    await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).click();
    await page.getByRole('button', { name: 'Retour au Phare' }).click();
    await page.getByRole('button', { name: /Partir en expédition/ }).click();
  }
  ok(!(await panneauOuvert(page)) && await page.locator('#ecran-expedition').isVisible(), 'clics frénétiques : état cohérent');
  ok(!page.erreurs.length, `console sans erreur (PC) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 3. Téléphone couché 844x390, nébuleuse -------------------------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 844, hauteur: 390, tactile: true, echelle: 2 });
  await page.getByRole('button', { name: 'Nouvelle partie' }).tap();
  await page.evaluate((g) => window.EPAVE.partir(g), graine('moyenne', 'nebuleuse'));
  const e = await etat(page);
  ok(e.rayonScanner === 325, 'nébuleuse : scanner réduit de moitié');
  await page.waitForTimeout(500);
  ok(await vaisseauDegage(page), 'le vaisseau n\'est pas caché par l\'interface (844)');
  await verifierTailles(page, 'expédition 844');
  await page.screenshot({ path: `${dossier}/844-exp-depart.png` });
  const sig = e.pois.find((p) => p.type === 'signal');
  if (await allerVers(page, true, sig)) {
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${dossier}/844-exp-signal.png` });
    await verifierTailles(page, 'panneau signal 844');
    await page.locator('dialog[open] .bouton-choix').last().tap();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${dossier}/844-exp-signal-resultat.png` });
    await verifierTailles(page, 'résultat de signal 844');
    await page.locator('dialog[open]').getByRole('button', { name: 'Continuer' }).tap();
  }
  const pl = e.pois.find((p) => p.type === 'planete');
  if (await allerVers(page, true, pl)) {
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${dossier}/844-exp-planete.png` });
    await verifierTailles(page, 'panneau planète 844');
    await page.locator('dialog[open]').getByRole('button', { name: 'Sonder' }).tap();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${dossier}/844-exp-sondage.png` });
    await verifierTailles(page, 'résultat de sondage 844');
    await fermerPanneau(page);
  }
  ok(await allerVers(page, true, e.sorties[0], 1.1), 'approche de la sortie (844)');
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dossier}/844-exp-sortie-panneau.png` });
  await verifierTailles(page, 'panneau sortie 844');
  await fermerPanneau(page);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dossier}/844-exp-sortie.png` });
  await page.getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dossier}/844-bilan.png` });
  await verifierTailles(page, 'bilan 844');
  ok(!page.erreurs.length, `console sans erreur (844) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 4. Migration d'une sauvegarde d'E1 (version 1) ------------------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  await page.evaluate(() => {
    const v1 = { version: 1, creeLe: Date.now() - 86400000, derniereHeure: Date.now() - 60000, tempsJeuMs: 123456,
      ressources: { ferraille: 31, carburant: 4, echantillons: 2, donnees: 1, noyaux: 3 },
      modules: { chantier: { construit: true }, baie: { construit: false } }, heros: { niveau: 1, experience: 0 }, expeditions: 5 };
    localStorage.setItem('epave.partie', JSON.stringify(v1));
  });
  await page.reload();
  await page.waitForFunction(() => window.EPAVE?.pret);
  await page.getByRole('button', { name: /Continuer/ }).click();
  ok(await page.locator('#ecran-phare').isVisible(), 'sauvegarde d\'E1 : Continuer ouvre le Phare');
  const d = await page.evaluate(() => { window.EPAVE.partie.sauverMaintenant(); return JSON.parse(localStorage.getItem('epave.partie')); });
  ok(d.version === 4 && d.expedition === null && d.ressources.ferraille === 31 && d.ressources.noyaux === 3 && d.expeditions === 5 && !('carburant' in d.ressources), 'migration v1 -> v4 : ressources gardées (sans carburant au Phare), aucune expédition en cours');
  // Expédition abîmée dans la sauvegarde : ignorée proprement.
  await page.evaluate(() => {
    window.EPAVE.partie.etat = null;
    const x = JSON.parse(localStorage.getItem('epave.partie'));
    x.expedition = { graine: 'abc', x: 'n' };
    localStorage.setItem('epave.partie', JSON.stringify(x));
  });
  await page.reload();
  await page.waitForFunction(() => window.EPAVE?.pret);
  await page.getByRole('button', { name: /Continuer/ }).click();
  ok(await page.locator('#ecran-phare').isVisible(), 'expédition illisible : retour au Phare sans erreur');
  ok(!page.erreurs.filter((x) => !x.includes('Sauvegarde illisible')).length, `console sans erreur (migration) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 5. Fluidité : processeur 4 fois plus lent, en mouvement ---------------------------
for (const [l, h, ech, tact] of [[390, 844, 2, true], [1366, 768, 1, false]]) {
  const { ctx, page } = await ouvrir({ largeur: l, hauteur: h, tactile: tact, echelle: ech });
  await page.evaluate(() => window.EPAVE.partie.nouvelle());
  await page.evaluate((g) => window.EPAVE.partir(g), graine('grande', 'lourde'));
  await page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 30000 });
  await page.evaluate(() => window.EPAVE.expedition.revelerTout());
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.focus('.exp-carte');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(4500); // laisse la résolution adaptative agir si besoin
  const r = await page.evaluate(() => new Promise((fin) => {
    const t = []; let prec = performance.now(); const debut = prec;
    const f = (now) => { t.push(now - prec); prec = now; if (now - debut < 4000) requestAnimationFrame(f); else fin(t); };
    requestAnimationFrame(f);
  }));
  await page.keyboard.up('ArrowLeft');
  r.shift();
  const moy = r.reduce((a, b) => a + b, 0) / r.length;
  const tri = [...r].sort((a, b) => a - b);
  const p95 = tri[Math.floor(tri.length * 0.95)];
  // Coût du dessin seul (temps de calcul d'une image, hors attente de l'écran).
  const cout = await page.evaluate(() => new Promise((fin) => {
    const mesures = []; let n = 0;
    const f = () => { const t0 = performance.now(); window.EPAVE.expedition.mesurerImage(); mesures.push(performance.now() - t0); if (++n < 120) requestAnimationFrame(f); else fin(mesures); };
    requestAnimationFrame(f);
  }));
  const coutMoy = cout.reduce((a, b) => a + b, 0) / cout.length;
  const densite = (await etat(page)).densite;
  console.log(`     CPU x4, ${l}x${h} (écran densité ${ech}, canvas densité ${densite}) : ${Math.round(1000 / moy)} i/s, ${moy.toFixed(1)} ms par image en moyenne, 95e centile ${p95.toFixed(1)} ms, calcul d'une image ${coutMoy.toFixed(1)} ms`);
  // E2d : rendu 3D ; sans carte graphique (SwiftShader) le nombre d'i/s est indicatif, e2d.mjs mesure.
  console.log(`     (indicatif, rendu logiciel) ${Math.round(1000 / moy)} i/s en mouvement, processeur 4 fois plus lent (${l}x${h})`);
  ok(!page.erreurs.length, `console sans erreur (fluidité) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

await navigateur.close();
serveur.close();
console.log(echecs ? `\n${echecs} échec(s).` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
