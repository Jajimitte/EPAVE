// Essai de l'étape E2d « comme un vrai joueur » : node tests/e2d.mjs [dossier-captures]
// Scène 3D (Three.js) et console militaire : vol au clic, au clavier et au joystick, zoom
// (molette, pincement, boutons), découverte et sondage d'une planète, repère du radar suivi,
// approche de chaque type de sortie, zone morte (aller et retour, 10 millions de km),
// distorsion (traversée, arrêt automatique sur une découverte, sortie vers la zone morte),
// qualité graphique, rechargement en cours d'expédition, migration d'une sauvegarde d'E2b,
// retour au Phare, WebGL absent, mesures de temps par image, captures téléphone et PC.
// Nécessite Playwright. Chromium y tourne avec un WebGL logiciel (voir navigateur.mjs) :
// les temps mesurés ici sont ceux d'un rendu sur processeur, bien plus lent qu'un vrai GPU.
// Compte les échecs, ne s'arrête pas.
import { mkdirSync } from 'node:fs';
import { demarrerServeur } from './serveur.mjs';
import { lancerNavigateur } from './navigateur.mjs';
import { genererGalaxie } from '../src/galaxie.js';
import { DISTORSION, CAMERA, RAYONS_E2B } from '../data/galaxies.js';

const dossier = process.argv[2] || 'captures';
mkdirSync(dossier, { recursive: true });
const PORT = 8771;
const URL = `http://localhost:${PORT}/`;
const serveur = await demarrerServeur(PORT);
const navigateur = await lancerNavigateur();
let echecs = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'ÉCHEC'} ${msg}`); if (!cond) echecs++; };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const s1 = (x) => x.toFixed(1);

// Graines : une galaxie de chaque genre, et la vitrine (trou noir, épave et planète voisins).
const VITRINE = 1063;
const tailles = {};
for (let s = 1; s < 300; s++) { const g = genererGalaxie(s); (tailles[g.taille.id] ??= []).push(s); }
const graine = (taille, part) => tailles[taille].find((s) => !part || genererGalaxie(s).particularite.id === part);
const sortieDeType = (type) => {
  for (let s = 1; s < 400; s++) {
    const g = genererGalaxie(s);
    const x = g.sorties.find((o) => o.type === type);
    if (x) return { graine: s, sortie: x };
  }
  return null;
};

// --- Outils navigateur -------------------------------------------------------------
// Messages du pilote graphique logiciel (lectures de pixels pendant les captures) : ce ne
// sont pas des erreurs du jeu.
const bruitPilote = (t) => /GL Driver Message|GPU stall due to ReadPixels/.test(t);
async function ouvrir({ largeur, hauteur, tactile = false, echelle = 1, initScript = null }) {
  const ctx = await navigateur.newContext({ viewport: { width: largeur, height: hauteur }, hasTouch: tactile, isMobile: tactile, deviceScaleFactor: echelle });
  if (initScript) await ctx.addInitScript(initScript);
  const page = await ctx.newPage();
  page.erreurs = [];
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !bruitPilote(m.text())) page.erreurs.push(m.text()); });
  page.on('pageerror', (e) => page.erreurs.push(e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.EPAVE?.pret);
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page };
}
const pret = (page) => page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 60000 });
async function partir(page, g, tactile = false) {
  const b = page.getByRole('button', { name: 'Nouvelle partie' });
  if (tactile) await b.tap(); else await b.click();
  await page.evaluate((g) => window.EPAVE.partir(g), g);
  await pret(page);
  await page.waitForTimeout(300);
}
const recharger = async (page) => {
  await page.reload();
  await page.waitForFunction(() => window.EPAVE?.pret);
  await page.evaluate(() => document.fonts.ready);
};
const etat = (page) => page.evaluate(() => window.EPAVE.expedition.etat);
const ecran = (page, x, y) => page.evaluate(([x, y]) => window.EPAVE.expedition.versEcran(x, y), [x, y]);
const teleporter = (page, x, y) => page.evaluate(([x, y]) => window.EPAVE.expedition.teleporter(x, y), [x, y]);
const panneauOuvert = (page) => page.locator('dialog[open]').count().then((n) => n > 0);
const titrePanneau = (page) => page.locator('dialog[open] h2').first().textContent().catch(() => '');
const fermerPanneau = async (page) => { await page.keyboard.press('Escape'); await page.waitForTimeout(150); };
const bandeauTexte = (page) => page.locator('.exp-bandeau').textContent();
const journal = (page) => page.locator('.exp-journal').textContent();
const etatD = async (page) => (await etat(page)).distorsion;
const commande = (page, id) => page.locator(`.cmd-bouton[data-id="${id}"]`);
const sauvegarde = (page) => page.evaluate(() => { window.EPAVE.partie.sauverMaintenant(); return JSON.parse(localStorage.getItem('epave.partie')); });

const auditTailles = (page) => page.evaluate(() => {
  const petits = [], textes = [], coupes = [];
  for (const n of document.querySelectorAll('button, input, textarea, [role="switch"], canvas.minicarte')) {
    const r = n.getBoundingClientRect();
    if (!r.width || n.closest('[hidden]') || getComputedStyle(n).visibility === 'hidden') continue;
    if (r.width < 43.5 || r.height < 43.5) petits.push(`${n.getAttribute('aria-label') || n.textContent.trim().slice(0, 24) || n.className} ${Math.round(r.width)}x${Math.round(r.height)}`);
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) coupes.push(`hors écran : ${n.getAttribute('aria-label') || n.textContent.trim().slice(0, 24)}`);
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
  // Les panneaux de l'interface ne se chevauchent pas.
  const plaques = [...document.querySelectorAll('.exp-hud > *:not([hidden])')].map((n) => [n, n.getBoundingClientRect()]).filter(([n, r]) => r.width && r.height && n.textContent.trim());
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
  ok(!a.petits.length && !a.textes.length && !a.coupes.length, `${nom} : cibles 44 px, texte 16 px, rien de coupé ni de superposé ${[...a.petits, ...a.textes, ...a.coupes].join(' | ')}`);
}
// Le vaisseau n'est jamais sous l'interface ni sous un repère.
const vaisseauDegage = (page) => page.evaluate(() => {
  const e = window.EPAVE.expedition.etat;
  const p = window.EPAVE.expedition.versEcran(e.x, e.y);
  for (const n of document.querySelectorAll('.exp-hud > *:not([hidden]):not(.exp-journal), .exp-repere')) {
    const r = n.getBoundingClientRect();
    if (p.x > r.left - 16 && p.x < r.right + 16 && p.y > r.top - 16 && p.y < r.bottom + 16) return n.className;
  }
  return true;
});
// Capture analysée dans la page : luminosité moyenne d'une zone, et plus grand saut de
// luminosité moyen d'une colonne à l'autre (une ligne nette ressortirait).
async function analyser(page, zone) {
  const png = (await page.screenshot({ clip: zone })).toString('base64');
  return page.evaluate(async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let somme = 0;
    const col = new Float64Array(c.width);
    for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
      const k = (j * c.width + i) * 4;
      const l = 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2];
      somme += l; col[i] += l / c.height;
    }
    let saut = 0;
    for (let i = 3; i < c.width - 3; i++) saut = Math.max(saut, Math.abs(col[i + 3] - col[i - 3]));
    return { moyenne: somme / (c.width * c.height), saut };
  }, png);
}
// Temps par image : intervalle moyen entre deux images (requestAnimationFrame) et coût du
// calcul d'une image de jeu (logique, interface et envoi de la scène 3D), sur ms millisecondes.
async function mesurer(page, ms = 2500) {
  const r = await page.evaluate((ms) => new Promise((fin) => {
    const t = []; let prec = performance.now(); const debut = prec;
    const f = (now) => { t.push(now - prec); prec = now; if (now - debut < ms) requestAnimationFrame(f); else fin(t); };
    requestAnimationFrame(f);
  }), ms);
  r.shift();
  const moy = r.reduce((a, b) => a + b, 0) / Math.max(1, r.length);
  const cout = await page.evaluate(() => new Promise((fin) => {
    const m = []; let n = 0;
    const f = () => { const t0 = performance.now(); window.EPAVE.expedition.mesurerImage(); m.push(performance.now() - t0); if (++n < 30) requestAnimationFrame(f); else fin(m); };
    requestAnimationFrame(f);
  }));
  return { ips: 1000 / moy, image: moy, calcul: cout.reduce((a, b) => a + b, 0) / cout.length };
}
async function zoomMax(page, sens = 'Moins', tactile = false) {
  for (let i = 0; i < 9; i++) {
    const b = commande(page, `zoom${sens}`);
    if (tactile) await b.tap({ force: true }); else await b.click({ force: true });
  }
  await page.waitForTimeout(900);
}
async function poserVitrine(page) {
  const e = await etat(page);
  const tn = e.sorties.find((s) => s.type === 'troudenoir');
  const d = (p) => Math.hypot(p.x - tn.x, p.y - tn.y);
  const ep = e.pois.filter((p) => p.type === 'epave').sort((a, b) => d(a) - d(b))[0];
  const pl = e.pois.filter((p) => p.type === 'planete').sort((a, b) => d(a) - d(b))[0];
  const cx = (tn.x + ep.x + pl.x) / 3, cy = (tn.y + ep.y + pl.y) / 3;
  await teleporter(page, cx, cy + 120);
  await page.evaluate(() => { window.EPAVE.expedition.revelerTout(); window.EPAVE.expedition.identifierPres(5000); });
  await page.waitForTimeout(900);
  return { tn, ep, pl };
}

// --- 1. PC 1366x768 : parcours complet ------------------------------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  const G = graine('grande', 'lourde');
  await partir(page, G);
  let e = await etat(page);
  ok(e.taille === 'grande' && await page.locator('canvas.exp-canvas').count() === 1, `scène 3D prête dans ${e.nom} (${e.pois.length} points d'intérêt, qualité ${e.qualite})`);
  ok(await page.evaluate(() => Boolean(document.querySelector('canvas.exp-canvas').getContext('webgl2') || document.querySelector('canvas.exp-canvas').getContext('webgl'))), 'rendu WebGL');
  ok((await page.locator('.exp-console').isVisible()) && (await page.locator('.cmd-bouton').count()) === 10 && (await page.locator('.cmd-bouton.lk').count()) === 2, 'console : minicarte, panneau central, portrait, grille de 10 commandes (Tir et Bouclier grisés)');
  ok((await page.locator('.minicarte').boundingBox()).width > 150, 'minicarte en direct');
  ok((await journal(page)).includes('Arrivée dans'), `journal : « ${(await journal(page)).trim()} »`);
  await verifierTailles(page, 'expédition 1366');
  ok(await vaisseauDegage(page) === true, 'vaisseau dégagé (1366)');
  await page.screenshot({ path: `${dossier}/1366-depart.png` });

  // a. Vol au clic : marqueur vert, le vaisseau y va.
  await page.mouse.click(1000, 300);
  e = await etat(page);
  ok(e.cible && !e.cible.objet, 'clic dans le vide : destination posée');
  await page.waitForTimeout(1500);
  const e2 = await etat(page);
  ok(Math.hypot(e2.x - e.x, e2.y - e.y) > 50, `le vaisseau vole vers le clic (${Math.round(Math.hypot(e2.x - e.x, e2.y - e.y))} km)`);
  // « Stop » : plus de destination.
  await commande(page, 'stop').click();
  e = await etat(page);
  ok(!e.cible, 'Stop : destination annulée');
  // « Déplacer » puis clic : destination simple.
  await commande(page, 'deplacer').click();
  ok(await commande(page, 'deplacer').getAttribute('aria-pressed') === 'true', 'Déplacer armé');
  await page.mouse.click(500, 250);
  e = await etat(page);
  ok(e.cible && !e.cible.objet && await commande(page, 'deplacer').getAttribute('aria-pressed') === 'false', 'Déplacer puis clic : destination simple, mode désarmé');
  await page.keyboard.press('KeyX');
  ok(!(await etat(page)).cible, 'touche X : Stop');

  // b. Clavier : flèches, ZQSD (AZERTY = codes WASD), roulis dans les virages.
  await page.focus('.exp-carte');
  e = await etat(page);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(700); await page.keyboard.up('ArrowRight');
  let e3 = await etat(page);
  ok(e3.x > e.x + 50, `flèche droite : le vaisseau part à droite (${Math.round(e3.x - e.x)} km)`);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(700); await page.keyboard.up('KeyW');
  const e4 = await etat(page);
  ok(e4.y < e3.y - 30, `touche Z (W en QWERTY) : le vaisseau monte (${Math.round(e3.y - e4.y)} km)`);
  await page.waitForTimeout(1200);

  // c. Zoom : molette, boutons, touches ; bornes et niveau retenu.
  await page.mouse.move(683, 330);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(700);
  e = await etat(page);
  ok(e.champVise > 1800, `molette vers soi : on voit plus loin (champ ${Math.round(e.champVise)})`);
  await zoomMax(page, 'Moins');
  e = await etat(page);
  ok(Math.abs(e.champ - CAMERA.champMax) < 5 && await commande(page, 'zoomMoins').getAttribute('aria-disabled') === 'true', `dézoom maximal (champ ${Math.round(e.champ)}, caméra à ${Math.round(e.distanceCamera)} unités)`);
  await page.screenshot({ path: `${dossier}/1366-dezoom-max.png` });
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(600);
  ok((await etat(page)).champVise < CAMERA.champMax - 100, 'touche R : zoom avant');
  await zoomMax(page, 'Plus');
  e = await etat(page);
  ok(Math.abs(e.champ - CAMERA.champMin) < 5, `zoom maximal (champ ${Math.round(e.champ)})`);
  for (let i = 0; i < 4; i++) await commande(page, 'zoomMoins').click();
  await page.waitForTimeout(900);

  // d. Découvrir une planète, s'y amarrer en la touchant, la sonder.
  e = await etat(page);
  const pl = e.pois.filter((p) => p.type === 'planete').sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0];
  await teleporter(page, pl.x - e.rayonScanner * 0.85, pl.y);
  await page.waitForTimeout(500);
  e = await etat(page);
  ok(e.pois[pl.i].etat === 1, 'planète détectée au bord du scanner : un « ? »');
  let p = await ecran(page, pl.x, pl.y);
  await page.mouse.click(p.x, p.y);
  e = await etat(page);
  ok(e.cible?.objet === `poi${pl.i}`, 'toucher le « ? » : le vaisseau y va pour s\'amarrer');
  await page.waitForFunction(() => document.querySelector('dialog[open]'), null, { timeout: 30000 }).catch(() => {});
  e = await etat(page);
  ok(e.pois[pl.i].etat >= 2, 'planète identifiée par le scanner en approchant');
  ok((await journal(page)).includes('identifiée'), `journal : « ${(await journal(page)).trim().slice(-60)} »`);
  ok(await panneauOuvert(page), `arrivé : panneau « ${(await titrePanneau(page)).trim()} »`);
  await page.screenshot({ path: `${dossier}/1366-panneau-planete.png` });
  await verifierTailles(page, 'panneau planète 1366');
  const sonder = page.locator('dialog[open]').getByRole('button', { name: /Sonder/ });
  if (await sonder.count()) {
    await sonder.click();
    await page.waitForTimeout(400);
    ok(await panneauOuvert(page), 'sonde lancée : résultat affiché');
    await page.screenshot({ path: `${dossier}/1366-sonde.png` });
    await page.locator('dialog[open]').getByRole('button', { name: /Continuer|Fermer/ }).first().click();
  } else ok(false, 'bouton Sonder présent');
  await page.waitForTimeout(300);
  ok((await etat(page)).pois[pl.i].etat === 3, 'planète sondée : visitée');
  // Touche E : Interagir rouvre le panneau de ce qui est à portée.
  await page.focus('.exp-carte');
  await page.keyboard.press('KeyE');
  ok(await panneauOuvert(page), 'touche E à portée : panneau rouvert');
  await fermerPanneau(page);
  ok(await commande(page, 'interagir').getAttribute('aria-disabled') === 'false', 'bouton Interagir actif à portée');

  // e. Radar : balayage (bouton), repère suivi jusqu'au point.
  await teleporter(page, pl.x + 9000, pl.y + 9000);
  await page.waitForTimeout(300);
  await commande(page, 'radar').click();
  await page.waitForTimeout(300);
  e = await etat(page);
  const rep = e.reperes.find((k) => k.startsWith('poi'));
  ok(Boolean(rep), `radar : ${e.reperes.length} repères`);
  if (rep) {
    await page.locator(`.exp-repere[data-cible="${rep}"]`).click();
    e = await etat(page);
    ok(e.cible?.radar === rep || e.cible?.objet === rep, 'toucher un repère : le vaisseau le suit');
    for (let i = 0; i < 150 && !(await panneauOuvert(page)); i++) await page.waitForTimeout(150);
    e = await etat(page);
    const o = e.pois[+rep.slice(3)];
    ok(o.etat >= 2 && await panneauOuvert(page), `repère suivi jusqu'au point : ${o.type} identifié, panneau ouvert`);
    await fermerPanneau(page);
  }

  // f. Distorsion : traversée d'une galaxie en ligne droite (simulée, vitesse du jeu),
  // arrêt automatique sur une découverte, sortie vers la zone morte.
  {
    const R = e.rayon;
    const y0 = Math.round(R * 0.05);
    await teleporter(page, -Math.sqrt(R * R - y0 * y0) + 500, y0);
    const bilan = await page.evaluate(([R]) => {
      const X = window.EPAVE.expedition;
      const touches = { ArrowRight: true };
      // Pilotage : flèche droite tenue (comme un joueur), relance après chaque coupure.
      document.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight', bubbles: true }));
      X.basculerDistorsion();
      let coupures = 0, temps = 0, vMax = 0, etatPrec = X.etat.distorsion, sortieZone = null;
      while (X.etat.x < R + 2000 && temps < 900) {
        X.simuler(1 / 30, 1);
        temps += 1 / 30;
        const s = X.etat;
        vMax = Math.max(vMax, s.vitesse);
        if (document.querySelector('dialog[open]')) document.querySelector('dialog[open] .bouton-fermer')?.click();
        if (etatPrec === 'active' && s.distorsion !== 'active') {
          if (s.zoneMorte || s.x > R * 0.97) sortieZone = { x: s.x, zone: s.zoneMorte };
          else coupures++;
        }
        if (s.distorsion === 'arret' && !s.zoneMorte && s.x < R * 0.97) X.basculerDistorsion();
        etatPrec = s.distorsion;
      }
      document.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight', key: 'ArrowRight', bubbles: true }));
      void touches;
      return { coupures, temps, vMax, x: X.etat.x, zone: X.etat.zoneMorte, d: X.etat.distorsion, sortieZone };
    }, [R]);
    ok(bilan.x > R && bilan.zone, `traversée de la grande galaxie en distorsion : ${s1(bilan.temps)} s de jeu, ${bilan.coupures} arrêts sur découverte, vitesse max ${Math.round(bilan.vMax)} km/s`);
    ok(bilan.vMax >= DISTORSION.vitesse * 0.99, 'vitesse de distorsion atteinte');
    ok(bilan.coupures >= 2, `arrêt automatique sur une découverte en chemin (${bilan.coupures})`);
    ok(Boolean(bilan.sortieZone) && bilan.d !== 'active', `sortie vers la zone morte : la distorsion se coupe (${bilan.d})`);
    await page.waitForTimeout(600);
    ok((await bandeauTexte(page)).includes('plus rien au-delà') || (await journal(page)).includes('plus rien au-delà'), 'annonce : plus rien au-delà');
    await page.screenshot({ path: `${dossier}/1366-zone-morte.png` });
    // Effets visuels de la distorsion en 3D : étoiles étirées, puis capture.
    await teleporter(page, 0, R * 0.3);
    await page.focus('.exp-carte');
    await page.keyboard.down('ArrowRight');
    await page.evaluate(() => window.EPAVE.expedition.basculerDistorsion());
    await page.waitForFunction(() => window.EPAVE.expedition.etat.distorsion === 'charge', null, { timeout: 3000 }).catch(() => {});
    await page.screenshot({ path: `${dossier}/1366-charge.png` });
    await page.evaluate(() => { const X = window.EPAVE.expedition; for (let i = 0; i < 120 && X.etat.distorsion !== 'active'; i++) X.simuler(1 / 30, 1); });
    await page.waitForTimeout(400);
    e = await etat(page);
    ok(e.distorsion === 'active' && e.intensiteDistorsion > 0.3, `distorsion engagée (intensité ${s1(e.intensiteDistorsion)})`);
    ok(await page.locator('.cmd-bouton[data-id="distorsion"][data-etat="active"]').count() === 1, 'bouton de distorsion de la grille allumé');
    await page.screenshot({ path: `${dossier}/1366-distorsion.png` });
    await page.keyboard.press('Shift');
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(300);
  }

  // g. Zone morte : on y entre, la galaxie se voit de loin sans ligne nette, on revient.
  {
    e = await etat(page);
    const R = e.rayon;
    await teleporter(page, R * 0.985, 0);
    await page.evaluate(() => window.EPAVE.expedition.revelerTout());
    await zoomMax(page, 'Moins');
    // Le bord de la planète géante est un vrai contour : on la masque pour cette mesure.
    // L'interface (repères, journal) et l'onde du radar, nettes par nature, sont masquées.
    await page.evaluate(() => {
      const d = window.EPAVE.expedition.rendu._debug; d.planete.visible = d.atmo.visible = false; d.onde.material.visible = false;
      for (const n of document.querySelectorAll('.exp-hud, .exp-reperes, .exp-etiquettes, .exp-bandeau, .exp-message, .annonce')) n.style.visibility = 'hidden';
    });
    await page.waitForTimeout(2500);
    const bord = await analyser(page, { x: 0, y: 100, width: 1366, height: 440 });
    await page.evaluate(() => {
      const d = window.EPAVE.expedition.rendu._debug; d.planete.visible = d.atmo.visible = true; d.onde.material.visible = true;
      for (const n of document.querySelectorAll('.exp-hud, .exp-reperes, .exp-etiquettes, .exp-bandeau, .exp-message, .annonce')) n.style.visibility = '';
    });
    ok(bord.saut < 10, `fin de galaxie au dézoom maximal : aucune ligne nette (plus grand saut ${s1(bord.saut)})`);
    await page.screenshot({ path: `${dossier}/1366-fin-galaxie.png` });
    await page.focus('.exp-carte');
    await page.keyboard.down('ArrowRight');
    await page.evaluate(([R]) => { const X = window.EPAVE.expedition; for (let i = 0; i < 4000 && !X.etat.zoneMorte; i++) X.simuler(1 / 30, 1); }, [R]);
    await page.keyboard.up('ArrowRight');
    e = await etat(page);
    ok(e.zoneMorte, 'entrée dans la zone morte');
    await teleporter(page, R + 120000, 0);
    await page.waitForTimeout(800);
    e = await etat(page);
    ok(e.repereGalaxie, 'zone morte : repère de la galaxie');
    await page.screenshot({ path: `${dossier}/1366-zone-morte-halo.png` });
    const halo = await analyser(page, { x: 0, y: 100, width: 1366, height: 440 });
    ok(halo.moyenne > 2, `forme lumineuse de la galaxie visible de loin (luminosité ${s1(halo.moyenne)})`);
    await page.locator('.repere-galaxie').click();
    await page.evaluate(() => { const X = window.EPAVE.expedition; for (let i = 0; i < 6000 && X.etat.zoneMorte; i++) X.simuler(1 / 30, 1); });
    e = await etat(page);
    ok(!e.zoneMorte, 'retour dans la galaxie en suivant le repère');
    // 10 millions de km : tout reste juste (recentrage du monde).
    await teleporter(page, 1e7, -3e6);
    await page.waitForTimeout(800);
    e = await etat(page);
    const pe = await ecran(page, e.x, e.y);
    const pe2 = await ecran(page, e.x + 100, e.y);
    ok(Math.abs(pe2.x - pe.x - 100 * e.zoom) < 1.5 && Number.isFinite(pe.x), `à ${Math.round(Math.hypot(e.x, e.y) / 1e6 * 10) / 10} millions de km : projection exacte (100 km = ${s1(pe2.x - pe.x)} px)`);
    await page.focus('.exp-carte');
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(600); await page.keyboard.up('ArrowUp');
    const e5 = await etat(page);
    ok(e5.y < e.y - 20, `on pilote encore à 10 millions de km (${Math.round(e.y - e5.y)} km)`);
    await page.screenshot({ path: `${dossier}/1366-10-millions.png` });
    await teleporter(page, 0, 0);
  }

  // h. Qualité graphique depuis les Options.
  await page.getByRole('button', { name: 'Options' }).click();
  await page.waitForTimeout(200);
  await verifierTailles(page, 'Options 1366');
  await page.screenshot({ path: `${dossier}/1366-options.png` });
  await page.locator('dialog[open] [role="radio"][data-id="basse"]').click();
  await fermerPanneau(page);
  await page.waitForTimeout(400);
  e = await etat(page);
  ok(e.qualite === 'basse' && e.densite <= 0.75, `qualité basse : ${e.qualite}, densité ${e.densite}`);
  await page.screenshot({ path: `${dossier}/1366-qualite-basse.png` });
  await page.getByRole('button', { name: 'Options' }).click();
  await page.locator('dialog[open] [role="radio"][data-id="haute"]').click();
  await fermerPanneau(page);
  ok((await etat(page)).qualite === 'haute', 'qualité haute rétablie');

  // i. Rechargement en cours d'expédition, puis Continuer.
  await teleporter(page, 12345, -6789);
  await commande(page, 'zoomPlus').click();
  await page.waitForTimeout(700);
  const champRetenu = Math.round((await etat(page)).champVise);
  const avant = await sauvegarde(page);
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  await pret(page);
  e = await etat(page);
  ok(Math.abs(e.x - avant.expedition.x) < 1 && Math.abs(e.y - avant.expedition.y) < 1, 'recharger puis Continuer : même endroit');
  ok(Math.abs(e.champVise - champRetenu) < 2, `niveau de zoom retenu (${Math.round(e.champVise)})`);
  ok(e.qualite === 'haute', 'qualité retenue');

  // j. Retour au Phare.
  await commande(page, 'rentrer').click();
  await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).click();
  await page.waitForTimeout(300);
  ok(await page.locator('#ecran-bilan').isVisible(), 'Rentrer au Phare : bilan affiché');
  await page.screenshot({ path: `${dossier}/1366-bilan.png` });
  await page.getByRole('button', { name: 'Retour au Phare' }).click();
  await page.waitForTimeout(300);
  ok(await page.locator('#ecran-phare').isVisible(), 'retour au Phare');
  await page.screenshot({ path: `${dossier}/1366-phare.png` });
  await verifierTailles(page, 'Phare 1366');
  ok(!page.erreurs.length, `console sans erreur (1366) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 2. Chaque type de sortie : approche, panneau, capture -----------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  let premiere = true;
  for (const type of ['troudenoir', 'faille', 'porte']) {
    const t = sortieDeType(type);
    if (premiere) { await partir(page, t.graine); premiere = false; } else {
      await page.evaluate(() => { window.EPAVE.partie.modifier((e) => { e.expedition = null; }); });
      await page.evaluate((g) => window.EPAVE.partir(g), t.graine);
      await pret(page);
    }
    await teleporter(page, t.sortie.x - 900, t.sortie.y + 200);
    await page.evaluate(() => window.EPAVE.expedition.identifierPres(1500));
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${dossier}/1366-sortie-${type}.png` });
    const p = await ecran(page, t.sortie.x, t.sortie.y);
    await page.mouse.click(p.x, p.y);
    await page.waitForFunction(() => document.querySelector('dialog[open]'), null, { timeout: 20000 }).catch(() => {});
    ok(await panneauOuvert(page), `${type} : on s'en approche en le touchant, panneau « ${(await titrePanneau(page)).trim()} »`);
    await page.screenshot({ path: `${dossier}/1366-panneau-${type}.png` });
    await fermerPanneau(page);
  }
  ok(!page.erreurs.length, `console sans erreur (sorties) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 3. Migration d'une sauvegarde d'E2b (version 3), expédition en cours -----------------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  const Gm = graine('moyenne', 'lourde');
  const v3 = {
    version: 3, creeLe: Date.now() - 86400000, derniereHeure: Date.now() - 60000, tempsJeuMs: 99000,
    ressources: { ferraille: 40, echantillons: 3, donnees: 2, noyaux: 1 },
    modules: { chantier: { construit: true } }, heros: { niveau: 1, experience: 0 }, expeditions: 3,
    expedition: {
      graine: Gm, profondeur: 2, x: 3000, y: -1500, angle: 1.2, brouillard: 'AAAAAAAA', pois: '0123', sorties: '02',
      cargaison: { ferraille: 7, echantillons: 2, donnees: 1, noyaux: 0 }, carburant: 3,
      contamination: 22.5, dureeMs: 300000, commenceLe: Date.now() - 400000,
    },
  };
  await page.evaluate((d) => localStorage.setItem('epave.partie', JSON.stringify(d)), v3);
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  await pret(page);
  const e = await etat(page);
  const k = 600000 / RAYONS_E2B.moyenne;
  ok(e.graine === Gm && Math.abs(e.x - 3000 * k) < 1 && Math.abs(e.y + 1500 * k) < 1, `sauvegarde d'E2b : même galaxie, même place relative (x ${Math.round(e.x)}, y ${Math.round(e.y)})`);
  ok(e.carburant === 3 && e.cargaison.ferraille === 7 && Math.abs(e.contamination - 22.5) < 1 && e.profondeur === 2, 'soute, cargaison, contamination et profondeur gardées');
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${dossier}/1366-migration-e2b.png` });
  const d = await sauvegarde(page);
  ok(d.version === 4 && d.ressources.ferraille === 40 && d.expeditions === 3, 'migration v3 -> v4 : le reste est gardé');
  ok(!page.erreurs.length, `console sans erreur (migration) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 4. WebGL absent : message clair, pas d'écran noir -------------------------------------
{
  const sansWebgl = () => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...r) { return /webgl/.test(type) ? null : orig.call(this, type, ...r); };
  };
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768, initScript: sansWebgl });
  await page.getByRole('button', { name: 'Nouvelle partie' }).click();
  await page.evaluate(() => window.EPAVE.partir(5));
  await page.waitForTimeout(600);
  const texte = await page.locator('.exp-message').textContent();
  ok(await page.locator('.exp-message').isVisible() && texte.includes('3D indisponible'), `sans WebGL : « ${texte.slice(0, 60)}… »`);
  await page.screenshot({ path: `${dossier}/1366-sans-webgl.png` });
  await page.locator('.exp-message button').click();
  await page.waitForTimeout(300);
  ok(await page.locator('#ecran-phare').isVisible() && await page.evaluate(() => Boolean(window.EPAVE.partie.etat.expedition)), 'sans WebGL : le bouton ramène au Phare, l\'expédition est gardée');
  ok(!page.erreurs.length, `console sans erreur (sans WebGL) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 5. Captures de la vitrine (épave, planète, trou noir) et mesures ----------------------
const mesures = [];
for (const [l, h, tactile, echelle] of [[1366, 768, false, 1], [390, 844, true, 3], [844, 390, true, 3]]) {
  const { ctx, page } = await ouvrir({ largeur: l, hauteur: h, tactile, echelle });
  await partir(page, VITRINE, tactile);
  const v = await poserVitrine(page);
  for (const o of [v.tn, v.ep, v.pl]) {
    const p = await ecran(page, o.x, o.y);
    ok(p.x > 0 && p.x < l && p.y > 0 && p.y < h, `${l}x${h} : ${o.type} à l'écran (${Math.round(p.x)}, ${Math.round(p.y)})`);
  }
  await page.screenshot({ path: `${dossier}/${l}x${h}-vitrine.png` });
  await verifierTailles(page, `vitrine ${l}x${h}`);
  ok(await vaisseauDegage(page) === true, `vaisseau dégagé (${l}x${h})`);
  await zoomMax(page, 'Moins', tactile);
  await page.screenshot({ path: `${dossier}/${l}x${h}-vitrine-dezoom.png` });
  await verifierTailles(page, `vitrine dézoomée ${l}x${h}`);
  const lab = await page.evaluate(() => [...document.querySelectorAll('.etiquette-3d')].filter((n) => n.style.visibility !== 'hidden').length);
  ok(lab >= 3, `noms lisibles au dézoom maximal (${lab} étiquettes)`);

  if (tactile) {
    const cdp = await ctx.newCDPSession(page);
    // Pincement : zoom avant.
    const avant = (await etat(page)).champVise;
    const cx = l / 2, cy = h * 0.35;
    const deux = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }] });
    await deux('touchStart', 40);
    for (let d = 40; d <= 130; d += 15) { await deux('touchMove', d); await page.waitForTimeout(16); }
    await deux('touchEnd');
    await page.waitForTimeout(600);
    const apres = (await etat(page)).champVise;
    ok(apres < avant * 0.8, `pincement : zoom avant (champ ${Math.round(avant)} -> ${Math.round(apres)}) (${l}x${h})`);
    // Joystick : le pouce glisse vers la droite.
    const pouce = { x: l * 0.3, y: h * 0.4 };
    const un = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 3 }] });
    const j0 = await etat(page);
    await un('touchStart', pouce.x, pouce.y);
    for (let k = 1; k <= 6; k++) { await un('touchMove', pouce.x + k * 12, pouce.y); await page.waitForTimeout(16); }
    await page.waitForTimeout(900);
    ok(await page.locator('.joystick.actif').count() === 1, `joystick visible sous le pouce (${l}x${h})`);
    await page.screenshot({ path: `${dossier}/${l}x${h}-joystick.png` });
    const jr = await page.locator('.joystick').boundingBox();
    const sous = await page.evaluate(([x, y]) => document.elementsFromPoint(x, y).some((n) => n.closest('.exp-console')), [jr.x + jr.width / 2, jr.y + jr.height / 2]);
    ok(!sous, `joystick jamais caché par la console (${l}x${h})`);
    await un('touchEnd');
    const j1 = await etat(page);
    ok(j1.x > j0.x + 40, `joystick : le vaisseau part à droite (${Math.round(j1.x - j0.x)} km) (${l}x${h})`);
    // Toucher un objet : amarrage.
    await poserVitrine(page);
    const p = await ecran(page, v.ep.x, v.ep.y);
    await page.touchscreen.tap(p.x, p.y);
    ok((await etat(page)).cible?.objet === `poi${v.ep.i}`, `toucher l'épave : amarrage (${l}x${h})`);
    await page.waitForFunction(() => document.querySelector('dialog[open]'), null, { timeout: 20000 }).catch(() => {});
    ok(await panneauOuvert(page), `panneau de l'épave (${l}x${h})`);
    await page.screenshot({ path: `${dossier}/${l}x${h}-panneau.png` });
    await verifierTailles(page, `panneau ${l}x${h}`);
    await page.locator('dialog[open] .bouton-fermer').last().tap();
    await page.getByRole('button', { name: 'Options' }).tap();
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${dossier}/${l}x${h}-options.png` });
    await verifierTailles(page, `Options ${l}x${h}`);
    ok((await page.locator('dialog[open] [role="radio"][data-id="moyenne"]').getAttribute('aria-checked')) === 'true', `qualité moyenne par défaut au doigt (${l}x${h})`);
    await page.locator('dialog[open] .bouton-fermer').last().tap();
  }

  // Mesures : chaque qualité, zoom normal et dézoom maximal, puis processeur ralenti x4.
  const cdp = await ctx.newCDPSession(page);
  for (const q of ['basse', 'moyenne', 'haute']) {
    await page.evaluate((q) => window.EPAVE.expedition && import('/src/reglages.js').then(({ reglages }) => reglages.changer('qualite', q)), q);
    await poserVitrine(page);
    for (const z of ['normal', 'large']) {
      if (z === 'large') await zoomMax(page, 'Moins', tactile); else {
        await page.evaluate(() => import('/src/reglages.js').then(({ reglages }) => reglages.changer('champ', 1800)));
      }
      for (const cpu of [1, 4]) {
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
        const m = await mesurer(page, cpu === 1 ? 2500 : 3500);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        mesures.push({ ecran: `${l}x${h}`, qualite: q, zoom: z, cpu, ...m });
      }
    }
  }
  ok(!page.erreurs.length, `console sans erreur (${l}x${h}) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}
console.log('\nTemps par image (rendu WebGL logiciel SwiftShader, sans carte graphique) :');
console.log('écran      qualité  zoom    CPU  image (ms)  i/s   calcul JS (ms)');
for (const m of mesures) console.log(`${m.ecran.padEnd(10)} ${m.qualite.padEnd(8)} ${m.zoom.padEnd(7)} x${m.cpu}   ${s1(m.image).padStart(7)}   ${s1(m.ips).padStart(5)}   ${s1(m.calcul).padStart(6)}`);

await navigateur.close();
serveur.close();
console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
