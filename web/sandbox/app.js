import { setupGallery } from './gallery.js';
import { element as $ } from './dom.js';
import { detectFormat, loadRaw } from './editor/source-sync.js';
import { setupVisual } from './editor/visual-editor.js';
import { setupSource } from './editor/source-editor.js';

import { setupNavigation } from './mobile/navigation.js';
import { store, watchDraft } from './services/drafts.js';
import { HistoryStore } from './services/history.js';
import { setupExport } from './services/export.js';
const SC = window.SocialCard;
const source = $('source'),
  errorBox = $('error'),
  overflowBox = $('overflow');

const editorEl = $('editor');
const { applyVisual } = setupSource({
  source,
  refreshVisual: () => visualEditor.refreshVisual(),
  render,
  schedule,
  saveDraft: () => saveDraft(),
});
const ACCEPTED = /\.(md|json)$/i;
const confirmReplace = () => {
  const v = source.value;
  return (
    v.trim() === '' ||
    v === NEW_CARD_TEMPLATE ||
    v === cleanSource ||
    confirm('Replace the current source? Unsaved edits will be lost.')
  );
};
editorEl.addEventListener('dragover', (e) => {
  e.preventDefault();
  editorEl.classList.add('drop');
});
editorEl.addEventListener('dragleave', (e) => {
  if (!editorEl.contains(e.relatedTarget)) editorEl.classList.remove('drop');
});
editorEl.addEventListener('drop', async (e) => {
  e.preventDefault();
  editorEl.classList.remove('drop');
  await loadCardFile(e.dataTransfer?.files[0]);
});
$('import-card').addEventListener('click', () => $('card-file').click());
$('card-file').addEventListener('change', (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  void loadCardFile(file);
});
async function loadCardFile(file) {
  if (!file) return;
  if (!ACCEPTED.test(file.name)) {
    errorBox.textContent = '“' + file.name + '” can’t be loaded: choose a .md or .json file.';
    errorBox.hidden = false;
    return;
  }
  if (!confirmReplace()) return;
  let contents;
  try {
    contents = await file.text();
  } catch {
    errorBox.textContent = 'Unable to read the selected file.';
    errorBox.hidden = false;
    return;
  }
  source.value = cleanSource = contents;
  visualEditor.resetPanel();
  visualEditor.refreshVisual();
  editingHint.hidden = true;
  editingHint.textContent = '';
  render();
}
const stage = $('stage'),
  stagebox = $('stagebox'),
  host = $('card-host');
const brandIds = {
  author: 'b-author',
  avatar: 'b-avatar',
  website: 'b-website',
  series: 'b-series',
  footer: 'b-footer',
  issue: 'b-issue',
  linkedin: 'b-linkedin',
  twitter: 'b-twitter',
  credit: 'b-credit',
};
const envKeys = {
  author: 'CARD_AUTHOR',
  avatar: 'CARD_AVATAR_URL',
  website: 'CARD_WEBSITE',
  series: 'CARD_SERIES',
  footer: 'CARD_FOOTER_MARK',
  issue: 'CARD_ISSUE_LABEL',
  linkedin: 'CARD_LINKEDIN',
  twitter: 'CARD_TWITTER',
  credit: 'CARD_CREDIT',
};
const brandingFields = {
  author: 'author',
  avatar: 'avatarUrl',
  website: 'website',
  series: 'series',
  footer: 'footerMark',
  issue: 'issueLabel',
  linkedin: 'linkedin',
  twitter: 'twitter',
  credit: 'credit',
};
const NEW_CARD_TEMPLATE = [
  '---',
  'title: New card',
  'subtitle: Replace this with your own subtitle.',
  'tags: []',
  '---',
  '',
  '## Example',
  '```typescript',
  'const example = true;',
  '```',
  '',
].join('\n');
let lastCard = null;
// The source as last loaded or exported; "New card" asks before discarding anything that differs from it.
let cleanSource = NEW_CARD_TEMPLATE;

