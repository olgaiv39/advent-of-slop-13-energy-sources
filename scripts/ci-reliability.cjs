const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');

const base = process.argv[2];
const selection = process.env.DAY13_SCENARIO;
const storageKey = 'what-keeps-us-going-v1';
const draft = (value, title = '') => ({ values: Array(19).fill(value), title });
const privateTitle = 'Zażółć · Lea\u0301 · 東京 · 🧑🏽‍🎨';
const shareHash = values => '#energy-v1=' + Buffer.from(values.map(value => value + 100)).toString('base64url');
const original = draft(83, privateTitle);
const vector = draft(-37).values;
const state = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey);
const sliders = page => page.locator('[data-source]').evaluateAll(inputs => inputs.map(input => Number(input.value)));

function controls({ key, seed, readFails, clipboard }) {
  if (!/^https?:$/.test(location.protocol)) return;
  const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
  if (seed && !sessionStorage.getItem('day13-synthetic-seed')) {
    set.call(localStorage, key, JSON.stringify(seed));
    sessionStorage.setItem('day13-synthetic-seed', 'on');
  }
  const probe = window.day13Probe = { readFails, writeFails: false, pendingCopy: [], pendingPng: [], cleanup: [] };
  Storage.prototype.getItem = function(name) {
    if (name === key && probe.readFails) {
      probe.readFails = false;
      throw new Error('Synthetic read denial');
    }
    return get.call(this, name);
  };
  Storage.prototype.setItem = function(name, value) {
    if (name === key && probe.writeFails) throw new Error('Synthetic write denial');
    return set.call(this, name, value);
  };
  if (clipboard) Object.defineProperty(navigator, 'clipboard', { value: {
    writeText(text) {
      return new Promise((resolve, reject) => probe.pendingCopy.push({ text, resolve, reject }));
    },
  } });
  const encode = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function(callback, type, ...args) {
    if (!probe.pngMode || this.width < 2000) return encode.call(this, callback, type, ...args);
    const canvas = this;
    if (probe.pngMode === 'fail') {
      probe.pendingPng.push({ canvas, release: () => callback(null) });
      return;
    }
    encode.call(this, blob => {
      probe.pendingPng.push({ canvas, mime: blob.type, release: () => callback(blob) });
    }, type, ...args);
  };
  const make = URL.createObjectURL, revoke = URL.revokeObjectURL;
  probe.created = [];
  probe.revoked = [];
  URL.createObjectURL = blob => {
    const url = make(blob);
    probe.created.push({ url, mime: blob.type });
    return url;
  };
  URL.revokeObjectURL = url => {
    probe.revoked.push(url);
    return revoke(url);
  };
  const timeout = window.setTimeout, cancel = window.clearTimeout;
  let nextHeldSave = -1;
  probe.pendingSaves = new Map();
  window.setTimeout = function(callback, delay, ...args) {
    if (delay === 1800) { probe.cleanup.push(() => callback(...args)); return 0; }
    if (delay === 110 && probe.holdSave) {
      const id = nextHeldSave--;
      probe.pendingSaves.set(id, () => callback(...args));
      return id;
    }
    return timeout.call(this, callback, delay, ...args);
  };
  window.clearTimeout = function(id) {
    if (!probe.pendingSaves.delete(id)) cancel.call(this, id);
  };
}

async function png(download) {
  const bytes = await fs.readFile(await download.path());
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(bytes.subarray(12, 16).toString(), 'IHDR');
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [2400, 3000]);
  return bytes;
}

