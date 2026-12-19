// Construit apps-script/JARVIS.gs, le fichier à coller dans Google Apps Script :
// profil.json + moteur de tri (src/tri.mjs, sans les « export ») + apps-script/jarvis.js.
// Usage : node tools/apps-script.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const racine = new URL('../', import.meta.url);
export const CIBLE = new URL('apps-script/JARVIS.gs', racine);

export async function construire() {
  const lire = f => readFile(new URL(f, racine), 'utf8');
  const profil = JSON.parse(await lire('profil.json'));
  const tri = (await lire('src/tri.mjs')).replace(/^export /gm, '');
  const app = await lire('apps-script/jarvis.js');
  return [
    '// FICHIER GÉNÉRÉ par « node tools/apps-script.mjs » : ne pas le modifier à la main.',
    '// À coller dans Google Apps Script (Extensions › Apps Script), avec Config.gs.',
    '',
    `const PROFIL = ${JSON.stringify(profil, null, 2)};`,
    '',
    '// ---------- Moteur de tri (copie de src/tri.mjs) ----------',
    tri.trim(),
    '',
    app.trim(),
    ''
  ].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await writeFile(CIBLE, await construire(), 'utf8');
  console.log('apps-script/JARVIS.gs écrit.');
}