// Card CSS: fonts + layout + every theme, once.
// The card CSS is written for a document that is nothing but cards, so its
// page-level rules (html/body/@page) are dropped before it joins this page.
const cardOnlyCss = SC.baseCss.replace(/^(html, body|body|@page)\s*\{[^}]*\}\s*$/gm, '');
const style = document.createElement('style');
document.head.appendChild(style);
const FONT_CSS = SC.FONT_CSS;
function syncCardStylesheet() {
  const themeCss = SC.THEME_NAMES.filter((n) => n !== 'custom')
    .map((n) => SC.getTheme(n).css)
    .join('\n');
  style.textContent = FONT_CSS + '\n' + cardOnlyCss + '\n' + themeCss + '\n#stage .card{break-after:auto}';
}
syncCardStylesheet();

$('langs-list').textContent = SC.SANDBOX_LANGUAGES.join(', ');

// The app theme switch in the header needs no code here: controls.js, inlined in <head>, handles it.

const savedSource = store.get('scs:source');
source.value = cleanSource = savedSource ?? NEW_CARD_TEMPLATE;

const saveDraft = watchDraft(source);
try {
  const b = JSON.parse(store.get('scs:branding') || '{}');
  for (const k in brandIds) if (b[k]) $(brandIds[k]).value = b[k];
} catch {}

function brandingValues() {
  const values = {};
  for (const k in brandIds) values[k] = $(brandIds[k]).value;
  return values;
}
function branding() {
  const values = brandingValues();
  store.set('scs:branding', JSON.stringify(values));
  const env = {};
  for (const k in brandIds) if (values[k].trim()) env[envKeys[k]] = values[k];
  return SC.brandingFromEnv(env);
}
let avatarCache = { url: '', dataUrl: '', warning: '' };
async function resolveBranding() {
  const base = branding();
  if (!base.author || !base.avatarUrl) {
    avatarCache = { url: '', dataUrl: '', warning: '' };
    return base.avatarUrl ? { ...base, avatarUrl: '' } : base;
  }
  if (avatarCache.url !== base.avatarUrl) {
    const url = base.avatarUrl;
    let warning = '';
    const dataUrl = await SC.fetchAvatarDataUrl(url, (message) => {
      warning = message;
    });
    if (brandingValues().avatar.trim() === url) {
      avatarCache = { url, dataUrl, warning };
      if (warning) toast(warning);
    }
    return { ...base, avatarUrl: dataUrl };
  }
  return { ...base, avatarUrl: avatarCache.dataUrl };
}
function cachedBranding() {
  const base = branding();
  if (!base.author || !base.avatarUrl) return base.avatarUrl ? { ...base, avatarUrl: '' } : base;
  return { ...base, avatarUrl: avatarCache.url === base.avatarUrl ? avatarCache.dataUrl : '' };
}
// When served by server/index.ts, the container's own branding env vars (set when it
// was created) come back from api/branding. They fill in only the fields the visitor
// hasn't already set \u2014 via a saved localStorage value or by typing \u2014 never overriding
// a value already on the page. Opened without a server (a plain file, or a claude.ai
// artifact), the fetch fails and every field is left exactly as it was.
// Every API path here is relative (no leading slash): the page can be reverse-proxied
// under a subpath (e.g. example.com/social-card/) and still resolve requests against
// its own base URL instead of the domain root.
async function applyServerBranding() {
  try {
    const r = await fetch('api/branding', { signal: AbortSignal.timeout(800) });
    if (!r.ok) return;
    const { branding: defaults } = await r.json();
    for (const k in brandIds) {
      const el = $(brandIds[k]);
      const value = defaults[brandingFields[k]];
      if (!el.value && value) el.value = value;
    }
  } catch {}
}
// Layout and theme overrides, applied to the raw object before validation so
// layout rules (panel counts, line limits) are checked against the override.
// A labelled segmented control (radio group): value get/set like a <select>; onChange fires for user picks only.
function segmented(root, options, onChange) {
  let current = '';
  const buttons = options.map(([value, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.textContent = label;
    b.dataset.value = value;
    b.addEventListener('click', () => {
      if (control.value !== value) {
        control.value = value;
        onChange();
      }
    });
    b.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = buttons[(buttons.indexOf(b) + step + buttons.length) % buttons.length];
      control.value = next.dataset.value;
      next.focus();
      onChange();
    });
    root.appendChild(b);
    return b;
  });
  const control = {
    get value() {
      return current;
    },
    set value(v) {
      current = buttons.some((b) => b.dataset.value === v) ? v : '';
      for (const b of buttons) {
        const on = b.dataset.value === current;
        b.setAttribute('aria-checked', String(on));
        b.tabIndex = on ? 0 : -1;
      }
    },
  };
  control.value = '';
  return control;
}
const palette = $('palette');
const layoutSel = segmented(
  $('layout-sel'),
  [
    ['', 'Use card setting'],
    ['stack', 'Stack'],
    ['columns', 'Columns'],
    ['grid', 'Grid'],
  ],
  () => {
    store.set('scs:layout', layoutSel.value);
    render();
  },
);
const themeSel = segmented(
  $('theme-sel'),
  [['', 'Use card setting'], ...SC.THEME_NAMES.map((n) => [n, n[0].toUpperCase() + n.slice(1)]), ['custom', 'Custom…']],
  () => {
    store.set('scs:theme', themeSel.value);
    palette.hidden = themeSel.value !== 'custom';
    render();
  },
);

