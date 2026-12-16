'use strict';
const jwt = require('jsonwebtoken');

function httpError(status, message) {
  const e = new Error(message);
  e.status = status;
  e.expose = true;
  return e;
}

function makeAuth(store, secret) {
  const sign = user => jwt.sign({ id: user.id, email: user.email, role: user.role }, secret, { expiresIn: '24h' });

  // Vérifie le jeton ET recharge l'utilisateur : un changement de rôle ou une
  // désactivation de compte s'applique tout de suite.
  function auth(req, res, next) {
    const header = req.headers['authorization'] || '';
    const [scheme, token] = header.split(' ');
    if (!token || scheme !== 'Bearer') return res.status(401).json({ message: 'Token manquant' });
    let payload;
    try {
      payload = jwt.verify(token, secret);
    } catch (e) {
      return res.status(401).json({ message: 'Token invalide ou expiré' });
    }
    const user = store.get('users').find(u => u.id === payload.id);
    if (!user || user.actif === false) return res.status(401).json({ message: 'Compte introuvable ou désactivé' });
    req.user = { id: user.id, email: user.email, role: user.role, nom: user.nom, prenom: user.prenom };
    next();
  }

  const requireRole = (...roles) => (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Action non autorisée pour ce rôle (rôles autorisés : ' + roles.join(', ') + ').' });
    }
    next();
  };

  return { sign, auth, requireRole };
}

// Limiteur très simple (mémoire) contre les essais de mots de passe
function rateLimiter({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = req.ip;
    const now = Date.now();
    const entry = (hits.get(key) || []).filter(t => now - t < windowMs);
    if (entry.length >= max) return res.status(429).json({ message: 'Trop de tentatives, réessayez dans une minute.' });
    entry.push(now);
    hits.set(key, entry);
    next();
  };
}

module.exports = { makeAuth, rateLimiter, httpError };
