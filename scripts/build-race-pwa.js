const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const assets = [
  '/race', '/race.webmanifest', '/assets/race/base.css', '/assets/race/race.css',
  '/assets/race/install.js', '/assets/race/sound.js', '/assets/race/model.js', '/assets/race/race.js',
  '/assets/upi/qrcode.js', '/assets/race/icons/icon-192.png', '/assets/race/icons/icon-512.png',
  '/assets/race/icons/apple-touch-icon.png', '/assets/race/camp-race-offline'
];
const fileFor = url => url === '/race' ? 'race.html' : url === '/assets/race/camp-race-offline' ? 'assets/race/camp-race-offline.html' : url.slice(1);
const template = fs.readFileSync(path.join(__dirname, 'race-sw-template.js'), 'utf8');
const hash = crypto.createHash('sha256').update(template);
for (const asset of assets) { hash.update(asset); hash.update(fs.readFileSync(path.join(root, fileFor(asset)))); }
const version = hash.digest('hex').slice(0, 16);
const source = template
  .replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(assets, null, 2));
fs.writeFileSync(path.join(root, 'race-sw.js'), source);
console.log('Built race-sw.js (camp-race-' + version + ')');
