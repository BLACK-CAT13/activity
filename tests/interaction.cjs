// End-to-end interaction checks using the isolated fixture only. Native behavior is tested by Build.ps1.
const { chromium } = require('playwright');
const path = require('node:path'),
  { pathToFileURL } = require('node:url'),
  assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  let checks = 0;
  const check = (value, msg) => {
    assert(value, msg);
    checks++;
  };
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    p.setDefaultTimeout(3200);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text());
    });
    await p.addInitScript({ path: path.resolve(__dirname, 'desktop-fixture.js') });
    await p.goto(pathToFileURL(path.resolve(__dirname, '../ui/index.html')).href);
    const state = () => p.evaluate(() => fixture.s);
    const button = (n) => p.getByRole('button', { name: n, exact: true });
    const click = (n) => button(n).click();
    const label = (n) => p.getByLabel(n, { exact: true });
    const key = async (n) => p.keyboard.press(n);
    await click('Theater');
    await button('Start rotation').waitFor();
    await click('Start rotation');
    await click('Focus mode');
    check(!(await p.locator('.rail').isVisible()), 'Focus removes queue');
    await click('Switch timer display');
    check((await button('Switch timer display').innerText()).includes('left'), 'timer reverses');
    await key('Escape');
    check(await p.locator('.rail').isVisible(), 'Escape returns to Home');
    await click('Edit Cyberpunk 2077');
    await click('Add 15 minutes');
    check((await state()).queue[1].minutes === 105, 'quick edit');
    await click('Close quick edit');
    await click('Edit Hollow Knight');
    check(await label('Quick duration').isDisabled(), 'locked item protected');
    await click('Close quick edit');
    await click('Show favorites');
    check((await p.locator('.album').count()) === 2, 'favorites rail');
    await click('Show recent');
    check((await p.locator('.album').count()) === 14, 'recent rail');
    await click('Show rotation queue');
    await click('Quick mix');
    await label('Mix source').selectOption('Favorites');
    check(await button('Add mix to queue').isDisabled(), 'favorites all queued');
    await label('Mix source').selectOption('Recent');
    await label('Mix size').selectOption('3');
    await label('Mix minutes').fill('2');
    check(await button('Add mix to queue').isDisabled(), 'reject an insufficient total');
    await label('Mix minutes').fill('151');
    const pin = p.locator('.mix-picks button').first();
    const pinned = await pin.getAttribute('aria-label');
    await pin.click();
    await click('Reshuffle');
    check((await button(pinned).getAttribute('aria-pressed')) === 'true', 'pin survives reshuffle');
    await click('Add mix to queue');
    const mix = await state();
    check(mix.queue.length === 9 && new Set(mix.queue.map((x) => x.id)).size === 9, 'mix appends unique games');
    check(
      mix.queue
        .slice(6)
        .map((g) => g.minutes)
        .join(',') === '51,50,50',
      'exact 151m split',
    );
    check(mix.current === mix.queue[0].id && mix.elapsed === 0, 'mix preserves active session');
    await click('Rotation');
    await click('Undo');
    check((await state()).queue.length === 6, 'undo entire mix');
    await click('Show timeline editor');
    check((await p.locator('.clip').count()) === 6, 'timeline loaded');
    check((await label('Resize Hollow Knight').count()) === 0, 'no handle for locked game');
    check((await label('Resize Elden Ring').count()) === 0, 'no handle on active game');
    await label('Resize Cyberpunk 2077').press('ArrowRight');
    check((await state()).queue[1].minutes === 110, 'keyboard trim');
    const handle = await label('Resize Cyberpunk 2077').boundingBox();
    await p.mouse.move(handle.x + 6, handle.y + 25);
    await p.mouse.down();
    await p.mouse.move(handle.x + 41, handle.y + 25, { steps: 9 });
    check((await state()).queue[1].minutes === 110, 'no mid-drag commits');
    await p.mouse.up();
    await p.waitForTimeout(100);
    check((await state()).queue[1].minutes > 110, 'pointer resize');
    await button('Jump to Hades II').dragTo(button('Jump to Cyberpunk 2077'));
    await p.waitForTimeout(100);
    check((await state()).queue[1].id === '5|game5.exe', 'reorder clips');
    await label('Find a game to queue').fill('Forza');
    await click('Queue Forza Horizon 5');
    check((await state()).queue.at(-1).id === '7|game7.exe', 'find from editor');
    await click('Zoom timeline in');
    check(await p.locator('.tape').evaluate((el) => el.clientWidth < el.scrollWidth), 'zoom extends tape');
    await click('Library');
    await button('Details for Control').dragTo(p.locator('.queueButton'));
    await p.waitForTimeout(130);
    check((await state()).queue.at(-1).id === '13|game13.exe', 'drag to queue');
    await click('Remove from queue · Control');
    check((await state()).queue.length === 7, 'remove from Library card');
    await click('History');
    await p.locator('.heat button').last().click();
    check((await p.locator('.logrow').count()) === 2, 'filter by last date');
    await click('Clear day');
    check((await p.locator('.logrow').count()) === 14, 'clear date');
    await click('Notes');
    await click('New note');
    await p.locator('.stamp-note').click();
    check((await label('Note details').inputValue()).includes('[00:00:00] Elden Ring'), 'stamp current session');
    await click('Add note');
    check((await p.locator('.noteTile').count()) === 1, 'save timestamp');
    await click('Resources');
    await p.locator('.sensorDetails summary').click();
    await click('Toggle GPU trace');
    check((await p.locator('.trace-plot path').count()) === 3, 'toggle metric');
    const plot = label('Inspect resource samples');
    await plot.press('ArrowLeft');
    check(
      Number(await plot.getAttribute('aria-valuenow')) < Number(await plot.getAttribute('aria-valuemax')),
      'inspect samples',
    );
    await click('Settings');
    await label('Search settings').fill('theme');
    check((await p.locator('.settingPage .jump').filter({hasText:'Appearance'}).count()) === 1, 'settings filter');
    await click('Overview');
    await click('Theater');
    await click('Appearance');
    await click('Game cover');
    await click('Done');
    check(await p.locator('.cover-scene .sleeve').isVisible(), 'adaptive game wallpaper');
    await click('Appearance');
    await click('Minimal');
    await click('Done');
    check(await p.locator('.landscape.minimal').isVisible(), 'minimal mode');
    await click('Appearance');
    await click('Summit');
    await click('Done');
    for (const [width, height] of [
      [840, 580],
      [920, 680],
      [1024, 768],
      [1280, 720],
      [1366, 768],
      [1440, 900],
      [1920, 1080],
      [2560, 1080],
    ]) {
      await p.setViewportSize({ width, height });
      await p.evaluate(() => document.fonts.ready);
      const overflow = await p.evaluate(() => {
        const bounds = (c) => document.querySelector(c).getBoundingClientRect();
        const c = bounds('.hero-controls'),
          r = bounds('.readout'),
          m = bounds('.mast .window-actions'),
          t = bounds('.rail-top'),
          a = bounds('.dest-main'),
          b = bounds('.dest-tools'),
          nav = bounds('.mast nav'),
          i = bounds('.app-state');
        return [
          c.right > r.left && c.bottom > r.top && r.bottom > c.top,
          m.right > innerWidth,
          a.right > b.left,
          b.right > i.left,
          t.right > innerWidth,
          nav.width < 1,
        ];
      });
      check(!overflow.some(Boolean), width + ' collision ' + overflow.join(','));
    }
    await click('Stop');
    await p.evaluate(() => {
      fixture.s.queue = [];
      fixture.s.favorites = [];
      fixture.s.records = [];
      fixture.state();
    });
    await button('Browse library').waitFor();
    check(await button('Browse library').isVisible(), 'first session CTA');
    await click('Quick mix');
    await click('Add mix to queue');
    check((await state()).queue.length === 4, 'build from empty');
    check(!errors.length, errors.join(' | '));
    console.log('PASS ' + checks + ' interaction checks');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
