import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { brandingFromEnv } from '../branding.js';
import { formatFromPath, parseContent } from '../content.js';
import { FIT_SCRIPT } from '../fit-script.js';
import { capturePdf, capturePng, layoutDocument, openPage, withBrowser } from '../renderer.js';
import { validateCard } from '../validate.js';
import { renderDocument } from '../template.js';

/**
 * Browser-backed tests. They need a Chromium that Playwright can launch:
 * `npm run browser:install`, or point CARD_BROWSER_PATH at an existing binary.
 */

const branding = brandingFromEnv({ CARD_AUTHOR: 'Test Author' });
const browserOptions = { executablePath: process.env.CARD_BROWSER_PATH };

const loadExample = async (name: string) =>
  parseContent(await readFile(new URL(`../../examples/${name}`, import.meta.url), 'utf8'), formatFromPath(name));

function pngSize(png: Buffer): { width: number; height: number } {
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

test('renders every example layout to a 1080 × 1350 PNG, at 2x when asked', async () => {
  const cards = await Promise.all(
    [
      'rabbitmq-idempotency.md',
      'nginx-rate-limit.md',
      'compose-healthchecks.json',
      'angular-inject.md',
      'semantic-tokens.md',
      'theme-switch.json',
    ].map(loadExample),
  );
  await withBrowser(browserOptions, async (browser) => {
    const page = await openPage(browser, 1);
    for (const card of cards) {
      const [fit] = await layoutDocument(page, await renderDocument([card], branding));
      assert.ok(fit.ok, `${card.title}: ${fit.reason}`);
      assert.deepEqual(pngSize(await capturePng(page)), { width: 1080, height: 1350 });
    }
    const retina = await openPage(browser, 2);
    await layoutDocument(retina, await renderDocument([cards[0]], branding));
    assert.deepEqual(pngSize(await capturePng(retina)), { width: 2160, height: 2700 });
  });
});

test('fit loop shrinks long code and reports overflow instead of clipping', async () => {
  const longLine = 'var result = someService.CallSomething(argumentOne, argumentTwo, argumentThree);';
  const shrinks = validateCard({ title: 'T', subtitle: 'S', panels: [{ language: 'csharp', code: longLine }] });
  const overflows = validateCard({
    title: 'T',
    subtitle: 'S',
    panels: [
      {
        language: 'csharp',
        code: Array(18)
          .fill(longLine + longLine)
          .join('\n'),
      },
    ],
  });
  await withBrowser(browserOptions, async (browser) => {
    const page = await openPage(browser, 1);
    const [fit] = await layoutDocument(page, await renderDocument([shrinks], branding));
    assert.ok(fit.ok);
    assert.ok(fit.fontSize < 28 && fit.fontSize >= 18, `shrunk to ${fit.fontSize}`);
    const [bad] = await layoutDocument(page, await renderDocument([overflows], branding));
    assert.equal(bad.ok, false);
    assert.match(bad.reason ?? '', /does not fit at the minimum 18px/);
  });
});

test('several cards become a multi-page PDF', async () => {
  const cards = await Promise.all(
    ['ef-core-n-plus-one.json', 'nginx-rate-limit.md', 'dto-validation.md'].map(loadExample),
  );
  await withBrowser(browserOptions, async (browser) => {
    const page = await openPage(browser, 1);
    const fits = await layoutDocument(page, await renderDocument(cards, branding));
    assert.ok(fits.every((fit) => fit.ok));
    const pdf = await capturePdf(page);
    assert.equal(pdf.toString('ascii', 0, 5), '%PDF-');
    assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)?.length, 3);
  });
});

test('diagram cards route their edges and render to a 1080 × 1350 PNG', async () => {
  const cards = await Promise.all(
    ['background-workers.json', 'cache-aside.json', 'ci-pipeline.json', 'order-states.json', 'retry-decision.json'].map(
      loadExample,
    ),
  );
  await withBrowser(browserOptions, async (browser) => {
    const page = await openPage(browser, 1);
    for (const card of cards) {
      assert.equal(card.kind, 'diagram');
      if (card.kind !== 'diagram') continue;
      const [fit] = await layoutDocument(page, await renderDocument([card], branding));
      assert.ok(fit.ok, `${card.title}: ${fit.reason}`);
      assert.deepEqual(pngSize(await capturePng(page)), { width: 1080, height: 1350 });
      const drawn = await page.evaluate(() => ({
        edges: document.querySelectorAll('.dg-edge').length,
        heads: document.querySelectorAll('.dg-head').length,
        labels: [...document.querySelectorAll('.dg-label-main')].map((text) => text.textContent),
        keys: document.querySelectorAll('.dg-key').length,
      }));
      const { edges, legend } = card.diagram;
      assert.equal(drawn.edges, edges.length);
      assert.equal(
        drawn.heads,
        edges.reduce((sum, edge) => sum + edge.to.length, 0),
      );
      assert.deepEqual(drawn.labels, edges.map((edge) => edge.label).filter(Boolean));
      assert.equal(drawn.keys, legend.length);
    }
    // The sandbox re-runs the fit script on the same card; edges must not double up.
    const last = cards.at(-1)!;
    assert.equal(last.kind, 'diagram');
    await page.evaluate(FIT_SCRIPT);
    assert.equal(await page.locator('.dg-edge').count(), last.kind === 'diagram' ? last.diagram.edges.length : -1);
  });
});

