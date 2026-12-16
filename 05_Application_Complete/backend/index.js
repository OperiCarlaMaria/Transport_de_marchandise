'use strict';
const express = require('express');
const cors = require('cors');
const path = require('path');
const swaggerUi = require('swagger-ui-express');
const yaml = require('yamljs');
const { Store } = require('./src/store');
const { seedAll } = require('./src/seed');
const buildRouter = require('./src/routes');

function createApp(opts = {}) {
  const dataDir = opts.dataDir || process.env.DATA_DIR || path.join(__dirname, 'database');
  const uploadsDir = opts.uploadsDir || path.join(__dirname, 'uploads');
  const frontendDir = opts.frontendDir || path.join(__dirname, '..', 'frontend');
  const production = process.env.NODE_ENV === 'production';
  let secret = opts.secret || process.env.JWT_SECRET;
  if (!secret) {
    if (production) throw new Error('JWT_SECRET est obligatoire en production.');
    secret = 'forus-dev-secret-a-changer';
  }

  const store = new Store(dataDir);
  seedAll(store);

  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });
  app.use(express.json({ limit: '4mb' }));
  app.use((req, res, next) => { req.body = req.body || {}; next(); });

  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(yaml.load(path.join(__dirname, 'openapi.yaml'))));
  app.use('/api', buildRouter({ store, secret, uploadsDir }));
  app.use('/api', (req, res) => res.status(404).json({ message: 'Route introuvable' }));

  app.use('/uploads', express.static(uploadsDir, { index: false, dotfiles: 'deny' }));
  app.use(express.static(frontendDir));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) {
      console.error(err);
      return res.status(500).json({ message: 'Erreur interne du serveur.' });
    }
    const message = err.type === 'entity.parse.failed' ? 'Corps de requête JSON invalide.'
      : err.type === 'entity.too.large' ? 'Requête trop volumineuse.' : err.message;
    res.status(status).json({ message });
  });

  app.locals.store = store;
  return app;
}

module.exports = { createApp };

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  const app = createApp();
  app.listen(PORT, () => {
    console.log('FORUS Transport — serveur démarré');
    console.log('  Application   : http://localhost:' + PORT);
    console.log('  API           : http://localhost:' + PORT + '/api');
    console.log('  Documentation : http://localhost:' + PORT + '/api-docs');
    console.log('  Comptes initiaux : voir le README (à changer au premier usage).');
  });
}
