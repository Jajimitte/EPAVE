// Petit serveur statique pour les essais : node tests/serveur.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('..', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.md': 'text/plain; charset=utf-8' };

export function demarrerServeur(port = 8765) {
  const serveur = createServer(async (req, res) => {
    let chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (chemin.endsWith('/')) chemin += 'index.html';
    const fichier = normalize(join(racine, chemin));
    if (!fichier.startsWith(racine)) { res.writeHead(403); return res.end(); }
    try {
      const contenu = await readFile(fichier);
      res.writeHead(200, { 'content-type': types[extname(fichier)] || 'application/octet-stream' });
      res.end(contenu);
    } catch { res.writeHead(404); res.end('introuvable'); }
  });
  return new Promise((ok) => serveur.listen(port, () => ok(serveur)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv[2]) || 8765;
  await demarrerServeur(port);
  console.log(`http://localhost:${port}/`);
}
