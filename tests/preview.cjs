// Use the exact desktop bundle, CSS order, fonts and artwork. The only
// additional UI is the sample selector outside the app's root element.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
function renderPreview(ui = path.resolve(__dirname, '../ui')) {
  const file = (name) => fs.readFileSync(path.join(ui, name));
  const read = (name) => file(name).toString().replace(/\r\n/g, '\n');
  const assets = new Map();
  const embed = (_, name) => {
    if (!assets.has(name)) {
      const type = name.endsWith('.webp') ? 'image/webp' : 'font/woff2';
      assets.set(name, 'url(data:' + type + ';base64,' + file(name).toString('base64') + ')');
    }
    return 'var(--embedded-' + name.replaceAll('.', '-') + ')';
  };
  const styles = [];
  const index = read('index.html');
  for (const match of index.matchAll(/<link rel="stylesheet" href="([\w-]+\.css)"\s*\/>/g)) {
    const css = read(match[1]).replace(/url\(\.\/([\w-]+\.(?:woff2|webp))\)/g, (all, name) => {
      const variable = embed(all, name);
      // Only the shared wallpaper repeats. Keep the two large cover sheets
      // out of inherited CSS variables while the carousel animates.
      return name === 'summit.webp' ? variable : assets.get(name);
    });
    if (css.includes('url(./')) throw Error('Unbundled resource in ' + match[1]);
    styles.push(css);
  }
  if (!styles.length || !index.includes('src="bundle.js"')) throw Error('Expected the desktop UI index');
  const roots = [...assets]
    .filter(([name]) => name === 'summit.webp')
    .map(([name, url]) => '--embedded-' + name.replaceAll('.', '-') + ':' + url)
    .join(';');
  const style = styles.join('\n') + '\n:root{' + roots + '}';
  const license = (type) =>
    read(type + '-LICENSE.txt')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;');
  const fixture = fs.readFileSync(path.join(__dirname, 'desktop-fixture.js'), 'utf8').replace(/\r\n/g, '\n');
  const script = ('window.activityDemo=true;\n' + fixture + '\n' + read('bundle.js')).replace(/<\/script/gi, '<\\/script');
  const hash = createHash('sha256').update(script).digest('base64');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>Activity 7 · Player preview 6</title>
<style>${style}</style>
<style>
html,body{overflow:hidden}
body{display:flex;flex-direction:column}
body{--sample-strip:32px}
#root{min-height:0;height:auto;flex:1}
.sample-bar{display:flex;align-items:center;justify-content:center;gap:14px;min-height:var(--sample-strip);padding:3px 9px;color:#d1d8e1;background:#171a20;font:500 11px/1.28 "Inter Variable",system-ui,sans-serif}
.sample-bar b{color:#a6e3fc}
.sample-bar button{font-weight:630;padding:3px 10px;border-radius:18px;background:#263746;color:#d9f1ff;border:1px solid #9ddfff40}
.sample-bar button:focus-visible{outline:2px solid #fff}
.sample-bar button:hover{background:#334c63}
@media(max-width:680px){.sample-bar{gap:8px;font-size:10px}.sample-bar b{display:none}}
</style></head>
<body>
<div class="sample-bar"><b>Activity 7 · Preview 6</b><span>Simulated data · No games launch · Use sample notes only</span><button id="swap-sample" title="Replace the sample session and reset the demo queue">Load solo sample</button></div>
<div id="root"></div>
<script>${script}</script>
<template id="inter-license">${license('Inter')}</template>
<template id="grotesk-license">${license('Grotesk')}</template>
</body></html>`;
}
if (require.main === module) {
  if (!process.argv[2]) throw Error('Usage: node tests/preview.cjs output.html [path-to-built-ui]');
  const html = renderPreview(process.argv[3]);
  fs.writeFileSync(path.resolve(process.argv[2]), html, { flag: 'wx' });
  console.log('Wrote ' + Buffer.byteLength(html) + ' bytes.');
}
module.exports = { renderPreview };
