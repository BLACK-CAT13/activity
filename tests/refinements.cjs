// Browser contract for cover overrides, carousel motion and live queue editing.
// Usage: node tests/refinements.cjs [built UI folder].
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict'),
  path = require('node:path');
const ui = path.resolve(process.argv[2] || path.join(__dirname, '../ui'));
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const p = await b.newPage({ offline: true, viewport: { width: 1405, height: 850 }, reducedMotion: 'reduce' });
    p.setDefaultTimeout(7000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text());
    });
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    const btn = (name) => p.getByRole('button', { name, exact: true });
    const click = (name) => btn(name).click(),
      state = () => p.evaluate(() => fixture.s);
    const hero = p.locator('.game-case[aria-current]');
    const art = () => hero.locator('.sleeve').getAttribute('data-cover');
    const file = p.getByLabel('Choose local image');
    const editor = p.locator('.cover-composer');
    const frame = p.locator('.cover-frame');
    const open = async () => {
      await hero.hover();
      await click('Edit cover');
      await editor.waitFor();
    };
    const save = async () => {
      await click('Save cover');
      await editor.waitFor({ state: 'detached' });
    };
    const center = async (el) => {
      const r = await el.boundingBox();
      return [r.x + r.width / 2, r.y + r.height / 2];
    };
    const coverLoaded = async () => {
      await p.waitForFunction(() => document.querySelector('.game-case[aria-current] img.personal-cover')?.naturalWidth > 0);
    };
    await p.addInitScript({ path: path.resolve(__dirname, 'desktop-fixture.js') });
    await p.goto(pathToFileURL(path.join(ui, 'index.html')).href);
    await btn('Start rotation').waitFor();
    // The host can report that a start has settled before a worker becomes
    // active. Reproduce the Windows smoke path, including the subsequent stop.
    await p.evaluate(() => {
      const bridge = window.chrome.webview,
        original = bridge.postMessage;
      bridge.postMessage = (m) => {
        if (m.op !== 'rotate') return original(m);
        bridge.postMessage = original;
        fixture.s.queueRevision++;
        fixture.s.rotation = true;
        fixture.s.activeQueueId = fixture.s.queue[0].id;
        fixture.state();
      };
    });
    await click('Rotation');
    await click('Start rotation');
    await btn('View session').waitFor();
    await p.evaluate(() => window.chrome.webview.postMessage({ op: 'stop' }));
    await btn('Start rotation').waitFor();
    await click('Overview');
    await click('Open play queue');
    assert(await btn('Reorder Elden Ring').isEnabled(), 'stopped start must release queue controls');
    await click('Close dialog');
    assert.equal(await art(), '0');
    await open();
    assert.equal(await p.locator('.cover-options button').count(), 32);
    await click('Use Winter');
    await click('Cancel');
    assert.equal(await art(), '0');
    await hero.click({ button: 'right' });
    await click('Use Winter');
    await save();
    assert.equal(await art(), '16');
    assert.equal(await p.locator('.room-wall .sleeve').getAttribute('data-cover'), '16');
    await click('Game details');
    assert.equal(await p.locator('.detail-cover .sleeve').getAttribute('data-cover'), '16');
    await p.locator('.detail-edit-cover').click();
    await editor.waitFor();
    await click('Original');
    await p.getByText('No original available', { exact: false }).waitFor();
    await click('Cancel');
    await click('Close details');
    await p.reload();
    await btn('Start rotation').waitFor();
    await p.locator('.game-case[aria-current] .sleeve[data-cover="16"]').waitFor();
    await open();
    await file.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('bad input') });
    await p.getByRole('alert').waitFor();
    assert.equal(await frame.locator('.sleeve').getAttribute('data-cover'), '16');
    await file.setInputFiles(path.join(ui, 'summit.webp'));
    const position = p.getByLabel('Cover position');
    await position.waitFor();
    const [x, y] = await center(frame);
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x - 75, y, { steps: 4 });
    await p.mouse.up();
    assert(+(await position.inputValue()) > 50, 'image follows the pointer');
    await click('Center');
    assert.equal(await position.inputValue(), '50');
    await position.press('ArrowRight');
    await save();
    await coverLoaded();
    const src = await hero.locator('.personal-cover').getAttribute('src');
    assert(src.startsWith('blob:'));
    assert.equal(await p.locator('.room-wall .personal-cover').getAttribute('src'), src);
    assert.equal(await hero.locator('.personal-cover').evaluate((e) => e.style.objectPosition), '51% 50%');
    await p.reload();
    await coverLoaded();
    assert.equal(await hero.locator('.personal-cover').evaluate((e) => e.style.objectPosition), '51% 50%');
    await click('Browse next game');
    assert.equal(await art(), '1');
    await click('Browse previous game');
    await open();
    await click('Default');
    await save();
    assert.equal(await art(), '0');
    await p.reload();
    await btn('Start rotation').waitFor();
    assert.equal(await art(), '0');
    assert(!(await p.locator('.personal-cover').count()));
    await click('Preview Cyberpunk 2077');
    await click('Play from here');
    const before = await state();
    const baseline = before.queue.map((e) => e.id);
    const order = async () => (await state()).queue.map((e) => e.id);
    await click('Open play queue');
    assert.match(await p.locator('.play-list').innerText(), /Up next · Est\./);
    assert.equal(await p.locator('.play-list .line-grip').count(), 4);
    await click('Unlock Hollow Knight duration');
    const field = p.getByLabel('Minutes for Hollow Knight');
    await field.fill('17');
    await field.press('Enter');
    assert.equal((await state()).queue[2].minutes, 17);
    await click('Lock Hollow Knight duration');
    assert(await field.isDisabled());
    await click('Reorder Hollow Knight');
    await click('Move last');
    assert.equal((await order()).at(-1), baseline[2]);
    await click('Undo');
    assert.deepEqual(await order(), baseline);
    await click('Reorder Hollow Knight');
    await btn('Reorder Hollow Knight').press('ArrowDown');
    assert.equal((await order())[3], baseline[2]);
    await click('Undo');
    async function drag(from, to, release = true) {
      const [x, y] = await center(btn('Reorder ' + from));
      const [, target] = await center(p.locator('.play-list [data-slot="' + to + '"]'));
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move(x, target, { steps: 7 });
      if (release) await p.mouse.up();
    }
    await drag('Hades II', 0);
    assert.deepEqual(await order(), baseline);
    await drag('Hades II', 2);
    assert.equal((await order())[2], baseline[4]);
    await click('Undo');
    assert.deepEqual(await order(), baseline);
    await drag('Hollow Knight', 5);
    assert.equal((await order())[5], baseline[2]);
    await click('Undo');
    assert.deepEqual(await order(), baseline);
    const check = await state();
    assert.deepEqual([check.current, check.elapsed, check.remaining], [before.current, before.elapsed, before.remaining]);
    await drag('Hades II', 2, false);
    await p.evaluate(() => {
      fixture.s.queueRevision++;
      fixture.state();
    });
    await p.locator('.queue-note').filter({ hasText: 'queue changed' }).waitFor();
    await p.mouse.up();
    assert.deepEqual(await order(), baseline);
    await click('Close dialog');
    await click('Session timer');
    await click('After this game');
    await click('Open play queue');
    assert.match(await p.locator('.play-list').innerText(), /Past stop time/);
    await click('Close dialog');
    await click('Session timer');
    await click('Cancel timer');
    await p.evaluate(() => {
      fixture.s.queue = fixture.s.queue.slice(0, 5);
      fixture.s.queueRevision++;
      fixture.state();
    });
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    await click('Browse next game');
    await p.locator('.wall-art.leaving').waitFor({ state: 'attached' });
    await p.locator('.wall-art.leaving').waitFor({ state: 'detached' });
    assert.equal(await p.locator('.wall-art').count(), 1);
    await p.locator('.collection-stage').focus();
    for (let i = 0; i < 11; i++) await p.keyboard.press('ArrowRight');
    await p.locator('.wall-art.leaving').waitFor({ state: 'detached' });
    assert.equal(await p.locator('.game-case').count(), 5);
    assert.equal(await p.locator('.wall-art .sleeve').getAttribute('data-cover'), await art());
    assert.equal((await state()).current, before.current);
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await click('Back to live');
    assert.equal(await p.locator('.wall-art.leaving').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      'PASS cover picker, custom image pan, local save/reload/reset, queue edits, drag guards, timer estimates and wrap motion',
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
