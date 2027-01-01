import { dark, light, shared } from '@manjunathhk/design-tokens';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test, { before } from 'node:test';
import { chromium } from 'playwright';
import { DESIGN_TOKENS_CDN_CSS_URL, DESIGN_TOKENS_CDN_JSON_URL } from '../themes/index.js';

const sandboxUrl = new URL('../../out/sandbox.html', import.meta.url);
before(() => {
  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/build-sandbox.ts'], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
  });
});
test('built sandbox loads an example offline and exports a 1x PNG', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CARD_BROWSER_PATH });
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    await page.route(/^https?:/, (route) => route.abort());
    await page.goto(sandboxUrl.href);
    await page.locator('#templates').click();
    await page.locator('.template-open').first().click();
    await page.locator('#use-template').click();
    await page.waitForFunction(() => document.querySelector('#s-fit')?.textContent?.includes('Fits'));
    assert.equal(await page.locator('#overflow').isHidden(), true);
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#export-1').click();
    const download = await downloadPromise;
    const png = await readFile(await download.path());
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1350);

    // Line numbers and front-matter fold leave the source text untouched.
    await page.locator('#source-mode').click();
    const before = await page.locator('#source').inputValue();
    const gutterLines = await page.locator('#gutter div').count();
    assert.equal(gutterLines, before.split('\n').length);
    const foldBtn = page.locator('#fold-fm');
    if (await foldBtn.isEnabled()) {
      await foldBtn.click();
      assert.equal(await foldBtn.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.evaluate(() => (document.getElementById('source') as HTMLTextAreaElement).value), before);
      await foldBtn.click();
      assert.equal(await page.locator('#source').inputValue(), before);
    }

    // Ctrl+E exports the 2x PNG.
    const shortcutDownload = page.waitForEvent('download');
    await page.keyboard.press('Control+e');
    const png2 = await readFile(await (await shortcutDownload).path());
    assert.equal(png2.readUInt32BE(16), 2160);

    // Dropping a wrong file type names the accepted types; a .md replaces the source.
    const drop = async (name: string, text: string) =>
      page.evaluate(
        ([n, t]) => {
          const dt = new DataTransfer();
          dt.items.add(new File([t], n));
          document
            .getElementById('editor')!
            .dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
        },
        [name, text],
      );
    await drop('notes.txt', 'x');
    assert.match(await page.locator('#error').innerText(), /\.md or \.json/);
    page.once('dialog', (d) => void d.accept());
    await drop('card.md', '# Dropped\n\n```ts\nconst a = 1;\n```\n');
    await page.waitForFunction(() =>
      (document.getElementById('source') as HTMLTextAreaElement).value.startsWith('# Dropped'),
    );

    // Every button and select is at least 44px tall.
    const short = await page.evaluate(() =>
      [...document.querySelectorAll('button, select')]
        .filter((e) => (e as HTMLElement).offsetParent && e.getBoundingClientRect().height < 43.5)
        .map((e) => e.id || e.textContent),
    );
    assert.deepEqual(short, []);
  } finally {
    await browser.close();
  }
});

test('built sandbox applies CDN tokens.css and tokens.json when reachable', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CARD_BROWSER_PATH });
  try {
    const page = await browser.newPage();
    await page.route(DESIGN_TOKENS_CDN_CSS_URL, (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: ':root { --mk-color-bg: rgb(1, 2, 3); }' }),
    );
    await page.route(DESIGN_TOKENS_CDN_JSON_URL, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          light: { ...light, 'color.bg': '#abcdef' },
          dark: { ...dark, 'color.bg': '#123456' },
          shared,
        }),
      }),
    );
    await page.goto(sandboxUrl.href);
    await page.waitForFunction(
      () =>
        getComputedStyle(document.body).backgroundColor === 'rgb(1, 2, 3)' &&
        getComputedStyle(document.querySelector('.card.theme-light')!).backgroundColor === 'rgb(171, 205, 239)',
    );
  } finally {
    await browser.close();
  }
});

