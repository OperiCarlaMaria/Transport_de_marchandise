'use strict';
// Petit stockage JSON (un fichier par collection), chargé en mémoire.
// Les écritures sont atomiques (fichier temporaire puis renommage) pour éviter
// de corrompre les données si le serveur s'arrête pendant une sauvegarde.
const fs = require('fs');
const path = require('path');

class Store {
  constructor(dir) {
    this.dir = dir;
    this.cache = {};
    fs.mkdirSync(dir, { recursive: true });
  }

  file(name) {
    return path.join(this.dir, name + '.json');
  }

  exists(name) {
    return fs.existsSync(this.file(name));
  }

  get(name) {
    if (!this.cache[name]) {
      const f = this.file(name);
      let data = [];
      if (fs.existsSync(f)) {
        try {
          data = JSON.parse(fs.readFileSync(f, 'utf8'));
          if (!Array.isArray(data)) data = [];
        } catch (e) {
          // fichier illisible : on le garde de côté et on repart proprement
          fs.copyFileSync(f, f + '.corrompu-' + Date.now());
          data = [];
        }
      }
      this.cache[name] = data;
    }
    return this.cache[name];
  }

  save(name) {
    const f = this.file(name);
    const tmp = f + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.get(name), null, 2));
    fs.renameSync(tmp, f);
  }

  replace(name, data) {
    this.cache[name] = data;
    this.save(name);
  }
}

module.exports = { Store };
