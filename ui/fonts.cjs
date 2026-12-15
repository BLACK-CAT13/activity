const { copyFileSync } = require('node:fs');
const src = 'node_modules/@fontsource-variable/inter/';
for (const subset of ['latin', 'latin-ext']) {
  copyFileSync(src + 'files/inter-' + subset + '-wght-normal.woff2', 'inter-' + subset + '.woff2');
}
copyFileSync(src + 'LICENSE', 'Inter-LICENSE.txt');
