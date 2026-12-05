// Essai de l'étape E2c « comme un vrai joueur » : node tests/e2c.mjs [dossier-captures]
// Galaxies immenses, distorsion (bouton, touche Maj, lancement automatique, coupures), fin de
// galaxie sans limite tracée, brouillard en morceaux sans trou, sauvegarde compacte,
// migration d'une sauvegarde d'E2b, fluidité, téléphones.
// Nécessite Playwright (require('playwright') disponible). Compte les échecs, ne s'arrête pas.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { demarrerServeur } from './serveur.mjs';
import { lancerNavigateur } from './navigateur.mjs';
import { genererGalaxie } from '../src/galaxie.js';
import { creerDistorsion } from '../src/distorsion.js';
import { TAILLES, DISTORSION, CAMERA, VAISSEAU, RAYONS_E2B, FIN_GALAXIE } from '../data/galaxies.js';

const require = createRequire(import.meta.url);
const dossier = process.argv[2] || 'captures';
mkdirSync(dossier, { recursive: true });
const PORT = 8769;
const URL = `http://localhost:${PORT}/`;
const serveur = await demarrerServeur(PORT);
const navigateur = await lancerNavigateur();
let echecs = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'ÉCHEC'} ${msg}`); if (!cond) echecs++; };
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const s1 = (x) => x.toFixed(1);

// --- 0. Sans navigateur : tailles, amas, temps de traversée -------------------------------
const tailles = {};
for (let s = 1; s < 300; s++) { const g = genererGalaxie(s); (tailles[g.taille.id] ??= []).push(s); }
const graine = (taille, part) => tailles[taille].find((s) => !part || genererGalaxie(s).particularite.id === part);
ok(TAILLES.map((t) => t.rayon).join() === '300000,600000,900000', `rayons : ${TAILLES.map((t) => t.rayon).join(', ')}`);
{
  const croisiere = VAISSEAU.vitesseMax * VAISSEAU.croisiere.multiplicateur;
  for (const t of TAILLES) {
    // Traversée d'un bord à l'autre, en distorsion pure (charge comprise) : simulation du moteur.
    const d = creerDistorsion();
    const v = { x: -t.rayon, y: 0, vx: croisiere, vy: 0, angle: 0 };
    d.lancer();
    let temps = 0;
    while (v.x < t.rayon && temps < 1000) { if (!d.avancer(1 / 60, v, { x: 1, y: 0 })) v.x += v.vx / 60; temps += 1 / 60; }
    console.log(`     ${t.nom.toLowerCase()} (diamètre ${2 * t.rayon} km) : ${s1(temps)} s en distorsion, ${s1((2 * t.rayon) / croisiere / 60)} min en croisière, ${s1((2 * t.rayon) / VAISSEAU.vitesseMax / 60)} min à la vitesse normale`);
    const vise = { petite: 60, moyenne: 120, grande: 180 }[t.id];
    ok(Math.abs(temps - vise) < vise * 0.1, `${t.nom} : environ ${vise / 60} min d'un bord à l'autre en distorsion (${s1(temps)} s)`);
  }
  let pois = { petite: 0, moyenne: 0, grande: 0 }, n = { petite: 0, moyenne: 0, grande: 0 }, dehors = 0, loin = 0, total = 0, tMax = 0;
  for (const t of ['petite', 'moyenne', 'grande']) for (const s of tailles[t].slice(0, 12)) {
    const t0 = performance.now();
    const g = genererGalaxie(s);
    tMax = Math.max(tMax, performance.now() - t0);
    pois[t] += g.pois.length; n[t]++;
    for (const p of g.pois) { total++; if (Math.hypot(p.x, p.y) > g.rayon) dehors++; if (Math.hypot(p.x, p.y) > g.rayon * 0.5) loin++; }
  }
  console.log(`     points d'intérêt en moyenne : petite ${Math.round(pois.petite / n.petite)}, moyenne ${Math.round(pois.moyenne / n.moyenne)}, grande ${Math.round(pois.grande / n.grande)} ; génération la plus lente ${s1(tMax)} ms`);
  ok(!dehors, 'aucun point d\'intérêt dans la zone morte');
  ok(loin / total > 0.6 && loin / total < 0.85, `points répartis sur tout le disque (${Math.round((100 * loin) / total)} % au-delà de la moitié du rayon)`);
  // Premier amas près du départ : de quoi faire tout de suite.
  const g = genererGalaxie(graine('grande'));
  const proche = Math.min(...g.pois.map((p) => Math.hypot(p.x - g.depart.x, p.y - g.depart.y)));
  ok(proche < 12000, `un amas près du départ (point le plus proche à ${Math.round(proche)} km)`);
}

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


