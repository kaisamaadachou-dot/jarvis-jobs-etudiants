import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { construire, CIBLE } from '../tools/apps-script.mjs';

const code = await readFile(CIBLE, 'utf8');
const exemple = await readFile(new URL('../apps-script/Config.exemple.gs', import.meta.url), 'utf8');
// Charge le script comme dans Apps Script (fonctions globales), sans aucun service Google.
const ctx = vm.createContext({ console });
vm.runInContext(`${exemple}\n${code}\nthis.CONFIG = CONFIG; this.PROFIL = PROFIL;`, ctx);

const alerte = `
<html><head><style>.x{}</style></head><body><table>
<tr><td><a href="https://fr.indeed.com/rc/clk?jk=abc&amp;utm_source=mail">Hôte d’accueil événementiel H/F</a></td></tr>
<tr><td>Agence Exemple</td></tr><tr><td>Paris 15e (75)</td></tr>
<tr><td><a href="https://fr.indeed.com/rc/clk?jk=def">Vendeur en boutique - temps partiel</a></td></tr>
<tr><td>Boutique Exemple</td></tr><tr><td>Saint-Denis (93)</td></tr>
<tr><td><a href="https://fr.indeed.com/rc/clk?jk=ghi">Développeur Java</a></td></tr>
<tr><td>Société Tech</td></tr><tr><td>Lyon (69)</td></tr>
<tr><td><a href="https://fr.indeed.com/unsubscribe?id=1">Se désabonner</a></td></tr>
<tr><td><a href="https://fr.indeed.com/voir">Voir toutes les offres</a></td></tr>
</table></body></html>`;

test('Le fichier à coller est à jour avec src/tri.mjs, profil.json et apps-script/jarvis.js', async () => {
  assert.equal(code, await construire(), 'Relance : node tools/apps-script.mjs');
});

test('Lit une alerte e-mail : intitulé, entreprise, lieu, département, sans liens parasites', () => {
  const offres = JSON.parse(JSON.stringify(ctx.extraireOffres(alerte, 'Indeed')));
  assert.deepEqual(offres.map(o => o.poste), ['Hôte d’accueil événementiel H/F', 'Vendeur en boutique - temps partiel', 'Développeur Java']);
  assert.equal(offres[0].entreprise, 'Agence Exemple');
  assert.equal(offres[0].lieu, 'Paris 15e (75)');
  assert.equal(offres[0].departement, '75');
  assert.equal(offres[0].lien, 'https://fr.indeed.com/rc/clk?jk=abc&utm_source=mail');
});

test('Le tri écarte le poste hors secteur et hors zone', () => {
  const gardees = JSON.parse(JSON.stringify(ctx.classer(ctx.extraireOffres(alerte, 'Indeed'), ctx.PROFIL)));
  assert.deepEqual(gardees.map(o => o.poste).sort(), ['Hôte d’accueil événementiel H/F', 'Vendeur en boutique - temps partiel']);
  // Sans classe URL native (comme dans Apps Script), le lien est nettoyé des paramètres de suivi.
  assert.ok(gardees.some(o => o.id === 'https://fr.indeed.com/rc/clk?jk=abc'));
});

test('Le remplacement de URL rejette les liens dangereux comme le vrai moteur', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.classer([
    { poste: 'Vendeur', lien: 'javascript:alert(1)' },
    { poste: 'Vendeur', lien: 'http://exemple.fr/offre' },
    { poste: 'Vendeur', lien: 'https://user:mdp@exemple.fr/offre' }
  ], ctx.PROFIL))), []);
});

test('Reconnaît la source par l’expéditeur', () => {
  assert.equal(ctx.sourceDe_('Indeed <alert@indeed.com>'), 'Indeed');
  assert.equal(ctx.sourceDe_('LinkedIn <jobalerts-noreply@linkedin.com>'), 'LinkedIn');
  assert.equal(ctx.sourceDe_('inconnu@exemple.fr'), 'Alerte e-mail');
});

test('Le mail est rempli sans accolade restante, avec ou sans entreprise, et choisit le bon CV', () => {
  const c = ctx.CONFIG;
  const avec = ctx.composerMail({ poste: 'Vendeur', entreprise: 'Boutique X', source: 'Indeed', secteur: 'Boutique' }, c);
  const sans = ctx.composerMail({ poste: 'Vendeur', entreprise: '', source: '', secteur: 'Boutique, Événementiel' }, c);
  for (const m of [avec, sans]) assert.doesNotMatch(m.objet + m.corps, /[{}]/);
  assert.match(avec.corps, /chez Boutique X, vu sur Indeed/);
  assert.match(sans.corps, /que vous avez publié sur votre site/);
  assert.match(sans.corps, /Phrase pour la vente en boutique/);
  assert.equal(ctx.nomCV_('Communication', c), 'CV_Communication.pdf');
  assert.equal(ctx.nomCV_('', c), 'CV.pdf');
});

test('N’accepte que des adresses e-mail valides', () => {
  assert.ok(ctx.emailValide_('recrutement@boutique.fr'));
  for (const e of ['', 'pas-une-adresse', 'a@b', 'x y@z.fr', '<a@b.fr>']) assert.ok(!ctx.emailValide_(e), e);
});

test('Un seul endroit peut envoyer un mail : le bouton, après confirmation et limite du jour', () => {
  const app = code.slice(code.indexOf('// JARVIS dans Google Sheets'));
  assert.equal(app.match(/\.sendEmail\(/g).length, 1);
  assert.doesNotMatch(app, /createDraft|MailApp\./);
  const bouton = app.slice(app.indexOf('function envoyerCochees'), app.indexOf('function apercuMail'));
  assert.match(bouton, /sendEmail/);
  assert.match(bouton, /ui\.ButtonSet\.YES_NO/);
  assert.match(bouton, /limiteParJour/);
  assert.match(bouton, /getProperty\('ARRET'\)/);
  const chercher = app.slice(app.indexOf('function chercher'), app.indexOf('function envoisDuJour_'));
  assert.doesNotMatch(chercher, /sendEmail|envoyerCochees/);
});

test('Lit les lieux au format HelloWork sans prendre le nom d’une école pour un lieu', () => {
  const html = `<table><tr><td><a href="https://emails.hellowork.com/clic/1">Chargé·e de Communication Digitale H/F</a></td></tr>
    <tr><td>IFAG Paris</td></tr><tr><td>Paris 11e - 75</td></tr>
    <tr><td><a href="https://emails.hellowork.com/clic/2">Chef de projet communication H/F</a></td></tr>
    <tr><td>Conforama France SA</td></tr><tr><td>Lognes - 77</td></tr></table>`;
  const [a, b] = JSON.parse(JSON.stringify(ctx.extraireOffres(html, 'HelloWork')));
  assert.equal(a.entreprise, 'IFAG Paris');
  assert.equal(a.lieu, 'Paris 11e - 75');
  assert.equal(a.departement, '75');
  assert.equal(b.departement, '77');
});
