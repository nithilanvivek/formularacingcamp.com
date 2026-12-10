// Rebuild the downloadable, self-contained edition after changing CampRace.
// No dependencies, network, service worker or local web server needed to use it.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const stripImports = css => css.replace(/@import\s+url\([^)]*\)\s*;/gi, '');
fs.writeFileSync(path.join(root, 'assets/race/base.css'), stripImports(read('assets/upi/studio.css')));
let html = read('race.html');
html = html.replace(/<link rel="canonical"[^>]*>\s*/g, '');
html = html.replace(/<link rel="icon"[^>]*>/g, '');
html = html.replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g, '');
// Font URLs contain semicolons in their weight lists. Strip through the closing
// parenthesis, keeping the following :root colour variables intact.
html = html.replace(/<link rel="stylesheet" href="([^\"]+)">/g, (_, file) => '<style>\n' + stripImports(read(file.slice(1))) + '\n</style>');
html = html.replace(/\s*<script defer src="[^\"]+"><\/script>/g, '');
html = html.replace(/<a class="download-html"[^>]+>Download HTML<\/a>/, '<span class="offline-label">Offline edition</span>');
html = html.replace('href="/" class="brand"', 'href="https://www.formularacingcamp.com" class="brand"');
html = html.replace('href="/upi"', 'href="https://www.formularacingcamp.com/upi"').replace('href="/sales"', 'href="https://www.formularacingcamp.com/sales"');
const logo = fs.readFileSync(path.join(root, 'assets/race/icons/icon-192.png')).toString('base64');
html = html.replace('/assets/race/icons/icon-192.png', 'data:image/png;base64,' + logo);
html = html.replace('</body>', () => ['assets/race/install.js', 'assets/upi/qrcode.js', 'assets/race/model.js', 'assets/race/sound.js', 'assets/race/race.js'].map(file => '<script>\n' + read(file).replace(/<\/script/gi, '<\\/script') + '\n</script>').join('\n') + '\n</body>');
html = html.replace(/[ \t]+$/gm, '');
fs.writeFileSync(path.join(root, 'assets/race/camp-race-offline.html'), html);
console.log('Built assets/race/camp-race-offline.html (' + Buffer.byteLength(html) + ' bytes)');