test('a diagram that does not fit fails instead of clipping (AC 7)', async () => {
  const line = 'A long line of explanation that wraps onto several rows inside the node';
  const nodes = Array.from({ length: 10 }, (_, index) => ({
    id: `n${index}`,
    col: (index % 3) + 1,
    row: Math.floor(index / 3) + 1,
    eyebrow: 'Eyebrow',
    title: `Node ${index}`,
    lines: [line.slice(0, 60), line.slice(0, 60), line.slice(0, 60)],
  }));
  const card = validateCard({
    kind: 'diagram',
    title: 'T',
    subtitle: 'S',
    diagram: { legend: [{ id: 'x', label: 'X', tone: 'info' }], nodes, edges: [] },
  });
  await withBrowser(browserOptions, async (browser) => {
    const page = await openPage(browser, 1);
    const [fit] = await layoutDocument(page, await renderDocument([card], branding));
    assert.equal(fit.ok, false);
    assert.match(fit.reason ?? '', /^diagram overflows by \d+px/);

    const edgeLabel = (labelSide?: string) =>
      validateCard({
        kind: 'diagram',
        title: 'T',
        subtitle: 'S',
        diagram: {
          legend: [{ id: 'x', label: 'X', tone: 'info' }],
          nodes: [nodes[2], { ...nodes[5], lines: [] }],
          edges: [{ from: 'n2.bottom', to: 'n5.top', type: 'x', label: 'after five retries', labelSide }],
        },
      });
    const [flipped] = await layoutDocument(page, await renderDocument([edgeLabel()], branding));
    assert.ok(flipped.ok, `a default label flips inward: ${flipped.reason}`);
    const [placed] = await layoutDocument(page, await renderDocument([edgeLabel('right')], branding));
    assert.match(placed.reason ?? '', /the label of diagram\.edges\[0\] leaves the diagram; try labelSide "left"/);
  });
});

test('diagram labels flip inward or report explicit placement beyond the top and bottom', async () => {
  const nodes = Array.from({ length: 8 }, (_, i) => ({
    id: 'n' + i,
    col: 1 + (i % 2),
    row: 1 + Math.floor(i / 2),
    title: 'Node',
    lines: ['First', 'Second', 'Third'],
  }));
  await withBrowser(browserOptions, async (browser) => {
    const page = await openPage(browser, 1);
    const render = async (from: string, to: string, labelSide?: string) => {
      const card = validateCard({
        kind: 'diagram',
        title: 'T',
        subtitle: 'S',
        diagram: {
          legend: [{ id: 'x', label: 'X', tone: 'info' }],
          nodes,
          edges: [{ from, to, type: 'x', label: 'Label', labelSide }],
        },
      });
      const [fit] = await layoutDocument(page, await renderDocument([card], branding));
      return fit;
    };
    const top = await render('n0.top', 'n1.top', 'above');
    assert.match(top.reason ?? '', /diagram\.edges\[0\] leaves the diagram; try labelSide "below"/);
    const bottom = await render('n6.bottom', 'n7.bottom', 'below');
    assert.match(bottom.reason ?? '', /diagram\.edges\[0\] leaves the diagram; try labelSide "above"/);
    const automatic = await render('n0.top', 'n1.top');
    assert.ok(automatic.ok, automatic.reason);
    assert.ok(await page.locator('.dg-label').evaluate((el) => (el as SVGGElement).getBBox().y >= 0));
  });
});

