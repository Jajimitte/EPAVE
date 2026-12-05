// Essai de l'étape E2b « comme un vrai joueur » : node tests/e2b.mjs [dossier-captures]
// Grandes galaxies, croisière, zone morte (jusqu'à 10 millions d'unités), radar, zoom
// (molette, pincement, boutons, touches), touche E, écran Commandes, soute de carburant,
// migration d'une sauvegarde d'E2, fluidité au zoom le plus large.
// Nécessite Playwright (require('playwright') disponible). Compte les échecs, ne s'arrête pas.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { demarrerServeur } from './serveur.mjs';
import { lancerNavigateur } from './navigateur.mjs';
import { genererGalaxie } from '../src/galaxie.js';
import { deriver } from '../src/alea.js';
import { niveauRadar, radar, capaciteSoute } from '../src/vaisseau.js';
import { TAILLES, RADAR, GENERATION, CAMERA, RAYONS_E2B } from '../data/galaxies.js';
import { SIGNAUX } from '../data/evenements.js';

const require = createRequire(import.meta.url);
const dossier = process.argv[2] || 'captures';
mkdirSync(dossier, { recursive: true });
const PORT = 8768;
const URL = `http://localhost:${PORT}/`;
const serveur = await demarrerServeur(PORT);
const navigateur = await lancerNavigateur();
let echecs = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'ÉCHEC'} ${msg}`); if (!cond) echecs++; };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

// --- 0. Sans navigateur : tailles, répartition, modules du vaisseau ----------------------
const tailles = {};
for (let s = 1; s < 400; s++) { const g = genererGalaxie(s); (tailles[g.taille.id] ??= []).push(s); }
const graine = (taille, part) => tailles[taille].find((s) => !part || genererGalaxie(s).particularite.id === part);
// E2c : rayons agrandis (voir tests/e2c.mjs) ; les rayons d'E2b restent connus pour la migration.
ok(Object.values(RAYONS_E2B).join() === '4500,6900,9600' && TAILLES.every((t) => t.rayon > RAYONS_E2B[t.id] * 30), `rayons d'E2b gardés pour la migration ; rayons E2c ${TAILLES.map((t) => t.rayon).join(', ')}`);
{
  let trop = 0, externes = 0, total = 0, vides = 0, nnMin = Infinity;
  for (let s = 1; s < 200; s++) {
    const g = genererGalaxie(s);
    const pts = [...g.pois, ...g.sorties];
    for (let i = 0; i < pts.length; i++) {
      let m = Infinity;
      for (let j = 0; j < pts.length; j++) if (i !== j) m = Math.min(m, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
      nnMin = Math.min(nnMin, m);
      if (m < GENERATION.espacementPois - 1) trop++;
    }
    for (const p of g.pois) { total++; if (Math.hypot(p.x, p.y) > g.rayon * 0.5) externes++; if (Math.hypot(p.x, p.y) > g.rayon) vides++; }
  }
  ok(!trop, `espacement minimum (${GENERATION.espacementPois}) respecté ; plus petit écart entre voisins : ${Math.round(nnMin)}`);
  // Uniforme sur le disque utile : environ 72 % des points au-delà de la moitié du rayon.
  ok(externes / total > 0.62 && externes / total < 0.82, `points répartis sur tout le disque (${Math.round((100 * externes) / total)} % au-delà de la moitié du rayon)`);
  ok(!vides, 'aucun point d\'intérêt dans la zone morte');
  const moy = Object.fromEntries(['petite', 'moyenne', 'grande'].map((t) => [t, Math.round(tailles[t].slice(0, 30).reduce((a, s) => a + genererGalaxie(s).pois.length, 0) / 30)]));
  console.log(`     points d'intérêt en moyenne : petite ${moy.petite}, moyenne ${moy.moyenne}, grande ${moy.grande}`);
}
ok(niveauRadar() === 1 && radar().portee === RADAR.niveaux[0].portee && RADAR.niveaux.length === 3 && RADAR.niveaux[2].identifie && RADAR.niveaux[1].portee > RADAR.niveaux[0].portee,
  'radar : niveau 1 (une seule fonction), niveaux 2 et 3 décrits dans data/');
ok(capaciteSoute() === 4, 'soute : capacité 4 (une seule fonction)');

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
const recharger = async (page) => {
  await page.reload();
  await page.waitForFunction(() => window.EPAVE?.pret);
  await page.evaluate(() => document.fonts.ready);
};
// E2d : la scène 3D se charge à l'entrée en expédition ; on attend qu'elle tourne.
const etat = async (page) => {
  await page.waitForFunction(() => !window.EPAVE.partie.etat?.expedition || !document.querySelector('#ecran-expedition')?.offsetParent || window.EPAVE.expedition.pret, null, { timeout: 60000 });
  return page.evaluate(() => window.EPAVE.expedition.etat);
};
const ecran = (page, x, y) => page.evaluate(([x, y]) => window.EPAVE.expedition.versEcran(x, y), [x, y]);
const teleporter = (page, x, y) => page.evaluate(([x, y]) => window.EPAVE.expedition.teleporter(x, y), [x, y]);
const panneauOuvert = (page) => page.locator('dialog[open]').count().then((n) => n > 0);
const fermerPanneau = async (page) => { await page.locator('dialog[open] .bouton-fermer').last().click(); await attendre(100); };
const sauvegarde = (page) => page.evaluate(() => { window.EPAVE.partie.sauverMaintenant(); return JSON.parse(localStorage.getItem('epave.partie')); });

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
    if (getComputedStyle(t.parentElement).opacity === '0' || t.parentElement.closest('.exp-bandeau:not(.visible)')) continue;
    const taille = parseFloat(getComputedStyle(t.parentElement).fontSize);
    if (taille < 16) textes.push(`${t.textContent.trim().slice(0, 20)} (${taille}px)`);
  }
  for (const n of document.querySelectorAll('.exp-hud *, .exp-reperes *, dialog[open] *, #ecran-bilan *')) {
    if (!n.getClientRects().length || n.children.length) continue;
    if (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflow !== 'visible') coupes.push(`coupé : ${n.textContent.trim().slice(0, 24)}`);
  }
  // Plaques du haut : leur contenu ne déborde pas (jauge, soute, galaxie).
  for (const n of document.querySelectorAll('.exp-galaxie, .exp-contamination, .exp-soute, .exp-cargaison')) {
    if (!n.getClientRects().length) continue;
    const r = n.getBoundingClientRect();
    for (const c of n.querySelectorAll('*')) {
      const q = c.getBoundingClientRect();
      if (q.width && (q.right > r.right + 1 || q.left < r.left - 1)) { coupes.push(`déborde : ${c.textContent.trim().slice(0, 20)}`); break; }
    }
  }
  // Les plaques ne se chevauchent pas.
  const plaques = [...document.querySelectorAll('.exp-hud > *:not([hidden])')].map((n) => [n, n.getBoundingClientRect()]).filter(([, r]) => r.width);
  for (let i = 0; i < plaques.length; i++) for (let j = i + 1; j < plaques.length; j++) {
    const [a, ra] = plaques[i], [b, rb] = plaques[j];
    if (ra.left < rb.right - 1 && rb.left < ra.right - 1 && ra.top < rb.bottom - 1 && rb.top < ra.bottom - 1) coupes.push(`chevauchement : ${a.className.split(' ')[0]} / ${b.className.split(' ')[0]}`);
  }
  for (const c of document.querySelectorAll('dialog[open] .fenetre-corps')) if (c.scrollHeight > c.clientHeight + 1) coupes.push(`fenêtre qui défile : ${c.textContent.trim().slice(0, 24)}`);
  for (const c of document.querySelectorAll('dialog[open] .fenetre-cadre')) { const r = c.getBoundingClientRect(); if (r.top < -1 || r.bottom > innerHeight + 1) coupes.push('fenêtre coupée'); }
  const d = document.documentElement;
  if (d.scrollHeight > innerHeight || d.scrollWidth > innerWidth) coupes.push('la page défile');
  return { petits, textes, coupes };
});
async function verifierTailles(page, nom) {
  const a = await auditTailles(page);
  ok(!a.petits.length && !a.textes.length && !a.coupes.length, `${nom} : cibles 44 px, texte 16 px, rien de coupé ${[...a.petits, ...a.textes, ...a.coupes].join(' | ')}`);
}
// Le vaisseau n'est jamais sous l'interface ni sous un repère.
const vaisseauDegage = (page) => page.evaluate(() => {
  const e = window.EPAVE.expedition.etat;
  const p = window.EPAVE.expedition.versEcran(e.x, e.y);
  for (const n of document.querySelectorAll('.exp-hud > *:not([hidden]), .exp-repere')) {
    const r = n.getBoundingClientRect();
    if (p.x > r.left - 16 && p.x < r.right + 16 && p.y > r.top - 16 && p.y < r.bottom + 16) return n.className;
  }
  return true;
});
// Les repères ne sortent pas de l'écran et ne se chevauchent pas.
const reperesPropres = (page) => page.evaluate(() => {
  const l = [...document.querySelectorAll('.exp-repere')].map((n) => n.getBoundingClientRect());
  for (const r of l) if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) return 'hors écran';
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i], b = l[j];
    if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) return 'chevauchement';
  }
  return true;
});
const tenir = async (page, touche, ms) => { await page.keyboard.down(touche); await page.waitForTimeout(ms); await page.keyboard.up(touche); };
// Clavier AZERTY : la touche Z (caractère « z ») est à la place physique de W.
async function toucheAzerty(cdp, key, code, ms) {
  const vk = key.toUpperCase().charCodeAt(0);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, text: key, windowsVirtualKeyCode: vk });
  await attendre(ms);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk });
}
async function mesurerFluidite(page, ms = 3000) {
  const r = await page.evaluate((ms) => new Promise((fin) => {
    const t = []; let prec = performance.now(); const debut = prec;
    const f = (now) => { t.push(now - prec); prec = now; if (now - debut < ms) requestAnimationFrame(f); else fin(t); };
    requestAnimationFrame(f);
  }), ms);
  r.shift();
  const moy = r.reduce((a, b) => a + b, 0) / r.length;
  const tri = [...r].sort((a, b) => a - b);
  const cout = await page.evaluate(() => new Promise((fin) => {
    const m = []; let n = 0;
    const f = () => { const t0 = performance.now(); window.EPAVE.expedition.mesurerImage(); m.push(performance.now() - t0); if (++n < 90) requestAnimationFrame(f); else fin(m); };
    requestAnimationFrame(f);
  }));
  return { ips: 1000 / moy, moy, p95: tri[Math.floor(tri.length * 0.95)], calcul: cout.reduce((a, b) => a + b, 0) / cout.length };
}

