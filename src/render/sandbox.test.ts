import { dark, light, shared } from '@manjunathhk/design-tokens';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { chromium } from 'playwright';
import { DESIGN_TOKENS_CDN_CSS_URL, DESIGN_TOKENS_CDN_JSON_URL } from '../themes/index.js';

test('built sandbox loads an example offline and exports a 1x PNG', async () => {
  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/build-sandbox.ts'], {
    cwd: fileURLToPath(new URL('../..', import.meta.url)),
  });
  const browser = await chromium.launch({ executablePath: process.env.CARD_BROWSER_PATH });
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    await page.route(/^https?:/, (route) => route.abort());
    await page.goto(pathToFileURL(fileURLToPath(new URL('../../out/sandbox.html', import.meta.url))).href);
    await page.locator('#example').selectOption({ index: 1 });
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
    await page.goto(pathToFileURL(fileURLToPath(new URL('../../out/sandbox.html', import.meta.url))).href);
    await page.waitForFunction(
      () =>
        getComputedStyle(document.body).backgroundColor === 'rgb(1, 2, 3)' &&
        getComputedStyle(document.querySelector('.card.theme-light')!).backgroundColor === 'rgb(171, 205, 239)',
    );
  } finally {
    await browser.close();
  }
});
