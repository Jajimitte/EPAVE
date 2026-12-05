// Navigateur des essais (E2d) : Chromium avec un WebGL logiciel (SwiftShader), pour que la
// scène 3D tourne aussi sur une machine sans carte graphique.
// Three.js vient du CDN (cdn.jsdelivr.net) comme sur le site ; si ce CDN est injoignable,
// pointer EPAVE_THREE vers un dossier du paquet three@0.160.0 (celui qui contient build/
// et examples/, par exemple obtenu avec « npm pack three@0.160.0 ») : les requêtes du CDN
// sont alors servies depuis ce dossier.
// const navigateur = await lancerNavigateur() ; s'utilise comme celui de Playwright.
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/';

export const ARGS_GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export async function lancerNavigateur() {
  const navigateur = await chromium.launch({ args: ARGS_GL });
  const local = process.env.EPAVE_THREE;
  if (local && existsSync(join(local, 'build/three.module.js'))) {
    const nouveau = navigateur.newContext.bind(navigateur);
    navigateur.newContext = async (options) => {
      const ctx = await nouveau(options);
      await ctx.route(`${CDN}**`, (route) => {
        const chemin = join(local, decodeURIComponent(new URL(route.request().url()).pathname.slice('/npm/three@0.160.0/'.length)));
        if (!existsSync(chemin)) return route.fulfill({ status: 404, body: '' });
        return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(chemin) });
      });
      return ctx;
    };
  }
  return navigateur;
}