const etatD = async (page) => (await etat(page)).distorsion;
const bandeauTexte = (page) => page.locator('.exp-bandeau').textContent();
// Points non détectés à moins de d du segment a-b.
function objetsPres(e, a, b, d) {
  const l = [];
  for (const o of [...e.pois, ...e.sorties]) {
    if (o.etat !== 0) continue;
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    let t = l2 ? ((o.x - a.x) * dx + (o.y - a.y) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    if (Math.hypot(a.x + dx * t - o.x, a.y + dy * t - o.y) < d) l.push(o);
  }
  return l;
}
// Trous du brouillard le long d'une ligne horizontale parcourue (y fixe, de x0 à x1).
const trous = (page, x0, x1, y, r) => page.evaluate(([x0, x1, y, r]) => {
  let n = 0, tests = 0;
  for (let x = x0; x <= x1; x += 37) for (const dy of [0, r * 0.45, -r * 0.45, r * 0.85, -r * 0.85]) { tests++; if (!window.EPAVE.expedition.vu(x, y + dy)) n++; }
  return { n, tests };
}, [x0, x1, y, r]);
// Plus grand écart de luminosité entre deux pixels voisins du fond (décor + brouillard).
// E2d : scène 3D ; on analyse une capture (moyenne par colonne, plus grand saut voisin).
// L'interface (plaques, repères) et le bord de la planète géante sont des contours nets
// par nature : masqués le temps de la capture, seul le fond est jugé.
const saut = async (page) => {
  const cacher = (v) => page.evaluate((v) => {
    const d = window.EPAVE.expedition.rendu?._debug; if (d) { d.planete.visible = d.atmo.visible = !v; d.onde.material.visible = !v; }
    for (const n of document.querySelectorAll('.exp-hud, .exp-reperes, .exp-etiquettes, .exp-bandeau, .exp-message, .annonce')) n.style.visibility = v ? 'hidden' : '';
  }, v);
  await cacher(true);
  await page.waitForTimeout(600);
  const png = (await page.screenshot()).toString('base64');
  await cacher(false);
  const m = await page.evaluate(async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = Math.round(img.height * 0.55);
    const x2 = c.getContext('2d', { willReadFrequently: true });
    x2.drawImage(img, 0, -Math.round(img.height * 0.12));
    const d = x2.getImageData(0, 0, c.width, c.height).data;
    const col = new Float64Array(c.width);
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; col[x] += (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / c.height; }
    let m = 0;
    for (let x = 3; x < c.width - 3; x++) m = Math.max(m, Math.abs(col[x + 3] - col[x - 3]));
    return m;
  }, png);
  return m;
};