async function main() {
  assert(base, 'Provide a served Pages-compatible URL');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  const passed = [];
  const run = async (name, check, options = {}) => {
    if (selection && selection !== name) return;
    const touch = options.touch ?? false;
    const context = await browser.newContext({ viewport: touch ? {width:390,height:844} : {width:1440,height:900},
      isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1, acceptDownloads: true,
      reducedMotion: options.motion ?? 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    await page.addInitScript(controls, { key: storageKey, ...options });
    const errors = [];
    context.on('page', opened => opened.on('pageerror', error => errors.push(error.message)));
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(base + (options.suffix ?? ''));
      await check(page, context);
      assert.deepEqual(errors, []);
      passed.push(name);
      console.log('Passed ' + name);
    } finally { await context.close(); }
  };
  const success = (page, message) => page.getByRole('status').getByText(message).waitFor();
  const copyCount = (page, count) => page.waitForFunction(n => day13Probe.pendingCopy.length === n, count);
  const pngCount = (page, count) => page.waitForFunction(n => day13Probe.pendingPng.length === n, count);
  try {
    await run('preview-adoption', async (page, context) => {
      assert.deepEqual(await sliders(page), vector);
      assert.equal(await page.locator('#local-title').inputValue(), '');
      const local = await context.newPage();
      await local.goto(base);
      await page.locator('#reset').tap();
      await page.locator('#local-title').fill('Temporary 🪴');
      assert.deepEqual(await state(local), original);
      await page.locator('#return-portrait').tap();
      assert.deepEqual(await sliders(page), original.values);
      assert.equal(await page.locator('#local-title').inputValue(), privateTitle);
      await page.evaluate(hash => { location.hash = hash; }, shareHash(vector));
      await page.getByText('You’re viewing a shared portrait.', {exact: false}).waitFor();
      await page.locator('#adopt-portrait').tap();
      await page.getByRole('button', {name:'Cancel storage review'}).tap();
      assert.deepEqual(await state(local), original);
      await page.locator('#adopt-portrait').tap();
      await page.locator('#replace-portrait').tap();
      assert.deepEqual(await state(local), draft(-37));
      await page.reload();
      assert.deepEqual(await sliders(page), vector);
      assert.equal(await page.locator('#session-notice').isVisible(), false);
    }, { seed: original, suffix: shareHash(vector), touch:true });

    await run('passive-preview-and-older-tab', async (page, context) => {
      const newer = await context.newPage();
      await newer.goto(base);
      await page.goto('about:blank');
      assert.deepEqual(await state(newer), original);
      const older = await context.newPage();
      await older.goto(base);
      await newer.locator('#reset').click();
      await older.locator('#storage-status').getByText(/changed in another tab/).waitFor();
      await older.goto('about:blank');
      assert.deepEqual(await state(newer), draft(0, privateTitle));
    }, { seed: original, suffix: shareHash(vector) });

    await run('startup-failure-and-explicit-retry', async (page) => {
      await page.locator('#storage-status').getByText(/unavailable/).waitFor();
      await page.locator('#reset').click();
      assert.equal(await page.locator('#retry-portrait').isVisible(), false);
      assert.deepEqual(await state(page), original);
      await page.locator('#review-storage').click();
      await page.locator('#restore-portrait').click();
      assert.deepEqual(await sliders(page), original.values);
      await page.evaluate(() => { day13Probe.writeFails = true; });
      await page.locator('#reset').click();
      await page.locator('#storage-status').getByText(/could not be saved/).waitFor();
      assert.deepEqual(await state(page), original);
      await page.evaluate(() => { day13Probe.holdSave = true; });
      await page.locator('#local-title').fill(privateTitle + ' 🌿');
      await page.evaluate(() => { day13Probe.writeFails = false; });
      await page.locator('#retry-portrait').click();
      assert.deepEqual(await state(page), draft(0, privateTitle + ' 🌿'));
    }, { seed: original, readFails: true });

    await run('replacement-rechecks-and-deletion', async (page, context) => {
      await page.locator('#adopt-portrait').click();
      const other = await context.newPage();
      await other.goto(base);
      await other.evaluate(key => localStorage.removeItem(key), storageKey);
      await page.locator('#review-status').getByText(/Storage changed during this review/).waitFor();
      assert(await page.locator('#replace-portrait').isDisabled());
      await page.getByRole('button', {name:'Cancel storage review'}).click();
      await page.locator('#return-portrait').click();
      await page.locator('#reset').click();
      assert.equal(await state(other), null);
      await page.locator('#review-storage').click();
      await page.evaluate(key => localStorage.setItem(key, '  ' + JSON.stringify({values: Array(19).fill(7),title:'External'})), storageKey);
      await page.locator('#replace-portrait').click();
      assert.match(await page.locator('#review-status').textContent(), /not saved/);
      assert.equal((await state(other)).title, 'External');
      await page.getByRole('button', {name:'Cancel storage review'}).click();
      await page.locator('#review-storage').click();
      await page.evaluate(() => { day13Probe.writeFails = true; });
      await page.locator('#replace-portrait').click();
      assert(await page.locator('#replace-portrait').isDisabled());
      await page.evaluate(() => { day13Probe.writeFails = false; });
      assert.equal((await state(other)).title, 'External');
      await page.getByRole('button', {name:'Cancel storage review'}).click();
      await page.locator('#review-storage').click();
      await page.locator('#replace-portrait').click();
      assert.deepEqual(await state(other), draft(0, privateTitle));
    }, { seed: original, suffix: shareHash(vector) });

    await run('configuration-clipboard-native', async (page, context) => {
      await context.grantPermissions(['clipboard-read','clipboard-write'], { origin: new URL(base).origin });
      const expected = base + shareHash(original.values);
      await page.locator('#share').click();
      assert.equal(await page.locator('#share-url').inputValue(), expected);
      await page.locator('#copy').click();
      await page.waitForFunction(() => document.querySelector('#copy-status').textContent !== '');
      assert.equal(await page.locator('#copy-status').textContent(), 'Configuration link copied.');
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), expected);
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'share');
    }, { seed: original, suffix:'?synthetic=Private%20Text' });

    await run('clipboard-order-and-badge-fallback', async (page) => {
      await page.locator('#share').click();
      await page.locator('#copy').click();
      await copyCount(page, 1);
      await page.keyboard.press('Escape');
      await page.locator('#reset').click();
      await page.locator('#share').click();
      await page.locator('#copy').click();
      assert.equal(await page.evaluate(() => day13Probe.pendingCopy.length), 1);
      await page.evaluate(() => day13Probe.pendingCopy[0].reject(Error('obsolete')));
      await copyCount(page, 2);
      assert.equal(await page.locator('#copy-status').textContent(), '');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'copy');
      assert.equal(await page.evaluate(() => day13Probe.pendingCopy[1].text), base+shareHash(draft(0).values));
      await page.evaluate(() => day13Probe.pendingCopy[1].resolve());
      await success(page, 'Configuration link copied.');
      await page.locator('#copy').click();
      await copyCount(page, 3);
      await page.evaluate(() => day13Probe.pendingCopy[2].reject(Error('current')));
      await success(page, 'Copy the selected link.');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'share-url');
      await page.keyboard.press('Escape');

      const badge = page.locator('advent-badge');
      await badge.getByRole('button', {name:'Share', exact:true}).click();
      const outbound = await badge.locator('.menu a').evaluateAll(anchors => anchors.map(a => a.href));
      assert.equal(outbound.length, 4);
      assert(outbound.every(link => decodeURIComponent(link).includes(base) && !link.includes('synthetic')));
      await badge.getByRole('button', {name:'Copy link',exact:true}).click();
      await copyCount(page, 4);
      await page.evaluate(() => day13Probe.pendingCopy[3].reject(Error('badge denied')));
      await badge.getByText('Copy the selected link.', {exact:true}).waitFor();
      assert(await badge.locator('.copy-fallback').isVisible());
      assert.equal(await badge.getByRole('textbox',{name:'Page link'}).inputValue(), base);
      await badge.getByRole('button', {name:'Copy link',exact:true}).click();
      await copyCount(page, 5);
      await page.keyboard.press('Escape');
      await page.evaluate(() => day13Probe.pendingCopy[4].resolve());
      await badge.getByRole('button', {name:'Share',exact:true}).click();
      assert.equal(await badge.getByRole('button', {name:'Copy link',exact:true}).count(), 1);
    }, { seed: original, clipboard: true, suffix:'?synthetic=not-shared' });

    await run('export-snapshot-cleanup-and-recovery', async page => {
      await page.locator('#download').click();
      await page.locator('input[value="poster"]').check();
      const referenceDownload = page.waitForEvent('download');
      await page.locator('#save-png').click();
      const reference = await referenceDownload;
      assert.equal(reference.suggestedFilename(), 'what-keeps-us-going-poster.png');
      const referenceBytes = await png(reference);
      await page.locator('#download-dialog').waitFor({state:'hidden'});

      await page.evaluate(() => { day13Probe.pngMode = 'hold'; });
      await page.locator('#download').click();
      const delayedDownload = page.waitForEvent('download');
      await page.locator('#save-png').click();
      await pngCount(page, 1);
      await page.keyboard.press('Escape');
      await page.locator('#reset').click();
      await page.locator('#local-title').fill('Different 👋');
      await page.locator('#download').click();
      assert(await page.locator('#save-png').isDisabled());
      await page.locator('input[value="art"]').check();
      await page.evaluate(() => { day13Probe.pngMode = undefined; day13Probe.pendingPng[0].release(); });
      assert.deepEqual(await png(await delayedDownload), referenceBytes, 'Click-time image and title must be retained');
      assert(await page.locator('#download-dialog').isVisible());
      await page.waitForFunction(() => !document.querySelector('#save-png').disabled);
      assert.equal(await page.evaluate(() => day13Probe.pendingPng[0].canvas.width), 0);
      assert.equal(await page.evaluate(() => day13Probe.created[1].mime), 'image/png');

      await page.evaluate(() => { day13Probe.pngMode = 'fail'; });
      await page.locator('#save-png').click();
      await pngCount(page, 2);
      await page.evaluate(() => day13Probe.pendingPng[1].release());
      await success(page, 'The PNG could not be saved. Try again.');
      assert(await page.locator('#save-png').isEnabled());
      await page.evaluate(() => { day13Probe.pngMode = undefined; });
      const retriedDownload = page.waitForEvent('download');
      await page.locator('#save-png').click();
      const retry = await retriedDownload;
      assert.equal(retry.suggestedFilename(), 'what-keeps-us-going-artwork.png');
      assert.notDeepEqual(await png(retry), referenceBytes);
      await page.locator('#download-dialog').waitFor({state:'hidden'});
      await page.evaluate(() => day13Probe.cleanup.forEach(expire => expire()));
      assert.deepEqual(await page.evaluate(() => day13Probe.revoked),
        await page.evaluate(() => day13Probe.created.map(event => event.url)));
    }, { seed: original });

    await run('unsaved-local-draft-and-fullscreen', async page => {
      await page.evaluate(() => { day13Probe.writeFails = true; });
      await page.locator('#reset').click();
      await page.locator('#local-title').fill('Held local draft');
      await page.evaluate(hash => { location.hash = hash; }, shareHash(vector));
      await page.locator('#adopt-portrait').waitFor();
      assert.equal(await page.locator('#local-title').inputValue(), '');
      await page.locator('#return-portrait').click();
      assert.equal(await page.locator('#local-title').inputValue(), 'Held local draft');
      assert.deepEqual(await sliders(page), draft(0).values);
      assert.deepEqual(await state(page), original);
      await page.evaluate(() => {
        let entered = 0;
        const stage = document.querySelector('.stage');
        stage.requestFullscreen = () => {
          entered++;
          window.fullscreenEntries = entered;
          return new Promise((resolve,reject) => { window.rejectFullscreen = reject; });
        };
      });
      await page.locator('#full').click();
      await page.locator('#full').click();
      assert.equal(await page.evaluate(() => window.fullscreenEntries), 1);
      await page.evaluate(() => window.rejectFullscreen(Error('Use the CSS stage fallback')));
      await page.locator('.stage.expanded').waitFor();
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.stage.expanded').count(), 0);
      assert.equal(await page.locator('#full').getAttribute('aria-label'), 'Fullscreen');
    }, { seed: original });

    const setHash = (page, values) => page.evaluate(hash => { location.hash = hash; }, shareHash(values));
    await run('pending-title-before-preview-reload', async page => {
      const latest = 'Latest · ' + privateTitle;
      await page.evaluate(() => { day13Probe.holdSave = true; });
      await page.locator('#local-title').fill(latest);
      assert.equal(await page.evaluate(() => day13Probe.pendingSaves.size), 1);
      assert.equal((await state(page)).title, 'Old');

      await setHash(page, vector);
      await page.locator('#adopt-portrait').waitFor();
      assert.equal(await page.evaluate(() => day13Probe.pendingSaves.size), 0);
      assert.deepEqual(await sliders(page), vector);
      assert.equal(await page.locator('#local-title').inputValue(), '');

      await page.reload();
      assert.deepEqual(await sliders(page), vector);
      await page.locator('#return-portrait').click();
      assert.deepEqual({
        displayed: await page.locator('#local-title').inputValue(),
        saved: await state(page),
      }, { displayed: latest, saved: draft(83, latest) });
    }, { seed: draft(83, 'Old') });

    await run('pending-slider-history-and-consecutive-previews', async page => {
      await page.evaluate(() => { day13Probe.holdSave = true; });
      await page.locator('#source-0').evaluate(input => {
        input.value = '21';
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const saved = { values: [21, ...original.values.slice(1)], title: privateTitle };
      assert.equal(await page.evaluate(() => day13Probe.pendingSaves.size), 1);
      assert.equal((await state(page)).values[0], 83);
      await setHash(page, vector);
      await page.waitForFunction(() => document.querySelector('#source-0').value === '-37');
      assert.deepEqual(await state(page), saved);
      await setHash(page, draft(49).values);
      await page.waitForFunction(() => document.querySelector('#source-0').value === '49');
      await page.goBack();
      await page.waitForFunction(() => document.querySelector('#source-0').value === '-37');
      await page.goBack();
      await page.locator('#adopt-portrait').waitFor({ state: 'hidden' });
      assert.deepEqual(await sliders(page), saved.values);
      await page.goForward();
      await page.locator('#adopt-portrait').waitFor();
      await page.goForward();
      await page.waitForFunction(() => document.querySelector('#source-0').value === '49');
      await page.locator('#local-title').fill('Unsaved shared edit');
      await page.locator('#reset').click();
      assert.deepEqual(await state(page), saved);
      await page.locator('#return-portrait').click();
      assert.equal(await page.locator('#local-title').inputValue(), privateTitle);
      assert.deepEqual(await sliders(page), saved.values);
    }, { seed: original });

    await run('preview-entry-write-denial-and-retry', async page => {
      await page.evaluate(() => { day13Probe.holdSave = day13Probe.writeFails = true; });
      await page.locator('#local-title').fill('Recover after navigation');
      await setHash(page, vector);
      await page.locator('#adopt-portrait').waitFor();
      assert.match(await page.locator('#storage-status').textContent(), /Unsaved edits to your local portrait/);
      assert.deepEqual(await state(page), original);
      await page.locator('#return-portrait').click();
      assert.equal(await page.locator('#local-title').inputValue(), 'Recover after navigation');
      await page.evaluate(() => { day13Probe.writeFails = false; });
      await page.locator('#retry-portrait').click();
      assert.deepEqual(await state(page), draft(83, 'Recover after navigation'));
    }, { seed: original });

    await run('preview-entry-conflict-and-consent', async (page, context) => {
      await page.evaluate(() => { day13Probe.holdSave = true; });
      await page.locator('#local-title').fill('Edited local title');
      const other = await context.newPage();
      await other.goto(base);
      await other.locator('#reset').click();
      await page.locator('#storage-status').getByText(/changed in another tab/).waitFor();
      await page.locator('#review-storage').click();
      assert(await page.locator('#replace-portrait').isEnabled());
      await setHash(page, vector);
      await page.waitForFunction(() => document.querySelector('#source-0').value === '-37');
      assert.match(await page.locator('#review-status').textContent(), /portrait on screen changed.*Unsaved edits to your local portrait/i);
      assert(await page.locator('#replace-portrait').isDisabled());
      assert(await page.locator('#restore-portrait').isDisabled());
      await page.getByRole('button', { name: 'Cancel storage review' }).click();
      assert.match(await page.locator('#storage-status').textContent(), /Unsaved edits to your local portrait/);
      assert.deepEqual(await state(other), draft(0, privateTitle));
      await page.locator('#return-portrait').click();
      assert.equal(await page.locator('#local-title').inputValue(), 'Edited local title');
      assert.deepEqual(await sliders(page), original.values);
      assert.deepEqual(await state(other), draft(0, privateTitle));
    }, { seed: original });

    await run('preview-entry-unreadable-startup', async page => {
      await page.evaluate(() => { day13Probe.holdSave = true; });
      await page.locator('#local-title').fill('Local title held in memory');
      await setHash(page, vector);
      await page.locator('#adopt-portrait').waitFor();
      assert.match(await page.locator('#storage-status').textContent(), /Unsaved edits to your local portrait/);
      assert.deepEqual(await state(page), original);
      await page.locator('#return-portrait').click();
      assert.equal(await page.locator('#local-title').inputValue(), 'Local title held in memory');
      await page.goto('about:blank');
      await page.goto(base);
      assert.deepEqual(await state(page), original);
    }, { seed: original, readFails: true });

    await run('pagehide-saves-only-the-local-draft', async page => {
      assert.equal(await state(page), null);
      await page.evaluate(() => { day13Probe.holdSave = true; });
      await page.locator('#local-title').fill('First-use portrait');
      const first = { values: await sliders(page), title: 'First-use portrait' };
      assert.equal(await page.evaluate(() => day13Probe.pendingSaves.size), 1);
      await page.goto('about:blank');
      await page.goto(base);
      assert.deepEqual(await state(page), first);
      await setHash(page, vector);
      await page.locator('#adopt-portrait').waitFor();
      await page.locator('#local-title').fill('Shared title stays temporary');
      await page.goto('about:blank');
      await page.goto(base);
      assert.deepEqual(await state(page), first);
      assert.equal(await page.locator('#local-title').inputValue(), first.title);
    });

    await run('obsolete-clipboard-success-is-silent', async page => {
      await page.locator('#share').click();
      await page.locator('#copy').click();
      await copyCount(page, 1);
      await page.keyboard.press('Escape');
      await page.locator('#reset').click();
      await page.locator('#share').click();
      await page.locator('#copy').click();
      await page.evaluate(() => day13Probe.pendingCopy[0].resolve());
      await copyCount(page, 2);
      assert.equal(await page.locator('#copy-status').textContent(), '');
      await page.evaluate(() => day13Probe.pendingCopy[1].resolve());
      await success(page, 'Configuration link copied.');
    }, { clipboard: true });

    await run('obsolete-export-failure-is-silent', async page => {
      await page.evaluate(() => { day13Probe.pngMode = 'fail'; });
      await page.locator('#download').click();
      await page.locator('#save-png').click();
      await pngCount(page, 1);
      await page.keyboard.press('Escape');
      await page.locator('#download').click();
      assert(await page.locator('#save-png').isDisabled());
      await page.evaluate(() => day13Probe.pendingPng[0].release());
      await page.waitForFunction(() => !document.querySelector('#save-png').disabled);
      assert(await page.locator('#download-dialog').isVisible());
      assert.equal(await page.locator('#print-status').textContent(), '');
    });

    await run('manual-pause-ownership', async page => {
      await page.locator('#pause').click();
      assert.equal(await page.locator('#pause').getAttribute('aria-pressed'), 'true');
      for (const mode of ['reduce','no-preference']) {
        await page.evaluate(() => {
          window.mediaChanged = new Promise(resolve => matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', resolve, {once:true}));
        });
        await page.emulateMedia({ reducedMotion: mode });
        await page.evaluate(() => window.mediaChanged.then(() => null));
        assert.equal(await page.locator('#pause').getAttribute('aria-pressed'), 'true');
      }
    }, {motion:'no-preference'});

    assert(passed.length > 0, 'No reliability scenario was selected');
    console.log(passed.length + ' Day 13 reliability journeys passed in Chromium ' + browser.version());
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
