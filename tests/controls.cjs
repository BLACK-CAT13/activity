// After building ui, run node tests/controls.cjs with Playwright and Chromium.
// Exercises the same controls as the WebView smoke. No real activities are launched.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const p = await browser.newPage({ offline: true, viewport: { width: 1360, height: 870 }, reducedMotion: 'reduce' });
    p.setDefaultTimeout(8000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript({ path: path.resolve(__dirname, 'desktop-fixture.js') });
    const ui = path.resolve(process.argv[2] || path.join(__dirname, '../ui'));
    const button = (name, root = p) => root.getByRole('button', { name, exact: true });
    const click = async (name, root) => button(name, root).click();
    const field = (name) => p.getByLabel(name, { exact: true });
    const state = () => p.evaluate(() => fixture.s);
    const color = (key) => p.locator('.shell').evaluate((el, k) => getComputedStyle(el).getPropertyValue(k).trim(), key);
    const theme = () => p.evaluate(() => JSON.parse(localStorage.getItem('activity-appearance-v7')).theme);
    await p.goto(pathToFileURL(path.join(ui, 'index.html')).href);
    await click('Rotation');
    await p.evaluate(() => {
      Object.assign(fixture.s, { repeat: false, randomMin: 60, randomMax: 180, randomDurations: false, rerollDurations: false });
      fixture.state();
    });
    const tools = p.locator('.rotgrid .toolsCol');
    assert.equal(await p.locator('.rotgrid .entry').count(), 6);
    assert.equal(await p.locator('.rotgrid .timeline > div').count(), 6);
    assert.equal(await p.locator('.ribbon').count(), 0);
    assert.equal(await tools.locator('.settingblock').count(), 3);
    assert.equal(await tools.locator('.savedList button').count(), 1);
    const order = () => tools.locator('[data-rotation-panel]').evaluateAll((els) => els.map((e) => e.dataset.rotationPanel));
    const original = await order();
    await click('Move Saved queues up');
    assert.deepEqual(await order(), ['preferences', 'profiles', 'random']);
    await click('Reset order');
    assert.deepEqual(await order(), original);
    assert(await button('Each cycle').isDisabled());
    await p.getByRole('switch', { name: 'Repeat queue' }).click();
    await click('Each cycle');
    assert((await state()).rerollDurations && (await state()).randomDurations);
    await click('Manual');
    assert(!(await state()).rerollDurations && !(await state()).randomDurations);
    const lo = field('Random minimum minutes'), hi = field('Random maximum minutes');
    await lo.fill('199');
    assert(await button('Roll all (5)').isDisabled());
    await click('Reset range');
    assert.equal(await lo.inputValue(), '60');
    await lo.fill('91');
    await hi.fill('91');
    await hi.press('Enter');
    await click('Roll all (5)');
    assert.deepEqual((await state()).queue.map((x) => x.minutes), [91, 91, 45, 91, 91, 91]);
    await field('Select Elden Ring in queue').check();
    await lo.fill('82');
    await hi.fill('82');
    await click('Roll selected (1)');
    assert.deepEqual((await state()).queue.map((x) => x.minutes), [82, 91, 45, 91, 91, 91]);
    await click('Save current');
    await field('Profile name').fill('Test queue');
    await click('Save as new');
    await click('Update…');
    await click('Close');
    await click('Library');
    await click('Rotation');
    assert.equal(await p.locator('.profile-confirm').count(), 0);
    await p.evaluate(() => {
      fixture.s.queue = fixture.s.queue.slice(0, 1);
      fixture.s.queueRevision++;
      fixture.state();
    });
    await button('Start solo').waitFor();
    assert.equal(await field('Search queue').count(), 0);
    assert.equal(await button('Shuffle upcoming').count(), 0);
    await click('Start solo');
    assert((await state()).running && !(await state()).rotation);
    await button('Appearance').focus();
    await p.keyboard.press('Enter');
    const dialog = p.locator('.new-look');
    await dialog.waitFor();
    for (let i = 0; i < 32; i++) {
      await p.keyboard.press('Tab');
      assert(await p.evaluate(() => !!document.activeElement.closest('.new-look')));
    }
    await p.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert(await button('Appearance').evaluate((el) => document.activeElement === el));
    await click('Appearance');
    await click('Surfaces', dialog);
    const before = await color('--canvas');
    await click('Set surface hue 145', dialog);
    assert.equal((await theme()).tint, 35);
    assert.notEqual(await color('--canvas'), before);
    await dialog.locator('#tint').press('End');
    const card = await color('--surface');
    await field('Tint background and cards together').uncheck();
    assert.equal(await color('--surface'), card);
    await click('OLED', dialog);
    await click('Accent', dialog);
    await click('Set accent hue 330', dialog);
    await click('Done', dialog);
    await p.reload();
    await p.waitForSelector('.play-room');
    assert.equal((await theme()).hue, 330);
    assert.equal(await color('--canvas'), '#000000');
    assert.deepEqual(errors, []);
    console.log('PASS queue controls, selection, range, solo, saved queues, focus, tint, OLED and reload');
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
