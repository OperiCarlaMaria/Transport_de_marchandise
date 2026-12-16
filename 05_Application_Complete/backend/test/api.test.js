'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../index');

let server, base, tmp;
const tokens = {};

async function call(method, url, token, body) {
  const r = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  let data = {};
  try { data = await r.json(); } catch (e) { /* pas de JSON */ }
  return { status: r.status, data };
}
const as = (role, method, url, body) => call(method, url, tokens[role], body);

before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'forus-'));
  const app = createApp({ dataDir: path.join(tmp, 'db'), uploadsDir: path.join(tmp, 'up'), secret: 'test-secret' });
  await new Promise(r => { server = app.listen(0, r); });
  base = 'http://127.0.0.1:' + server.address().port;
  const accounts = { AD: ['admin@forus.ci', 'admin123'], EX: ['exploitation@forus.ci', 'forus2026'], MS: ['manager@forus.ci', 'forus2026'], CF: ['comptabilite@forus.ci', 'forus2026'], DG: ['direction@forus.ci', 'forus2026'] };
  for (const [role, [email, password]] of Object.entries(accounts)) {
    const r = await call('POST', '/api/auth/login', null, { email, password });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.role, role);
    tokens[role] = r.data.token;
  }
});
after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test('page d’accueil et santé', async () => {
  const html = await fetch(base + '/').then(r => r.text());
  assert.match(html, /FORUS/);
  assert.equal((await call('GET', '/api/health')).status, 200);
});

test('authentification', async () => {
  assert.equal((await call('GET', '/api/missions')).status, 401);
  assert.equal((await call('POST', '/api/auth/login', null, { email: 'admin@forus.ci', password: 'mauvais' })).status, 401);
  const ok = await call('POST', '/api/auth/login', null, { email: 'admin@forus.ci', password: 'admin123' });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.user.role, 'AD');
  assert.equal((await call('POST', '/api/auth/demo-login', null, { role: 'EX' })).status, 404); // plus de connexion sans mot de passe
  const users = await as('AD', 'GET', '/api/users');
  assert.equal(users.status, 200);
  assert.ok(!JSON.stringify(users.data).includes('password_hash'));
  assert.equal((await as('EX', 'GET', '/api/users')).status, 403);
});

test('chargement initial (données V1)', async () => {
  const r = await as('EX', 'GET', '/api/load');
  assert.equal(r.status, 200);
  assert.equal(r.data.missions.length, 4);
  assert.equal(r.data.trips.length, 6);
});

let newId;
test('création de mission : validations et droits', async () => {
  const bad = await as('EX', 'POST', '/api/missions', { client: 'X', destination: 'Y', date: '2026-12-20', qty: -3, unit: 'tonnes' });
  assert.equal(bad.status, 400);
  assert.equal((await as('EX', 'POST', '/api/missions', { client: 'X' })).status, 400);
  assert.equal((await as('DG', 'POST', '/api/missions', { client: 'X', destination: 'Y', date: '2026-12-20', qty: 10, unit: 'tonnes' })).status, 403);
  const ok = await as('EX', 'POST', '/api/missions', { client: 'Test SARL', destination: 'Abidjan → Korhogo', date: '2026-12-20', qty: 100, unit: 'tonnes', trips: 4 });
  assert.equal(ok.status, 201);
  newId = ok.data.missionId;
  assert.equal(newId, 'MIS-005');
  assert.equal(ok.data.trips.length, 4);
  assert.equal(ok.data.trips[0].planned, 25);
  assert.equal(ok.data.trips[0].id, 'TR-007');
  const list = await as('EX', 'GET', '/api/missions');
  assert.equal(list.data.missions[0].id, newId); // la plus récente en premier
});

