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

test('Écarte les employeurs exclus du profil, comme l’Institut F2I', () => {
  const base = {poste:'Conseiller de vente H/F', lieu:'Paris - 75', departement:'75'};
  const res = classer([
    {...base, entreprise:'Institut F2I', lien:'https://example.com/f2i'},
    {...base, entreprise:'INSTITUT F2I Paris', lien:'https://example.com/f2i-2'},
    {...base, entreprise:'Boutique Exemple', lien:'https://example.com/boutique'}
  ], profil);
  assert.deepEqual(res.map(o => o.entreprise), ['Boutique Exemple']);
  assert.throws(() => classer([], {...profil, employeursExclus:'Institut F2I'}), /employeursExclus/);
});
test('Écarte apprenti, alternant, BTS et stagiaire dans l’intitulé', () => {
  const base = {entreprise:'Exemple', lieu:'Paris (75)', departement:'75'};
  assert.deepEqual(classer([
    {...base, poste:'Apprenti Chargé de Communication H/F', lien:'https://example.com/1'},
    {...base, poste:'Alternant- Conseiller de Vente H/F', lien:'https://example.com/2'},
    {...base, poste:'BTS MCO - Vendeur(se) conseil', lien:'https://example.com/3'},
    {...base, poste:'Un(e) Stagiaire communication', lien:'https://example.com/4'}
  ], profil), []);
});
test('Fusionne la même annonce reçue avec des liens de suivi différents, aussi entre deux passages', () => {
  const offre = {poste:'Vendeur polyvalent H/F intérim', entreprise:'La Vie Claire', lieu:'Romainville (93)', departement:'93'};
  const res = classer([1,2,3].map(n => ({...offre, lien:`https://fr.indeed.com/rc/clk?jk=abc&tk=${n}`})), profil);
  assert.equal(res.length, 1);
  const premier = fabriquerRapport(res, [], 25);
  const autreLien = classer([{...offre, lien:'https://fr.indeed.com/rc/clk?jk=abc&tk=9'}], profil);
  assert.equal(fabriquerRapport(autreLien, premier.historique, 25).offres.length, 0);
  // Sans employeur connu, on ne fusionne pas deux annonces au même intitulé.
  assert.equal(classer([1,2].map(n => ({poste:'Vendeur', departement:'75', lien:`https://example.com/${n}`})), profil).length, 2);
});
test('Écarte les écoles de la liste, quelle que soit l’écriture du nom', () => {
  const base = {poste:'Conseiller de vente H/F', departement:'75'};
  const ecoles = ['ED\'UP BUSINESS SCHOOL','IFAE Business & Marketing','Prisma Academy','APOLLON - Management du sport','INIM','INTED GROUP (IEG)','LIVEMENTOR','OPCO MOBILITES'];
  assert.deepEqual(classer(ecoles.map((e,i) => ({...base, entreprise:e, lien:`https://example.com/${i}`})), profil), []);
  // Nom d'école lu à la place du lieu par erreur : écartée aussi.
  assert.deepEqual(classer([{...base, entreprise:'Paris 11e - 75', lieu:'IFAG Paris', lien:'https://example.com/ifag'}], profil), []);
  assert.equal(classer([{...base, entreprise:'RABONI IDF', lien:'https://example.com/ok'}], profil).length, 1);
});