const { sheet, panel, dismissSheet, fitScale } = setupNavigation({
  source,
  editorEl,
  stage,
  stagebox,
  layoutSel,
  themeSel,
  palette,
  refreshHistory,
  canExport: () => exportReady,
});

layoutSel.value = store.get('scs:layout') || '';
themeSel.value = store.get('scs:theme') || '';
palette.hidden = themeSel.value !== 'custom';

// Custom theme: four colours plus the code palette, expanded into the full
// variable contract that src/themes/base.ts reads.
const pIds = { bg: 'p-bg', fg: 'p-fg', accent: 'p-accent', panel: 'p-panel', code: 'p-code' };
try {
  const saved = JSON.parse(store.get('scs:palette') || '{}');
  for (const k in pIds)
    if (saved[k] !== undefined) {
      const el = $(pIds[k]);
      if (el.type === 'checkbox') el.checked = saved[k];
      else el.value = saved[k];
    }
} catch {}
const customStyle = document.createElement('style');
document.head.appendChild(customStyle);
function paletteValues() {
  const v = {};
  for (const k in pIds) {
    const el = $(pIds[k]);
    v[k] = el.type === 'checkbox' ? el.checked : el.value;
  }
  return v;
}
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const c = [16, 8, 0]
    .map((s) => ((n >> s) & 255) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function customThemeCss(p) {
  const mix = (a, pct, b) => `color-mix(in srgb, ${a} ${pct}%, ${b})`;
  const darkPanel = luminance(p.panel) < 0.35;
  const onPanel = darkPanel ? '#ffffff' : p.fg; // colour to mix towards for text on the panel
  const typeCss =
    SC.THEMES.light.css.match(
      /--font-display:[^;]+;\s*--font-sans:[^;]+;\s*--font-mono:[^;]+;\s*--h1-weight:[^;]+;\s*--h1-tracking:[^;]+;/,
    )?.[0] ?? '';
  return `.theme-custom {
  --bg: ${p.bg}; --fg: ${p.fg}; --muted: ${mix(p.fg, 62, p.bg)}; --muted-2: ${mix(p.fg, 35, p.bg)};
  --accent: ${p.accent}; --accent-title: ${p.accent}; --rule: ${mix(p.fg, 18, p.bg)};
  --panel: ${p.panel}; --panel-border: ${mix(onPanel, darkPanel ? 8 : 12, p.panel)}; --panel-shadow: none;
  --panel-header-bg: ${darkPanel ? 'transparent' : mix(onPanel, 6, p.panel)}; --panel-header-fg: ${mix(onPanel, darkPanel ? 60 : 70, p.panel)}; --panel-rule: ${mix(onPanel, 14, p.panel)};
  --line-highlight: ${mix(p.accent, darkPanel ? 14 : 11, p.panel)}; --underline: #d9534f; --notes-fg: ${mix(onPanel, 84, p.panel)};
  --info: ${darkPanel ? '#60a5fa' : '#1d4ed8'}; --good: ${darkPanel ? '#99ffe4' : '#66800b'}; --bad: ${darkPanel ? '#ff8080' : '#af3029'}; --badge-fg: ${darkPanel ? p.panel : p.bg};
  ${typeCss} --panel-radius: 8px;
}`;
}
function customTheme(p) {
  return {
    name: 'custom',
    description: 'Sandbox custom theme',
    shikiTheme: p.code,
    fonts: SC.THEMES.light.fonts,
    css: customThemeCss(p),
  };
}
function applyCustomTheme() {
  const p = paletteValues();
  store.set('scs:palette', JSON.stringify(p));
  SC.THEMES.custom = customTheme(p);
  if (!SC.THEME_NAMES.includes('custom')) SC.THEME_NAMES.push('custom');
  customStyle.textContent = SC.THEMES.custom.css;
}
applyCustomTheme();
for (const k in pIds)
  $(pIds[k]).addEventListener('input', () => {
    applyCustomTheme();
    schedule();
  });
$('p-copy').addEventListener('click', async () => {
  const p = paletteValues();
  const ts = `import type { Theme } from './types.js';\n\n/** Generated in the sandbox; rename and register it in src/themes/index.ts. */\nexport const custom: Theme = {\n  name: 'custom',\n  description: 'Describe the look here.',\n  shikiTheme: '${p.code}',\n  fonts: [/* copy the fonts array from src/themes/design-tokens.ts */],\n  css: /* css */ \`\n${customThemeCss(p)}\n\`,\n};\n`;
  try {
    await navigator.clipboard.writeText(ts);
    toast('Copied src/themes/custom.ts to the clipboard');
  } catch {
    toast('Clipboard is not available here.');
  }
});

const editingHint = $('editing-hint');

async function refreshHistory() {
  let records;
  try {
    records = await HistoryStore.list();
  } catch (e) {
    toast(e.message);
    return;
  }
  const list = $('history-list'),
    empty = $('history-empty');
  $('history-count').textContent = records.length + (records.length === 1 ? ' saved' : ' saved');
  $('history-note').hidden = !records.length;
  if (!records.length) {
    list.hidden = true;
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  list.hidden = false;
  list.replaceChildren();
  for (const record of records.slice(0, 60)) {
    const tile = document.createElement('div');
    tile.className = 'history-item';
    tile.tabIndex = 0;
    tile.role = 'button';
    const img = document.createElement('img');
    img.src = HistoryStore.imageUrl(record);
    img.loading = 'lazy';
    img.alt = '';
    const title = document.createElement('span');
    title.className = 'history-title';
    title.textContent = record.title || 'Untitled';
    const del = document.createElement('button');
    del.className = 'history-del';
    del.type = 'button';
    del.textContent = '✕';
    del.setAttribute('aria-label', 'Delete from history');
    tile.append(img, title, del);
    const open = () => openHistory(record.id);
    tile.addEventListener('click', open);
    tile.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open();
      }
    });
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      removeHistory(record.id);
    });
    list.appendChild(tile);
  }
}

