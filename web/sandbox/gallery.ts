import { element as $ } from './dom.js';
import {
  favourite,
  listTemplates,
  removeTemplate,
  saveTemplate,
  type Template,
  type Draft,
  type Palette,
} from './services/templates.js';
import type { Theme } from '../../src/themes/types.js';
import type { Branding } from '../../src/branding.js';

const core = window.SocialCard;
interface Options {
  current(): Draft | null;
  load(item: Template): boolean;
  css: string;
  customTheme(p: Palette): Theme;
  branding(): Branding;
}

export function setupGallery(options: Options) {
  const dialog = $('gallery') as HTMLDialogElement;
  const query = $('gallery-query') as HTMLInputElement;
  const layout = $('gallery-layout') as HTMLSelectElement;
  const form = $('template-form') as HTMLFormElement;
  const name = $('template-name') as HTMLInputElement;
  const grid = $('gallery-grid'),
    message = $('gallery-message'),
    empty = $('gallery-empty');
  const filters = $('gallery-filters').querySelectorAll('button');
  let category = 'all',
    items: Template[] = [],
    stars = new Set<string>();
  let selected: Template | undefined;
  let lastTile: HTMLButtonElement | undefined;
  let scroll = 0;

  // Keep thumbnails out of the document-wide card fit loop and export selectors.
  // The fit script is a trusted build constant. Only its query root changes.
  const fit = new Function('document', 'return ' + core.FIT_SCRIPT) as (root: ShadowRoot) => unknown;
  const size = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const plane = entry.target.shadowRoot?.querySelector<HTMLElement>('.plane');
      if (!plane || !entry.contentRect.width) continue;
      plane.style.transform = 'none';
      fit(entry.target.shadowRoot!);
      plane.style.transform = 'scale(' + entry.contentRect.width / 1080 + ')';
    }
  });
  const visible = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        visible.unobserve(entry.target);
        const slot = entry.target as HTMLElement;
        const item = items.find((t) => t.id === slot.dataset.template);
        if (item) void paint(slot, item);
      }
    },
    { root: dialog, rootMargin: '240px' },
  );
  async function paint(slot: HTMLElement, item: Template) {
    try {
      const theme =
        item.card.theme === 'custom' && item.palette
          ? options.customTheme(item.palette)
          : core.getTheme(item.card.theme);
      const html = await core.renderCard(item.card, options.branding(), theme);
      if (slot.shadowRoot || !slot.isConnected || !dialog.open) return;
      const root = slot.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent =
        options.css +
        '\n' +
        theme.css +
        '\n.plane{width:1080px;height:1350px;transform-origin:top left;text-align:left;line-height:normal;}';
      const plane = document.createElement('div');
      plane.className = 'plane';
      plane.innerHTML = html;
      root.append(style, plane);
      size.observe(slot);
    } catch {
      slot.textContent = 'Preview unavailable';
    }
  }
  function thumbnail(parent: HTMLElement, item: Template) {
    const slot = document.createElement('span');
    slot.className = 'template-image';
    slot.dataset.template = item.id;
    slot.setAttribute('aria-hidden', 'true');
    parent.append(slot);
    visible.observe(slot);
  }
  function view(which: 'list' | 'detail' | 'save') {
    $('gallery-browser').hidden = which !== 'list';
    $('gallery-detail').hidden = which !== 'detail';
    form.hidden = which !== 'save';
    $('gallery-save').hidden = which !== 'list';
    message.textContent = '';
    dialog.scrollTop = 0;
  }
  function back() {
    size.disconnect();
    visible.disconnect();
    $('detail-image').replaceChildren();
    view('list');
    grid
      .querySelectorAll('.template-image')
      .forEach((slot) => (slot.shadowRoot ? size.observe(slot) : visible.observe(slot)));
    dialog.scrollTop = scroll;
    lastTile?.focus({ preventScroll: true });
    selected = undefined;
  }
  function detail(item: Template, tile: HTMLButtonElement) {
    selected = item;
    lastTile = tile;
    scroll = dialog.scrollTop;
    view('detail');
    $('detail-title').textContent = item.name;
    $('delete-template').hidden = !item.personal;
    thumbnail($('detail-image'), item);
    $('gallery-back').focus();
  }
  function persist(action: () => void) {
    try {
      action();
      return true;
    } catch (error) {
      message.textContent =
        error instanceof DOMException ? 'Browser storage unavailable or full. No changes saved.' : String(error);
      return false;
    }
  }
  function build() {
    visible.disconnect();
    size.disconnect();
    grid.replaceChildren();
    const data = listTemplates();
    items = data.items;
    stars = data.favourites;
    message.textContent = data.warning;
    for (const item of items) {
      const tile = document.createElement('div');
      tile.className = 'template-tile';
      const open = document.createElement('button');
      open.className = 'template-open';
      open.type = 'button';
      open.setAttribute('aria-label', 'Preview ' + item.name);
      open.onclick = () => detail(item, open);
      const title = document.createElement('strong'),
        meta = document.createElement('span');
      title.textContent = item.name;
      meta.className = 'template-meta';
      meta.textContent = (item.card.kind === 'diagram' ? 'diagram' : item.card.layout) + ' · ' + item.card.theme;
      thumbnail(open, item);
      open.append(title, meta);
      const star = document.createElement('button');
      star.type = 'button';
      star.className = 'template-star';
      star.setAttribute('aria-label', 'Favourite ' + item.name);
      const mark = () => {
        const on = stars.has(item.id);
        star.setAttribute('aria-pressed', String(on));
        star.textContent = on ? '★' : '☆';
      };
      mark();
      star.onclick = () => {
        const on = !stars.has(item.id);
        if (!persist(() => favourite(item.id, on))) return;
        if (on) stars.add(item.id);
        else stars.delete(item.id);
        mark();
        filter();
        if (tile.hidden) query.focus();
      };
      tile.append(open, star);
      grid.append(tile);
    }
    filter();
  }
  function filter() {
    const terms = query.value.trim().toLowerCase().split(/\s+/);
    let count = 0;
    items.forEach((item, index) => {
      const card = item.card;
      const categoryLayout = card.kind === 'diagram' ? 'diagram' : card.layout;
      const text = [
        item.name,
        card.title,
        card.subtitle,
        ...card.tags,
        categoryLayout,
        card.theme,
        ...(card.kind === 'code' ? card.panels.map((p) => p.language) : []),
      ]
        .join(' ')
        .toLowerCase();
      const match =
        (!layout.value || categoryLayout === layout.value) &&
        terms.every((t) => text.includes(t)) &&
        (category === 'all' || (category === 'mine' ? item.personal : stars.has(item.id)));
      (grid.children[index] as HTMLElement).hidden = !match;
      if (match) count++;
    });
    for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.collection === category));
    empty.hidden = count !== 0;
    empty.textContent =
      query.value || layout.value
        ? 'No matches. Try another search or layout.'
        : category === 'mine'
          ? 'Choose Save current to make your first template.'
          : 'Select a star to add a favourite.';
  }
  function reset(scope = 'all') {
    category = scope;
    query.value = '';
    layout.value = '';
    selected = undefined;
    $('detail-image').replaceChildren();
    view('list');
    build();
  }
  for (const button of filters)
    button.onclick = () => {
      category = button.dataset.collection!;
      filter();
    };
  query.oninput = filter;
  layout.onchange = filter;
  const close = () => dialog.close();
  $('gallery-close').onclick = close;
  $('gallery-back').onclick = back;
  dialog.oncancel = (event) => {
    if (!form.hidden || selected) {
      event.preventDefault();
      back();
    }
  };
  dialog.onclose = () => {
    visible.disconnect();
    size.disconnect();
    grid.replaceChildren();
    $('detail-image').replaceChildren();
  };
  $('templates').onclick = () => {
    reset();
    dialog.showModal();
    $('gallery-close').focus();
  };
  $('gallery-save').onclick = () => {
    if (!options.current()) {
      message.textContent = 'Finish a valid card that fits before saving.';
      return;
    }
    scroll = dialog.scrollTop;
    lastTile = $('gallery-save') as HTMLButtonElement;
    view('save');
    name.value = '';
    name.focus();
  };
  $('cancel-save').onclick = back;
  form.onsubmit = (event) => {
    event.preventDefault();
    const draft = options.current();
    if (!draft || !name.value.trim()) {
      message.textContent = 'Enter a name for a valid card.';
      return;
    }
    if (!persist(() => saveTemplate(name.value.trim(), draft))) return;
    reset('mine');
    message.textContent = 'Template saved in this browser.';
    filters[2].focus();
  };
  $('delete-template').onclick = () => {
    if (!selected?.personal || !confirm('Delete “' + selected.name + '” from this browser?')) return;
    const id = selected.id;
    if (persist(() => removeTemplate(id))) {
      reset(category);
      query.focus();
    }
  };
  $('use-template').onclick = () => {
    if (selected && options.load(selected)) close();
  };
}