// --- 1. PC 1366x768 : traversée, zone morte, 10 millions, zoom, radar, touche E -----------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  const cdp = await ctx.newCDPSession(page);
  await page.getByRole('button', { name: 'Nouvelle partie' }).click();
  ok(!(await page.locator('.barre-ressources .ressource-carburant').count()), 'Phare : le carburant n\'est plus dans la barre des réserves');
  await page.getByRole('button', { name: /Partir en expédition/ }).click();
  await page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 30000 });
  ok((await page.locator('.exp-soute-valeur').textContent()) === '4/4', 'départ : soute pleine affichée (4/4)');
  const G = graine('grande', 'lourde');
  await page.getByRole('button', { name: 'Rentrer au Phare' }).click();
  await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).click();
  await page.getByRole('button', { name: 'Retour au Phare' }).click();
  await page.evaluate((g) => window.EPAVE.partir(g), G);
  let e = await etat(page);
  ok(e.taille === 'grande' && e.rayon === TAILLES.find((t) => t.id === 'grande').rayon, `grande galaxie ${e.nom} (rayon ${e.rayon}, ${e.pois.length} points d'intérêt)`);
  ok(e.champ === CAMERA.champDefaut && e.zoom < 0.5, `vue large par défaut (champ ${e.champ} unités, zoom ${e.zoom.toFixed(2)} ; E2 : zoom 1)`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${dossier}/1366-depart.png` });
  await verifierTailles(page, 'expédition 1366');
  ok(await vaisseauDegage(page) === true, 'le vaisseau n\'est caché ni par l\'interface ni par un repère (1366)');

  // Radar : trois repères « inconnu » avec leur distance, une onde à chaque balayage.
  await page.evaluate(() => window.EPAVE.expedition.balayer());
  await page.waitForTimeout(200);
  const reps = await page.locator('.exp-repere.repere-radar').allTextContents();
  ok(reps.length === RADAR.reperes && reps.every((t) => /^INCONNU|^Inconnu/i.test(t) && /\d km$/.test(t.trim())), `radar : ${reps.length} repères « inconnu » avec distance (${reps.join(' | ')})`);
  e = await etat(page);
  const portee = radar().portee;
  ok(e.reperes.every((k) => { const o = k.startsWith('poi') ? e.pois[+k.slice(3)] : e.sorties[+k.slice(6)]; return o.etat === 0 && Math.hypot(o.x - e.x, o.y - e.y) <= portee + 5 && Math.hypot(o.x - e.x, o.y - e.y) > e.rayonScanner; }),
    'radar : seulement des points non détectés, au-delà du scanner et dans sa portée');
  ok(await reperesPropres(page) === true, 'repères dans l\'écran, sans chevauchement');
  await page.screenshot({ path: `${dossier}/1366-radar.png` });

  // Suivre un repère du radar jusqu'au point inconnu.
  const cle = e.reperes[0];
  await page.locator(`.exp-repere[data-cible="${cle}"]`).click();
  e = await etat(page);
  ok(e.cible?.radar === cle, `toucher un repère envoie le vaisseau dans sa direction (${cle})`);
  const debutSuivi = Date.now();
  await page.waitForFunction(() => document.querySelector('dialog[open]') || !window.EPAVE.expedition.etat.cible, null, { timeout: 40000 }).catch(() => {});
  e = await etat(page);
  const cibleSuivie = cle.startsWith('poi') ? e.pois[+cle.slice(3)] : e.sorties[+cle.slice(6)];
  ok(cibleSuivie.etat >= 2 && await panneauOuvert(page), `repère suivi : le point est identifié et son panneau s'ouvre (${cibleSuivie.type}, ${((Date.now() - debutSuivi) / 1000).toFixed(1)} s)`);
  await page.screenshot({ path: `${dossier}/1366-repere-atteint.png` });
  if (await panneauOuvert(page)) await page.keyboard.press('Escape');
  ok(!(await panneauOuvert(page)), 'Échap ferme le panneau');

  // Touche E : interagir avec une planète puis la sonder.
  const pl = e.pois.find((p) => p.type === 'planete' && p.etat !== 3);
  await teleporter(page, pl.x + 60, pl.y);
  await page.waitForTimeout(300);
  ok(await page.locator('.exp-action').isVisible() && (await page.locator('.exp-action .touche-clavier').textContent()) === 'E' && await page.locator('.exp-action .touche-clavier').isVisible(),
    'bouton d\'interaction : il affiche sa touche (E) sur PC');
  await page.screenshot({ path: `${dossier}/1366-touche-e.png` });
  await page.keyboard.press('e');
  ok(await panneauOuvert(page) && (await page.locator('dialog[open] h2').textContent()) === 'Planète', 'touche E : ouvre le panneau le plus proche');
  await page.keyboard.press('e');
  await page.waitForTimeout(150);
  ok((await etat(page)).pois[pl.i].etat === 3, 'touche E dans le panneau : sonde la planète');
  await page.screenshot({ path: `${dossier}/1366-sondage-touche-e.png` });
  await page.keyboard.press('Escape');

  // Fin de traversée en ligne droite, avec la croisière (E2c : la galaxie entière se traverse
  // en distorsion, voir tests/e2c.mjs ; ici, les 45 000 derniers km jusqu'à la zone morte).
  const R = e.rayon;
  await teleporter(page, R - 45000, 0);
  await page.keyboard.down('ArrowRight');
  const t0 = Date.now();
  let vMax = 0, croisMax = 0, vusEnRoute = 0, capture = false;
  const vus0 = (await etat(page)).pois.filter((p) => p.etat >= 1).length;
  for (;;) {
    await page.waitForTimeout(250);
    const s = await etat(page);
    vMax = Math.max(vMax, s.vitesse); croisMax = Math.max(croisMax, s.croisiere);
    if (!capture && s.x > -R * 0.2) { capture = true; await page.screenshot({ path: `${dossier}/1366-traversee.png` }); }
    if (s.x > R + 400 || Date.now() - t0 > 60000) { vusEnRoute = s.pois.filter((p) => p.etat >= 1).length - vus0; break; }
    if (await panneauOuvert(page)) await page.keyboard.press('Escape');
  }
  const duree = (Date.now() - t0) / 1000;
  e = await etat(page);
  ok(e.x > R, `45 000 km jusqu'à la sortie du disque en croisière : ${duree.toFixed(1)} s (${vusEnRoute} points détectés en route)`);
  ok(croisMax > 0.95 && vMax > 900, `croisière : la vitesse monte en tenant le cap (max ${Math.round(vMax)} u/s, normale 300)`);

  // Zone morte : annonce, repère de la galaxie, radar muet, étoiles qui se raréfient.
  ok(e.zoneMorte, 'au-delà du disque : zone morte');
  ok(await page.locator('.exp-bandeau.visible').isVisible() && (await page.locator('.exp-bandeau').textContent()).includes('Zone morte'), `annonce sobre : « ${(await page.locator('.exp-bandeau').textContent()).trim()} »`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dossier}/1366-zone-morte-entree.png` });
  await page.waitForTimeout(8000); // on vole longtemps dans le vide
  e = await etat(page);
  await page.keyboard.up('ArrowRight');
  ok(e.repereGalaxie && (await page.locator('.repere-galaxie').textContent()).includes(e.nom), `repère de la galaxie au bord de l'écran (${(await page.locator('.repere-galaxie').textContent()).trim()})`);
  ok(!(await page.locator('.repere-radar').count()) && !e.reperes.length, 'le radar ne trouve rien dans la zone morte');
  ok(e.lointain.fraction < 1 && e.lointain.eclat < 1, `étoiles lointaines plus rares et plus sombres (${Math.round(e.lointain.fraction * 100)} % gardées, éclat ${Math.round(e.lointain.eclat * 100)} %)`);
  const c0 = e.contamination;
  await page.waitForTimeout(2500);
  ok((await etat(page)).contamination > c0, 'la contamination continue de monter dans la zone morte');
  const casesAvant = e.casesVues;
  await page.waitForTimeout(500);
  ok((await etat(page)).casesVues === casesAvant, 'le brouillard ne s\'étend pas à la zone morte (rien à stocker)');
  await page.screenshot({ path: `${dossier}/1366-zone-morte.png` });
  await verifierTailles(page, 'zone morte 1366');

  // Très loin : 10 millions d'unités. Rendu, sauvegarde, rechargement.
  await teleporter(page, 1e7, 3.3e6);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(600);
  e = await etat(page);
  ok([e.x, e.y, e.cam.x, e.cam.y, e.zoom].every(Number.isFinite) && Math.abs(e.cam.x - e.x) < 2000, `10 millions d'unités : nombres et caméra sains (x ${Math.round(e.x)}, y ${Math.round(e.y)})`);
  ok(e.y < 3.3e6 - 50, 'on vole encore normalement là-bas');
  await page.screenshot({ path: `${dossier}/1366-dix-millions.png` });
  const textRepere = (await page.locator('.repere-galaxie').textContent()).trim();
  ok(/\d{1,2} \d{3} \d{3} km/.test(textRepere.replace(/ | /g, ' ')), `repère de la galaxie : ${textRepere}`);
  const avant = await etat(page);
  const sv = await sauvegarde(page);
  ok(Math.abs(sv.expedition.x - avant.x) < 1 && Math.abs(sv.expedition.y - avant.y) < 1, 'sauvegarde : position lointaine écrite telle quelle');
  ok(sv.expedition.brouillard.length < 7000, `sauvegarde : brouillard compact (${sv.expedition.brouillard.length} caractères pour une grande galaxie), sauvegarde entière ${JSON.stringify(sv).length} caractères`);
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  e = await etat(page);
  ok(Math.hypot(e.x - avant.x, e.y - avant.y) < 1 && e.zoneMorte, `recharger loin dans la zone morte : même endroit (écart ${Math.hypot(e.x - avant.x, e.y - avant.y).toFixed(2)})`);
  await page.waitForTimeout(300);
  ok(await page.locator('.exp-bandeau.visible').isVisible(), 'à la reprise dans la zone morte, l\'annonce est refaite');

  // Suivre le repère pour revenir (depuis un peu plus près, pour un essai de durée raisonnable).
  await teleporter(page, R + 6000, -2500);
  await page.waitForTimeout(200);
  await page.locator('.repere-galaxie').click();
  ok(Boolean((await etat(page)).cible), 'toucher le repère de la galaxie : cap sur la galaxie');
  await page.waitForFunction(() => !window.EPAVE.expedition.etat.zoneMorte, null, { timeout: 30000 }).catch(() => {});
  e = await etat(page);
  ok(!e.zoneMorte && Math.hypot(e.x, e.y) < R, `retour dans la galaxie en suivant le repère (${Math.round(Math.hypot(e.x, e.y))} / ${R})`);
  ok((await page.locator('.exp-bandeau').textContent()).includes(`Retour dans ${e.nom}`), `annonce de sortie : « ${(await page.locator('.exp-bandeau').textContent()).trim()} »`);
  await page.screenshot({ path: `${dossier}/1366-retour-galaxie.png` });

  // Zoom : molette, boutons, touches ; bornes ; mémorisé.
  await page.waitForFunction(() => !window.EPAVE.expedition.etat.cible, null, { timeout: 8000 }).catch(() => {});
  const zc = (await etat(page)).champVise;
  await page.mouse.move(683, 500);
  for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(40); }
  const zm = (await etat(page)).champVise;
  ok(zm > zc * 1.5, `molette vers soi : on voit plus loin (champ ${Math.round(zc)} -> ${Math.round(zm)})`);
  for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 300);
  await page.waitForTimeout(800);
  e = await etat(page);
  ok(e.champVise === CAMERA.champMax, `zoom le plus large borné (${e.champVise})`);
  ok(await page.locator('.exp-zoom-bouton[aria-label="Zoom arrière"]').getAttribute('aria-disabled') === 'true', 'bouton − grisé à la borne');
  await page.screenshot({ path: `${dossier}/1366-dezoom-max.png` });
  await verifierTailles(page, 'dézoom maximal 1366');
  ok(await vaisseauDegage(page) === true, 'vaisseau dégagé au zoom le plus large');
  for (let i = 0; i < 30; i++) await page.mouse.wheel(0, -300);
  await page.waitForTimeout(800);
  ok((await etat(page)).champVise === CAMERA.champMin, `zoom le plus serré borné (${CAMERA.champMin})`);
  await page.screenshot({ path: `${dossier}/1366-zoom-max.png` });
  await page.locator('.exp-zoom-bouton[aria-label="Zoom arrière"]').click();
  ok(Math.abs((await etat(page)).champVise - CAMERA.champMin * CAMERA.pas) < 1, 'bouton − : un cran');
  await page.locator('.exp-zoom-bouton[aria-label="Zoom avant"]').click({ force: true });
  await page.focus('.exp-carte');
  await page.keyboard.press('f');
  await page.keyboard.press('f');
  const zf = (await etat(page)).champVise;
  ok(Math.abs(zf - CAMERA.champMin * CAMERA.pas ** 2) < 2, 'touche F (zoom arrière) : deux crans');
  await page.keyboard.press('r');
  await page.keyboard.press('-');
  ok(Math.abs((await etat(page)).champVise - zf) < 2, 'touches R et - (toujours actives)');
  await page.waitForTimeout(600);
  const champGarde = (await etat(page)).champVise;
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  ok(Math.abs((await etat(page)).champVise - champGarde) < 1, `niveau de zoom mémorisé après rechargement (${Math.round(champGarde)})`);

  // Clavier AZERTY : Z et Q sont aux places de W et A.
  await page.focus('.exp-carte');
  let a0 = await etat(page);
  await toucheAzerty(cdp, 'q', 'KeyA', 450);
  let a1 = await etat(page);
  ok(a1.x < a0.x - 25, `AZERTY : Q fait aller à gauche (${Math.round(a1.x - a0.x)})`);
  a0 = a1;
  await toucheAzerty(cdp, 'z', 'KeyW', 450);
  a1 = await etat(page);
  ok(a1.y < a0.y - 25, `AZERTY : Z fait monter (${Math.round(a1.y - a0.y)})`);

  // Clics frénétiques : repères, zoom, carte.
  await page.evaluate(() => window.EPAVE.expedition.balayer());
  for (let i = 0; i < 25; i++) {
    const n = await page.locator('.exp-repere').count();
    if (n) await page.locator('.exp-repere').nth(i % n).click({ force: true, timeout: 2000 }).catch(() => {});
    await page.locator('.exp-zoom-bouton').nth(i % 2).click({ force: true });
    await page.mouse.click(200 + ((i * 97) % 900), 150 + ((i * 53) % 450));
    if (await panneauOuvert(page)) await page.keyboard.press('Escape');
  }
  ok(!(await panneauOuvert(page)) && await page.locator('#ecran-expedition').isVisible(), 'clics frénétiques sur repères, zoom et carte : état cohérent');
  ok(!page.erreurs.length, `console sans erreur (PC) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 2. Commandes : réattribuer, conflit, défaut, rechargement --------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  await page.getByRole('button', { name: 'Nouvelle partie' }).click();
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: 'Régler les touches' }).click();
  ok((await page.locator('dialog[open] h2').last().textContent()) === 'Commandes', 'Options : l\'écran Commandes s\'ouvre');
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dossier}/1366-commandes.png` });
  await verifierTailles(page, 'Commandes 1366');
  // Au clavier seulement : Tab jusqu'à « Interagir », Entrée, nouvelle touche G.
  const bInteragir = page.locator('.touche-bouton[data-action="interagir"]');
  await page.locator('.touche-bouton[data-action="haut"]').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
  ok(await bInteragir.evaluate((n) => n === document.activeElement), 'navigation au clavier (Tab) jusqu\'à « Interagir »');
  await page.keyboard.press('Enter');
  ok((await bInteragir.textContent()) === 'Appuyez…', 'Entrée : attend la nouvelle touche');
  await page.screenshot({ path: `${dossier}/1366-commandes-attente.png` });
  await page.keyboard.press('g');
  ok((await bInteragir.textContent()) === 'G', 'Interagir : touche G attribuée');
  // Conflit : Zoom avant sur G.
  await page.locator('.touche-bouton[data-action="zoomPlus"]').click();
  await page.keyboard.press('g');
  ok(await page.locator('.touche-bouton.conflit').count() === 2 && (await page.locator('.commandes-statut').textContent()).includes('Même touche'), `conflit signalé : « ${(await page.locator('.commandes-statut').textContent()).trim()} »`);
  await page.screenshot({ path: `${dossier}/1366-commandes-conflit.png` });
  // Touche réservée et annulation.
  await page.locator('.touche-bouton[data-action="zoomPlus"]').click();
  await page.keyboard.press('Tab');
  ok((await page.locator('.commandes-statut').textContent()).includes('réservée'), 'touche réservée refusée (Tab)');
  await page.locator('.touche-bouton[data-action="zoomPlus"]').click();
  await page.keyboard.press('Escape');
  ok(await panneauOuvert(page) && (await page.locator('dialog[open] h2').last().textContent()) === 'Commandes', 'Échap pendant la saisie : annule sans fermer l\'écran');
  // Retour aux réglages par défaut, puis G pour Interagir, à la souris.
  await page.locator('dialog[open]').last().getByRole('button', { name: 'Par défaut' }).click();
  ok((await bInteragir.textContent()) === 'E' && !(await page.locator('.touche-bouton.conflit').count()), 'Par défaut : tout est rétabli');
  await bInteragir.click();
  await page.keyboard.press('g');
  await page.locator('dialog[open]').last().getByRole('button', { name: 'Fermer' }).last().click();
  await page.keyboard.press('Escape');
  ok(!(await panneauOuvert(page)), 'Fermer puis Échap : les fenêtres se ferment');
  // Rechargement : la touche est gardée et sert en jeu.
  await recharger(page);
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('epave.options')).touches.interagir.code) === 'KeyG', 'réglage des touches sauvegardé');
  await page.getByRole('button', { name: /Continuer/ }).click();
  await page.getByRole('button', { name: /Partir en expédition/ }).click();
  const e = await etat(page);
  const pl = e.pois.find((p) => p.type === 'planete');
  await teleporter(page, pl.x + 60, pl.y);
  await page.waitForTimeout(300);
  ok((await page.locator('.exp-action .touche-clavier').textContent()) === 'G', 'après rechargement : le bouton d\'interaction affiche G');
  await page.keyboard.press('e');
  ok(!(await panneauOuvert(page)), 'E ne fait plus rien');
  await page.keyboard.press('g');
  ok(await panneauOuvert(page), 'G ouvre le panneau');
  await page.keyboard.press('Escape');
  // « Fermer » réattribué : la nouvelle touche ferme les panneaux, Échap aussi.
  await page.evaluate(() => {
    const t = JSON.parse(localStorage.getItem('epave.options'));
    t.touches.fermer = { code: 'KeyX', nom: 'X' };
    localStorage.setItem('epave.options', JSON.stringify(t));
  });
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  await page.locator('.exp-galaxie').click();
  await page.keyboard.press('x');
  ok(!(await panneauOuvert(page)), 'touche Fermer réattribuée (X) : ferme le panneau');
  ok(!page.erreurs.length, `console sans erreur (Commandes) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 3. Soute de carburant : trouvé avec la soute pleine, retour, nouveau départ ----------
{
  // Une galaxie dont un signal est le ravitailleur (choix « Siphonner » : +2 carburant).
  const iRavit = SIGNAUX.findIndex((s) => s.id === 'ravitailleur');
  let G = null, sig = null;
  for (let s = 1; s < 3000 && !G; s++) {
    const g = genererGalaxie(s);
    const signaux = g.pois.filter((p) => p.type === 'signal');
    const k = signaux.findIndex((_, k2) => (deriver(g.graine, 7) + k2) % SIGNAUX.length === iRavit);
    if (k >= 0) { G = s; sig = signaux[k]; }
  }
  const { ctx, page } = await ouvrir({ largeur: 390, hauteur: 844, tactile: true, echelle: 2 });
  await page.getByRole('button', { name: 'Nouvelle partie' }).tap();
  await page.evaluate((g) => window.EPAVE.partir(g), G);
  ok((await etat(page)).carburant === 4, 'départ : soute pleine (4/4)');
  await teleporter(page, sig.x + 60, sig.y);
  await page.waitForTimeout(300);
  await page.locator('.exp-action').tap();
  ok((await page.locator('dialog[open]').textContent()).includes('Ravitailleur'), 'signal : ravitailleur trouvé');
  await page.locator('dialog[open]').getByRole('button', { name: 'Siphonner les réservoirs' }).tap();
  const texte = await page.locator('dialog[open] .liste-effets').textContent();
  ok((await etat(page)).carburant === 4 && texte.includes('Soute pleine (4/4) : 2 carburants perdus'), `soute pleine : le surplus est perdu avec un message clair (« ${texte.trim()} »)`);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dossier}/390-soute-pleine.png` });
  await verifierTailles(page, 'surplus de carburant 390');
  await page.locator('dialog[open]').getByRole('button', { name: 'Continuer' }).tap();
  // Un peu de carburant en moins (pour l'essai), puis une prise partielle.
  await page.evaluate(() => { window.EPAVE.partie.etat.expedition.carburant = 3; });
  const api = await page.evaluate(() => 1);
  void api;
  const pl = (await etat(page)).pois.filter((p) => p.type === 'planete');
  // Cherche une planète qui donne du carburant (butin tiré de sa graine).
  let trouve = false;
  for (const p of pl) {
    await teleporter(page, p.x + 60, p.y);
    await page.waitForTimeout(200);
    await page.locator('.exp-action').tap();
    if (!(await page.locator('dialog[open]').getByRole('button', { name: /Sonder/ }).count())) { await fermerPanneau(page); continue; }
    await page.locator('dialog[open]').getByRole('button', { name: /Sonder/ }).tap();
    const t = await page.locator('dialog[open]').textContent();
    if (t.includes('carburant')) {
      trouve = true;
      const e = await etat(page);
      ok(e.carburant === 4 && (await page.locator('.exp-soute-valeur').textContent()) === '4/4', `carburant trouvé en sondant une planète : soute 3/4 -> 4/4 ${t.includes('perdu') ? '(surplus perdu)' : ''}`);
      await page.screenshot({ path: `${dossier}/390-carburant-planete.png` });
      await fermerPanneau(page);
      break;
    }
    await fermerPanneau(page);
  }
  ok(trouve, 'au moins une planète donne du carburant');
  // Retour au Phare : rien n'est gardé ; nouveau départ : soute pleine.
  await page.evaluate(() => { window.EPAVE.partie.etat.expedition.carburant = 1; });
  await page.getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).tap();
  ok(!(await page.locator('#ecran-bilan').textContent()).includes('Carburant'), 'écran de retour : le carburant n\'est pas rapporté');
  await page.getByRole('button', { name: 'Retour au Phare' }).tap();
  const res = await page.evaluate(() => window.EPAVE.partie.etat.ressources);
  ok(!('carburant' in res), 'réserves du Phare sans carburant');
  await page.locator('.barre-ressources').tap();
  ok(!(await page.locator('dialog[open]').textContent()).includes('Carburant'), 'fenêtre des réserves du Phare sans carburant');
  await fermerPanneau(page);
  await page.screenshot({ path: `${dossier}/390-phare.png` });
  await page.getByRole('button', { name: /Partir en expédition/ }).tap();
  ok((await etat(page)).carburant === 4 && (await page.locator('.exp-soute-valeur').textContent()) === '4/4', 'nouveau départ : soute de nouveau pleine (4/4)');
  ok(!page.erreurs.length, `console sans erreur (soute) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 4. Téléphones : pincement, joystick, captures, tailles ----------------------------
for (const [l, h] of [[390, 844], [844, 390]]) {
  const { ctx, page } = await ouvrir({ largeur: l, hauteur: h, tactile: true, echelle: 2 });
  const cdp = await ctx.newCDPSession(page);
  await page.getByRole('button', { name: 'Nouvelle partie' }).tap();
  await page.evaluate((g) => window.EPAVE.partir(g), graine('grande', 'nebuleuse'));
  await page.waitForTimeout(700);
  await page.evaluate(() => window.EPAVE.expedition.balayer());
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dossier}/${l}-depart.png` });
  await verifierTailles(page, `expédition ${l}`);
  ok(await vaisseauDegage(page) === true, `le vaisseau n'est caché ni par l'interface ni par un repère (${l})`);
  ok(await reperesPropres(page) === true, `repères dans l'écran, sans chevauchement (${l})`);
  // Pincement à deux doigts (vrais événements tactiles).
  const cx = l / 2, cy = h / 2 + 40;
  const deux = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }] });
  const z0 = (await etat(page)).champVise;
  await deux('touchStart', 30);
  for (let d = 30; d <= 130; d += 10) { await deux('touchMove', d); await page.waitForTimeout(16); }
  await deux('touchEnd', 0);
  const z1 = (await etat(page)).champVise;
  ok(z1 < z0 * 0.6, `pincement en écartant : zoom avant (champ ${Math.round(z0)} -> ${Math.round(z1)})`);
  ok(!(await etat(page)).cible && await page.locator('.joystick.pose, .joystick.actif').count() === 0, 'le pincement ne pose ni destination ni joystick');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dossier}/${l}-zoom.png` });
  await deux('touchStart', 140);
  for (let d = 140; d >= 20; d -= 10) { await deux('touchMove', d); await page.waitForTimeout(16); }
  await deux('touchEnd', 0);
  for (let i = 0; i < 9; i++) await page.locator('.exp-zoom-bouton[aria-label="Zoom arrière"]').tap({ force: true });
  await page.waitForTimeout(700);
  ok((await etat(page)).champVise === CAMERA.champMax, `boutons : zoom le plus large (${l})`);
  await page.evaluate(() => window.EPAVE.expedition.balayer());
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dossier}/${l}-dezoom.png` });
  await verifierTailles(page, `dézoom maximal ${l}`);
  ok(await vaisseauDegage(page) === true, `vaisseau dégagé au zoom le plus large (${l})`);
  // Zone morte sur téléphone.
  const e = await etat(page);
  await teleporter(page, e.rayon + 900, 0);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dossier}/${l}-zone-morte.png` });
  await verifierTailles(page, `zone morte ${l}`);
  ok(await vaisseauDegage(page) === true, `vaisseau dégagé dans la zone morte (${l})`);
  await page.locator('.repere-galaxie').tap();
  ok(Boolean((await etat(page)).cible), `toucher le repère de la galaxie (${l})`);
  // Joystick après un pincement : toujours là.
  const pouce = { x: l * 0.3, y: h * 0.62 };
  const un = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 3 }] });
  const j0 = await etat(page);
  await un('touchStart', pouce.x, pouce.y);
  for (let k = 1; k <= 6; k++) { await un('touchMove', pouce.x, pouce.y - k * 12); await page.waitForTimeout(16); }
  await page.waitForTimeout(600);
  const j1 = await etat(page);
  await un('touchEnd');
  ok(j1.y < j0.y - 40, `joystick : le vaisseau monte (${Math.round(j1.y - j0.y)})`);
  // Écran Commandes au doigt.
  await page.getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.getByRole('button', { name: 'Retour au Phare' }).tap();
  await page.getByRole('button', { name: 'Options' }).tap();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dossier}/${l}-options.png` });
  await verifierTailles(page, `Options ${l}`);
  await page.getByRole('button', { name: 'Régler les touches' }).tap();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dossier}/${l}-commandes.png` });
  await verifierTailles(page, `Commandes ${l}`);
  await page.locator('.touche-bouton[data-action="interagir"]').tap();
  ok((await page.locator('.touche-bouton[data-action="interagir"]').textContent()) === 'Appuyez…', `Commandes au doigt : la saisie démarre (${l})`);
  await page.locator('.touche-bouton[data-action="interagir"]').tap();
  ok((await page.locator('.touche-bouton[data-action="interagir"]').textContent()) === 'E', `second toucher : saisie annulée (${l})`);
  ok(!page.erreurs.length, `console sans erreur (${l}) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 5. Migration d'une sauvegarde d'E2 (version 2), expédition en cours -----------------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  const G = graine('moyenne', 'lourde');
  await page.evaluate((G) => {
    const v2 = {
      version: 2, creeLe: Date.now() - 86400000, derniereHeure: Date.now() - 60000, tempsJeuMs: 99000,
      ressources: { ferraille: 40, carburant: 4, echantillons: 3, donnees: 2, noyaux: 1 },
      modules: { chantier: { construit: true } }, heros: { niveau: 1, experience: 0 }, expeditions: 3,
      expedition: {
        graine: G, profondeur: 1, x: 1150, y: -400, angle: 1.2, brouillard: 'AAAA', pois: '0123', sorties: '0',
        cargaison: { ferraille: 7, carburant: 1, echantillons: 2, donnees: 1, noyaux: 0 },
        contamination: 22.5, dureeMs: 300000, commenceLe: Date.now() - 400000,
      },
    };
    localStorage.setItem('epave.partie', JSON.stringify(v2));
  }, G);
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  ok(await page.locator('#ecran-expedition').isVisible(), 'sauvegarde d\'E2 avec expédition en cours : Continuer reprend l\'expédition');
  const e = await etat(page);
  const kE2c = TAILLES.find((t) => t.id === 'moyenne').rayon / RAYONS_E2B.moyenne; // migrations v2 -> v3 -> v4
  ok(e.graine === G && Math.abs(e.x - 1150 * 3 * kE2c) < 2 && Math.abs(e.y + 400 * 3 * kE2c) < 2, `même galaxie, vaisseau à la même place relative (x ${Math.round(e.x)}, y ${Math.round(e.y)})`);
  ok(e.carburant === 4 && e.cargaison.ferraille === 7 && e.cargaison.echantillons === 2 && !('carburant' in e.cargaison) && Math.abs(e.contamination - 22.5) < 1,
    'soute remplie (4/4), cargaison et contamination gardées');
  ok((await page.locator('.exp-bandeau').textContent()).includes('Relevés refaits'), 'note affichée : la carte est à redécouvrir');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dossier}/1366-migration-e2.png` });
  const d = await sauvegarde(page);
  ok(d.version === 4 && !('carburant' in d.ressources) && d.ressources.ferraille === 40 && d.expeditions === 3 && !d.expedition.note, 'migration v2 -> v4 : carburant retiré du Phare, le reste gardé');
  // Code d'export d'E2 : même migration.
  const code = await page.evaluate((G) => {
    const json = JSON.stringify({ version: 2, ressources: { ferraille: 5, carburant: 9 }, expedition: { graine: G, x: 0, y: 0, cargaison: { carburant: 3 } } });
    let h = 0x811c9dc5;
    for (let i = 0; i < json.length; i++) { h ^= json.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    const b64 = btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `EPAVE2-${b64}-${(h >>> 0).toString(16).padStart(8, '0').slice(0, 6)}`;
  }, G);
  const r = await page.evaluate((c) => window.EPAVE.partie.importerCode(c), code);
  const d2 = await page.evaluate(() => window.EPAVE.partie.etat);
  ok(r.ok && d2.version === 4 && !('carburant' in d2.ressources) && d2.expedition.carburant === 4, 'code d\'export d\'E2 : importé et migré');
  ok(!page.erreurs.length, `console sans erreur (migration) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 6. Fluidité au zoom le plus large, en mouvement --------------------------------------
