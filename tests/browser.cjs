// Run after the real npm build with Playwright installed in the test environment.
// This fixture exercises the browser protocol independently of the WebView2 acceptance gate.
const { chromium } = require('playwright');
const path = require('node:path'),
  { pathToFileURL } = require('node:url'),
  assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  let checks = 0;
  const check = (ok, label) => {
    assert(ok, label);
    checks++;
  };
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 870 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(4000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text());
    });
    await page.addInitScript({ path: path.join(__dirname, 'desktop-fixture.js') });
    await page.goto(pathToFileURL(path.resolve(__dirname, '../ui/index.html')).href);
    const label = (name) => page.getByLabel(name, { exact: true });
    const button = (name) => page.getByRole('button', { name, exact: true });
    const click = async (name) => button(name).click();
    const state = () => page.evaluate(() => fixture.s);
    const field = async (name, value) => label(name).fill(String(value));
    const waitFor = async (f) => page.waitForFunction(f);
    await click('Theater');
    await page.getByText('Up first', { exact: true }).waitFor();
    check((await page.locator('.album').count()) === 6, 'home rail');
    await click('My dashboard');
    check((await page.locator('.widget-frame').count()) === 4, 'dashboard default');
    await click('Customize dashboard');
    await click('Add widget');
    check((await page.locator('.widget-frame').count()) === 5, 'custom widget');
    await label('Add widget').selectOption('quickPlay');
    await click('Add widget');
    check((await page.locator('.quick-game').count()) === 2, 'favorites launch widget');
    await click('Reset layout');
    await click('Done');
    await click('Back home');
    await click('Session status');
    await click('Compact navigation');
    check((await page.locator('.tight-nav').count()) === 1, 'compact');
    await click('Expand navigation');
    await page.keyboard.press('Escape');
    await click('Start rotation');
    await waitFor(() => fixture.s.rotation);
    await click('Library');
    check(await page.locator('.floating.dock').isVisible(), 'persistent controls');
    await click('Pause');
    check((await state()).paused, 'pause');
    await click('Resume');
    await click('Next');
    check((await state()).current === '2|game2.exe', 'advance');
    await click('Rotation');
    await click('Manage Evening');
    check(await button('Load…').isDisabled(), 'profile disabled when running');
    await click('Close');
    await click('Fit time');
    await field('Time budget in minutes', '30');
    check(await button('Apply time budget').isDisabled(), 'invalid budget rejected');
    await field('Time budget in minutes', '121');
    await click('Apply time budget');
    check(
      (await state()).queue.map((g) => g.minutes).join(',') === '60,90,45,26,25,25',
      'budget protects current and locked items',
    );
    await click('Undo');
    check((await state()).queue[3].minutes === 75, 'undo budget');
    await field('Minutes for Cyberpunk 2077', '');
    await field('Minutes for Cyberpunk 2077', 65);
    check((await state()).queue[1].minutes === 90, 'duration waits for commit');
    await label('Minutes for Cyberpunk 2077').press('Escape');
    check((await state()).queue[1].minutes === 90, 'cancel edit');
    await field('Minutes for Cyberpunk 2077', 105);
    await label('Minutes for Cyberpunk 2077').press('Enter');
    check((await state()).queue[1].minutes === 105, 'commit once');
    await click('Queue tools');
    await click('Select all');
    await field('Bulk minutes', 35);
    await click('Set duration (3)');
    check((await state()).queue.map((g) => g.minutes).join(',') === '60,105,45,35,35,35', 'bulk future unlocked');
    await click('Move Hades II to next');
    check((await state()).queue[2].id === '5|game5.exe', 'move next');
    await field('Search queue', 'xxxxxxxxxx');
    await click('Clear search');
    await click('Stop');
    check(!(await state()).running, 'stop');
    await click('Save current');
    await field('Profile name', 'Night');
    await click('Save as new');
    check(await page.getByRole('dialog',{name:'Night'}).isVisible(), 'select created profile');
    await click('Update…');
    await click('Cancel');
    await click('Close');
    await click('Clear queue');
    await click('Confirm clear');
    check(!(await state()).queue.length, 'clear');
    await click('Manage Night');
    await click('Load…');
    await click('Confirm');
    await click('Close');
    check((await state()).queue.length === 6, 'profile load');
    await click('Undo');
    check(!(await state()).queue.length, 'undo profile load');
    await click('Library');
    await click('Filters');
    await label('Game type').selectOption('Installed (Steam)');
    await label('Compatibility or shelf').selectOption('Confirmed');
    check((await page.locator('.games .tile').count()) === 6, 'type and compatibility combine');
    await field('Filter name', 'Test');
    await click('Save filters');
    await click('Reset');
    await click('Test');
    check((await page.locator('.games .tile').count()) === 6, 'recall filters');
    await click('Reset');
    await click('Remove filter Test');
    await click('Close');
    await label('Games per page').selectOption('12');
    await click('Last');
    check((await page.locator('.games .tile').count()) === 8, 'last page');
    await field('Search games', 'cyberpnuk');
    check((await page.locator('.matchCard').count()) === 1, 'typo search');
    check((await label('Go to page').inputValue()) === '1', 'page jump resets');
    await click('Details for Cyberpunk 2077');
    await click('Add to queue');
    await click('Favorite game');
    await page.keyboard.press('Escape');
    check((await state()).favorites.includes('2|game2.exe'), 'favorite from detail');
    await click('Clear search');
    await click('Random selection');
    await field('Random game count', 4);
    await click('Preview selection');
    check((await page.locator('.roll-results>div').count()) === 4, 'random preview');
    await click('Add 4 games');
    check(new Set((await state()).queue.map((x) => x.id)).size === 5, 'unique adds');
    await click('List view');
    await click('Select games');
    await click('Select page');
    await click('Add selected (12)');
    check((await state()).queue.length >= 12, 'bulk add');
    await click('History');
    await field('Search history', 'Cyberpunk');
    check((await page.locator('.logrow').count()) === 1, 'history search');
    await click('Export');
    check(JSON.parse(await label('History JSON').inputValue()).length === 1, 'filtered export');
    await page.keyboard.press('Escape');
    await click('Notes');
    await click('New note');
    await field('Note title', 'First');
    await click('Add note');
    await click('New note');
    await field('Note title', 'Second');
    await click('Add note');
    check((await page.locator('.noteTile').count()) === 2, 'new note distinct');
    await page.locator('.noteTile').filter({ hasText: 'First' }).click();
    await field('Note title', 'Changed');
    await click('Save changes');
    await page.locator('.noteTile').filter({hasText:'Changed'}).click();
    await click('Save as new');
    check((await page.locator('.noteTile').count()) === 3, 'save copy');
    check((await page.locator('.noteTile').filter({ hasText: 'Second' }).count()) === 1, 'unrelated notes intact');
    await click('New note');
    await field('Note details', 'Unfinished draft');
    await page.keyboard.press('Escape');
    await click('History');
    await page.reload();
    await click('Session status');
    await click('Notes');
    check((await label('Note details').inputValue()) === 'Unfinished draft', 'draft survives reload');
    await page.keyboard.press('Escape');
    await click('Resources');
    check((await page.locator('.plotgrid .plot').count()) === 4, 'four live charts');
    await click('Bars');
    check((await page.locator('.plotgrid .plot rect').count())>0,'bar chart samples');
    await click('Lines');
    await page.locator('.sensorDetails summary').click();
    for (const style of ['compact', 'rings', 'details', 'history']) {
      await label('Monitor style').selectOption(style);
      check((await page.locator('.style-' + style + ' .monitor-card').count()) === 4, 'monitor ' + style);
    }
    check((await page.locator('[data-detail=gpu]').innerText()).includes('0 RPM'), 'measured zero');
    await click('Mark baseline');
    check((await page.locator('.baseline-change').count()) === 4, 'resource baseline');
    await click('Clear baseline');
    await click('Appearance');
    await click('Clean light');
    await click('Done');
    await page.reload();
    check((await page.locator('.shell.light').count()) === 1, 'appearance persisted');
    for (const [width, height, text] of [
      [840, 580, 120],
      [980, 680, 120],
      [1360, 870, 100],
      [1920, 1080, 100],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(
        (text) => localStorage.setItem('activity-appearance-v7', JSON.stringify({ theme: { text, mode: 'Dark' } })),
        text,
      );
      await page.reload();
      for (const name of ['Overview', 'Library', 'Favorites', 'Rotation', 'History', 'Resources', 'Notes', 'Settings']) {
        if ((await page.locator('.play-room').count()) && ['Favorites', 'Resources', 'Notes'].includes(name)) {
          await click('Session status');
          await click(name);
        } else if (name === 'Favorites') await page.locator('.shelves').getByRole('button',{name,exact:true}).click();
        else await page.locator('header').getByRole('button', { name, exact: true }).first().click();
        if(name==='Notes'&&await page.locator('dialog.editor[open]').count())await page.keyboard.press('Escape');
        await page.evaluate(() => document.fonts.ready);
        const widths = await page.locator('.main').evaluate((el) => [el.clientWidth, el.scrollWidth]);
        check(widths[1] <= widths[0] + 2, name + ' overflow at ' + width + ' ' + widths.join('/'));
      }
    }
    await page.evaluate(() => {
      fixture.s.queue = [];
      fixture.s.records = [];
      fixture.state();
    });
    await click('Overview');
    await click('Theater');
    check(
      (await page.getByText('Start here', { exact: true }).isVisible()) && (await page.locator('.album').count()) > 0,
      'empty queue suggestions',
    );
    check(!errors.length, errors.join('\n'));
    console.log('PASS ' + checks + ' Chromium checks with an isolated desktop bridge fixture');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
