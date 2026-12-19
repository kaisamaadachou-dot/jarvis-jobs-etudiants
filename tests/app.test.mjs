import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';

const app = new URL('../app/', import.meta.url);
const texte = f => readFile(new URL(f, app), 'utf8');

test('Le manifeste de l’appli est valide et ses icônes existent', async () => {
  const m = JSON.parse(await texte('manifest.webmanifest'));
  assert.ok(m.name && m.start_url && m.display === 'standalone');
  assert.ok(m.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'));
  for (const i of m.icons) await access(new URL(i.src, app));
});

test('Le service worker ne met en cache que des fichiers existants', async () => {
  const sw = await texte('sw.js');
  const liste = JSON.parse(sw.match(/const FICHIERS = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
  for (const f of liste.filter(f => f !== './')) await access(new URL(f, app));
});

test('L’interface n’injecte jamais de HTML venant des annonces', async () => {
  const js = await texte('app.mjs');
  assert.doesNotMatch(js, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});
