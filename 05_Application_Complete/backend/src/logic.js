'use strict';
// Règles métier de FORUS (reprises de la maquette V1, appliquées côté serveur).

const EPS = 0.001;

const ROLES = [
  { code: 'AD', libelle: 'Administrateur technique' },
  { code: 'EX', libelle: 'Exploitation' },
  { code: 'MS', libelle: 'Manager Solutions Logistiques' },
  { code: 'CF', libelle: 'Comptabilité & Finance' },
  { code: 'DG', libelle: 'Direction générale' }
];
const ROLE_CODES = ROLES.map(r => r.code);
// Libellés utilisés par le sélecteur de rôle du front
const ROLE_LABELS = {
  'Exploitation': 'EX',
  'Manager Solutions Logistiques': 'MS',
  'Comptabilité': 'CF',
  'Administrateur technique': 'AD',
  'Direction générale': 'DG'
};

// Qui peut clôturer une mission (document « Répartition des rôles » : Manager ✓, Exploitation « selon autorisation »)
const CLOSE_ROLES = ['MS'];

const MISSION_STATUSES = ['À planifier', 'En cours', 'À vérifier', 'Clôturée'];
const TRIP_STATUSES = ['À planifier', 'Chargement en cours', 'En route', 'Livré', 'Incident / à vérifier'];
const UNITS = ['tonnes', 'palettes', 'colis', 'unités', 'autre'];

const gapOf = t => Number(t.planned) - Number(t.delivered || 0);
const hasGap = t => Math.abs(gapOf(t)) > EPS;

function sumDelivered(trips) {
  return Math.round(trips.reduce((a, t) => a + Number(t.delivered || 0), 0) * 100) / 100;
}

// Statut de mission après la mise à jour d'un voyage
function missionStatusAfterTrip(trip) {
  if (hasGap(trip)) return 'À vérifier';
  if (trip.status === 'À planifier') return 'À planifier';
  return 'En cours';
}

// Statut de mission après une saisie terrain (mise à jour au niveau mission)
function missionStatusAfterUpdate(tripStatus) {
  if (tripStatus === 'Incident / à vérifier' || tripStatus === 'Livré') return 'À vérifier';
  if (tripStatus === 'À planifier') return 'À planifier';
  return 'En cours';
}

// Retourne un message d'erreur si la clôture est impossible, sinon null
function closeBlocker(mission, trips) {
  if (mission.status === 'Clôturée') return 'Mission déjà clôturée.';
  if (!mission.bl) return 'Clôture impossible : le bon de livraison est obligatoire.';
  const gaps = trips.filter(t => hasGap(t) && !t.ecartValide);
  if (gaps.length) return 'Clôture impossible : ' + gaps.length + ' écart(s) de voyage non validé(s).';
  if (!mission.accountingApproved) return 'Clôture impossible : avis de la comptabilité absent.';
  return null;
}

function buildAlerts(missions) {
  const alerts = [];
  missions.forEach(m => {
    if (m.status === 'Clôturée') return;
    if (!m.bl) alerts.push({ type: 'bl_manquant', missionId: m.id, title: 'Bon de livraison manquant · ' + m.id, desc: m.client + ' · requis avant clôture' });
    if (m.status === 'À vérifier') alerts.push({ type: 'a_verifier', missionId: m.id, title: 'Mission à vérifier · ' + m.id, desc: 'Contrôler les quantités et transmettre l’écart au responsable.' });
  });
  return alerts;
}

function nextId(list, prefix, width = 3) {
  const nums = list.filter(x => x.id && x.id.startsWith(prefix)).map(x => parseInt(x.id.slice(prefix.length), 10) || 0);
  return prefix + String(Math.max(0, ...nums) + 1).padStart(width, '0');
}

module.exports = {
  EPS, CLOSE_ROLES, ROLES, ROLE_CODES, ROLE_LABELS, MISSION_STATUSES, TRIP_STATUSES, UNITS,
  gapOf, hasGap, sumDelivered, missionStatusAfterTrip, missionStatusAfterUpdate,
  closeBlocker, buildAlerts, nextId
};