test('cycle complet : écart, validation, BL, avis comptable, clôture', async () => {
  const m = (await as('EX', 'GET', '/api/missions/' + newId)).data;
  const [t1, t2, t3, t4] = m.trips;

  // livraisons conformes sur 3 voyages, écart sur le 4e
  for (const t of [t1, t2, t3]) {
    const r = await as('EX', 'PUT', '/api/trips/' + t.id, { status: 'Livré', loaded: 25, delivered: 25 });
    assert.equal(r.status, 200);
    assert.equal(r.data.hasGap, false);
  }
  const gap = await as('EX', 'PUT', '/api/trips/' + t4.id, { status: 'Livré', loaded: 25, delivered: 23.5 });
  assert.equal(gap.data.hasGap, true);
  assert.equal(gap.data.trip.status, 'À vérifier');
  assert.equal(gap.data.mission.status, 'À vérifier');
  assert.equal(gap.data.mission.delivered, 98.5);

  // clôture refusée : BL, écart, avis
  let c = await as('MS', 'PUT', `/api/missions/${newId}/close`);
  assert.equal(c.status, 400);
  assert.match(c.data.message, /bon de livraison/);

  assert.equal((await as('CF', 'POST', '/api/documents', { missionId: newId })).status, 403);
  const bl = await as('EX', 'POST', '/api/documents', { missionId: newId });
  assert.equal(bl.status, 201);
  assert.equal(bl.data.mission.bl, true);

  c = await as('MS', 'PUT', `/api/missions/${newId}/close`);
  assert.match(c.data.message, /1 écart/);

  // seul le Manager Solutions Logistiques valide
  assert.equal((await as('EX', 'PUT', `/api/trips/${t4.id}/validate`)).status, 403);
  assert.equal((await as('MS', 'PUT', `/api/trips/${t1.id}/validate`)).status, 400); // pas d'écart
  const v = await as('MS', 'PUT', `/api/trips/${t4.id}/validate`);
  assert.equal(v.status, 200);
  assert.equal(v.data.trip.ecartValide, true);
  assert.ok(v.data.trip.validatedBy && v.data.trip.validatedAt);

  c = await as('MS', 'PUT', `/api/missions/${newId}/close`);
  assert.match(c.data.message, /avis de la comptabilité/);

  // contournement par changement de statut : même droit réservé
  const bypass = await as('EX', 'PUT', '/api/missions/' + newId, { status: 'Clôturée' });
  assert.equal(bypass.status, 403);

  assert.equal((await as('EX', 'PUT', `/api/missions/${newId}/accounting-opinion`)).status, 403);
  assert.equal((await as('CF', 'PUT', `/api/missions/${newId}/accounting-opinion`)).status, 200);

  for (const role of ['EX', 'CF', 'DG']) assert.equal((await as(role, 'PUT', `/api/missions/${newId}/close`)).status, 403, role + ' ne clôture pas');
  c = await as('MS', 'PUT', `/api/missions/${newId}/close`);
  assert.equal(c.status, 200);
  assert.equal(c.data.mission.status, 'Clôturée');
  assert.ok(c.data.mission.dateCloture);

  // mission clôturée : plus de modification
  assert.equal((await as('EX', 'PUT', '/api/trips/' + t1.id, { delivered: 1 })).status, 409);
  assert.equal((await as('EX', 'POST', `/api/missions/${newId}/updates`, { status: 'En route', time: '2026-12-15T10:00', qty: 1 })).status, 409);
});

test('modifier un voyage rouvre la validation de l’écart', async () => {
  const t = (await as('EX', 'GET', '/api/trips/TR-003')).data.trip; // MIS-002, écart de 2
  assert.equal((await as('MS', 'PUT', '/api/trips/TR-003/validate')).status, 200);
  const r = await as('EX', 'PUT', '/api/trips/TR-003', { delivered: 21 });
  assert.equal(r.data.trip.ecartValide, false);
  assert.equal(t.planned, 24);
});

