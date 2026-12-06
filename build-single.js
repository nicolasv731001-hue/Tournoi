'use strict';
/* Produit server-unique.js : UN SEUL fichier contenant le serveur + toutes les pages.
   Usage : node build-single.js   puis   node server-unique.js */
const fs = require('fs'), path = require('path');
const PUB = __dirname, assets = {};
const NOT_PUBLIC = new Set(['server.js', 'server-unique.js', 'build-single.js', 'engine.test.js']);
const KEEP = { test: (f) => /^[A-Za-z0-9_-]+\.(html|css|js|webmanifest)$/.test(f) && !NOT_PUBLIC.has(f) };
fs.readdirSync(PUB).filter((f) => KEEP.test(f)).forEach((f) => { assets[f] = fs.readFileSync(path.join(PUB, f), 'utf8'); });
const server = fs.readFileSync(path.join(__dirname, 'server.js'), 'utf8').replace(/^'use strict';\s*/, '');
const out = `'use strict';\nconst __ASSETS = ${JSON.stringify(assets).replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')};\n${server}`;
fs.writeFileSync(path.join(__dirname, 'server-unique.js'), out);
console.log('server-unique.js :', Math.round(out.length / 1024), 'Ko,', Object.keys(assets).length, 'fichiers');
