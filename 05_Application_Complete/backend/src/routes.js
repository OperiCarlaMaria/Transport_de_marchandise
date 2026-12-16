'use strict';
const express = require('express');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const L = require('./logic');
const { makeAuth, rateLimiter, httpError } = require('./auth');

const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const checkPassword = p => { if (String(p || '').length < 8) throw httpError(400, 'Mot de passe : 8 caractères minimum.'); };
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const optNumber = (v, label) => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw httpError(400, label + ' invalide : nombre positif attendu.');
  return Math.round(n * 100) / 100;
};

module.exports = function buildRouter({ store, secret, uploadsDir }) {
  const router = express.Router();
  const { sign, auth, requireRole } = makeAuth(store, secret);

  const users = () => store.get('users');
  const missions = () => store.get('missions');
  const trips = () => store.get('trips');
  const documents = () => store.get('documents');
  const findMission = id => missions().find(m => m.id === id);
  const publicUser = u => { const { password_hash, ...safe } = u; return safe; };
  const sessionOf = u => ({ token: sign(u), user: { id: u.id, email: u.email, role: u.role, nom: u.nom, prenom: u.prenom } });

  // Journal d'activité (traçabilité des actions)
  const audit = () => store.get('audit');
  function log(req, label, target) {
    const u = req.user;
    audit().push({
      id: crypto.randomBytes(6).toString('hex'), at: new Date().toISOString(),
      userId: u.id, user: ((u.prenom || '') + ' ' + (u.nom || '')).trim() || u.email, role: u.role, label, target: target || ''
    });
    if (audit().length > 5000) audit().splice(0, audit().length - 5000);
    store.save('audit');
  }

  function mustMission(id) {
    const m = findMission(id);
    if (!m) throw httpError(404, 'Mission non trouvée');
    return m;
  }
  function mustOpen(m) {
    if (m.status === 'Clôturée') throw httpError(409, 'Mission clôturée : modification impossible.');
  }

  function savePhoto(dataUrl) {
    const m = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || '');
    if (!m) throw httpError(400, 'Photo invalide (formats acceptés : png, jpg, webp, gif).');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 2 * 1024 * 1024) throw httpError(413, 'Photo trop volumineuse (2 Mo maximum).');
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
    const name = Date.now() + '-' + crypto.randomBytes(12).toString('hex') + '.' + ext;
    fs.mkdirSync(uploadsDir, { recursive: true });
    fs.writeFileSync(path.join(uploadsDir, name), buf);
    return '/uploads/' + name;
  }

  // ---------- Santé ----------
  router.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

  // ---------- Authentification ----------
  router.post('/auth/login', rateLimiter({ windowMs: 60000, max: 20 }), (req, res) => {
    const email = str(req.body.email).toLowerCase();
    const password = String(req.body.password ?? '');
    if (!email || !password) throw httpError(400, 'Email et mot de passe requis');
    const user = users().find(u => u.email.toLowerCase() === email);
    const ok = user && user.actif !== false && bcrypt.compareSync(password, user.password_hash);
    if (!ok) throw httpError(401, 'Identifiants invalides');
    res.json(sessionOf(user));
  });

  router.get('/auth/me', auth, (req, res) => {
    const u = users().find(x => x.id === req.user.id);
    res.json({ user: publicUser(u) });
  });


  // Changer son propre mot de passe
  router.put('/auth/password', auth, rateLimiter({ windowMs: 60000, max: 20 }), (req, res) => {
    const u = users().find(x => x.id === req.user.id);
    if (!bcrypt.compareSync(String(req.body.current ?? ''), u.password_hash)) throw httpError(400, 'Mot de passe actuel incorrect.');
    checkPassword(req.body.password);
    u.password_hash = bcrypt.hashSync(String(req.body.password), 10);
    store.save('users');
    log(req, 'a modifié son mot de passe', u.id);
    res.json({ message: 'Mot de passe modifié.' });
  });

  router.post('/auth/register', auth, requireRole('AD'), (req, res) => {
    const email = str(req.body.email).toLowerCase();
    const password = String(req.body.password ?? '');
    const role = str(req.body.role) || 'EX';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw httpError(400, 'Email invalide');
    checkPassword(password);
    if (!L.ROLE_CODES.includes(role)) throw httpError(400, 'Rôle inconnu');
    if (users().some(u => u.email.toLowerCase() === email)) throw httpError(409, 'Email déjà utilisé');
    const user = {
      id: 'user-' + crypto.randomBytes(5).toString('hex'),
      email, password_hash: bcrypt.hashSync(password, 10),
      nom: str(req.body.nom, 60) || 'Utilisateur', prenom: str(req.body.prenom, 60) || '',
      role, actif: true, created_at: new Date().toISOString()
    };
    users().push(user);
    store.save('users');
    log(req, 'a créé le compte ' + email + ' (' + role + ')', user.id);
    res.status(201).json({ message: 'Compte créé', user: publicUser(user) });
  });

  // ---------- Utilisateurs & rôles ----------
  router.get('/roles', auth, (req, res) => res.json({ roles: L.ROLES }));
  router.get('/users', auth, requireRole('AD'), (req, res) => res.json({ users: users().map(publicUser) }));
  router.put('/users/:id/role', auth, requireRole('AD'), (req, res) => {
    const role = str(req.body.role);
    if (!L.ROLE_CODES.includes(role)) throw httpError(400, 'Rôle inconnu');
    const u = users().find(x => x.id === req.params.id);
    if (!u) throw httpError(404, 'Utilisateur non trouvé');
    if (u.id === req.user.id) throw httpError(400, 'Vous ne pouvez pas modifier votre propre rôle.');
    u.role = role;
    store.save('users');
    log(req, 'a attribué le rôle ' + role + ' à ' + u.email, u.id);
    res.json({ message: 'Rôle mis à jour', user: publicUser(u) });
  });
  router.put('/users/:id/active', auth, requireRole('AD'), (req, res) => {
    const u = users().find(x => x.id === req.params.id);
    if (!u) throw httpError(404, 'Utilisateur non trouvé');
    if (u.id === req.user.id) throw httpError(400, 'Vous ne pouvez pas désactiver votre propre compte.');
    u.actif = req.body.actif !== false;
    store.save('users');
    log(req, (u.actif ? 'a réactivé le compte ' : 'a désactivé le compte ') + u.email, u.id);
    res.json({ message: u.actif ? 'Compte activé' : 'Compte désactivé', user: publicUser(u) });
  });

  router.put('/users/:id/password', auth, requireRole('AD'), (req, res) => {
    const u = users().find(x => x.id === req.params.id);
    if (!u) throw httpError(404, 'Utilisateur non trouvé');
    checkPassword(req.body.password);
    u.password_hash = bcrypt.hashSync(String(req.body.password), 10);
    store.save('users');
    log(req, 'a réinitialisé le mot de passe de ' + u.email, u.id);
    res.json({ message: 'Mot de passe réinitialisé pour ' + u.email + '.' });
  });

  // ---------- Chargement initial du front ----------
  router.get('/load', auth, (req, res) => {
    res.json({
      me: req.user,
      missions: missions(),
      trips: trips(),
      documents: documents(),
      alerts: L.buildAlerts(missions()),
      roles: L.ROLES
    });
  });

  // ---------- Missions ----------
  router.get('/missions', auth, (req, res) => {
    const q = str(req.query.q).toLowerCase();
    const status = str(req.query.status);
    let list = missions();
    if (status) list = list.filter(m => m.status === status);
    if (req.query.bl !== undefined) list = list.filter(m => m.bl === (req.query.bl === 'true'));
    if (q) list = list.filter(m => [m.id, m.client, m.destination, m.reference].join(' ').toLowerCase().includes(q));
    res.json({ missions: list });
  });

  router.get('/missions/:id', auth, (req, res) => {
    const mission = mustMission(req.params.id);
    res.json({
      mission,
      trips: trips().filter(t => t.missionId === mission.id),
      documents: documents().filter(d => d.missionId === mission.id)
    });
  });

  router.post('/missions', auth, requireRole('EX'), (req, res) => {
    const b = req.body;
    const client = str(b.client), destination = str(b.destination), date = str(b.date, 10), unit = str(b.unit, 20);
    const qty = Number(b.qty);
    const nTrips = b.trips === undefined || b.trips === '' ? 1 : Number(b.trips);
    if (!client || !destination || !date || !unit || b.qty === undefined || b.qty === '') {
      throw httpError(400, 'Champs requis manquants : client, destination, date, quantité, unité.');
    }
    if (!isDate(date)) throw httpError(400, 'Date invalide (format AAAA-MM-JJ).');
    if (!Number.isFinite(qty) || qty <= 0) throw httpError(400, 'Quantité invalide : nombre strictement positif attendu.');
    if (!L.UNITS.includes(unit)) throw httpError(400, 'Unité inconnue (' + L.UNITS.join(', ') + ').');
    if (!Number.isInteger(nTrips) || nTrips < 1 || nTrips > 50) throw httpError(400, 'Nombre de voyages invalide (1 à 50).');

    const id = L.nextId(missions(), 'MIS-');
    const mission = {
      id, client, destination, date, qty, unit, trips: nTrips,
      status: 'À planifier', bl: false, delivered: 0,
      responsible: str(b.responsible, 100), reference: str(b.reference, 100), notes: str(b.notes, 2000),
      accountingApproved: false, dateCloture: null, updates: [],
      createdBy: req.user.id, createdAt: new Date().toISOString()
    };
    missions().unshift(mission);

    const planned = Number((qty / nTrips).toFixed(2));
    const created = [];
    for (let i = 0; i < nTrips; i++) {
      const trip = {
        id: L.nextId(trips(), 'TR-'), missionId: id, driver: 'À affecter', truck: 'À affecter',
        planned, loaded: 0, delivered: 0, status: 'À planifier', ecartValide: false, note: ''
      };
      trips().push(trip);
      created.push(trip);
    }
    store.save('missions');
    store.save('trips');
    log(req, 'a créé la mission ' + id + ' (' + client + ', ' + nTrips + ' voyage(s))', id);
    res.status(201).json({ message: 'Mission ' + id + ' enregistrée.', missionId: id, mission, trips: created });
  });

  function doClose(mission, req) {
    const blocker = L.closeBlocker(mission, trips().filter(t => t.missionId === mission.id));
    if (blocker) throw httpError(400, blocker);
    mission.status = 'Clôturée';
    mission.dateCloture = new Date().toISOString().slice(0, 10);
    store.save('missions');
    log(req, 'a clôturé la mission ' + mission.id, mission.id);
  }

  router.put('/missions/:id', auth, requireRole('EX'), (req, res) => {
    const m = mustMission(req.params.id);
    mustOpen(m);
    const b = req.body;
    if (b.status !== undefined) {
      const status = str(b.status);
      if (!L.MISSION_STATUSES.includes(status)) throw httpError(400, 'Statut non reconnu.');
      if (status === 'Clôturée') { // mêmes droits et contrôles que la clôture normale
        if (!L.CLOSE_ROLES.includes(req.user.role)) throw httpError(403, 'La clôture est réservée au Manager Solutions Logistiques.');
        doClose(m, req);
      } else m.status = status;
    }
    if (b.responsible !== undefined) m.responsible = str(b.responsible, 100);
    if (b.notes !== undefined) m.notes = str(b.notes, 2000);
    store.save('missions');
    log(req, 'a modifié la mission ' + m.id, m.id);
    res.json({ message: 'Mission mise à jour.', mission: m });
  });

  router.put('/missions/:id/accounting-opinion', auth, requireRole('CF'), (req, res) => {
    const m = mustMission(req.params.id);
    mustOpen(m);
    m.accountingApproved = true;
    m.accountingBy = req.user.id;
    m.accountingAt = new Date().toISOString();
    store.save('missions');
    log(req, 'a donné son avis comptable sur la mission ' + m.id, m.id);
    res.json({ message: 'Avis comptable enregistré.', mission: m });
  });

  router.put('/missions/:id/close', auth, requireRole(...L.CLOSE_ROLES), (req, res) => {
    const m = mustMission(req.params.id);
    doClose(m, req);
    res.json({ message: 'Mission clôturée.', mission: m });
  });

  // Saisie terrain (statut, heure, quantité, photo) — aussi utilisée pour la synchronisation hors connexion
  router.post('/missions/:id/updates', auth, requireRole('EX'), (req, res) => {
    const m = mustMission(req.params.id);
    mustOpen(m);
    const b = req.body;
    const status = str(b.status);
    if (!L.TRIP_STATUSES.includes(status)) throw httpError(400, 'Statut de voyage non reconnu.');
    const time = str(b.time, 40);
    if (!time || Number.isNaN(Date.parse(time))) throw httpError(400, 'Date et heure du constat invalides.');
    const qty = optNumber(b.qty, 'Quantité');
    if (qty === undefined) throw httpError(400, 'Quantité constatée requise.');
    const photo = b.photo ? savePhoto(b.photo) : '';
    const update = { status, time, qty, note: str(b.note, 2000), photo, offline: b.offline === true, receivedAt: new Date().toISOString(), by: req.user.id };
    m.updates = m.updates || [];
    m.updates.push(update);
    m.delivered = qty;
    m.status = L.missionStatusAfterUpdate(status);
    store.save('missions');
    log(req, 'a saisi une mise à jour (' + status + ') sur la mission ' + m.id + (update.offline ? ' [hors connexion]' : ''), m.id);
    res.status(201).json({ message: 'Mise à jour enregistrée.', mission: m, update });
  });

  // ---------- Voyages ----------
  router.get('/trips', auth, (req, res) => {
    let list = trips();
    if (req.query.missionId) list = list.filter(t => t.missionId === req.query.missionId);
    if (req.query.status) list = list.filter(t => t.status === req.query.status);
    res.json({ trips: list });
  });

  router.get('/trips/:id', auth, (req, res) => {
    const trip = trips().find(t => t.id === req.params.id);
    if (!trip) throw httpError(404, 'Voyage non trouvé');
    res.json({ trip, mission: findMission(trip.missionId) || null });
  });

  router.put('/trips/:id', auth, requireRole('EX'), (req, res) => {
    const trip = trips().find(t => t.id === req.params.id);
    if (!trip) throw httpError(404, 'Voyage non trouvé');
    const m = mustMission(trip.missionId);
    mustOpen(m);
    const b = req.body;
    if (b.status !== undefined && b.status !== '') {
      if (!L.TRIP_STATUSES.includes(str(b.status))) throw httpError(400, 'Statut de voyage non reconnu.');
      trip.status = str(b.status);
    }
    const loaded = optNumber(b.loaded, 'Quantité chargée');
    const delivered = optNumber(b.delivered, 'Quantité livrée');
    if (loaded !== undefined) trip.loaded = loaded;
    if (delivered !== undefined) trip.delivered = delivered;
    if (b.note !== undefined) trip.note = str(b.note, 2000);
    if (b.driver !== undefined) trip.driver = str(b.driver, 80) || trip.driver;
    if (b.truck !== undefined) trip.truck = str(b.truck, 40) || trip.truck;

    trip.ecartValide = false; // toute modification rouvre la validation de l'écart
    delete trip.validatedBy; delete trip.validatedAt; delete trip.validationComment;
    delete trip.refused; delete trip.refusedBy; delete trip.refusalComment;
    trip.updatedBy = req.user.id; // sert à séparer la saisie de la validation
    const gap = L.hasGap(trip);
    if (gap) trip.status = 'À vérifier';

    m.delivered = L.sumDelivered(trips().filter(t => t.missionId === m.id));
    m.status = L.missionStatusAfterTrip(trip);
    m.updates = m.updates || [];
    m.updates.push({ status: trip.status, time: new Date().toISOString(), qty: trip.delivered || 0, note: trip.note || 'Mise à jour du voyage ' + trip.id, photo: '', by: req.user.id });
    store.save('trips');
    store.save('missions');
    log(req, 'a mis à jour le voyage ' + trip.id + ' (mission ' + m.id + ')' + (gap ? ' : écart constaté' : ''), trip.id);
    res.json({ message: gap ? 'Mise à jour enregistrée. Un écart doit être validé.' : 'Voyage mis à jour.', hasGap: gap, trip, mission: m });
  });

  // Validation d'un écart : Manager Solutions Logistiques uniquement, décision tracée.
  // Celui qui a saisi l'écart ne peut pas le valider lui-même.
  function mustGapTrip(req) {
    const trip = trips().find(t => t.id === req.params.id);
    if (!trip) throw httpError(404, 'Voyage non trouvé');
    mustOpen(mustMission(trip.missionId));
    if (!L.hasGap(trip)) throw httpError(400, 'Aucun écart à traiter sur ce voyage.');
    if (trip.updatedBy && trip.updatedBy === req.user.id) throw httpError(403, 'Séparation des tâches : vous ne pouvez pas valider un écart que vous avez saisi.');
    return trip;
  }

  router.put('/trips/:id/validate', auth, requireRole('MS'), (req, res) => {
    const trip = mustGapTrip(req);
    trip.ecartValide = true;
    delete trip.refused; delete trip.refusedBy; delete trip.refusalComment;
    trip.validationComment = str(req.body.comment, 1000);
    trip.validatedBy = req.user.id;
    trip.validatedAt = new Date().toISOString();
    store.save('trips');
    log(req, 'a validé l’écart du voyage ' + trip.id + (trip.validationComment ? ' : ' + trip.validationComment : ''), trip.id);
    res.json({ message: 'Écart validé pour ' + trip.id + '.', trip });
  });

  // Refus d'un écart : une justification est obligatoire, la correction est demandée à l'Exploitation
  router.put('/trips/:id/reject', auth, requireRole('MS'), (req, res) => {
    const trip = mustGapTrip(req);
    const comment = str(req.body.comment, 1000);
    if (!comment) throw httpError(400, 'Une justification est obligatoire pour refuser un écart.');
    const m = mustMission(trip.missionId);
    trip.ecartValide = false;
    trip.refused = true;
    trip.refusedBy = req.user.id;
    trip.refusalComment = comment;
    m.status = 'À vérifier';
    m.updates = m.updates || [];
    m.updates.push({ status: 'À vérifier', time: new Date().toISOString(), qty: trip.delivered || 0, note: 'Écart refusé sur ' + trip.id + ' : ' + comment, photo: '', by: req.user.id });
    store.save('trips');
    store.save('missions');
    log(req, 'a refusé l’écart du voyage ' + trip.id + ' : ' + comment, trip.id);
    res.json({ message: 'Écart refusé pour ' + trip.id + ' : correction demandée à l’Exploitation.', trip });
  });

  // ---------- Documents ----------
  router.get('/documents', auth, (req, res) => res.json({ documents: documents() }));
  router.get('/documents/mission/:missionId', auth, (req, res) => {
    res.json({ documents: documents().filter(d => d.missionId === req.params.missionId) });
  });

  router.post('/documents', auth, requireRole('EX'), (req, res) => {
    const m = mustMission(str(req.body.missionId));
    mustOpen(m);
    const type = str(req.body.type || req.body.typeDocument || 'BL', 30);
    const existing = documents().find(d => d.missionId === m.id && d.type === type);
    if (existing) return res.json({ message: 'Document déjà enregistré.', document: existing, mission: m });
    const doc = {
      id: L.nextId(documents(), 'DOC-'), missionId: m.id, type,
      fileName: str(req.body.fileName || req.body.nomFichier, 120) || (type + '_' + m.id + '.pdf'),
      receivedAt: str(req.body.receivedAt, 10) || new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(), by: req.user.id
    };
    documents().push(doc);
    if (type === 'BL') m.bl = true;
    store.save('documents');
    store.save('missions');
    log(req, 'a déclaré le document ' + type + ' reçu pour la mission ' + m.id, m.id);
    res.status(201).json({ message: type === 'BL' ? 'Bon de livraison déclaré reçu.' : 'Document enregistré.', document: doc, mission: m });
  });

  // ---------- Journal d'activité ----------
  // AD, MS et DG voient tout ; Exploitation et Comptabilité voient seulement leurs propres actions.
  router.get('/audit', auth, (req, res) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 200, 1), 500);
    const all = ['AD', 'MS', 'DG'].includes(req.user.role);
    const list = audit().filter(e => all || e.userId === req.user.id).slice(-limit).reverse();
    res.json({ audit: list, scope: all ? 'all' : 'own' });
  });

  // ---------- Alertes (calculées) ----------
  router.get('/alerts', auth, (req, res) => res.json({ alerts: L.buildAlerts(missions()) }));

  return router;
};