test('saisie terrain avec photo (hors connexion)', async () => {
  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  assert.equal((await as('EX', 'POST', '/api/missions/MIS-003/updates', { status: 'Inconnu', time: '2026-12-15T10:00', qty: 5 })).status, 400);
  assert.equal((await as('EX', 'POST', '/api/missions/MIS-003/updates', { status: 'En route', time: '2026-12-15T10:00', qty: 5, photo: 'data:text/html;base64,AAAA' })).status, 400);
  const r = await as('EX', 'POST', '/api/missions/MIS-003/updates', { status: 'En route', time: '2026-12-15T10:00', qty: 30, note: 'Reçu hors ligne', photo: png, offline: true });
  assert.equal(r.status, 201);
  assert.match(r.data.update.photo, /^\/uploads\/.+\.png$/);
  assert.equal(r.data.mission.status, 'En cours');
  assert.equal(r.data.mission.delivered, 30);
  const img = await fetch(base + r.data.update.photo);
  assert.equal(img.status, 200);
  assert.equal((await as('DG', 'POST', '/api/missions/MIS-003/updates', { status: 'En route', time: '2026-12-15T10:00', qty: 1 })).status, 403);
});

test('administration des comptes', async () => {
  const created = await as('AD', 'POST', '/api/auth/register', { email: 'nouveau@forus.ci', password: 'secret123', role: 'EX', nom: 'Nouveau', prenom: 'Agent' });
  assert.equal(created.status, 201);
  assert.equal((await as('AD', 'POST', '/api/auth/register', { email: 'nouveau@forus.ci', password: 'secret123' })).status, 409);
  const id = created.data.user.id;
  assert.equal((await as('AD', 'PUT', `/api/users/${id}/role`, { role: 'XX' })).status, 400);
  assert.equal((await as('AD', 'PUT', `/api/users/${id}/role`, { role: 'MS' })).status, 200);
  // désactivation : le compte ne peut plus se connecter
  await as('AD', 'PUT', `/api/users/${id}/active`, { actif: false });
  assert.equal((await call('POST', '/api/auth/login', null, { email: 'nouveau@forus.ci', password: 'secret123' })).status, 401);
});

