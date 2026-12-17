// Compare the standalone file to the same built index using the desktop
// bridge fixture. The Windows smoke test separately checks real WebView2.
const { chromium } = require('playwright');
const { renderPreview } = require('./preview.cjs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const ui = path.resolve(process.argv[2] || path.join(__dirname, '../ui'));
const button = (p, name) => p.getByRole('button', { name, exact: true });
const click = (p, name) => button(p, name).click();
const title = (p) => p.locator('.play-room h1').innerText();
const measure = (p) =>
  p.evaluate(async () => {
    await document.fonts.ready;
    const root = document.querySelector('#root').getBoundingClientRect();
    const box = (selector) => {
      const r = document.querySelector(selector).getBoundingClientRect();
      return [r.x, r.y - root.y, r.width, r.height];
    };
    const tabLabels = [...document.querySelectorAll('.dest-main button span')]
      .filter((e) => e.offsetWidth)
      .map((e) => e.innerText);
    const covers = [...document.querySelectorAll('.game-case')]
      .sort((a, b) => a.dataset.offset - b.dataset.offset)
      .map((e) => e.querySelector('.illustrated .sleeve')?.dataset.cover);
    return {
      tabLabels,
      covers,
      wall: document.querySelector('.room-wall .sleeve')?.dataset.cover,
      accent: getComputedStyle(document.querySelector('.shell')).getPropertyValue('--accent'),
      boxes: ['.dest-main', '.game-case[aria-current]', '.playing-title h1', '.player-dock', '.main-key', '.time-tape'].map(
        box,
      ),
    };
  });
const sizes = [
  [1405, 850],
  [2048, 1091],
  [2560, 1360],
];
async function compare(p, demo, mode) {
  await p.mouse.move(1, 1);
  await demo.mouse.move(1, 1);
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    await demo.setViewportSize({ width, height: height + 32 });
    const [a, b] = await Promise.all([measure(p), measure(demo)]);
    assert.deepEqual(a.tabLabels, ['Player', 'Library', 'Studio', 'Rotation', 'History']);
    assert.deepEqual(a.tabLabels, b.tabLabels);
    assert.equal(a.accent, b.accent);
    assert.equal(a.covers.length, 5);
    assert(a.covers.every(Boolean));
    assert.deepEqual(a.covers, b.covers);
    assert.equal(a.wall, a.covers[2]);
    assert.equal(b.wall, a.wall);
    assert(a.boxes[0][0] < width * 0.2);
    assert(Math.abs(a.boxes[3][2] - width * 0.74) < 1);
    for (const [i, rect] of a.boxes.entries())
      assert(
        rect.every((x, k) => Math.abs(x - b.boxes[i][k]) <= 1),
        mode + ' ' + width + ' element ' + i + ': ' + JSON.stringify([rect, b.boxes[i]]),
      );
    console.log('MATCH', mode, width, height, 'cover', a.covers[2], 'dock', a.boxes[3][2]);
  }
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'activity-player-'));
  try {
    const preview = path.join(dir, 'preview.html');
    fs.writeFileSync(preview, renderPreview(ui));
    const context = await b.newContext({ offline: true, reducedMotion: 'reduce', viewport: { width: 1405, height: 850 } });
    const p = await context.newPage(),
      demo = await context.newPage();
    const problems = [];
    for (const tab of [p, demo]) {
      tab.setDefaultTimeout(8000);
      tab.on('pageerror', (e) => problems.push(e.message));
      tab.on('console', (m) => {
        if (m.type() === 'error') problems.push(m.text());
      });
      tab.on('request', (r) => {
        if (/^https?:/.test(r.url())) problems.push(r.url());
      });
    }
    await p.addInitScript({ path: path.resolve(__dirname, 'desktop-fixture.js') });
    await p.addInitScript(() => {
      if (localStorage.getItem('gal-preview-theme')) return;
      localStorage.setItem(
        'gal-preview-theme',
        JSON.stringify({ mode: 'Dark', hue: 330, tint: 45, artStyle: 'Summit', motion: false }),
      );
      localStorage.setItem('activity-sidebar-mini', 'true');
    });
    await demo.goto(pathToFileURL(preview).href);
    await p.goto(pathToFileURL(path.join(ui, 'index.html')).href);
    const rotate = async () => {
      await click(p, 'Preview Cyberpunk 2077');
      await click(p, 'Play from here');
      await button(p, 'Pause').waitFor();
    };
    await rotate();
    assert.equal(await title(p), await title(demo));
    await compare(p, demo, 'rotation');
    await click(p, 'Appearance');
    await click(p, 'Previous look');
    assert.equal(await p.locator('.room-wall').getAttribute('data-style'), 'Summit');
    assert.equal(await p.locator('.tight-nav').count(), 1);
    await p.evaluate(() => fixture.send('art', { id: fixture.s.current, url: './summit.webp' }));
    const original = '.game-case[aria-current] .fitted-poster img.art';
    await p.waitForFunction((sel) => {
      const img = document.querySelector(sel);
      return img?.naturalWidth > img?.naturalHeight;
    }, original);
    assert.equal(await p.locator(original).evaluate((e) => getComputedStyle(e).objectFit), 'contain');
    await click(p, 'Match preview');
    await click(p, 'Close appearance');
    assert.equal(await p.locator('.game-case[aria-current] .illustrated').count(), 1);
    assert.deepEqual(
      await p.evaluate(() => {
        const saved = JSON.parse(localStorage.getItem('activity-appearance-v7'));
        return [
          JSON.parse(localStorage.getItem('gal-preview-theme')).hue,
          localStorage.getItem('activity-sidebar-mini'),
          saved.theme.motion,
          saved.theme.hue,
          saved.sidebarMini,
        ];
      }),
      [330, 'true', false, 196, false],
    );
    await p.reload();
    await button(p, 'Start rotation').waitFor();
    assert.equal(await p.locator('.tight-nav').count(), 0);
    await click(demo, 'Load solo sample');
    assert.equal(await title(demo), 'Call of Duty');
    // Real catalogues have different identifiers and can have cached art.
    await p.evaluate(() => {
      const games = [
        'Age of Empires II: Definitive Edition',
        'AirportSim',
        'Call of Duty',
        '1000xRESIST',
        '11-11: Memories Retold',
      ].map((name, i) => ({
        ...fixture.games[i],
        name,
        id: 301 + i + '|local.exe',
        installed: true,
        year: 2022,
        genre: 'Action',
      }));
      fixture.games.push(...games);
      fixture.s.queue = [];
      fixture.s.favorites = [];
      fixture.send('catalogue', { games });
      fixture.state();
      window.chrome.webview.postMessage({ op: 'start', id: games[2].id });
      fixture.send('art', { id: games[2].id, url: './summit.webp' });
    });
    await p.locator('.solo-progress').waitFor();
    assert.equal(await title(p), 'Call of Duty');
    await compare(p, demo, 'solo');
    for (const tab of [p, demo]) {
      assert.match(await tab.locator('.solo-progress').innerText(), /No limit/);
      await click(tab, 'Preview next cover');
      assert.equal(await title(tab), '1000xRESIST');
      await click(tab, 'Back to live');
      assert.equal(await title(tab), 'Call of Duty');
      await click(tab, 'Set a 15-minute stop timer');
      assert.equal(await tab.getByLabel('Stop after minutes').inputValue(), '15');
      await click(tab, 'Set timer');
      assert.match(await tab.locator('.solo-progress time').last().innerText(), /−00:1[45]:/);
    }
    await click(demo, 'Load rotation sample');
    assert.equal(await title(demo), 'Cyberpunk 2077');
    assert.equal(await demo.locator('.solo-progress').count(), 0);
    assert.deepEqual(problems, []);
    console.log(
      'PASS desktop and offline Player, legacy restore, full banner, cached art, solo navigation and timer, no network',
    );
  } finally {
    await b.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
