// Prepara server/public con la PWA (lo mismo que publica GitHub Pages), marcando la versión para que el iPhone reciba lo nuevo.
'use strict';
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..');
const DEST = path.join(__dirname, 'public');
fs.rmSync(DEST, { recursive: true, force: true });
fs.mkdirSync(DEST, { recursive: true });
for (const n of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons']) fs.cpSync(path.join(RAIZ, n), path.join(DEST, n), { recursive: true });
const build = process.env.SOURCE_COMMIT || process.env.GITHUB_SHA || ('h' + Date.now().toString(36));
const sw = path.join(DEST, 'sw.js');
fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace(/const CACHE_NAME = '[^']*'/, "const CACHE_NAME = 'comandante-" + build.slice(0, 8) + "'"));
const ver = path.join(DEST, 'js', 'version.js');
fs.writeFileSync(ver, fs.readFileSync(ver, 'utf8').replace(/export const BUILD = '[^']*'/, "export const BUILD = '" + build + "'"));
fs.writeFileSync(path.join(DEST, 'BUILD'), build);
console.log('server/public listo · ' + build);
