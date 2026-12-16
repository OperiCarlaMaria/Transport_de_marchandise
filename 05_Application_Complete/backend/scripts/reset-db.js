'use strict';
// Supprime les données (database/*.json) : au prochain démarrage, les données de démonstration sont recréées.
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, '..', 'database');
if (fs.existsSync(dir)) {
  fs.readdirSync(dir).filter(f => f.endsWith('.json') || f.includes('.corrompu-')).forEach(f => fs.unlinkSync(path.join(dir, f)));
}
console.log('Base remise à zéro. Relancez le serveur pour recréer les données de démonstration.');