test('Studio keeps mobile and desktop edits in one offline document', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CARD_BROWSER_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 820 }, acceptDownloads: true });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const remote = new Set<string>();
    await page.route(/^https?:/, (route) => {
      remote.add(route.request().url());
      return route.abort();
    });
    await page.goto(sandboxUrl.href);
    assert.equal(await page.locator('script[src],link[rel="modulepreload"]').count(), 0);
    assert.deepEqual(
      await page.locator('link[rel=stylesheet]').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('href'))),
      [DESIGN_TOKENS_CDN_CSS_URL],
    );
    const content = page.locator('[data-sheet="Content"]');
    const close = page.locator('#sheet-close');
    const title = page.getByRole('textbox', { name: 'Title', exact: true });
    await page.locator('#stagebox').click();
    await title.fill('Mobile draft');
    await page.getByRole('img', { name: 'Card preview: Mobile draft' }).waitFor();
    await page.locator('#undo-source').click();
    assert.equal(await title.inputValue(), 'New card');
    await page.locator('#redo-source').click();
    assert.equal(await title.inputValue(), 'Mobile draft');
    await page.locator('#source-mode').click();
    const source = page.locator('#source');
    const markdown = await source.inputValue();
    assert.match(markdown, /Mobile draft/);
    await source.fill('{');
    await page.keyboard.press('Escape');
    await page.locator('#preview-error').waitFor();
    const openExport = page.locator('[data-sheet="Export"]');
    await openExport.click();
    assert.equal(await page.locator('#export-1').isDisabled(), true);
    await close.click();
    await content.click();
    await source.fill(markdown);
    await page.locator('#visual-mode').click();
    await close.click();
    await page.reload();
    await page.getByRole('img', { name: 'Card preview: Mobile draft' }).waitFor();
    for (const name of ['Layout', 'Style', 'Preview']) {
      await page.locator('[data-sheet="' + name + '"]').click();
      await page.getByRole('dialog', { name }).waitFor();
      await page.keyboard.press('Escape');
    }
    await openExport.click();
    const pending = page.waitForEvent('download');
    await page.locator('#export-1').click();
    const file = await readFile(await (await pending).path());
    assert.equal(file.readUInt32BE(16), 1080);
    assert.equal(file.readUInt32BE(20), 1350);
    await close.click();
    await page.locator('[data-sheet="History"]').click();
    await page.locator('.history-item').first().waitFor();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.locator('#phone-sheet').waitFor({ state: 'hidden' });
    assert.equal(await title.inputValue(), 'Mobile draft');
    assert.equal(await content.isVisible(), false);
    assert.equal(await page.locator('#export-1').isVisible(), true);
    assert.equal(await page.locator('#history-list .history-item').count(), 1);
    assert.deepEqual(
      [...remote].filter((url) => ![DESIGN_TOKENS_CDN_CSS_URL, DESIGN_TOKENS_CDN_JSON_URL].includes(url)),
      [],
    );
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('mobile gallery persists favourites and personal templates and guards draft replacement', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CARD_BROWSER_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 820 }, acceptDownloads: true });
    page.setDefaultTimeout(6000);
    await page.route(/^https?:/, (route) => route.abort());
    await page.goto(sandboxUrl.href);
    const click = async (selector: string) => page.locator(selector).click();
    const content = '[data-sheet="Content"]';
    const saved = page.getByRole('img', { name: 'Card preview: Saved draft' });
    await click(content);
    await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Saved draft');
    await saved.waitFor();
    await click('#templates');
    await page.locator('.template-image .card').first().waitFor();
    await page.locator('.template-star').first().click();
    await click('#gallery-save');
    await page.fill('#template-name', 'Weekly card');
    await click('#template-form button[type=submit]');
    const tiles = page.locator('.template-open:visible');
    assert.match(await tiles.innerText(), /Weekly card/);
    await page.reload();
    await saved.waitFor();
    await click(content);
    await click('#templates');
    await page.fill('#gallery-query', 'nginx');
    await page.selectOption('#gallery-layout', 'stack');
    assert.equal(await tiles.count(), 0);
    await page.selectOption('#gallery-layout', 'columns');
    assert.equal(await tiles.count(), 1);
    await page.fill('#gallery-query', '');
    await page.selectOption('#gallery-layout', '');
    await click('[data-collection="favourites"]');
    await tiles.click();
    const replace = async (accept: boolean) => {
      page.once('dialog', (d) => void (accept ? d.accept() : d.dismiss()));
      await click('#use-template');
    };
    await replace(false);
    assert.ok(await page.isVisible('#gallery-detail'));
    assert.ok(await saved.isVisible());
    await replace(true);
    await saved.waitFor({ state: 'hidden' });
    await click(content);
    await click('#templates');
    await click('[data-collection="mine"]');
    await tiles.click();
    await replace(true);
    await saved.waitFor();
    await click('[data-sheet="Export"]');
    const pending = page.waitForEvent('download');
    await click('#export-1');
    const png = await readFile(await (await pending).path());
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1350);
  } finally {
    await browser.close();
  }
});