async function openHistory(id) {
  const record = await HistoryStore.get(id);
  if (!record) {
    toast('That card is no longer available.');
    refreshHistory();
    return;
  }
  if (!confirmReplace()) return;
  if (sheet.open) dismissSheet();
  source.value = cleanSource = record.source;
  visualEditor.resetPanel();
  visualEditor.refreshVisual();
  saveDraft();
  layoutSel.value = record.layout || '';
  themeSel.value = record.theme || '';
  store.set('scs:layout', layoutSel.value);
  store.set('scs:theme', themeSel.value);
  palette.hidden = themeSel.value !== 'custom';
  if (themeSel.value === 'custom' && record.customPalette) {
    for (const k in pIds) if (record.customPalette[k] !== undefined) $(pIds[k]).value = record.customPalette[k];
    applyCustomTheme();
  }
  for (const k in brandIds)
    if (record.branding && record.branding[k] !== undefined) $(brandIds[k]).value = record.branding[k];
  editingHint.textContent =
    'Editing "' + (record.title || 'Untitled') + '" from history — Export saves this as a new entry.';
  editingHint.hidden = false;
  render();
}

async function removeHistory(id) {
  if (!confirm('Delete this card from history? This cannot be undone.')) return;
  try {
    await HistoryStore.remove(id);
  } catch (e) {
    toast(e.message);
  }
  refreshHistory();
}