test('mots de passe', async () => {
  // changement par l'utilisateur
  assert.equal((await as('DG', 'PUT', '/api/auth/password', { current: 'faux', password: 'nouveaumdp1' })).status, 400);
  assert.equal((await as('DG', 'PUT', '/api/auth/password', { current: 'forus2026', password: 'court' })).status, 400);
  assert.equal((await as('DG', 'PUT', '/api/auth/password', { current: 'forus2026', password: 'nouveaumdp1' })).status, 200);
  assert.equal((await call('POST', '/api/auth/login', null, { email: 'direction@forus.ci', password: 'forus2026' })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', null, { email: 'direction@forus.ci', password: 'nouveaumdp1' })).status, 200);
  // réinitialisation par l'administrateur
  const list = (await as('AD', 'GET', '/api/users')).data.users;
  const cf = list.find(u => u.role === 'CF');
  assert.equal((await as('EX', 'PUT', `/api/users/${cf.id}/password`, { password: 'reinitialise1' })).status, 403);
  assert.equal((await as('AD', 'PUT', `/api/users/${cf.id}/password`, { password: 'reinitialise1' })).status, 200);
  assert.equal((await call('POST', '/api/auth/login', null, { email: cf.email, password: 'reinitialise1' })).status, 200);
});

test('routes inconnues et JSON invalide', async () => {
  assert.equal((await as('EX', 'GET', '/api/nimporte')).status, 404);
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{pas du json' });
  assert.equal(r.status, 400);
  assert.equal((await fetch(base + '/api-docs/')).status, 200);
});

test('rôles : strict nécessaire (document de répartition)', async () => {
  const mission = { client: 'X', destination: 'Y', date: '2026-12-20', qty: 10, unit: 'tonnes' };
  for (const role of ['AD', 'MS', 'CF', 'DG']) assert.equal((await as(role, 'POST', '/api/missions', mission)).status, 403, role + ' ne crée pas de mission');
  for (const role of ['AD', 'MS', 'CF', 'DG']) {
    assert.equal((await as(role, 'PUT', '/api/trips/TR-001', { delivered: 1 })).status, 403, role + ' ne modifie pas un voyage');
    assert.equal((await as(role, 'POST', '/api/documents', { missionId: 'MIS-002' })).status, 403, role + ' n’ajoute pas de document');
    assert.equal((await as(role, 'PUT', '/api/missions/MIS-002', { notes: 'x' })).status, 403, role + ' ne modifie pas une mission');
  }
  for (const role of ['AD', 'EX', 'MS', 'CF', 'DG']) assert.equal((await as(role, 'GET', '/api/missions')).status, 200, role + ' consulte');
  for (const role of ['AD', 'EX', 'MS', 'DG']) assert.equal((await as(role, 'PUT', '/api/missions/MIS-002/accounting-opinion')).status, 403, role + ' ne donne pas d’avis comptable');
  for (const role of ['AD', 'EX', 'CF', 'DG']) assert.equal((await as(role, 'PUT', '/api/trips/TR-001/validate')).status, 403, role + ' ne valide pas');
  assert.equal((await as('MS', 'GET', '/api/users')).status, 403);
});

test('refus d’un écart avec justification, puis correction', async () => {
  const created = await as('EX', 'POST', '/api/missions', { client: 'Refus SA', destination: 'A → B', date: '2026-12-21', qty: 10, unit: 'tonnes', trips: 1 });
  const t = created.data.trips[0];
  await as('EX', 'PUT', '/api/trips/' + t.id, { status: 'Livré', loaded: 10, delivered: 8 });
  assert.equal((await as('MS', 'PUT', `/api/trips/${t.id}/reject`, {})).status, 400); // justification obligatoire
  assert.equal((await as('EX', 'PUT', `/api/trips/${t.id}/reject`, { comment: 'non' })).status, 403);
  const r = await as('MS', 'PUT', `/api/trips/${t.id}/reject`, { comment: 'Quantité livrée à justifier' });
  assert.equal(r.status, 200);
  assert.equal(r.data.trip.refused, true);
  const v = await as('MS', 'PUT', `/api/trips/${t.id}/validate`, { comment: 'Pertes acceptées' });
  assert.equal(v.data.trip.ecartValide, true);
  assert.equal(v.data.trip.validationComment, 'Pertes acceptées');
  assert.equal(v.data.trip.refused, undefined);
  const again = await as('EX', 'PUT', '/api/trips/' + t.id, { delivered: 9 }); // une nouvelle saisie rouvre tout
  assert.equal(again.data.trip.ecartValide, false);
});

test('séparation des tâches : on ne valide pas ce qu’on a saisi', async () => {
  const list = (await as('AD', 'GET', '/api/users')).data.users;
  const ex = list.find(u => u.role === 'EX');
  const created = await as('EX', 'POST', '/api/missions', { client: 'Sep SA', destination: 'A → B', date: '2026-12-21', qty: 10, unit: 'tonnes', trips: 1 });
  const tid = created.data.trips[0].id;
  await as('EX', 'PUT', '/api/trips/' + tid, { status: 'Livré', loaded: 10, delivered: 7 });
  assert.equal((await as('AD', 'PUT', `/api/users/${ex.id}/role`, { role: 'MS' })).status, 200); // le compte devient Manager
  const v = await as('EX', 'PUT', `/api/trips/${tid}/validate`);
  assert.equal(v.status, 403);
  assert.match(v.data.message, /Séparation des tâches/);
  await as('AD', 'PUT', `/api/users/${ex.id}/role`, { role: 'EX' });
});

test('journal d’activité : portée selon le rôle', async () => {
  const all = await as('AD', 'GET', '/api/audit');
  assert.equal(all.status, 200);
  assert.equal(all.data.scope, 'all');
  assert.ok(all.data.audit.some(e => /a créé la mission/.test(e.label)));
  const cf = await as('CF', 'GET', '/api/audit');
  assert.equal(cf.data.scope, 'own');
  assert.ok(cf.data.audit.every(e => e.role === 'CF'));
  assert.equal((await as('DG', 'GET', '/api/audit')).data.scope, 'all');
  assert.equal((await call('GET', '/api/audit')).status, 401);
});