test('Studio filters, previews and exports diagram templates offline', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CARD_BROWSER_PATH });
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route(/^https?:/, (route) => route.abort());
    await page.goto(sandboxUrl.href);
    await page.click('#templates');
    await page.selectOption('#gallery-layout', 'diagram');
    const diagrams = page.locator('.template-open:visible');
    assert.equal(await diagrams.count(), 5);
    for (const term of ['CI pipeline', 'State machine', 'Decision tree']) {
      await page.fill('#gallery-query', term);
      assert.equal(await diagrams.count(), 1, term);
    }
    await page.locator('.template-image:visible .dg-head').first().waitFor({ state: 'attached' });
    await diagrams.first().click();
    await page.click('#use-template');
    await page.locator('#card-host .dg-head').first().waitFor({ state: 'attached' });
    assert.equal(await page.textContent('#s-count-label'), 'Nodes');
    assert.equal(await page.textContent('#s-warnings'), '');
    const pending = page.waitForEvent('download');
    await page.click('#export-1');
    const png = await readFile(await (await pending).path());
    assert.equal(png.readUInt32BE(16), 1080);
    assert.equal(png.readUInt32BE(20), 1350);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('Studio only exports fitting previews and preserves the draft captured at export', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CARD_BROWSER_PATH });
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    await page.route(/^https?:/, (route) => route.abort());
    await page.goto(sandboxUrl.href);
    await page.click('#source-mode');
    const source = page.locator('#source');
    const controls = '#export-1, #export-2, #copy, #share-card';
    const disabled = () =>
      page.locator(controls).evaluateAll((nodes) => nodes.every((node) => node.matches(':disabled')));
    const ready = () =>
      page.waitForFunction(
        (selector) => [...document.querySelectorAll(selector)].every((node) => node.matches(':enabled')),
        controls,
      );
    await ready();
    const original = await source.inputValue();
    const invalid = original.replace('---', '---\nlayout: invalid');
    // Check synchronously in the input event's task, before the debounce can expire.
    assert.equal(
      await source.evaluate(
        (el: HTMLTextAreaElement, { invalid, controls }) => {
          el.value = invalid;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          document.getElementById('export-1')!.click();
          return [...document.querySelectorAll(controls)].every((node) => node.matches(':disabled'));
        },
        { invalid, controls },
      ),
      true,
    );
    await page.locator('#preview-error').waitFor();
    assert.ok(await disabled());
    await source.fill(original);
    await ready();

    await page.evaluate(() => {
      const api = window.SocialCard;
      const render = api.renderCard;
      api.renderCard = async () => {
        api.renderCard = render;
        throw new Error('Test render failure');
      };
    });
    await source.fill(original + '\n');
    await page
      .getByText(/Test render failure/)
      .first()
      .waitFor({ state: 'attached' });
    assert.ok(await disabled());
    await source.fill(original);
    await ready();

    // Hold the real PNG until a later edit has failed validation.
    await page.evaluate(() => {
      const api = window.SocialCard;
      const capture = api.toBlob;
      const gate = new Promise<void>((resolve) =>
        window.addEventListener('release-png', () => resolve(), { once: true }),
      );
      api.toBlob = async (...args) => {
        const blob = await capture(...args);
        await gate;
        return blob;
      };
    });
    const pending = page.waitForEvent('download');
    await page.click('#export-1');
    await source.fill(original.replace('New card', 'Changed title'));
    await page.waitForFunction(() =>
      document.querySelector('#stagebox')?.getAttribute('aria-label')?.includes('Changed title'),
    );
    assert.ok(await page.isDisabled('#export-1'));
    await source.fill(invalid);
    await page.locator('#preview-error').waitFor();
    await page.evaluate(() => window.dispatchEvent(new Event('release-png')));
    assert.equal((await pending).suggestedFilename(), 'new-card.png');
    assert.ok(await disabled());
    const item = page.locator('.history-item');
    await item.waitFor();
    assert.match(await item.innerText(), /New card/);
    page.once('dialog', (dialog) => void dialog.accept());
    await item.click();
    await ready();
    assert.equal(await source.inputValue(), original);
  } finally {
    await browser.close();
  }
});