// Capture the same draft as the preview before rasterisation yields to edits.
function prepareHistory(scale) {
  const metadata = {
    title: (lastCard?.title || 'Untitled').slice(0, 200),
    format: detectFormat(source.value),
    source: source.value,
    layout: layoutSel.value,
    theme: themeSel.value,
    customPalette: themeSel.value === 'custom' ? paletteValues() : undefined,
    branding: brandingValues(),
    scale,
    width: 1080 * scale,
    height: 1350 * scale,
  };
  return async (blob) => {
    try {
      await HistoryStore.save(metadata, blob);
      refreshHistory();
    } catch (e) {
      toast('History not saved: ' + e.message);
    }
  };
}

$('new-card').addEventListener('click', () => {
  if (source.value !== cleanSource && !confirm('Start a new card? Your unsaved edits to this one will be lost.'))
    return;
  cleanSource = NEW_CARD_TEMPLATE;
  source.value = NEW_CARD_TEMPLATE;
  saveDraft();
  // A custom theme the user chose stays the app's theme; every other choice resets to "Use card setting".
  layoutSel.value = '';
  store.set('scs:layout', '');
  if (themeSel.value !== 'custom') {
    themeSel.value = '';
    store.set('scs:theme', '');
  }
  palette.hidden = themeSel.value !== 'custom';
  editingHint.hidden = true;
  editingHint.textContent = '';
  render();

  visualEditor.newCard();
});

let timer;
let renderToken = 0;
let exportReady = false;
function allowExport(ready) {
  exportReady = ready;
  for (const id of ['export-1', 'export-2', 'copy', 'share-card']) {
    const button = $(id);
    button.disabled = !ready || button.hasAttribute('aria-busy');
  }
  const expand = document.querySelector('[data-sheet="Preview"]');
  expand.disabled = !ready;
  if (ready && sheet.open && $('sheet-title').textContent === 'Export') $('sheet-feedback').textContent = '';
}
function schedule() {
  ++renderToken;
  allowExport(false);
  clearTimeout(timer);
  timer = setTimeout(render, 250);
}
function renderError(token, error) {
  if (token !== renderToken) return;
  errorBox.textContent = error.message;
  errorBox.hidden = false;
  $('preview-error').textContent = 'Check Content, Layout or Style. ' + error.message;
  $('preview-error').hidden = false;
  $('s-fit').textContent = 'Invalid';
  $('s-fit').className = 'chip fit-bad';
  overflowBox.hidden = true;
  $('card-look').textContent = 'Preview unavailable';
  if (sheet.open && !panel.contains(errorBox)) toast(error.message);
}

