import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile,mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { classer,fabriquerRapport } from '../src/tri.mjs';

const read = async file => JSON.parse(await readFile(new URL(file,import.meta.url),'utf8'));
const profil = await read('../profil.json');
const demo = await read('../exemples/offres-demo.json');

test('Garde les trois secteurs sans exiger « étudiant » et fusionne le doublon', () => {
  const resultats = classer(demo,profil);
  assert.equal(resultats.length,3);
  assert.deepEqual(new Set(resultats.flatMap(o=>o.categories)),new Set(Object.keys(profil.categories)));
  assert.ok(resultats.find(x=>x.id.endsWith('/communication')).aConfirmer.includes('Horaires à confirmer'));
});
test('N’invente pas de canal email', () => {
  const [offre] = classer([{...demo[1],preuveModeCandidature:null}],profil);
  assert.equal(offre.canal,'À vérifier');
});
test('Ignore liens invalides, annonces expirées, postes à temps plein ou hors zone', () => {
  assert.deepEqual(classer([
    {...demo[0], lien:'javascript:alert(1)'},
    {...demo[0], contrat:'CDI temps plein'},
    {...demo[0], statut:'Pourvue'},
    {...demo[0], expiration:'2000-01-01'},
    demo.at(-1)
  ],profil),[]);
});
test('N’envoie rien et reporte les offres au-delà de la limite au prochain passage', () => {
  const shortlist = classer(demo,profil);
  const premier = fabriquerRapport(shortlist,[],2);
  const second = fabriquerRapport(shortlist,premier.historique,2);
  assert.equal(premier.offres.length,2);
  assert.equal(second.offres.length,1);
  assert.equal(second.envoi,false);
});
test('Historique conservé entre deux lancements réels de la CLI hors ligne', async () => {
  const cwd = await mkdtemp(join(tmpdir(),'jarvis-jobs-'));
  try {
    const args = ['../src/cli.mjs','../exemples/offres-demo.json'].map(p=>fileURLToPath(new URL(p,import.meta.url)));
    const run = () => {
      const r=spawnSync(process.execPath,[args[0],'--import',args[1]],{cwd,encoding:'utf8'});
      assert.equal(r.status,0,r.stderr);
      return JSON.parse(r.stdout);
    };
    assert.equal(run().offres.length,3);
    assert.deepEqual(run().offres,[]);
  } finally { await rm(cwd,{recursive:true,force:true}); }
});