test('Studio keeps the phone shell across portrait and landscape without affecting tablet or desktop', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CARD_BROWSER_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route(/^https?:/, (route) => route.abort());
    await page.goto(sandboxUrl.href);
    await page.locator('#stagebox').waitFor();

    const noHorizontalOverflow = async (label: string) => {
      const { scrollWidth, innerWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      assert.ok(scrollWidth <= innerWidth, `${label}: scrollWidth ${scrollWidth} > innerWidth ${innerWidth}`);
    };

    const assertPhoneShell = async (label: string) => {
      assert.equal(await page.locator('#mobile-dock').isVisible(), true, `${label}: mobile dock visible`);
      assert.equal(await page.locator('#stagebox').isVisible(), true, `${label}: preview visible`);
      assert.equal(await page.locator('#studio-links').isVisible(), false, `${label}: desktop links hidden`);
      assert.equal(await page.locator('#card-options').isVisible(), false, `${label}: desktop options hidden`);
      await noHorizontalOverflow(label);
      const shortButtons = await page.evaluate(() =>
        [...document.querySelectorAll('#mobile-dock button, .phone-actions button')]
          .filter((e) => (e as HTMLElement).offsetParent && e.getBoundingClientRect().height < 43.5)
          .map((e) => e.id || e.textContent?.trim()),
      );
      assert.deepEqual(shortButtons, [], `${label}: touch targets >= 44px`);
    };

    const assertDesktopShell = async (label: string) => {
      assert.equal(await page.locator('#mobile-dock').isVisible(), false, `${label}: mobile dock hidden`);
      assert.equal(await page.locator('#studio-links').isVisible(), true, `${label}: desktop links visible`);
      assert.equal(await page.locator('#card-options').isVisible(), true, `${label}: desktop options visible`);
      assert.equal(await page.locator('#phone-sheet').isVisible(), false, `${label}: phone sheet hidden`);
      await noHorizontalOverflow(label);
    };

    // Portrait phone (light theme default).
    await assertPhoneShell('portrait light');

    // Open Settings sheet, rotate to landscape, verify sheet stays open and shell stays mobile.
    await page.locator('[data-sheet="Settings"]').click();
    await page.getByRole('dialog', { name: 'Settings' }).waitFor();
    await page.setViewportSize({ width: 844, height: 390 });
    await page.getByRole('dialog', { name: 'Settings' }).waitFor({ state: 'visible' });
    await noHorizontalOverflow('landscape settings sheet');

    // Toggle dark theme in Settings and check both landscape and portrait.
    await page
      .locator('#phone-sheet .theme-switch button[aria-label="Dark"], #phone-sheet .theme-switch button')
      .last()
      .click();
    await page.keyboard.press('Escape');
    await page.locator('#phone-sheet').waitFor({ state: 'hidden' });
    await assertPhoneShell('landscape dark');

    // Verify Help and Content sheets open cleanly in landscape.
    await page.locator('[data-sheet="Help"]').click();
    await page.getByRole('dialog', { name: 'Help' }).waitFor();
    await page.keyboard.press('Escape');

    await page.locator('[data-sheet="Content"]').click();
    await page.getByRole('dialog', { name: 'Content' }).waitFor();
    await noHorizontalOverflow('landscape content sheet');
    await page.keyboard.press('Escape');

    // Rotate back to portrait in dark theme.
    await page.setViewportSize({ width: 390, height: 844 });
    await assertPhoneShell('portrait dark');

    // Wide phone landscape (> 900px) should also stay in phone shell.
    await page.setViewportSize({ width: 932, height: 430 });
    await assertPhoneShell('wide landscape dark');

    // Tablet and desktop must keep the non-phone layout.
    await page.setViewportSize({ width: 768, height: 1024 });
    await assertDesktopShell('tablet');

    await page.setViewportSize({ width: 1440, height: 900 });
    await assertDesktopShell('desktop');
  } finally {
    await browser.close();
  }
});
