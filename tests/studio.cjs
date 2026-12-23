// Run with a local Playwright installation. There is no worker or network access here.
const { chromium } = require('playwright');
const path = require('node:path'),
  { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let checks = 0;
  const check = (value, msg) => {
    assert.ok(value, msg);
    checks++;
  };
  try {
    const p = await b.newPage({ viewport: { width: 1360, height: 855 }, reducedMotion: 'reduce' }),
      errors = [];
    p.setDefaultTimeout(4000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text());
    });
    await p.addInitScript({ path: path.join(__dirname, 'desktop-fixture.js') });
    await p.goto(pathToFileURL(path.resolve(__dirname, '../ui/index.html')).href);
    const btn = (name) => p.getByRole('button', { name, exact: true });
    const click = (name) => btn(name).click();
    const field = (name) => p.getByLabel(name, { exact: true });
    const state = () => p.evaluate(() => fixture.s);
    const q = async () => (await state()).queue.map((x) => x.id.split('|')[0]).join();
    await click('Studio');
    await p.locator('.pageStudio .heroart').waitFor();
    check(await p.locator('.widgetqueue .wrow').count() === (await state()).queue.length, 'full queue in Studio');
    check(await p.locator('.recentShelf .recentButton').count()===5, 'five recent games');
    check(await p.locator('.monitorStrip .plot').count()===4, 'four real monitor channels');
    await click('Edit layout');
    await click('Show Favorites');
    await click('Move Favorites up');
    await field('Layout name').fill('My layout');
    await click('Save');
    await click('Restore default');
    await click('Load');
    await click('Done');
    check(await p.locator('.recentShelf').count()===2,'layout restored');
    await click('Session status');
    await click('Classic studio');
    await p.locator('.desk-track').first().waitFor();
    check((await p.locator('.game-print').count()) === 32, 'studio shelf');
    check(await btn('Undo queue change').isDisabled(), 'clean undo stack');
    await field('Search games in Studio').fill('froza');
    const forza = btn('Details for Forza Horizon 5');
    await forza.waitFor();
    check((await p.locator('.game-print').count()) === 1, 'fuzzy filter');
    await forza.dragTo(btn('Edit track · Cyberpunk 2077'), { targetPosition: { x: 30, y: 9 } });
    check((await q()) === '1,7,2,3,4,5,6', 'positioned drop');
    await click('Undo queue change');
    check((await q()) === '1,2,3,4,5,6', 'undo insertion');
    await click('Redo queue change');
    check((await q()) === '1,7,2,3,4,5,6', 'redo insertion');
    await click('Show in queue · Forza Horizon 5');
    check(await field('Track minutes').isVisible(), 'find and edit');
    await field('Track minutes').fill('34');
    await field('Track minutes').press('Enter');
    check((await state()).queue[1].minutes === 34, 'duration');
    await click('Lock duration');
    check(await field('Track minutes').isDisabled(), 'lock');
    await click('Unlock duration');
    await click('Remove from queue');
    check((await q()) === '1,2,3,4,5,6', 'remove');
    await click('Clear Studio search');
    await click('Filter · Favorites');
    check((await p.locator('.game-print').count()) === 2, 'favorites');
    await click('Filter · Available');
    check((await p.locator('.game-print').count()) === 26, 'unqueued only');
    await click('Show list');
    check(await p.locator('.as-list').isVisible(), 'compact shelf');
    await click('Show covers');
    await click('Start rotation');
    await click('Next');
    const playerHeight = () => p.locator('.studio-player').evaluate((n) => n.clientHeight);
    const full = await playerHeight();
    await click('Expand library');
    check((await playerHeight()) < full && (await btn('Pause').isVisible()), 'expanded library retains playback');
    await click('Restore full player');
    check((await playerHeight()) === full, 'restore full player');
    await click('Extend by 15 minutes');
    check((await state()).queue[1].minutes === 105, 'extend');
    await forza.hover();
    await click('Play next · Forza Horizon 5');
    check((await q()) === '1,2,7,3,4,5,6', 'insert next');
    const before = await q();
    await btn('Details for Outer Wilds').dragTo(btn('Edit track · Elden Ring'), { targetPosition: { x: 10, y: 10 } });
    check((await q()) === before, 'protect past');
    await btn('Edit track · Hades II').dragTo(btn('Edit track · Forza Horizon 5'), { targetPosition: { x: 15, y: 8 } });
    check((await q()) === '1,2,5,7,3,4,6', 'move future');
    await click('Undo queue change');
    await click('Repeat rotation');
    check(await btn('Redo queue change').isDisabled(), 'edit after undo');
    check((await state()).repeat === false, 'repeat toggle');
    await click('Undo queue change');
    check((await state()).repeat, 'repeat undo');
    await click('Finish by');
    await click('+1h');
    check(await btn('Apply timing').isDisabled(), 'too early');
    await click('+4h');
    check(await btn('Apply timing').isEnabled(), 'enough time');
    await click('Apply timing');
    const timed = await state();
    check(
      timed.queue[1].minutes === 105 && timed.queue[3].minutes === 45 && timed.queue[3].locked,
      'protect current and locked',
    );
    check(timed.queue.slice(2).reduce((n, x) => n + x.minutes, 0) === 135, 'fit pending');
    await click('Saved queues');
    check(await btn('Load…').isDisabled(), 'locked during playback');
    await p.keyboard.press('Escape');
    await click('Edit track · Hades II');
    await field('Track minutes').fill('47');
    await field('Track minutes').press('Enter');
    await click('Mini player');
    await p.setViewportSize({ width: 428, height: 164 });
    await p.locator('.mini-player').waitFor();
    check((await p.locator('.mini-meta strong').innerText()) === 'Cyberpunk 2077', 'player title');
    await click('Pause');
    check((await state()).paused, 'mini pause');
    await click('Unpin window');
    check(await btn('Pin window').isVisible(), 'unpin');
    await click('Resume');
    await click('Next');
    check((await p.locator('.mini-meta strong').innerText()) === 'Forza Horizon 5', 'mini next');
    check(await p.locator('.mini-controls').evaluate((n) => n.getBoundingClientRect().bottom <= innerHeight), 'mini fits');
    await click('Expand player');
    await p.setViewportSize({ width: 1360, height: 855 });
    check((await p.locator('.studio-heading').innerText()) === 'Forza Horizon 5', 'same session');
    await p.locator('.shelf-scroll').evaluate((el) => (el.scrollTop = 192));
    await click('Open theater');
    check(await p.locator('.feature.playing').isVisible(), 'theater playing');
    await p.keyboard.press('Escape');
    check((await p.locator('.studio-heading').innerText()) === 'Forza Horizon 5', 'theater to studio');
    check((await btn('Filter · Available').getAttribute('aria-pressed')) === 'true', 'filter retained');
    check(await p.locator('.shelf-scroll').evaluate((el) => el.scrollTop === 192), 'shelf position retained');
    const divider = p.locator('.desk-divider');
    const width = async () => p.locator('.desk-queue').evaluate((n) => n.clientWidth);
    const original = await width();
    await divider.press('ArrowLeft');
    check((await width()) > original, 'keyboard resize');
    await divider.press('Home');
    check((await width()) === original, 'reset width');
    for (const [w, h] of [
      [840, 580],
      [920, 620],
      [980, 680],
      [1000, 647],
      [1100, 710],
      [1260, 740],
      [1420, 888],
      [1920, 1080],
      [2560, 1440],
    ]) {
      await p.setViewportSize({ width: w, height: h });
      await p.evaluate(() => document.fonts.ready);
      const issues = await p.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect(),
          fails = [];
        const controls = [...document.querySelectorAll('.play-controls button')].map((x) => x.getBoundingClientRect());
        for (let i = 1; i < controls.length; i++)
          if (controls[i - 1].right > controls[i].left + 0.5) fails.push('transport overlap');
        if (controls.at(-1).right > box('.studio-player').right) fails.push('transport clipped');
        if (box('.mast .window-actions').right > innerWidth + 1) fails.push('frame');
        if (box('.desk-queue footer').bottom > innerHeight + 1) fails.push('timing');
        for (const selector of ['.desk-tracks', '.shelf-scroll', '.main', '.queue-sub', '.filter-strip']) {
          const node = document.querySelector(selector);
          if (node.scrollWidth - node.clientWidth > 3) fails.push(selector);
        }
        return fails;
      });
      check(!issues.length, w + '×' + h + ' ' + issues);
    }
    await click('Stop');
    await p.evaluate(() => {
      fixture.s.queue = [];
      fixture.state();
    });
    await p.locator('.starters button').first().click();
    check((await field('Mix source').inputValue()) === 'Favorites', 'favorite starter');
    check((await field('Mix minutes').inputValue()) === '60', 'one hour starter');
    await click('Add mix to queue');
    check((await q()) === '1,4', 'previewed choices');
    check(!(await state()).running, 'no auto launch');
    await click('Undo queue change');
    check((await q()) === '', 'undo starter');
    check(errors.length === 0, errors.join(' | '));
    console.log('PASS ' + checks + ' Studio, queue, clock, window and layout checks');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