for (const [l, h, ech, tact] of [[390, 844, 2, true], [1366, 768, 1, false]]) {
  const { ctx, page } = await ouvrir({ largeur: l, hauteur: h, tactile: tact, echelle: ech });
  await page.evaluate(() => { localStorage.setItem('epave.options', JSON.stringify({ champ: 4400 })); });
  await recharger(page);
  await page.evaluate(() => window.EPAVE.partie.nouvelle());
  await page.evaluate((g) => window.EPAVE.partir(g), graine('grande', 'lourde'));
  await page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 30000 });
  await page.evaluate(() => window.EPAVE.expedition.revelerTout());
  await teleporter(page, -3000, 600);
  const cdp = await ctx.newCDPSession(page);
  for (const lent of [1, 4]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: lent });
    await page.focus('.exp-carte');
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(lent === 4 ? 4500 : 1500);
    const m = await mesurerFluidite(page, 3000);
    await page.keyboard.up('ArrowRight');
    const e = await etat(page);
    console.log(`     zoom le plus large (champ ${e.champ}), ${l}x${h}, processeur ${lent === 4 ? '4 fois plus lent' : 'normal'} (canvas densité ${e.densite}) : ${Math.round(m.ips)} i/s, ${m.moy.toFixed(1)} ms par image, 95e centile ${m.p95.toFixed(1)} ms, calcul d'une image ${m.calcul.toFixed(1)} ms`);
    // E2d : rendu 3D ; sans carte graphique (SwiftShader) le nombre d'i/s est indicatif, e2d.mjs mesure.
    if (lent === 4) console.log(`     (indicatif, rendu logiciel) ${m.ips >= 45 ? 'fluide' : 'sous 45 i/s'} au zoom le plus large, processeur 4 fois plus lent (${l}x${h})`);
    await teleporter(page, -3000, 600);
  }
  ok(!page.erreurs.length, `console sans erreur (fluidité) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

await navigateur.close();
serveur.close();
console.log(echecs ? `\n${echecs} échec(s).` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
