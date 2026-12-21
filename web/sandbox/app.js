import { element as $ } from './dom.js';
import { detectFormat, loadRaw } from './editor/source-sync.js';
import { setupVisual } from './editor/visual-editor.js';
import { setupSource } from './editor/source-editor.js';
(() => {
  const editor = document.getElementById('editor');
  const focus = document.getElementById('focus-editor');
  const mobile = matchMedia('(max-width: 600px)');
  function setFocusMode(active) {
    editor.classList.toggle('focused', active);
    focus.setAttribute('aria-pressed', String(active));
    focus.textContent = active ? 'Done' : 'Focus';
    // Keep keyboard navigation inside the editor while it covers the workspace.
    for (let node = editor; node.parentElement && node !== document.body; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && !sibling.matches('script, [role="status"]')) sibling.inert = active;
      }
    }
    if (active) document.getElementById('source').focus();
    else focus.focus();
  }
  focus.addEventListener('click', () => setFocusMode(!editor.classList.contains('focused')));
  mobile.addEventListener('change', () => {
    if (editor.classList.contains('focused')) setFocusMode(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && editor.classList.contains('focused')) {
      event.preventDefault();
      setFocusMode(false);
    }
  });
})();
const SC = window.SocialCard;
const source = $('source'),
  example = $('example'),
  errorBox = $('error'),
  overflowBox = $('overflow');

const editorEl = $('editor'),
  gutter = $('gutter');
const { applyVisual } = setupSource({
  source,
  refreshVisual: () => visualEditor.refreshVisual(),
  render,
  schedule,
  saveDraft,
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
  example.value = '';
  loadedExample = '';
  editingHint.hidden = true;
  editingHint.textContent = '';
  render();
}
const stage = $('stage'),
  stagebox = $('stagebox'),
  host = $('card-host');
const brandIds = {
  author: 'b-author',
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
let downloads = null;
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

// Examples.
for (const name of Object.keys(SC.examples)) {
  const opt = document.createElement('option');
  opt.value = name;
  opt.textContent = SC.examples[name].label;
  example.appendChild(opt);
}
$('langs-list').textContent = SC.SANDBOX_LANGUAGES.join(', ');

// Persistence (per-browser convenience only).
const store = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};
// The app theme switch in the header needs no code here: controls.js, inlined in <head>, handles it.

const savedSource = store.get('scs:source');
source.value = cleanSource = savedSource ?? NEW_CARD_TEMPLATE;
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
// Reuse the live controls, restoring their original positions on dismissal.
const sheet = $('phone-sheet'),
  panel = $('sheet-body');
const restoreControls = [];
function moveControl(node) {
  const marker = document.createComment('mobile control');
  node.replaceWith(marker);
  panel.append(node);
  restoreControls.push(() => marker.replaceWith(node));
}
const phone = matchMedia('(max-width: 600px)');
function sizeWorkspace() {
  const height = Math.round(window.visualViewport?.height || innerHeight);
  const root = document.documentElement.style;
  root.setProperty('--screen-height', height + 'px');
  root.setProperty('--edit-height', Math.min(height - 94, Math.max(280, Math.round(height * 0.56))) + 'px');
  sheet.style.bottom = Math.max(0, innerHeight - height - (window.visualViewport?.offsetTop || 0)) + 'px';
}
window.visualViewport?.addEventListener('resize', sizeWorkspace);
window.addEventListener('resize', sizeWorkspace);
const handle = sheet.querySelector('header');
let drag = null;
handle.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.target.closest('button')) return;
  handle.setPointerCapture(event.pointerId);
  drag = { y: event.clientY, id: event.pointerId };
});
handle.addEventListener('pointermove', (event) => {
  if (drag?.id !== event.pointerId) return;
  sheet.style.translate = '0 ' + Math.max(0, event.clientY - drag.y) + 'px';
});
handle.addEventListener('lostpointercapture', () => {
  sheet.style.translate = '';
  drag = null;
});
handle.addEventListener('pointerup', (event) => {
  if (drag?.id === event.pointerId && event.clientY - drag.y > 68) dismissSheet();
});
function dismissSheet() {
  sheet.style.translate = '';
  drag = null;
  if (editorEl.classList.contains('focused')) $('focus-editor').click();
  sheet.close();
  for (const restore of restoreControls.splice(0)) restore();
  panel.replaceChildren();
  delete sheet.dataset.view;
  if (phone.matches) selectZoom('fit');
}
$('sheet-close').onclick = dismissSheet;
sheet.addEventListener('cancel', (event) => {
  event.preventDefault();
  dismissSheet();
});
sheet.addEventListener('click', (event) => {
  if (event.target === sheet && event.clientY < sheet.getBoundingClientRect().top) dismissSheet();
});
matchMedia('(max-width: 600px)').addEventListener('change', dismissSheet);
const prefs = document.createElement('div');
prefs.innerHTML =
  '<label class="pref">Wrap long lines<input type="checkbox"></label>' +
  '<label class="pref">Line numbers<input type="checkbox"></label>' +
  '<p class="hint">Line numbers are available when wrapping is off.</p>';