// --- 1. PC 1366x768 : traversée, coupures, clic lointain, radar, zone morte, 10 millions -----
const G = graine('grande', 'lourde');
let tailleSauvegarde = 0;
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  await page.getByRole('button', { name: 'Nouvelle partie' }).click();
  await page.evaluate((g) => window.EPAVE.partir(g), G);
  let e = await etat(page);
  ok(e.taille === 'grande' && e.rayon === 900000, `grande galaxie ${e.nom} (rayon ${e.rayon}, ${e.pois.length} points d'intérêt)`);
  await page.waitForTimeout(600);
  ok((await page.locator('.exp-distorsion').getAttribute('aria-label')).includes('Distorsion') && (await page.locator('.exp-distorsion').getAttribute('aria-keyshortcuts')) === 'Maj', 'bouton « Distorsion » avec sa touche (Maj)');
  await verifierTailles(page, 'expédition 1366');
  ok(await vaisseauDegage(page) === true, 'vaisseau dégagé (1366)');
  await page.screenshot({ path: `${dossier}/1366-depart.png` });

  // a. Traversée d'un bord à l'autre en distorsion, en relançant après chaque coupure.
  const R = e.rayon, y0 = Math.round(R * 0.08), bordX = Math.sqrt(R * R - y0 * y0);
  await teleporter(page, -bordX + 300, y0);
  await page.focus('.exp-carte');
  await page.keyboard.down('ArrowRight');
  await page.keyboard.press('Shift');
  ok(await etatD(page) === 'charge', 'Maj : la distorsion se charge');
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${dossier}/1366-charge.png` });
  const t0 = Date.now();
  let coupures = 0, enDist = 0, vMax = 0, prec = Date.now(), capture = false, messages = new Set(), panneaux = 0;
  for (;;) {
    await page.waitForTimeout(150);
    const s = await etat(page);
    const now = Date.now();
    if (s.distorsion !== 'arret') enDist += now - prec;
    prec = now;
    vMax = Math.max(vMax, s.vitesse);
    if (!capture && s.distorsion === 'active' && s.x > -R * 0.3) { capture = true; await page.screenshot({ path: `${dossier}/1366-distorsion.png` }); }
    if (s.x > R + 100 || now - t0 > 400000) break;
    if (await panneauOuvert(page)) { panneaux++; await page.keyboard.press('Escape'); }
    if (s.distorsion === 'arret' && !s.zoneMorte) {
      const b = (await bandeauTexte(page)).trim();
      if (b) messages.add(b);
      coupures++;
      await page.keyboard.press('Shift');
    }
  }
  const total = (Date.now() - t0) / 1000;
  e = await etat(page);
  ok(e.x > R, `grande galaxie traversée d'un bord à l'autre (${2 * R} km) : ${s1(total)} s en tout, dont ${s1(enDist / 1000)} s en distorsion (${coupures} coupures sur signal, relancées)`);
  ok(vMax >= DISTORSION.vitesse * 0.99, `vitesse de distorsion atteinte (${Math.round(vMax)} km/s, croisière ${Math.round(VAISSEAU.vitesseMax * VAISSEAU.croisiere.multiplicateur)})`);
  ok(coupures >= 3, `on tombe régulièrement sur quelque chose (${coupures} arrêts, un toutes les ${s1(enDist / 1000 / Math.max(1, coupures))} s de distorsion)`);
  ok([...messages].some((m) => m.includes('Distorsion coupée') && m.includes('Signal proche')), `message de coupure : « ${[...messages][0] || ''} »`);
  // b. Sortie vers la zone morte : coupée, annoncée ; relance dans la zone morte.
  await page.waitForTimeout(300);
  e = await etat(page);
  ok(e.zoneMorte && e.distorsion !== 'active', `en sortant de la galaxie, la distorsion se coupe (${e.distorsion})`);
  ok((await bandeauTexte(page)).includes('Distorsion coupée : plus rien au-delà'), `annonce : « ${(await bandeauTexte(page)).trim()} »`);
  // c. Aucun trou dans le brouillard sur la ligne parcourue.
  const tr = await trous(page, -bordX + 900, bordX - 900, y0, e.rayonScanner);
  ok(tr.n === 0, `aucun trou dans le brouillard après la traversée (${tr.n} cases manquantes sur ${tr.tests} sondées)`);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Shift');
  await page.waitForTimeout(DISTORSION.charge * 1000 + 1200);
  e = await etat(page);
  ok(e.zoneMorte && e.distorsion === 'active' && e.vitesse > DISTORSION.vitesse * 0.9, `relance dans la zone morte (${Math.round(e.vitesse)} km/s)`);
  ok(e.repereGalaxie, 'repère de la galaxie au bord de l\'écran');
  await page.screenshot({ path: `${dossier}/1366-zone-morte-distorsion.png` });
  // g. Rechargement en pleine distorsion, puis Continuer.
  const avant = await etat(page);
  await recharger(page);
  const sv = await page.evaluate(() => JSON.parse(localStorage.getItem('epave.partie')));
  await page.getByRole('button', { name: /Continuer/ }).click();
  e = await etat(page);
  ok(Math.hypot(e.x - sv.expedition.x, e.y - sv.expedition.y) < 1 && sv.expedition.x >= avant.x && sv.expedition.x - avant.x < DISTORSION.vitesse * 3,
    `recharger en pleine distorsion : reprise au dernier endroit enregistré (${Math.round(sv.expedition.x - avant.x)} km plus loin que la dernière mesure)`);
  ok(e.distorsion === 'arret' && e.vitesse === 0, 'à la reprise, le vaisseau est à l\'arrêt (distorsion à relancer)');
  await page.keyboard.up('ArrowRight');

  // e. Arrêt automatique sur une nouvelle découverte (ligne droite vers un amas inconnu).
  e = await etat(page);
  let essai = null;
  for (const p of e.pois) {
    if (p.etat !== 0 || Math.hypot(p.x, p.y) > R * 0.8) continue;
    const a = { x: p.x - 90000, y: p.y + 4000 }, b = { x: p.x + 20000, y: p.y + 4000 };
    const pres = objetsPres(e, a, { x: p.x - 30000, y: a.y }, DISTORSION.coupure + 500);
    if (!pres.length) { essai = { a, p }; break; }
  }
  await teleporter(page, essai.a.x, essai.a.y);
  await page.focus('.exp-carte');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(150);
  await page.locator('.exp-distorsion').click();
  await page.focus('.exp-carte');
  await page.waitForFunction(() => window.EPAVE.expedition.etat.distorsion === 'active', null, { timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => window.EPAVE.expedition.etat.distorsion !== 'active', null, { timeout: 30000 }).catch(() => {});
  e = await etat(page);
  await page.screenshot({ path: `${dossier}/1366-coupure-signal.png` });
  await page.keyboard.up('ArrowRight');
  // Le point le plus proche encore inconnu (souvent un voisin du même amas).
  const pres = e.pois.filter((p) => p.etat === 0).map((p) => Math.hypot(p.x - e.x, p.y - e.y)).sort((a, b) => a - b)[0];
  ok((await bandeauTexte(page)).includes('Signal proche') && pres < DISTORSION.coupure + 4000, `arrêt automatique sur une nouvelle découverte, à ${Math.round(pres)} km du point inconnu le plus proche (« ${(await bandeauTexte(page)).trim()} »)`);
  await page.waitForTimeout(1600);
  e = await etat(page);
  ok(e.distorsion === 'arret' && e.vitesse <= 1100, `on ne freine pas net : la vitesse retombe en douceur jusqu'à la croisière (${Math.round(e.vitesse)} km/s)`);
  ok(e.reperes.length > 0, `le radar montre ce qui a coupé la distorsion (${e.reperes.length} repères)`);

  // d. Repère du radar suivi en distorsion jusqu'au point.
  await page.waitForTimeout(400);
  await page.evaluate(() => window.EPAVE.expedition.balayer());
  e = await etat(page);
  const loinRep = e.reperes.map((k) => { const o = k.startsWith('poi') ? e.pois[+k.slice(3)] : e.sorties[+k.slice(6)]; return { k, d: Math.hypot(o.x - e.x, o.y - e.y) }; }).sort((x, y) => y.d - x.d)[0];
  ok(loinRep && loinRep.d > DISTORSION.seuilAuto, `repère lointain (${loinRep && Math.round(loinRep.d)} km)`);
  await page.locator(`.exp-repere[data-cible="${loinRep.k}"]`).click();
  ok(['charge', 'active'].includes(await etatD(page)), 'toucher un repère lointain lance la distorsion');
  const tRep = Date.now();
  let vuActive = false;
  for (let i = 0; i < 200 && !(await panneauOuvert(page)); i++) { await page.waitForTimeout(150); if ((await etatD(page)) === 'active') vuActive = true; }
  e = await etat(page);
  const objRep = loinRep.k.startsWith('poi') ? e.pois[+loinRep.k.slice(3)] : e.sorties[+loinRep.k.slice(6)];
  ok(vuActive && await panneauOuvert(page) && objRep.etat >= 2, `repère radar suivi en distorsion : point atteint et identifié, panneau ouvert (${objRep.type}, ${s1((Date.now() - tRep) / 1000)} s pour ${Math.round(loinRep.d)} km)`);
  await page.screenshot({ path: `${dossier}/1366-repere-atteint.png` });
  await page.keyboard.press('Escape');

  // f. Clic sur un point lointain (dézoom maximal) : distorsion automatique, arrêt à l'arrivée.
  for (let i = 0; i < 10; i++) await page.locator('.exp-zoom-bouton[aria-label="Zoom arrière"]').click({ force: true });
  await page.waitForTimeout(900);
  await page.mouse.click(120, 140);
  e = await etat(page);
  const vise = e.cible;
  const dVise = Math.hypot(vise.x - e.x, vise.y - e.y);
  ok(dVise > DISTORSION.seuilAuto && ['charge', 'active'].includes(e.distorsion), `clic sur un point lointain (${Math.round(dVise)} km) : la distorsion se lance`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dossier}/1366-clic-lointain-charge.png` });
  await page.waitForFunction(() => !window.EPAVE.expedition.etat.cible, null, { timeout: 20000 }).catch(() => {});
  e = await etat(page);
  ok(e.distorsion === 'arret' && Math.hypot(e.x - vise.x, e.y - vise.y) < 8, `arrivée : le vaisseau ralentit seul et s'arrête sur le point (écart ${s1(Math.hypot(e.x - vise.x, e.y - vise.y))} km)`);
  await page.screenshot({ path: `${dossier}/1366-dezoom-arrivee.png` });

  // Fin de galaxie : pas de ligne, à aucun zoom ; halo vu de loin.
  for (const [nom, r] of [['bande', 0.93], ['bord', 1.0], ['dehors', 1.06]]) {
    await teleporter(page, R * r, 0);
    await page.evaluate(() => window.EPAVE.expedition.revelerTout());
    for (const [z, nz] of [[CAMERA.champDefaut, 'normal'], [CAMERA.champMax, 'dezoom']]) {
      await page.evaluate((c) => { window.EPAVE.expedition.teleporter(window.EPAVE.expedition.etat.x, 0); }, z);
      const n = z === CAMERA.champMax ? 10 : 0;
      if (n) for (let i = 0; i < n; i++) await page.locator('.exp-zoom-bouton[aria-label="Zoom arrière"]').click({ force: true });
      else { for (let i = 0; i < 10; i++) await page.locator('.exp-zoom-bouton[aria-label="Zoom avant"]').click({ force: true }); for (let i = 0; i < 2; i++) await page.locator('.exp-zoom-bouton[aria-label="Zoom arrière"]').click({ force: true }); }
      await page.waitForTimeout(900);
      const m = await saut(page);
      // Dehors, le halo (la galaxie vue de loin) a ses propres bras et son cœur, plus
      // contrastés qu'un fondu : seuil plus large pour ce seul cas (vérifié aussi sur capture).
      const seuil = nom === 'dehors' ? 32 : 14;
      ok(m < seuil, `fin de galaxie (${nom}, zoom ${nz}) : aucune ligne nette dans le fond (plus grand saut de luminosité entre pixels voisins : ${s1(m)})`);
      await page.screenshot({ path: `${dossier}/1366-fin-${nom}-${nz}.png` });
    }
  }
  await teleporter(page, R + 120000, 30000);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${dossier}/1366-zone-morte-halo.png` });

  // Sauvegarde après plusieurs traversées (simulées en accéléré, toutes directions).
  for (const [x, y, touche] of [[-R * 0.9, -R * 0.2, 'ArrowRight'], [R * 0.25, -R * 0.95, 'ArrowDown'], [R * 0.7, R * 0.6, 'ArrowLeft'], [-R * 0.5, R * 0.85, 'ArrowUp']]) {
    await teleporter(page, x, y);
    await page.keyboard.down(touche);
    await page.evaluate(() => {
      const X = window.EPAVE.expedition;
      for (let i = 0; i < 8000; i++) {
        X.simuler(1 / 30, 1);
        if (document.querySelector('dialog[open]')) document.querySelector('dialog[open] .bouton-fermer')?.click();
        const s = X.etat;
        if (s.distorsion === 'arret') { if (s.zoneMorte) break; X.basculerDistorsion(); }
      }
    });
    await page.keyboard.up(touche);
  }
  e = await etat(page);
  const svg2 = await sauvegarde(page);
  tailleSauvegarde = new TextEncoder().encode(JSON.stringify(svg2)).length;
  console.log(`     sauvegarde après 5 traversées d'une grande galaxie : ${tailleSauvegarde} octets (brouillard ${svg2.expedition.brouillard.length} caractères, ${e.morceauxBrouillard} morceaux de brouillard en mémoire, ${e.casesVues} cases vues)`);
  ok(tailleSauvegarde < 60000, `sauvegarde compacte (${tailleSauvegarde} octets)`);
  // Rechargement : le brouillard relu est le même.
  const vues = e.casesVues;
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  e = await etat(page);
  ok(Math.abs(e.casesVues - vues) / vues < 0.002, `brouillard relu après rechargement (${e.casesVues} cases vues, ${vues} avant)`);

  // h. Passage très rapide, processeur 4 fois plus lent (pas de 0,1 s) : aucun trou.
  await teleporter(page, -R * 0.6, R * 0.3);
  await page.keyboard.down('ArrowRight');
  await page.evaluate(() => {
    const X = window.EPAVE.expedition;
    X.basculerDistorsion();
    for (let i = 0; i < 300; i++) { X.simuler(0.1, 1); if (X.etat.distorsion === 'arret') X.basculerDistorsion(); }
  });
  await page.keyboard.up('ArrowRight');
  e = await etat(page);
  const tr2 = await trous(page, -R * 0.6 + 600, e.x - 600, R * 0.3, e.rayonScanner);
  ok(tr2.n === 0 && e.x > -R * 0.6 + 100000, `pas de 0,1 s (${Math.round(e.x + R * 0.6)} km parcourus) : aucun trou dans le brouillard (${tr2.n} sur ${tr2.tests})`);

  // 10 millions d'unités : distorsion dans la zone morte, rendu, sauvegarde, reprise.
  await teleporter(page, 1e7, 3.3e6);
  await page.waitForTimeout(300); // une image : entrée dans la zone morte annoncée
  await page.keyboard.down('ArrowUp');
  await page.keyboard.press('Shift');
  // Rendu logiciel lent : le pas de temps est plafonné, on attend la condition plutôt qu'une durée.
  await page.waitForFunction(() => { const e = window.EPAVE.expedition.etat; return e.distorsion === 'active' && e.y < 3.3e6 - 5000; }, null, { timeout: 30000 }).catch(() => {});
  e = await etat(page);
  await page.screenshot({ path: `${dossier}/1366-dix-millions.png` });
  ok([e.x, e.y, e.cam.x, e.cam.y].every(Number.isFinite) && e.distorsion === 'active' && Math.abs(e.cam.y - e.y) < 2000 && e.y < 3.3e6 - 5000, `10 millions de km : distorsion, caméra et nombres sains (y ${Math.round(e.y)})`);
  await page.keyboard.press('Shift');
  await page.keyboard.up('ArrowUp');
  await page.waitForTimeout(1800);
  ok((await etatD(page)) === 'arret', 'rappuyer coupe la distorsion (sortie en douceur)');
  await page.waitForFunction(() => window.EPAVE.expedition.etat.vitesse < 1, null, { timeout: 20000 }).catch(() => {});
  const loinAvant = await etat(page);
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  e = await etat(page);
  ok(Math.hypot(e.x - loinAvant.x, e.y - loinAvant.y) < 2 && e.zoneMorte, 'reprise à 10 millions de km : même endroit');

  // Clics frénétiques : bouton de distorsion, repères, carte.
  await teleporter(page, -R * 0.3, 0);
  await page.evaluate(() => window.EPAVE.expedition.balayer());
  for (let i = 0; i < 30; i++) {
    await page.locator('.exp-distorsion').click({ force: true });
    const n = await page.locator('.exp-repere').count();
    if (n && i % 3 === 0) await page.locator('.exp-repere').nth(i % n).click({ force: true, timeout: 2000 }).catch(() => {});
    if (i % 4 === 0) await page.mouse.click(300 + ((i * 97) % 700), 200 + ((i * 53) % 350));
    if (await panneauOuvert(page)) await page.keyboard.press('Escape');
  }
  await page.waitForTimeout(2500);
  e = await etat(page);
  ok(!(await panneauOuvert(page)) && [e.x, e.y].every(Number.isFinite) && ['arret', 'charge', 'active', 'sortie'].includes(e.distorsion), `clics frénétiques : état cohérent (${e.distorsion})`);
  ok(!page.erreurs.length, `console sans erreur (PC) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 2. Touche de distorsion réattribuée, puis rechargement --------------------------------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  await page.getByRole('button', { name: 'Nouvelle partie' }).click();
  await page.getByRole('button', { name: 'Options' }).click();
  await page.getByRole('button', { name: 'Régler les touches' }).click();
  await page.waitForTimeout(250);
  const b = page.locator('.touche-bouton[data-action="distorsion"]');
  ok((await b.textContent()) === 'Maj', 'Commandes : Distorsion sur Maj par défaut');
  await page.screenshot({ path: `${dossier}/1366-commandes.png` });
  await verifierTailles(page, 'Commandes 1366');
  await b.click();
  await page.keyboard.press('v');
  ok((await b.textContent()) === 'V', 'Distorsion : touche V attribuée');
  // Maj s'attribue comme une autre touche (ici à Interagir, puis on revient).
  await page.locator('.touche-bouton[data-action="interagir"]').click();
  await page.keyboard.press('Shift');
  ok((await page.locator('.touche-bouton[data-action="interagir"]').textContent()) === 'Maj', 'Maj peut s\'attribuer à une autre action');
  await page.locator('.touche-bouton[data-action="interagir"]').click();
  await page.keyboard.press('e');
  await page.locator('dialog[open]').last().getByRole('button', { name: 'Fermer' }).last().click();
  await page.keyboard.press('Escape');
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  await page.getByRole('button', { name: /Partir en expédition/ }).click();
  await page.waitForTimeout(300);
  await page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 30000 });
  ok((await page.locator('.exp-distorsion').getAttribute('aria-keyshortcuts')) === 'V', 'après rechargement : le bouton indique V');
  await page.focus('.exp-carte');
  await page.keyboard.press('Shift');
  ok((await etatD(page)) === 'arret', 'Maj ne lance plus la distorsion');
  await page.keyboard.press('v');
  ok((await etatD(page)) === 'charge', 'V lance la distorsion');
  await page.keyboard.press('v');
  ok((await etatD(page)) === 'arret', 'V pendant la charge l\'annule');
  ok(!page.erreurs.length, `console sans erreur (Commandes) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 3. Téléphones : bouton de distorsion, joystick, fin de galaxie, tailles ---------------
for (const [l, h] of [[390, 844], [844, 390]]) {
  const { ctx, page } = await ouvrir({ largeur: l, hauteur: h, tactile: true, echelle: 2 });
  const cdp = await ctx.newCDPSession(page);
  await page.getByRole('button', { name: 'Nouvelle partie' }).tap();
  await page.evaluate((g) => window.EPAVE.partir(g), graine('moyenne', 'nebuleuse'));
  await page.waitForTimeout(700);
  await page.evaluate(() => window.EPAVE.expedition.balayer());
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dossier}/${l}-depart.png` });
  await verifierTailles(page, `expédition ${l}`);
  ok(await vaisseauDegage(page) === true, `vaisseau dégagé (${l})`);
  ok(await reperesPropres(page) === true, `repères dans l'écran, sans chevauchement (${l})`);
  // E2d : le bouton de distorsion est dans la grille de commandes de la console (en bas),
  // séparé des boutons de zoom et de Rentrer.
  const geo = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const d = r('.exp-distorsion'), b = r('.bouton-rentrer');
    const sep = (a, c) => a.right <= c.left || c.right <= a.left || a.bottom <= c.top || c.bottom <= a.top;
    const zooms = [...document.querySelectorAll('.exp-zoom-bouton')].map((n) => n.getBoundingClientRect());
    return { d: [Math.round(d.width), Math.round(d.height)], separe: zooms.every((z) => sep(d, z)) && sep(d, b), grille: !!document.querySelector('.cmd-grille .exp-distorsion'), bas: d.bottom > innerHeight * 0.6 };
  });
  ok(geo.d[0] >= 44 && geo.d[1] >= 44 && geo.separe && geo.grille && geo.bas, `bouton de distorsion (${geo.d.join('x')} px) dans la grille de commandes, séparé du zoom et de Rentrer (${l})`);
  // Joystick : il démarre partout sur la carte, sauf sur les boutons.
  const pouce = { x: l * 0.3, y: h * 0.6 };
  const un = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 3 }] });
  const j0 = await etat(page);
  await un('touchStart', pouce.x, pouce.y);
  for (let k = 1; k <= 6; k++) { await un('touchMove', pouce.x + k * 12, pouce.y); await page.waitForTimeout(16); }
  // Distorsion au doigt pendant que le joystick est tenu (deux pouces) : vrai second doigt
  // (le navigateur n'envoie alors pas de « click », le bouton réagit au lever du doigt).
  {
    const b = await page.locator('.exp-distorsion').boundingBox();
    const deux = [{ x: pouce.x + 72, y: pouce.y, id: 3 }, { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 4 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: deux });
    await page.waitForTimeout(60);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [deux[1]] }); // lève le second doigt seul
  }
  await page.waitForTimeout(500);
  ok((await etatD(page)) === 'charge', `bouton touché : la distorsion se charge (${l})`);
  await page.screenshot({ path: `${dossier}/${l}-charge.png` });
  await page.waitForTimeout(DISTORSION.charge * 1000 + 900);
  const j1 = await etat(page);
  ok(j1.distorsion === 'active' && j1.x > j0.x + 3000, `distorsion pilotée au joystick (${Math.round(j1.x - j0.x)} km vers la droite) (${l})`);
  await page.screenshot({ path: `${dossier}/${l}-distorsion.png` });
  await verifierTailles(page, `distorsion ${l}`);
  ok(await vaisseauDegage(page) === true, `vaisseau dégagé en distorsion (${l})`);
  // Tourner doucement : pouce vers le bas.
  for (let k = 1; k <= 6; k++) { await un('touchMove', pouce.x + 72, pouce.y + k * 12); await page.waitForTimeout(16); }
  await page.waitForTimeout(800);
  const j2 = await etat(page);
  const virage = Math.atan2(j2.vy, j2.vx);
  ok(virage > 0.15 && virage < 1.2 && j2.vitesse > DISTORSION.vitesse * 0.9, `en distorsion, on tourne doucement sans freiner (cap ${s1(virage * 57.3)}° après 0,8 s, ${Math.round(j2.vitesse)} km/s)`);
  await un('touchEnd');
  await page.locator('.exp-distorsion').tap();
  await page.waitForTimeout(1800);
  ok((await etatD(page)) === 'arret', `second toucher : la distorsion s'arrête (${l})`);
  // Fin de galaxie, zoom normal et dézoom maximal.
  const R = (await etat(page)).rayon;
  await teleporter(page, R * 0.97, 0);
  await page.evaluate(() => window.EPAVE.expedition.revelerTout());
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dossier}/${l}-fin-normal.png` });
  for (let i = 0; i < 9; i++) await page.locator('.exp-zoom-bouton[aria-label="Zoom arrière"]').tap({ force: true });
  await page.waitForTimeout(800);
  ok((await saut(page)) < 14, `fin de galaxie au dézoom maximal : aucune ligne nette (${l})`);
  await page.screenshot({ path: `${dossier}/${l}-fin-dezoom.png` });
  await teleporter(page, R + 90000, 0);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${dossier}/${l}-zone-morte-halo.png` });
  await verifierTailles(page, `zone morte ${l}`);
  ok(await vaisseauDegage(page) === true, `vaisseau dégagé dans la zone morte (${l})`);
  await page.locator('.repere-galaxie').tap();
  ok(['charge', 'active'].includes(await etatD(page)), `repère de la galaxie, très loin : la distorsion se lance (${l})`);
  await page.waitForFunction(() => !window.EPAVE.expedition.etat.zoneMorte, null, { timeout: 30000 }).catch(() => {});
  ok(!(await etat(page)).zoneMorte, `retour dans la galaxie en suivant le repère, en distorsion (${l})`);
  // Écran Commandes au doigt.
  await page.getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.locator('dialog[open]').getByRole('button', { name: 'Rentrer au Phare' }).tap();
  await page.getByRole('button', { name: 'Retour au Phare' }).tap();
  await page.getByRole('button', { name: 'Options' }).tap();
  await page.getByRole('button', { name: 'Régler les touches' }).tap();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${dossier}/${l}-commandes.png` });
  await verifierTailles(page, `Commandes ${l}`);
  ok(!page.erreurs.length, `console sans erreur (${l}) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 4. Migration d'une sauvegarde d'E2b (version 3), expédition en cours -----------------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  const Gm = graine('moyenne', 'lourde');
  const Gz = graine('petite');
  const v3 = (graine, x, y) => ({
    version: 3, creeLe: Date.now() - 86400000, derniereHeure: Date.now() - 60000, tempsJeuMs: 99000,
    ressources: { ferraille: 40, echantillons: 3, donnees: 2, noyaux: 1 },
    modules: { chantier: { construit: true } }, heros: { niveau: 1, experience: 0 }, expeditions: 3,
    expedition: {
      graine, profondeur: 2, x, y, angle: 1.2, brouillard: 'AAAAAAAA', pois: '0123', sorties: '02',
      cargaison: { ferraille: 7, echantillons: 2, donnees: 1, noyaux: 0 }, carburant: 3,
      contamination: 22.5, dureeMs: 300000, commenceLe: Date.now() - 400000,
    },
  });
  await page.evaluate((d) => localStorage.setItem('epave.partie', JSON.stringify(d)), v3(Gm, 3000, -1500));
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  ok(await page.locator('#ecran-expedition').isVisible(), 'sauvegarde d\'E2b avec expédition en cours : Continuer reprend l\'expédition');
  let e = await etat(page);
  const k = 600000 / RAYONS_E2B.moyenne;
  ok(e.graine === Gm && Math.abs(e.x - 3000 * k) < 1 && Math.abs(e.y + 1500 * k) < 1, `même galaxie, vaisseau à la même place relative (x ${Math.round(e.x)}, y ${Math.round(e.y)} ; facteur ${s1(k)})`);
  ok(e.carburant === 3 && e.cargaison.ferraille === 7 && Math.abs(e.contamination - 22.5) < 1 && e.profondeur === 2, 'soute, cargaison, contamination et profondeur gardées');
  ok(e.casesVues > 0 && e.casesVues < 300 && e.pois.every((p) => p.etat < 3), `carte à redécouvrir : brouillard repart du scanner seul (${e.casesVues} cases)`);
  ok((await bandeauTexte(page)).includes('Relevés refaits'), 'note affichée : la carte est à redécouvrir');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${dossier}/1366-migration-e2b.png` });
  const d = await sauvegarde(page);
  ok(d.version === 4 && d.ressources.ferraille === 40 && d.expeditions === 3 && !d.expedition.note, 'migration v3 -> v4 : le reste est gardé, la note n\'est montrée qu\'une fois');
  // Dans la zone morte d'E2b : même écart au bord.
  // (la partie en cours est oubliée d'abord : sinon la page l'écrirait par-dessus en se fermant)
  await page.evaluate((d) => { window.EPAVE.ecrans.afficher('titre'); window.EPAVE.partie.etat = null; localStorage.setItem('epave.partie', JSON.stringify(d)); }, v3(Gz, RAYONS_E2B.petite + 5000, 0));
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  e = await etat(page);
  ok(e.zoneMorte && Math.abs(e.x - (300000 + 5000)) < 1, `position dans la zone morte : même écart au bord (${Math.round(e.x - e.rayon)} km)`);
  // Code d'export d'E2b.
  const code = await page.evaluate((d) => {
    const json = JSON.stringify(d);
    let h = 0x811c9dc5;
    for (let i = 0; i < json.length; i++) { h ^= json.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    const b64 = btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `EPAVE3-${b64}-${(h >>> 0).toString(16).padStart(8, '0').slice(0, 6)}`;
  }, v3(Gm, 100, 100));
  const r = await page.evaluate((c) => window.EPAVE.partie.importerCode(c), code);
  const d2 = await page.evaluate(() => window.EPAVE.partie.etat);
  ok(r.ok && d2.version === 4 && Math.abs(d2.expedition.x - 100 * k) < 1, 'code d\'export d\'E2b : importé et migré');
  // Sauvegarde d'E2 (version 2) : deux migrations à la suite, pas d'agrandissement en double.
  await page.evaluate((G) => { window.EPAVE.ecrans.afficher('titre'); window.EPAVE.partie.etat = null; localStorage.setItem('epave.partie', JSON.stringify({ version: 2, ressources: { ferraille: 5, carburant: 9 }, expedition: { graine: G, x: 1000, y: 0, cargaison: { carburant: 3 } } })); }, Gm);
  await recharger(page);
  await page.getByRole('button', { name: /Continuer/ }).click();
  e = await etat(page);
  ok(Math.abs(e.x - (1000 / 2300) * 600000) < 2, `sauvegarde d'E2 : même place relative (x ${Math.round(e.x)})`);
  ok(!page.erreurs.length, `console sans erreur (migration) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 4b. Repères radar sur un très petit écran : empilés, jamais superposés -------------
for (const [l, h] of [[320, 640], [360, 740]]) {
  const { ctx, page } = await ouvrir({ largeur: l, hauteur: h, tactile: true, echelle: 2 });
  await page.getByRole('button', { name: 'Nouvelle partie' }).tap();
  await page.evaluate((g) => window.EPAVE.partir(g), graine('moyenne', 'nebuleuse'));
  await page.waitForTimeout(500);
  const e = await etat(page);
  let propres = 0;
  for (let k = 0; k < 6; k++) {
    await teleporter(page, e.x + Math.cos(k * 1.1) * 9000 * k, e.y + Math.sin(k * 1.1) * 9000 * k);
    await page.evaluate(() => window.EPAVE.expedition.balayer());
    await page.waitForTimeout(250);
    if (await reperesPropres(page) === true) propres++;
  }
  await page.screenshot({ path: `${dossier}/${l}-reperes.png` });
  ok(propres === 6 && !page.erreurs.length, `repères radar à ${l} px : dans l'écran, sans chevauchement (${propres}/6) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 4c. Écho des sorties : direction sans distance, on le suit jusqu'à la sortie --------
{
  const { ctx, page } = await ouvrir({ largeur: 1366, hauteur: 768 });
  await page.getByRole('button', { name: 'Nouvelle partie' }).click();
  await page.evaluate((g) => window.EPAVE.partir(g), graine('grande'));
  await page.waitForTimeout(500);
  await page.evaluate(() => window.EPAVE.expedition.balayer());
  await page.waitForTimeout(200);
  let e = await etat(page);
  const loin = e.sorties.filter((s) => s.etat === 0 && !e.reperes.includes(`sortie${s.i}`));
  ok(loin.length >= 1 && e.echos.length === loin.length, `écho : un repère par sortie inconnue hors des repères radar (${e.echos.length} sur ${e.sorties.length} sorties)`);
  const textes = await page.locator('.repere-echo').allTextContents();
  ok(textes.every((t) => /^Écho(lointain|proche)$/.test(t.trim())), `écho : direction sans distance exacte (${textes.join(' | ')})`);
  await page.screenshot({ path: `${dossier}/1366-echo.png` });
  ok(await reperesPropres(page) === true, 'écho : dans l\'écran, sans chevaucher les repères radar');
  // On suit l'écho le plus proche : distorsion lancée, coupée en route sur des signaux, relancée.
  const vise = e.echos.map((k) => e.sorties[+k.slice(6)]).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0];
  const cle = `echo-sortie${vise.i}`;
  await page.locator(`.repere-echo[data-cible="${cle}"]`).click();
  ok(['charge', 'active'].includes(await etatD(page)), `toucher l'écho lance la distorsion (${Math.round(Math.hypot(vise.x - e.x, vise.y - e.y))} km)`);
  const t0 = Date.now();
  let vuProche = false, dernierClic = Date.now();
  for (;;) {
    await page.waitForTimeout(400);
    if (await panneauOuvert(page)) break;
    e = await etat(page);
    if (Date.now() - t0 > 240000) break;
    if ((await page.locator(`.repere-echo[data-cible="${cle}"]`).textContent().catch(() => '')).includes('proche')) vuProche = true;
    // Coupée sur un signal en route : on retouche le repère (écho ou radar) de la sortie.
    if (e.distorsion === 'arret' && Date.now() - dernierClic > 2500) {
      dernierClic = Date.now();
      const b = page.locator(`.repere-echo[data-cible="${cle}"], .exp-repere[data-cible="sortie${vise.i}"]`).first();
      if (await b.count()) await b.click();
    }
  }
  e = await etat(page);
  ok(vuProche, 'écho : passe à « proche » en approchant');
  ok(e.sorties[vise.i].etat >= 2 && await panneauOuvert(page), `écho suivi jusqu'à la sortie : identifiée, son panneau s'ouvre (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  ok(!e.echos.includes(`sortie${vise.i}`), 'la sortie trouvée n\'a plus d\'écho');
  await page.screenshot({ path: `${dossier}/1366-echo-arrivee.png` });
  await page.keyboard.press('Escape');
  await teleporter(page, e.rayon + 50000, 0);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.EPAVE.expedition.balayer());
  ok(!(await etat(page)).echos.length && !(await page.locator('.repere-echo').count()), 'zone morte : aucun écho');
  ok(!page.erreurs.length, `console sans erreur (écho) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

// --- 5. Fluidité : dézoom maximal, en distorsion, processeur normal et 4 fois plus lent ----
for (const [l, h, ech, tact] of [[390, 844, 2, true], [1366, 768, 1, false]]) {
  const { ctx, page } = await ouvrir({ largeur: l, hauteur: h, tactile: tact, echelle: ech });
  await page.evaluate(() => { localStorage.setItem('epave.options', JSON.stringify({ champ: 4400 })); });
  await recharger(page);
  await page.evaluate(() => window.EPAVE.partie.nouvelle());
  await page.evaluate((g) => window.EPAVE.partir(g), G);
  await page.waitForFunction(() => window.EPAVE.expedition.pret, null, { timeout: 30000 });
  const cdp = await ctx.newCDPSession(page);
  for (const lent of [1, 4]) {
    await teleporter(page, -600000, 20000);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: lent });
    await page.focus('.exp-carte');
    await page.keyboard.down('ArrowRight');
    await page.evaluate(() => window.EPAVE.expedition.basculerDistorsion());
    await page.waitForTimeout(lent === 4 ? 4500 : 2500);
    const m = await mesurerFluidite(page, 3000);
    await page.keyboard.up('ArrowRight');
    const e = await etat(page);
    console.log(`     dézoom maximal en distorsion (${e.distorsion}, ${Math.round(e.vitesse)} km/s), ${l}x${h}, processeur ${lent === 4 ? '4 fois plus lent' : 'normal'} : ${Math.round(m.ips)} i/s, ${m.moy.toFixed(1)} ms par image, 95e centile ${m.p95.toFixed(1)} ms, calcul d'une image ${m.calcul.toFixed(1)} ms`);
    // E2d : rendu 3D ; sans carte graphique (SwiftShader) le nombre d'i/s est indicatif, e2d.mjs mesure.
    if (lent === 1) console.log(`     (indicatif, rendu logiciel) ${Math.round(m.ips)} i/s au dézoom maximal en distorsion (${l}x${h})`);
    else ok(m.calcul < 16, `processeur 4 fois plus lent : le calcul d'une image tient dans 16 ms (${m.calcul.toFixed(1)} ms) (${l}x${h})`);
    await page.evaluate(() => { const X = window.EPAVE.expedition; if (X.etat.distorsion !== 'arret') X.teleporter(X.etat.x, X.etat.y); });
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  ok(!page.erreurs.length, `console sans erreur (fluidité) ${page.erreurs.join(' | ')}`);
  await ctx.close();
}

await navigateur.close();
serveur.close();
console.log(echecs ? `\n${echecs} échec(s).` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
