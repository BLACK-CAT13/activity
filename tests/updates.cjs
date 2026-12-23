// Exercise the actual Settings component. Build.ps1 checks the native fetch separately.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 920, height: 650 }, reducedMotion: 'reduce', offline: true });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await page.addInitScript({ path: path.resolve(__dirname, 'desktop-fixture.js') });
    await page.goto(pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname, '../ui'), 'index.html')).href);
    const settings = async (p=page) => {
      await p.getByRole('button', {name:'Settings',exact:true}).click();
      await p.getByRole('button', {name:'Software updates',exact:true}).click();
    };
    const channel = page.getByLabel('Release channel', { exact: true });
    const check = page.locator('[data-check-updates]');
    const review = page.locator('[data-review-update]');
    const result = (status, message, channel = 'stable') =>
      page.evaluate((data) => fixture.send('updateResult', data), { status, message, channel });
    const request = () => page.evaluate(() => fixture.requests.filter((m) => ['checkUpdates', 'reviewUpdate'].includes(m.op)));
    await settings();
    assert.equal(await channel.inputValue(), 'stable');
    assert.deepEqual(await request(), []);
    await check.click();
    assert(await check.isDisabled());
    assert(await channel.isDisabled());
    assert.deepEqual(await request(), [{ op: 'checkUpdates', channel: 'stable' }]);
    await result('available', 'Stale reply', 'beta');
    assert.equal(await review.count(), 0);
    await result('error', 'Check GitHub access');
    await page.getByText('Check GitHub access', { exact: true }).waitFor();
    assert(await check.isEnabled());
    await check.click();
    await result('available', 'Activity 7.0.1 is available.');
    await review.waitFor();
    assert.equal((await request()).length, 2);
    await review.click();
    assert.deepEqual((await request()).at(-1), { op: 'reviewUpdate', channel: 'stable' });
    await result('review', 'Review the update in the separate window.');
    await channel.selectOption('beta');
    assert.equal(await review.count(), 0);
    await check.click();
    await result('ahead', 'Newer than beta', 'beta');
    await page.locator('[data-update-status=ahead]').waitFor();
    await page.reload();
    await settings();
    assert.equal(await channel.inputValue(), 'beta');
    await channel.selectOption('stable');
    await check.click();
    await result('current', 'Already up to date.');
    await page.locator('[data-update-status=current]').waitFor();
    assert.equal(await review.count(), 0);
    assert.deepEqual(errors, []);
    const beta = await browser.newPage({ offline: true });
    const fixtureScript = require('node:fs').readFileSync(path.resolve(__dirname, 'desktop-fixture.js'), 'utf8');
    await beta.addInitScript({ content: fixtureScript + "\nwindow.fixture.s.appVersion = '7.0.0-beta.1';" });
    await beta.goto(page.url());
    await settings(beta);
    assert.equal(await beta.getByLabel('Release channel', { exact: true }).inputValue(), 'beta');
    await beta.close();
    console.log(
      'PASS Settings stable and beta defaults, channel persistence, stale result, retry, read-only check, review and current states',
    );
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
