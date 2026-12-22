// Browser-level contract for the Player. The desktop tests use the Windows
// bridge and isolated worker processes. This script only uses synthetic data.
const { chromium } = require('playwright'),
  { pathToFileURL } = require('node:url'),
  path = require('node:path'),
  assert = require('node:assert/strict');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const p = await b.newPage({ viewport: { width: 1360, height: 870 }, reducedMotion: 'reduce' });
    const errors = [];
    let checks = 0;
    const check = (v, label) => {
      assert(v, label);
      checks++;
    };
    p.setDefaultTimeout(4200);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await p.addInitScript({ path: path.resolve(__dirname, 'desktop-fixture.js') });
    await p.goto(pathToFileURL(path.resolve(__dirname, '../ui/index.html')).href);
    const button = (name) => p.getByRole('button', { name, exact: true }),
      click = (name) => button(name).click(),
      state = () => p.evaluate(() => fixture.s),
      title = () => p.locator('.play-room h1').innerText(),
      field = (name) => p.getByLabel(name, { exact: true }),
      dock = p.locator('.player-dock');
    await button('Start rotation').waitFor();
    check((await title()) === 'Elden Ring', 'default player');
    check((await p.locator('.game-case').count()) === 5, 'bounded deck');
    check(
      (await p
        .locator('.game-case')
        .first()
        .evaluate((n) => getComputedStyle(n).transitionDuration)) === '0s',
      'motion preference',
    );
    await click('Preview Cyberpunk 2077');
    check(!(await state()).running && (await title()) === 'Cyberpunk 2077', 'no worker while browsing');
    await click('Play from here');
    const first = await state();
    check(first.rotation && first.current === first.queue[1].id, 'selected rotation start');
    await click('Add to favorites');
    check((await state()).favorites.includes(first.current), 'favorite persisted');
    await click('Remove from favorites');
    await click('Extend by 15 minutes');
    check((await state()).duration === 105 * 60, 'extend clock');
    await click('Browse next game');
    check((await state()).current === first.current && (await title()) === 'Hollow Knight', 'browse while live');
    await click('Back to live');
    await click('Explore cycle by time');
    const ruler = p.locator('.cycle-strip');
    const box = await ruler.boundingBox();
    await p.mouse.move(box.x + box.width * 0.94, box.y + 11);
    check((await p.locator('.cycle-tip').innerText()).includes('Red Dead'), 'estimated last segment');
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * 0.23, box.y + 11, { steps: 4 });
    await p.mouse.up();
    check((await title()) === 'Cyberpunk 2077', 'duration-weighted scrubbing');
    await ruler.press('End');
    check(
      (await title()).includes('Red Dead') && (await state()).current === first.current,
      'time strip never starts a worker',
    );
    await ruler.press('ArrowLeft');
    check((await title()) === 'Hades II', 'keyboard schedule');
    await click('Move next');
    check((await state()).queue[2].id === first.queue[4].id, 'bring forward');
    await click('Play now');
    check((await state()).current === first.queue[4].id, 'direct jump');
    await click('Previous game');
    check((await state()).current === first.current, 'previous');
    await click('Show game progress');
    await click('Pause');
    await click('Browse next game');
    check(!(await button('Play now').count()) && (await button('Next').isDisabled()), 'paused guards');
    await click('Back to session');
    await click('Resume');
    await p.locator('.collection-stage').press('ArrowRight');
    check((await title()) === 'Hades II', 'focused arrow navigation');
    const c = await p.locator('.game-case[aria-current]').boundingBox();
    await p.mouse.move(c.x + c.width * 0.55, c.y + 70);
    await p.mouse.down();
    await p.mouse.move(c.x + c.width * 0.55 + 75, c.y + 72, { steps: 5 });
    await p.mouse.up();
    check((await title()) === 'Cyberpunk 2077' && !(await p.locator('dialog[open]').count()), 'drag does not open details');
    await click('Find a game');
    await field('Search all games').fill('forza horzon');
    await click('Play Forza Horizon 5 next');
    check((await state()).queue[2].id === '7|game7.exe', 'play next from search');
    await field('Search all games').fill('Control');
    await click('Add Control to queue');
    check((await state()).queue.at(-1).id === '13|game13.exe', 'append found title');
    await click('View queue (8)');
    await field('Filter play queue').fill('hollow');
    check(await field('Minutes for Hollow Knight').isDisabled(), 'locked duration protected');
    await field('Filter play queue').fill('Control');
    await click('Remove Control');
    check((await state()).queue.length === 7, 'filtered removal');
    await click('Undo');
    check((await state()).queue.length === 8, 'queue undo');
    await click('Redo');
    check((await state()).queue.length === 7, 'queue redo');
    await click('Close dialog');
    await click('Session timer');
    await field('Stop after minutes').fill('0');
    check(await button('Set timer').isDisabled(), 'zero rejected');
    await field('Stop after minutes').fill('1441');
    check(await button('Set timer').isDisabled(), 'over a day rejected');
    await click('60 min');
    await click('Set timer');
    check((await state()).stopPolicy === 'after', 'clock armed');
    await click('Mini player');
    check((await p.locator('.mini-cap').textContent()).includes('Stops at'), 'timer in mini');
    await click('Expand player');
    await click('Session timer');
    await click('Cancel timer');
    check((await state()).stopPolicy === 'off', 'timer cleared');
    await click('Session timer');
    await click('After this game');
    check((await state()).upcoming.length === 0 && (await button('Previous game').isDisabled()), 'game cutoff');
    await click('Finish session');
    check((await state()).endedByTimer && !(await state()).running, 'boundary expiry');
    await click('Browse previous game');
    await click('Play from here');
    await click('Session timer');
    await click('After this cycle');
    await p.evaluate(() => {
      fixture.s.remaining = 1;
      fixture.tick();
    });
    check((await state()).endedByTimer && (await state()).repeat, 'cycle cutoff preserves repeat');
    await click('Start rotation');
    await click('Session timer');
    await click('15 min');
    await click('Set timer');
    await click('Pause');
    await p.evaluate(() => {
      fixture.s.stopAtUtc = Date.now() - 1;
      fixture.tick();
    });
    check(!(await state()).running && (await state()).endedByTimer && !(await state()).paused, 'expiration during pause');
    await click('Start rotation');
    await p.evaluate(() => {
      const s = fixture.s;
      window.chrome.webview.postMessage({
        op: 'jump',
        id: s.queue[2].id,
        revision: s.queueRevision - 1,
        activeId: s.activeQueueId,
      });
    });
    check((await state()).current === first.queue[0].id, 'stale jump rejected');
    await p.evaluate(() => {
      fixture.s.paused = true;
      fixture.s.settings.real = true;
      fixture.s.realGame = 'Another game';
      fixture.state();
    });
    check(
      (await button('Resume').isDisabled()) && (await p.locator('.player-meta').innerText()).includes('Another game'),
      'monitor block explained',
    );
    await click('Stop');
    await p.evaluate(() => {
      fixture.s.queue = [];
      fixture.state();
    });
    await button('Start solo').waitFor();
    check((await p.locator('.game-case').count()) === 5, 'empty suggestions');
    await click('Add to queue');
    await click('Browse next game');
    await click('Add to queue');
    check((await state()).queue.length === 2, 'build by browsing');
    await p.evaluate(() => {
      fixture.s.queue = [];
      fixture.state();
    });
    await click('Start solo');
    await click('Session timer');
    check(!(await button('After this cycle').count()) && !(await button('After this game').count()), 'solo only has clock');
    await click('Set timer');
    await click('Stop');
    check((await state()).stopPolicy === 'off', 'stop disarms');
    await p.evaluate(() => {
      localStorage.setItem('activity-appearance-v7', JSON.stringify({ theme: { text: 120, mode: 'Dark', motion: false } }));
    });
    await p.reload();
    await click('Start rotation');
    await click('Session timer');
    await click('Set timer');
    await p.evaluate(() => {
      fixture.games[0].name = 'A long game name with multiple subtitles and expansions '.repeat(7);
      fixture.send('catalogue', { games: fixture.games });
      fixture.state();
    });
    for (const [width, height] of [
      [840, 580],
      [900, 620],
      [980, 680],
      [990, 680],
      [1100, 720],
      [1120, 710],
      [1241, 760],
      [1330, 780],
      [1360, 870],
      [1440, 900],
      [1920, 1080],
      [2560, 1080],
    ]) {
      await p.setViewportSize({ width, height });
      await p.evaluate(() => document.fonts.ready);
      const issues = await p.evaluate(() => {
        const bounds = (q) => document.querySelector(q).getBoundingClientRect(),
          fails = [];
        for (const [l, r] of [
          ['.dest-main', '.dest-tools'],
          ['.dest-tools', '.status-anchor'],
          ['.room-queue', '.deck-controls'],
          ['.deck-controls', '.sleep-key'],
          ['.wordmark', '.dest-main'],
        ])
          if (bounds(l).right > bounds(r).left + 1) fails.push(l + ' overlaps ' + r);
        if (bounds('.window-actions').right > innerWidth + 1) fails.push('frame');
        if (bounds('.player-dock').bottom > innerHeight) fails.push('player');
        if (bounds('.game-case[data-offset="0"]').bottom > bounds('.playing-title').top) fails.push('cover');
        if (bounds('.playing-title').bottom > bounds('.player-dock').top) fails.push('title');
        const n = document.querySelector('.main');
        if (n.scrollWidth > n.clientWidth + 3 || n.scrollHeight > n.clientHeight + 3)
          fails.push('overflow ' + n.scrollWidth + '×' + n.scrollHeight);
        return fails;
      });
      check(!issues.length, width + '×' + height + ' ' + issues.join(', '));
    }
    check((await dock.isVisible()) && !errors.length, errors.join('\n'));
    console.log('PASS ' + checks + ' player, browsing, queue, timer and layout checks');
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