async function render() {
  clearTimeout(timer);
  allowExport(false);
  const token = ++renderToken;
  const text = source.value;
  saveDraft();
  const format = detectFormat(text);
  let card;
  const warnings = [];
  try {
    const raw = loadRaw(text, format, warnings);
    if (layoutSel.value && raw.kind !== 'diagram' && raw.kind !== 'illustration') raw.layout = layoutSel.value;
    if (themeSel.value) raw.theme = themeSel.value;
    card = SC.validateCard(raw, warnings);
  } catch (e) {
    renderError(token, e);
    return;
  }
  let html;
  try {
    const resolved = await resolveBranding();
    if (token !== renderToken) return;
    if (avatarCache.warning && !resolved.avatarUrl && branding().author && branding().avatarUrl) {
      warnings.push(avatarCache.warning);
    }
    html = await SC.renderCard(card, resolved);
  } catch (e) {
    renderError(token, e);
    return;
  }
  if (token !== renderToken) return;
  errorBox.hidden = true;
  $('preview-error').hidden = true;
  const diagram = card.kind === 'diagram';
  const illustration = card.kind === 'illustration';
  const layout = diagram ? 'diagram' : illustration ? 'illustration' : card.layout;
  $('card-look').textContent = layout + ' · ' + card.theme;
  if (sheet.open && $('sheet-feedback')) $('sheet-feedback').textContent = '';
  lastCard = card;
  stagebox.setAttribute('aria-label', 'Card preview: ' + card.title);
  host.innerHTML = html;
  stage.style.transform = 'none';
  let fit;
  try {
    fit = (0, eval)(SC.FIT_SCRIPT)[0];
  } finally {
    fitScale();
  }
  $('s-layout').textContent = layout;
  $('s-theme').textContent = card.theme;
  $('s-count-label').textContent = diagram ? 'Nodes' : illustration ? 'Body' : 'Panels';
  $('s-panels').textContent = diagram ? card.diagram.nodes.length : illustration ? 'SVG' : card.panels.length;
  $('s-font').textContent = diagram || illustration ? '—' : fit.fontSize + 'px';
  $('s-warnings').textContent = warnings.join(' · ');
  const fitEl = $('s-fit');
  if (fit.ok) {
    fitEl.textContent = 'Fits';
    fitEl.className = 'chip fit-ok';
    overflowBox.hidden = true;
  } else {
    fitEl.textContent = 'Overflow';
    fitEl.className = 'chip fit-bad';
    overflowBox.textContent = 'The CLI would refuse this card: ' + fit.reason + '.';
    overflowBox.hidden = false;
  }
  allowExport(fit.ok);
  if (!fit.ok && sheet.open) toast(overflowBox.textContent);
}

$('status-toggle').addEventListener('click', () => {
  const details = $('status-details'),
    open = details.hidden;
  details.hidden = !open;
  $('status-toggle').setAttribute('aria-expanded', String(open));
});

setupGallery({
  css: cardOnlyCss,
  branding: cachedBranding,
  customTheme,
  current: () =>
    exportReady
      ? {
          source: source.value,
          layout: layoutSel.value,
          theme: themeSel.value,
          palette: lastCard.theme === 'custom' ? paletteValues() : undefined,
        }
      : null,
  load(item) {
    const edited = source.value.trim() !== '' && source.value !== NEW_CARD_TEMPLATE;
    if (
      (edited || layoutSel.value || themeSel.value) &&
      !confirm('Replace the current card and styling with this template?')
    )
      return false;
    if (sheet.open) dismissSheet();
    source.value = cleanSource = item.source;
    visualEditor.resetPanel();
    visualEditor.refreshVisual();
    layoutSel.value = item.layout;
    themeSel.value = item.theme;
    store.set('scs:layout', layoutSel.value);
    store.set('scs:theme', themeSel.value);
    palette.hidden = themeSel.value !== 'custom';
    if (item.palette) {
      for (const key in pIds) $(pIds[key]).value = item.palette[key];
      applyCustomTheme();
    }
    editingHint.hidden = true;
    editingHint.textContent = '';
    render();
    return true;
  },
});
for (const k in brandIds) $(brandIds[k]).addEventListener('input', schedule);

// Export.
function toast(msg) {
  if (sheet.open && $('sheet-feedback')) {
    $('sheet-feedback').textContent = msg;
    return;
  }
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2200);
}

setupExport({
  stage,
  host,
  fitScale,
  toast,
  prepareHistory,
  markClean: () => {
    cleanSource = source.value;
  },
  state: {
    get card() {
      return lastCard;
    },
    get ready() {
      return exportReady;
    },
    get revision() {
      return renderToken;
    },
  },
});

async function applyCdnThemes() {
  const { source } = await SC.refreshDesignTokenThemes();
  if (source !== 'cdn') return;
  syncCardStylesheet();
  applyCustomTheme();
  render();
}

const visualEditor = setupVisual({ source, store, applyVisual });
void applyCdnThemes();
applyServerBranding().finally(() => {
  render();
  refreshHistory();
});