test('renders an embedded circular author avatar in the footer without network access', async () => {
  const card = await loadExample('rabbitmq-idempotency.md');
  const svgAvatar = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="120" height="80" fill="#4f46e5"/></svg>')}`;
  const withAvatar = brandingFromEnv({ CARD_AUTHOR: 'Test Author', CARD_AVATAR_URL: svgAvatar });

  await withBrowser(browserOptions, async (browser) => {
    const page = await openPage(browser, 1);
    const [fit] = await layoutDocument(page, await renderDocument([card], withAvatar));
    assert.ok(fit.ok, fit.reason);
    const metrics = await page.evaluate(() => {
      const img = document.querySelector<HTMLImageElement>('.author-avatar')!;
      const author = document.querySelector<HTMLElement>('.author')!;
      const imgRect = img.getBoundingClientRect();
      const authorRect = author.getBoundingClientRect();
      const style = getComputedStyle(img);
      return {
        complete: img.complete && img.naturalWidth > 0,
        width: imgRect.width,
        height: imgRect.height,
        gap: authorRect.left - imgRect.right,
        centerDelta: Math.abs(imgRect.top + imgRect.height / 2 - (authorRect.top + authorRect.height / 2)),
        borderRadius: style.borderRadius,
        objectFit: style.objectFit,
        objectPosition: style.objectPosition,
      };
    });
    assert.equal(metrics.complete, true);
    assert.equal(metrics.width, 64);
    assert.equal(metrics.height, 64);
    assert.equal(Math.round(metrics.gap), 12);
    assert.ok(metrics.centerDelta <= 1, `expected vertical center alignment, got ${metrics.centerDelta}px`);
    assert.equal(metrics.borderRadius, '50%');
    assert.equal(metrics.objectFit, 'cover');
    assert.equal(metrics.objectPosition, '50% 50%');
    assert.deepEqual(pngSize(await capturePng(page)), { width: 1080, height: 1350 });
  });
});

test('fan-out buses leave room for visible arrowheads at zero and small offsets', async () => {
  const card = await loadExample('background-workers.json');
  assert.equal(card.kind, 'diagram');
  if (card.kind !== 'diagram') return;
  const bus = card.diagram.edges.find((edge) => edge.to.length > 1)!;
  card.diagram.edges = [bus];
  await withBrowser(browserOptions, async (browser) => {
    const page = await openPage(browser, 1);
    for (const offset of [0, 1, 30]) {
      bus.busOffset = offset;
      const [fit] = await layoutDocument(page, await renderDocument([card], branding));
      assert.ok(fit.ok, fit.reason);
      const heads = await page.locator('.dg-head').evaluateAll((paths) =>
        paths.map((path) => {
          const box = path.getBoundingClientRect();
          return box.width * box.height;
        }),
      );
      assert.equal(heads.length, bus.to.length);
      assert.ok(
        heads.every((area) => area > 0),
        'collapsed arrowhead at offset ' + offset,
      );
    }
  });
});

test('illustration cards render cleanly in light and dark themes and export to PNG and PDF', async () => {
  const names = ['git-rebase.json', 'rate-limiting.json', 'sql-joins.json', 'webhooks.json'];
  const cards = await Promise.all(names.map(loadExample));
  await withBrowser(browserOptions, async (browser) => {
    const page = await openPage(browser, 1);
    for (const card of cards) {
      assert.equal(card.kind, 'illustration');
      const [fit] = await layoutDocument(page, await renderDocument([card], branding));
      assert.ok(fit.ok, `${card.title}: ${fit.reason}`);
      assert.deepEqual(pngSize(await capturePng(page)), { width: 1080, height: 1350 });
      const box = await page.evaluate(() => {
        const svg = document.querySelector('.illustration-svg');
        const container = document.querySelector('.illustration');
        if (!svg || !container) return null;
        const s = svg.getBoundingClientRect();
        const c = container.getBoundingClientRect();
        return {
          width: s.width,
          height: s.height,
          clipped: s.right > c.right + 1 || s.bottom > c.bottom + 1,
        };
      });
      assert.ok(
        box && box.width > 0 && box.height > 0 && !box.clipped,
        `${card.title} SVG should fit without clipping`,
      );

      const altTheme = card.theme === 'light' ? 'dark' : 'light';
      const [altFit] = await layoutDocument(page, await renderDocument([{ ...card, theme: altTheme }], branding));
      assert.ok(altFit.ok, `${card.title} (${altTheme}): ${altFit.reason}`);
    }
    const pdfFits = await layoutDocument(page, await renderDocument(cards, branding));
    assert.ok(pdfFits.every((fit) => fit.ok));
    const pdf = await capturePdf(page);
    assert.equal(pdf.toString('ascii', 0, 5), '%PDF-');
    assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)?.length, cards.length);
  });
});