const [wrap, lines] = prefs.querySelectorAll('input');
wrap.checked = store.get('scs:wrap') === 'true';
lines.checked = store.get('scs:lines') !== 'false';
function applyEditorPrefs() {
  lines.disabled = wrap.checked;
  editorEl.classList.toggle('wrap', wrap.checked);
  editorEl.classList.toggle('no-lines', !lines.checked);
  gutter.scrollTop = source.scrollTop;
}
applyEditorPrefs();
prefs.onchange = () => {
  store.set('scs:wrap', String(wrap.checked));
  store.set('scs:lines', String(lines.checked));
  applyEditorPrefs();
};
for (const trigger of document.querySelectorAll('[data-sheet]')) {
  trigger.onclick = () => {
    const name = trigger.dataset.sheet;
    $('sheet-title').textContent = name;
    sheet.dataset.view = name;
    sizeWorkspace();
    if (name === 'Content') {
      selectZoom('fit');
      moveControl($('edit-pane'));
    } else if (name === 'Preview') {
      moveControl(stagearea);
      moveControl($('zoom'));
    } else if (name === 'History') {
      moveControl($('past-cards'));
      refreshHistory();
    } else if (name === 'Export') {
      moveControl($('export-actions'));
      $('share-card').hidden = !navigator.share || !navigator.canShare;
    } else if (name === 'Help') {
      const links = $('studio-links').querySelectorAll('a');
      for (const link of Array.from(links).reverse()) moveControl(link);
      const report = document.createElement('a');
      report.href = 'https://github.com/manjunathhk/social-card-generator/issues/new/choose';
      report.target = '_blank';
      report.rel = 'noopener';
      report.textContent = 'Report an issue';
      panel.append(report);
      moveControl($('help'));
      const version = document.createElement('p');
      version.className = 'hint';
      version.textContent = 'Social Card Studio ' + $('version-tag').textContent;
      panel.append(version);
    } else if (name === 'Settings') {
      panel.append('App appearance');
      moveControl(document.querySelector('.theme-switch'));
      panel.append(prefs);
      for (const option of ['Layout', 'Style']) {
        const shortcut = document.createElement('button');
        shortcut.type = 'button';
        shortcut.className = 'btn';
        const value = option === 'Layout' ? layoutSel.value : themeSel.value;
        shortcut.textContent = option + ' · ' + (value || 'From card');
        shortcut.onclick = () => {
          dismissSheet();
          document.querySelector('[data-sheet="' + option + '"]').click();
        };
        panel.append(shortcut);
      }
      moveControl($('brandbox'));
    } else {
      const selector = $(name === 'Style' ? 'theme-sel' : 'layout-sel');
      selector.setAttribute('aria-label', name);
      moveControl(selector);
      if (name === 'Style') moveControl(palette);
    }
    const feedback = document.createElement('div');
    feedback.id = 'sheet-feedback';
    feedback.setAttribute('role', 'status');
    panel.append(feedback);
    if (name === 'Export' && !exportReady) feedback.textContent = 'Wait for a valid card that fits before exporting.';
    sheet.showModal();
    sheet.scrollTop = 0;
  };
}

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
  --good: ${darkPanel ? '#99ffe4' : '#66800b'}; --bad: ${darkPanel ? '#ff8080' : '#af3029'}; --badge-fg: ${darkPanel ? p.panel : p.bg};
  ${typeCss} --panel-radius: 8px;
}`;
}
function applyCustomTheme() {
  const p = paletteValues();
  store.set('scs:palette', JSON.stringify(p));
  const css = customThemeCss(p);
  SC.THEMES.custom = {
    name: 'custom',
    description: 'Sandbox custom theme',
    shikiTheme: p.code,
    fonts: SC.THEMES.light.fonts,
    css,
  };
  if (!SC.THEME_NAMES.includes('custom')) SC.THEME_NAMES.push('custom');
  customStyle.textContent = css;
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

// History: exported cards, saved to this browser's own IndexedDB — never to
// the server. Whoever else can reach this page (there's no auth) must not
// be able to see what another visitor exported, so nothing here is shared.
const HistoryStore = (() => {
  let dbPromise;
  function idb() {
    dbPromise ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('social-card-sandbox', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('cards', { keyPath: 'id' });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }
  function idbRun(mode, run) {
    return idb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction('cards', mode);
          const result = run(tx.objectStore('cards'));
          tx.oncomplete = () => resolve(result && result.result);
          tx.onerror = () => reject(tx.error);
        }),
    );
  }

  return {
    async list() {
      const all = await idbRun('readonly', (store) => store.getAll());
      return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async save(meta, blob) {
      const record = { ...meta, id: crypto.randomUUID(), createdAt: new Date().toISOString(), blob };
      await idbRun('readwrite', (store) => store.put(record));
      return record;
    },
    async get(id) {
      return idbRun('readonly', (store) => store.get(id));
    },
    async remove(id) {
      await idbRun('readwrite', (store) => store.delete(id));
    },
    imageUrl(record) {
      record._objectUrl ??= URL.createObjectURL(record.blob);
      return record._objectUrl;
    },
  };
})();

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

async function saveToHistory(scale, blob) {
  try {
    await HistoryStore.save(
      {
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
      },
      blob,
    );
    refreshHistory();
  } catch (e) {
    toast('History not saved: ' + e.message);
  }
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
  example.value = '';
  loadedExample = ''; // New starts a blank card, not "still editing that example"
  editingHint.hidden = true;
  editingHint.textContent = '';
  render();

  visualEditor.newCard();
});

// "Fit" scales the card to the stage: by height as well as width where the page is one screen
// (the same media query as the CSS), by width alone when the page scrolls. "100%" shows it unscaled.
const stagearea = $('stagearea'),
  oneScreen = matchMedia('(min-width: 901px) and (min-height: 700px)');
let zoom = 'fit',
  pinchScale = 1;
function selectZoom(value) {
  zoom = value;
  for (const button of $('zoom').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.zoom === value));
  }
  fitScale();
}
let pinch = null,
  ignoreTapUntil = 0;
const distance = ([a, b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
stagearea.addEventListener(
  'touchstart',
  (event) => {
    if (!phone.matches || event.touches.length !== 2) return;
    event.preventDefault();
    pinch = { distance: Math.max(1, distance(event.touches)), scale: stagebox.offsetWidth / 1080 };
  },
  { passive: false },
);
stagearea.addEventListener(
  'touchmove',
  (event) => {
    if (!pinch || event.touches.length !== 2) return;
    event.preventDefault();
    const oldWidth = stagebox.offsetWidth;
    pinchScale = Math.min(2, (pinch.scale * distance(event.touches)) / pinch.distance);
    selectZoom('pinch');
    const ratio = stagebox.offsetWidth / Math.max(1, oldWidth);
    stagearea.scrollLeft = (stagearea.scrollLeft + stagearea.clientWidth / 2) * ratio - stagearea.clientWidth / 2;
    stagearea.scrollTop = (stagearea.scrollTop + stagearea.clientHeight / 2) * ratio - stagearea.clientHeight / 2;
  },
  { passive: false },
);
function endPinch() {
  if (pinch) ignoreTapUntil = performance.now() + 400;
  pinch = null;
}
stagearea.addEventListener('touchend', endPinch);
stagearea.addEventListener('touchcancel', endPinch);
stagebox.addEventListener('click', (event) => {
  if (!phone.matches || sheet.open || performance.now() < ignoreTapUntil || event.target.closest('a')) return;
  document.querySelector('[data-sheet="Content"]').click();
});
phone.addEventListener('change', () => selectZoom('fit'));
function fitScale() {
  const cs = getComputedStyle(stagearea);
  const w = stagearea.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = stagearea.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  let s = 1;
  const fit = Math.min(1, w / 1080, oneScreen.matches || phone.matches ? h / 1350 : Infinity);
  if (zoom === 'fit') s = fit;
  if (zoom === 'pinch') s = Math.max(fit, pinchScale);
  s = Math.max(s, 0.05);
  stagebox.style.width = 1080 * s + 'px';
  stagebox.style.height = 1350 * s + 'px';
  stage.style.transform = 'scale(' + s + ')';
}
new ResizeObserver(fitScale).observe(stagearea);
for (const b of document.querySelectorAll('#zoom button')) {
  b.addEventListener('click', () => {
    selectZoom(b.dataset.zoom);
  });
}

let timer;
let renderToken = 0;
let exportReady = false;
function allowExport(ready) {
  exportReady = ready;
  for (const id of ['export-1', 'export-2', 'copy', 'share-card']) $(id).disabled = !ready;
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
// An unchanged second tab must not overwrite another tab's edits on pagehide.
let lastDraft = source.value;
function saveDraft() {
  const current = source.value;
  if (current === lastDraft) return;
  store.set('scs:source', current);
  lastDraft = current;
}
window.addEventListener('pagehide', saveDraft);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveDraft();
});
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
    if (layoutSel.value) raw.layout = layoutSel.value;
    if (themeSel.value) raw.theme = themeSel.value;
    card = SC.validateCard(raw, warnings);
  } catch (e) {
    renderError(token, e);
    return;
  }
  let html;
  try {
    html = await SC.renderCard(card, branding());
  } catch (e) {
    renderError(token, e);
    return;
  }
  if (token !== renderToken) return;
  errorBox.hidden = true;
  $('preview-error').hidden = true;
  $('card-look').textContent = card.layout + ' · ' + card.theme;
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
  $('s-layout').textContent = card.layout;
  $('s-theme').textContent = card.theme;
  $('s-panels').textContent = card.panels.length;
  $('s-font').textContent = fit.fontSize + 'px';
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

document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'e') return;
  e.preventDefault();
  if ($('export-2').disabled) {
    toast('Nothing to export yet: the card does not fit.');
    return;
  }
  exportPng(2);
});
// Blanking the value on open (rather than after load) is what lets picking
// the *same* example twice in a row still fire "change" both times, while
// the closed control keeps showing which example is currently loaded.
let loadedExample = '';
example.addEventListener('mousedown', () => {
  example.value = '';
});
example.addEventListener('change', () => {
  const name = example.value;
  if (!name) return;
  if (!confirmReplace()) {
    example.value = loadedExample;
    return;
  }
  loadedExample = name;
  source.value = cleanSource = SC.examples[name].content;
  visualEditor.resetPanel();
  visualEditor.refreshVisual();
  editingHint.hidden = true;
  editingHint.textContent = '';
  render();
  example.value = name; // reflect the loaded example instead of resetting to the placeholder
});
example.addEventListener('blur', () => {
  if (!example.value) example.value = loadedExample; // dropdown opened, then dismissed without a pick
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
async function rasterise(scale) {
  const card = host.querySelector('.card');
  stage.style.transform = 'none';
  try {
    return await SC.toBlob(card, {
      width: 1080,
      height: 1350,
      pixelRatio: scale,
      cacheBust: false,
      skipAutoScale: true,
      fontEmbedCSS: FONT_CSS,
    });
  } finally {
    fitScale();
  }
}
function filename(scale) {
  const stem =
    (lastCard?.title || 'card')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'card';
  return stem + (scale > 1 ? '@' + scale + 'x' : '') + '.png';
}
$('share-card').addEventListener('click', () => exportPng(1, true));
async function exportPng(scale, share = false) {
  if (!exportReady) return;
  const revision = renderToken;
  const btn = $(share ? 'share-card' : 'export-' + scale);
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Rendering…';
  try {
    const blob = await rasterise(scale);
    if (!blob) throw new Error('The browser could not rasterise the card.');
    if (revision !== renderToken) {
      toast('Card changed. Please export again.');
      return;
    }
    if (share) {
      const file = new File([blob], filename(scale), { type: 'image/png' });
      try {
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: lastCard.title });
          if (revision === renderToken) void saveToHistory(scale, blob);
          toast('Shared PNG');
          return;
        }
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
      // Unsupported file sharing falls through to the standard PNG download.
    }
    cleanSource = source.value;
    void saveToHistory(scale, blob);
    if (downloads) {
      try {
        await downloads.save({ filename: filename(scale), data: blob });
        toast('Saved ' + filename(scale));
        return;
      } catch (e) {
        if (e && e.code === 'declined') return;
      }
    } else if (!window.claude) {
      // Plain browser (npm run sandbox): a normal download link works.
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename(scale);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('Downloaded ' + filename(scale));
      return;
    }
    const img = $('preview-img');
    if (img.src) URL.revokeObjectURL(img.src);
    img.src = URL.createObjectURL(blob);
    $('preview-hint').textContent =
      'Right-click or long-press the image to save it (' + scale * 1080 + ' × ' + scale * 1350 + ').';
    $('preview').showModal();
  } catch (e) {
    toast(e.message);
  } finally {
    btn.disabled = !exportReady;
    btn.textContent = label;
  }
}
async function copyPng() {
  try {
    const blob = await rasterise(1);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    toast('Copied 1080 × 1350 PNG');
  } catch (e) {
    toast('Copy is not available in this browser; use Export instead.');
  }
}
$('export-1').addEventListener('click', () => exportPng(1));
$('export-2').addEventListener('click', () => exportPng(2));
$('copy').addEventListener('click', copyPng);
$('preview-close').addEventListener('click', () => $('preview').close());

if (window.claude && typeof window.claude.use === 'function') {
  window.claude
    .use('downloads')
    .then((d) => {
      downloads = d;
      if (d)
        $('export-hint').textContent =
          'Exports save as PNG files. Browser exports can differ slightly from the CLI render.';
    })
    .catch(() => {});
}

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
