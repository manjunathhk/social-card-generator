/**
 * Builds the standalone landing page at out/landing.html using the shared
 * @manjunathhk/design-tokens package, self-hosted MK fonts, real source from
 * examples/, and metadata for the pre-rendered sample gallery under sample/.
 *
 *   npm run landing          # writes out/landing.html
 */
import { build } from 'esbuild';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeToHtml } from 'shiki';
import { fontFaceCss } from '../src/fonts.js';
import { parseMarkdown } from '../src/markdown.js';
import { DESIGN_TOKEN_FONTS } from '../src/themes/design-tokens.js';
import { validateCard } from '../src/validate.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LANDING = resolve(ROOT, 'web/landing');
const SANDBOX = resolve(ROOT, 'web/sandbox');
const OUT = resolve(ROOT, 'out/landing.html');

/** Verified Quick Start CLI command from README.md. */
const CLI_COMMAND = 'npx @manjunathhk/social-card-generator my-card.md';

/** Alternating light/dark showcase order (code + diagram + illustration cards). */
const GALLERY_SOURCES = [
  'rabbitmq-idempotency.md',
  'nginx-rate-limit.md',
  'cache-aside.json',
  'background-workers.json',
  'git-rebase.json',
  'rate-limiting.json',
  'compose-healthchecks.json',
  'ef-core-n-plus-one.json',
  'sql-joins.json',
  'webhooks.json',
  'ci-pipeline.json',
  'order-states.json',
  'semantic-tokens.md',
  'theme-switch.json',
  'dto-validation.md',
  'retry-decision.json',
] as const;

type GalleryItem = {
  slug: string;
  title: string;
  kind: 'code' | 'diagram' | 'illustration';
  layout: string;
  theme: string;
  meta: string;
  alt: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

async function loadGalleryItem(fileName: string): Promise<GalleryItem> {
  const slug = fileName.replace(/\.(md|json)$/, '');
  const samplePath = resolve(ROOT, 'sample', `${slug}.png`);
  await access(samplePath);

  const source = await readFile(resolve(ROOT, 'examples', fileName), 'utf8');
  const raw = fileName.endsWith('.md') ? parseMarkdown(source) : JSON.parse(source);
  const card = validateCard(raw);

  const kind = card.kind;
  const layout = card.kind === 'code' ? card.layout : card.kind;
  const theme = card.theme;
  const meta = `${layout} · ${theme}`;
  const headline = card.highlight ? `${card.title}: ${card.highlight}` : card.title;
  const alt = `Example ${theme}-theme ${kind} social card (${layout} layout): ${headline}`;

  return { slug, title: card.title, kind, layout, theme, meta, alt };
}

function renderGalleryCard(item: GalleryItem): string {
  const attrs = [
    'type="button"',
    'class="sample-card"',
    `data-kind="${escapeHtml(item.kind)}"`,
    `data-theme="${escapeHtml(item.theme)}"`,
    `data-title="${escapeHtml(item.title)}"`,
    `data-meta="${escapeHtml(item.meta)}"`,
    `aria-label="Preview ${escapeHtml(item.title)} (${escapeHtml(item.meta)})"`,
  ].join(' ');

  return `<button ${attrs}>
  <span class="sample-card-thumb">
    <img src="./samples/${escapeHtml(item.slug)}.png" alt="${escapeHtml(item.alt)}" width="1080" height="1350" loading="lazy" />
  </span>
  <span class="sample-card-caption">
    <span class="sample-card-title">${escapeHtml(item.title)}</span>
    <span class="sample-card-meta">${escapeHtml(item.meta)}</span>
  </span>
</button>`;
}

const require = createRequire(import.meta.url);
const [fonts, designTokens, controls, heroSource, faviconSvg, template, styles, scriptResult, pkg, galleryItems] =
  await Promise.all([
    fontFaceCss([DESIGN_TOKEN_FONTS]),
    readFile(require.resolve('@manjunathhk/design-tokens/tokens.css'), 'utf8'),
    readFile(require.resolve('@manjunathhk/design-tokens/controls.js'), 'utf8'),
    readFile(resolve(ROOT, 'examples/rabbitmq-idempotency.md'), 'utf8'),
    readFile(resolve(SANDBOX, 'favicon.svg'), 'utf8'),
    readFile(resolve(LANDING, 'index.template.html'), 'utf8'),
    readFile(resolve(LANDING, 'styles.css'), 'utf8'),
    build({
      entryPoints: [resolve(LANDING, 'app.js')],
      bundle: true,
      format: 'iife',
      platform: 'browser',
      target: 'es2022',
      minify: true,
      write: false,
      logLevel: 'warning',
    }),
    readFile(resolve(ROOT, 'package.json'), 'utf8').then((text) => JSON.parse(text) as { version: string }),
    Promise.all(GALLERY_SOURCES.map(loadGalleryItem)),
  ]);

const heroCode = await codeToHtml(heroSource.trimEnd(), {
  lang: 'markdown',
  theme: 'github-dark',
});

const favicon = `data:image/svg+xml,${encodeURIComponent(
  faviconSvg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s+/g, ' ')
    .trim(),
)}`;

const galleryHtml = galleryItems.map(renderGalleryCard).join('\n');

const page = template
  .replace('/*__FAVICON__*/', () => favicon)
  .replace('/*__CONTROLS__*/', () => controls)
  .replace('/*__FONTS__*/', () => fonts)
  .replace('/*__DESIGN_TOKENS__*/', () => designTokens)
  .replace('/*__LANDING_CSS__*/', () => styles)
  .replaceAll('/*__CLI_COMMAND__*/', () => escapeHtml(CLI_COMMAND))
  .replace('/*__HERO_CODE__*/', () => heroCode)
  .replace('/*__GALLERY_CARDS__*/', () => galleryHtml)
  .replace('/*__LANDING_JS__*/', () => scriptResult.outputFiles[0].text)
  .replace('/*__VERSION__*/', () => `v${pkg.version}`);

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, page);
console.log(`Built ${OUT} (${(page.length / 1024).toFixed(0)} KB).`);
