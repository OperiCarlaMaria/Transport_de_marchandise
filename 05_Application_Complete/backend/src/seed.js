'use strict';
const bcrypt = require('bcrypt');

// Données de démonstration de la maquette V1 (chargées une seule fois, au premier démarrage)
const now = () => new Date().toISOString();

function demoMissions() {
  const base = { responsible: 'Équipe opérations', accountingApproved: false, dateCloture: null, updates: [], createdBy: 'seed', createdAt: now() };
  return [
    { ...base, id: 'MIS-001', client: 'Société Ivoire Céréales', destination: 'Abidjan → Bouaké', date: '2026-10-29', qty: 45, unit: 'tonnes', trips: 2, status: 'En cours', bl: true, delivered: 28, reference: 'CMD-2026-104', notes: 'Livraison en deux voyages.' },
    { ...base, id: 'MIS-002', client: 'Agro Distribution CI', destination: 'Abidjan → San-Pédro', date: '2026-10-28', qty: 24, unit: 'palettes', trips: 1, status: 'À vérifier', bl: false, delivered: 22, reference: 'CMD-2026-108', notes: 'Écart de quantité à faire valider.' },
    { ...base, id: 'MIS-003', client: 'Matériaux du Centre', destination: 'Abidjan → Yamoussoukro', date: '2026-10-30', qty: 60, unit: 'tonnes', trips: 3, status: 'En cours', bl: false, delivered: 20, reference: 'CMD-2026-112', notes: 'Bon de livraison à ajouter avant clôture.' },
    { ...base, id: 'MIS-004', client: 'Distribution Horizon', destination: 'Abidjan → Daloa', date: '2026-10-27', qty: 18, unit: 'palettes', trips: 1, status: 'À vérifier', bl: false, delivered: 18, reference: 'CMD-2026-096', notes: 'Bon de livraison manquant.' }
  ];
}

function demoTrips() {
  const t = (id, missionId, driver, truck, planned, loaded, delivered, status) =>
    ({ id, missionId, driver, truck, planned, loaded, delivered, status, ecartValide: false, note: '' });
  return [
    t('TR-001', 'MIS-001', 'Kouassi A.', 'TR-08', 22.5, 22.5, 20, 'À vérifier'),
    t('TR-002', 'MIS-001', 'Yao K.', 'TR-12', 22.5, 22.5, 8, 'En route'),
    t('TR-003', 'MIS-002', 'Koné M.', 'TR-04', 24, 24, 22, 'À vérifier'),
    t('TR-004', 'MIS-003', 'Traoré S.', 'TR-15', 20, 20, 20, 'Livré'),
    t('TR-005', 'MIS-003', 'Diabaté F.', 'TR-18', 20, 0, 0, 'À planifier'),
    t('TR-006', 'MIS-004', 'Bamba I.', 'TR-21', 18, 18, 18, 'Livré')
  ];
}

// Comptes initiaux, un par rôle
const DEMO_ACCOUNTS = [
  { email: 'admin@forus.ci', password: 'admin123', role: 'AD', prenom: 'Système', nom: 'Administrateur' },
  { email: 'exploitation@forus.ci', password: 'forus2026', role: 'EX', prenom: 'Équipe', nom: 'Exploitation' },
  { email: 'manager@forus.ci', password: 'forus2026', role: 'MS', prenom: 'Manager', nom: 'Solutions Logistiques' },
  { email: 'comptabilite@forus.ci', password: 'forus2026', role: 'CF', prenom: 'Service', nom: 'Comptabilité' },
  { email: 'direction@forus.ci', password: 'forus2026', role: 'DG', prenom: 'Direction', nom: 'Générale' }
];

function seedAll(store) {
  // Données métier : seulement au tout premier démarrage
  if (!store.exists('missions')) {
    store.replace('missions', demoMissions());
    store.replace('trips', demoTrips());
    store.replace('documents', [{ id: 'DOC-001', missionId: 'MIS-001', type: 'BL', fileName: 'BL_MIS-001.pdf', receivedAt: '2026-10-29', createdAt: now() }]);
  }
  if (!store.exists('trips')) store.replace('trips', []);
  if (!store.exists('documents')) store.replace('documents', []);

  // Comptes : un compte par rôle au tout premier démarrage (mots de passe à changer ensuite).
  // Si tous les comptes administrateur disparaissent, le compte admin est recréé.
  const firstRun = !store.exists('users');
  const users = store.get('users');
  const wanted = firstRun ? DEMO_ACCOUNTS : (users.some(u => u.role === 'AD') ? [] : DEMO_ACCOUNTS.filter(a => a.role === 'AD'));
  wanted.forEach(a => {
    if (users.some(u => u.email === a.email)) return;
    users.push({
      id: a.role === 'AD' ? 'admin-001' : 'user-' + a.role.toLowerCase(),
      email: a.email,
      password_hash: bcrypt.hashSync(a.password, 10),
      nom: a.nom, prenom: a.prenom, role: a.role, actif: true, created_at: now()
    });
  });
  if (wanted.length || firstRun) store.save('users');
}

module.exports = { seedAll, DEMO_ACCOUNTS };
